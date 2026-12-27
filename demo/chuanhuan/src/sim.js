// 無人機足球：比賽模擬核心（伺服器與瀏覽器共用，沒有任何畫面程式）
// 座標：x 左右、y 高度、z 球場長邊。紅隊守 +z 端、往 -z 進攻；藍隊相反。

export const DT = 1 / 60;
// 每次模擬推進一幀。以幀數倒數，避免殘餘小數讓比賽多出一幀。
export const countDown = (seconds, dt = DT) => dt === DT
  ? Math.max(0, Math.round(seconds / DT) - 1) * DT
  : Math.max(0, seconds - dt);
export const G = 9.81;
const BASE_DRAG = 0.85;
// 尺度採 FIDA Class 20（https://fidasystem.com/rules.html）；玩法另採校內三對三。
// 公尺，hx、hz 為半寬和半長。球半徑 10 cm，球門內徑 30、外徑 50、厚度 10 cm。
export const BALL_R = 0.10;
export const ARENA = Object.freeze({ hx: 2, h: 3, hz: 4 });
export const RING = Object.freeze({ y: 2, z: ARENA.hz - 1.5, tube: 0.05 });
// 獨立的教學選項。小場降低環心，大環放寬通過空間，球機永遠保持 20 公分。
export const SMALL_ARENA = Object.freeze({ hx: 1.5, h: 2.5, hz: 3 });
export const SMALL_RING = Object.freeze({ y: 1.5, z: 1.8, tube: RING.tube });
export const RING_INNER = Object.freeze({ easy: 0.40, std: 0.15 });
export const GOAL_SIGNAL_SECONDS = 0.75;
export const HOVER_THROTTLE = 0.55; // 教學模擬的水平平衡點，非實機通用油門值。
export const throttle = t => Math.max(0, Math.min(1, (t + 1) / 2));
export const TEAM_NAME = ['紅隊', '藍隊'];
export const ROLE_NAME = ['前鋒', '防守', '防守'];
export const PEN_LIMIT = 5, SHOOTOUT_LIMIT = 16, GOLDEN_SECONDS = 60;
export const ROOM_MODES = ['attack', 'standard'];
// 到點收場僅適用於單局比賽。其他玩法及三局兩勝維持原有規則。
export const isTimedMatch = opt => opt.timed === true && opt.sets === 1 && ROOM_MODES.includes(opt.mode);
export const parked = (pen, id) => !!pen && id !== pen.sid && id !== pen.did;

export const GEARS = [
  { name: '慢速', tilt: 0.19, climb: 1.3, yaw: 1.6 },
  { name: '標準', tilt: 0.30, climb: 1.95, yaw: 2.3 },
  { name: '高速', tilt: 0.44, climb: 2.6, yaw: 2.9 },
];

export const MODES = {
  attack: { name: '全攻擊球', desc: '各自得分、各自回場，可衝刺' },
  standard: { name: '標準攻守', desc: '前鋒得分，全隊都要回半場' },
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
  // 自動定高會補償傾斜。手動時由左桿直接控制推力，傾斜也會減少垂直分量。
  const manualLift = G * throttle(inp.t) / HOVER_THROTTLE * Math.cos(d.pit) * Math.cos(d.rol);
  const lift = cfg.manual ? manualLift : G;
  const af = lift * Math.tan(d.pit), ar = lift * Math.tan(d.rol);
  let ax = fx * af + rx * ar, az = fz * af + rz * ar;
  if (boosting) { ax += fx * 13; az += fz * 13; }
  // 空氣阻力：低速線性、高速平方
  const sp = Math.hypot(d.vx, d.vz);
  const drag = BASE_DRAG + 0.09 * sp;
  d.vx += (ax - d.vx * drag) * dt;
  d.vz += (az - d.vz * drag) * dt;

  // 自動定高以垂直速度為目標。手動油門只有推力、重力與阻力，回中不會煞停。
  if (d.stun > 0) d.vy -= 5.5 * dt;
  else if (cfg.manual) d.vy += (lift - G - d.vy * (0.68 + 0.15 * Math.abs(d.vy))) * dt;
  else {
    const want = inp.t * gear.climb;
    d.vy += clamp((want - d.vy) * 7, -11, 11) * dt;
  }
  if (d.wash > 0) d.vy -= d.wash * 7.5 * dt;               // 上方有別台：被下洗氣流往下壓

  // 一幀內兩台衝刺的相對位移可能超過 20 公分，保留起點找出第一次接觸。
  d.x0 = d.x; d.y0 = d.y; d.z0 = d.z;
  d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
  collideArena(d, cfg, ev, dt);
}

