const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const THREE = require("../demo/island/vendor/three.r128.min.js");
const Island = require("../demo/island/flight.js");
const files = ["level", "camera"].map((name) =>
  fs.readFileSync(require.resolve("../demo/campus/" + name + ".js"), "utf8"),
);
const { Delivery, FlightCamera } = vm.runInNewContext(
  files.join("\n") + "\n;({Delivery, FlightCamera})",
  { THREE, Island, CAMPUS: { field: { cz: -18.546 } }, performance },
);
function setup() {
  const g = new Delivery(() => false);
  const c = new THREE.PerspectiveCamera(62, 1.6, 0.045, 920);
  const lens = new FlightCamera(c);
  lens.update(g, false);
  return { g, c, lens };
}
test("H observer stays put as the drone moves and turns", () => {
  const { g, c, lens } = setup();
  const initial = c.position.clone();
  g.pos.set(20, 14, 55);
  g.yaw = 2.8;
  lens.update(g, false);
  assert.ok(c.position.equals(initial));
  assert.ok(g.pos.clone().project(c).length() < 1.01);
  assert.equal(initial.y, 1.58);
});
test("V follows the nose and switches back without altering flight", () => {
  const { g, c, lens } = setup();
  const initial = c.position.clone();
  g.pos.set(7, 9, 10);
  g.velocity.set(1, 2, 3);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    g.yaw = yaw;
    const snapshot = JSON.stringify(g);
    lens.toggle();
    assert.ok(lens.update(g, false).fpv);
    assert.ok(c.position.distanceTo(g.pos) < 0.14);
    const dir = c.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    assert.ok(dir.distanceTo(new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw))) < 1e-6);
    lens.overhead = true;
    const down = lens.update(g, false);
    assert.ok(down.bird && down.fpv);
    assert.ok(c.position.distanceTo(g.pos) < 0.05);
    assert.ok(c.getWorldDirection(new THREE.Vector3()).y < -0.999);
    assert.ok(c.up.distanceTo(dir) < 1e-6);
    lens.overhead = false;
    assert.ok(lens.update(g, false).fpv);
    lens.toggle();
    assert.ok(lens.update(g, false).ground);
    assert.ok(c.position.equals(initial));
    assert.equal(JSON.stringify(g), snapshot);
  }
});
test("A blocked sight line is independent of a collision", () => {
  const { g, lens } = setup();
  g.pos.set(10, 4, 11);
  g.hit = (p) => Math.abs(p.x) < 1;
  lens.update(g, false);
  assert.equal(lens.occluded, true);
  assert.equal(g.blocked, 0);
});
