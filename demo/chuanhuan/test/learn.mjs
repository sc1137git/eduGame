import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { Learn, LESSONS } from '../src/learn.js';
import { Input } from '../src/input.js';
import { BALL_R, SMALL_RING as RING, emptyInput, hasGoal, simConfig } from '../src/sim.js';
import { framePortraitGoal } from '../src/render.js';
import { LEVELS } from '../src/train.js';

const defaultDefense = structuredClone(LEVELS.def[0]);

function start(lv) {
  const game = new Learn({ mode: 'learn', lv });
  game.start();
  return game;
}

// 只透過操控量推進，不直接改球機位置、速度或計分狀態。
function fly(game, frames, input = {}) {
  game.inputs[0] = { ...emptyInput(), ...input };
  for (let i = 0; i < frames; i++) game.step();
}

function finished(game) {
  const m = game.snapshot();
  assert.equal(m.p, 'end');
  assert.equal(m.lesson.done, true);
  assert.equal(m.lesson.progress, 1);
  const final = structuredClone(m);
  fly(game, 120, { p: 1, t: 1, r: -1 });
  assert.deepEqual(game.snapshot(), final);
  assert.equal(game.events.filter(e => e.k === 'end').length, 1);
}

test('五關都不會自己過關，漏球自動再發且不扣分', () => {
  assert.equal(LESSONS.length, 5);
  for (const [lv, lesson] of LESSONS.entries()) {
    const game = start(lv);
    const initial = structuredClone(game.snapshot());
    assert.ok(lesson.name && lesson.goal && lesson.tip);
    let launches = 0;
    for (let i = 0; i < 60 * 45; i++) {
      const before = game.drones[3].z;
      game.step();
      if (lv === 4 && game.drones[3].z < before - 1) launches++;
    }
    const m = game.snapshot();
    assert.equal(m.p, 'play');
    assert.equal(m.tm, 0);
    assert.equal(m.lesson.done, false);
    assert.deepEqual(m.sc, [0, 0]);
    assert.ok(!game.events.some(e => ['end', 'tmiss', 'foul'].includes(e.k)));
    if (lv === 4) assert.ok(launches > 3);
    game.start();
    assert.deepEqual(game.snapshot(), initial);
    assert.equal(game.events.length, 0);
  }
});

test('只開放當關方向，誤觸轉向、衝刺及其他軸不會偏離或過關', () => {
  for (const lv of LESSONS.keys()) {
    const s = start(lv), d = s.drones[0];
    const xyz = [d.x, d.y, d.z];
    fly(s, 240, {
      y: 1, g: 2, b: 1,
      t: lv === 0 ? NaN : 1, p: lv === 0 || lv === 4 ? 1 : Infinity, r: lv === 2 || lv === 4 ? NaN : 1,
    });
    assert.deepEqual([d.x, d.y, d.z], xyz);
    assert.equal(d.yaw, 0);
    assert.equal(d.boost, 1);
    assert.equal(s.phase, 'play');
  }
});

test('第 1 關｜飛越目標高度不算，放開並停穩才算', () => {
  const s = start(0);
  fly(s, 430, { t: 1 });
  fly(s, 90);
  assert.ok(s.drones[0].y > 2.3);
  assert.equal(s.snapshot().lesson.action, 'down');
  assert.equal(s.phase, 'play');
  fly(s, 124, { t: -1 });
  fly(s, 30);
  assert.equal(s.phase, 'play');
  fly(s, 90);
  finished(s);
  s.start();
  assert.equal(s.drones[0].y, BALL_R);
  assert.equal(s.snapshot().lesson.progress, 0);
});

test('第 2 關｜飛過中線仍有慣性，停在中線才過關', () => {
  const s = start(1);
  fly(s, 410, { p: 1 });
  assert.equal(s.phase, 'play');
  assert.ok(s.drones[0].z < -0.8);
  assert.equal(s.snapshot().lesson.action, 'back');
  s.start();
  fly(s, 135, { p: 1 });
  assert.equal(s.snapshot().lesson.action, 'release');
  fly(s, 210);
  assert.ok(Math.abs(s.drones[0].z) <= 0.42);
  assert.ok(Math.abs(s.drones[0].vz) < 0.35);
  finished(s);
});

