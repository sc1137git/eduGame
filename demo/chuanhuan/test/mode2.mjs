import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { Input, LAYOUT } from '../src/input.js';
import { CARDS, drawPad } from '../src/flight-pad.js';
import { Sim, DT, BALL_R, ARENA, RING, RING_INNER, stepDrone, collideArena, makeDrone,
  simConfig, emptyInput, attackDir, throttle, HOVER_THROTTLE, GOAL_SIGNAL_SECONDS } from '../src/sim.js';
import { Brief, STEPS } from '../src/brief.js';
import { makeRef } from '../src/stadium.js';
import { Learn } from '../src/learn.js';
import { cleanOpt } from '../src/server.mjs';
import { NetSession } from '../src/session.js';

const near = (a, b, e = 1e-8) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);
const frames = (s, count) => { for (let i = 0; i < count; i++) s.step(); };
const game = (mode = 'standard') => {
  const g = new Sim({ mode, goal: 'std' });
  g.human.fill(true);
  g.start();
  frames(g, Math.round(g.timer / DT));
  return g;
};
function place(g, id, p) {
  Object.assign(g.drones[id], p);
  g.prev[id] = g.drones[id].z;
  return g.drones[id];
}
function pilot(source, manual = false) {
  return Object.assign(Object.create(Input.prototype), {
    source, keyThrottle: 0, keys: {}, cb: {}, gear: 1, set: { layout: 'us', manual },
    pad: { axes: [0, 0, 0, 0], buttons: [] }, touch: { lx: 0, ly: 0, rx: 0, ry: 0, b: 0 },
  });
}
test('美國手｜鍵盤、觸控與手把對應同一個方向，左手升降轉向、右手前後橫移', () => {
  assert.equal(LAYOUT.us.left, '升降＋轉向');
  for (const [axis, touch, control, plus, minus] of [
    [1, 'ly', 't', 'KeyW', 'KeyS'], [0, 'lx', 'y', 'KeyD', 'KeyA'],
    [3, 'ry', 'p', 'ArrowUp', 'ArrowDown'], [2, 'rx', 'r', 'ArrowRight', 'ArrowLeft'],
  ]) for (const sign of [-1, 1]) for (const source of ['pad', 'touch', 'kb']) {
    const p = pilot(source);
    if (source === 'pad') p.pad.axes[axis] = sign * (axis % 2 ? -1 : 1);
    else if (source === 'touch') p.touch[touch] = sign;
    else p.keys[sign === 1 ? plus : minus] = 1;
    assert.deepEqual(p.read(), { ...emptyInput(), [control]: sign });
    p.pad.axes.fill(0);
    p.reset();
    assert.deepEqual(p.read(), emptyInput());
  }
});
test('美國手｜每張投影圖卡、雙桿方向和實機截圖的記錄都吻合', () => {
  const data = JSON.parse(readFileSync(new URL('../src/controls/frames.json', import.meta.url)));
  assert.equal(data.length, CARDS.length);
  const labels = ['左搖桿 ↑，右搖桿 回中', '左搖桿 回中，右搖桿 回中', '左搖桿 回中，右搖桿 ↑',
    '左搖桿 回中，右搖桿 回中', '左搖桿 回中，右搖桿 →', '左搖桿 回中，右搖桿 ↑',
    '左搖桿 回中，右搖桿 ↓', '左搖桿 回中，右搖桿 →', '左搖桿 回中，右搖桿 回中'];
  for (const [i, { level, frame, axes }] of data.entries()) {
    assert.deepEqual([level, frame], CARDS[i].slice(3));
    assert.ok(drawPad(axes).includes('aria-label="' + labels[i] + '"'));
    const shot = readFileSync(new URL('../src/controls/' + level + '-' + frame + '.webp', import.meta.url));
    assert.equal(shot.toString('ascii', 8, 12), 'WEBP');
  }
});
test('自動定高｜第一堂無網無門，後三關和正式比賽皆不會套用手動油門', () => {
  for (let lv = 0; lv < 5; lv++) {
    const s = new Learn({ lv, throttle: 'manual' });
    assert.equal(!!s.cfg.manual, false);
    assert.equal(!!s.cfg.openField, lv < 2);
    assert.deepEqual(s.cfg.goals, [lv === 4, lv === 2 || lv === 3]);
    if (lv < 2) assert.deepEqual(s.cfg.A, { hx: 1.5, h: 2.5, hz: 2 });
  }
  for (const mode of ['standard', 'attack', 'learn', 'atk', 'def']) {
    assert.ok(!simConfig({ mode, throttle: 'manual' }).manual);
    assert.ok(!cleanOpt({ mode, throttle: 'manual' }, true).throttle);
  }
  const cfg = simConfig({ mode: 'free' });
  const d = { ...makeDrone(0, 0, 0), y: 1.2 };
  for (let i = 0; i < 42; i++) stepDrone(d, { ...emptyInput(), p: 1 }, cfg, DT);
  near(d.y, 1.2);
  assert.ok(d.z < 0);
});
test('進階自由練習｜左桿控制推力，水平 55% 平衡、回中 50% 下降、前傾需要補油門', () => {
  const s = game('free');
  assert.equal(s.drones.filter(d => !d.bench).length, 1);
  const cfg = simConfig({ mode: 'free', throttle: 'manual' });
  assert.equal(cfg.manual, true);
  assert.equal(cfg.openField, true);
  assert.deepEqual(cfg.goals, [false, false]);
  assert.match(drawPad([0, -0.1, 0, 0]), /左搖桿 ↑，右搖桿 回中/);
  const open = new Sim({ mode: 'free', court: 'small', throttle: 'manual' });
  open.start();
  const pilotBall = place(open, 0, { y: open.cfg.ring.y, z: -open.cfg.ring.z + BALL_R });
  pilotBall.z -= 3 * BALL_R;
  open.checkGoals();
  assert.deepEqual(open.score, [0, 0]);
  assert.equal(HOVER_THROTTLE, 0.55);
  for (const source of ['pad', 'touch']) {
    const p = pilot(source, true);
    for (const [raw, power] of [[1, 1], [-1, 0], [0.1, 0.55], [0, 0.5]]) {
      p.pad.axes[1] = -raw; p.touch.ly = raw;
      near(throttle(p.read().t), power);
    }
  }
  const kb = pilot('kb', true);
  kb.keys.KeyW = 1;
  for (let i = 0; i < 110; i++) kb.read();
  kb.keys.KeyW = 0;
  near(throttle(kb.read().t), 0.55);
  kb.keys.KeyS = 1;
  near(throttle(kb.read().t), 0.545);
  kb.reset();
  near(throttle(kb.read().t), 0);
  const height = (t, p) => {
    const d = { ...makeDrone(0, 0, 0), y: 1.2 };
    for (let i = 0; i < 40; i++) stepDrone(d, { ...emptyInput(), t, p }, cfg, DT);
    return d.y;
  };
  near(height(0.1, 0), 1.2);
  assert.ok(height(0, 0) < 1.1 && height(0.1, 1) < 1.18 && height(0.3, 0) > 1.4);
});

