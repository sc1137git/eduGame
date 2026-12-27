// 無人機足球：比賽模擬核心（伺服器與瀏覽器共用，沒有任何畫面程式）
// 座標：x 左右、y 高度、z 球場長邊。紅隊守 +z 端、往 -z 進攻；藍隊相反。

export const DT = 1 / 60;
// 每次模擬推進一幀。以幀數倒數，避免殘餘小數讓比賽多出一幀。
export const countDown = (seconds, dt = DT) => dt === DT
  ? Math.max(0, Math.round(seconds / DT) - 1) * DT
  : Math.max(0, seconds - dt);
export const G = 9.81;
export const ARENA = { hx: 3.5, h: 5, hz: 7 };      // 14 × 7 × 5 公尺（FAI F9A-A 建議尺寸）
export const BALL_R = 0.2;                           // 40 公分球機
export const RING = { y: 3.0, z: 5.5, tube: 0.1 };   // 球門中心高度為本遊戲設定，離底線 1.5 公尺
// 每場持有自己的場地設定，方便同時開新手小場和原場。
export const SMALL_ARENA = Object.freeze({ hx: 2.5, h: 3.5, hz: 4.5 });
export const SMALL_RING = Object.freeze({ y: 2, z: 3.2, tube: RING.tube });
export const RING_INNER = { easy: 0.55, std: 0.3 };  // 新手大球門／正式 60 公分內徑
export const TEAM_NAME = ['紅隊', '藍隊'];
export const ROLE_NAME = ['前鋒', '防守', '防守'];
export const PEN_LIMIT = 5, SHOOTOUT_LIMIT = 16, GOLDEN_SECONDS = 60;
export const ROOM_MODES = ['attack', 'standard'];
// 到點收場僅適用於單局比賽。其他玩法及三局兩勝維持原有規則。
export const isTimedMatch = opt => opt.timed === true && opt.sets === 1 && ROOM_MODES.includes(opt.mode);
export const parked = (pen, id) => !!pen && id !== pen.sid && id !== pen.did;

export const GEARS = [
  { name: '慢速', tilt: 0.26, climb: 1.7, yaw: 1.9 },
  { name: '標準', tilt: 0.42, climb: 2.5, yaw: 2.6 },
  { name: '高速', tilt: 0.60, climb: 3.3, yaw: 3.3 },
];

export const MODES = {
  attack: { name: '全攻擊球', desc: '六台都能得分，可以衝刺撞人' },
  standard: { name: '標準攻守', desc: '只有前鋒能得分，犯規要罰球' },
  free: { name: '自由練習', desc: '沒有對手，慢慢練穿環' },
  atk: { name: '練習攻球門', desc: '球門從地上升起，一個一個穿過去' },
  def: { name: '練習守球門', desc: '站在球門前，把飛來的球機撞開' },
};

export const TRAIN_MODES = { atk: '攻球門', def: '守球門' };
export const DEFAULTS = { mode: 'attack', minutes: 3, sets: 1, goal: 'easy', ai: 1 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const attackDir = (team) => (team === 0 ? -1 : 1);      // 進攻方向（z）
export const hasGoal = (cfg, team) => cfg.goals?.[team] !== false;
export const emptyInput = () => ({ t: 0, y: 0, p: 0, r: 0, b: 0, g: 1 });

export function cleanInput(i) {
  const n = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0);
  return { t: n(i?.t), y: n(i?.y), p: n(i?.p), r: n(i?.r), b: i?.b === true || i?.b === 1 ? 1 : 0, g: [0, 1, 2].includes(i?.g) ? i.g : 1 };
}

export function makeDrone(id, team, role) {
  return {
    id, team, role, x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0,
    yaw: 0, yr: 0, pit: 0, rol: 0,           // 機頭方向、轉速、前傾、右傾
    boost: 1, bt: 0, stun: 0, wash: 0,       // 衝刺電量、衝刺剩餘秒、失控剩餘秒、下洗強度
    armed: true, ringT: 0, bench: false,
  };
}

