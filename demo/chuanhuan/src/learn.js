// 新手闖關。學生固定操控紅色 0 號，機頭朝前，每關只開放要練的方向。
import { Sim, DT, BALL_R, SMALL_RING as RING, SMALL_ARENA, cleanInput, emptyInput } from './sim.js';
import { Train } from './train.js';

export const LESSONS = [
  {
    name: '飛到一樣高', goal: '飛到 1.5 公尺附近，穩穩停一下。',
    tip: '快到 1.5 公尺就放開，球機會自己保持高度。', actions: ['up', 'down'],
  },
  {
    name: '停在中線', goal: '往前飛，停在中線附近。',
    tip: '放開後還會滑一段。飛過頭了，輕輕後退就好。', actions: ['forward', 'back'],
  },
  {
    name: '對準藍環', goal: '對準藍色圓環，整顆穿過去。',
    tip: '先左右移動，對準圓心再往前飛。', actions: ['right', 'left', 'forward', 'back'],
  },
  {
    name: '得分再回家', goal: '穿過藍環，再退回紅色半場。',
    tip: '得分後要回到自己這一邊，才可以再得分。', actions: ['forward', 'back'],
  },
  {
    name: '守住紅環', goal: '在紅環前擋下飛來的藍球。',
    tip: '移到藍球正前方。漏掉一球，還有下一球。', actions: ['right', 'left'],
  },
];

const HEIGHT = RING.y, START_Z = 1.5, START_X = -0.75, SHOT_Z = 0.15, HOLD_FRAMES = 0.75 / DT;
const clamp = n => Math.max(0, Math.min(1, n));
const contact = new Set(['wall', 'floor', 'ring', 'hit']);

// 放開後仍有慣性。預估停點只供提示，過關一律看實際位置與速度。
const stopAt = (x, v, tilt) => x + v * 1.05 + tilt * 1.1;
const sideways = d => stopAt(d.x, d.vx, d.rol);
const aligned = d => Math.abs(d.x) < 0.14 && Math.abs(sideways(d)) < 0.09;
function lateral(d) {
  const x = sideways(d);
  if (Math.abs(x) < 0.08) return ['release', '放開，讓球機慢慢停下來。'];
  return x < 0 ? ['right', '輕輕往右移。'] : ['left', '輕輕往左移。'];
}

export class Learn {
  constructor({ lv = 0 } = {}) {
    this.lv = Number.isInteger(lv) && LESSONS[lv] ? lv : 0;
    this.opt = { mode: 'learn', court: 'small', lv: this.lv, goal: 'easy', minutes: 0, sets: 1, ai: 0 };
    this.defense = this.lv === 4;
    // 單機練習沿用比賽的穿環與回場判定。守門沿用練習的來球、碰撞與穿環判定。
    const game = this.game = this.defense ? new Train({ mode: 'def', lv: 0 }) : new Sim({ mode: 'free', court: 'small' });
    if (this.defense) {
      // 小場縮短發球距離，也降低第一球的速度，留下看提示、移動和鬆手的時間。
      game.L = { ...game.L, n: 1, v: 0.85 };
      Object.assign(game.cfg, { A: SMALL_ARENA, ring: RING, small: true, stad: false });
    }
    else if (this.lv < 2) {
      // 第一堂只保留地面、邊線和提示。沒有網子或球門，隱形邊界仍會安全擋住球機。
      game.cfg.A = { ...SMALL_ARENA, hz: 2 };
      game.cfg.openField = true;
    }
    this.cfg = game.cfg;
    this.cfg.boost = false;
    // 依紅、藍隊順序列出本關的球門，繪圖、碰撞與計分共用同一份設定。
    this.cfg.goals = [this.defense, this.lv === 2 || this.lv === 3];
    this.drones = game.drones;
    this.human = game.human;
    this.human[0] = true;
    this.inputs = this.drones.map(emptyInput);
    this.events = [];
    this.phase = 'ready';
    // LocalSession 在 start 之前先複製場上球機，第一幀也要在正確起點。
    this.prepare();
  }

  start() {
    if (this.phase !== 'ready') this.prepare();
    this.phase = 'play';
  }

  prepare() {
    this.stage = this.hold = 0;
    this.events.length = 0;
    this.inputs[0] = emptyInput();
    const g = this.game, d = this.drones[0];
    g.start();
    g.phase = 'play';
    g.events.length = 0;
    if (this.defense) {
      const ring = this.cfg.rings[0];
      Object.assign(ring, { y: RING.y, z: RING.z, by: RING.y, bz: RING.z, up: 1 });
      g.put(d, START_X, ring.y, ring.z - 0.8, 0);
      this.launch();
    } else {
      d.x = this.lv === 2 ? START_X : 0;
      d.y = this.lv === 0 ? BALL_R : this.lv === 1 ? HEIGHT : RING.y;
      d.z = this.lv < 2 ? START_Z : SHOT_Z;
      g.prev[0] = d.z;
    }
  }

  launch() {
    const g = this.game, ring = this.cfg.rings[0];
    // 每次都從同一條直線發球。漏球後保留學生的位置，讓他能接著調整。
    g.phase = 'play';
    g.ok = g.miss = g.stars = 0;
    g.shots = 1;
    g.put(this.drones[3], ring.x, ring.y, -this.cfg.A.hz + 0.25, Math.PI);
    g.ai[3] = { shot: 1, t: 0, ox: 0, oy: 0, fx: 0, fy: 0, cut: 4 };
    this.stage = 0;
  }

