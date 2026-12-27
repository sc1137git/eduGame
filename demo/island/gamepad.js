/* Standard Gamepad API layout. Keep browser polling separate from the flight model. */
(function (root) {
  'use strict';
  const DEAD_ZONE = .16;
  const actions = [
    [9, 'pause'], [0, 'confirm'], [1, 'back'], [2, 'alt'], [3, 'view'],
    [4, 'zoomOut'], [5, 'zoomIn'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']
  ];

  // Apply the dead zone to the radius, preserving diagonal direction. The
  // remaining travel maps continuously to the full range of the virtual stick.
  function stick(target, horizontal, vertical, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) x = y = 0;
    const radius = Math.hypot(x, y);
    const scale = radius <= DEAD_ZONE ? 0 :
      (Math.min(radius, 1) - DEAD_ZONE) / ((1 - DEAD_ZONE) * radius);
    const nextX = x * scale || 0, nextY = -y * scale || 0;
    const changed = target[horizontal] !== nextX || target[vertical] !== nextY;
    target[horizontal] = nextX;
    target[vertical] = nextY;
    return changed;
  }

  class FlightPad {
    constructor() {
      this.index = null;
      this.input = { yaw: 0, throttle: 0, roll: 0, pitch: 0 };
      this.status = 'waiting';
      this.held = 0;
      this.centerFirst = true;
    }

    get connected() { return this.index !== null; }

    // Buttons pressed while the tab was out of focus must be released first.
    ignoreHeldButtons() { this.held = -1; }

    // Never resume a held manoeuvre when a modal closes or focus returns.
    release() {
      this.centerFirst = true;
      for (const key in this.input) this.input[key] = 0;
    }

    disconnect(status = 'waiting') {
      this.index = null;
      this.status = status;
      this.held = 0;
      this.release();
    }

    sample(pads) {
      let chosen = null, status = pads ? 'waiting' : 'unavailable';
      for (const pad of pads || []) {
        if (!pad || !pad.connected) continue;
        if (pad.mapping !== 'standard' || pad.axes.length < 4) {
          status = 'unsupported';
          continue;
        }
        // Do not let a second device take over in the middle of a flight.
        if (!this.connected || pad.index === this.index) {
          chosen = pad;
          break;
        }
      }
      if (!chosen) {
        if (this.connected) this.disconnect(status);
        else this.status = status;
        return;
      }

      const fresh = !this.connected;
      this.index = chosen.index;
      this.status = 'connected';
      const [x, y, u, v] = chosen.axes;
      if (this.centerFirst) {
        this.centerFirst = !(Math.hypot(x, y) <= DEAD_ZONE && Math.hypot(u, v) <= DEAD_ZONE);
      }
      let moved = false;
      if (!this.centerFirst) {
        const left = stick(this.input, 'yaw', 'throttle', x, y);
        const right = stick(this.input, 'roll', 'pitch', u, v);
        moved = left || right;
      }

      // Browsers may first expose a controller while its wake-up button is
      // held. Record that press without accidentally starting a timed match.
      let mask = 0, action;
      for (const [index, name] of actions) {
        if (!chosen.buttons[index]?.pressed) continue;
        const bit = 1 << index;
        mask |= bit;
        if (!fresh && !(this.held & bit) && !action) action = name;
      }
      this.held = mask;
      return { moved, action };
    }
  }

  if (typeof module !== 'undefined') module.exports = FlightPad;
  else root.Island.FlightPad = FlightPad;
})(globalThis);
