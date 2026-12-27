/* The sand mesh and the water shader use the same bathymetry grid. */
(function (I, T) {
  'use strict';
  const { TAU, v, color, mix, rand, smooth, Batch } = I;
  const { sin, cos, floor, abs, hypot } = Math;
  const SIZE = 512, SPAN = 64, STEP = SPAN / SIZE;
  const islands = [
    // x, z, east-west and north-south radii, height, palms [dx, dz, height, lean]
    [-6.8, -8.65, 4.1, 3.1, 0.96, [[1.95, 0, 2.1, 0.53], [0.32, -0.3, 2.24, -0.38],
      [-1.15, -0.4, 2.35, -0.75], [1.2, -1.4, 1.5, 0.3], [-2.1, 0.95, 1.9, -0.6]]],
    [6.65, -14.98, 5.1, 3.8, 1.24, [[-2.38, 0.15, 1.95, -0.45], [2.32, 1.03, 2.3, 0.7],
      [1.38, 1.65, 1.7, 0.25], [-3.35, -0.66, 1.45, -0.34]]],
    [8.05, -2.2, 3.6, 3, 0.8, [[-1.7, -0.4, 2.0, -0.45], [0.1, 0.3, 2.55, -0.3], [1.1, -0.75, 1.75, 0.7]]],
    [-9.4, 9.8, 5.4, 3.6, 1.2, [[1, -0.2, 2.3, 0.65], [2.25, 0.9, 1.75, 0.68], [-1.8, -0.25, 2.68, -0.6]]],
    [6, 13, 5, 4.8, 1.45, [[-2.2, -0.95, 2.1, -0.55], [-0.93, -1.45, 2.55, -0.1], [1.75, 1.5, 2.4, 0.74]]],
    [-19, -18, 7.4, 6.7, 3.7, [[3.2, 2.1, 2.55, 0.83], [4.08, 0.65, 2.1, 0.45]]],
    [20, 4, 6.7, 8.2, 3.5, [[-3.95, -2.5, 1.93, -0.33], [-4.68, 0, 2.2, -0.6]]],
    [-22, 1.9, 7.4, 4.8, 1.1, [[-1, 0, 2.7, -0.7], [2.5, 0.7, 2.2, 0.52]]]
  ];

  function noiseSource(seed) {
    const random = rand(seed);
    const samples = Float32Array.from({ length: 65536 }, () => random() - 0.5);
    const tap = (x, z) => samples[(x & 255) + ((z & 255) << 8)];
    return (x, z) => {
      const i = floor(x), j = floor(z);
      const a = smooth(0, 1, x - i), b = smooth(0, 1, z - j);
      return mix(mix(tap(i, j), tap(i + 1, j), a), mix(tap(i, j + 1), tap(i + 1, j + 1), a), b);
    };
  }

  function seabed(noise) {
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    const heights = new Float32Array(SIZE * SIZE);
    const point = i => (i - SIZE / 2) * STEP;
    for (let j = 0; j < SIZE; j++) {
      const z = point(j);
      for (let i = 0; i < SIZE; i++) {
        const x = point(i), index = j * SIZE + i;
        const patch = noise(0.48 * x, 0.48 * z) + 0.52 * noise(x + 3, z) + 0.22 * noise(2.6 * x, 2.6 * z);
        const fine = noise(4.2 * x, 4.2 * z);
        const sand = noise(x * 0.24, z * 0.24) * 0.68 + 0.24 * patch;
        const deep = -1.27 + sand - 0.07 * Math.max(0, hypot(x, z) - 7);
        let height = deep;
        for (let n = 0; n < islands.length; n++) {
          const island = islands[n], cx = island[0], cz = island[1], rx = island[2], rz = island[3], h = island[4];
          const dx = (x - cx) / rx, dz = (z - cz) / rz;
          if (abs(dx) > 1.8 || abs(dz) > 1.8) continue;
          const r = Math.sqrt(dx * dx + dz * dz);
          const shore = r + 0.13 * patch + 0.042 * fine + 0.17 * sand;
          const beach = (1 - shore) * 0.98 + 0.012 * fine;
          const ridge = (h - 0.64) * (1 - smooth(0.14, 0.72, r)) + patch * 0.24;
          let surface = beach + smooth(0.09, 0.47, beach) * ridge;
          if (cx === islands[1][0]) surface = mix(1.22, surface, smooth(0.65, 1.45, hypot(x - cx, z - cz)));
          // Join the radial reef back to the original deep bed before the
          // rectangular broad-phase boundary. No box edges in aerial views.
          height = Math.max(height, mix(surface, deep, smooth(1.04, 1.78, Math.max(shore, r))));
        }
        heights[index] = height;
        const p = index * 4;
        pixels[p] = I.clamp(128 + Math.round(height * 40), 0, 255);
        pixels[p + 1] = I.clamp(128 + 164 * patch, 0, 255);
        pixels[p + 2] = I.clamp(128 + 208 * sand, 0, 255);
        pixels[p + 3] = 255;
      }
    }
    const texture = new T.DataTexture(pixels, SIZE, SIZE);
    texture.magFilter = T.LinearFilter;
    texture.minFilter = T.LinearMipMapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    const get = (x, z) => {
      const u = I.clamp(x / STEP + SIZE / 2, 0, SIZE - 1.01);
      const w = I.clamp(z / STEP + SIZE / 2, 0, SIZE - 1.01);
      const n = floor(w) * SIZE + floor(u);
      return mix(mix(heights[n], heights[n + 1], u % 1), mix(heights[n + SIZE], heights[n + SIZE + 1], u % 1), w % 1);
    };
    return { texture, get };
  }

  function beach(batch, x, z, rx, rz, get, noise) {
    // Keep the shared shoreline grid near the arena, decimate the outer islands.
    const stride = STEP * (rx >= 6 ? 3 : 2);
    const x0 = floor((x - rx * 1.22) / stride) * stride;
    const z0 = floor((z - rz * 1.22) / stride) * stride;
    let row;
    for (let b = z0; b <= z + rz * 1.22; b += stride) {
      const last = row;
      row = [];
      for (let a = x0; a <= x + rx * 1.22; a += stride) {
        const h = get(a, b);
        const grit = noise(5 * a, 5 * b);
        const tint = color(0xe1ad69).lerp(color(0xffe19b), smooth(0.01, 0.119, h));
        tint.lerp(color(0x95c83e), smooth(0.2, 0.37, h + 0.15 * grit))
          .lerp(color(0x35853b), smooth(0.39, 0.83, h + grit * 0.32))
          .multiplyScalar(1 + grit * (h > 0.27 ? 0.45 : 0.07));
        const p = { pos: v(a, h, b), tint };
        const k = row.length;
        if (last && k) {
          const l = row[k - 1], q = last[k], d = last[k - 1];
          if (Math.max(d.pos.y, l.pos.y, q.pos.y, h) > -0.105) {
            batch.tri(d.pos, l.pos, q.pos, d.tint, l.tint, q.tint);
            batch.tri(l.pos, p.pos, q.pos, l.tint, tint, q.tint);
          }
        }
        row.push(p);
      }
    }
  }

  // Four skewed, stepped profiles give the basalt a chipped edge and a dark wet foot.
  function rock(batch, base, width, height, random, green) {
    const n = 5 + floor(random() * 3), turn = random() * TAU;
    const corners = Array.from({ length: n }, (_, i) => {
      const a = turn + (i + 0.24 * random()) * TAU / n;
      return v(cos(a) * (0.78 + random() * 0.27), random(), sin(a) * 0.82);
    });
    const c = color(0x536978).lerp(color(0xa1957c), random() * 0.7);
    const cap = green ? color(0x619930).lerp(color(0x309749), random()) : c.clone().multiplyScalar(1.16);
    const rings = [[1, -0.62], [1.04, 0.3], [0.84, 0.79], [0.53, 0.94]].map(([r, h]) =>
      corners.map(p => v(width * (p.x * r + 0.17 * h), height * (h + p.y * 0.11), width * p.z * r).add(base)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let k = 0; k < 3; k++) {
        const a = rings[k], b = rings[k + 1];
        const tone = (k === 2 && green ? cap : c).clone().multiplyScalar(0.58 + k * 0.2 + random() * 0.16);
        batch.quad(a[i], b[i], b[j], a[j], tone);
      }
      if (i && j) {
        batch.tri(rings[3][0], rings[3][j], rings[3][i], cap);
        batch.tri(rings[0][0], rings[0][i], rings[0][j], c);
      }
    }
  }

  function palm(wood, leaves, foot, height, lean, random) {
    const bend = (random() - 0.5) * height * 0.29;
    const center = t => foot.clone().add(v(lean * (1.7 * t - 0.7 * t * t), height * t, bend * t * t));
    // Curving stem with tapered leaf scars, a flared root and a narrow crown.
    const radius = t => height * (0.035 - 0.018 * t + 0.022 * Math.pow(1 - t, 10));
    const section = (t, r) => Array.from({length: 8}, (_, j) =>
      center(t).add(v(cos(j*TAU/8)*r, 0, sin(j*TAU/8)*r)));
    // Adjacent segments share the same ring of vertices. Small ridges give
    // each scar a dark lower edge without overlapping cylinder caps.
    let lower = section(0, radius(0));
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      const taper = section((i + .92) / 14, radius(t) * .84);
      const upper = section((i + 1) / 14, radius((i + 1) / 14));
      const bark = color(i % 3 ? 0x9e6030 : 0xb47942).multiplyScalar(.72 + .45 * t);
      const scar = bark.clone().multiplyScalar(.68);
      for (let j = 0; j < 8; j++) {
        const next = (j + 1) % 8;
        wood.quad(lower[j], taper[j], taper[next], lower[next], bark);
        wood.quad(taper[j], upper[j], upper[next], taper[next], scar);
        if (!i) wood.tri(center(0), lower[j], lower[next], bark);
        if (i === 13) wood.tri(center(1), upper[next], upper[j], bark);
      }
      lower = upper;
    }
    const top = center(1);
    const angle = random() * TAU;
    for (let i = 0; i < 16; i++) {
      const a = angle + i * 2.4 + 0.22 * random();
      const maturity = i / 15;
      const length = height * (0.38 + 0.16 * random());
      const width = length * (0.135 + 0.05 * random());
      const tint = color(0x126c44).lerp(color(0x9fd832), 0.75 * maturity + 0.23 * random());
      const along = v(cos(a), 0, sin(a)), across = v(-sin(a), 0, cos(a));
      const point = t => top.clone()
        .addScaledVector(along, length * t * (1.06 - 0.38 * maturity))
        .addScaledVector(I.Y, length * (t * (0.51 + 0.83 * maturity) - (1.08 - 0.42 * maturity) * t * t));
      const stations = 10;
      let prev = point(0);
      for (let j = 1; j <= stations; j++) {
        const t = j / stations, next = point(t);
        const size = width * Math.pow(sin((t - 0.06) * Math.PI), 0.62);
        const pinna = tint.clone().multiplyScalar(0.58 + t * 0.48 + random() * 0.15);
        for (const sign of [-1, 1]) {
          const tip = point(t + 0.105).addScaledVector(across, sign * size).addScaledVector(I.Y, -0.9 * size);
          const back = point(t + 0.01).addScaledVector(across, sign * size * 0.98).addScaledVector(I.Y, -0.67 * size);
          // Each leaflet shares one edge with the curved rachis.
          if (sign > 0) leaves.quad(prev, back, tip, next, pinna);
          else leaves.quad(next, tip, back, prev, pinna);
        }
        prev = next;
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57;
      wood.add(new T.IcosahedronGeometry(height * 0.04, 0), 0x755127,
        top.clone().addScaledVector(v(cos(a), -1.3, sin(a)), height * 0.042));
    }
  }

  function shrub(batch, foot, size, random) {
    const hue = color(0x126940).lerp(color(0x97d326), random() * 0.84);
    const turn = (foot.x * .755 + foot.z * .57) * TAU;
    let top = foot.y;
    for (let j = 0; j < 10; j++) {
      const angle = turn + j * 2.4, length = size * (0.76 + 0.53 * random());
      const axis = v(cos(angle), 0, sin(angle));
      const side = v(axis.z, 0, -axis.x);
      const tip = foot.clone().addScaledVector(axis, length * (1 - j / 13));
      tip.y += length * (0.24 + j / 12);
      const mid = v().lerpVectors(foot, tip, 0.52).addScaledVector(I.Y, length * 0.18);
      top = Math.max(top, mid.y, tip.y);
      const c = hue.clone().multiplyScalar(0.65 + random() * 0.6);
      const shade = c.clone().multiplyScalar(0.28);
      for (const sign of [-1, 1]) {
        const edge = mid.clone().addScaledVector(side, sign * length * 0.156);
        edge.y -= length * 0.082;
        batch.tri(foot, edge, mid, shade, c, c);
        batch.tri(mid, edge, tip, c, c, c.clone().multiplyScalar(1.14));
      }
    }
    return top;
  }

  function lighthouse(batch, x, z) {
    const white = 0xfff4d6, red = 0xf03222, navy = 0x163653;
    const axis = v(x, 1.22, z);
    const ring = (y, r1, y2, r2, tint) => batch.beam(v(x, axis.y + y, z), v(x, axis.y + y2, z), r1, r2, tint, 32);
    ring(-0.38, 0.81, 0.07, 0.78, 0x64757e);
    ring(0.07, 0.61, 0.26, 0.53, white);
    for (let i = 0; i < 5; i++) {
      const r = 0.53 - i * 0.042;
      ring(0.26 + i * 0.41, r, 0.67 + i * 0.41, r - 0.042, i % 2 ? red : white);
    }
    ring(2.31, 0.32, 2.42, 0.5, white);
    ring(2.42, 0.51, 2.49, 0.51, navy);
    ring(2.49, 0.294, 2.63, 0.294, red);
    ring(2.63, 0.274, 3, 0.274, 0xffda68);
    ring(3, 0.355, 3.062, 0.355, navy);
    ring(3.062, 0.372, 3.28, 0.071, red);
    ring(3.28, 0.032, 3.58, 0.016, navy);
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      const p = (radius, height) => axis.clone().add(v(cos(a) * radius, height, sin(a) * radius));
      batch.beam(p(0.47, 2.49), p(0.47, 2.72), 0.0125, 0.0125, navy, 5);
      if (i % 2) batch.beam(p(0.276, 2.617), p(0.276, 3.012), 0.023, 0.023, navy, 6);
    }
    batch.add(new T.TorusGeometry(0.47, 0.019, 6, 32).rotateX(Math.PI / 2),
      navy, axis.clone().add(v(0, 2.72, 0)));
    for (let i = 0; i < 3; i++) {
      const r = 0.51 - 0.084 * i, h = 0.45 + i * 0.82;
      batch.add(new T.BoxGeometry(0.121, 0.217, 0.042).rotateY(-0.47),
        navy, axis.clone().add(v(-0.45 * r, h, 0.89 * r)));
    }
  }

  // Three gliding terns bank over the channel, outside the flight perimeter.
  function terns(scene) {
    const model = new Batch();
    const white = color(0xffffff), grey = color(0xd1e1ec), dark = color(0x294056);
    model.add(new T.IcosahedronGeometry(1, 1).scale(.07,.062,.238),white);
    model.beam(v(0,.008,.192),v(0,.006,.327),.03,.003,0xf9a035,5);
    for (const s of [-1,1]) {
      const root = v(.035*s,.022,.068), tail = v(.04*s,.004,-.11);
      const wrist = v(.372*s,.178,.105), elbow = v(.302*s,.109,-.064);
      const tip = v(.875*s,.113,-.193), outer = v(.729*s,.139,-.081);
      const back = v(.67*s,.103,-.152);
      model.tri(root,wrist,elbow,white);
      model.tri(root,elbow,tail,grey);
      model.tri(elbow,wrist,outer,white);
      model.tri(elbow,outer,back,grey);
      model.tri(back,outer,tip,dark);
      model.tri(tail,v(0,0,-.188),v(.115*s,-.018,-.36),white);
    }
    const lead = model.mesh('Tern',scene,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
    const flock = [lead, lead.clone(), lead.clone()];
    scene.add(flock[1],flock[2]);
    return t => {
      flock.forEach((bird,i) => {
        const phase = t * (.195 - .014*i) - .48*i - .07;
        const r = 5.6 + i*.87;
        bird.position.set(-11 + r*cos(phase),8.85 - .34*i + .34*sin(phase*2),
          -37 + r*sin(phase));
        bird.rotation.set(0,-phase,-.18 + .175*sin(phase*3), 'YXZ');
        bird.scale.setScalar(1.09 - i*.135);
      });
    };
  }

  // A moored sloop marks the channel between the two main islands.
  function sloop(scene, obstacles) {
    const boat = new Batch();
    const navy = 0x143153, ivory = 0xfffcf0, stripe = 0xff7934;
    const sections = [
      // stem to transom, half-beam, deck height
      [-.94,.018,.29], [-.62,.211,.24], [-.22,.303,.21],
      [.17,.307,.193], [.61,.241,.204], [.86,.166,.217]
    ].map(([x,w,h]) => [
      v(x,h,-w), v(x,.065,-.96*w), v(x,-.15,-.56*w),
      v(x,-.15,.56*w), v(x,.065,.96*w), v(x,h,w)
    ]);
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1], b = sections[i];
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length;
        boat.quad(a[j],a[k],b[k],b[j], color([0,4,5].includes(j) ? ivory : navy));
      }
    }
    for (const end of [sections[0],sections[sections.length-1]]) {
      for (let i = 1; i < end.length-1; i++) boat.tri(end[0],end[i],end[i+1],color(ivory));
    }
    boat.beam(v(-.06,.19,0),v(-.06,2.28,0),.018,.01,navy,7);
    boat.tri(v(-.06,2.28,0),v(-.06,2.12,0),v(.245,2.182,.05),color(0xff4322));
    boat.beam(v(-.06,.38,0),v(.87,.38,.11),.017,.014,navy,7);
    // Cambered cloth with a narrow line of daylight beside the mast.
    function sail(x, w, y, height, edge, colors) {
      const point = (u,t) => v(x+w*u*(1-t)+edge*t, y+t*height,
        (.095*u+.16*sin(Math.PI*u))*(1-t));
      const levels = [0,.55,.64,.82,1];
      for (let j = 0; j < 4; j++) {
        const ink = color(colors[j]);
        for (let i = 0; i < 6; i++) {
          const u = i/6, next = (i+1)/6;
          const a = point(u,levels[j]), b = point(next,levels[j]);
          const c = point(next,levels[j+1]), d = point(u,levels[j+1]);
          boat.tri(a,b,c,ink);
          if (j < 3) boat.tri(a,c,d,ink);
        }
      }
    }
    sail(-.022,.865,.408,1.66,0,[ivory,0xffc52f,stripe,ivory]);
    sail(-.207,-.65,.348,1.56,.103,[ivory,ivory,ivory,ivory]);
    const moored = boat.mesh('Channel sailboat',scene,new T.MeshPhongMaterial({
      vertexColors: true, side: T.DoubleSide, specular: 0x070809, emissive: 0x1c1c15
    }));
    moored.position.set(-3.89,0,-22.5);
    obstacles.push([moored.position.x,moored.position.z,.86,2.64]);
    return t => {
      moored.position.y = .017 * sin(t * 1.38);
      moored.rotation.set(.051 * sin(t * 1.42), -.28 + .057 * sin(t * .35), .022 * sin(t * 1.6), 'YXZ');
    };
  }

  // Distant mountain chains with connected saddles, spurs and broken ridgelines.
  function ranges(parent, noise) {
    const cliffs = new Batch();
    for (const [x, z, w, d, amp] of [
      [-56, -72, 47, 30, 10.5], [55, -74, 39, 24, 12.5], [97, -1, 41, 80, 21],
      [-86, 42, 40, 52, 15], [37, 93, 61, 37, 22], [-68, 102, 50, 30, 13],
      [-27, -138, 119, 40, 6.75]
    ]) {
      let row;
      for (let j = 0; j <= 26; j++) {
        const last = row;
        row = [];
        for (let i = 0; i <= 56; i++) {
          const dx = i / 28 - 1, dz = j / 13 - 1;
          const a = x + dx * w, b = z + dz * d;
          const crest = 0.84 + 0.81 * noise(a / 14, b / 22) +
            0.39 * noise(a / 6, b / 11) + 0.17 * noise(a / 3, b / 5);
          const mass = smooth(1, 0.27, hypot(dx, dz));
          const h = amp * (crest * mass - 0.091);
          const p = v(a, h, b);
          row.push(p);
          if (!last || !i) continue;
          const tone = color(0x10465a).lerp(color(0x468b61), smooth(0, amp, h));
          cliffs.quad(last[i - 1], row[i - 1], p, last[i], tone);
        }
      }
    }
    cliffs.mesh('Outer archipelago', parent);
  }

  I.makeLand = function (scene, seed) {
    const random = rand(seed), noise = noiseSource(seed);
    const { texture, get } = seabed(noise);
    const obstacles = [];
    const vegetation = new T.MeshPhongMaterial({
      vertexColors: true, side: T.DoubleSide, specular: 0x020502, shininess: 6
    });
    ranges(scene, noise);
    islands.forEach(([x, z, rx, rz, h, trees], index) => {
      const solid = new Batch(), leaves = new Batch();
      const ground = (a, b, dy = 0) => v(a, get(a, b) + dy, b);
      const placement = (inner, outer) => {
        const a = random() * TAU, r = mix(inner, outer, random());
        return ground(x + rx * r * cos(a), z + rz * r * sin(a));
      };
      const atTower = p => index === 1 && hypot(p.x - x, p.z - z) < 0.99;
      beach(solid, x, z, rx, rz, get, noise);
      if (index === 1) {
        lighthouse(solid, x, z);
        obstacles.push([x, z, 1.1, 5.04]);
      }
      for (const [dx, dz, height, lean] of trees) {
        const root = ground(x + dx, z + dz, -0.09);
        palm(solid, leaves, root, height, lean, random);
        obstacles.push([root.x + lean, root.z, height * 0.67, root.y + height * 1.44]);
      }
      for (let i = 0; i < 72; i++) {
        const p = placement(0.1, 0.82);
        if (p.y < 0.22 || atTower(p)) continue;
        p.y -= 0.07;
        const size = 0.2 + 0.32 * random();
        const top = shrub(leaves, p, size, random);
        // A leaf can overhang a steep slope even when its root is far below
        // the craft. Cover the whole crown when calculating free-flight lift.
        obstacles.push([p.x, p.z, 1.3 * size, top + .24]);
      }
      for (let i = 0; i < 38; i++) {
        const p = placement(0.16, 1.1);
        const r = 0.12 + Math.pow(random(), 1.8) * 0.68;
        if (atTower(p) || p.y < -0.09 || (p.y < 0.24 && p.z > z && random() < 0.86)) continue;
        const height = r * (0.65 + random() * 0.62);
        rock(solid, p, r, height, random, p.y > 0.4);
        obstacles.push([p.x, p.z, r, p.y + height + 0.24]);
      }
      for (const mesh of [solid.mesh('Coast ' + index, scene), leaves.mesh('Canopy ' + index, scene, vegetation)]) {
        mesh.castShadow = mesh.receiveShadow = true;
      }
    });

    // Raise the minimum flight corridor gradually ahead of terrain and landmarks.
    function clearance(x, z) {
      let limit = Math.max(0.14, get(x, z) + 0.79);
      for (const [a, b, radius, top] of obstacles) {
        const dx = x - a, dz = z - b;
        if (abs(dx) > 6 || abs(dz) > 6) continue;
        const outside = Math.max(0, hypot(dx, dz) - radius);
        limit = Math.max(limit, top - outside * 1.29);
      }
      return limit;
    }
    const rockBoat = sloop(scene, obstacles), glide = terns(scene);
    return { texture, clearance, update(t) { rockBoat(t); glide(t); } };
  };
})(Island, THREE);