// 只推進一台球機。瀏覽器端用同一支函式做「先動再校正」，手感才不會有延遲。
export function stepDrone(d, inp, cfg, dt, ev) {
  if (d.bench || d.off) return;
  const gear = GEARS[inp.g] || GEARS[1];
  const ctl = d.stun > 0 ? 0.12 : 1;
  if (d.stun > 0) d.stun = countDown(d.stun, dt);

  // 衝刺
  if (cfg.boost) {
    if (d.bt > 0) d.bt = countDown(d.bt, dt);
    else d.boost = Math.min(1, d.boost + dt / 4);
    if (inp.b && !d.pb && d.bt <= 0 && d.boost >= 0.999 && d.stun <= 0) {
      d.bt = 0.55; d.boost = 0;
      if (ev) ev.push({ k: 'boost', id: d.id });
    }
    d.pb = inp.b;
  }
  const boosting = d.bt > 0;

  // 姿態：搖桿決定目標傾角，機身要一點時間才傾過去，這就是慣性的來源
  const tilt = gear.tilt * (boosting ? 1.25 : 1);
  const k = 1 - Math.exp(-dt / 0.11);
  d.pit += (inp.p * tilt * ctl - d.pit) * k;
  d.rol += (inp.r * tilt * ctl - d.rol) * k;
  d.yr += (inp.y * gear.yaw * ctl - d.yr) * (1 - Math.exp(-dt / 0.09));
  d.yaw = wrap(d.yaw - d.yr * dt);

  const s = Math.sin(d.yaw), c = Math.cos(d.yaw);
  const fx = -s, fz = -c, rx = c, rz = -s;                 // yaw = 0 時機頭朝 -z
  const af = G * Math.tan(d.pit), ar = G * Math.tan(d.rol);
  let ax = fx * af + rx * ar, az = fz * af + rz * ar;
  if (boosting) { ax += fx * 13; az += fz * 13; }
  // 空氣阻力：低速線性、高速平方
  const sp = Math.hypot(d.vx, d.vz);
  const drag = 0.85 + 0.09 * sp;
  d.vx += (ax - d.vx * drag) * dt;
  d.vz += (az - d.vz * drag) * dt;

  // 高度：放開油門會自動定高；失控時會往下掉
  if (d.stun > 0) d.vy -= 5.5 * dt;
  else {
    const want = inp.t * gear.climb;
    d.vy += clamp((want - d.vy) * 7, -11, 11) * dt;
  }
  if (d.wash > 0) d.vy -= d.wash * 7.5 * dt;               // 上方有別台：被下洗氣流往下壓

  d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
  collideArena(d, cfg, ev);
}

function bounce(d, nx, ny, nz, e, kind, ev) {
  const vn = d.vx * nx + d.vy * ny + d.vz * nz;
  if (vn >= 0) return;
  d.vx -= (1 + e) * vn * nx; d.vy -= (1 + e) * vn * ny; d.vz -= (1 + e) * vn * nz;
  // 擦撞時略減切線速度
  const f = 0.97; d.vx *= f; d.vz *= f;
  if (-vn > 0.55 && ev) ev.push({ k: kind, id: d.id, v: +(-vn).toFixed(2), nx: +nx.toFixed(2), ny: +ny.toFixed(2), nz: +nz.toFixed(2) });
}

export function collideArena(d, cfg, ev) {
  const R = BALL_R, A = cfg.A || ARENA;
  if (d.x > A.hx - R) { d.x = A.hx - R; bounce(d, -1, 0, 0, 0.45, 'wall', ev); }
  if (d.x < -A.hx + R) { d.x = -A.hx + R; bounce(d, 1, 0, 0, 0.45, 'wall', ev); }
  if (d.z > A.hz - R) { d.z = A.hz - R; bounce(d, 0, 0, -1, 0.45, 'wall', ev); }
  if (d.z < -A.hz + R) { d.z = -A.hz + R; bounce(d, 0, 0, 1, 0.45, 'wall', ev); }
  if (d.y < R) { d.y = R; bounce(d, 0, 1, 0, 0.35, 'floor', ev); }
  if (d.y > A.h - R) { d.y = A.h - R; bounce(d, 0, -1, 0, 0.3, 'wall', ev); }
  // 練習關卡：球門位置、方向、大小都不固定
  if (cfg.rings) {
    for (const g of cfg.rings) {
      if (g.up < 0.98) continue;
      const s = Math.sin(g.yaw), c = Math.cos(g.yaw), rx = d.x - g.x, rz = d.z - g.z, lz = rx * s + rz * c;
      if (Math.abs(lz) > R + RING.tube) continue;
      const lx = rx * c - rz * s, dy = d.y - g.y, rad = Math.hypot(lx, dy); if (rad < 1e-4) continue;
      const dr = rad - g.inner - RING.tube, dist = Math.hypot(dr, lz), min = R + RING.tube;
      if (dist >= min || dist < 1e-5) continue;
      const nr = dr / dist, nl = (lx / rad) * nr, ny = (dy / rad) * nr, nf = lz / dist, nx = nl * c + nf * s, nz = -nl * s + nf * c, push = min - dist;
      d.x += nx * push; d.y += ny * push; d.z += nz * push; bounce(d, nx, ny, nz, 0.35, 'ring', ev);
    }
    return;
  }
  // 球門：甜甜圈形狀
  const ring = cfg.ring || RING;
  const tube = ring.tube, maj = cfg.inner + tube;
  for (const team of [0, 1]) {
    if (!hasGoal(cfg, team)) continue;
    const gz = -attackDir(team) * ring.z;
    const dz = d.z - gz;
    if (Math.abs(dz) > R + tube) continue;
    const dy = d.y - ring.y, rad = Math.hypot(d.x, dy);
    if (rad < 1e-4) continue;
    const ux = d.x / rad, uy = dy / rad, dr = rad - maj;
    const dist = Math.hypot(dr, dz), min = R + tube;
    if (dist < min && dist > 1e-5) {
      const nr = dr / dist, nz = dz / dist, nx = ux * nr, ny = uy * nr;
      const push = min - dist;
      d.x += nx * push; d.y += ny * push; d.z += nz * push;
      bounce(d, nx, ny, nz, 0.35, 'ring', ev);
    }
  }
}

