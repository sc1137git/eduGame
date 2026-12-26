// 同一台教室伺服器共用的分場、集合與匿名賽果。
import { randomInt, randomUUID } from 'node:crypto';
import { Room } from './room.mjs';

export const MAX_ROOMS = 12;
export const MAX_ROSTER = MAX_ROOMS * 6;
const HISTORY_LIMIT = 120;
const seconds = t => Math.round(Math.max(0, t) * 1000) / 1000;

// 投影與下載只選取賽制、比分和人數。房名、姓名、座位與連線資料不列入。
function penalties(s) {
  if (s?.phase === 'play') return [...s.pens];
  const left = [0, 0];
  if (s?.phase === 'pen') {
    for (const q of s.queue) if (!q.so) left[q.team]++;
    if (!s.pen.so && !s.pen.done) left[s.pen.team]++;
  }
  return left;
}

function boardRoom(r) {
  const s = r.sim, pen = s?.pen;
  const online = r.slots.filter(c => c && !c.off);
  const timer = !s ? r.opt.minutes * 60 : s.phase === 'count' || s.phase === 'pause' ? s.timer : s.time;
  return {
    ...r.result(), managed: r.managed, state: r.state,
    online: online.length, ready: online.filter(c => c.ready).length,
    offline: r.slots.filter(c => c?.off).length,
    p: s?.phase ?? 'lobby', tm: seconds(timer), sn: s?.setNo ?? 1,
    pe: penalties(s), ov: s?.over ? 1 : 0,
    pn: pen ? { team: pen.team, so: pen.so ? 1 : 0, live: pen.live ? 1 : 0, t: seconds(pen.t), ...(pen.done ? { done: 1, ok: pen.ok ? 1 : 0 } : {}) } : 0,
  };
}

export class Classroom {
  constructor(onChange, hasTeacher = () => false) {
    this.onChange = onChange;
    this.hasTeacher = hasTeacher;
    this.rooms = new Map();
    this.nextId = 1;
    this.classroom = false;
    this.classId = '';
    this.assignment = 'manual';
    this.roster = [];
    this.waiting = new Set();
    this.held = false;
    this.history = [];
    this.round = 0;
  }

  flags() {
    return {
      classroom: this.classroom, held: this.held, teacher: this.hasTeacher(),
      assignment: this.assignment,
    };
  }

  // 名單只送給遊戲連線。投影端只知道等候人數。
  lobby() {
    return { ...this.flags(), classId: this.classId, roster: this.roster, waiting: Array.from(this.waiting, c => c.name) };
  }

  scoreboard(urls) {
    return {
      ...this.flags(), waitingCount: this.waiting.size, urls,
      rooms: Array.from(this.rooms.values(), boardRoom), history: [...this.history],
    };
  }

  record(r) {
    this.history.push({ ...r.result(), round: ++this.round });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  create(name, opt, managed) {
    if (this.rooms.size >= MAX_ROOMS || (this.classroom && !managed)) return null;
    const id = this.nextId++;
    const r = new Room(id, name || '第 ' + id + ' 場', opt, managed, this.onChange,
      room => this.record(room), this.assignment);
    r.held = this.held;
    this.rooms.set(id, r);
    this.onChange();
    return r;
  }

  prepare(count, opt, roster = [], assignment = 'manual') {
    if (this.rooms.size || !Number.isInteger(count) || count < 1 || count > MAX_ROOMS) return false;
    this.classroom = true;
    this.classId = randomUUID();
    this.roster = roster;
    this.assignment = assignment;
    for (let i = 0; i < count; i++) this.create('', { ...opt }, true);
    return true;
  }

  used(name) {
    for (const c of this.waiting) if (c.name === name) return true;
    for (const r of this.rooms.values()) if (r.slots.some(c => c?.name === name)) return true;
    return false;
  }

  addNames(names) {
    if (!this.classroom || !this.roster.length || !names.length || this.roster.length + names.length > MAX_ROSTER ||
        names.some(name => this.roster.includes(name) || this.used(name))) return false;
    this.roster = [...this.roster, ...names];
    this.onChange();
    return true;
  }

  nameError(name) {
    if (!name) return '請先填寫姓名。';
    if (name.length > 10) return '請將姓名縮短到 10 字以內。';
    if (!this.roster.length) return '';
    if (!this.roster.includes(name)) return '請選擇老師名單上的姓名。';
    if (this.used(name)) return '這個姓名已有人入座、排隊或正在重連。請選自己的姓名。';
    return '';
  }