function bounce(d, nx, ny, nz, e, kind, ev) {
  const vn = d.vx * nx + d.vy * ny + d.vz * nz;
  if (vn >= 0) return;
  d.vx -= (1 + e) * vn * nx; d.vy -= (1 + e) * vn * ny; d.vz -= (1 + e) * vn * nz;
  // 擦撞時略減切線速度
  const f = 0.97; d.vx *= f; d.vz *= f;
  if (-vn > 0.55 && ev) ev.push({ k: kind, id: d.id, v: +(-vn).toFixed(2), nx: +nx.toFixed(2), ny: +ny.toFixed(2), nz: +nz.toFixed(2) });
}

// 球門是圓管。球心跨越門面的那一幀也要檢查中間位置，避免高速擦框漏判。
// 以球門自身座標計算，固定球門和轉向的練習球門共用。
function collideRing(d, x, y, z, inner, tube, s, c, ev, dt) {
  const limit = BALL_R + tube, major = inner + tube;
  const ax = d.x - x, ay = d.y - y, az = d.z - z;
  const depth = ax * s + az * c;
  const before = dt ? (d.x0 - x) * s + (d.z0 - z) * c : depth;
  const crossing = before * depth < 0;
  if (!crossing && Math.abs(depth) > limit) return;
  const lateral = ax * c - az * s;
  if (crossing) {
    const lx = (d.x0 - x) * c - (d.z0 - z) * s, ly = d.y0 - y;
    const t = before / (before - depth);
    const gap = u => Math.hypot(Math.hypot(lx + (lateral - lx) * u, ly + (ay - ly) * u) - major,
      before + (depth - before) * u) - limit;
    if (gap(t) < -1e-9 && gap(0) >= -1e-9) {
      // 找到第一個碰撞點，反彈後再走完這一幀，門框不跟著動。
      let a = 0, b = t;
      for (let i = 0; i < 14; i++) {
        const mid = (a + b) / 2;
        if (gap(mid) > 0) a = mid; else b = mid;
      }
      const l = lx + (lateral - lx) * b, h = ly + (ay - ly) * b, n = before + (depth - before) * b;
      const r = Math.hypot(l, h), f = (r - major) / (r * Math.hypot(r - major, n));
      const side = l * f, face = n / Math.hypot(r - major, n);
      bounce(d, side * c + face * s, h * f, -side * s + face * c, 0.35, 'ring', ev);
      const rest = (1 - b) * dt;
      d.x = d.x0 + (d.x - d.x0) * b + d.vx * rest;
      d.y = d.y0 + (d.y - d.y0) * b + d.vy * rest;
      d.z = d.z0 + (d.z - d.z0) * b + d.vz * rest;
      return;
    }
  }
  const radius = Math.hypot(lateral, ay);
  if (radius < 1e-6) return;
  const dr = radius - major, dist = Math.hypot(dr, depth);
  if (dist >= limit) return;
  const f = dist > 1e-9 ? dr / (dist * radius) : 0;
  const face = dist > 1e-9 ? depth / dist : (d.vx * s + d.vz * c > 0 ? -1 : 1);
  const nx = lateral * f * c + face * s, ny = ay * f, nz = -lateral * f * s + face * c;
  const push = limit - dist;
  d.x += nx * push; d.y += ny * push; d.z += nz * push;
  bounce(d, nx, ny, nz, 0.35, 'ring', ev);
}