export function simConfig(opt) {
  const inner = RING_INNER[opt.goal] || RING_INNER.easy;
  const small = opt.court === 'small';
  return {
    A: small ? SMALL_ARENA : ARENA, ring: small ? SMALL_RING : RING, small,
    inner: small && opt.goal === 'easy' ? 0.7 : inner,
    boost: opt.mode !== 'standard',
  };
}

export class Sim {
  constructor(opt = {}) {
    this.opt = { ...DEFAULTS, ...opt };
    this.cfg = simConfig(this.opt);
    this.drones = [];
    for (let i = 0; i < 6; i++) this.drones.push(makeDrone(i, i < 3 ? 0 : 1, i % 3));
    this.human = new Array(6).fill(false);
    this.inputs = this.drones.map(emptyInput);
    this.brains = this.drones.map((d) => newBrain(d));
    this.stats = this.drones.map(() => ({ g: 0, s: 0, k: 0, f: 0 }));  // 進球、阻擋、撞停、犯規
    this.score = [0, 0]; this.sets = [0, 0]; this.setNo = 1;
    this.pens = [0, 0];                     // 待罰球數
    this.phase = 'ready'; this.timer = 0; this.time = 0; this.tick = 0;
    this.pen = null; this.winner = -1; this.events = [];
    this.prev = this.drones.map(() => 0); this.thru = this.drones.map(() => 0); this.front = [];
    this.lastHit = this.drones.map(() => ({ by: -1, t: -9 }));
    if (this.opt.mode === 'free') for (let i = 1; i < 6; i++) this.drones[i].bench = true;
    this.place();
  }

  place() {
    for (const d of this.drones) {
      if (d.bench) { d.x = 0; d.y = -50; d.z = 0; continue; }
      const own = -attackDir(d.team);
      Object.assign(d, { x: [0, -1.1, 1.1][d.role] * own, y: BALL_R, z: own * (this.cfg.A.hz - (this.cfg.small ? 0.5 : 0.7)), vx: 0, vy: 0, vz: 0,
        yaw: d.team === 0 ? 0 : Math.PI, yr: 0, pit: 0, rol: 0, boost: 1, bt: 0, stun: 0, wash: 0,
        armed: true, ringT: 0, outT: 0, saveT: 0, off: false, pb: 0 });
      this.brains[d.id] = newBrain(d);
      this.prev[d.id] = d.z; this.thru[d.id] = 0; this.front[d.id] = true;
    }
  }

  start() {
    this.so = null; this.queue = []; this.tick = 0; this.events.length = 0;
    this.score = [0, 0]; this.sets = [0, 0]; this.setNo = 1; this.pens = [0, 0]; this.winner = -1;
    this.stats = this.drones.map(() => ({ g: 0, s: 0, k: 0, f: 0 }));
    this.beginSet();
  }
  beginSet() {
    this.score = [0, 0]; this.pens = [0, 0]; this.over = false; this.pen = null;
    this.place(); this.phase = 'count'; this.timer = 3.6; this.time = this.opt.minutes * 60;
  }
  ev(k, o = {}) { this.events.push({ k, ...o }); }

  canScore(d) { return this.opt.mode !== 'standard' || d.role === 0; }
  eligible(d) {
    return this.canScore(d) && (this.opt.mode === 'standard'
      ? this.drones.every(q => q.team !== d.team || q.armed)
      : d.armed);
  }

  step() {
    if (this.phase === 'end') return;
    this.tick++;
    const dt = DT;
    if (this.phase === 'count') {
      const a = Math.ceil(this.timer); this.timer = countDown(this.timer); const b = Math.ceil(this.timer);
      if (a !== b && b > 0 && b <= 3) this.ev('beep', { n: b });
      if (this.timer <= 0) { this.phase = 'play'; this.ev('go'); }
    } else if (this.phase === 'play') {
      if (this.opt.mode !== 'free') {
        const a = Math.ceil(this.time); this.time = countDown(this.time); const b = Math.ceil(this.time);
        if (a !== b && b > 0 && b <= 10) this.ev('tick', { n: b });
        if (this.time <= 0) { this.time = 0; this.endRegular(); }
      } else this.time += dt;
    } else if (this.phase === 'pen') this.stepPenaltyClock();
    else if (this.phase === 'pause') { this.timer = countDown(this.timer); if (this.timer <= 0) this.next(); }

    const live = this.phase === 'play' || (this.phase === 'pen' && this.pen.live);
    if (!live) return;
    for (const d of this.drones) {
      if (d.bench || d.off) continue;
      const inp = this.human[d.id] ? this.inputs[d.id] : think(this, d, this.brains[d.id], dt);
      stepDrone(d, inp, this.cfg, dt, this.events);
    }
    this.collideDrones();
    this.wash();
    this.checkGoals();
    if (this.opt.mode === 'standard' && (this.phase === 'play' || this.pen?.live)) this.checkRingFoul(dt);
    if (this.phase === 'play' && this.opt.mode !== 'free') this.referee(dt);
    for (const d of this.drones) this.prev[d.id] = d.z;
  }

  // AI 裁判：得分後 5 秒還沒退回中線就警告，之後每 4 秒再警告一次
  referee(dt) {
    for (const d of this.drones) {
      if (d.armed) { d.outT = 0; continue; }
      const was = d.outT || 0; d.outT = was + dt;
      const n = (t) => (t < 5 ? 0 : 1 + Math.floor((t - 5) / 4));
      if (n(d.outT) > n(was)) this.ev('recall', { id: d.id, n: n(d.outT) });
    }
  }

