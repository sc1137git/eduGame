// Run with node --test tests/drone-soccer.test.cjs (no npm install needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const { Flight, ARENA, GATE, PAD, axes } = require('../demo/island/flight.js');

function practice(mode = 'match') {
  const game = new Flight();
  const events = [];
  game.reset(mode);
  function move(dt, input, floor = () => .14) {
    game.update(dt, { ...axes(), ...input }, e => events.push(e), floor);
  }
  return { game, events, move };
}

test('one point per forward crossing, including on slow displays', () => {
  for (const rate of [4, 15, 30, 60, 120]) {
    const { game, events, move } = practice();
    for (const pitch of [1, -1, 1]) {
      for (let tick = 0; tick < rate * 2; tick++) move(1 / rate, { pitch });
    }
    assert.equal(game.score, 2);
    assert.deepEqual(events, ['goal', 'rearmed', 'goal']);
  }
});

test('speedometer is stable at fractional and exact substep durations', () => {
  for (const rate of [1, 6, 15, 24, 30, 60, 90, 120]) {
    const { game, move } = practice('free');
    for (let i = 0; i < rate; i++) move(1 / rate, { pitch: 1 });
    assert.ok(Math.abs(game.speed - 4.6) < .01, 'incorrect speed at ' + rate + ' fps');
  }
});

test('turning around inside the attacking half does not grant another point', () => {
  const { game, events, move } = practice();
  move(2, { pitch: 1 });
  move(.62, { pitch: -1 });
  assert.ok(game.z > GATE.z && game.z < 0);
  move(.95, { pitch: 1 });
  assert.equal(game.score, 1);
  assert.deepEqual(events, ['goal']);
  move(1.5, { pitch: -1 });
  assert.equal(game.canScore, true);
});

test('the crossing point determines the result, not the end of the frame', () => {
  const { game, events } = practice();
  game.z = GATE.z - .08;
  game.x = GATE.radius + .025;
  game.checkGate(GATE.radius - .06, GATE.height, GATE.z + .08, e => events.push(e));
  assert.deepEqual(events, ['goal']);
});

test('side misses and backwards crossings never score', () => {
  const { game, events, move } = practice();
  game.x = GATE.radius + .015;
  move(2, { pitch: 1 });
  game.x = 0;
  move(1, { pitch: -1 });
  assert.deepEqual(events, ['miss', 'reverse']);
  assert.equal(game.score, 0);
});

test('time stops once and reset clears the flight state', () => {
  const { game, events, move } = practice();
  move(ARENA.duration - .25);
  move(1, { pitch: 1 });
  const end = { ...game };
  move(20, { throttle: 1 });
  assert.deepEqual({ ...game }, end);
  assert.equal(game.ended, true);
  assert.equal(game.remaining, 0);
  assert.deepEqual(events, ['end']);
  game.reset();
  assert.deepEqual(game, new Flight());
});

test('manual assembly starts on the pad and requires lift before moving', () => {
  const { game, move } = practice();
  game.pad = true;
  game.reset();
  move(.9, { pitch: 1 });
  assert.equal(game.z, PAD.z);
  assert.equal(game.y, PAD.top + PAD.skids);
  move(.9, { pitch: 1, throttle: 1 });
  assert.ok(game.z < PAD.z && game.y > GATE.height);
});

test('defenders block a straight approach before the goal', () => {
  const { game, events, move } = practice();
  game.defence = true;
  move(6, { pitch: 1 });
  assert.equal(game.score, 0);
  assert.ok(game.z > GATE.z && game.y === GATE.height);
  assert.deepEqual(events, ['blocked']);
  game.reset();
  assert.ok(game.defence);
  assert.deepEqual(game.goalieX, [-.2,.2]);
});

test('flying above a keeper still scores and a keeper cannot block the return', () => {
  const { game, events, move } = practice();
  game.defence = true;
  game.y = GATE.height + .27;
  move(2, { pitch: 1 });
  assert.equal(game.score, 1);
  game.y = GATE.height;
  move(1.5, { pitch: -1 });
  assert.deepEqual(events, ['goal', 'rearmed']);
});

test('yaw changes forward direction and arena bounds are enforced', () => {
  const { game, move } = practice();
  game.yaw = -Math.PI / 2;
  move(3, { pitch: 1, throttle: 1 });
  assert.equal(game.x, ARENA.width / 2);
  assert.ok(Math.abs(game.z - PAD.z) < .001);
  assert.equal(game.y, ARENA.ceiling);
  move(8, { pitch: -1, throttle: -1 });
  assert.equal(game.x, -ARENA.width / 2);
  assert.equal(game.y, .14);
});

test('free flight clears terrain and has no score or clock limit', () => {
  const { game, events, move } = practice('free');
  move(12, { pitch: 1 }, (_, z) => z < -6 ? 4.7 : .14);
  assert.ok(Math.abs(game.z + 27) < 1e-9);
  assert.equal(game.y, 4.7);
  move(182, { throttle: 1 });
  assert.equal(game.y, 12);
  assert.ok(!game.ended && game.score === 0);
  assert.deepEqual(events, []);
});

test('the island model leaves clearance over the beacon, boat and hillside canopy', () => {
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const { createContext, runInContext } = require('node:vm');
  const THREE = require('../demo/island/vendor/three.r128.min.js');
  const Island = { ...require('../demo/island/flight.js') };
  const context = createContext({ THREE, Island });
  for (const file of ['geometry.js', 'land.js']) {
    runInContext(readFileSync(join(__dirname, '../demo/island', file), 'utf8'), context);
  }
  const { clearance } = Island.makeLand(new THREE.Scene(), 317);
  assert.equal(clearance(0, PAD.z), .14);
  assert.ok(clearance(6.65, -14.98) > 4.8 + .12);
  assert.ok(clearance(-3.89, -22.5) > 2.28 + .12);
  // This frond extends past a steep drop on the north-west island.
  assert.ok(clearance(-17.728, -20.268) > 3.355 + .12);
});