export function collideArena(d, cfg, ev, dt = 0) {
  const R = BALL_R, A = cfg.A || ARENA;
  if (d.x > A.hx - R) { d.x = A.hx - R; bounce(d, -1, 0, 0, 0.45, 'wall', ev); }
  if (d.x < -A.hx + R) { d.x = -A.hx + R; bounce(d, 1, 0, 0, 0.45, 'wall', ev); }
  if (d.z > A.hz - R) { d.z = A.hz - R; bounce(d, 0, 0, -1, 0.45, 'wall', ev); }
  if (d.z < -A.hz + R) { d.z = -A.hz + R; bounce(d, 0, 0, 1, 0.45, 'wall', ev); }
  if (d.y < R) { d.y = R; bounce(d, 0, 1, 0, 0.35, 'floor', ev); }
  if (d.y > A.h - R) { d.y = A.h - R; bounce(d, 0, -1, 0, 0.3, 'wall', ev); }
  if (cfg.rings) {
    for (const g of cfg.rings) if (g.up >= 0.98) {
      collideRing(d, g.x, g.y, g.z, g.inner, RING.tube, Math.sin(g.yaw), Math.cos(g.yaw), ev, dt);
    }
  } else {
    const ring = cfg.ring || RING;
    for (const team of [0, 1]) if (hasGoal(cfg, team)) {
      collideRing(d, 0, ring.y, -attackDir(team) * ring.z, cfg.inner, ring.tube, 0, 1, ev, dt);
    }
  }
}

export function simConfig(opt) {
  const inner = RING_INNER[opt.goal] || RING_INNER.easy;
  const small = opt.court === 'small';
  const manual = opt.mode === 'free' && opt.throttle === 'manual';
  return {
    A: small ? SMALL_ARENA : ARENA, ring: small ? SMALL_RING : RING, small,
    inner,
    manual,
    ...(manual ? { openField: true, goals: [false, false] } : {}),
    boost: opt.mode !== 'standard' && opt.mode !== 'free',
  };
}

// 相對運動的線段與直徑 20 公分的接觸面相交時，用首次接觸方向反彈。
// 兩台高速相向時，若只取幀尾的位置，兩顆球的前後順序可能已經顛倒。
export function separateDrones(a, b, swept) {
  const diameter = 2 * BALL_R, limit = diameter * diameter;
  let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const dist2 = dx * dx + dy * dy + dz * dz;
  if (swept) {
    const x = b.x0 - a.x0, y = b.y0 - a.y0, z = b.z0 - a.z0;
    const ux = dx - x, uy = dy - y, uz = dz - z;
    const speed2 = ux * ux + uy * uy + uz * uz;
    if (dist2 > limit + speed2) return null;
    const approach = -(x * ux + y * uy + z * uz);
    const above = x * x + y * y + z * z - limit;
    const disc = approach * approach - speed2 * above;
    if (above >= -1e-10 && approach > 0 && disc > 0 && speed2 > 1e-12) {
      const time = Math.max(0, (approach - Math.sqrt(disc)) / speed2);
      if (time < 1) {
        dx = x + time * ux; dy = y + time * uy; dz = z + time * uz;
        const after = (1 - time) / 2;
        a.x += ux * after; a.y += uy * after; a.z += uz * after;
        b.x -= ux * after; b.y -= uy * after; b.z -= uz * after;
        return { nx: dx / diameter, ny: dy / diameter, nz: dz / diameter };
      }
    }
  }
  if (dist2 >= limit) return null;
  let dist = Math.sqrt(dist2);
  if (dist < 1e-9) {
    // 完全重疊時以相對速度分開，靜止時選用固定橫軸。
    dx = a.vx - b.vx; dy = a.vy - b.vy; dz = a.vz - b.vz;
    const relative = Math.hypot(dx, dy, dz);
    if (relative > 0) { dx /= relative; dy /= relative; dz /= relative; }
    else dx = 1;
    dist = 0;
  }
  const nx = dx / (dist || 1), ny = dy / (dist || 1), nz = dz / (dist || 1);
  const push = (diameter - dist) / 2;
  a.x -= nx * push; a.y -= ny * push; a.z -= nz * push;
  b.x += nx * push; b.y += ny * push; b.z += nz * push;
  return { nx, ny, nz };
}