  collideDrones() {
    const D = this.drones;
    let touched = 0;
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
      const a = D[i], b = D[j];
      if (a.bench || b.bench || a.off || b.off) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, dist = Math.hypot(dx, dy, dz);
      if (dist >= BALL_R * 2 || dist < 1e-5) continue;
      touched |= (1 << i) | (1 << j);
      const nx = dx / dist, ny = dy / dist, nz = dz / dist, push = (BALL_R * 2 - dist) / 2;
      a.x -= nx * push; a.y -= ny * push; a.z -= nz * push;
      b.x += nx * push; b.y += ny * push; b.z += nz * push;
      const va = a.vx * nx + a.vy * ny + a.vz * nz, vb = b.vx * nx + b.vy * ny + b.vz * nz, rel = va - vb;
      if (rel <= 0) continue;
      const az = a.vz, bz = b.vz;
      const J = rel * 0.5 * 1.7;
      a.vx -= J * nx; a.vy -= J * ny; a.vz -= J * nz;
      b.vx += J * nx; b.vy += J * ny; b.vz += J * nz;
      if (rel > 0.5) this.ev('hit', { a: i, b: j, v: +rel.toFixed(2), nx: +nx.toFixed(2), ny: +ny.toFixed(2), nz: +nz.toFixed(2) });
      this.lastHit[i] = { by: j, t: this.tick }; this.lastHit[j] = { by: i, t: this.tick };
      // 全攻擊球：衝刺撞中對手會讓對方短暫失控
      if (this.cfg.boost && a.team !== b.team && rel > 3.2) {
        const A = a.bt > 0, B = b.bt > 0;
        // 雙方等速衝刺互相抵銷，只彈開，不依編號決定誰失控。
        const tied = A && B && Math.abs(va + vb) < 1e-9;
        const hitB = A && (!B || va > -vb), victim = hitB ? b : B ? a : null, by = hitB ? a : b;
        if (!tied && victim && victim.stun <= 0) {
          victim.stun = 0.9; victim.bt = 0; this.stats[by.id].k++;
          this.ev('stun', { id: victim.id, by: by.id });
        }
      }
      // 阻擋：在自家球門前 2 公尺撞開能得分的對手
      if (a.team !== b.team && rel > 1.4) for (const [p, q] of [[a, b], [b, a]]) {
        const dir = attackDir(q.team), gz = dir * this.cfg.ring.z;
        // 只記從正面或側面攔下的進攻，不能從後方把前鋒推進門還加分。
        if ((q === a ? az : bz) * dir <= 0 || (q.z - p.z) * dir > 1e-9) continue;
        if (q.z * dir >= this.cfg.ring.z + BALL_R - 1e-9) continue;
        if (this.eligible(q) && Math.hypot(q.x, q.y - this.cfg.ring.y, q.z - gz) < 2 && (p.saveT || -999) < this.tick - 240) {
          p.saveT = this.tick; this.stats[p.id].s++; this.ev('save', { id: p.id });
        }
      }
    }
    // 分離重疊的球機後，不能把靠牆的一台擠出場外。
    if (touched) for (const d of D) if (touched & (1 << d.id)) collideArena(d, this.cfg, this.events);
  }

  wash() {
    for (const d of this.drones) d.wash = 0;
    for (const lo of this.drones) for (const hi of this.drones) {
      if (lo === hi || lo.bench || hi.bench || lo.off || hi.off) continue;
      const dy = hi.y - lo.y; if (dy < 0.3 || dy > 1.8) continue;
      const h = Math.hypot(hi.x - lo.x, hi.z - lo.z); if (h > 0.45) continue;
      lo.wash = Math.max(lo.wash, (1 - h / 0.45) * (1 - (dy - 0.3) / 1.5));
    }
  }

  checkGoals() {
    // 一幀內的回場、整顆穿環依跨線時刻結算，不能由座位順序決定勝負。
    const crossings = [];
    for (const d of this.drones) {
      if (d.bench || d.off || (this.pen && d.id !== this.pen.sid)) continue;
      const dir = attackDir(d.team), from = this.prev[d.id] * dir, to = d.z * dir;
      if (to < 0 && (!d.armed || from >= 0)) {
        crossings.push({ d, back: true, at: from <= 0 ? 0 : from / (from - to) });
      }
      if (!hasGoal(this.cfg, 1 - d.team)) continue;
      // 從門後回來必須先整顆回到門前。半顆折返或繞過門框都不算進球。
      if (from >= this.cfg.ring.z + BALL_R) this.front[d.id] = false;
      if (Math.min(from, to) <= this.cfg.ring.z - BALL_R) this.front[d.id] = true;
      if (from < this.cfg.ring.z && to >= this.cfg.ring.z) {
        this.thru[d.id] = this.front[d.id] && Math.hypot(d.x, d.y - this.cfg.ring.y) < this.cfg.inner;
      }
      if (to < this.cfg.ring.z) this.thru[d.id] = false;
      if (to >= this.cfg.ring.z + BALL_R) {
        this.front[d.id] = false;
        if (!this.thru[d.id]) continue;
        this.thru[d.id] = false;
        if (this.pen) return this.finishPenalty(true);
        crossings.push({ d, back: false, at: (this.cfg.ring.z + BALL_R - from) / (to - from) });
      }
    }
    crossings.sort((a, b) => a.at - b.at);
    for (let start = 0; start < crossings.length;) {
      let end = start + 1;
      // 同一瞬間先算回場，再判所有進球。忽略鏡像運算的浮點誤差。
      while (end < crossings.length && crossings[end].at - crossings[start].at <= 1e-9) end++;
      for (let i = start; i < end; i++) {
        const { d, back } = crossings[i];
        if (!back || d.armed) continue;
        d.armed = true;
        if (this.opt.mode !== 'standard') this.ev('armed', { id: d.id });
        else if (this.drones.every(q => q.team !== d.team || q.armed)) this.ev('armed', { id: d.team * 3, team: d.team });
      }
      for (let i = start; i < end; i++) {
        const { d, back, at } = crossings[i];
        if (!back) this.goalBy(d, at);
      }
      // 黃金球完全同時進球，兩隊都計分，若平手就繼續。
      if (this.over && this.score[0] !== this.score[1]) return this.closeSet();
      start = end;
    }
  }

  goalBy(d, at = 1) {
    if (!this.canScore(d)) { this.ev('nogoal', { id: d.id, why: 'role' }); return; }
    const std = this.opt.mode === 'standard';
    if (!this.eligible(d)) {
      this.ev('nogoal', { id: d.id, why: 'arm' });
      if (std) this.foul(d, 'early');
      return;
    }
    this.score[d.team]++; this.stats[d.id].g++;
    this.ev('goal', { id: d.id, team: d.team });
    if (std) {
      // 得分當下已在己方半場的隊友視為已回場。其餘各自退回一次即可。
      for (const q of this.drones) if (q.team === d.team) {
        const z0 = this.prev[q.id], dir = attackDir(q.team);
        const z = (z0 + (q.z - z0) * at) * dir;
        q.armed = z < 0 || (Math.abs(z) <= 1e-9 && (q.z - z0) * dir < 0);
      }
    } else d.armed = false;
  }

  foul(d, why) {
    const to = 1 - d.team, awarded = !isTimedMatch(this.opt) && this.pens[to] < PEN_LIMIT;
    this.stats[d.id].f++;
    if (awarded) this.pens[to]++;
    this.ev('foul', { id: d.id, why, to, awarded });
  }

  checkRingFoul(dt) {
    for (const d of this.drones) {
      if (d.role === 0 || d.off || d.bench) continue;
      const gz = -attackDir(d.team) * this.cfg.ring.z;
      const inRing = Math.abs(d.z - gz) < 0.22 && Math.hypot(d.x, d.y - this.cfg.ring.y) < this.cfg.inner;
      // 連續堵門的冷卻照實際比賽時間經過，離環也會倒數。
      if (d.ringT < 0) { d.ringT = -countDown(-d.ringT, dt) || 0; continue; }
      if (!inRing) { d.ringT = Math.max(0, d.ringT - dt * 2); continue; }
      const was = d.ringT; d.ringT += dt;
      if (was < 0.4 && d.ringT >= 0.4) this.ev('warn', { id: d.id });
      if (d.ringT >= 1.5 - 1e-9) {
        if (this.pen) {
          // 罰球不遞迴追加罰球，堵門就把守門者移出環口。
          d.ringT = 0;
          // 移到遠離主罰者的側邊，避免裁判移位本身造成撞擊或阻擋得分。
          const side = this.drones[this.pen.sid].x >= 0 ? -1 : 1;
          Object.assign(d, { x: side * (this.cfg.inner + 0.65), z: gz, vx: 0, vy: 0, vz: 0, pit: 0, rol: 0 });
          this.ev('pushed', { id: d.id });
        } else {
          d.ringT = -2;
          this.foul(d, 'ring');
        }
      }
    }
  }

  // 一局時間到
  endRegular() {
    this.ev('whistle', { long: 1 });
    if (isTimedMatch(this.opt)) return this.closeSet();
    if (this.opt.mode === 'attack') {
      if (this.score[0] === this.score[1] && !this.over) { this.over = true; this.time = GOLDEN_SECONDS; this.ev('golden'); return; }
      this.closeSet(); return;
    }
    // 標準：先把犯規得到的罰球踢完
    this.queue = [];
    for (const t of [0, 1]) for (let i = 0; i < Math.min(PEN_LIMIT, this.pens[t]); i++) this.queue.push({ team: t, so: false });
    this.afterPenalties();
  }
  afterPenalties() {
    if (this.queue.length) return this.startPenalty(this.queue.shift());
    const last = this.opt.sets === 1 || this.setNo >= this.opt.sets;
    const s = [...this.sets];
    if (this.score[0] !== this.score[1]) s[this.score[0] > this.score[1] ? 0 : 1]++;
    if (last && s[0] === s[1]) {                                   // 整場平手：點球大戰
      if (!this.so) { this.so = { n: 0, g: [0, 0] }; this.ev('shootout'); }
      // 雙方各踢完三球，之後每一對都踢完才判勝負。
      const o = this.so;
      const decided = (o.n >= 6 && o.n % 2 === 0 && o.g[0] !== o.g[1]) || o.n >= SHOOTOUT_LIMIT;
      if (!decided) { const team = o.n % 2; o.n++; return this.startPenalty({ team, so: true }); }
    }
    this.closeSet();
  }
  startPenalty(q) {
    this.phase = 'pen';
    this.pen = { ...q, sid: q.team * 3, did: (1 - q.team) * 3 + 1, live: false, t: 2.6 };
    this.place();
    for (const d of this.drones) {
      const own = -attackDir(d.team);
      d.off = parked(this.pen, d.id);
      if (d.id === this.pen.sid) Object.assign(d, { x: 0, y: 1.8, z: 0 });
      else if (d.id === this.pen.did) Object.assign(d, { x: 0, y: this.cfg.ring.y, z: own * (this.cfg.ring.z - 1.1) });
      else Object.assign(d, { x: (d.role === 2 ? 1 : -1) * (this.cfg.A.hx - 0.5), z: own * (d.team === q.team ? 3 : 0.9) });
      this.prev[d.id] = d.z;
    }
    this.ev('penalty', { team: q.team, so: q.so ? 1 : 0 });
  }
  stepPenaltyClock() {
    const p = this.pen; p.t = countDown(p.t);
    if (p.done) { if (p.t <= 0) this.afterPenalties(); return; }
    if (!p.live) { if (p.t <= 0) { p.live = true; p.t = 10; this.ev('go'); } return; }
    if (p.t <= 0) this.finishPenalty(false);
  }
  finishPenalty(ok) {
    const p = this.pen; p.live = false; p.done = true; p.t = 1.8; p.ok = ok;
    if (ok) { this.stats[p.sid].g++; if (p.so) this.so.g[p.team]++; else this.score[p.team]++; }
    this.ev('penend', { team: p.team, ok: ok ? 1 : 0 });
  }

  closeSet() {
    const [a, b] = this.score, w = a > b ? 0 : b > a ? 1 : -1;
    if (w >= 0) this.sets[w]++;
    const need = Math.floor(this.opt.sets / 2) + 1;
    let over = this.setNo >= this.opt.sets || this.sets[0] >= need || this.sets[1] >= need;
    this.pen = null;
    for (const d of this.drones) d.off = false;
    if (over) {
      this.winner = this.opt.sets === 1 ? w : this.sets[0] > this.sets[1] ? 0 : this.sets[1] > this.sets[0] ? 1 : -1;
      if (this.winner < 0 && this.so && this.so.g[0] !== this.so.g[1]) this.winner = this.so.g[0] > this.so.g[1] ? 0 : 1;
      this.phase = 'end'; this.ev('end', { w: this.winner });
    } else { this.phase = 'pause'; this.timer = 8; this.ev('setend', { w }); }
  }
  next() { this.setNo++; this.beginSet(); }

  // 給瀏覽器的狀態。數字取到小數三位，省流量。
  snapshot() {
    const r = (v) => Math.round(v * 1000) / 1000;
    return {
      p: this.phase, tm: r(this.phase === 'count' || this.phase === 'pause' ? this.timer : this.time), sc: this.score, st: this.sets, sn: this.setNo,
      pe: this.pens, ov: this.over ? 1 : 0, w: this.winner, h: this.human.map((v) => (v ? 1 : 0)),
      pn: this.pen ? { team: this.pen.team, so: this.pen.so ? 1 : 0, live: this.pen.live ? 1 : 0, t: r(Math.max(0, this.pen.t)), sid: this.pen.sid, did: this.pen.did } : 0,
      so: this.so ? this.so.g : 0,
      d: this.drones.map((d) => [r(d.x), r(d.y), r(d.z), r(d.vx), r(d.vy), r(d.vz), r(d.yaw), r(d.yr), r(d.pit), r(d.rol), r(d.boost), r(d.bt), r(d.stun), r(d.wash), d.armed ? 1 : 0, r(d.ringT), d.pb ? 1 : 0]),
      s: this.phase === 'end' ? this.stats : 0,
    };
  }
}

