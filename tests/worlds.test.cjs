// Exercise the same generated terrain and collision functions as the browser,
// without launching WebGL or downloading assets.
const test = require('node:test');
const assert = require('node:assert/strict');
const renderOffline = require('../tools/export-drone-soccer.cjs');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const THREE = require('../demo/island/vendor/three.r128.min.js');
const Island = { ...require('../demo/island/flight.js') };
const directory = join(__dirname, '../demo/island');
const names = ['stars', 'desert', 'taipei', 'bitan', 'island'];
const context = vm.createContext({ THREE, Island });

const html = readFileSync(join(directory, '../Drone_Soccer.html'), 'utf8');
for (const [, script] of html.matchAll(/src="island\/([\w/-]+\.js)(?:\?v=[\w-]+)?"/g)) {
  if (['game.js', 'flight.js', 'gamepad.js'].includes(script)) continue;
  vm.runInContext(readFileSync(join(directory, script), 'utf8'), context, { filename: script });
}

function build(id) {
  const scene = new THREE.Scene();
  const world = Island.worlds[id]({
    scene, seed: 317, sun: Island.v(-.452, .491, -.745).normalize(),
    renderer: { domElement: { width: 760, height: 492 } },
    key: new THREE.DirectionalLight(), fill: new THREE.HemisphereLight()
  });
  world.resize?.(true);
  world.update(2.4);
  return { scene, world };
}

test('every menu entry has a renderer, cover and standalone launch option', () => {
  assert.deepEqual([...html.matchAll(/data-scene="(\w+)"/g)].map(m => m[1]), names);
  assert.deepEqual(Object.keys(Island.worlds).sort(), [...names].sort());
  const output = renderOffline('scenes');
  assert.match(renderOffline(), /data-start="island"/);
  assert.throws(() => renderOffline('unknown'), /Unknown destination/);
  assert.ok(output.includes('id="preview-left"') && output.includes('id="preview-right"'));
  assert.ok(output.includes('MODE 2') && output.includes('id="btn-ground"'));
  assert.match(output, /data-start="scenes"/);
  assert.equal((output.match(/src="data:image\/webp;base64,/g) || []).length, names.length);
  assert.doesNotMatch(output, /<script\b[^>]*\bsrc=|<link rel="stylesheet"|googletagmanager\.com/i);
  assert.match(output, /Copyright .*three\.js authors/i);
  for (const name of names) {
    assert.ok(output.includes('I.worlds.' + name));
    assert.ok(renderOffline(name).includes('data-start="' + name + '"'));
  }
});

for (const name of names) {
  test(name + ' has an unobstructed court and a navigable free flight area', () => {
    const { scene, world } = build(name);
    assert.ok(scene.children.length > 0);
    const equipment = Island.makeEquipment(scene, world.wave);
    const game = new Island.Flight();
    equipment.sync(game, 2.4, false, true, true, false, true);
    const mark = scene.getObjectByName('H · takeoff and landing');
    assert.ok(mark.visible && mark.parent.visible);
    assert.equal(mark.parent.name, world.wave ? 'Floating launch pad' : 'Launch pad');
    game.pad = true;
    game.reset('free');
    assert.equal(game.y, Island.PAD.top + Island.PAD.skids);
    game.update(.5, { ...Island.axes(), pitch: 1 }, assert.fail, world.clearance, world.ceiling);
    assert.equal(game.z, Island.PAD.z);
    game.update(.5, { ...Island.axes(), throttle: 1 }, assert.fail, world.clearance, world.ceiling);
    assert.ok(game.y > 1);
    // Inspect both low approaches and arrivals above a landmark.
    for (const altitude of [1.2, 6]) {
      for (let z = -27; z <= 27; z += .5) {
        for (let x = -27; x <= 27; x += .5) {
          if (x * x + z * z > 27 ** 2) continue;
          const floor = world.clearance(x, z, altitude);
          const top = world.ceiling?.(x, z, altitude) ?? 12;
          if (!(.14 <= floor && floor <= top && top <= 12)) {
            assert.fail('Invalid flight corridor at ' + [x, z, altitude, floor, top].join(', '));
          }
          if (Math.abs(x) <= 2 && Math.abs(z) <= 3) assert.equal(floor, .14);
        }
      }
    }
    if (name === 'taipei') assert.ok(world.clearance(4.62, -14.25, 1.2) > 5.57);
    if (name === 'stars') assert.ok(world.clearance(4.12, -7.8, 1.2) > 1.2);
    if (world.ceiling) checkPassage(name, world);
    world.dispose?.();
  });
}

function checkPassage(name, world) {
  const bridge = name === 'bitan';
  const x = bridge ? 0 : 5.9, z = bridge ? -12.55 : -13;
  const duration = Math.hypot(x, Island.PAD.z - z) / 4.6 + .12;
  const lower = world.ceiling(x, z, 1.2), upper = world.clearance(x, z, 6);
  assert.ok(1.2 < lower && lower < upper && upper < 6);
  for (const high of [false, true]) {
    const flight = new Island.Flight();
    flight.reset('free');
    flight.y = high ? 6 : 1.2;
    flight.yaw = -Math.atan2(x, Island.PAD.z - z);
    function move(dt, input) {
      flight.update(dt, { ...Island.axes(), ...input }, assert.fail, world.clearance, world.ceiling);
    }
    move(duration, { pitch: 1 });
    assert.ok(Math.hypot(flight.x - x, flight.z - z) < .05);
    // Holding the opposite vertical control must not pass through the deck.
    move(1, { throttle: high ? -1 : 1 });
    assert.ok(high ? flight.y >= upper : flight.y <= lower);
    move(1.4, { pitch: 1 });
    assert.ok(flight.z < z - 5);
    assert.equal(flight.score, 0);
  }
}
