const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const THREE = require("../demo/island/vendor/three.r128.min.js");
const Island = require("../demo/island/flight.js");
const source = ["level", "progress", "district"]
  .map((file) => fs.readFileSync(require.resolve("../demo/campus/" + file + ".js"), "utf8"))
  .join("\n");
const { Delivery, FlightLog, CityBodies, sites, orders } = vm.runInNewContext(
  source + "\n;({Delivery,FlightLog,CityBodies,sites,orders})",
  { THREE, Island, CAMPUS: { field: { cz: -18.546 } } },
);
function fly(g, seconds, axes = {}) {
  const input = { lift: 0, turn: 0, forward: 0, right: 0, ...axes };
  for (let i = 0; i < Math.round(seconds * 90); i++) g.move(1 / 90, input);
}
function at(g, q) {
  g.pos.set(q.x, q.y, q.z);
  g.velocity.set(0, 0, 0);
}
function load(g) {
  at(g, g.target);
  fly(g, 2);
  assert.equal(g.phase, "carry");
  assert.equal(g.remaining, g.order.seconds);
}
function deliver(g) {
  const points = g.points,
    coins = g.coins;
  at(g, g.target);
  fly(g, g.guard ? 1 : 2);
  assert.equal(g.phase, "receipt");
  assert.equal(g.points, points);
  assert.equal(g.coins, coins);
  fly(g, 1.2, { lift: 1 });
  fly(g, 4);
  assert.equal(g.outcome, "success");
  assert.equal(g.points, points + 100);
  assert.equal(g.coins, coins + 50);
}
const storage = () => ({
  getItem(key) {
    return this[key];
  },
  setItem(key, value) {
    this[key] = value;
  },
});
test("All ten levels contain the eleven planned orders and pay once per receipt", () => {
  const g = new Delivery(() => false),
    log = new FlightLog(g, storage());
  assert.equal(orders.length, 11);
  assert.equal(orders.map((o) => o.shop.code).join(","), "A1,A2,B,C,D,F,D,C,M,F,M");
  assert.equal(orders.map((o) => o.drop.code).join(","), "1,8,2,3,4,5,6,7,1,2,3");
  for (let i = 0; i < orders.length; i++) {
    assert.equal(g.index, i);
    assert.equal(g.order, orders[i]);
    assert.equal(g.start, i === 1 ? sites.H2 : sites.H);
    fly(g, 1);
    assert.equal(g.remaining, g.order.seconds);
    load(g);
    deliver(g);
    log.record();
    assert.equal(log.cleared.size, i === 9 ? 9 : Math.min(i + 1, 10));
    g.reset(log.nextIndex);
  }
  assert.equal(g.index, 0);
  assert.equal(g.points, 1100);
  assert.equal(g.coins, 550);
});
test("Only orders for school destinations permit guard substitution", () => {
  const g = new Delivery(() => false);
  for (let i = 0; i < orders.length; i++) {
    g.reset(i);
    g.toggle();
    assert.equal(g.guard, false);
    load(g);
    const selected = g.target;
    g.toggle();
    if ([0, 1, 2, 3, 8, 9, 10].includes(i)) {
      assert.equal(g.target, sites.G);
      deliver(g);
    } else {
      assert.equal(g.target, selected);
      at(g, sites.G);
      fly(g, 2);
      assert.equal(g.phase, "carry");
    }
  }
});
test("Drink-only orders have no deadline. Gentle flight recovers from a turn", () => {
  const g = new Delivery(() => false);
  g.reset(4);
  load(g);
  fly(g, 180);
  assert.equal(g.outcome, "");
  fly(g, 1.6, { forward: 1, turn: 1 });
  assert.ok(g.shake >= 70);
  fly(g, 4.4);
  assert.equal(g.shake, 0);
  deliver(g);
});
test("Repeated abrupt reversals can spill a drink, an assisted collision stop cannot", () => {
  const g = new Delivery(() => false);
  g.reset(6);
  load(g);
  fly(g, 1, { forward: 1 });
  g.hit = () => true;
  fly(g, 0.6, { forward: 1 });
  assert.ok(g.blocked);
  assert.equal(g.shake, 0);
  g.hit = () => false;
  for (let i = 0; i < 14; i++) fly(g, 0.39, { right: i % 2 ? 1 : -1 });
  assert.equal(g.outcome, "spill");
  assert.equal(g.points, -30);
  assert.equal(g.coins, 0);
});
test("1F and 2F use distinct handoff positions and altitudes", () => {
  const g = new Delivery(() => false);
  g.reset(6);
  load(g);
  at(g, sites.E);
  fly(g, 3);
  assert.equal(g.phase, "carry");
  at(g, sites.R);
  g.pos.y = sites.E.y;
  fly(g, 3);
  assert.equal(g.phase, "carry");
  deliver(g);
});
test("Double order restores the second leg after a reload or a failed attempt", () => {
  const store = storage();
  const g = new Delivery(() => false),
    log = new FlightLog(g, store);
  log.choose(10);
  load(g);
  deliver(g);
  log.record();
  const second = new Delivery(() => false),
    resume = new FlightLog(second, store);
  assert.equal(second.index, 10);
  assert.equal(resume.cleared.size, 0);
  load(second);
  fly(second, 2.5, { turn: 1, forward: 1 });
  resume.record();
  assert.equal(second.outcome, "spill");
  assert.equal(second.points, 70);
  assert.equal(second.coins, 50);
  resume.choose(3);
  resume.choose(10);
  assert.equal(second.index, 10);
  load(second);
  deliver(second);
  resume.record();
  assert.equal(second.points, 170);
  assert.equal(second.coins, 100);
  assert.ok(resume.cleared.has(10));
  assert.equal(resume.checkpoint, false);
  resume.choose(10);
  assert.equal(second.index, 9);
});
test("Chilled soup and a spill on the same tick penalize one order only", () => {
  const g = new Delivery(() => false);
  g.reset(5);
  load(g);
  g.remaining = 0.001;
  g.shake = 99.98;
  fly(g, 4, { forward: 1, turn: 1 });
  assert.equal(g.outcome, "cold");
  assert.equal(g.points, -30);
  assert.equal(g.coins, 0);
});
test("Broken or blocked local storage never prevents playing", () => {
  const g = new Delivery(() => false);
  const disk = {
    getItem() {
      return "{";
    },
    setItem() {
      throw Error("private browsing");
    },
  };
  const log = new FlightLog(g, disk);
  assert.equal(log.canSave, false);
  log.choose(9);
  load(g);
  deliver(g);
  log.record();
  assert.ok(log.cleared.has(9));
});
test("City collision volumes include roofs and round tree crowns without sealing nearby clear space", () => {
  const bodies = new CityBodies();
  bodies.add(-351, 5, -131, 19, 10, 12);
  bodies.add(12, 6, 24, 6, 5, 6, true);
  assert.ok(bodies.hit(new THREE.Vector3(-351, 10.1, -131)));
  assert.ok(!bodies.hit(new THREE.Vector3(-351, 10.5, -131)));
  assert.ok(bodies.hit(new THREE.Vector3(12, 6, 24)));
  assert.ok(!bodies.hit(new THREE.Vector3(14.8, 6, 26.8)));
});
test("Returning through level nine does not replay a completed first leg", () => {
  const g = new Delivery(() => false);
  const log = new FlightLog(g, storage());
  log.choose(10);
  load(g);
  deliver(g);
  log.record();
  log.choose(9);
  load(g);
  deliver(g);
  log.record();
  g.reset(log.nextIndex);
  assert.equal(g.index, 10);
  assert.equal(g.order.dish, "漢堡可樂");
});