test('新手任務只有畫面上的環會碰撞或得分，一般比賽仍保留兩座球門', () => {
  const goals = cfg => [0, 1].map(team => hasGoal(cfg, team));
  for (const court of ['small', 'full']) assert.deepEqual(goals(simConfig({ court })), [true, true]);
  assert.deepEqual(LESSONS.map((_, i) => goals(start(i).cfg)), [
    [false, false], [false, false], [false, true], [false, true], [true, false],
  ]);
  const middle = start(1);
  fly(middle, 500, { p: 1 });
  assert.ok(middle.drones[0].z <= -middle.cfg.A.hz + BALL_R + 0.01);
  assert.deepEqual(middle.snapshot().sc, [0, 0]);

  const aim = start(2);
  fly(aim, 113, { p: -1, r: 1 });
  fly(aim, 40, { r: 1 });
  assert.ok(aim.drones[0].z > RING.z);
  assert.ok(!aim.events.some(e => e.k === 'ring'));
  aim.start();
  fly(aim, 150, { p: 1, r: 1 });
  assert.ok(aim.events.some(e => e.k === 'ring'));
  assert.equal(aim.phase, 'play');
});

test('第 3 關｜直式畫面同時看得到紅球和整個藍環', () => {
  const s = start(2), { hx, hz } = s.cfg.A;
  const edge = s.cfg.inner + 2 * RING.tube;
  for (const aspect of [320 / 900, 390 / 844, 3 / 4, 0.99]) {
    const cam = new PerspectiveCamera(68, aspect, 0.05, 80);
    for (const x of [s.drones[0].x, BALL_R - hx, 0, hx - BALL_R]) {
      for (const z of [s.drones[0].z, BALL_R - hz, -RING.z, hz - BALL_R]) {
        cam.fov = framePortraitGoal(cam, { x, y: RING.y, z }, s.cfg);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        for (const sign of [-1, 1]) {
          for (const p of [
            new Vector3(x + sign * BALL_R, RING.y, z),
            new Vector3(x, RING.y + sign * BALL_R, z),
            new Vector3(sign * edge, RING.y, -RING.z),
            new Vector3(0, RING.y + sign * edge, -RING.z),
          ]) {
            p.project(cam);
            assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1);
          }
        }
      }
    }
  }
});

test('第 3 關｜繞過環或只進半顆就折返都不算，退回再進能過關', () => {
  const s = start(2);
  fly(s, 210, { p: 1 });
  assert.equal(s.phase, 'play');
  assert.equal(s.snapshot().lesson.action, 'back');
  assert.equal(s.snapshot().sc[0], 0);
  for (let i = 0; i < 100 && s.phase === 'play'; i++) fly(s, 18, read('kb', 'us', s.snapshot().lesson.action));
  finished(s);
  assert.equal(s.snapshot().lesson.target.z, -RING.z);
  s.start();
  fly(s, 180, { r: 1 });
  fly(s, 175);
  fly(s, 97, { p: 1 });
  let far = s.drones[0].z;
  for (let i = 0; i < 100; i++) {
    fly(s, 1, { p: -1 });
    far = Math.min(far, s.drones[0].z);
  }
  assert.ok(far < -RING.z && far > -RING.z - BALL_R);
  assert.equal(s.snapshot().sc[0], 0);
  assert.equal(s.phase, 'play');
  fly(s, 300, { p: 1 });
  assert.equal(s.snapshot().sc[0], 1);
  finished(s);
});

