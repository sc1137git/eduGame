// 一場比賽的資料來源：單機（自己跑模擬）或教室連線（先動再校正）
import { Learn } from './learn.js';
import { Train } from './train.js';
import { Sim, DT, stepDrone, simConfig, makeDrone, unpackDrone, emptyInput, wrap, parked } from './sim.js';
const F = ['x', 'y', 'z', 'pit', 'rol'];
const mix = (o, a, b, k) => { for (const f of F) o[f] = a[f] + (b[f] - a[f]) * k; o.yaw = wrap(a.yaw + wrap(b.yaw - a.yaw) * k); };

export class LocalSession {
  constructor(opt, slot, name) {
    this.learn = opt.mode === 'learn';
    this.sim = this.learn ? new Learn(opt) : opt.mode === 'atk' || opt.mode === 'def' ? new Train(opt) : new Sim(opt); this.train = !!this.sim.train; this.opt = this.sim.opt; this.cfg = this.sim.cfg; this.slot = slot; this.acc = 0; this.local = true;
    if (slot >= 0) this.sim.human[slot] = true;
    this.names = this.sim.drones.map((d, i) => (i === slot ? name || '我' : ['小隼', '阿鷹', '麻雀', '白鷺', '藍鵲', '黑鳶'][i]));
    this.view = this.sim.drones.map((d) => ({ ...d })); this.old = this.sim.drones.map((d) => ({ ...d })); this.inp = emptyInput(); this.events = [];
    this.sim.start(); this.meta = this.sim.snapshot();
  }
  update(dt, input) {
    if (this.paused || this.meta.p === 'end') return; this.acc = Math.min(0.1, this.acc + dt);
    while (this.acc >= DT && this.sim.phase !== 'end') {
      this.acc -= DT; if (this.slot >= 0) this.sim.inputs[this.slot] = this.inp = input();
      this.sim.drones.forEach((d, i) => Object.assign(this.old[i], d)); this.sim.step();
      this.events.push(...this.sim.events); this.sim.events.length = 0;
    }
    const k = this.sim.phase === 'end' ? 1 : this.acc / DT;
    this.sim.drones.forEach((d, i) => { const jump = Math.hypot(d.x - this.old[i].x, d.y - this.old[i].y, d.z - this.old[i].z) > 0.6; Object.assign(this.view[i], d); if (!jump) mix(this.view[i], this.old[i], d, k); });
    this.meta = this.sim.snapshot();
  }
  me() { return this.slot >= 0 ? this.view[this.slot] : null; }
  close() {}
}

