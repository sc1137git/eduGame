import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, DT, RING, GOLDEN_SECONDS, attackDir, isTimedMatch } from '../src/sim.js';

function advance(game, frames) {
  for (let i = 0; i < frames; i++) game.step();
}

function match(mode, opt = {}) {
  const game = new Sim({ mode, minutes: 1, sets: 1, ...opt });
  game.human.fill(true);
  game.start();
  advance(game, Math.round(3.6 / DT));
  assert.equal(game.phase, 'play');
  return game;
}

function assertFinished(game, winner) {
  const m = game.snapshot();
  assert.equal(m.p, 'end');
  assert.equal(m.tm, 0);
  assert.equal(m.w, winner);
  assert.deepEqual(m.pe, [0, 0]);
  assert.equal(m.pn, 0);
  assert.equal(m.so, 0);
  assert.equal(m.ov, 0);
  assert.deepEqual(game.queue, []);
  assert.deepEqual(game.events.filter(e => ['whistle', 'golden', 'penalty', 'penend', 'shootout', 'end'].includes(e.k)),
    [{ k: 'whistle', long: 1 }, { k: 'end', w: winner }]);
}

test('到點收場｜六人不操作，兩種玩法的 1、3、5 分鐘單局都在最後一幀平手結束', () => {
  for (const mode of ['standard', 'attack']) {
    for (const minutes of [1, 3, 5]) {
      const game = match(mode, { minutes, timed: true });
      advance(game, Math.round(minutes * 60 / DT) - 1);
      assert.equal(game.phase, 'play');
      assert.equal(game.time, DT);
      game.step();
      assertFinished(game, -1);
      assert.deepEqual(game.score, [0, 0]);
      assert.deepEqual(game.sets, [0, 0]);
      const stopped = game.tick;
      advance(game, 60);
      assert.equal(game.tick, stopped);
      assertFinished(game, -1);
    }
  }
});

// 讓前鋒用原本的物理從對方球門正面飛過，保留整顆穿環與回場判定。
function approach(game, team) {
  const d = game.drones[team * 3], dir = attackDir(team);
  Object.assign(d, { x: 0, y: RING.y, z: dir * (RING.z - 0.05), vz: dir * 4 });
  game.prev[d.id] = d.z;
  return d;
}

test('到點收場｜紅隊領先、藍隊領先與雙方同分都依終場實際進球判定', () => {
  for (const mode of ['standard', 'attack']) {
    for (const teams of [[0], [1], [0, 1]]) {
      const game = match(mode, { timed: true });
      for (const team of teams) approach(game, team);
      game.time = 10 * DT;
      advance(game, 10);
      const expected = [0, 1].map(t => Number(teams.includes(t)));
      assert.deepEqual(game.score, expected);
      assert.deepEqual([game.stats[0].g, game.stats[3].g], expected);
      assertFinished(game, teams.length === 1 ? teams[0] : -1);
    }
  }
});

test('到點收場｜未回場搶攻和防守堵門照記犯規，畫面事件及終場都不給罰球', () => {
  const game = match('standard', { timed: true });
  approach(game, 0).armed = false;
  // 先讓紅方搶攻，再把藍方守門機送到環口，避免撞擊改變路徑。
  advance(game, 10);
  Object.assign(game.drones[4], { x: 0, y: RING.y, z: -RING.z });
  advance(game, 90);
  assert.deepEqual(game.score, [0, 0]);
  assert.deepEqual(game.events.filter(e => e.k === 'foul'), [
    { k: 'foul', id: 0, why: 'early', to: 1, awarded: false },
    { k: 'foul', id: 4, why: 'ring', to: 0, awarded: false },
  ]);
  assert.deepEqual(game.snapshot().pe, [0, 0]);
  game.time = DT;
  game.step();
  assertFinished(game, -1);
  assert.deepEqual(game.snapshot().s.map(s => s.f), [1, 0, 0, 0, 1, 0]);
});

test('原規則｜未勾選、開關不是布林值或多局時，保留標準罰球、點球與全攻擊球加賽', () => {
  for (const opt of [{}, { timed: false }, { timed: 'true' }, { timed: 1 }, { timed: true, sets: 3 }]) {
    const standard = match('standard', opt);
    standard.foul(standard.drones[0], 'ring');
    assert.equal(standard.events.at(-1).awarded, true);
    assert.deepEqual(standard.snapshot().pe, [0, 1]);
    standard.time = DT;
    standard.step();
    assert.equal(standard.snapshot().pn.so, 0);
    standard.finishPenalty(false);
    standard.afterPenalties();
    if (opt.sets === 3) assert.equal(standard.phase, 'pause');
    else assert.equal(standard.snapshot().pn.so, 1);
    const attack = match('attack', opt);
    attack.time = DT;
    attack.step();
    assert.equal(attack.over, true);
    assert.equal(attack.time, GOLDEN_SECONDS);
  }
});

test('原規則｜自由練習不會到點結束，其他練習和新手任務也不啟用', () => {
  for (const mode of ['free', 'atk', 'def', 'learn']) {
    assert.equal(isTimedMatch({ mode, sets: 1, timed: true }), false);
  }
  const free = match('free', { timed: true });
  const before = free.time;
  advance(free, 60);
  assert.equal(free.phase, 'play');
  assert.ok(free.time > before);
});
