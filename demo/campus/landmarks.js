// Illustrated shop symbols are shared by the order ticket and the storefront.
function mealIcon(ctx, kind, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  function rect(x, y, w, h, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function oval(x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  const dark = "#23383a",
    gold = "#ffbe3e",
    ivory = "#fff4cf",
    light = "#fffef7",
    rust = "#ad4828";
  if (kind === "M") {
    rect(-41, -32, 82, 61, 29, dark);
    rect(-39, -26, 78, 58, 27, "#dc7824");
    rect(-42, -10, 84, 21, 8, "#642f1e");
    rect(-42, -13, 84, 9, 5, "#7ca23d");
    rect(-39, -3, 78, 6, 3, "#ffb532");
    rect(-41, 11, 82, 17, 8, gold);
    rect(-41, 8, 82, 7, 3, "#e65c34");
    rect(-40, -34, 80, 22, [24, 24, 4, 4], gold);
    for (let i = -2; i < 3; i++) oval(12 * i, -23 + (i % 2) * 4, 2.2, 1.5, ivory);
  } else if (kind === "D" || kind === "A2") {
    ctx.rotate(-0.11);
    rect(-7, -46, 9, 30, 3, dark);
    rect(-28, -28, 56, 65, 12, light);
    rect(-23, -14, 46, 46, 8, "#efad54");
    for (let i = -2; i < 3; i++) oval(i * 8.8, 24 - (i % 2) * 5, 3.6, 3.6, "#58342a");
    rect(-33, -31, 66, 9, 4, dark);
    oval(11, -3, 8, 8, "#ffe487");
    rect(-16, -18, 5, 23, 2, "#fffcee");
  } else if (kind === "F") {
    for (let i = -2; i <= 2; i++)
      drawStreet(
        ctx,
        [
          [i * 6, -23],
          [i * 6 + 3, -14],
          [i * 6, 5],
        ],
        3.6,
        gold,
      );
    for (let i = 0; i < 2; i++)
      drawStreet(
        ctx,
        [
          [-21, -23 - i * 5],
          [36, -30 - i * 7],
        ],
        3.3,
        dark,
      );
    rect(-39, 0, 78, 33, [4, 4, 28, 28], rust);
    rect(-42, -4, 84, 10, 4, light);
    rect(-20, 31, 40, 5, 2, dark);
    rect(-35, 11, 70, 4, 2, ivory);
  } else if (kind === "B") {
    oval(0, 8, 43, 30, dark);
    oval(0, 4, 41, 30, light);
    ctx.rotate(-0.45);
    for (let i = -1; i <= 1; i++) {
      rect(i * 22 - 11, -16, 20, 39, 4, "#cd7e28");
      rect(i * 22 - 11, -19, 20, 35, 4, gold);
      oval(i * 22 - 1, 15, 9, 5, ivory);
      oval(i * 22 - 1, 15, 6, 3, "#729442");
      rect(i * 22 - 6, -13, 7, 3, 1, "#ffd879");
    }
  } else if (kind === "C") {
    rect(-42, -28, 84, 63, 10, rust);
    rect(-38, -26, 76, 54, 7, ivory);
    rect(3, -21, 30, 20, 5, "#86ad4b");
    rect(3, 2, 30, 20, 5, "#efa34a");
    oval(-14, 0, 15, 18, "#a95126");
    oval(-13, -4, 11, 11, "#d98335");
    oval(-19, 12, 5, 7, light);
    oval(17, 14, 9, 7, light);
    oval(17, 14, 5, 4, gold);
  } else {
    ctx.lineWidth = 20;
    ctx.lineJoin = "round";
    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-32, 24);
    ctx.lineTo(0, -29);
    ctx.lineTo(32, 24);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = light;
    ctx.fill();
    ctx.strokeStyle = light;
    ctx.lineWidth = 13;
    ctx.stroke();
    rect(-16, 5, 32, 28, 3, "#314d46");
    oval(-10, -5, 2, 3, dark);
    oval(10, -5, 2, 3, dark);
  }
  ctx.restore();
}
function buildLandmarks(scene, { brick, post, bodies, put }) {
  const cream = 0xf1e3c9,
    ink = 0x1f383f,
    glass = 0x496d79,
    steel = 0xc8d3cd,
    red = 0xc73626;
  function sign(text, x, y, z, w, h, color, fg = "#ffffff", side = 1, icon = "") {
    const ctx = districtCanvas(768, Math.max(92, Math.round((768 * h) / w)));
    const height = ctx.canvas.height;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 768, height);
    ctx.strokeStyle = "#ffffff50";
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, 754, height - 14);
    const slot = icon ? Math.min(172, height * 0.9) : 0;
    if (icon) mealIcon(ctx, icon, slot * 0.65, height / 2, slot);
    ctx.font =
      "900 " + Math.min(height * 0.62, 645 / (text.length * 0.88)) + "px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = fg;
    ctx.fillText(text, (768 + slot) / 2, height * 0.49, 690 - slot);
    const material = new T.MeshBasicMaterial({ map: new T.CanvasTexture(ctx.canvas) });
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = side === 1 ? 0 : side === -1 ? Math.PI : (side * Math.PI) / 4;
    scene.add(mesh);
  }
  function shop(key, x, front, side, width, depth, palette, menu) {
    const site = sites[key],
      large = key === "M",
      main = palette[0],
      trim = palette[1];
    const body = large ? 0x373b3f : palette[2],
      height = large ? 10.1 : 12.4;
    const z = front - (side * depth) / 2;
    function face(c, dx, y, out, w, h, d, solid = false) {
      brick(c, x + dx, y, front + out * side, w, h, d, solid);
    }
    brick(body, x, height / 2, z, width, height, depth, true);
    brick(cream, x, height + 0.17, z, width + 0.25, 0.34, depth + 0.25, true);
    brick(
      large ? 0x383a40 : 0x709587,
      x - width * 0.17,
      height + 1.1,
      z,
      width * 0.42,
      2,
      depth * 0.53,
      true,
    );
    for (let i = -1; i <= 1; i++)
      post(steel, x + width * 0.29, height + 1.13, z + i * 1.72, 0.7, 1.72, true);
    // Matching panels on the road-facing side and the two returns.
    const bays = large ? 6 : 5;
    for (let j = 0; j < bays; j++) {
      const px = ((j + 0.5 - bays / 2) * (width - 1)) / bays;
      const dx = (width - 1) / bays;
      face(ink, px, 1.8, 0.035, dx - 0.12, 3.58, 0.14);
      face(glass, px, 1.94, 0.13, dx - 0.28, 2.64, 0.06);
      face(steel, px, 1.97, 0.19, 0.055, 2.85, 0.09);
      face(0x95b9bc, px, 2.88, 0.17, dx - 0.34, 0.5, 0.03);
      face(main, px, 0.76, 0.2, dx - 0.37, 0.18, 0.03);
      for (let k = 0; k < (large ? 1 : 2); k++) {
        const y = large ? 7.1 : 6.8 + k * 3.22;
        const ht = large ? 3.8 : 2.27;
        face(ink, px, y, 0.06, dx - 0.2, ht + 0.28, 0.15);
        face(large ? 0x72929a : 0x486168, px, y, 0.16, dx - 0.35, ht, 0.12);
        face(0x9fb8b9, px, y + 0.29 * ht, 0.23, dx - 0.45, 0.31 * ht, 0.02);
        face(steel, px, y, 0.25, 0.071, ht, 0.1);
        if (!large) {
          face(cream, px, y - 1.08, 0.38, dx - 0.12, 0.14, 0.8, true);
          face(steel, px, y - 0.55, 0.79, dx - 0.16, 0.065, 0.07);
          for (let t = -3; t <= 3; t++)
            face(steel, px + t * 0.31, y - 0.79, 0.77, 0.034, 0.52, 0.045);
        }
      }
    }
    for (let k of [-1, 1]) {
      const xx = x + k * width * 0.5;
      for (let j = -1; j <= 1; j++) {
        brick(ink, xx, 6.8, z + j * depth * 0.28, 0.12, 2.85, depth * 0.235);
        brick(glass, xx + k * 0.08, 6.8, z + j * depth * 0.28, 0.1, 2.64, depth * 0.21);
        brick(cream, xx + k * 0.15, 6.8, z + j * depth * 0.28, 0.1, 2.64, 0.082);
      }
      face(body, k * (width / 2 - 0.24), 2, 0.25, 0.44, 4, 0.48, true);
    }
    face(main, 0, 4.28, 0.54, width + 0.18, 1.42, 0.92, true);
    face(trim, 0, 3.55, 0.65, width + 0.21, 0.16, 1.46, true);
    const signcolor = "#" + main.toString(16).padStart(6, "0");
    sign(
      large ? "麥當勞" : site.name,
      x,
      4.28,
      front + side * 1.015,
      7.2,
      1.33,
      signcolor,
      large ? "#ffcf38" : "#ffffff",
      side,
      key,
    );
    if (large) {
      face(0x30353b, 0, 9.81, 0.19, width + 0.08, 1.35, 0.6, true);
      sign("新店中正路　331", x, 9.81, front + 0.51 * side, 7.6, 1.17, "#30353b", "#ffe3a1", side);
      face(red, 0, 3.42, 1.17, width + 0.15, 0.35, 2.05, true);
      // The side of the corner restaurant is visible from the school approach.
      sign("麥當勞", x + width / 2 + 0.11, 4.3, z, 7.8, 1.52, "#bb3025", "#ffdc5c", 2, "M");
    } else {
      for (let j = 0; j < 15; j++)
        face(
          j % 2 ? trim : main,
          ((j - 7) * width) / 15,
          3.38,
          1.05,
          width / 15 + 0.008,
          0.32,
          1.57,
          true,
        );
      face(main, -width * 0.37, 1.16, 0.52, 2.04, 1.63, 0.34, true);
      sign(
        menu,
        x - width * 0.37,
        1.19,
        front + 0.701 * side,
        1.95,
        1.5,
        signcolor,
        "#fff5cf",
        side,
      );
      if (key === "F" || key === "C")
        for (const dx of [-4.1, 4.1]) {
          put("leaf", 0xe44929, x + dx, 2.67, front + side * 1.38, 0.59, 0.93, 0.59);
          face(0xffbd51, dx, 2.3, 1.38, 0.34, 0.1, 0.34);
        }
    }
    face(cream, 0, 0.08, 0.87, width + 0.15, 0.16, 1.9);
    for (const k of [-1, 1]) {
      face(0xb27452, k * width * 0.44, 0.31, 1.3, 0.67, 0.54, 0.65, true);
      put("leaf", 0x528755, x + k * width * 0.44, 0.88, front + side * 1.3, 0.9, 0.93, 0.9);
    }
  }
  shop("B", -87, 141.4, -1, 14, 10.4, [0xd56e32, 0xffdc95, 0xe6bb88], "手作蛋餅");
  shop("C", 44.1, 104.6, 1, 13.5, 10, [0x8a3b33, 0xffc36c, 0xd2b697], "今日便當");
  shop("D", 68.7, 149.5, -1, 13.9, 9.4, [0x14766b, 0xdaf0c0, 0xdccaa8], "現泡茶");
  shop("F", -55, 142.2, -1, 15, 10.6, [0x304c61, 0xf6ceb2, 0xc8a28a], "牛肉麵");
  shop("M", -359, -137.3, -1, 20, 14.2, [0xbe3025, 0xf9b829, 0x3d4145], "");
  // 1F handoff sits beyond the 2F balcony so both can be approached vertically.
  brick(0xe5b888, 79, 4.6, 46, 19.5, 9.2, 24.9, true);
  brick(0x987867, 79, 9.45, 46, 20.3, 0.48, 25.7, true);
  brick(0x5e9689, 79, 9.8, 46, 19.6, 0.28, 25, true);
  for (const y of [2.15, 6.35]) {
    brick(0x466874, 79, y, 58.47, 17.3, 2.9, 0.28, true);
    for (let i = -5; i <= 5; i++) brick(cream, 79 + i * 1.65, y, 58.66, 0.13, 3.25, 0.24);
  }
  brick(cream, 78, 4, 59.63, 12, 0.4, 4.1, true);
  for (const x of [72.3, 83.7]) brick(cream, x, 2, 60.85, 0.48, 4, 0.46, true);
  sign("三民市民活動中心", 79, 3.59, 61.73, 9.86, 0.79, "#454e56");
  sign("三民圖書閱覽室　2F", 79, 8.31, 58.72, 11, 1.13, "#804337", "#ffe8b2");
  brick(0x64756d, 67, 1.3, 114, 6.2, 2.6, 0.35, true);
  sign("三民公園", 67, 1.4, 114.19, 5.6, 1.49, "#216052", "#fff9d9");
  sign("三民公園", 67, 1.4, 113.81, 5.6, 1.49, "#216052", "#fff9d9", -1);
  for (let x of [66, 84, 91]) {
    brick(0xa87344, x, 0.55, 100, 3.2, 0.25, 0.78, true);
    brick(0x8b5f42, x, 1, 99.6, 3.2, 0.88, 0.15, true);
    for (let side of [-1, 1]) brick(ink, x + side, 0.24, 100, 0.17, 0.54, 0.54);
  }
  // Address plates and projecting balconies at the fifth alley.
  for (let q of [-1, 1]) {
    brick(0xd2c6ac, 96, 7.41, 221 + q * 9.85, 19.7, 14.82, 11.4, true);
    for (let level = 0; level < 4; level++) {
      brick(glass, 96, 1.85 + level * 3.56, 221 + q * 4.12, 18.6, 2.25, 0.22, true);
      for (let i = -4; i <= 4; i++)
        brick(cream, 96 + i * 2, 1.85 + level * 3.56, 221 + q * 3.95, 0.08, 2.6, 0.16);
      brick(0x99715c, 96, 3.28 + level * 3.56, 221 + q * 3.68, 20, 0.25, 1.24, true);
    }
    sign("三民路 51 巷 5 弄", 96, 3, 221 + q * 3.03, 6.55, 0.94, "#166853", "#ffffff", -q);
  }
  // Green road signs, yellow keep-clear box and the bus stop along Sanmin Rd.
  for (const [x, z, name] of [
    [-79, 132, "三民路 75 巷"],
    [52, 117, "三民路 22 巷"],
    [61.1, 133, "三民路 51 巷"],
    [-347, -147.2, "中正路"],
    [-37, 117, "三民路"],
  ]) {
    post(steel, x, 2.05, z, 0.085, 4.1, true);
    brick(0x2f7054, x, 3.88, z, 4.08, 0.86, 0.18, true);
    for (const side of [-1, 1])
      sign(name, x, 3.88, z + side * 0.101, 4, 0.8, "#146949", "#fffefa", side);
  }
  for (const k of [-1, 1]) {
    brick(0xfbd13a, 56 + k * 5.5, 0.038, 125, 0.15, 0.02, 11);
    brick(0xfbd13a, 56, 0.038, 125 + k * 5.5, 11, 0.02, 0.15);
    for (let j = -4; j <= 4; j++)
      brick(
        0xfbd13a,
        56 + j * 1.18,
        0.038,
        125 + j * 1.18 * k,
        (11 - 2.36 * Math.abs(j)) * Math.SQRT2,
        0.02,
        0.135,
        false,
        (k * Math.PI) / 4,
      );
  }
  brick(0x418066, 32, 3, 115, 6.4, 0.25, 2.47, true);
  brick(glass, 32, 1.5, 114, 6, 2.86, 0.19, true);
  for (let dx of [-2.83, 2.83]) post(steel, 32 + dx, 1.45, 116, 0.08, 2.93, true);
  brick(0x9c693f, 32, 0.6, 114.6, 5.54, 0.25, 0.6, true);
  sign("中正國小", 32, 2.54, 114.16, 3.47, 0.62, "#1e675b");
  brick(ink, 39, 1, 115, 3.7, 2, 1.08, true);
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 6; k++)
      brick(0x9edd58, 37.52 + k * 0.58, 0.47 + j * 0.53, 115.57, 0.41, 0.28, 0.13);
  for (const [x0, z0] of [
    [-68, 134],
    [-43, 135],
    [63, 135],
    [80, 135],
    [19, 115],
  ]) {
    for (let i = 0; i < 4; i++) {
      const x = x0 + i * 0.93;
      for (let j of [-1, 1]) put("wheel", 0x252d31, x, 0.28, z0 + j * 0.58, 0.135, 0.49, 0.49);
      brick([0x638ba3, 0x9c3025, cream, 0x43535d][i], x, 0.57, z0, 0.52, 0.51, 1.3, true);
      brick(ink, x, 0.845, z0 + 0.18, 0.5, 0.11, 0.78);
      brick(steel, x, 0.94, z0 - 0.55, 0.15, 0.58, 0.15);
      brick(ink, x, 1.21, z0 - 0.55, 0.72, 0.075, 0.13);
    }
  }
  for (let x of [-115, -69, -11, 11, 49, 83, 112]) {
    post(0x536667, x, 3.4, 117.42, 0.11, 6.8, true);
    brick(steel, x, 6.84, 118.27, 0.14, 0.13, 1.73, true);
    brick(cream, x, 6.78, 119.28, 0.6, 0.14, 1.25, true);
  }
}
