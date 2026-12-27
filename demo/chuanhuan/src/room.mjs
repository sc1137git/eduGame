// 一個房間只在遊戲進行中推進模擬。結算後仍可讀取最後快照。
import { randomBytes } from 'node:crypto';
import { Sim, cleanInput, emptyInput, isTimedMatch } from './sim.js';

const BOTS = ['小隼', '阿鷹', '麻雀', '白鷺', '藍鵲', '黑鳶'];
const INPUT_TTL = 250;
const token = () => randomBytes(24).toString('base64url');

function neutral(c) {
  c.q = [];
  c.last = emptyInput();
  c.lastAt = -Infinity;
}

export class Room {
  constructor(id, name, opt, managed, onChange, onEnd, assignment = 'manual', match) {
    this.id = id;
    this.uid = token();
    this.name = name;
    this.opt = opt;
    this.managed = !!managed;
    this.assignment = assignment;
    this.match = match;
    this.held = false;
    this.onChange = onChange;
    this.onEnd = onEnd;
    this.slots = new Array(6).fill(null);
    this.members = new Set();
    this.order = 0;
    this.idle = performance.now();
    this.state = 'lobby';
    this.game = null;
    this.sim = null;
  }

  owner() {
    if (this.managed) return null;
    return this.slots.filter(c => c && !c.off).sort((a, b) => a.joined - b.joined)[0] || null;
  }

  // 主控、教室大廳及記分板一律採用比賽當時的設定與決勝結果。
  result() {
    const s = this.sim;
    const { mode, minutes, sets, goal, ai, court } = s?.opt ?? this.opt;
    return {
      id: this.id, opt: { mode, minutes, sets, goal, ai, ...(court === 'small' ? { court } : {}), ...(isTimedMatch(s?.opt ?? this.opt) ? { timed: true } : {}) },
      sc: s ? [...s.score] : [0, 0], st: s ? [...s.sets] : [0, 0],
      so: s?.so ? [...s.so.g] : 0, w: s?.winner ?? -1,
      ...(this.match && { match: this.match }),
    };
  }

  // 比賽旗號直接取自模擬，不另設倒數。罰球只在進球後短暫舉旗、放下。
  flags() {
    const s = this.sim;
    if (s?.opt.mode !== 'standard') return;
    if (s.phase === 'play' || s.phase === 'pen' && s.pen?.ok) return s.signals();
  }

  info() {
    const flags = this.flags();
    return {
      id: this.id, uid: this.uid, name: this.name, opt: this.opt, state: this.state, game: this.game,
      managed: this.managed, held: this.held, assignment: this.assignment,
      ...(flags && { flags, penalty: this.sim.phase === 'pen' }),
      ...(this.match && { match: this.match }),
      names: this.state === 'play' ? this.driverNames() : this.slots.map((c, i) => c?.name || BOTS[i]),
      slots: this.slots.map(c => c ? { n: c.name, off: c.off ? 1 : 0, ready: !!c.ready } : 0),
      result: this.state === 'end' ? this.result() : undefined,
      owner: this.slots.indexOf(this.owner() ?? undefined), score: this.sim?.score || [0, 0],
    };
  }

  notify(c, info = this.info()) {
    const me = this.slots.indexOf(c);
    // 憑證只隨個人回覆傳給該座位，絕不放進全房共用的 info。
    c.send({ t: 'room', r: info, me, seat: me >= 0 ? c.tok : undefined });
  }

  push() {
    const info = this.info();
    for (const c of this.members) this.notify(c, info);
    this.onChange();
  }

  attach(c) {
    c.room = this;
    this.members.add(c);
  }

  take(c, slot, { name = c.name, prefer = 0 } = {}) {
    if (this.state === 'play' || (c.room && c.room !== this) || c.host) return false;
    const old = this.slots.indexOf(c);
    if (old >= 0 && (this.assignment === 'random' || this.match)) return false;
    if (slot == null) {
      if (old >= 0) return false;
      const count = t => this.slots.slice(t * 3, t * 3 + 3).filter(Boolean).length;
      const red = count(0), blue = count(1);
      const side = red === blue ? prefer : red < blue ? 0 : 1;
      slot = [0, 1, 2].map(i => side * 3 + i).find(i => !this.slots[i]);
    }
    if (!Number.isInteger(slot) || slot < 0 || slot >= 6 || this.slots[slot]) return false;
    if (old >= 0) this.slots[old] = null;
    else {
      c.name = name;
      c.confirmed = false;
      c.priorSeat = null;
      c.previousRooms = null;
      c.joined = ++this.order;
      c.tok = token();
      this.attach(c);
    }
    c.ready = false;
    this.slots[slot] = c;
    this.idle = null;
    this.push();
    return true;
  }

