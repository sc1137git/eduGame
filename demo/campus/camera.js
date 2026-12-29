// A ground observer can turn their head and zoom, but never moves with the drone.
// FPV is mounted on the nose. Neither view writes to the flight controls.
class FlightCamera {
  constructor(camera) {
    this.camera = camera;
    this.mode = "ground";
    this.overhead = false;
    this.occluded = false;
    this.eye = new V();
    this.sight = new V();
    this.lastSight = new V(Infinity, 0, 0);
    this.checkAfter = 0;
  }
  toggle(mode) {
    this.mode = mode || (this.mode === "ground" ? "fpv" : "ground");
    this.overhead = false;
    this.checkAfter = 0;
  }
  blocked(g) {
    const now = performance.now();
    if (now < this.checkAfter && this.lastSight.distanceToSquared(g.pos) < 2) return this.occluded;
    this.lastSight.copy(g.pos);
    this.checkAfter = now + 160;
    const length = this.eye.distanceTo(g.pos);
    // Sample a thin sight line. No collision or game state changes here.
    for (let d = 0.24; d < length - 0.23; d += 0.22)
      if (g.hit(this.sight.lerpVectors(this.eye, g.pos, d / length), 0.115)) return true;
    return false;
  }
  update(g, overview) {
    const c = this.camera,
      p = g.pos,
      h = g.start || sites.H;
    const front = new V(Math.sin(g.yaw), 0, -Math.cos(g.yaw));
    const bird = !overview && this.overhead;
    const fpv = !overview && this.mode === "fpv";
    c.up.set(0, 1, 0);
    let fov = 62;
    if (overview) {
      c.position.set(-44, 29, 25);
      c.lookAt(-15, 0, -10);
    } else if (bird && fpv) {
      // Look straight down from the belly. The top edge is always the nose,
      // so pushing forward in Mode 2 also moves up on this display.
      c.position.copy(p);
      c.position.y -= 0.04;
      c.up.copy(front);
      c.lookAt(this.sight.copy(p).setY(p.y - 1));
      fov = c.aspect < 1 ? 102 : 85;
    } else if (bird) {
      c.position.copy(p);
      for (let i = 0; i < 68; i++) {
        this.sight.copy(c.position).y += 0.22;
        if (g.hit(this.sight, 0.111)) break;
        c.position.copy(this.sight);
      }
      c.up.set(0, 0, -1);
      c.lookAt(this.sight.copy(p).setY(p.y - 0.025));
    } else if (fpv) {
      // A level horizon and a small fixed downward tilt keep the runway in view.
      c.position.copy(p).addScaledVector(front, 0.105);
      c.position.y += 0.015;
      const pitch = p.y < 1 ? 0.055 + p.y * 0.105 : 0.16;
      c.lookAt(
        this.sight
          .copy(c.position)
          .add(front)
          .setY(c.position.y - pitch),
      );
      fov = c.aspect < 1 ? 89 : 72;
    } else {
      if (h === sites.H2) this.eye.set(h.x - 0.5, h.base + 1.58, h.z + 2.55);
      else this.eye.set(h.x - 2.95, h.base + 1.58, h.z - 0.62);
      c.position.copy(this.eye);
      const dist = p.distanceTo(this.eye);
      // Keep the drone in view from the pad to the far side of the field.
      fov = clamp(65 - Math.log2(1 + dist / 4) * 9, 22, 62);
      if (c.aspect < 1) fov += 9;
      c.lookAt(this.sight.copy(p).setY(p.y + Math.min(0.29, dist * 0.07)));
      this.occluded = this.blocked(g);
    }
    if (c.fov !== fov) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    c.updateMatrixWorld();
    return { bird, fpv, ground: !bird && !fpv && !overview };
  }
}
