// 練習關卡：體育場裡，球門從地上升起。對外介面和 Sim 相同，所以畫面、手把回饋可以共用。
import { DT, countDown, ARENA, RING, RING_INNER, BALL_R, makeDrone, stepDrone, separateDrones, settleContacts, emptyInput, steer, updateDownwash, wrap } from './sim.js';
export const FIELD = ARENA;
export const LEVELS = {
  atk: [
    { name: '前方的大球門', desc: '球門在正前方，直直穿過去', inner: RING_INNER.easy, n: 5, home: 1, par: [45, 75] },
    { name: '高高低低', desc: '每個球門高度不同，還會偏左偏右', inner: RING_INNER.easy, n: 6, home: 1, vary: 1, par: [55, 85] },
    { name: '四面八方', desc: '穿過一個，下一個從別的地方升起', inner: 0.32, n: 8, par: [65, 105] },
    { name: '會動的球門', desc: '球門左右飄，要抓時機', inner: 0.32, n: 8, move: 1, par: [75, 120] },
    { name: '30 公分環加守門機', desc: '內徑 30 公分，前面還有人擋', inner: RING_INNER.std, n: 6, guard: 1, par: [80, 130] },
  ],
  def: [
    { name: '慢慢飛來', desc: '一台慢速球機直直飛過來', inner: RING_INNER.easy, n: 8, v: 1.05 },
    { name: '左右夾攻', desc: '從不同方向飛來，速度快一點', inner: 0.32, n: 8, v: 1.35, wide: 1 },
    { name: '小心假動作', desc: '靠近時會突然變方向', inner: 0.32, n: 10, v: 1.5, wide: 1, fake: 1 },
    { name: '兩台一起來', desc: '一次兩台，先擋快到的那台', inner: 0.32, n: 10, v: 1.35, wide: 1, pair: 1 },
    { name: '30 公分環決戰', desc: '內徑 30 公分，對手又快又會閃', inner: RING_INNER.std, n: 10, v: 1.85, wide: 1, fake: 1, smart: 1 },
  ],
};
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const RISE = 1.3;
// 把世界座標換成球門自己的座標：n 是離門面多遠，o 是離圓心多遠
export const local = (d, g) => { const s = Math.sin(g.yaw), c = Math.cos(g.yaw), x = d.x - g.x, z = d.z - g.z; return { n: x * s + z * c, l: x * c - z * s, o: Math.hypot(x * c - z * s, d.y - g.y) }; };