  setReady(c, value) {
    if (this.state === 'play' || !this.slots.includes(c) || c.off ||
        typeof value !== 'boolean' || value === c.ready) return;
    c.ready = value;
    this.push();
  }

  rotate() {
    if (!this.managed || this.match || this.state === 'play') return;
    for (const base of [0, 3]) {
      const team = this.slots.slice(base, base + 3);
      if (!team.some(Boolean)) continue;
      // 保留斷線席和原隊別，略過空位，讓下一位飛手擔任前鋒。
      do { team.push(team.shift()); } while (!team[0]);
      for (const c of team) if (c) c.ready = false;
      this.slots.splice(base, 3, ...team);
    }
    // 換好座位才通知客戶端，避免把上一場結算套用到下一位飛手。
    if (this.state === 'end') this.stop();
    else this.push();
  }

  watch(c) {
    if (c.room || this.state === 'lobby') return false;
    this.attach(c);
    this.notify(c);
    this.enterGame(c);
    return true;
  }

  driverNames() {
    return this.drivers.map(d => d.row.n);
  }

  enterGame(c) {
    // 房主可以在終場後更換下一場設定，舊場的結算仍採用原場資料。
    c.send({ t: 'go', game: this.game, opt: this.sim.opt, names: this.driverNames() });
    if (this.final) c.send({ ...this.final, e: [], a: 0 });
    else if (this.held) c.send({ ...this.snapshot([]), a: c.ack || 0 });
  }

  detach(c, reserve = false, now = performance.now()) {
    const i = this.slots.indexOf(c);
    this.members.delete(c);
    c.room = null;
    if (i < 0) return;
    this.driver(i, null);
    neutral(c);
    c.ready = false;
    if (reserve) c.off = now;
    else this.slots[i] = null;
    if (!this.slots.some(Boolean)) this.idle = now;
    this.push();
  }

  restore(c, i) {
    const old = this.slots[i];
    if (!old?.off || c.room || c.host) return false;
    c.name = old.name;
    c.joined = old.joined;
    c.previousRooms = old.previousRooms;
    c.ready = false;
    c.tok = token();
    this.slots[i] = c;
    this.attach(c);
    this.driver(i, c);
    this.push();
    if (this.state === 'play' || (this.state === 'end' && this.participants[i] === c.joined)) this.enterGame(c);
    return true;
  }

  ticketSeat({ id, uid, seat }) {
    const current = this.id === id && this.uid === uid;
    return this.slots.findIndex(c => c && (c.tok === seat || c.priorSeat === seat) &&
      (current || (this.match && Number.isInteger(id) && c.previousRooms?.get(uid) === id)));
  }

  // 只在全輪完賽時由教室搬移。沿用憑證與斷線時刻，避免延長保留期或重連誤認。
  transfer(c, slot, from) {
    (c.previousRooms ??= new Map()).set(from.uid, from.id);
    c.joined = ++this.order;
    c.ready = false;
    this.slots[slot] = c;
    this.idle = null;
    if (!c.off) this.attach(c);
  }

  // 比賽中禁止新玩家補位，同一席最多兩筆紀錄（原玩家與代打電腦）。
  // 交接時只歸入這一段的增量，球機統計仍由 Sim 負責。
  tally(i) {
    const last = this.drivers[i];
    if (!last) return;
    for (const k of ['g', 's', 'k', 'f']) last.row[k] += this.sim.stats[i][k] - last.at[k];
  }

  driver(i, c) {
    if (this.state !== 'play') return;
    if (c) {
      this.participants[i] = c.joined;
      neutral(c);
      c.ack = c.seq = 0;
    }
    const key = i * 2 + (c ? 0 : 1);
    const row = this.rows[key] ??= { i, n: c?.name || BOTS[i], bot: !c, g: 0, s: 0, k: 0, f: 0 };
    if (this.drivers[i]?.row !== row) {
      this.tally(i);
      this.drivers[i] = { row, at: { ...this.sim.stats[i] } };
    }
    this.sim.human[i] = !!c;
    this.sim.inputs[i] = emptyInput();
  }