export class NetSession {
  constructor(net, info, slot) {
    this.game = info.game; this.held = !!info.held; this.received = performance.now(); this.closed = false;
    this.net = net; this.opt = info.opt; this.cfg = simConfig(info.opt); this.slot = slot; this.names = info.names; this.acc = 0; this.seq = 0; this.pend = []; this.buf = []; this.events = [];
    this.view = [0, 1, 2, 3, 4, 5].map((i) => makeDrone(i, i < 3 ? 0 : 1, i % 3)); this.view.forEach((d) => { d.bench = info.opt.mode === 'free' && d.id > 0; });
    this.pred = slot >= 0 ? makeDrone(slot, slot < 3 ? 0 : 1, slot % 3) : null; this.oldP = this.pred && { ...this.pred }; this.err = { x: 0, y: 0, z: 0, yaw: 0 }; this.inp = emptyInput(); this.meta = null; this.off = null;
  }
  live() {
    const m = this.meta;
    return !this.closed && !this.held && m && (m.p === 'play' || (m.p === 'pen' && m.pn.live && !parked(m.pn, this.slot)));
  }
  stale() { return !this.held && this.meta?.p !== 'end' && performance.now() - this.received > 500; }
  neutralize() {
    this.acc = 0; this.inp = emptyInput(); this.pend.length = 0;
    if (this.pred && this.live()) this.net.send({ t: 'neutral', game: this.game, q: ++this.seq });
  }
  snap(m, hidden = false) {
    // 集合及繼續可能在同一個模擬刻發生，這兩張狀態都必須套用。
    const changed = !!m.held !== this.held;
    if (this.closed || m.game !== this.game || (this.meta && (m.k < this.meta.k || (m.k === this.meta.k && !changed)))) return;
    if (changed) {
      this.held = !!m.held;
      this.events.length = 0;
      this.off = null;
      this.acc = 0;
      this.inp = emptyInput();
    }
    const jump = changed || !this.meta || this.stale() || this.meta.p !== m.p || m.p === 'pen' && this.meta.pn.sid !== m.pn.sid;
    if (jump) { this.buf.length = 0; this.pend.length = 0; }
    this.received = performance.now();
    this.meta = m; const now = performance.now() / 1000, t = m.k * DT; m.t = t;
    const o = now - t; this.off = this.off == null || Math.abs(o - this.off) > 1 ? o : o < this.off ? o : this.off + (o - this.off) * 0.02;
    this.buf.push(m); if (this.buf.length > 24) this.buf.shift();
    if (hidden || (this.events.length && this.received - this.eventStart > 500)) this.events.length = 0;
    if (!this.events.length) this.eventStart = this.received;
    for (const e of hidden || this.held ? [] : m.e) { // 自己的撞牆、擦框、衝刺由本機先算好，不重複播
      if (this.pred && e.id === this.slot && /^(wall|floor|ring|boost)$/.test(e.k)) continue; this.events.push(e);
    }
    if (this.events.length > 64) this.events.splice(0, this.events.length - 64);
    const P = this.pred; if (!P) return;
    P.off = parked(m.pn, this.slot);
    const b = { x: P.x + this.err.x, y: P.y + this.err.y, z: P.z + this.err.z, yaw: P.yaw + this.err.yaw };
    unpackDrone(P, m.d[this.slot]); while (this.pend.length && this.pend[0][0] <= m.a) this.pend.shift();
    if (!this.live()) {
      this.acc = 0; this.pend.length = 0; this.inp = emptyInput();
    } else for (const q of this.pend) stepDrone(P, q[1], this.cfg, DT, null);
    const e = this.err; e.x = b.x - P.x; e.y = b.y - P.y; e.z = b.z - P.z; e.yaw = wrap(b.yaw - P.yaw);
    if (jump || !this.live() || Math.hypot(e.x, e.y, e.z) > 1.2) { e.x = e.y = e.z = e.yaw = 0; Object.assign(this.oldP, P); }
  }
  update(dt, input) {
    if (this.closed || !this.meta) return;
    if (this.stale()) { this.events.length = 0; return; }
    const P = this.pred;
    if (P && this.live()) {
      this.acc = Math.min(0.1, this.acc + dt);
      while (this.acc >= DT) {
        this.acc -= DT; this.inp = input(); this.seq++; this.pend.push([this.seq, this.inp]); if (this.pend.length > 90) this.pend.shift();
        this.net.send({ t: 'i', game: this.game, q: this.seq, i: this.inp }); Object.assign(this.oldP, P); stepDrone(P, this.inp, this.cfg, DT, this.events);
      }
      const k = Math.exp(-dt * 11); this.err.x *= k; this.err.y *= k; this.err.z *= k; this.err.yaw *= k;
    }
    // 其他球機畫在稍早一點的時間，網路抖動時才不會跳
    const at = performance.now() / 1000 - this.off - 0.075, B = this.buf; let i = B.length - 1; while (i > 0 && B[i].t > at) i--;
    const a = B[i], b = B[Math.min(i + 1, B.length - 1)], k = b === a ? 0 : Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t)));
    for (const v of this.view) {
      if (v.bench) continue;
      v.off = parked(this.meta.pn, v.id);
      if (P && v.id === this.slot) { Object.assign(v, P); const e = this.err; mix(v, this.oldP, P, this.acc / DT); v.x += e.x; v.y += e.y; v.z += e.z; v.yaw += e.yaw; continue; }
      const A = unpackDrone({ ...v }, a.d[v.id]), C = unpackDrone({ ...v }, b.d[v.id]); Object.assign(v, C);
      if (Math.hypot(A.x - C.x, A.y - C.y, A.z - C.z) < 1.2) mix(v, A, C, k);
    }
  }
  me() { return this.slot >= 0 ? this.view[this.slot] : null; }
  close() {
    this.closed = true;
    this.events.length = this.pend.length = this.buf.length = 0;
  }
}