  step() {
    if (this.phase !== 'play') return;
    const g = this.game, d = this.drones[0], input = cleanInput(this.inputs[0]);
    // 接近目標時只縮小輸入量，沒有輸入就不自動修正。讓讀提示慢一點的學生也能停穩。
    const high = Math.abs(d.y + d.vy * (1 / 7 - DT) - HEIGHT) < 0.42;
    const nearX = Math.abs(sideways(d)) < 0.23;
    g.inputs[0] = {
      ...emptyInput(), g: 0,
      // 定點時降低靈敏度。按住鍵盤一秒的移動量仍在目標範圍內，來得及看提示再放開。
      t: this.lv === 0 ? input.t * (high ? 0.2 : 0.46) : 0,
      p: this.lv === 1 ? input.p * 0.35 : this.lv === 2 || this.lv === 3 ? input.p : 0,
      r: this.lv === 2 || this.defense ? input.r * (nearX ? 0.067 : 0.17) : 0,
    };
    g.step();
    for (const e of g.events) if (contact.has(e.k)) this.events.push(e);
    g.events.length = 0;

    if (this.lv < 2) {
      const steady = this.lv === 0
        ? Math.abs(d.y - HEIGHT) <= 0.25 && Math.abs(d.vy) < 0.22 && Math.abs(input.t) < 0.12
        : Math.abs(d.z) <= 0.42 && Math.abs(d.vz) < 0.35 && Math.abs(input.p) < 0.12;
      this.hold = steady ? this.hold + 1 : 0;
      if (this.hold >= HOLD_FRAMES) this.finish();
    } else if (this.defense) {
      // 只靠逾時或擦到後仍進門都不能過關。
      this.stage = g.ai[3].blocked ? 1 : 0;
      if (g.phase === 'end') {
        if (this.stage && g.ok === 1) this.finish();
        else this.launch();
      }
    } else if (g.score[0] > 0) {
      if (this.lv === 2 || d.armed) this.finish();
      else this.stage = 1;
    }
  }

  finish() {
    this.phase = 'end';
    this.events.push({ k: 'end', w: -1 });
  }

  guide() {
    const d = this.drones[0];
    const at = (target, label, progress, [action, hint]) => ({ target, label, progress, action, hint });
    if (this.lv === 0) {
      const y = d.y + d.vy * (1 / 7 - DT);
      const move = !this.hold && y < HEIGHT - 0.17 ? ['up', '往上飛到 1.5 公尺。']
        : !this.hold && y > HEIGHT + 0.17 ? ['down', '往下降一點。'] : ['release', '放開，穩穩停一下。'];
      const near = 1 - Math.abs(d.y - HEIGHT) / (HEIGHT - BALL_R);
      return at({ x: 0, y: HEIGHT, z: d.z }, '1.5 公尺', 0.7 * near + 0.3 * this.hold / HOLD_FRAMES, move);
    }
    if (this.lv === 1) {
      const z = stopAt(d.z, d.vz, -d.pit);
      const move = !this.hold && z > 0.28 ? ['forward', '往前飛向中線。']
        : !this.hold && z < -0.28 ? ['back', '輕輕往後退。'] : ['release', '放開，讓球機停在中線。'];
      const near = 1 - Math.abs(d.z) / START_Z;
      return at({ x: 0, y: HEIGHT, z: 0 }, '中線', 0.7 * near + 0.3 * this.hold / HOLD_FRAMES, move);
    }
    if (this.defense) {
      const ring = this.cfg.rings[0];
      const move = this.stage ? ['release', '放開，看看有沒有擋住。']
        : aligned(d) ? ['release', '放開，在這裡等藍球。'] : lateral(d);
      const near = 1 - Math.abs(d.x) / Math.abs(START_X);
      return at({ x: ring.x, y: ring.y, z: ring.z - 0.8 }, '守門位置', this.stage ? 0.9 : 0.65 * near, move);
    }
    if (this.stage) {
      const home = 1 + d.z / (RING.z + BALL_R);
      return at({ x: 0, y: RING.y, z: 0.3 }, '紅色半場', 0.5 + 0.5 * clamp(home), ['back', '得分了！往後退過中線。']);
    }
    const target = { x: 0, y: RING.y, z: -RING.z };
    const near = clamp((SHOT_Z - d.z) / (SHOT_Z + RING.z + BALL_R));
    if (this.lv === 2) {
      const aim = clamp(1 - Math.abs(d.x) / Math.abs(START_X));
      if (!this.game.score[0] && (!this.game.front[0] || (!aligned(d) && d.z < -RING.z + 0.7))) {
        return at({ x: d.x, y: RING.y, z: -RING.z + 1.4 }, '球門前', 0.3 * aim, ['back', '先退回藍環前面。']);
      }
      if (!aligned(d)) return at(target, '藍環中心', 0.3 * aim, lateral(d));
      return at(target, '藍環中心', 0.3 + 0.7 * near, ['forward', '往前飛，整顆穿過藍環。']);
    }
    return at(target, '藍環中心', 0.5 * near, ['forward', '往前飛，穿過藍環。']);
  }

  snapshot() {
    const m = this.game.snapshot(), lesson = this.guide();
    const done = this.phase === 'end';
    lesson.done = done;
    lesson.stage = this.stage;
    lesson.progress = done ? 1 : Math.min(0.99, clamp(lesson.progress));
    if (done) { lesson.action = 'release'; lesson.hint = '做到了！'; }
    return { ...m, p: this.phase, tm: 0, w: -1, lesson };
  }
}
