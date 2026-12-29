// A static sky with hazy layers of foothills beyond the playable district.
function makeHorizon(scene) {
  const ctx = districtCanvas(2048, 1024);
  const sky = ctx.createLinearGradient(0, 200, 0, 515);
  sky.addColorStop(0, "#60acdf");
  sky.addColorStop(0.73, "#abdcf4");
  sky.addColorStop(1, "#ebf0e4");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 2048, 1024);
  const rand = Island.rand(5050),
    tau = Math.PI * 2;
  for (let n = 0; n < 24; n++) {
    const x = rand() * 2048,
      y = 300 + rand() * 149,
      r = 8 + rand() * 15;
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      const a = x + r * i,
        b = y + 4 * rand();
      ctx.moveTo(a, b);
      ctx.ellipse(a, b, r * 1.54, r * (1 - Math.abs(i) / 3), 0, 0, tau);
    }
    ctx.fillStyle = "#ffffff62";
    ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    const colour = ["#c0d6d8", "#abc9c4", "#95b7ac"][i];
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, 565);
    for (let x = 0; x <= 2048; x += 5) {
      const a = (x * tau) / 2048;
      const ridge =
        478 +
        14 * i +
        12 * Math.cos(a * 5 + i) +
        8 * Math.sin(a * 16 + i * 2) +
        4 * Math.sin(a * 30 + i) +
        rand() * 2;
      ctx.lineTo(x, ridge);
    }
    ctx.lineTo(2048, 565);
    ctx.closePath();
    ctx.fill();
  }
  const sphere = new T.Mesh(
    new T.SphereGeometry(740, 72, 42),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(ctx.canvas),
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sphere.renderOrder = -10;
  scene.add(sphere);
  return sphere;
}

function makeCargo(scene) {
  const group = new T.Group();
  scene.add(group);
  const meals = {};
  for (const kind of ["packet", "tea", "soup", "burger", "combo"]) {
    const part = new T.Group();
    meals[kind] = part;
    group.add(part);
    if (kind === "packet") {
      box(part, 0xffb63d, 0, 0, 0, 0.43, 0.34, 0.37);
      box(part, 0xfff5d1, 0, 0.02, 0, 0.1, 0.35, 0.38);
      box(part, 0xe06129, 0, 0.14, 0, 0.46, 0.06, 0.39);
    } else if (kind === "tea") {
      solid(part, new T.CylinderGeometry(0.142, 0.1, 0.36, 20), 0xe9993f, 0, 0, 0);
      solid(part, new T.CylinderGeometry(0.158, 0.153, 0.041, 20), 0xfff1d6, 0, 0.177, 0);
      solid(part, new T.CylinderGeometry(0.136, 0.116, 0.13, 20), 0x158470, 0, -0.022, 0);
      solid(part, new T.CylinderGeometry(0.015, 0.015, 0.12, 10), 0x172c37, 0.031, 0.24, 0);
      for (let i = 0; i < 12; i++)
        solid(
          part,
          new T.SphereGeometry(0.018, 6, 4),
          0x4d342d,
          Math.cos(i * 0.524) * 0.096,
          -0.132,
          Math.sin(i * 0.524) * 0.096,
        );
    } else if (kind === "soup") {
      solid(part, new T.CylinderGeometry(0.237, 0.136, 0.26, 24), 0xd6502f, 0, -0.036, 0);
      solid(part, new T.CylinderGeometry(0.246, 0.24, 0.05, 24), 0xffefc1, 0, 0.114, 0);
      solid(part, new T.CylinderGeometry(0.174, 0.174, 0.02, 24), 0xffac32, 0, 0.14, 0);
      for (let i of [-1, 1]) box(part, 0x633a28, 0, 0.171, i * 0.024, 0.41, 0.019, 0.017);
    } else {
      box(part, 0xe1a155, 0, 0.006, 0, 0.34, 0.35, 0.28);
      box(part, 0xb63724, 0, -0.04, 0, 0.347, 0.153, 0.285);
      box(part, 0xffd887, 0, 0.188, 0, 0.36, 0.05, 0.27);
      if (kind === "combo") {
        solid(part, new T.CylinderGeometry(0.088, 0.064, 0.29, 18), 0xe63f2e, 0.25, -0.017, 0);
        solid(part, new T.CylinderGeometry(0.094, 0.09, 0.025, 18), 0xffedd7, 0.25, 0.132, 0);
        solid(part, new T.CylinderGeometry(0.012, 0.012, 0.09, 8), 0xfad136, 0.25, 0.185, 0);
      }
    }
  }
  return {
    group,
    show(g) {
      const key = g.order.shop.code;
      const kind =
        key === "F"
          ? "soup"
          : key === "M"
            ? g.order.liquid
              ? "combo"
              : "burger"
            : g.order.liquid
              ? "tea"
              : "packet";
      for (const [name, obj] of Object.entries(meals)) obj.visible = kind === name;
      const shake = g.shake / 100;
      group.rotation.z =
        g.phase === "carry" ? 0.17 * shake * Math.sin(performance.now() * 0.013) : 0;
    },
  };
}

// Ground cue and small rotating ticks are visual only. Leave the opening
// completely clear so the pilot can line up the actual handoff table.
function makeLandingCue(scene) {
  const cue = new T.Group(),
    material = new T.MeshBasicMaterial({ color: 0xffd038, side: T.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const arc = new T.Mesh(
      new T.RingGeometry(1.32, 1.45, 14, 1, (i * Math.PI) / 2, 0.98),
      material,
    );
    arc.rotation.x = -Math.PI / 2;
    cue.add(arc);
  }
  scene.add(cue);
  return function update(g) {
    const site = g.target;
    cue.position.set(site.x, site.base + 0.074, site.z);
    cue.rotation.y = performance.now() * 0.00045;
    const r = 1 + 0.035 * Math.sin(performance.now() * 0.003);
    cue.scale.set(r, 1, r);
    material.color.set(g.hold > 0 ? 0x4af4c1 : 0xffc12b);
    cue.visible = g.phase !== "receipt";
  };
}

// The small cradle hangs level underneath the banking airframe.
function makeCradle(scene) {
  const rack = new T.Group();
  scene.add(rack);
  const metal = 0x203740;
  box(rack, metal, 0, -0.468, 0, 0.49, 0.026, 0.36);
  for (const z of [-0.171, 0.171]) {
    box(rack, 0xefa73a, 0, -0.44, z, 0.49, 0.035, 0.016);
    for (const sign of [-1, 1]) {
      const line = box(rack, metal, sign * 0.171, -0.255, z * 0.82, 0.011, 0.416, 0.011);
      line.rotation.z = sign * 0.328;
      box(rack, 0xb4c4c8, sign * 0.11, -0.081, z * 0.82, 0.061, 0.034, 0.033);
    }
  }
  return rack;
}
