// The atlas, moving map and flight physics share one coordinate system.
// The dotted segments are bearings only. They never constrain movement.
let mapScale = 0;
function map(canvas, big) {
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const g = delivery,
    { start, shop, level } = g.order;
  const inFlight = !screen || screen === "map" || screen === "help";
  const route = [start, shop, g.destination];
  let points = big ? [...route, g.pos] : [g.pos, g.target];
  if (big && g.order.allowGuard && !g.guard) points.push(sites.G);
  if (level <= 2 && !inFlight) points.push({ x: -69, z: -59 }, { x: 49, z: 87 });
  if (big && mapScale === 1)
    points = [
      { x: -387, z: -181 },
      { x: 149, z: 242 },
    ];
  if (big && mapScale === 2) points = [g.pos];
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2,
    cz = (Math.max(...zs) + Math.min(...zs)) / 2;
  const spacing = big ? 1.32 : 1.45;
  const u = Math.min(
    w / Math.max(big ? 111 : 71, (Math.max(...xs) - Math.min(...xs)) * spacing),
    h / Math.max(big ? 111 : 71, (Math.max(...zs) - Math.min(...zs)) * spacing),
  );
  const X = (x) => w / 2 + (x - cx) * u,
    Z = (z) => h / 2 + (z - cz) * u;
  const scale = big ? 1 : 0.94;
  const chip = big ? 21 : 22;
  const inside = (x, z, pad = 0) => x >= pad && x <= w - pad && z >= pad && z <= h - pad;
  const labels = [];
  function rect(a, b, c, d, color) {
    ctx.fillStyle = color;
    ctx.fillRect(a, b, c, d);
  }
  function round(x, y, w, h, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function label(x, y, txt, size, color) {
    ctx.font = "750 " + size + "px system-ui,sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(txt, x, y);
  }
  function canFit(x, y, width, height) {
    return (
      inside(x - width / 2, y - height / 2, 6) &&
      inside(x + width / 2, y + height / 2, 6) &&
      !labels.some(
        (q) =>
          Math.abs(x - q[0]) < (width + q[2]) / 2 + 5 &&
          Math.abs(y - q[1]) < (height + q[3]) / 2 + 5,
      )
    );
  }
  ctx.save();
  rect(0, 0, w, h, "#e7e9df");
  ctx.translate(w / 2 - cx * u, h / 2 - cz * u);
  ctx.scale(u, u);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [x, z, width, depth] of blocks) {
    if (!inside(X(x), Z(z), -13 * u)) continue;
    rect(x - width / 2, z - depth / 2, width, depth, "#d5dbd1");
    if (u > 3)
      rect(x - width / 2 + 0.55, z - depth / 2 + 0.55, width - 1.1, depth - 1.1, "#cdd6cd");
  }
  for (const poly of [streets.park, ...streets.parks]) drawPolygon(ctx, poly, "#a0ce9c");
  for (const [extra, ink] of [
    [1.1, "#c1cbc3"],
    [0, "#fffdf2"],
  ])
    for (const [, width, p] of streets.roads) drawStreet(ctx, p, width + extra, ink);
  for (const [, width, p] of streets.roads) if (width >= 12) drawStreet(ctx, p, 1.4, "#f1c667");
  rect(-35, 87, 10, 38, "#fffdf2");
  rect(69.2, 34, 19.5, 24.5, "#d0a779");
  for (const [x, z, width, depth] of [
    [-87, 141, 14, 10],
    [-55, 142, 15, 11],
    [37, 94, 14, 11],
    [62, 149, 14, 9],
    [-369, -137, 20, 14],
  ])
    rect(x === -87 || x === -55 ? x - width * 0.5 : x, z, width, depth, "#c99c77");
  rect(-69.4, -59.4, 118.8, 146.8, "#a1ac88");
  rect(-69, -59, 118, 146, "#fff1d2");
  const f = CAMPUS.field;
  for (const [r, c] of [
    [0, "#d97b63"],
    [3, "#fad8bd"],
    [3.5, "#d97b63"],
    [7, "#72b68f"],
  ])
    round(f.cx - f.hl + r, f.cz - f.hw + r, 2 * (f.hl - r), 2 * (f.hw - r), f.hw - r, c);
  for (const q of f.zones) {
    rect(q.x - 6, f.cz - 11, 12, 22, "#e7f6dc");
    rect(q.x - 5.55, f.cz - 10.55, 11.1, 21.1, "#539da1");
    rect(q.x - 5.55, f.cz - 0.16, 11.1, 0.32, "#d2ead5");
    circle(q.x, f.cz, 2, "#d2ead5");
    circle(q.x, f.cz, 1.71, "#539da1");
  }
  rect(-66, f.sprint.z0, 100, f.lane, "#d77b62");
  for (let i = 1; i < 5; i++) rect(-66, f.sprint.z0 + (i * f.lane) / 5, 100, 0.23, "#ffe7c2");
  for (const a of CAMPUS.wings) {
    rect(a.x0 + 0.65, a.z0 + 1, a.x1 - a.x0, a.z1 - a.z0, "#c5b594");
    rect(a.x0, a.z0, a.x1 - a.x0, a.z1 - a.z0, "#e5bf88");
    if (a.passage) rect(-35.18, a.z0, 10.36, 11, "#fff4dc");
  }
  for (let a = -63; a < 34; a += 9) if (a < -39 || a > -21) circle(a, 16.55, 5.61, "#679f66");
  for (let a = -63; a < 36; a += 9) if (a < -39 || a > -21) circle(a, 83, 2, "#579568");
  rect(7, 42, 22, 18, "#81b275");
  rect(-42, 76, 24, 4, "#528578");
  rect(-26, 85, 7, 2, "#a18d7b");
  for (let x of [-34.6, -25.4]) for (let z = 94; z < 116; z += 5) circle(x, z, 1.65, "#68925e");
  ctx.restore();
  // Offset coincident segments a little using a white casing for contrast.
  const link = (a, b, col) => {
    const pts = [
      [X(a.x), Z(a.z)],
      [X(b.x), Z(b.z)],
    ];
    ctx.setLineDash([10, 7]);
    drawStreet(ctx, pts, 6, "#ffffffc9");
    drawStreet(ctx, pts, 3, col);
    ctx.setLineDash([]);
  };
  if (inFlight) link(g.pos, g.target, g.target.color);
  else {
    link(start, shop, shop.color);
    link(shop, g.destination, g.destination.color);
  }
  const toMark = big
    ? [...new Set([...route, ...(g.order.allowGuard ? [sites.G] : [])])]
    : [...new Set([start, g.destination, shop, g.target])];
  const marks = toMark.filter((p) => inside(X(p.x), Z(p.z), 8));
  marks.sort((a, b) => Number(a === g.target) - Number(b === g.target));
  for (const site of marks) {
    const x = X(site.x),
      y = Z(site.z);
    const active = site === g.target,
      r = active ? chip + 2 : chip - 2;
    if (!big && !active && Math.hypot(x - X(g.target.x), y - Z(g.target.z)) < 47) continue;
    circle(x, y + 2, r + 5, "#28473e3b");
    circle(x, y, r + 4, active ? "#ffc83b" : "#fffefa");
    circle(x, y, r, site.color);
    label(x, y + 1, site.code, site.code.length > 1 ? 20 : 24, "#fff");
    labels.push([x, y, r * 2 + 6, r * 2 + 6]);
  }
  if (inFlight) {
    const x = X(g.pos.x),
      z = Z(g.pos.z);
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(g.yaw);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(14, 14);
    ctx.lineTo(0, 8);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fillStyle = "#122d48";
    ctx.fill();
    ctx.restore();
    labels.push([x, z, 36, 44]);
  }
  if (!big) return;
  for (const site of marks.reverse()) {
    const x = X(site.x),
      y = Z(site.z),
      size = 23;
    const text = site.role === "start" ? "起飛" : site.name;
    const width =
      Array.from(text).reduce((n, c) => n + (/[\x00-\x7F]/.test(c) ? 0.62 : 1), 0) * size + 25;
    for (const [dx, dy] of [
      [0, -49],
      [0, 49],
      [width / 2 + 33, 0],
      [-width / 2 - 33, 0],
      [width / 2 + 12, 46],
      [-width / 2 - 12, 46],
      [width / 2 + 12, -46],
      [-width / 2 - 12, -46],
    ]) {
      const a = x + dx,
        b = y + dy;
      if (!canFit(a, b, width, 37)) continue;
      round(a - width / 2, b - 18.5, width, 37, 10, site.color);
      label(a, b, text, size, "#fff");
      labels.push([a, b, width, 37]);
      break;
    }
  }
  function place(x, z, text, col = "#526964", size = 20) {
    const a = X(x),
      b = Z(z),
      width = text.length * size + 4;
    if (!canFit(a, b, width, size + 3)) return;
    ctx.strokeStyle = "#f7f9ee";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.font = "750 " + size + "px system-ui,sans-serif";
    ctx.strokeText(text, a, b);
    label(a, b, text, size, col);
    labels.push([a, b, width, size + 3]);
  }
  if (u > 2.8) {
    place(-27, 51, "中庭");
    place(17.5, 51, "教材園");
    place(-18, f.cz, "操場", "#205f5e");
    for (const a of CAMPUS.wings) {
      if (a.z1 - a.z0 > a.x1 - a.x0) {
        for (let i = 0; i < a.name.length; i++)
          place(
            (a.x1 + a.x0) / 2,
            (a.z1 + a.z0) / 2 + ((i - 1) * 24) / u,
            a.name[i],
            "#724e2f",
            17,
          );
      } else place(-4, (a.z1 + a.z0) / 2, a.name, "#724e2f", 17);
    }
  } else place(-12, -14, "中正國小", "#255d4a", 23);
  for (const [a, b, txt] of [
    [4, 125, "三民路"],
    [-242, -157, "中正路"],
    [78, 81, "三民公園"],
    [-75, 158, "75 巷"],
    [57, 178, "51 巷"],
    [-278, -16, "安華公園"],
    [35, 89, "22 巷"],
    [-31, 96, "校門"],
    [96, 220, "5 弄"],
  ])
    place(a, b, txt);
  const span = u < 1.8 ? 100 : u < 4 ? 50 : 20;
  round(14, h - 54, span * u + 31, 40, 7, "#f8fff2de");
  label(30 + (span * u) / 2, h - 38, span + " m", 16, "#25484c");
  ctx.lineWidth = 3;
  drawStreet(
    ctx,
    [
      [30, h - 28],
      [30, h - 23],
      [30 + span * u, h - 23],
      [30 + span * u, h - 28],
    ],
    3,
    "#25484c",
  );
}