// 擠牆時，環與邊界的修正可能重新把相鄰球機擠在一起。
// 只迭代校正位置，不重算撞擊事件、失控或阻擋。正常接觸第一輪就結束。
export function settleContacts(drones, touched, cfg, events) {
  if (!touched) return;
  for (const d of drones) if (touched & (1 << d.id)) collideArena(d, cfg, events);
  const limit = (2 * BALL_R - 0.00001) ** 2;
  for (let pass = 0; pass < 64; pass++) {
    let moved = 0;
    for (let i = 0; i < drones.length; i++) {
      const a = drones[i];
      if (a.bench || a.off) continue;
      for (let j = i + 1; j < drones.length; j++) {
        const b = drones[j];
        if (b.bench || b.off) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= limit) continue;
        // 窄環內兩台剛好同平面時，純橫向分離會被門框反覆推回。
        // 沿門軸微調 1 mm 打破對稱，優先保留原來前後順序，後續仍用相同碰撞約束。
        if (pass === 2 && !cfg.rings && cfg.inner < 2 * BALL_R &&
            Math.abs(dz) < 1e-8 && Math.abs(Math.abs(a.z) - cfg.ring.z) < 1e-8 &&
            Math.hypot(a.x, a.y - cfg.ring.y) < cfg.inner && Math.hypot(b.x, b.y - cfg.ring.y) < cfg.inner) {
          const sign = Math.sign(a.z0 - b.z0) || Math.sign(b.vz - a.vz) || -attackDir(a.team);
          a.z += sign * 0.001;
          b.z -= sign * 0.001;
        }
        separateDrones(a, b, false);
        moved |= (1 << a.id) | (1 << b.id);
      }
    }
    if (!moved) return;
    for (const d of drones) if (moved & (1 << d.id)) collideArena(d, cfg);
  }
}