test('第 4 關｜真的得分後，必須回到己方半場', () => {
  const s = start(3);
  fly(s, 180, { p: -1 });
  assert.ok(s.drones[0].z > 0);
  assert.equal(s.snapshot().lesson.stage, 0);
  fly(s, 440, { p: 1 });
  fly(s, 120);
  const m = s.snapshot();
  assert.deepEqual(m.sc, [1, 0]);
  assert.equal(m.p, 'play');
  assert.equal(m.lesson.stage, 1);
  assert.equal(m.lesson.action, 'back');
  assert.equal(s.drones[0].armed, false);
  fly(s, 360, { p: -1 });
  assert.equal(s.drones[0].armed, true);
  assert.ok(s.drones[0].z > 0);
  finished(s);
});

test('第 5 關｜攔到來球後還要確認沒進門，重試不影響原有練習', () => {
  const s = start(4);
  fly(s, 600);
  assert.equal(s.phase, 'play');
  assert.deepEqual(s.snapshot().sc, [0, 0]);
  fly(s, 145, { r: 1 });
  for (let i = 0; i < 450 && !s.snapshot().lesson.stage; i++) fly(s, 1);
  assert.ok(s.events.some(e => e.k === 'hit' && e.a === 0 && e.b === 3));
  assert.equal(s.phase, 'play');
  assert.equal(s.snapshot().lesson.stage, 1);
  fly(s, 95);
  assert.equal(s.phase, 'play');
  fly(s, 1);
  assert.deepEqual(s.snapshot().sc, [1, 0]);
  finished(s);
  s.start();
  fly(s, 600);
  assert.equal(s.phase, 'play');
  assert.equal(s.snapshot().lesson.stage, 0);
  assert.deepEqual(LEVELS.def[0], defaultDefense);
});

const keys = { up: 'KeyW', down: 'KeyS', forward: 'ArrowUp', back: 'ArrowDown', right: 'ArrowRight', left: 'ArrowLeft' };
const axes = {
  easy: { up: 'ry', forward: 'ly', right: 'lx' },
  us: { up: 'ly', forward: 'ry', right: 'rx' },
  jp: { up: 'ry', forward: 'ly', right: 'rx' },
};

// 不依賴瀏覽器。以三種裝置的原始值走真正的配置轉換、死區與物理。
function read(source, layout, action) {
  const raw = { lx: 0, ly: 0, rx: 0, ry: 0, b: 0 };
  const positive = { down: 'up', back: 'forward', left: 'right' }[action];
  if (action !== 'release') raw[axes[layout][positive || action]] = positive ? -0.8 : 0.8;
  return Input.prototype.read.call({
    source, set: { layout }, gear: 2, touch: raw,
    keys: action === 'release' ? {} : { [keys[action]]: 1 },
    pad: { axes: [raw.lx, -raw.ly, raw.rx, -raw.ry], buttons: [] },
  });
}

test('三種裝置｜只跟著每次一個動作的提示，三種搖桿配置都能過五關', () => {
  for (const source of ['kb', 'touch', 'pad']) {
    for (const layout of source === 'kb' ? ['easy'] : Object.keys(axes)) {
      for (const [lv, lesson] of LESSONS.entries()) {
        const s = start(lv);
        for (let i = 0; i < 100 && s.phase === 'play'; i++) {
          const h = s.snapshot().lesson;
          assert.ok(h.progress >= 0 && h.progress < 1);
          assert.ok(h.label && h.hint && [h.target.x, h.target.y, h.target.z].every(Number.isFinite));
          assert.ok(h.action === 'release' || lesson.actions.includes(h.action));
          fly(s, 18, read(source, layout, h.action));
        }
        assert.equal(s.phase, 'end', `${source} ${layout} ${lesson.name}`);
        finished(s);
      }
    }
  }
});

test('慢慢讀提示｜每隔半秒到一秒才換按鍵也能過關', () => {
  for (const wait of [30, 36, 42, 48, 54, 60]) {
    for (const lv of LESSONS.keys()) {
      const s = start(lv);
      for (let i = 0; i < 40 && s.phase === 'play'; i++) {
        fly(s, wait, read('kb', 'us', s.snapshot().lesson.action));
      }
      assert.equal(s.phase, 'end', `第 ${lv + 1} 關，每隔 ${wait} 幀`);
    }
  }
});
