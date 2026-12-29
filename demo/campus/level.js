// X/Z use the anniversary campus coordinate system. Y is the drone center.
const sites = {
  H: { x: -27, z: 11.1, y: 0.32, name: "起飛台", color: "#183747" },
  A: { x: 4.5, z: 10.25, y: 2.2, name: "校園餐車", color: "#c54a12" },
  S: { x: 27, z: CAMPUS.field.cz, y: 2, name: "司令台", color: "#007c64" },
  G: { x: -27.8, z: 82.4, y: 0.23, name: "警衛室", color: "#235fb2" },
};
const T = THREE,
  V = T.Vector3,
  clamp = Island.clamp;
const range = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const startPos = () => new V(sites.H.x, sites.H.y, sites.H.z);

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
      new V()
        .fromBufferAttribute(attr, idx ? idx.getX(i) : i)
        .applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i < (idx ? idx.count : attr.count); i += 3) {
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2);
      box.setFromPoints([a, b, c]);
      if (box.max.y < 0.04 || box.min.y > 38) continue;
      // Exclude floating navigation labels.
      if (
        mesh.geometry.type === "PlaneGeometry" &&
        box.min.y > 18 &&
        mesh.material.map
      )
        continue;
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
    const group = cells.get(
      key(Math.floor(p.x / 2), Math.floor(p.y / 2), Math.floor(p.z / 2)),
    );
    for (const arr of [large, group])
      if (arr)
        for (const tri of arr) {
          if (tri.closestPointToPoint(p, tmp).distanceToSquared(p) < r * r)
            return true;
        }
    return false;
  };
}
class Delivery {
  constructor(hit) {
    this.hit = hit;
    this.points = 0;
    this.coins = 0;
    this.reset();
  }
  reset() {
    this.phase = "pickup";
    this.guard = false;
    this.remaining = 90;
    this.hold = 0;
    this.outcome = "";
    this.home();
  }
  home() {
    this.blocked = 0;
    this.pos = startPos();
    this.velocity = new V();
    this.faceTarget();
    this.hold = 0;
  }
  faceTarget() {
    const d = this.target;
    this.yaw = Math.atan2(d.x - this.pos.x, this.pos.z - d.z);
  }
  get destination() {
    return this.guard ? sites.G : sites.S;
  }
  get target() {
    return this.phase === "pickup" ? sites.A : this.destination;
  }
  toggle() {
    if (this.phase === "carry") {
      this.guard = !this.guard;
      this.hold = 0;
    }
  }
  move(dt, input) {
    if (this.outcome) return;
    if (this.phase === "receipt") {
      this.receipt -= dt;
      if (this.receipt <= 0) {
        this.points += 100;
        this.coins += 50;
        this.outcome = "success";
      }
      return;
    }
    if (this.phase === "carry" && (this.remaining -= dt) <= 0) {
      this.remaining = 0;
      this.points -= 30;
      this.outcome = "cold";
      return;
    }
    this.blocked = Math.max(0, this.blocked - dt);
    const p = this.pos,
      v = this.velocity,
      goal = this.target,
      d = range(p, goal);
    const land = goal === sites.G,
      near = d < 2.45;
    this.yaw += input.turn * dt * 1.65;
    const forward = new V(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const side = new V(-forward.z, 0, forward.x);
    const desired = side
      .multiplyScalar(input.right)
      .addScaledVector(forward, input.forward);
    desired.clampLength(0, 1).multiplyScalar(Math.min(6.5, 1.35 + d * 0.79));
    if (near && !input.right && !input.forward) {
      desired
        .set(goal.x - p.x, 0, goal.z - p.z)
        .multiplyScalar(2)
        .clampLength(0, 1.7);
    }
    if (p.y < 0.43 && range(p, sites.H) < 0.95) desired.set(0, 0, 0);
    // Altitude assistance only engages when aligned, never through a roof.
    desired.y = input.lift * 4.6;
    if (near && !input.lift && !land && p.y < 5.2)
      desired.y = clamp((goal.y - p.y) * 5, -2, 2);
    v.lerp(desired, 1 - Math.exp(-dt * 10));
    for (const axis of ["y", "x", "z"]) {
      if (Math.abs(v[axis]) < 0.001) {
        v[axis] = 0;
        continue;
      }
      const old = p[axis];
      p[axis] += dt * v[axis];
      const floor = range(p, sites.H) < 1 ? 0.32 : 0.23;
      p.y = clamp(p.y, floor, 36);
      if (p.x < -69 || p.x > 49 || p.z < -59 || p.z > 125 || this.hit(p)) {
        p[axis] = old;
        v[axis] = 0;
        this.blocked = 0.38;
      } else if (p[axis] === old) v[axis] = 0;
    }
    const aligned = range(p, goal) <= 1;
    if (
      aligned &&
      (land ? p.y < 0.3 : Math.abs(p.y - goal.y) < 0.41) &&
      v.length() < 0.61
    ) {
      this.hold += dt;
      if (this.hold >= (land ? 1 : 2)) {
        this.hold = 0;
        if (this.phase === "pickup") this.phase = "carry";
        else {
          this.phase = "receipt";
          this.receipt = 1.1;
          v.set(0, 0, 0);
        }
      }
    }
  }
}