  get freeSeats() {
    let total = 0;
    for (const r of this.rooms.values()) if (r.managed) total += r.slots.filter(s => !s).length;
    return total;
  }

  wait(c, name) {
    if (c.host || c.room) return '請先離開目前的場地再排隊。';
    if (this.waiting.has(c)) return c.name === name ? '' : '請先取消排隊再更換姓名。';
    if (!this.hasTeacher()) return '老師尚未上線，請稍後再排隊。';
    if (this.playing) return '請等所有比賽結束再排隊。';
    const error = this.nameError(name);
    if (error) return error;
    if (this.freeSeats <= this.waiting.size) return '目前沒有可分配的座位，請等老師開場。';
    c.name = name;
    this.waiting.add(c);
    this.onChange();
    return '';
  }

  cancelWait(c) {
    if (this.waiting.delete(c)) this.onChange();
  }

  openRoom() {
    let best = null, min = 6;
    for (const r of this.rooms.values()) {
      if (!r.managed || r.state === 'play') continue;
      // 斷線保留席也占一個位置。同人數時先填房號較小的房間。
      const count = r.slots.filter(Boolean).length;
      if (count < min) { best = r; min = count; }
    }
    return best;
  }

  quickJoin(c, name = c.name) {
    if (c.host || c.room || this.assignment === 'random' || this.waiting.has(c) ||
        this.freeSeats <= this.waiting.size || this.nameError(name)) return false;
    return this.openRoom()?.take(c, undefined, { name }) ?? false;
  }

  shuffle() {
    if (this.playing || this.held) return false;
    const list = [...this.waiting];
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    // 先填人數最少的場，再填場內人數少的隊。兩隊同人數時優先補全班人數少的一邊。
    let balance = 0;
    for (const r of this.rooms.values()) if (r.managed) {
      r.slots.forEach((c, i) => { if (c) balance += i < 3 ? 1 : -1; });
    }
    for (const c of list) {
      const r = this.openRoom();
      if (!r || !r.take(c, undefined, { prefer: balance > 0 ? 1 : 0 })) return false;
      balance += r.slots.indexOf(c) < 3 ? 1 : -1;
      this.waiting.delete(c);
    }
    return true;
  }

  get playing() {
    for (const r of this.rooms.values()) if (r.state === 'play') return true;
    return false;
  }

  startAll() {
    if (this.held || this.playing) return false;
    for (const r of this.rooms.values()) if (r.slots.some(c => c && !c.off)) r.start();
    return true;
  }

  hold(value) {
    // 停賽和集合可能從不同主控同時送達，全部停賽後不再凍結候場。
    if (typeof value !== 'boolean' || value === this.held || (value && !this.playing)) return;
    this.held = value;
    for (const r of this.rooms.values()) r.setHeld(value);
  }

  stopAll() {
    this.held = false;
    for (const r of this.rooms.values()) {
      if (r.state === 'play') {
        r.held = false;
        r.stop();
      } else r.setHeld(false);
    }
  }

  setOptions(opt) {
    if (this.playing || this.held) return false;
    for (const r of this.rooms.values()) if (r.managed) {
      r.opt = { ...opt };
      for (const c of r.slots) if (c) c.ready = false;
      if (r.state === 'end') r.stop();
      else r.push();
    }
    return true;
  }

  rotate() {
    if (this.playing) return false;
    for (const r of this.rooms.values()) r.rotate();
    return true;
  }

  close(r) {
    this.rooms.delete(r.id);
    for (const c of r.members) {
      c.room = null;
      c.tok = c.priorSeat = null;
      c.confirmed = c.ready = false;
      c.send({ t: 'closed', uid: r.uid });
    }
    r.members.clear();
    if (![...this.rooms.values()].some(room => room.managed)) {
      this.classId = '';
      this.roster = [];
      this.assignment = 'manual';
    }
    // 關閉部分場地後，仍按原登記順序保留可分配的人數。
    for (const c of [...this.waiting].slice(this.freeSeats)) {
      this.cancelWait(c);
      c.send({ t: 'waiting', name: '' });
    }
    if (!this.rooms.size) this.classroom = this.held = false;
    else if (!this.playing) this.hold(false);
    this.onChange();
  }

  reset() {
    if (this.playing) return false;
    for (const r of this.rooms.values()) if (r.managed) this.close(r);
    this.classroom = false;
    this.hold(false);
    this.history = [];
    this.round = 0;
    this.onChange();
    return true;
  }
}
