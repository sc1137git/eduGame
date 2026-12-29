// The school model uses triangle collisions. City geometry has its own broad
// phase so a far-away block never makes a docking check more expensive.
class CityBodies {
  constructor() {
    this.cells = new Map();
  }
  add(x, y, z, w, h, d, round = false) {
    const item = { x, y, z, rx: w / 2, ry: h / 2, rz: d / 2, round };
    for (let u = Math.floor((x - w / 2 - 0.35) / 12); u <= Math.floor((x + w / 2 + 0.35) / 12); u++)
      for (
        let v = Math.floor((z - d / 2 - 0.35) / 12);
        v <= Math.floor((z + d / 2 + 0.35) / 12);
        v++
      ) {
        const key = u + v * 128;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(item);
      }
  }
  hit(p, r = 0.2) {
    const group = this.cells.get(Math.floor(p.x / 12) + Math.floor(p.z / 12) * 128);
    if (!group) return false;
    for (const b of group) {
      const dx = Math.abs(b.x - p.x),
        dy = Math.abs(b.y - p.y),
        dz = Math.abs(b.z - p.z);
      if (dx >= b.rx + r || dy >= b.ry + r || dz >= b.rz + r) continue;
      if (b.round) {
        if ((dx / (b.rx + r)) ** 2 + (dy / (b.ry + r)) ** 2 + (dz / (b.rz + r)) ** 2 < 1)
          return true;
      } else if (
        Math.max(dx - b.rx, 0) ** 2 + Math.max(dy - b.ry, 0) ** 2 + Math.max(dz - b.rz, 0) ** 2 <
        r * r
      )
        return true;
    }
    return false;
  }
}
function districtCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}
function drawPolygon(ctx, pts, fill) {
  ctx.beginPath();
  for (const [x, z] of pts) ctx.lineTo(x, z);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function drawStreet(ctx, pts, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  for (const [x, z] of pts) ctx.lineTo(x, z);
  ctx.stroke();
}
function streetSurface(scene) {
  const ctx = districtCanvas(2560, 2048);
  ctx.scale(2560 / 700, 2048 / 590);
  ctx.translate(475, 265);
  ctx.fillStyle = "#d0cabc";
  ctx.fillRect(-475, -265, 700, 590);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const polygon of [streets.park, ...streets.parks]) drawPolygon(ctx, polygon, "#81b467");
  for (const [width, color] of [
    [1.6, "#ece2c9"],
    [0.35, "#b6b4a6"],
    [0, "#727979"],
  ])
    for (const [, w, p] of streets.roads) drawStreet(ctx, p, w + width, color);
  for (const [, w, p] of streets.roads) {
    if (w < 7) continue;
    ctx.setLineDash(w < 12 ? [2, 3] : []);
    drawStreet(ctx, p, w < 12 ? 0.2 : 0.58, "#fbd15a");
    if (w >= 12) drawStreet(ctx, p, 0.21, "#7c7a67");
  }
  ctx.setLineDash([]);
  ctx.fillStyle = "#dde0d3";
  ctx.fillRect(-35.2, 113, 10.4, 7);
  ctx.fillStyle = "#747b7b";
  ctx.fillRect(-35, 109, 10, 13);
  for (const [x, z, w, d] of blocks) {
    ctx.fillStyle = "#33495528";
    ctx.fillRect(x - w / 2 + 0.35, z - d / 2 + 0.45, w + 1.55, d + 1.18);
    ctx.fillStyle = "#35435020";
    ctx.fillRect(x - w / 2 - 0.34, z - d / 2 - 0.35, w + 0.68, d + 0.7);
  }
  for (const poly of [
    [
      [76, 118],
      [74, 105],
      [83, 96],
      [74, 85],
      [78, 60],
    ],
    [
      [58, 76],
      [77, 76],
      [100, 64],
    ],
    [
      [-299, -14],
      [-278, -1],
      [-267, 17],
    ],
  ]) {
    drawStreet(ctx, poly, 4.8, "#b6b88a");
    drawStreet(ctx, poly, 3.5, "#f5e4be");
  }
  for (const [x, z] of [
    [-74, 125],
    [-30, 125],
    [56, 125],
    [-343, -156],
    [-185, -156],
    [-388, -158],
  ]) {
    for (let i = -5; i <= 5; i++)
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#f6f5e3";
        ctx.fillRect(x + side * 7 - 1.65, z + i - 0.28, 3.3, 0.56);
      }
  }
  // Keep the existing 50th anniversary ground, crosswalk and palm-lined entry.
  ctx.clearRect(-69.2, -59.1, 118.5, 146.25);
  ctx.clearRect(-42.3, 91.6, 24.6, 25.5);
  ctx.clearRect(-35, 91.5, 10, 26.6);
  const texture = new T.CanvasTexture(ctx.canvas);
  texture.anisotropy = 4;
  const ground = new T.Mesh(
    new T.PlaneGeometry(700, 590),
    new T.MeshBasicMaterial({ map: texture, alphaTest: 0.4 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-125, 0.009, 30);
  scene.add(ground);
}

// Tile, metal grilles, curtains, window boxes and shop shutters on a single
// texture atlas keep the distant residential district inexpensive to draw.
function facadeAtlas() {
  const ctx = districtCanvas(1536, 1536),
    rand = Island.rand(688);
  const walls = [
    "#d5c3a3",
    "#ddc5b1",
    "#c6cdbe",
    "#b5c0bc",
    "#e3d6b9",
    "#cfad90",
    "#e2d2c3",
    "#aeaea2",
    "#a9bdb8",
    "#d5b2a0",
    "#bdc8bc",
    "#cbbaa8",
  ];
  const glass = ["#3c575d", "#728887", "#4b6c75", "#5f7875", "#526064"];
  for (let style = 0; style < 12; style++) {
    ctx.save();
    ctx.translate((style % 4) * 384, Math.floor(style / 4) * 512);
    const wall = walls[style];
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 384, 512);
    ctx.fillStyle = "#815a3422";
    for (let i = 0; i < 512; i += 8) ctx.fillRect(0, i, 384, 1);
    for (let i = 0; i < 384; i += 15) ctx.fillRect(i, 0, 1, 512);
    const floors = 4 + (style % 3),
      step = 502 / floors;
    for (let j = 0; j < floors; j++) {
      ctx.save();
      ctx.translate(0, 7 + step * j);
      const bottom = j === floors - 1;
      for (let k = 0; k < 4; k++) {
        const a = k * 96 + 9;
        if (bottom) {
          ctx.fillStyle = k % 3 === 0 ? "#4c5b59" : "#7a817e";
          ctx.fillRect(a, 14, 79, step - 14);
          ctx.fillStyle = "#bfc1b5";
          for (let y = 19; y < step; y += 6) ctx.fillRect(a, y, 79, 1);
          ctx.fillStyle = ["#ae5946", "#577867", "#e2af44", "#56757b"][(k + style) % 4];
          ctx.fillRect(a, 6, 79, 17);
          continue;
        }
        ctx.fillStyle = "#5f5243";
        ctx.fillRect(a, step * 0.17, 78, step * 0.66);
        ctx.fillStyle = glass[Math.floor(rand() * glass.length)];
        ctx.fillRect(a + 3, step * 0.17 + 3, 72, step * 0.66 - 6);
        ctx.fillStyle = "#e2d9c085";
        if (rand() > 0.45) ctx.fillRect(a + 4, step * 0.19, 24, step * 0.6);
        ctx.fillStyle = "#d3e6e520";
        ctx.fillRect(a + 3, step * 0.18, 71, step * 0.2);
        ctx.fillStyle = "#d9d8cb";
        for (let i = 1; i <= 3; i++) ctx.fillRect(a + 19 * i, step * 0.18, 1.7, step * 0.63);
        if (style % 3) {
          for (let i = 0; i < 10; i++) ctx.fillRect(a + 8 * i, step * 0.52, 1, step * 0.33);
          ctx.fillRect(a - 1, step * 0.51, 80, 2.4);
          ctx.fillRect(a - 2, step * 0.82, 82, 5);
        }
        if (rand() < 0.4) {
          ctx.fillStyle = "#606963";
          ctx.fillRect(a + 56, step * 0.72, 26, 16);
          ctx.fillStyle = "#e9e9dc";
          ctx.fillRect(a + 54, step * 0.7, 26, 16);
          ctx.fillStyle = "#727d78";
          ctx.beginPath();
          ctx.arc(a + 63, step * 0.7 + 8, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        if (rand() < 0.26) {
          ctx.fillStyle = "#667954";
          ctx.fillRect(a + 6, step * 0.74, 15, step * 0.08);
          ctx.fillStyle = "#97614b";
          ctx.fillRect(a + 7, step * 0.8, 13, 6);
        }
      }
      ctx.fillStyle = "#42372947";
      ctx.fillRect(0, 0, 384, 6);
      ctx.fillStyle = "#f7f0da";
      ctx.fillRect(0, step - 3, 384, 3);
      ctx.restore();
    }
    ctx.fillStyle = "#897e6a";
    ctx.fillRect(0, 0, 384, 5);
    ctx.restore();
  }
  return new T.CanvasTexture(ctx.canvas);
}

function buildDistrict(scene) {
  const bodies = new CityBodies(),
    instances = new Map(),
    rand = Island.rand(331);
  // Reuse geometry for thousands of windowsills, rooftop tanks, trees and signs.
  function put(shape, color, x, y, z, w, h, d, angle = 0) {
    if (!instances.has(shape)) instances.set(shape, []);
    instances.get(shape).push([color, x, y, z, w, h, d, angle]);
  }
  function brick(color, x, y, z, w, h, d, solid = false, angle = 0) {
    put("box", color, x, y, z, w, h, d, angle);
    if (solid) bodies.add(x, y, z, w, h, d);
  }
  function post(color, x, y, z, r, h, solid = false) {
    put("post", color, x, y, z, r * 2, h, r * 2);
    if (solid) bodies.add(x, y, z, r * 2, h, r * 2);
  }
  function tree(x, z, r = 2.4, shade = 0) {
    const h = r * 1.56;
    post(0x705240, x, h * 0.5, z, r * 0.12, h, true);
    const tones = [0x59955b, 0x38836a, 0x6c9d52, 0x487d5b, 0x679963];
    for (const [dx, dy, dz, size] of [
      [0, 0.4, 0, 1],
      [-0.5, -0.12, 0.19, 0.7],
      [0.5, -0.05, -0.16, 0.72],
    ]) {
      const a = x + dx * r,
        b = h + dy * r,
        c = z + dz * r,
        w = r * size * 2;
      put("leaf", tones[(shade + Math.floor(rand() * 3)) % tones.length], a, b, c, w, w * 0.91, w);
      bodies.add(a, b, c, w, w * 0.91, w, true);
    }
    put("plate", 0x73975b, x, 0.024, z, 1.75 * r, 0.028, 1.7 * r);
  }
  const positions = [],
    uv = [],
    indices = [];
  function facade(x0, z0, x1, z1, h, style) {
    const i = positions.length / 3,
      u = (style % 4) / 4,
      v = 1 - Math.floor(style / 4) / 3;
    positions.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, h, z0);
    uv.push(u + 0.002, v - 0.331, u + 0.248, v - 0.331, u + 0.248, v - 0.002, u + 0.002, v - 0.002);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  streetSurface(scene);
  for (const [x, z, w, d] of blocks) {
    const style = Math.floor(rand() * 12);
    const h = (4 + (style % 3)) * 3.05 + rand() * 1.35;
    const l = x - w / 2,
      r = x + w / 2,
      t = z - d / 2,
      b = z + d / 2;
    facade(l, b, r, b, h, style);
    facade(r, t, l, t, h, style);
    facade(r, b, r, t, h, style);
    facade(l, t, l, b, h, style);
    bodies.add(x, h / 2, z, w, h, d);
    const roof = [0xbdbaaa, 0x859792, 0xa8afa2, 0xad9f8b, 0x8aa89e][style % 5];
    brick(roof, x, h, z, w + 0.12, 0.32, d + 0.12, true);
    const x1 = x - w * 0.18,
      z1 = z + d * 0.18;
    brick(0xd3c8ac, x1, h + 1, z1, Math.min(4, w * 0.46), 2, Math.min(4, d * 0.43), true);
    brick(
      style % 2 ? 0x588b81 : 0xa37566,
      x1,
      h + 2.04,
      z1,
      Math.min(4.2, w * 0.48),
      0.14,
      Math.min(4.2, d * 0.45),
    );
    if (rand() > 0.32) post(0xbac8c4, x + w * 0.25, h + 1.06, z - d * 0.2, 0.78, 1.98, true);
  }
  const walls = new T.BufferGeometry();
  walls.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  walls.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  walls.setIndex(indices);
  walls.computeVertexNormals();
  scene.add(new T.Mesh(walls, new T.MeshLambertMaterial({ map: facadeAtlas() })));
  // Keep tree crowns outside the vertical pickup cylinders and the gate.
  for (const [x, z, r] of [
    [66, 74, 3.7],
    [68, 97, 3.6],
    [93, 93, 5],
    [93, 62, 4.6],
    [88, 105, 3],
    [65, 89, 3],
    [64, 56, 3.6],
    [75, 83, 3.4],
    [92, 76, 3],
    [87, 87, 3],
    [93, 39, 3.7],
    [62, 40, 3.5],
    [64, 111, 2.7],
    [95, 111, 2.4],
    [18, 113, 2.6],
    [28, 113, 2.4],
    [-95, 135, 2.3],
    [-45, 135, 2.2],
    [75, 138, 2.4],
    [-369, -144, 2.5],
  ])
    tree(x, z, r);
  for (let i = 0; i < 24; i++) tree(-298 + rand() * 36, -45 + rand() * 58, 1.9 + rand() * 2.6);
  buildLandmarks(scene, { brick, post, bodies, put });
  const shapes = {
    box: new T.BoxGeometry(),
    post: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    plate: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    leaf: new T.DodecahedronGeometry(0.5, 0),
    wheel: new T.CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2),
  };
  const matrix = new T.Object3D();
  for (const [key, rows] of instances) {
    const mesh = new T.InstancedMesh(shapes[key], new T.MeshLambertMaterial(), rows.length);
    rows.forEach(([color, x, y, z, w, h, d, a], i) => {
      matrix.position.set(x, y, z);
      matrix.rotation.y = a;
      matrix.scale.set(w, h, d);
      matrix.updateMatrix();
      mesh.setMatrixAt(i, matrix.matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  return bodies;
}
