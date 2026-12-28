/* Metres, seconds, +Y up. The local forward vector is -Z. No renderer dependency. */
(function (root) {
  'use strict';
  const GATE = Object.freeze({ z: -2.5, height: 1.2, radius: 0.35 });
  const PAD = Object.freeze({ z: 2.25, top: .12, skids: .056, radius: .365 });
  const ARENA = Object.freeze({ width: 4, length: 6, ceiling: 3, duration: 180 });
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const ease = (x, target, frequency, dt) => x + (target - x) * (1 - Math.exp(-frequency * dt));
  const axes = () => ({ throttle: 0, yaw: 0, pitch: 0, roll: 0 });

  class Flight {
    constructor() {
      this.defence = false;
      this.pad = false;
      this.reset();
    }

    reset(mode = 'match') {
      this.mode = mode;
      this.x = 0;
      this.y = this.pad ? PAD.top + PAD.skids : GATE.height;
      this.z = PAD.z;
      this.yaw = 0;
      this.speed = 0;
      this.elapsed = 0;
      this.score = 0;
      this.canScore = true;
      this.goalieX = [-0.2, 0.2];
      this.input = axes();
      this.lastGoal = -10;
      this.lastHit = -10;
      this.ended = false;
    }

    get remaining() { return Math.max(0, ARENA.duration - this.elapsed); }

    // Bound integration steps on slow devices. Events are emitted at the actual
    // crossing, even if the next displayed frame lies beyond the plane.
    update(seconds, control, onEvent, floorHeight, ceilingHeight) {
      const span = this.mode === 'match' ? Math.min(seconds, this.remaining) : seconds;
      // Split evenly. A nearly zero last substep would corrupt the speedometer
      // when the frame duration is a multiple of the integration interval.
      const steps = Math.ceil(span * 90);
      for (let i = 0; i < steps && !this.ended; i++) {
        this.step(span / steps, control, onEvent, floorHeight, ceilingHeight);
      }
      if (!this.ended && this.mode === 'match' && this.remaining < 1e-7) {
        this.elapsed = ARENA.duration;
        this.ended = true;
        onEvent('end');
      }
    }

    step(dt, control, onEvent, floorHeight, ceilingHeight) {
      this.elapsed += dt;
      const x0 = this.x, y0 = this.y, z0 = this.z;
      const stick = this.input;
      for (const key in stick) {
        const rate = key === 'yaw' ? 10 : key === 'throttle' ? 7 : 8;
        stick[key] = ease(stick[key], clamp(control[key], -1, 1), rate, dt);
      }
      this.yaw -= stick.yaw * 2.7 * dt;
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      const free = this.mode === 'free';
      const onDeck = this.pad && Math.hypot(this.x, this.z - PAD.z) < PAD.radius + .06;
      const distance = onDeck && this.y <= PAD.top + PAD.skids + .01 ? 0 : dt * (free ? 4.6 : 3);
      this.x += (stick.roll * c - stick.pitch * s) * distance;
      this.z -= (stick.roll * s + stick.pitch * c) * distance;
      this.y += stick.throttle * (free ? 3.2 : 2) * dt;
      if (free) {
        const scale = Math.max(1, Math.hypot(this.x, this.z) / 27);
        this.x /= scale;
        this.z /= scale;
        // Select the underpass or the open sky from the incoming altitude.
        // Holding climb below a bridge must not teleport the drone through it.
        let floor = floorHeight(this.x, this.z, y0);
        if (ceilingHeight && floor > y0 + .48 && ceilingHeight(x0, z0, y0) < 12) {
          // A support at the edge of an underpass is a wall. Slide along it
          // instead of switching the pilot to the roof in one physics step.
          if (floorHeight(x0, this.z, y0) <= y0 + .48) this.x = x0;
          else if (floorHeight(this.x, z0, y0) <= y0 + .48) this.z = z0;
          else { this.x = x0; this.z = z0; }
          floor = floorHeight(this.x, this.z, y0);
        }
        const top = ceilingHeight ? ceilingHeight(this.x, this.z, y0) : 12;
        this.y = clamp(this.y, floor, top);
      } else {
        this.x = clamp(this.x, -ARENA.width / 2, ARENA.width / 2);
        this.z = clamp(this.z, -ARENA.length / 2, ARENA.length / 2);
        this.y = clamp(this.y, 0.14, ARENA.ceiling);
        if (this.defence) this.defend(dt, z0, onEvent);
        this.checkGate(x0, y0, z0, onEvent);
      }
      if (this.pad && Math.hypot(this.x, this.z - PAD.z) < PAD.radius + .06) {
        this.y = Math.max(this.y, PAD.top + PAD.skids);
      }
      this.speed = Math.hypot(this.x - x0, this.y - y0, this.z - z0) / dt;
    }

    defend(dt, previousZ, onEvent) {
      this.goalieX[0] = Math.sin(this.elapsed * 2) * 0.4;
      this.goalieX[1] = ease(this.goalieX[1], clamp(this.x, -0.4, 0.4), 0.5, dt);
      const line = GATE.z + .2;
      if (!this.canScore || previousZ < line) return;
      // Rest against the front surface of the two 12 cm collision spheres.
      // Pushing straight ahead must not slide the craft underneath the guard.
      let contact = this.z;
      for (const x of this.goalieX) {
        const depth2 = .24 ** 2 - (this.x - x) ** 2 - (this.y - GATE.height) ** 2;
        if (depth2 > 0) contact = Math.max(contact, line + Math.sqrt(depth2));
      }
      if (contact > this.z) {
        this.z = contact;
        if (this.elapsed - this.lastHit > 0.6) onEvent('blocked');
        this.lastHit = this.elapsed;
      }
    }

    checkGate(x0, y0, z0, onEvent) {
      if (!this.canScore) {
        if (this.z > 0) {
          this.canScore = true;
          onEvent('rearmed');
        }
        return;
      }
      const forward = z0 > GATE.z && this.z <= GATE.z;
      const reverse = z0 < GATE.z && this.z >= GATE.z;
      if (!forward && !reverse) return;
      const t = (GATE.z - z0) / (this.z - z0);
      const dx = x0 + t * (this.x - x0);
      const dy = y0 + t * (this.y - y0) - GATE.height;
      if (Math.hypot(dx, dy) > GATE.radius) {
        if (forward) onEvent('miss');
      } else if (forward) {
        this.score++;
        this.lastGoal = this.elapsed;
        this.canScore = false;
        onEvent('goal');
      } else {
        onEvent('reverse');
      }
    }
  }

  const api = { Flight, PAD, GATE, ARENA, axes, clamp, ease };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Island = api;
})(globalThis);