export function updateDownwash(drones) {
  for (const d of drones) d.wash = 0;
  for (const lo of drones) for (const hi of drones) {
    if (lo === hi || lo.bench || hi.bench || lo.off || hi.off) continue;
    // 教學用下洗近似：距離以球徑計算，上方球機只壓低下方球機，不製造側向推力。
    const dy = hi.y - lo.y, span = 9 * BALL_R, width = 2.25 * BALL_R;
    if (dy <= 0 || dy >= span) continue;
    const h = Math.hypot(hi.x - lo.x, hi.z - lo.z);
    if (h >= width) continue;
    const vertical = Math.min(1, dy / (2 * BALL_R), (span - dy) / (span - 2 * BALL_R));
    lo.wash = Math.max(lo.wash, (1 - h / width) * vertical);
  }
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
    this.goalTick = [-Infinity, -Infinity];
    this.blocks = this.drones.map(() => null);
    for (const d of this.drones) {
      if (d.bench) { d.x = 0; d.y = -50; d.z = 0; continue; }
      const own = -attackDir(d.team);
      Object.assign(d, { x: [0, -0.7, 0.7][d.role] * own, y: BALL_R, z: own * (this.cfg.A.hz - 0.45), vx: 0, vy: 0, vz: 0,
        yaw: d.team === 0 ? 0 : Math.PI, yr: 0, pit: 0, rol: 0, boost: 1, bt: 0, stun: 0, wash: 0,
        armed: true, ringT: 0, outSince: null, saveT: 0, off: false, pb: 0 });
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
    this.collideDrones(true);
    this.wash();
    this.checkGoals();
    this.confirmBlocks();
    if (this.opt.mode === 'standard' && (this.phase === 'play' || this.pen?.live)) this.checkRingFoul(dt);
    if (this.phase === 'play' && this.opt.mode !== 'free') this.referee();
    for (const d of this.drones) this.prev[d.id] = d.z;
  }

  // AI 裁判：得分後 5 秒還沒退回中線就警告，之後每 4 秒再警告一次
  referee() {
    for (const d of this.drones) {
      if (d.armed || d.bench || d.off) { d.outSince = null; continue; }
      // 每台各自計時，排除得分當幀。使用模擬幀數，老師集合時不會繼續計時。
      d.outSince ??= this.tick;
      const overdue = this.tick - d.outSince - Math.round(5 / DT);
      const repeat = Math.round(4 / DT);
      if (overdue >= 0 && overdue % repeat === 0) this.ev('recall', { id: d.id, n: 1 + overdue / repeat });
    }
  }

  collideDrones(swept = false) {
    const D = this.drones;
    let touched = 0;
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
      const a = D[i], b = D[j];
      if (a.bench || b.bench || a.off || b.off) continue;
      const contact = separateDrones(a, b, swept);
      if (!contact) continue;
      touched |= (1 << i) | (1 << j);
      const { nx, ny, nz } = contact;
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
        if (this.eligible(q) && Math.hypot(q.x, q.y - this.cfg.ring.y, q.z - gz) < 2) {
          // 等待這次來球的結果。換人後也保留碰球當時的操作者。
          this.blocks[q.id] = { by: p.id, player: this.human[p.id], tick: this.tick };
        }
      }
    }
    // 分離重疊的球機後，不能把靠牆的一台擠出場外。
    settleContacts(D, touched, this.cfg, this.events);
  }

  confirmBlocks() {
    if (this.phase !== 'play' && !this.pen?.live) return;
    for (const q of this.drones) {
      const hit = this.blocks[q.id];
      if (!hit) continue;
      const dir = attackDir(q.team), age = (this.tick - hit.tick) * DT;
      const past = q.z * dir >= this.cfg.ring.z + BALL_R;
      // 碰完還向門心飛時，不搶先宣布守門成功。只認列明顯退回、停下或偏出門框的來球。
      if (age < 0.5) continue;
      const stopped = q.vz * dir <= 0 || (!past && q.vz * dir < 0.15 &&
        q.z * dir + q.vz * dir / BASE_DRAG < this.cfg.ring.z + BALL_R);
      if (!stopped && !past && age < 2.5) continue;
      this.blocks[q.id] = null;
      const p = this.drones[hit.by];
      if ((!stopped && !past) || !this.eligible(q) || p.saveT && this.tick - p.saveT <= 240) continue;
      p.saveT = this.tick;
      this.stats[p.id].s++;
      this.ev('save', { id: p.id, player: hit.player });
    }
  }

  wash() { updateDownwash(this.drones); }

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
    this.blocks[d.id] = null;
    if (!this.canScore(d)) { this.ev('nogoal', { id: d.id, why: 'role' }); return; }
    const std = this.opt.mode === 'standard';
    if (!this.eligible(d)) {
      this.ev('nogoal', { id: d.id, why: 'arm' });
      if (std) this.foul(d, 'early');
      return;
    }
    this.score[d.team]++; this.stats[d.id].g++;
    this.goalTick[d.team] = this.tick;
    this.ev('goal', { id: d.id, team: d.team });
    if (std) {
      // 得分當下已在己方半場的隊友視為已回場。其餘各自退回一次即可。
      for (const q of this.drones) if (q.team === d.team) {
        const z0 = this.prev[q.id], dir = attackDir(q.team);
        const z = (z0 + (q.z - z0) * at) * dir;
        q.armed = z < 0 || (Math.abs(z) <= 1e-9 && (q.z - z0) * dir < 0);
      }
    } else d.armed = false;
    for (const q of this.drones) {
      if (q.team === d.team && (std || q === d)) q.outSince = q.armed ? null : this.tick;
    }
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
      const inRing = Math.abs(d.z - gz) < BALL_R + this.cfg.ring.tube && Math.hypot(d.x, d.y - this.cfg.ring.y) < this.cfg.inner;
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
      if (d.id === this.pen.sid) Object.assign(d, { x: 0, y: this.cfg.ring.y - 0.4, z: 0 });
      else if (d.id === this.pen.did) Object.assign(d, { x: 0, y: this.cfg.ring.y, z: own * (this.cfg.ring.z - 0.65) });
      else Object.assign(d, { x: (d.role === 2 ? 1 : -1) * (this.cfg.A.hx - 0.5), z: own * (d.team === q.team ? this.cfg.A.hz - 0.45 : 0.55) });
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
    this.blocks[this.pen.sid] = null;
    const p = this.pen; p.live = false; p.done = true; p.t = 1.8; p.ok = ok;
    if (ok) { this.goalTick[p.team] = this.tick; this.stats[p.sid].g++; if (p.so) this.so.g[p.team]++; else this.score[p.team]++; }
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

  // 旗號是比賽狀態，不靠收到進球事件才播放。暫停、重連和換人時仍看得到正確角度。
  // 只有標準攻守與個人回場練習需要等全隊。全攻擊球不以一支旗限制其他球員。
  signals() {
    return [0, 1].map(team => {
      const pending = this.phase === 'play' && this.opt.mode !== 'attack'
        ? this.drones.filter(d => d.team === team && !d.bench && !d.off && !d.armed).length : 0;
      const penaltyGoal = this.phase === 'pen' && this.pen?.ok && this.pen.team === team;
      const raised = (this.tick - this.goalTick[team]) * DT < GOAL_SIGNAL_SECONDS;
      const angle = raised && (pending || penaltyGoal) ? 180 : pending ? 90 : 0;
      return { angle, pending };
    });
  }

  // 給瀏覽器的狀態。數字取到小數三位，省流量。
  snapshot() {
    const r = (v) => Math.round(v * 1000) / 1000;
    return {
      p: this.phase, tm: r(this.phase === 'count' || this.phase === 'pause' ? this.timer : this.time), sc: this.score, st: this.sets, sn: this.setNo,
      pe: this.pens, ov: this.over ? 1 : 0, w: this.winner, h: this.human.map((v) => (v ? 1 : 0)),
      pn: this.pen ? { team: this.pen.team, so: this.pen.so ? 1 : 0, live: this.pen.live ? 1 : 0, t: r(Math.max(0, this.pen.t)), sid: this.pen.sid, did: this.pen.did } : 0,
      so: this.so ? this.so.g : 0, flags: this.signals(),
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
  { gear: 0, react: 0.36, err: 0.21, boost: 0.1, push: 0.75, rest: 18, gap: 0.85 },
  { gear: 1, react: 0.21, err: 0.11, boost: 0.4, push: 0.85, rest: 10, gap: 0.68 },
  { gear: 2, react: 0.1, err: 0.04, boost: 0.9, push: 1, rest: 4, gap: 0.56 },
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
  // 假動作與繞門的目標也要落在場內。
  {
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
  if (std && !pen && teamArmed && d.z * dir < 0.5) {                      // 前鋒重新組織進攻
    if (!b.set) { b.set = true; b.wait = sk.rest * 0.35 * (0.6 + Math.random() * 0.8); }
    if (b.wait > 0) { b.tx = b.side * 0.75 + Math.sin(b.ph) * 0.35; b.ty = sim.cfg.ring.y - 0.4; b.tz = -dir * 0.9; return; }
  } else if (d.z * dir > sim.cfg.ring.z - 0.75) b.set = false;
  if (!teamArmed && !pen) {
    if (d.z * dir > -0.4) return goHome(sim, d, b, dir);
    b.tx = b.side * 1.2; b.ty = sim.cfg.ring.y; b.tz = -dir * 0.8; return;   // 等隊友都回來
  }
  // 全攻擊球：得分後先在中場喘口氣，難度越低停越久，讓真人有機會
  if (!std && !pen && sim.phase === 'play') {
    if (b.was === false) { b.wait = sk.rest * (0.6 + Math.random() * 0.8); b.side = Math.random() < 0.5 ? -1 : 1; }
    b.was = true;
    if (b.first === undefined) { b.first = 1; b.wait = sk.rest * Math.random(); }
    if (b.wait > 0 && d.role !== 2) { b.tx = b.side * 0.95 + Math.sin(b.ph * 0.7) * 0.4; b.ty = sim.cfg.ring.y + Math.sin(b.ph) * 0.4; b.tz = -dir * 1.2; return; }
  }
  // 全攻擊球：每隊留一台比較常回防
  if (!std && d.role === 2 && !pen) {
    const threat = foes.find((q) => q.armed && q.z * dir < -1.1);
    if ((threat || b.wait > 0) && d.z * dir < sim.cfg.ring.z - 0.3) return defend(sim, d, b, dir, foes, err);
  }
  // 進攻：先到球門前對準，再直線穿過去
  const z = (d.z - gz) * dir, off = Math.hypot(d.x, d.y - sim.cfg.ring.y);
  if (z > -0.15) {                                                    // 跑到球門後面了：繞出來
    if (off < sim.cfg.inner && z < 0.5) { b.tx = 0; b.ty = sim.cfg.ring.y; b.tz = gz + dir * 0.9; b.fast = true; return; }
    b.tx = b.side * 1.1; b.ty = sim.cfg.ring.y - 0.45; b.tz = gz - dir * 1.0; return;
  }
  const blocker = foes.find((q) => (q.z - d.z) * dir > 0 && (q.z - d.z) * dir < 1.2 && Math.hypot(q.x - d.x, q.y - d.y) < 0.34);
  const room = sim.cfg.inner - BALL_R, tol = room * 0.85;
  if (std && sim.cfg.inner === RING_INNER.std && z > -1.9) {
    // 小環每邊只有 5 公分空間。微調到位後讓球機一次飛完整段，撞偏才退回重試。
    const lined = Math.hypot(d.x + d.vx * 0.16, d.y - sim.cfg.ring.y + d.vy * 0.1) < tol;
    b.commit = Math.max(0, (b.commit || 0) - b.t);
    if (b.commit || (lined && Math.abs(d.vx) < 0.32)) {
      if (!b.commit) b.commit = 1.35;
      b.tx = 0; b.ty = sim.cfg.ring.y; b.tz = gz + dir * 0.7; b.fast = true; return;
    }
    // 先繞開守門者，再穩定靠近環心，切忌反覆橫移。
    if (blocker && !(b.reset > 0)) {
      b.reset = 3.6; b.sway = 0.5;
      b.side = blocker.x > d.x ? -1 : 1;
    }
    b.reset = Math.max(0, (b.reset || 0) - b.t);
    b.sway = Math.max(0, (b.sway || 0) - b.t);
    b.tx = b.sway ? b.side * 0.44 : 0;
    b.ty = sim.cfg.ring.y + (b.sway ? 0.25 : 0);
    b.tz = gz - dir * 0.83;
    return;
  }
  if (std && z > -1.9) {                                               // 前鋒被擋：假動作拉開，再果斷切進去
    if (b.shot > 0) b.shot -= b.t;
    else if (b.fake > 0) { b.fake -= b.t; if (b.fake <= 0) b.shot = 1.7; }
    else if (blocker) { b.fake = 0.5 + Math.random() * 0.7; b.side = Math.random() < 0.5 ? -1 : 1; b.fy = (Math.random() - 0.5) * 1.2; }
    if (b.shot > 0) {
      const lined = off < tol * 1.3;
      b.tx = 0; b.ty = sim.cfg.ring.y; b.tz = lined ? gz + dir : gz - dir * 0.75; b.fast = true; return;
    }
    if (b.fake > 0) { b.tx = b.side * 0.8; b.ty = sim.cfg.ring.y + b.fy; b.tz = gz - dir * 0.7; b.fast = true; return; }
  }
  if (z > -1.45 && off < tol) {
    b.tx = err() * room; b.ty = sim.cfg.ring.y + err() * room; b.tz = gz + dir * 1.0; b.fast = true;
    if (sim.cfg.boost && blocker && Math.random() < sk.boost) { b.ram = true; b.face = Math.atan2(-(blocker.x - d.x), -(blocker.z - d.z)); }
    return;
  }
  if (z > (std ? -0.32 : -0.55)) { b.tx = err(); b.ty = sim.cfg.ring.y + err(); b.tz = gz - dir * (std ? 0.75 : 0.95); return; }   // 太近又沒對準：退後
  if (blocker) { b.side = blocker.x > d.x ? -1 : 1; b.tx = d.x + b.side * 0.65; b.ty = clamp(d.y + (d.id % 2 ? 0.4 : -0.4), 0.45, sim.cfg.A.h - 0.35); b.tz = d.z + dir * 0.85; return; }
  if (z < -1.9) { b.tx = b.side * 0.5 + Math.sin(b.ph) * 0.25; b.ty = sim.cfg.ring.y + Math.sin(b.ph * 1.3) * 0.25; b.tz = gz - dir * 1.1; b.fast = true; return; }
  b.tx = err() * room; b.ty = sim.cfg.ring.y + err() * room; b.tz = gz - dir * 0.86;
}
function goHome(sim, d, b, dir) {
  const past = d.z * dir > sim.cfg.ring.z - 0.28;
  const clearance = sim.cfg.inner + 2 * sim.cfg.ring.tube + BALL_R + 0.12;
  b.tx = b.side * (past ? clearance + 0.4 : 0.7); b.ty = sim.cfg.ring.y - 0.25;
  b.tz = past && Math.abs(d.x) < clearance ? d.z : -dir * 0.65; b.fast = Math.abs(d.x) >= clearance || !past;
}
function defend(sim, d, b, dir, foes, err) {
  const own = -dir * sim.cfg.ring.z;
  b.guard = true;
  const cand = foes.filter((q) => sim.canScore(q)).sort((p, q) => Math.abs(p.z - own) - Math.abs(q.z - own))[0];
  if (!cand) return;
  const near = Math.hypot(cand.x, cand.y - sim.cfg.ring.y, cand.z - own);
  const lead = sim.opt.ai * 0.12, px = cand.x + cand.vx * lead, py = cand.y + cand.vy * lead, pz = cand.z + cand.vz * lead;
  if (d.role === 1 || near < 0.9 + sim.opt.ai * 0.2) {
    // 站在對手和球門中間，留出門前距離，避免擋在環裡犯規
    const gap = (SKILL[sim.opt.ai] || SKILL[1]).gap, k = clamp(gap / (near || 1), 0.15, 0.75);
    b.tx = px * k + err() * 0.6; b.ty = sim.cfg.ring.y + (py - sim.cfg.ring.y) * k + err() * 0.6; b.tz = own + dir * Math.max(gap * 0.72, Math.abs(pz - own) * k * 0.8);
    if (d.role === 2) { b.tx = px; b.ty = py + 0.1; b.tz = pz - dir * 0.2; b.fast = true; }
    if (sim.opt.mode === 'standard' && sim.cfg.inner === RING_INNER.std) {
      // 兩台分工，一台在門前巡守，一台留在前方攔截，避免長期擠在同一點。
      if (d.role === 2) {
        b.tz = dir * Math.max(dir * b.tz, 1.12 - sim.cfg.ring.z);
        b.tx += 0.17 * Math.sin(b.ph * 1.55);
      } else {
        b.tx += Math.sin(b.ph * 2.6) * [0.55, 0.43, 0.34][sim.opt.ai];
      }
    }
    b.fast = b.fast || near < 3;
  } else {
    b.tx = px; b.ty = py; b.tz = clamp(pz * dir, 1 - sim.cfg.ring.z, 0.5) * dir; b.fast = near < 5;
    if (sim.cfg.boost && Math.hypot(px - d.x, py - d.y, pz - d.z) < 2 && Math.random() < sim.opt.ai * 0.3) { b.ram = true; b.face = Math.atan2(-(px - d.x), -(pz - d.z)); }
  }
}