  start() {
    if (this.held || this.state === 'play' || this.match && this.state === 'end') return;
    this.state = 'play';
    this.game = token();
    this.final = null;
    this.rows = [];
    this.participants = [];
    this.drivers = [];
    this.ev = [];
    this.lastFlags = undefined;
    this.sim = new Sim(this.opt);
    this.sim.start();
    this.slots.forEach((c, i) => {
      if (c) c.ready = false;
      this.driver(i, c && !c.off ? c : null);
    });
    this.push();
    for (const c of this.members) this.enterGame(c);
  }

  setHeld(value) {
    if (this.held === value) return;
    this.held = value;
    if (this.state === 'play') {
      this.ev.length = 0;
      this.slots.forEach((c, i) => {
        if (!c || c.off) return;
        neutral(c);
        c.ack = c.seq;
        this.sim.inputs[i] = emptyInput();
      });
    }
    this.push();
    // 集合與繼續各送一次，集合期間不推進時鐘，也不週期廣播。
    if (this.state === 'play') {
      const sn = this.snapshot([]);
      for (const c of this.members) c.send({ ...sn, a: c.ack || 0 });
    }
  }

  stop() {
    for (const c of this.members) if (!this.slots.includes(c)) {
      this.detach(c);
      c.send({ t: 'watchEnd', uid: this.uid });
    }
    this.state = 'lobby';
    this.sim = this.game = this.final = this.participants = this.drivers = this.rows = this.ev = null;
    this.push();
  }

  input(c, m, now = performance.now()) {
    if (this.held || this.state !== 'play' || this.game !== m.game || !this.slots.includes(c) || c.off ||
        !Number.isSafeInteger(m.q) || m.q <= c.seq) return;
    c.seq = m.q;
    if (m.t === 'neutral') {
      neutral(c);
      c.ack = m.q;
      return;
    }
    if (now - c.lastAt > INPUT_TTL) neutral(c);
    c.lastAt = now;
    if (c.q.length >= 30) c.q.shift();
    c.q.push([m.q, cleanInput(m.i)]);
  }

  snapshot(events) {
    return { ...this.sim.snapshot(), t: 's', game: this.game, k: this.sim.tick, e: events, held: this.held };
  }

  step(now = performance.now()) {
    if (this.held || this.state !== 'play') return;
    const s = this.sim;
    this.slots.forEach((c, i) => {
      if (!c || c.off) return;
      if (c.lastAt !== -Infinity && now - c.lastAt > INPUT_TTL) neutral(c);
      if (c.q.length > 5) c.q.splice(0, c.q.length - 3);
      const q = c.q.shift();
      if (q) [c.ack, c.last] = q;
      s.inputs[i] = c.last;
    });
    const [red, blue] = s.score;
    s.step();
    // 只在角度或待回台數變動時通知大廳，包含最後一台回場的 0°。
    const flags = this.flags();
    if (red !== s.score[0] || blue !== s.score[1] || !!flags !== !!this.lastFlags ||
        flags?.some((f, i) => f.angle !== this.lastFlags[i].angle || f.pending !== this.lastFlags[i].pending)) {
      this.onChange();
    }
    this.lastFlags = flags;
    // 同一快照可能合併兩幀，交接前的播報仍屬於當時的操控者。
    for (const e of s.events) {
      if (['goal', 'save', 'foul', 'stun', 'recall'].includes(e.k)) {
        const driver = this.drivers[e.id];
        const original = e.k === 'save' && typeof e.player === 'boolean' && e.player !== s.human[e.id]
          ? this.rows[2 * e.id + (e.player ? 0 : 1)] : null;
        if (original) {
          // 阻擋要等來球停下才確認。代打期間收到的這一分歸還碰球者。
          original.s++;
          driver.at.s++;
        }
        delete e.player;
        e.name = (original || driver.row).n;
        if (e.k === 'stun') e.byName = this.drivers[e.by].row.n;
      }
      this.ev.push(e);
    }
    s.events.length = 0;
    const ended = s.phase === 'end';
    if (!ended && s.tick % 2 !== 0) return;
    const sn = this.snapshot(this.ev);
    this.ev = [];
    if (ended) {
      this.drivers.forEach((_, i) => this.tally(i));
      sn.rows = this.rows.filter(Boolean);
      this.state = 'end';
      this.final = sn;
      this.onEnd?.(this);
    }
    // 終場即使在奇數幀也送一次。重連可讀取相同結算，不重播歷史事件。
    const body = JSON.stringify(sn).slice(0, -1);
    for (const c of this.members) c.send(body + ',"a":' + (c.ack || 0) + '}', !ended);
    if (ended) this.push();
  }
}