test('20 公分球｜球徑、環內外徑、懸掛位置與 5 公分單邊餘裕使用相同單位', () => {
  const cfg = simConfig({ goal: 'std' });
  assert.equal(2 * BALL_R, 0.2);
  assert.equal(RING_INNER.std * 2, 0.30);
  near((cfg.inner + 2 * RING.tube) * 2, 0.5);
  near(cfg.inner - BALL_R, 0.05);
  near(ARENA.hz - RING.z, 1.5);
  assert.deepEqual([2 * ARENA.hz, 2 * ARENA.hx, ARENA.h, RING.y], [8, 4, 3, 2]);
  assert.equal(RING_INNER.easy * 2, 0.8);
  for (const sign of [1, -1]) {
    const d = { ...makeDrone(0, 0, 0), z: sign * RING.z, y: RING.y, x: 0.049 };
    collideArena(d, cfg);
    near(d.x, 0.049);
    d.x = 0.051;
    collideArena(d, cfg);
    near(d.x, 0.05);
  }
});
test('20 公分球｜高速擦框也會被推向內側，球門固定，撞到正面會彈回', () => {
  for (const sign of [-1, 1]) for (const offset of [0.049, 0.051, 0.20]) {
    for (const start of [0.28, 0.32, 0.36, 0.4]) {
      const d = { ...makeDrone(0, 0, 0), z: sign * (RING.z - start), y: RING.y, x: offset, vz: sign * 5 };
      const cfg = simConfig({ goal: 'std' }), before = { ...cfg.ring };
      const ev = [];
      for (let i = 0; i < 9; i++) stepDrone(d, emptyInput(), cfg, DT, ev);
      if (offset === 0.049) near(d.x, offset);
      if (offset === 0.051) assert.ok(d.x < 0.05 && d.vx < 0);
      if (offset === 0.20) assert.ok(sign * d.vz < 0 && ev.some(e => e.k === 'ring'));
      assert.deepEqual(cfg.ring, before);
    }
  }
});
test('20 公分球｜不接觸不會水平推開，兩台衝刺相撞不穿透，原地重疊也能分開', () => {
  const s = game('attack');
  const a = place(s, 0, { x: 0, y: 1, z: 0.10001 });
  const b = place(s, 3, { x: 0, y: 1, z: -0.10001 });
  s.collideDrones();
  near(a.z, 0.10001); near(b.z, -0.10001);
  a.z = b.z = 0;
  s.collideDrones();
  near(Math.abs(a.x - b.x), 0.2);
  for (const gap of [0.205, 0.22, 0.3]) {
    const g = game('attack');
    const red = place(g, 0, { x: 0, y: 1, z: gap / 2, vz: -7, bt: 0.2 });
    const blue = place(g, 3, { x: 0, y: 1, z: -gap / 2, vz: 7, bt: 0.2 });
    g.step();
    assert.ok(red.z > blue.z && red.vz > 0 && blue.vz < 0);
    assert.equal(g.events.filter(e => e.k === 'hit').length, 1);
    assert.ok(!g.events.some(e => e.k === 'stun'));
  }
});
test('下洗｜只壓低近距離正下方的球機，側移、離場、距離太遠都會解除', () => {
  const s = game();
  const lower = place(s, 0, { x: 0, y: 1, z: 0 });
  const upper = place(s, 3, { x: 0, y: 1.3, z: 0 });
  s.wash();
  const peak = lower.wash;
  assert.ok(peak > 0 && peak <= 1 && upper.wash === 0);
  s.step();
  assert.ok(lower.vy < 0 && upper.vy === 0);
  near(lower.vx, 0); near(lower.vz, 0);
  upper.x = 0.12;
  s.wash();
  assert.ok(lower.wash > 0 && lower.wash < peak);
  for (const change of [{ x: 0.23 }, { x: 0, y: 2 }, { y: 1.3, off: true }, { off: false, bench: true }]) {
    Object.assign(upper, change);
    s.wash();
    assert.equal(lower.wash, 0);
  }
});
test('校內旗號｜兩隊同時得分、隊友分批回場、晚到觀眾及再次進攻', () => {
  const s = game();
  for (const team of [0, 1]) {
    const dir = attackDir(team);
    place(s, team * 3, { y: RING.y, z: dir * (RING.z - 0.04), vz: dir * 3 });
    place(s, team * 3 + 1, { y: 1, z: dir * 0.8 });
  }
  while (!s.score[0] && s.time > 175) s.step();
  assert.deepEqual(s.score, [1, 1]);
  assert.deepEqual(s.signals(), [0, 1].map(() => ({ angle: 180, pending: 2 })));
  s.drones[0].vz = s.drones[3].vz = 0;
  frames(s, 44);
  assert.equal(s.signals()[0].angle, 180);
  s.step();
  assert.equal(s.signals()[0].angle, 90);
  const viewer = new NetSession({ send() {} }, { game: 42, opt: s.opt, names: [] }, -1);
  viewer.snap({ game: 42, k: s.tick, a: 0, e: [], ...s.snapshot() });
  assert.deepEqual(viewer.meta.flags, [{ angle: 90, pending: 2 }, { angle: 90, pending: 2 }]);
  s.drones[0].z = 0.3;
  s.step();
  assert.deepEqual(s.signals()[0], { angle: 90, pending: 1 });
  s.drones[0].z = -0.4;
  s.step();
  assert.ok(!s.eligible(s.drones[0]));
  s.drones[1].z = 0.3;
  s.step();
  assert.ok(s.eligible(s.drones[0]));
  assert.deepEqual(s.signals(), [{ angle: 0, pending: 0 }, { angle: 90, pending: 2 }]);
  assert.equal(s.events.filter(e => e.k === 'armed' && e.team === 0).length, 1);
  assert.ok(!s.eligible(s.drones[1]));
});
test('校內警告｜進球後正好第 5、9 秒只提醒未回場者，回場後不再催促', () => {
  const s = game();
  const striker = place(s, 0, { y: RING.y, z: -RING.z - 0.2 });
  place(s, 1, { y: 1, z: -0.8 });
  s.goalBy(striker);
  s.referee();
  striker.z = 0.5;
  const recalls = () => s.events.filter(e => e.k === 'recall').map(e => [e.id, e.n]);
  frames(s, 299);
  assert.deepEqual(recalls(), []);
  s.step();
  assert.deepEqual(recalls(), [[1, 1]]);
  frames(s, 239);
  assert.deepEqual(recalls(), [[1, 1]]);
  s.step();
  assert.deepEqual(recalls(), [[1, 1], [1, 2]]);
  s.drones[1].z = 0.4;
  frames(s, 300);
  assert.deepEqual(recalls(), [[1, 1], [1, 2]]);
  assert.deepEqual(s.signals()[0], { angle: 0, pending: 0 });
});
test('罰球｜進球只舉一次旗，沒有全隊回場階段，未進球不舉旗', () => {
  for (const ok of [true, false]) {
    const s = game();
    s.startPenalty({ team: 1, so: false });
    s.finishPenalty(ok);
    assert.deepEqual(s.signals()[1], { angle: ok ? 180 : 0, pending: 0 });
    frames(s, Math.round(GOAL_SIGNAL_SECONDS / DT));
    assert.deepEqual(s.signals()[1], { angle: 0, pending: 0 });
  }
});
test('地面裁判｜每位計分裁判只有一支旗，直上、指向己方半場、直下', () => {
  assert.equal(makeRef().flag, null);
  for (const team of [0, 1]) {
    const r = makeRef(team ? 0x37a6ff : 0xff5b4a);
    r.g.rotation.y = team ? -Math.PI / 2 : Math.PI / 2;
    const flags = [];
    r.g.traverse(o => { if (o.name === 'signalFlag') flags.push(o); });
    assert.equal(flags.length, 1);
    assert.equal(r.g.position.y, 0);
    for (const angle of [180, 90, 0, 45]) {
      r.signal(angle);
      const tip = r.flag.localToWorld(new Vector3(0, -0.60, 0));
      const hand = r.flag.getWorldPosition(new Vector3());
      const direction = tip.sub(hand).normalize();
      near(direction.x, 0);
      near(direction.y, angle === 180 ? 1 : angle === 90 ? 0 : -1);
      near(direction.z, angle === 90 ? -attackDir(team) : 0);
      assert.equal(r.g.position.y, 0);
    }
  }
});
test('賽前說明｜逐段播放，所有球機和鏡頭座標都有限，旗號只有三種', () => {
  const b = new Brief();
  const angles = [];
  for (const [n, step] of STEPS.entries()) {
    b.go(n);
    while (!b.end) {
      b.update(DT);
      for (const v of [...b.cam.pos, ...b.cam.look, b.cam.fov]) assert.ok(Number.isFinite(v));
      for (const q of b.d) assert.ok([q.x, q.y, q.z, q.pit, q.rol].every(Number.isFinite));
      for (const f of b.flags) assert.ok([0, 90, 180].includes(f.angle));
    }
    if (step.c === 3) angles.push(b.flags[0].angle);
  }
  assert.deepEqual(angles, [180, 90, 0]);
});