export function unpackDrone(d, a) {
  [d.x, d.y, d.z, d.vx, d.vy, d.vz, d.yaw, d.yr, d.pit, d.rol, d.boost, d.bt, d.stun, d.wash, , d.ringT, d.pb] = a;
  d.armed = !!a[14]; return d;
}

// ───────────── 電腦對手 ─────────────
const SKILL = [
  { gear: 0, react: 0.5, err: 0.42, boost: 0.1, push: 0.7, rest: 20, gap: 1.5 },
  { gear: 1, react: 0.28, err: 0.22, boost: 0.4, push: 0.85, rest: 11, gap: 1.25 },
  { gear: 2, react: 0.12, err: 0.08, boost: 0.9, push: 1, rest: 4, gap: 1.05 },
];
// 想要的速度 → 搖桿量（練習關卡的球機用）
export function steer(d, wx, wy, wz, face) {
  const ax = (wx - d.vx) * 0.6, az = (wz - d.vz) * 0.6, s = Math.sin(d.yaw), c = Math.cos(d.yaw), cl = (v) => clamp(v, -1, 1);
  return { p: cl(-s * ax - c * az), r: cl(c * ax - s * az), t: cl(wy / GEARS[2].climb), y: cl(-wrap(face - d.yaw) * 1.8), b: 0, g: 2 };
}
function newBrain(d) { return { t: 0, tx: 0, ty: 1.5, tz: 0, face: null, ph: d.id * 1.7, state: 'line', side: d.id % 2 ? 1 : -1, wait: 0 }; }

