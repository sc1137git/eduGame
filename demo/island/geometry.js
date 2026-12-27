/* Small vertex-colour mesh writer. Keep local moving parts separate, batch static ones. */
(function (I, T) {
  'use strict';
  const TAU = 2 * Math.PI;
  const Y = new T.Vector3(0, 1, 0);
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const color = hex => new T.Color(hex).convertSRGBToLinear();
  const rand = seed => () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const mix = (a, b, f) => a + (b - a) * f;
  const smooth = (a, b, x) => {
    const t = I.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  class Batch {
    constructor() {
      this.positions = [];
      this.normals = [];
      this.colors = [];
    }

    vertex(p, n, c) {
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(c.r, c.g, c.b);
    }

    tri(a, b, c, ca, cb = ca, cc = ca) {
      const normal = v().subVectors(b, a).cross(v().subVectors(c, a)).normalize();
      this.vertex(a, normal, ca);
      this.vertex(b, normal, cb);
      this.vertex(c, normal, cc);
    }

    quad(a, b, c, d, color) {
      this.tri(a, b, c, color);
      this.tri(a, c, d, color);
    }

    add(geometry, tint, center, rotation) {
      if (rotation) geometry.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(rotation));
      if (center) geometry.translate(center.x, center.y, center.z);
      const { position, normal } = geometry.attributes;
      const p = v(), n = v(), index = geometry.index;
      const c = tint.isColor ? tint : color(tint);
      for (let i = 0; i < (index ? index.count : position.count); i++) {
        const id = index ? index.getX(i) : i;
        this.vertex(p.fromBufferAttribute(position, id), n.fromBufferAttribute(normal, id), c);
      }
      geometry.dispose();
    }

    beam(a, b, r1, r2, tint, sides = 10) {
      const direction = v().subVectors(b, a);
      const geometry = new T.CylinderGeometry(r2, r1, direction.length(), sides);
      this.add(geometry, tint, v().lerpVectors(a, b, 0.5), new T.Quaternion().setFromUnitVectors(Y, direction.normalize()));
    }

    // Profile runs from bottom to top along +Y. Caps at the axis close the solid.
    turn(center, profile, tint, sides = 32, rotation) {
      const points = profile.map(([y, r]) => new T.Vector2(r, y));
      const geometry = new T.LatheGeometry(points, sides);
      // LatheGeometry r128 emits a zero-area triangle at each cap segment.
      const indices = geometry.index.array, valid = [];
      for (let i = 0; i < indices.length; i += 3) {
        const level = indices[i] % points.length;
        const start = i % 6 === 0 ? level : level + 1;
        if (points[start].x > 0) valid.push(indices[i], indices[i + 1], indices[i + 2]);
      }
      geometry.setIndex(valid);
      this.add(geometry, tint, center, rotation);
    }

    // Chamfered, stepped housing with a separate cross-section at each elevation.
    housing(origin, levels, tint, angle = 0) {
      const c = color(tint);
      const rings = levels.map(([y, w, d, r, offset = 0]) => {
        const a = w / 2, b = d / 2;
        return [[a - r, b], [-a + r, b], [-a, b - r], [-a, -b + r], [-a + r, -b],
          [a - r, -b], [a, -b + r], [a, b - r]]
          .map(([x, z]) => v(x, y, z + offset).applyAxisAngle(Y, angle).add(origin));
      });
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        for (let k = 1; k < rings.length; k++) {
          const a = rings[k - 1], b = rings[k];
          this.quad(a[i], b[i], b[j], a[j], c);
        }
        if (i > 0 && i < 7) {
          const bottom = rings[0], top = rings[rings.length - 1];
          this.tri(bottom[0], bottom[i], bottom[j], c);
          this.tri(top[0], top[j], top[i], c);
        }
      }
    }

    mesh(name, parent, material) {
      const geometry = new T.BufferGeometry();
      for (const [key, values] of [['position', this.positions], ['normal', this.normals], ['color', this.colors]]) {
        geometry.setAttribute(key, new T.Float32BufferAttribute(values, 3));
      }
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry, material || new T.MeshPhongMaterial({
        vertexColors: true, shininess: 12, specular: 0x050506
      }));
      mesh.name = name;
      parent.add(mesh);
      return mesh;
    }
  }

  Object.assign(I, { T, TAU, Y, v, color, rand, mix, smooth, Batch });
})(Island, THREE);
