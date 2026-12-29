// All coordinates are in the anniversary model's X/Z frame. Y is the height
// of the drone centre, including the raised courtyard or balcony where needed.
const T = THREE,
  V = T.Vector3,
  clamp = Island.clamp;
const range = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const zone = { left: -405, right: 159, top: -196, bottom: 258, ceiling: 40 };
function locationAt(code, name, x, z, base = 0, role = "drop", person = "") {
  const color = { start: "#183747", shop: "#c54a12", drop: "#007c64", guard: "#235fb2" }[role];
  const y = base + { start: 0.32, shop: 2.2, drop: 2, guard: 0.23 }[role];
  return { code, name, x, z, base, y, role, color, person };
}
const sites = {
  H: locationAt("H", "操場起飛台", -27, 11.1, 0, "start"),
  H2: locationAt("H", "教材園起飛台", 31.4, 61.8, 0.86, "start"),
  A: locationAt("A1", "校園餐車", 4.5, 10.25, 0, "shop"),
  A2: locationAt("A2", "119 餐廳外", 31.4, 39.8, 0.86, "shop"),
  B: locationAt("B", "早餐店", -87, 137, 0, "shop"),
  C: locationAt("C", "便當店", 45, 109, 0, "shop"),
  D: locationAt("D", "飲料店", 67, 145, 0, "shop"),
  F: locationAt("F", "麵店", -55, 138, 0, "shop"),
  M: locationAt("M", "麥當勞", -350, -142, 0, "shop"),
  S: locationAt("1", "司令台", 27, CAMPUS.field.cz, 0, "drop", "教練"),
  L: locationAt("2", "立德樓外", -40.5, 51, 0.83, "drop", "值日老師"),
  Z: locationAt("3", "中正樓前", -22, -40.3, 0, "drop", "社團老師"),
  P: locationAt("4", "三民公園", 74, 105, 0, "drop", "散步客"),
  E: locationAt("5", "活動中心 1F", 78, 64, 0, "drop", "志工"),
  R: locationAt("6", "閱覽室 2F", 78, 60.2, 4.2, "drop", "館員"),
  N: locationAt("7", "51 巷 5 弄", 96, 220.5, 0, "drop", "住戶"),
  T: locationAt("8", "教材園", 4.5, 40.75, 0.86, "drop", "園藝老師"),
  G: locationAt("G", "警衛室", -27.8, 82.4, 0, "guard", "警衛"),
};
function order(level, title, shop, drop, dish, seconds, liquid, skill, hint) {
  const start = level === 2 ? sites.H2 : sites.H;
  return {
    level,
    title,
    start,
    shop: sites[shop],
    drop: sites[drop],
    dish,
    seconds,
    liquid,
    skill,
    hint,
    allowGuard: ["S", "L", "Z", "T"].includes(drop),
  };
}
const orders = [
  order(
    1,
    "操場第一單",
    "A",
    "S",
    "熱飯糰",
    90,
    false,
    "定點懸停",
    "沿跑道旁的空地飛到餐車，取餐後轉向司令台。",
  ),
  order(
    2,
    "花圃旁的茶",
    "A2",
    "T",
    "冰紅茶",
    0,
    true,
    "平順減速",
    "從教材園的 H 起飛，沿花圃旁的空地靠近餐廳。杯子搖晃時放開搖桿。",
  ),
  order(
    3,
    "跨牆早餐",
    "B",
    "L",
    "熱蛋餅",
    90,
    false,
    "跨越校牆",
    "飛到三民路 75 巷口。回程可以越過校牆，往中庭的立德樓外下降。",
  ),
  order(
    4,
    "警衛室代收",
    "C",
    "Z",
    "雞腿便當",
    105,
    false,
    "切換收餐點",
    "到 22 巷口取餐。可直送中正樓，也可按 G 改送警衛室，降落停穩 1 秒。",
  ),
  order(
    5,
    "公園的冰茶",
    "D",
    "P",
    "檸檬綠茶",
    0,
    true,
    "避開樹冠",
    "從 51 巷口取飲料，找到三民公園入口的綠圈。先減速再下降。",
  ),
  order(
    6,
    "熱湯不晃",
    "F",
    "E",
    "牛肉湯麵",
    95,
    true,
    "送湯與保溫",
    "麵店在通學巷對街。把湯麵送到三民市民活動中心一樓外的交付台。",
  ),
  order(
    7,
    "同棟不同層",
    "D",
    "R",
    "水果茶",
    0,
    true,
    "樓層辨識",
    "這次要送到三民閱覽室二樓陽台，目標高度 6.2 m。一樓的志工不能代收。",
  ),
  order(
    8,
    "巷裡的便當",
    "C",
    "N",
    "排骨便當",
    70,
    false,
    "俯視定位",
    "飛到三民路 51 巷 5 弄，按 B 看清屋簷與收餐圈，再降到巷內。",
  ),
  order(
    9,
    "麥當勞回校",
    "M",
    "S",
    "漢堡薯條",
    155,
    false,
    "遠程返校",
    "從中正路 331 號取餐，越過街廓飛回操場。司令台與警衛室都能收餐。",
  ),
  order(
    10,
    "雙單挑戰",
    "F",
    "L",
    "湯麵",
    65,
    true,
    "限時送湯",
    "第一單送到立德樓。送達後再接第二單，兩單分開結算。",
  ),
  order(
    10,
    "雙單挑戰",
    "M",
    "Z",
    "漢堡可樂",
    145,
    true,
    "長程防灑",
    "第二單到麥當勞取餐，再飛回中正樓。第一單的成績已保留。",
  ),
];