function think(sim, d, b, dt) {
  const sk = SKILL[sim.opt.ai] || SKILL[1];
  b.t -= dt; b.ph += dt; b.wait -= dt;
  if (b.t <= 0) { b.t = sk.react * (0.7 + Math.random() * 0.6); decide(sim, d, b, sk); }
  // 小場邊界比原場近，假動作與繞門的目標也要落在場內。
  if (sim.cfg.small) {
    const { hx, h, hz } = sim.cfg.A;
    b.tx = clamp(b.tx, -hx + BALL_R, hx - BALL_R);
    b.ty = clamp(b.ty, BALL_R, h - BALL_R);
    b.tz = clamp(b.tz, -hz + BALL_R, hz - BALL_R);
  }
  // 朝目標飛：位置誤差轉成想要的速度，再轉成搖桿量
  const ex = b.tx - d.x, ey = b.ty - d.y, ez = b.tz - d.z;
  const face = b.face == null ? (d.team === 0 ? 0 : Math.PI) : b.face;
  const dy = wrap(face - d.yaw);
  const kP = b.fast ? 3.2 : 2.0, lim = b.guard ? [1.5, 1.9, 2.0][sim.opt.ai] : b.fast ? 6 : 3.4, m = Math.hypot(ex, ez) || 1;
  const sp = Math.min(lim, m * kP), wx = (ex / m) * sp, wz = (ez / m) * sp;
  const ax = (wx - d.vx) * 0.55, az = (wz - d.vz) * 0.55;
  const s = Math.sin(d.yaw), c = Math.cos(d.yaw);
  const cl = (v) => clamp(v * sk.push, -1, 1);
  const inp = { p: cl(-s * ax - c * az), r: cl(c * ax - s * az), t: cl(ey * 1.9 - d.vy * 0.25), y: clamp(-dy * 1.6, -1, 1), b: 0, g: sk.gear };
  if (b.ram && d.boost >= 1 && Math.abs(dy) < 0.25) { inp.b = 1; b.ram = false; }
  return inp;
}

