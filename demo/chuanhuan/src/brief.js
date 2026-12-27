// 賽前說明動畫：照劇本演出，不是真的比賽。每一步都能單獨播放，所以可以隨時跳上一步、下一步。
import { makeDrone, simConfig, RING, ARENA, BALL_R, GOAL_SIGNAL_SECONDS } from './sim.js';
const Z = ARENA.hz - 0.45, sm = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const path = (t, K) => { if (t <= K[0][0]) return K[0].slice(1); for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const u = sm((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K[i].slice(1).map((v, j) => K[i - 1][j + 1] + (v - K[i - 1][j + 1]) * u); } return K[K.length - 1].slice(1); };
const own = (i) => (i < 3 ? 1 : -1), sx = (i) => [0, -0.7, 0.7][i % 3] * own(i), start = (i) => [sx(i), BALL_R, own(i) * Z], area = (i) => [sx(i) * 1.55, 0, own(i) * (ARENA.hz + 1.1)];
const hover = (i, t) => [sx(i) * 1.35, 1.36 + Math.sin(t * 1.6 + i) * 0.06, own(i) * [0.9, 1.9, 1.9][i % 3]];
export const CHAPTERS = ['賽前準備', '得分與回場', '罰球', '裁判旗號'];
const MAIN = { pos: [-0.27, 1.16, 0.6], look: [-ARENA.hx - 0.85, 0.67, 0], fov: 57 };
// 從正面看紅隊計分裁判。旗子指向畫面左方，也就是紅隊的 +z 半場。
const gest = angle => B => {
  B.flags[0].angle = angle;
  // 上方章節列和下方字幕外的空間，用來完整顯示腳底到旗尖。
  B.cam = { pos: [0.75, 1.21, -RING.z + 0.52], look: [-ARENA.hx - 0.85, 1.21, -RING.z + 0.52], fov: 61, flagDemo: true };
};

export const STEPS = [
  { c: 0, t: '認識場地', x: '這是校內三對三。球徑 20 公分。示範場長 8、寬 4、高 3 公尺，環心高 2 公尺，內徑 30 公分。紅隊攻藍環，藍隊攻紅環。', run(B, t) { const a = -0.9 + t * 0.09; B.cam = { pos: [Math.sin(a) * 6.8, 4.4, Math.cos(a) * 7.3], look: [0, 0.75, 0], fov: 58 }; } },
  { c: 0, t: '選手進場佈球', x: '裁判通知後，選手拿著球機進場，放在自己底線中間的起飛區。電池和設定要在進場前就檢查好。', d: 11, run(B, t) {
    B.cam = { pos: [-4.8 + t * 0.1, 3.6, 6.8], look: [0, 0.42, 2.6], fov: 56 };
    for (let i = 0; i < 6; i++) { const s = start(i), a = area(i), o = own(i), t0 = 0.3 + (i % 3) * 0.7, K = [[t0, a[0], a[2]], [t0 + 1.3, s[0], o * (ARENA.hz - 0.12)], [t0 + 3.4, s[0], s[2] + o * 0.40]], [x, z] = path(t, K), [x2, z2] = path(t + 0.06, K), mv = Math.hypot(x2 - x, z2 - z) > 0.004, dn = sm((t - t0 - 3.6) / 0.9), up = sm((t - t0 - 5) / 0.7), yaw = mv ? Math.atan2(x2 - x, z2 - z) : o < 0 ? 0 : Math.PI, bend = dn - up; B.p[i] = { x, z, yaw, walk: mv, carry: 1 - up, bend }; const q = B.d[i]; q.bench = false; const f = 0.42 + 0.2 * dn; q.x = x + Math.sin(yaw) * f + (s[0] - x - Math.sin(yaw) * f) * dn; q.z = z + Math.cos(yaw) * f + (s[2] - z - Math.cos(yaw) * f) * dn; q.y = 1.12 + (BALL_R - 1.12) * dn; q.off = true; } } },
  { c: 0, t: '人先離場', x: '放好球機後馬上離開場地，回到操控區拿起遙控器。確認場內沒有人，才可以解鎖馬達。', d: 8, run(B, t) {
    B.put(); B.cam = { pos: [-4.4, 3.4, 7.2], look: [0, 0.58, 2.6], fov: 58 }; for (let i = 0; i < 6; i++) { const s = start(i), a = area(i), o = own(i), t0 = 0.2 + (i % 3) * 0.5, K = [[t0, s[0], s[2] + o * 0.40], [t0 + 1.9, s[0], o * (ARENA.hz - 0.12)], [t0 + 3.3, a[0], a[2]]], [x, z] = path(t, K), [x2, z2] = path(t + 0.06, K), mv = Math.hypot(x2 - x, z2 - z) > 0.004; B.p[i] = { x, z, yaw: mv ? Math.atan2(x2 - x, z2 - z) : o > 0 ? Math.PI : 0, walk: mv, ctrl: !mv && t > 2 }; } } },
  { c: 0, t: '誰是攻擊球？', x: '校內標準攻守每隊只有一台攻擊球，由前鋒操控，只有它穿環才算分。看燈條就認得出來。燈的顏色和隊伍相反，紅隊的攻擊球亮藍燈，藍隊的攻擊球亮紅燈。', d: 12, run(B, t) { B.put(); B.pilots(); B.hi = [0, 3]; const b = t > 6.5, o = b ? -1 : 1; B.d[b ? 3 : 0].off = false; B.d[b ? 3 : 0].y = BALL_R + sm((t - (b ? 6.7 : 0.6)) / 1) * 0.45; B.cam = { pos: [o * Math.sin(t * 0.35) * 0.48, 0.85, o * (Z - 1.3)], look: [0, 0.33, o * Z], fov: 46, cut: b ? 2 : 1 }; } },
  { c: 0, t: '防守球做什麼？', x: '另外兩台可以在門前擋住對方的攻擊球，也可以上前幫隊友開路。防守球自己穿環不算分。', d: 10, run(B, t) {
    B.air(t); B.hi = [1, 2];
    B.set(1, path(t, [[0, -0.9, 1.6, 1.9], [2.4, -0.1, 2, 1.9], [4.6, 0.35, 2, 1.9], [10, 0, 2, 1.9]]));
    B.set(3, path(t, [[0, 0.45, 1.7, -0.6], [2.4, -0.1, 2, 1.7], [2.9, -0.35, 1.9, 1.3], [4.6, 0.35, 2, 1.7], [5.2, 0.55, 1.8, 1.2], [10, 0.35, 1.6, 0.3]]));
    if (t > 5) B.set(2, path(t, [[5, 0.95, 1.36, 1.9], [8, 0.25, 1.8, -0.75], [10, 0.25, 1.9, -1.5]]));
    B.once(2.4, 'bump', { i: 3 }); B.once(4.6, 'bump', { i: 3 });
    B.cam = { pos: [2.6, 2.8, 3.4], look: [0, 1.5, 1.1], fov: 56 };
  } },
  { c: 0, t: '解鎖與開始', x: '全員退出場地後，先聽裁判口令。這段示範先解鎖，聽到開始音才能起飛。遊戲裡等倒數結束再推左桿。', d: 12, run(B, t) { B.put(); B.pilots(); B.big = t > 1 && t < 3.6 ? '準備好了嗎？' : t >= 3.6 && t < 5.6 ? '解鎖！' : t >= 8 && t < 9.4 ? '開始！' : ''; B.once(4, 'spin'); B.once(8, 'go'); for (let i = 0; i < 6; i++) { B.d[i].off = t < 4; if (t > 8) B.set(i, path(t, [[8, ...start(i)], [11, ...hover(i, t)]])); } B.cam = t < 3.8 ? { ...MAIN, cut: 1 } : { pos: [4.5, 3.4, 5.8], look: [0, 0.65, 0], fov: 60, cut: 2 }; } },
  { c: 1, t: '怎樣算得分', x: '攻擊球從正面整顆穿過對方的球門環，得 1 分。從後面穿過來，或是被撞回來沒有完全通過，都不算。', d: 10, run(B, t) { B.fly(t); B.hi = [0];
    B.set(0, path(t, [[0.6, 0.9, 1.25, 0.8], [3, 0.4, 1.8, -1.1], [4.2, 0, 2, -1.95], [5.4, 0, 2, -2.75], [10, 0.3, 1.85, -3]]));
    B.set(4, [0.6, 1.75, -1.9]);
    if (t >= 5.1) { B.sc[0] = 1; B.flags[0].angle = t < 5.1 + GOAL_SIGNAL_SECONDS ? 180 : 90; B.d[0].armed = false; }
    B.once(5.1, 'goal', { team: 0 });
    B.cam = t < 5 ? { pos: [1.35, 2.6, -0.65], look: [0, 1.83, -2.2], fov: 54 } : { pos: [1.4, 2.3, -0.15], look: [-1.2, 1.43, -2.5], fov: 60 };
  } },
  { c: 1, t: '得分後全隊回場', x: '得分後，三台都要各自退回己方半場一次，可以先後回來。已經在己方半場的球機也算回場。等三台都回過場才能再得分。', d: 11, run(B, t) { B.fly(t); B.hi = [0, 1, 2]; B.sc[0] = 1;
    B.set(0, path(t, [[0, 0, 2, -2.8], [2, 1.15, 1.7, -2.9], [5.6, 0.73, 1.35, 0.65], [11, 0.4, 1.4, 1]]));
    B.set(1, path(t, [[0.6, -0.65, 1.5, -1.25], [3.4, -0.82, 1.35, 0.85], [11, -0.82, 1.35, 1.1]]));
    B.set(2, path(t, [[0.6, 1, 1.1, -0.85], [2.8, 1.1, 1.2, 1], [11, 1.1, 1.2, 1.3]]));
    const red = B.d.slice(0, 3);
    for (const q of red) q.armed = q.z > 0;
    const missing = red.filter(q => !q.armed).length;
    B.flags[0].angle = t < GOAL_SIGNAL_SECONDS ? 180 : missing ? 90 : 0;
    B.big = t < GOAL_SIGNAL_SECONDS ? '180° 進球' : missing ? '90° 還有 ' + missing + ' 台未回場' : t < 8 ? '0° 可以再進攻了' : '';
    if (!missing) B.once(0, 'ok');
    B.cam = { pos: [4.7, 4.5, 1.45], look: [-0.35, 0.8, -0.65], fov: 62 };
  } },
  { c: 1, t: '沒回場又搶攻', x: '紅隊還有一台沒退過中線回到己方半場，攻擊球就再次穿環。這球不算分。裁判維持平舉。一般局藍隊獲得罰球，到點收場只記違規。', d: 11, run(B, t) { B.fly(t); B.hi = t < 4 ? [2] : [0]; B.sc[0] = 1; B.d[2].armed = false; B.flags[0].angle = 90;
    B.set(2, [1, 1.15 + Math.sin(t * 2) * 0.05, -1]);
    B.set(0, path(t, [[1.8, 0.2, 1.6, 0.9], [4.6, 0, 2, -1.85], [5.8, 0, 2, -2.85], [11, 0.25, 1.8, -3]]));
    B.once(5.5, 'bad'); B.big = t < 3.4 && t > 0.6 ? '這台還沒回來' : t > 5.6 && t < 8.6 ? '不算分！' : '';
    B.cam = t < 5 ? { pos: [3.1, 3.4, 1.45], look: [0.1, 1.2, -1.25], fov: 60 } : { pos: [1.5, 2.5, -0.65], look: [-1.2, 1.65, -2.5], fov: 60 };
  } },
  { c: 1, t: '不能堵住球門', x: '防守球可以在球門前面擋，但不能停在自己的球門環裡面。堵住滿 1.5 秒算犯規。一般局每隊最多獲得 5 次罰球，到點收場只記違規。', d: 9, run(B, t) { B.fly(t); B.hi = [1];
    B.set(1, path(t, [[0, -0.4, 1.8, 1.9], [1.6, -0.4, 1.8, 1.9], [2.5, 0, 2, 2.0], [2.8, 0, 2, 2.5], [9, 0, 2, 2.5]]));
    B.set(3, [0.35, 1.85 + Math.sin(t) * 0.1, 1.3]); B.once(4.3, 'bad');
    B.big = t > 0.4 && t < 1.8 ? '門前可以擋' : t > 4.3 ? '堵門犯規' : '';
    B.cam = { pos: [-1.35, 2.5, 1], look: [0.15, 1.8, 2.4], fov: 62 };
  } },
  { c: 2, t: '罰球：誰上場', x: '罰球時一對一。罰球那隊派攻擊球，對方派一台防守球來守。其他球機停在地上，不能參加。守門者堵門滿 1.5 秒會被移出門環。', d: 9, run(B, t) { B.pilots(); B.pens(t); B.cam = { pos: [-3.4, 3.8, 1.8], look: [0.15, 1.1, 0.85], fov: 62 }; } },
  { c: 2, t: '罰球：10 秒決勝', x: '裁判發出信號後開始算 10 秒。攻擊球想辦法繞過防守球穿環，進了得 1 分。時間到還沒進，這次罰球就結束。', d: 13, run(B, t) { B.pilots(); B.pens(t); const T = Math.max(0, t - 1); B.set(3, path(T, [[0, 0, 1.6, 0], [2, 0.1, 2, 1.5], [2.5, 0, 1.8, 1.15], [4, -0.75, 2.35, 1.55], [5, -0.7, 2.25, 1.85], [6, 0, 2, 2.05], [7.1, 0, 2, 2.85]]));
    B.set(1, path(T, [[0, 0, 2, 1.85], [2, 0.1, 2, 1.7], [3.2, 0.05, 2, 1.95], [4.3, -0.48, 2.25, 2.03], [5.4, -0.64, 2.35, 2.12], [7, -0.5, 2.1, 2.15]]));
    B.once(1, 'go'); B.once(3, 'bump', { i: 3 }); B.once(7.8, 'goal', { team: 1 });
    if (t >= 7.8) { B.sc[1] = 1; B.flags[1].angle = t < 7.8 + GOAL_SIGNAL_SECONDS ? 180 : 0; }
    B.big = t < 1 ? '' : t < 7.8 ? String(Math.ceil(10 - T)) : t < 10.5 ? '進了！' : '';
    B.cam = { pos: [-1.9, 2.95, -0.45], look: [0.15, 1.65, 2], fov: 60 };
  } },
  { c: 3, t: '180°　進球', x: '裁判站在地上，手上只有一支旗。紅隊前鋒整顆穿過藍環得分時，紅旗直直舉到頭頂。', tag: '校內三對三', run: gest(180) },
  { c: 3, t: '90°　回半場', x: '裁判平舉同一支旗，指向得分隊自己的半場。跟著旗子退過中線，還不能再搶分。', tag: '校內三對三', run: gest(90) },
  { c: 3, t: '0°　可以進攻', x: '全隊三台都各自回過己方半場後，旗子垂直放下。現在前鋒可以再進攻。', tag: '校內三對三', run: gest(0) },
];

export class Brief {
  constructor() { this.brief = true; this.local = true; this.opt = { mode: 'standard', goal: 'std', court: 'full', sets: 1, minutes: 3 }; this.cfg = simConfig(this.opt); this.slot = -1; this.meta = null; this.events = []; this.names = ['紅隊攻擊球', '紅隊防守球', '紅隊防守球', '藍隊攻擊球', '藍隊防守球', '藍隊防守球']; this.d = [0, 1, 2, 3, 4, 5].map((i) => makeDrone(i, i < 3 ? 0 : 1, i % 3)); this.view = this.d; this.last = this.d.map(() => null); this.go(0); }
  go(n) { this.n = Math.max(0, Math.min(STEPS.length - 1, n)); this.t = 0; this.done = new Set(); this.fresh = true; this.last = this.d.map(() => null); this.sc = [0, 0]; this.flags = [{ angle: 0 }, { angle: 0 }]; this.end = false; const s = STEPS[this.n]; this.dur = Math.max(s.d || 8, s.x.length * 0.2 + 1.5); }
  me() { return null; } close() {}
  once(at, k, o = {}) { if (this.t >= at && !this.done.has(k + at)) { this.done.add(k + at); this.events.push({ k, ...o }); } }
  set(i, p) { const q = this.d[i]; q.bench = false; q.off = false; [q.x, q.y, q.z] = p; }
  put() { for (let i = 0; i < 6; i++) { this.set(i, start(i)); this.d[i].off = true; } }
  pilots() { for (let i = 0; i < 6; i++) { const a = area(i); this.p[i] = { x: a[0], z: a[2], yaw: own(i) > 0 ? Math.PI : 0, ctrl: true }; } }
  air(t) { this.pilots(); for (let i = 0; i < 6; i++) this.set(i, hover(i, t)); } fly(t) { this.air(t); }
  pens(t) {
    for (const i of [0, 2, 4, 5]) {
      this.set(i, [own(i) * (i % 3 === 2 ? 1.5 : -1.5), BALL_R, own(i) * (i < 3 ? 0.55 : Z)]);
      this.d[i].off = true;
    }
    this.set(3, [0, 1.6, 0]); this.set(1, [Math.sin(t) * 0.12, 2, 1.85]); this.hi = [1, 3];
  }
  update(dt) {
    if (!this.hold) this.t += dt; if (this.t > this.dur) this.end = true; const t = Math.min(this.t, this.dur); this.p = new Array(6).fill(null); this.hi = []; this.big = ''; for (const q of this.d) { q.bench = true; q.armed = true; q.off = false; q.yaw = q.team ? Math.PI : 0; }
    this.flags[0].angle = this.flags[1].angle = 0;
    STEPS[this.n].run(this, t); if (this.fresh) { this.camCut = true; this.fresh = false; }
    if (this.cam.cut !== this.cutId) { this.cutId = this.cam.cut; this.camCut = true; }
    this.d.forEach((q, i) => { const l = this.last[i], c = Math.cos(q.yaw), s = Math.sin(q.yaw); if (l && dt > 0 && !q.bench) { const vx = (q.x - l[0]) / dt, vz = (q.z - l[2]) / dt, k = Math.min(1, dt * 8); q.pit += ((q.off ? 0 : Math.max(-0.5, Math.min(0.5, (-vx * s - vz * c) * 0.13))) - q.pit) * k; q.rol += ((q.off ? 0 : Math.max(-0.5, Math.min(0.5, (vx * c - vz * s) * 0.13))) - q.rol) * k; } this.last[i] = [q.x, q.y, q.z]; });
  }
}
