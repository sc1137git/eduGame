const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const THREE = require("../demo/island/vendor/three.r128.min.js");
const Island = require("../demo/island/flight.js");
const src = fs.readFileSync(require.resolve("../demo/campus/level.js"), "utf8");
const { Delivery, sites, range, campusCollider } = vm.runInNewContext(
  src + "\n;({Delivery,sites,range,campusCollider})",
  { THREE, Island, CAMPUS: { field: { cz: -18.546 } } },
);
const fly = (g, n, axes = {}) => {
  const input = { lift: 0, right: 0, turn: 0, forward: 0, ...axes };
  for (let i = 0; i < n; i++) g.move(1 / 90, input);
};
function point(g, k) {
  const q = sites[k];
  g.pos.set(q.x, q.y, q.z);
  g.velocity.set(0, 0, 0);
}
test("One order, two manual legs, exactly one payout after acceptance", () => {
  const g = new Delivery(() => false);
  point(g, "S");
  fly(g, 220);
  assert.equal(g.points, 0);
  g.home();
  fly(g, 45, { lift: 1 });
  for (const phase of ["pickup", "carry"]) {
    assert.equal(g.phase, phase);
    g.faceTarget();
    for (let i = 0; i < 1200 && range(g.pos, g.target) > 2; i++)
      fly(g, 1, { forward: 1 });
    fly(g, 420);
  }
  fly(g, 10000);
  assert.equal(g.points, 100);
  assert.equal(g.coins, 50);
});
test("Guard requires selection, landing and a stopped drone", () => {
  const scene = new THREE.Scene(),
    mark = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.22));
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(sites.G.x, 0.045, sites.G.z);
  mark.userData.groundMark = true;
  scene.add(mark);
  const g = new Delivery(campusCollider(scene));
  point(g, "A");
  fly(g, 200);
  point(g, "G");
  fly(g, 180);
  assert.equal(g.phase, "carry");
  g.toggle();
  g.pos.y = 2;
  fly(g, 180);
  assert.equal(g.phase, "carry");
  fly(g, 60, { lift: -1 });
  assert.equal(g.pos.y, sites.G.y);
  assert.equal(g.blocked, 0);
  fly(g, 90);
  assert.equal(g.phase, "receipt");
  assert.equal(g.points, 0);
  fly(g, 120);
  assert.equal(g.points, 100);
  assert.equal(g.coins, 50);
});
test("No cooling before pickup, no refund on returning home, retry preserves score", () => {
  const g = new Delivery(() => false);
  fly(g, 9000);
  assert.equal(g.remaining, 90);
  point(g, "A");
  fly(g, 200);
  fly(g, 300);
  g.home();
  assert.ok(g.remaining < 88);
  fly(g, 9300);
  assert.equal(g.points, -30);
  assert.equal(g.coins, 0);
  g.reset();
  assert.equal(g.phase, "pickup");
  assert.equal(g.points, -30);
});
test("Building blocks a horizontal approach but allows flying above", () => {
  const scene = new THREE.Scene(),
    wall = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 8));
  wall.position.set(-24, 2, 11);
  scene.add(wall);
  const g = new Delivery(campusCollider(scene));
  fly(g, 42, { lift: 1 });
  assert.equal(g.blocked, 0);
  fly(g, 100, { forward: 1 });
  assert.ok(g.pos.x < -24.5);
  assert.ok(g.blocked > 0);
  fly(g, 100, { lift: 1 });
  assert.equal(g.blocked, 0);
  fly(g, 100, { forward: 1 });
  assert.ok(g.pos.x > -23);
});
test("Returning to H clears the collision warning immediately", () => {
  const g = new Delivery((p) => p.y > 1);
  fly(g, 45, { lift: 1 });
  assert.ok(g.blocked > 0);
  g.home();
  assert.equal(g.blocked, 0);
});