// Index the visible static geometry once. A sphere sweep in short substeps
// respects overhangs, stairs, branches and openings, independent of floor IDs.
function campusCollider(scene) {
  const cells = new Map(),
    large = [],
    box = new T.Box3(),
    tmp = new V();
  const key = (x, y, z) => x + 128 * y + 8192 * z;
  scene.updateMatrixWorld(true);
  scene.traverseVisible((mesh) => {
    if (
      !mesh.isMesh ||
      mesh.userData.groundMark ||
      (mesh.material.transparent && mesh.material.opacity < 0.4)
    )
      return;
    const g = mesh.geometry,
      idx = g.index,
      attr = g.attributes.position;
    if (!attr) return;
    const point = (i) =>
      new V().fromBufferAttribute(attr, idx ? idx.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i < (idx ? idx.count : attr.count); i += 3) {
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2);
      box.setFromPoints([a, b, c]);
      if (box.max.y < 0.04 || box.min.y > zone.ceiling + 0.34) continue;
      // Exclude floating navigation labels.
      if (mesh.geometry.type === "PlaneGeometry" && box.min.y > 18 && mesh.material.map) continue;
      const tri = new T.Triangle(a, b, c);
      const lo = box.min.addScalar(-0.34).multiplyScalar(0.5).floor();
      const hi = box.max.addScalar(0.34).multiplyScalar(0.5).floor();
      if ((hi.x - lo.x + 1) * (hi.y - lo.y + 1) * (hi.z - lo.z + 1) > 1500) {
        large.push(tri);
        continue;
      }
      for (let x = lo.x; x <= hi.x; x++)
        for (let y = lo.y; y <= hi.y; y++)
          for (let z = lo.z; z <= hi.z; z++) {
            const k = key(x, y, z);
            if (!cells.has(k)) cells.set(k, []);
            cells.get(k).push(tri);
          }
    }
  });
  return (p, r = 0.2) => {
    const group = cells.get(key(Math.floor(p.x / 2), Math.floor(p.y / 2), Math.floor(p.z / 2)));
    for (const arr of [large, group])
      if (arr)
        for (const tri of arr) {
          if (tri.closestPointToPoint(p, tmp).distanceToSquared(p) < r * r) return true;
        }
    return false;
  };
}
class Delivery {
  constructor(hit) {
    this.hit = hit;
    this.points = 0;
    this.coins = 0;
    this.reset(0);
  }
  reset(index = this.index) {
    this.index = index;
    this.order = orders[index];
    this.phase = "pickup";
    this.guard = false;
    this.remaining = this.order.seconds;
    this.shake = 0;
    this.surge = 0;
    this.receipt = 0;
    this.outcome = "";
    this.home();
  }
  get start() {
    return this.order.start;
  }
  home() {
    this.blocked = 0;
    const h = this.start;
    this.pos = new V(h.x, h.y, h.z);
    this.velocity = new V();
    this.faceTarget();
    this.hold = 0;
  }
  faceTarget() {
    const d = this.target;
    if (range(this.pos, d) > 0.05) this.yaw = Math.atan2(d.x - this.pos.x, this.pos.z - d.z);
  }
  get destination() {
    return this.guard ? sites.G : this.order.drop;
  }
  get target() {
    return this.phase === "pickup" ? this.order.shop : this.destination;
  }
  toggle() {
    if (this.phase === "carry" && this.order.allowGuard) {
      this.guard = !this.guard;
      this.hold = 0;
    }
  }
  finish(result) {
    if (this.outcome) return;
    this.outcome = result;
    this.points += result === "success" ? 100 : -30;
    if (result === "success") this.coins += 50;
  }
  move(dt, input) {
    if (this.outcome) return;
    if (this.phase === "receipt") {
      this.receipt -= dt;
      if (this.receipt <= 0) return this.finish("success");
      if (this.guard) return;
    }
    if (this.phase === "carry" && this.order.seconds && (this.remaining -= dt) <= 0) {
      this.remaining = 0;
      return this.finish("cold");
    }
    this.blocked = Math.max(0, this.blocked - dt);
    const p = this.pos,
      v = this.velocity,
      goal = this.target,
      d = range(p, goal),
      land = goal === sites.G,
      near = d < 2.45;
    this.yaw += input.turn * dt * 1.65;
    const forward = new V(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const side = new V(-forward.z, 0, forward.x);
    const desired = side.multiplyScalar(input.right).addScaledVector(forward, input.forward);
    const cruise = 6.5 + clamp((d - 35) * 0.1, 0, 4);
    desired.clampLength(0, 1).multiplyScalar(Math.min(cruise, 1.35 + d * 0.79));
    if (near && !input.right && !input.forward && this.phase !== "receipt") {
      desired
        .set(goal.x - p.x, 0, goal.z - p.z)
        .multiplyScalar(2)
        .clampLength(0, 1.7);
    }
    if (p.y < this.start.y + 0.11 && range(p, this.start) < 0.95) desired.set(0, 0, 0);
    desired.y = input.lift * 4.6;
    // Slow the final vertical approach. The pilot still controls when to
    // release the stick and cannot be pulled up from another floor.
    const dy = goal.y - p.y;
    if (near && !land && Math.abs(dy) < 3.15 && this.phase !== "receipt") {
      if (!input.lift) desired.y = clamp(dy * 5, -2, 2);
      else if (d < 1.1 && input.lift * dy > 0)
        desired.y = input.lift * Math.min(4.6, 0.86 + 1.2 * Math.abs(dy));
    }
    // Only the pilot's sharp manoeuvres shake a loaded cup. A straight
    // cruise, a slow turn, or the automatic collision stop never adds spill.
    const speed = Math.hypot(v.x, v.z);
    const turnFast = speed > 3.4 && Math.abs(input.turn) > 0.64;
    const braking = speed > 3.6 && v.x * desired.x + v.z * desired.z < 0.48 * speed * speed;
    v.lerp(desired, 1 - Math.exp(-dt * 10));
    let impact = false;
    for (const axis of ["y", "x", "z"]) {
      if (Math.abs(v[axis]) < 0.001) {
        v[axis] = 0;
        continue;
      }
      const old = p[axis];
      p[axis] += dt * v[axis];
      const floor = range(p, this.start) < 1 ? this.start.y : 0.23;
      p.y = clamp(p.y, floor, zone.ceiling);
      if (
        p.x < zone.left ||
        p.x > zone.right ||
        p.z < zone.top ||
        p.z > zone.bottom ||
        this.hit(p)
      ) {
        p[axis] = old;
        v[axis] = 0;
        impact = true;
        this.blocked = 0.38;
      } else if (p[axis] === old) v[axis] = 0;
    }
    if (this.phase === "receipt") return;
    if (this.phase === "carry" && this.order.liquid) {
      // Fluid continues moving briefly after hard braking. Repeated direction
      // reversals matter, while a single normal stop is easy to recover from.
      if (impact) this.surge = 0;
      else if (braking) this.surge = 0.28;
      else this.surge = Math.max(0, this.surge - dt);
      const rough = (turnFast || this.surge > 0) && !impact;
      this.shake = clamp(this.shake + (rough ? 50 : -25) * dt, 0, 100);
      if (this.shake >= 100) return this.finish("spill");
    }
    if (
      range(p, goal) <= 1 &&
      (land ? p.y < 0.3 : Math.abs(p.y - goal.y) < 0.41) &&
      v.length() < 0.61
    ) {
      this.hold += dt;
      if (this.hold + 1e-9 >= (land ? 1 : 2)) {
        this.hold = 0;
        if (this.phase === "pickup") this.phase = "carry";
        else {
          this.phase = "receipt";
          this.receipt = 1.1;
          v.set(0, 0, 0);
        }
      }
    } else this.hold = 0;
  }
}
