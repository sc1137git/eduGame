// Standard Gamepad API snapshots, including the unoccupied slots in getGamepads().
const test = require('node:test');
const assert = require('node:assert/strict');
const FlightPad = require('../demo/island/gamepad.js');
const { axes, Flight } = require('../demo/island/flight.js');

function device(index = 1) {
  return {
    index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false }))
  };
}

test('unsupported devices and denied access leave all axes neutral', () => {
  const pad = new FlightPad();
  for (const [devices, status] of [
    [undefined, 'unavailable'],
    [[null, null], 'waiting'],
    [[{ ...device(), connected: false }], 'waiting'],
    [[{ ...device(), mapping: '' }], 'unsupported'],
    [[{ ...device(), axes: [0, 0] }], 'unsupported']
  ]) {
    assert.equal(pad.sample(devices), undefined);
    assert.equal(pad.status, status);
    assert.equal(pad.connected, false);
    assert.deepEqual(pad.input, axes());
  }
});

test('ignore wake-up and background presses, then fire once per press', () => {
  const unit = device(), pad = new FlightPad();
  const press = (index, down) => {
    unit.buttons[index].pressed = down;
    return pad.sample([null, unit]).action;
  };
  assert.equal(press(0, true), undefined);
  assert.equal(pad.index, 1);
  assert.equal(press(0, true), undefined);
  assert.equal(press(0, false), undefined);
  assert.equal(press(0, true), 'confirm');
  assert.equal(press(0, true), undefined);
  press(0, false);
  pad.ignoreHeldButtons();
  assert.equal(press(9, true), undefined);
  press(9, false);
  assert.equal(press(9, true), 'pause');
  assert.equal(press(9, true), undefined);
  press(9, false);
  assert.equal(press(2, true), 'alt');
});

test('radial dead zone filters drift, preserves diagonals and caps travel', () => {
  const unit = device(), pad = new FlightPad();
  const move = (...values) => {
    unit.axes = values;
    return pad.sample([null, unit]).moved;
  };
  assert.equal(move(.08, .08, -.12, .08), false);
  assert.deepEqual(pad.input, axes());
  assert.equal(move(0, -1, 1, 0), true);
  assert.deepEqual(pad.input, { throttle: 1, yaw: 0, pitch: 0, roll: 1 });
  assert.equal(move(0, -1, 1, 0), false);
  move(-.58, 0, -1, 1);
  assert.ok(Math.abs(pad.input.yaw + .5) < 1e-10);
  assert.ok(Math.abs(pad.input.pitch + Math.SQRT1_2) < 1e-10);
  assert.equal(pad.input.pitch, pad.input.roll);
  move(Number.NaN, 1, 0, Infinity);
  assert.deepEqual(pad.input, axes());
});

test('both sticks must return to neutral after a pause or controller change', () => {
  const first = device(), second = device(0), pad = new FlightPad();
  first.axes[3] = -1;
  pad.sample([null, first]);
  assert.deepEqual(pad.input, axes());
  first.axes[3] = 0;
  pad.sample([null, first]);
  first.axes[3] = -1;
  pad.sample([second, first]);
  assert.equal(pad.index, 1);
  assert.equal(pad.input.pitch, 1);
  pad.release();
  pad.sample([second, first]);
  assert.deepEqual(pad.input, axes());
  first.axes[3] = 0;
  pad.sample([second, first]);
  first.axes[1] = -1;
  pad.sample([second, first]);
  assert.equal(pad.input.throttle, 1);
  second.axes[1] = 1;
  pad.sample([second, null]);
  assert.equal(pad.connected, false);
  assert.deepEqual(pad.input, axes());
  pad.sample([second, null]);
  assert.equal(pad.index, 0);
  assert.deepEqual(pad.input, axes());
});

test('right stick scores, crosses midfield and scores a second time', () => {
  const unit = device(), pad = new FlightPad(), game = new Flight();
  const events = [];
  pad.sample([null, unit]);
  for (const y of [-1, 1, -1]) {
    unit.axes[3] = y;
    pad.sample([null, unit]);
    game.update(2, pad.input, event => events.push(event), () => .14);
  }
  assert.deepEqual(events, ['goal', 'rearmed', 'goal']);
  assert.equal(game.score, 2);
});