function decide(sim, d, b, sk) {
  const dir = attackDir(d.team), gz = dir * sim.cfg.ring.z, foes = sim.drones.filter((q) => q.team !== d.team && !q.bench && !q.off);
  const err = () => (Math.random() - 0.5) * 2 * sk.err;
  b.fast = false; b.ram = false; b.face = null; b.guard = false;
  const std = sim.opt.mode === 'standard', pen = sim.phase === 'pen';
  if (!d.armed) b.was = false;
  const teamArmed = std ? sim.drones.every((q) => q.team !== d.team || q.armed) : d.armed;

  if (std && !pen && !teamArmed && d.z * dir > -0.3) return goHome(sim, d, b, dir);
  if (std && d.role !== 0) return defend(sim, d, b, dir, foes, err);
  if (std && !pen && teamArmed && d.z * dir < 1) {                      // 前鋒重新組織進攻
    if (!b.set) { b.set = true; b.wait = sk.rest * 0.35 * (0.6 + Math.random() * 0.8); }
    if (b.wait > 0) { b.tx = b.side * 1.3 + Math.sin(b.ph) * 0.6; b.ty = sim.cfg.ring.y - 0.4; b.tz = -dir * 0.9; return; }
  } else if (d.z * dir > sim.cfg.ring.z - 1.5) b.set = false;
  if (!teamArmed && !pen) {
    if (d.z * dir > -0.4) return goHome(sim, d, b, dir);
    b.tx = b.side * 1.2; b.ty = sim.cfg.ring.y; b.tz = -dir * 0.8; return;   // 等隊友都回來
  }
  // 全攻擊球：得分後先在中場喘口氣，難度越低停越久，讓真人有機會
  if (!std && !pen && sim.phase === 'play') {
    if (b.was === false) { b.wait = sk.rest * (0.6 + Math.random() * 0.8); b.side = Math.random() < 0.5 ? -1 : 1; }
    b.was = true;
    if (b.first === undefined) { b.first = 1; b.wait = sk.rest * Math.random(); }
    if (b.wait > 0 && d.role !== 2) { b.tx = b.side * 1.6 + Math.sin(b.ph * 0.7) * 0.8; b.ty = 2 + Math.sin(b.ph) * 0.7; b.tz = -dir * 1.2; return; }
  }
  // 全攻擊球：每隊留一台比較常回防
  if (!std && d.role === 2 && !pen) {
    const threat = foes.find((q) => q.armed && q.z * dir < -2.2);
    if ((threat || b.wait > 0) && d.z * dir < 2.5) return defend(sim, d, b, dir, foes, err);
  }
  // 進攻：先到球門前對準，再直線穿過去
  const z = (d.z - gz) * dir, off = Math.hypot(d.x, d.y - sim.cfg.ring.y);
  if (z > -0.15) {                                                    // 跑到球門後面了：繞出來
    if (off < sim.cfg.inner && z < 0.5) { b.tx = 0; b.ty = sim.cfg.ring.y; b.tz = gz + dir * 0.9; b.fast = true; return; }
    b.tx = b.side * 2.2; b.ty = sim.cfg.ring.y - 0.9; b.tz = gz - dir * 1.9; return;
  }
  const blocker = foes.find((q) => (q.z - d.z) * dir > 0 && (q.z - d.z) * dir < 2.2 && Math.hypot(q.x - d.x, q.y - d.y) < 0.6);
  const tol = sim.cfg.inner * (sim.cfg.inner < 0.4 ? 0.62 : 0.55);
  if (std && z > -3.4) {                                               // 前鋒被擋：假動作拉開，再果斷切進去
    if (b.shot > 0) b.shot -= b.t;
    else if (b.fake > 0) { b.fake -= b.t; if (b.fake <= 0) b.shot = 1.7; }
    else if (blocker) { b.fake = 0.5 + Math.random() * 0.7; b.side = Math.random() < 0.5 ? -1 : 1; b.fy = (Math.random() - 0.5) * 2.4; }
    if (b.shot > 0) {
      const lined = off < tol * 1.3;
      b.tx = 0; b.ty = sim.cfg.ring.y; b.tz = lined ? gz + dir : gz - dir * 0.75; b.fast = true; return;
    }
    if (b.fake > 0) { b.tx = b.side * 1.5; b.ty = sim.cfg.ring.y + b.fy; b.tz = gz - dir * 1.0; b.fast = true; return; }
  }
  if (z > -2.4 && off < tol) {
    b.tx = err() * 0.35; b.ty = sim.cfg.ring.y + err() * 0.35; b.tz = gz + dir * 1.0; b.fast = true;
    if (sim.cfg.boost && blocker && Math.random() < sk.boost) { b.ram = true; b.face = Math.atan2(-(blocker.x - d.x), -(blocker.z - d.z)); }
    return;
  }
  if (z > (std ? -0.55 : -1.0)) { b.tx = err(); b.ty = sim.cfg.ring.y + err(); b.tz = gz - dir * (std ? 1.2 : 1.9); return; }   // 太近又沒對準：退後
  if (blocker) { b.side = blocker.x > d.x ? -1 : 1; b.tx = d.x + b.side * 1.3; b.ty = clamp(d.y + (d.id % 2 ? 0.7 : -0.7), 0.8, sim.cfg.A.h - 0.6); b.tz = d.z + dir * 1.6; return; }
  if (z < -3.2) { b.tx = b.side * 0.9 + Math.sin(b.ph) * 0.5; b.ty = sim.cfg.ring.y + Math.sin(b.ph * 1.3) * 0.5; b.tz = gz - dir * 2.0; b.fast = true; return; }
  b.tx = err() * 0.5; b.ty = sim.cfg.ring.y + err() * 0.5; b.tz = gz - dir * 1.6;
}
function goHome(sim, d, b, dir) {
  const past = d.z * dir > sim.cfg.ring.z - 0.5;
  b.tx = b.side * (past || d.z * dir > 3.5 ? 2.1 : 1.2); b.ty = 2.1; b.tz = past && Math.abs(d.x) < 1.3 ? d.z : -dir * 1.1; b.fast = Math.abs(d.x) > 1.2 || !past;
}
function defend(sim, d, b, dir, foes, err) {
  const own = -dir * sim.cfg.ring.z;
  b.guard = true;
  const cand = foes.filter((q) => sim.canScore(q)).sort((p, q) => Math.abs(p.z - own) - Math.abs(q.z - own))[0];
  if (!cand) return;
  const near = Math.hypot(cand.x, cand.y - sim.cfg.ring.y, cand.z - own);
  const lead = sim.opt.ai * 0.12, px = cand.x + cand.vx * lead, py = cand.y + cand.vy * lead, pz = cand.z + cand.vz * lead;
  if (d.role === 1 || near < 1.6 + sim.opt.ai * 0.4) {
    // 站在對手和球門中間，球門外 0.8 公尺，避免擋在環裡犯規
    const gap = (SKILL[sim.opt.ai] || SKILL[1]).gap, k = clamp(gap / (near || 1), 0.15, 0.75);
    b.tx = px * k + err() * 0.6; b.ty = sim.cfg.ring.y + (py - sim.cfg.ring.y) * k + err() * 0.6; b.tz = own + dir * Math.max(gap * 0.72, Math.abs(pz - own) * k * 0.8);
    if (d.role === 2) { b.tx = px; b.ty = py + 0.1; b.tz = pz - dir * 0.2; b.fast = true; }
    b.fast = b.fast || near < 3;
  } else {
    b.tx = px; b.ty = py; b.tz = clamp(pz * dir, 1 - sim.cfg.ring.z, 0.5) * dir; b.fast = near < 5;
    if (sim.cfg.boost && Math.hypot(px - d.x, py - d.y, pz - d.z) < 2 && Math.random() < sim.opt.ai * 0.3) { b.ram = true; b.face = Math.atan2(-(px - d.x), -(pz - d.z)); }
  }
}