export class Train {
  constructor(opt) {
    this.opt = { minutes: 0, sets: 1, goal: 'easy', ai: 1, ...opt }; this.kind = opt.mode; this.L = LEVELS[opt.mode][opt.lv]; this.train = true;
    this.cfg = { A: FIELD, rings: [], inner: this.L.inner, boost: true, stad: true };
    this.drones = [0, 1, 2, 3, 4, 5].map((i) => { const d = makeDrone(i, i < 3 ? 0 : 1, i % 3); if (i) { d.bench = true; d.y = -50; } return d; });
    this.human = [true, false, false, false, false, false]; this.inputs = this.drones.map(emptyInput); this.events = []; this.ai = {};
  }
  ev(k, o = {}) { this.events.push({ k, ...o }); }
  start() {
    this.events.length = 0; this.home = 0; this.second = false; this.stars = 0;
    this.phase = 'count'; this.timer = 3.6; this.time = 0; this.ok = 0; this.miss = 0; this.shots = 0; this.wait = 0.6; this.cfg.rings.length = 0; this.ai = {}; for (const d of this.drones) if (d.id) this.off(d);
    const p = this.drones[0]; this.put(p, 0, this.kind === 'def' ? RING.y - 0.45 : 1.4, this.kind === 'def' ? RING.z - 0.85 : 3.35, 0); this.t = 0; this.ringT = 0;
    if (this.kind === 'def') this.raise(0, RING.y, RING.z, 0); else this.nextRing();
  }
  put(d, x, y, z, yaw) {
    Object.assign(d, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, yr: 0, pit: 0, rol: 0, stun: 0, bt: 0, boost: 1, wash: 0, armed: true, bench: false, pb: 0, ringT: 0 });
    // 守門練習會重用來球編號。從出生點重新出發不算跨越上一球的門面。
    for (const g of this.cfg.rings) g.crossings[d.id] = null;
  }
  off(d) { d.bench = true; d.y = -50; delete this.ai[d.id]; }
  raise(x, y, z, yaw) { const g = { x, y, z, bx: x, by: y, bz: z, yaw, inner: this.L.inner, up: 0, t: 0, crossings: [], team: this.kind === 'def' ? 0 : 1 }; this.cfg.rings.push(g); this.ev('rise', { x, z }); return g; }
  nextRing() {
    const L = this.L, p = this.drones[0];
    if (L.home) return this.raise(L.vary ? rnd(-1.1, 1.1) : 0, L.vary ? rnd(0.85, 2.3) : 1.4, L.vary ? rnd(-2.5, 0) : -0.7 - this.ok * 0.45, 0);
    let x, z, k = 0; do { x = rnd(-0.96, 0.96); z = L.guard ? (p.z > 0 ? -1 : 1) * rnd(1.8, 2.5) : rnd(-2.6, 2.6); } while (Math.hypot(x - p.x, z - p.z) < 2.5 && k++ < 60);
    const g = this.raise(x, L.guard ? rnd(1.4, 2.2) : rnd(0.9, 2.1), z, Math.atan2(p.x - x, p.z - z));
    if (L.guard) { const d = this.drones[3], s = Math.sin(g.yaw), c = Math.cos(g.yaw); this.put(d, x + s * 0.6, g.y, z + c * 0.6, g.yaw); this.ai[3] = { guard: 1, ph: 0 }; }
  }
  step() {
    if (this.phase === 'end') return;
    const dt = DT, p = this.drones[0]; this.t += dt;
    if (this.phase === 'count') { const a = Math.ceil(this.timer); this.timer = countDown(this.timer); const b = Math.ceil(this.timer); if (a !== b && b > 0 && b <= 3) this.ev('beep', { n: b }); if (this.timer <= 0) { this.phase = 'play'; this.ev('go'); } }
    const live = this.phase === 'play'; if (live) this.time += dt;
    // 球門升降與移動
    for (const g of this.cfg.rings) { g.t += dt; g.up = g.down ? Math.max(0, g.up - dt / 0.7) : Math.min(1, g.up + dt / RISE); if (this.L.move && !g.down) { const q = Math.sin((g.t - RISE) * 0.75) * 0.45 * clamp(g.t - RISE, 0, 1); g.x = g.bx + Math.cos(g.yaw) * q; g.z = g.bz - Math.sin(g.yaw) * q; g.y = g.by + Math.sin(g.t * 1.7) * 0.14; } }
    this.cfg.rings = this.cfg.rings.filter((g) => !(g.down && g.up <= 0));
    for (const d of this.drones) { if (d.bench) continue; let i = d.id === 0 ? this.inputs[0] : this.think(d, dt); if (!live) i = { ...i, t: 0, y: 0, p: 0, r: 0, b: 0 }; stepDrone(d, i, this.cfg, dt, this.events); }
    this.hits(true); updateDownwash(this.drones); if (!live) return;
    if (this.kind === 'atk') this.stepAtk(p); else this.stepDef(p, dt);
  }
  hits(swept = false) {
    const D = this.drones.filter((d) => !d.bench);
    let touched = 0;
    for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) {
      const a = D[i], b = D[j], contact = separateDrones(a, b, swept);
      if (!contact) continue;
      touched |= (1 << a.id) | (1 << b.id);
      const { nx, ny, nz } = contact;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz; if (rel <= 0) continue; const J = rel * 0.85;
      a.vx -= J * nx; a.vy -= J * ny; a.vz -= J * nz; b.vx += J * nx; b.vy += J * ny; b.vz += J * nz;
      if (rel > 0.4) this.ev('hit', { a: a.id, b: b.id, v: +rel.toFixed(2), nx, ny, nz });
      const m = this.ai[b.id]; if (a.id === 0 && m?.shot && !m.done && !m.blocked && rel > 0.4) {
        // 被碰到仍可能靠慣性進門，等失控結束才確認守住了。
        b.stun = 1.6; m.blocked = true;
      }
    }
    settleContacts(D, touched, this.cfg, this.events);
  }
  through(d, g) {
    if (g.up < 0.98 || g.down) return false;
    const q = local(d, g);
    // 必須從一側整顆進入、從另一側整顆離開。球心剛好在門面時保留原側別。
    const side = Math.sign(q.n);
    if (!side) return false;
    const path = g.crossings[d.id] ??= { last: 0, origin: 0, inside: false };
    if (path.last && path.last !== side) path.inside = path.origin === path.last && q.o < g.inner;
    path.last = side;
    if (Math.abs(q.n) < BALL_R - 1e-9) return false;
    const crossed = path.origin === -side && path.inside;
    path.origin = side;
    path.inside = false;
    // 藍環正面面向發球點，紅環正面則面向來球。由背後返回只能重新準備。
    return crossed && side === (this.kind === 'atk' ? -1 : 1);
  }
  stepAtk(p) {
    const g = this.cfg.rings.find((r) => !r.down); if (this.home > 0 && (this.home -= DT) <= 0) { this.put(p, 0, 1.4, 3.35, 0); this.ev('home'); this.nextRing(); return; }
    if (!g || !this.through(p, g)) return;
    this.ok++; g.down = true; if (this.ai[3]) this.off(this.drones[3]); this.ev('tgoal', { id: 0, n: this.ok, x: g.x, y: g.y, z: g.z });
    if (this.ok >= this.L.n) return this.finish(); if (this.L.home) this.home = 0.9; else this.nextRing();
  }
  stepDef(p, dt) {
    const g = this.cfg.rings[0], L = this.L, act = Object.keys(this.ai).length;
    if (act === 0 || (L.pair && act === 1 && this.second)) this.wait -= dt;
    if (this.wait <= 0 && this.shots < L.n) {
      const d = this.drones.find((q) => q.id > 2 && q.bench); if (d) { const x = L.wide ? rnd(-1.5, 1.5) : rnd(-0.42, 0.42); this.put(d, x, rnd(1.0, 2.5), -3.35, Math.PI); const a = rnd(0, 6.28), r = Math.max(0, L.inner - 1.5 * BALL_R) * Math.random(); this.ai[d.id] = { shot: 1, t: 0, ox: Math.cos(a) * r, oy: Math.sin(a) * r, fx: L.fake ? (Math.random() < 0.5 ? -1 : 1) * rnd(0.55, 1.05) : L.wide ? x * 0.25 : 0, fy: L.fake ? rnd(-0.55, 0.55) : 0, cut: L.fake ? rnd(1.35, 1.8) : 2.6 }; this.shots++; this.second = L.pair && this.shots % 2 === 1; this.wait = this.second ? 1.6 : 1.1; this.ev('shot', { n: this.shots }); }
    }
    for (const id of Object.keys(this.ai)) { const d = this.drones[id], m = this.ai[id]; if (m.done) { m.gone -= dt; if (m.gone <= 0) this.off(d); continue; } m.t += dt; if (this.through(d, g)) this.resolve(d, m, false); else if (m.blocked ? d.stun <= 0 : m.t > 24) this.resolve(d, m, true); }
    // 停在環裡守門是犯規，裁判會把你請出來
    const q = local(p, g); if (Math.abs(q.n) < BALL_R + RING.tube && q.o < g.inner) { const w = this.ringT; this.ringT += dt; if (w < 0.4 && this.ringT >= 0.4) this.ev('warn', { id: 0 }); if (this.ringT > 1.4) { this.ringT = 0; p.vz = -3.2; this.ev('pushed', { id: 0 }); } } else this.ringT = Math.max(0, this.ringT - dt * 2); p.ringT = this.ringT;
  }
  resolve(d, m, ok) { if (m.done) return; m.done = true; m.gone = ok ? 1.3 : 0.8; if (ok) { this.ok++; this.ev('tsave', { id: 0, x: d.x, y: d.y, z: d.z }); } else { this.miss++; this.ev('tmiss', { id: d.id }); } if (this.ok + this.miss >= this.L.n) this.finish(); }
  finish() { const L = this.L, q = this.ok / L.n; this.stars = this.kind === 'atk' ? (this.time <= L.par[0] ? 3 : this.time <= L.par[1] ? 2 : 1) : q >= 0.9 ? 3 : q >= 0.7 ? 2 : q >= 0.5 ? 1 : 0; this.phase = 'end'; this.ev('end', { w: -1 }); }
  think(d, dt) {
    const m = this.ai[d.id], p = this.drones[0], g = this.cfg.rings.find((r) => !r.down) || this.cfg.rings[0]; if (!m || !g || m.done || m.blocked) return emptyInput();
    if (m.guard) { // 守門機：跟著玩家左右擋，但動作慢半拍
      m.ph += dt; const q = local(p, g), s = Math.sin(g.yaw), c = Math.cos(g.yaw), k = clamp(1.1 / Math.max(1, Math.abs(q.n)), 0, 0.8), l = clamp(q.l * k, -0.7, 0.7) + Math.sin(m.ph * 1.4) * 0.35, y = g.y + clamp((p.y - g.y) * k, -0.6, 0.6) + Math.cos(m.ph) * 0.2, f = q.n >= 0 ? 1 : -1;
      const tx = g.x + s * 0.6 * f + c * l, tz = g.z + c * 0.6 * f - s * l, lim = (v) => clamp(v, -1.1, 1.1); return steer(d, lim((tx - d.x) * 2), lim((y - d.y) * 2), lim((tz - d.z) * 2), g.yaw);
    }
    const L = this.L, q = local(d, g), far = -q.n; let ox = m.ox, oy = m.oy;
    if (L.smart && far < 3) { ox = clamp((g.x - p.x) * 0.5, -0.026, 0.026); oy = clamp((g.y - p.y) * 0.5, -0.026, 0.026); }
    if (m.back) { if (far > 1.2) m.back = 0; return steer(d, (g.x + ox - d.x) * 2.2, (g.y + oy - d.y) * 2.2, -1.4, Math.PI); }
    if (far > 0 && far < 0.42 && q.o > g.inner - BALL_R - 0.005) m.back = 1;
    const near = far < m.cut, tx = g.x + (near ? ox : m.fx), ty = g.y + (near ? oy : m.fy), off = Math.hypot(tx - d.x, ty - d.y), lim = L.v * 1.25, slow = near && far > 0.3 && off > Math.min(0.16, g.inner - BALL_R) ? 0.30 : 1;
    return steer(d, clamp((tx - d.x) * 2.4, -lim, lim), clamp((ty - d.y) * 2.4, -2.6, 2.6), L.v * slow, Math.PI);
  }
  snapshot() { return { p: this.phase, tm: this.phase === 'count' ? this.timer : this.time, sc: [this.ok, this.miss], st: [0, 0], sn: 1, pe: [0, 0], ov: 0, w: -1, h: [1, 0, 0, 0, 0, 0], pn: 0, so: 0, s: 0, stars: this.stars || 0 }; }
}
