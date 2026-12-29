const $ = (id) => document.getElementById(id);
const campus = buildCampus(),
  scene = campus.scene;
const camera = new T.PerspectiveCamera(62, 1, 0.045, 500);
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas: $("world"), antialias: true });
} catch (e) {
  $("copy").textContent =
    "這個瀏覽器無法開啟 WebGL。請用開啟硬體加速的 Chrome、Edge 或 Safari 開啟試玩連結。";
  throw e;
}
renderer.localClippingEnabled = true;
scene.children.forEach((o) => {
  if (o.isLight) o.intensity *= 0.76;
});
const mat = (c) => new T.MeshLambertMaterial({ color: c });
function solid(parent, shape, c, x, y, z) {
  const mesh = new T.Mesh(shape, mat(c));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function box(group, c, x, y, z, w, h, d) {
  return solid(group, new T.BoxGeometry(w, h, d), c, x, y, z);
}
function station(site) {
  const g = new T.Group();
  scene.add(g);
  g.position.set(site.x, 0, site.z);
  const ring = new T.Mesh(
    new T.RingGeometry(0.98, 1.17, 64),
    new T.MeshBasicMaterial({ color: site.color, side: T.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  ring.userData.groundMark = true;
  g.add(ring);
  if (site !== sites.G) {
    box(g, site.color, 0, 0.43, 0, 1.19, 0.78, 0.85);
    box(g, 0xffefc5, 0, 0.86, 0, 1.31, 0.11, 0.96);
    if (site === sites.A) {
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          solid(
            g,
            new T.CylinderGeometry(0.14, 0.14, 0.1, 16),
            0x1d353c,
            i * 0.49,
            0.15,
            j * 0.45,
          ).rotation.x = Math.PI / 2;
      for (let i = 0; i < 7; i++)
        box(
          g,
          i % 2 ? 0xf9d08b : 0xfff8df,
          -0.6,
          0.66,
          (i - 3) * 0.118,
          0.02,
          0.23,
          0.115,
        );
    }
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = site.color;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "white";
    ctx.font = "900 94px sans-serif";
    ctx.fillText("G", 27, 99);
    const sign = new T.Mesh(
      new T.PlaneGeometry(1.22, 1.22),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas) }),
    );
    sign.rotation.x = -Math.PI / 2;
    sign.position.y = 0.045;
    sign.userData.groundMark = true;
    g.add(sign);
  }
  return g;
}
station(sites.A);
station(sites.S);
station(sites.G);
const delivery = new Delivery(campusCollider(scene));
const pad = new T.Group();
scene.add(pad);
Island.launchPad(pad, false);
pad.scale.set(2, 1, 2);
pad.rotation.y = Math.PI / 2;
pad.position.set(sites.H.x - 2 * Island.PAD.z, 0, sites.H.z);
const drone = Island.makeDrone(scene);
drone.root.scale.setScalar(1.85);
const shadow = solid(
  scene,
  new T.CircleGeometry(0.32, 32),
  0x122627,
  0,
  0.075,
  0,
);
shadow.rotation.x = -Math.PI / 2;
shadow.material.transparent = true;
shadow.material.opacity = 0.37;
const parcel = box(scene, 0xffb63d, 0, 0, 0, 0.43, 0.34, 0.37);
box(parcel, 0xfff5d1, 0, 0.02, 0, 0.1, 0.35, 0.38);
box(parcel, 0xe06129, 0, 0.14, 0, 0.46, 0.06, 0.39);
function recipient(site, dx, dz, color) {
  const g = new T.Group();
  scene.add(g);
  g.position.set(site.x + dx, 0, site.z + dz);
  for (const i of [-1, 1]) {
    box(g, 0x173249, i * 0.13, 0.345, 0, 0.19, 0.69, 0.22);
    box(g, color, i * 0.31, 1, 0, 0.13, 0.51, 0.22);
  }
  box(g, color, 0, 0.98, 0, 0.48, 0.68, 0.33);
  solid(g, new T.SphereGeometry(0.225, 14, 10), 0xf5ba8d, 0, 1.51, 0);
  solid(g, new T.CylinderGeometry(0.23, 0.235, 0.15, 14), color, 0, 1.67, 0);
  box(g, color, 0, 1.61, 0.19, 0.43, 0.045, 0.21);
  g.lookAt(site.x, 0, site.z);
  return g;
}
const coach = recipient(sites.S, 1.65, 0, 0x20768b),
  guard = recipient(sites.G, 1.75, 0.22, 0x254c79);
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 1380 / innerWidth));
  renderer.setSize(innerWidth, innerHeight, false);
}
resize();
addEventListener("resize", resize);

function map(canvas, big) {
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    u = w / 138;
  const x = (a) => (a + 79) * u,
    z = (a) => (a + 67) * u;
  function rect(a, b, c, d, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x(a), z(b), c * u, d * u);
  }
  function circle(a, b, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x(a), z(b), r * u, 0, Math.PI * 2);
    ctx.fill();
  }
  function label(a, b, txt, size, col) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold " + size * u + "px system-ui,sans-serif";
    ctx.fillStyle = col;
    ctx.fillText(txt, x(a), z(b));
  }
  ctx.fillStyle = "#c3d5c8";
  ctx.fillRect(0, 0, w, h);
  rect(-69, -59, 118, 146, "#f5ebcd");
  const f = CAMPUS.field;
  for (const [r, c] of [
    [0, "#d9775f"],
    [7, "#5cb68c"],
  ]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(
      x(f.cx - f.hl + r),
      z(f.cz - f.hw + r),
      2 * (f.hl - r) * u,
      2 * (f.hw - r) * u,
      (f.hw - r) * u,
    );
    ctx.fill();
  }
  for (const q of f.zones) {
    rect(q.x - 6, f.cz - 11, 12, 22, "#e3efcd");
    rect(q.x - 5.55, f.cz - 10.55, 11.1, 21.1, "#539da1");
  }
  rect(-66, f.sprint.z0, 100, f.lane, "#d77b62");
  for (let i = 1; i < 5; i++)
    rect(-66, f.sprint.z0 + (i * f.lane) / 5, 100, 0.23, "#ffe7c2");
  for (const a of CAMPUS.wings) {
    rect(a.x0, a.z0, a.x1 - a.x0, a.z1 - a.z0, "#cfa56d");
    if (a.passage) rect(-35.18, a.z0, 10.36, 11, "#fff4dc");
    if (big) {
      const vertical = a.z1 - a.z0 > a.x1 - a.x0;
      const xx = vertical ? (a.x0 + a.x1) / 2 : 1,
        zz = (a.z0 + a.z1) / 2;
      if (vertical)
        Array.from(a.name).forEach((c, i) =>
          label(xx, zz + (i - 1) * 4.6, c, 4, "#523b22"),
        );
      else label(xx, zz, a.name, 4, "#523b22");
    }
  }
  for (let a = -63; a < 34; a += 9)
    if (a < -39 || a > -21) circle(a, 16.55, 5.61, "#579568");
  for (let a = -63; a < 36; a += 9)
    if (a < -39 || a > -21) circle(a, 83, 2, "#579568");
  rect(7, 42, 22, 18, "#81b275");
  rect(-42, 76, 24, 4, "#528578");
  rect(-26, 85, 7, 2, "#a18d7b");
  if (big) {
    label(-31, 51, "中庭", 4, "#37645c");
    label(18, 51, "教材園", 4, "#204637");
  }
  for (const [k, site] of Object.entries(sites)) {
    const { x: a, z: b } = site,
      active = site === delivery.target;
    circle(a, b, active ? 7.5 : 6.1, active ? "#ffcb46" : "white");
    circle(a, b, 5.5, site.color);
    label(a, b, k, 6, "white");
    if (big) {
      const dx = k === "G" ? 17 : k === "S" ? -16 : 0;
      const dz = k === "S" ? 0 : k === "G" ? 0 : -10;
      rect(a + dx - 11, b + dz - 3, 22, 6, site.color);
      label(a + dx, b + dz, site.name, 4, "white");
    }
  }
  const p = delivery.pos;
  if (range(p, sites.H) < 1 && screen) return;
  ctx.save();
  ctx.translate(x(p.x), Math.min(h - u * 4, z(p.z)));
  ctx.rotate(delivery.yaw);
  ctx.scale(u, u);
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(4, 4);
  ctx.lineTo(0, 2);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#182c45";
  ctx.fill();
  ctx.restore();
}
const lens = new FlightCamera(camera);
let screen = "order",
  keys = new Set(),
  pads = [
    [0, 0],
    [0, 0],
  ];
function clear() {
  keys.clear();
  pads = [
    [0, 0],
    [0, 0],
  ];
}
function panel(type) {
  clear();
  screen = type;
  $("cover").hidden = !type;
  if (!type) return;
  map($("atlas"), true);
  const end = delivery.outcome,
    totals = "累計 " + delivery.points + " 分　" + delivery.coins + " 金幣";
  const content = {
    order: [
      "操場第一單",
      "<b>校園餐車 → 司令台教練</b><br>從操場起飛，替教練送一份熱飯糰。<br><br>取餐後有 <em>90 秒</em> 保溫時間。<br>成功 +100 分、50 金幣，冷掉扣 30 分。",
      "接單看地圖",
    ],
    briefing: [
      "從黃色 H 起飛",
      "按 <em>V</em> 切換 H 定點與機頭第一人稱。<br><b>按 W 約半秒</b> 升空，放開後按 <b>↑</b> 前進。<br>剩 2 公尺時放開搖桿，自動對位 2 秒。<br><br>取餐後按 F 對準司令台，或改送警衛室。",
      "開始試飛",
    ],
    help: [
      "飛行說明",
      "左桿　W / S 升降，A / D 轉向<br>右桿　↑ ↓ 前後，← → 平移<br>V 切換 H 定點與機頭第一人稱<br>F 機頭朝目標　B 俯視　Q 地圖<br>R 回 H　G 改送　Esc 暫停<br>也能觸控雙桿或連接標準手把。<br><br>對準餐台、放開搖桿停 2 秒。<br>改送 G 要按 S 降落，停穩 1 秒。",
      "繼續飛行",
    ],
    map: [
      "校園地圖",
      "<b>目前目標　" +
        delivery.target.name +
        "</b><br>深色箭頭是機頭方向。<br><br>H　操場起飛台<br>A　餐車取熱飯糰<br>S　司令台前懸停<br>G　警衛室旁降落",
      "繼續飛行",
    ],
    result: [
      end === "success" ? "送達成功！" : "飯糰冷掉了",
      end === "success"
        ? (delivery.guard ? "警衛已代收。" : "教練已收到熱飯糰。") +
          "<br><em>+100 分　+50 金幣</em><br><br>" +
          totals
        : "這張單沒有收入。下次試試俯視對準。<br><em>−30 分　0 金幣</em><br><br>" +
          totals,
      "再接一單",
    ],
  }[type];
  $("heading").textContent = content[0];
  $("copy").innerHTML = content[1];
  $("primary").textContent = content[2];
  $("primary").hidden = false;
  $("secondary").hidden = !(type === "map" && delivery.phase === "carry");
  $("secondary").textContent = delivery.guard ? "改送司令台" : "改送警衛室";
}
$("primary").onclick = () => {
  if (screen === "result") {
    delivery.reset();
    lens.overhead = false;
    panel("order");
  } else panel(screen === "order" ? "briefing" : "");
};
$("secondary").onclick = () => {
  delivery.toggle();
  panel("map");
};
$("switch").onclick = () => delivery.toggle();
$("home").onclick = () => {
  if (delivery.phase !== "receipt") delivery.home();
};
$("help").onclick = () => panel("help");
$("mini").onclick = () => panel("map");
$("aim").onclick = () => delivery.faceTarget();
$("view").onclick = () => lens.toggle();
$("ground").onclick = () => lens.toggle("ground");
$("fpv").onclick = () => lens.toggle("fpv");
$("down").onclick = () => {
  lens.overhead = !lens.overhead;
};
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (screen) {
    if (["help", "map"].includes(screen) && ["q", "escape", "h"].includes(k))
      panel("");
    else if (k === "enter") {
      e.preventDefault();
      $("primary").click();
    }
    return;
  }
  if (k.startsWith("arrow")) e.preventDefault();
  keys.add(k);
  const id = {
    f: "aim",
    v: "view",
    b: "down",
    h: "help",
    escape: "help",
    q: "mini",
    r: "home",
    g: "switch",
  }[k];
  if (id) $(id).click();
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => {
  clear();
  if (!screen) panel("help");
});
for (const [i, id] of ["left", "right"].entries()) {
  const stick = $(id);
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId);
    stick.onpointermove(e);
  };
  stick.onpointermove = (e) => {
    if (!stick.hasPointerCapture(e.pointerId)) return;
    const b = stick.getBoundingClientRect();
    pads[i] = [
      (e.clientX - b.left) / b.width - 0.5,
      (e.clientY - b.top) / b.height - 0.5,
    ].map((v) => clamp(v * 3, -1, 1));
  };
  stick.onlostpointercapture = () => (pads[i] = [0, 0]);
}
function controls() {
  const pad = Array.from(navigator.getGamepads?.() || []).find(
    (p) => p && p.mapping === "standard",
  );
  const axes = [
    ["a", "d"],
    ["w", "s"],
    ["arrowleft", "arrowright"],
    ["arrowup", "arrowdown"],
  ].map(([minus, plus], i) => {
    const n = pad?.axes[i] || 0;
    return (
      Number(keys.has(plus)) - Number(keys.has(minus)) ||
      pads[i >> 1][i % 2] ||
      (Math.abs(n) > 0.12 ? n : 0)
    );
  });
  for (const [i, name] of ["left", "right"].entries()) {
    const x = axes[i * 2],
      y = axes[i * 2 + 1],
      tip = $("preview-" + name);
    tip.setAttribute("transform", "translate(" + x * 25 + " " + y * 25 + ")");
    tip.classList.toggle("active", !!(x || y));
    const shaft = $("shaft-" + name);
    shaft.setAttribute("x2", x * 25);
    shaft.setAttribute("y2", y * 25);
    const dot = $(name).querySelector("i");
    dot.style.left = 50 + x * 27 + "%";
    dot.style.top = 50 + y * 27 + "%";
  }
  $("controller-source").textContent = keys.size
    ? "鍵盤"
    : pads.flat().some(Boolean)
      ? "觸控"
      : pad
        ? "手把"
        : "鍵盤";
  return { turn: axes[0], lift: -axes[1], right: axes[2], forward: -axes[3] };
}
function display() {
  const g = delivery,
    p = g.pos,
    goal = g.target,
    d = range(p, goal),
    isG = goal === sites.G;
  const carrying = g.phase === "carry",
    received = g.phase === "receipt";
  $("impact").classList.toggle("active", !screen && !received && g.blocked > 0);
  const yaw = g.yaw,
    front = new V(Math.sin(yaw), 0, -Math.cos(yaw));
  drone.root.position.copy(p);
  drone.root.rotation.y = -yaw;
  drone.animate(performance.now() / 1000, p.y > 0.33, true, true);
  shadow.position.set(p.x, 0.075, p.z);
  if (received) {
    parcel.position.set(goal.x, goal.y - 1, goal.z);
    if (isG) parcel.position.y = 0.22;
    parcel.position.lerp(
      (isG ? guard : coach).position.clone().add(new V(0, 1, 0)),
      clamp(1 - g.receipt, 0, 1),
    );
  } else if (carrying) parcel.position.copy(p).add(new V(0, -0.29, 0));
  else parcel.position.set(sites.A.x, 1.09, sites.A.z);
  parcel.visible = !g.outcome;
  const { bird, fpv, ground } = lens.update(g, screen === "order");
  drone.root.visible = !fpv && p.distanceTo(camera.position) > 0.43;
  if (fpv && carrying) parcel.visible = false;
  $("ground").setAttribute("aria-pressed", ground);
  $("fpv").setAttribute("aria-pressed", fpv);
  $("down").setAttribute("aria-pressed", bird);
  $("down").textContent = bird ? "返回 B" : "俯視 B";
  $("reticle").hidden = !fpv;
  const tracker = $("tracker"),
    distance = p.distanceTo(lens.eye);
  tracker.hidden = !ground || (distance < 8 && !lens.occluded);
  if (!tracker.hidden) {
    const at = p.clone().project(camera);
    tracker.style.left = ((at.x + 1) * innerWidth) / 2 + "px";
    tracker.style.top = ((1 - at.y) * innerHeight) / 2 + "px";
    tracker.classList.toggle("lost", lens.occluded);
    tracker.firstElementChild.textContent = lens.occluded
      ? "視線遮蔽 · V 看機頭"
      : "距 H " + Math.round(range(p, g.start || sites.H)) + " m";
  }
  const here = new V(goal.x, goal.y + 0.95, goal.z).project(camera);
  const dx = goal.x - p.x,
    dz = goal.z - p.z;
  const right = bird ? dx : dx * Math.cos(yaw) + dz * Math.sin(yaw),
    ahead = bird ? -dz : dx * front.x + dz * front.z;
  const arrow = "↑↗→↘↓↙←↖"[
    (Math.round((Math.atan2(right, ahead) * 4) / Math.PI) + 8) % 8
  ];
  const beacon = $("beacon"),
    visible =
      here.z < 1 &&
      here.z > -1 &&
      Math.abs(here.x) < 0.93 &&
      Math.abs(here.y) < 0.86;
  beacon.hidden = !visible || d < 1.4 || received;
  beacon.style.left =
    clamp(((here.x + 1) * innerWidth) / 2, 72, innerWidth - 72) + "px";
  beacon.style.top =
    clamp(
      Math.min(
        ((1 - here.y) * innerHeight) / 2,
        ground && Math.abs(here.x) < 0.27 ? innerHeight * 0.5 - 52 : Infinity,
      ),
      innerHeight < 500 ? 90 : 148,
      innerHeight - 105,
    ) + "px";
  beacon.style.background = goal.color;
  beacon.textContent = goal.name + " · " + d.toFixed(1) + " m";
  $("alt").textContent = "高度 " + p.y.toFixed(1) + " m";
  $("speed").textContent = g.velocity.length().toFixed(1) + " m/s";
  $("money").textContent = g.points + " 分 · " + g.coins + " 幣";
  $("target").textContent = received
    ? "交接確認中…"
    : (carrying ? "送往 " : "取餐 · ") +
      goal.name +
      "　" +
      (d < 1 ? "◎" : arrow) +
      " " +
      d.toFixed(1) +
      " m";
  const vertical = p.y - goal.y;
  $("tip").textContent = received
    ? isG
      ? "已停槳，警衛取餐中"
      : "教練取餐中"
    : g.blocked
      ? "前方有障礙，先退開再調整高度"
      : p.y < 0.43 && range(p, sites.H) < 1
        ? "按 W 或上推左桿起飛"
        : d > 2.45
          ? bird
            ? "箭頭指方向，前進仍以機頭為準"
            : "F 對準方向，剩 2 m 放開搖桿"
          : d > 1
            ? "放開右桿，自動對準中心"
            : isG
              ? p.y < 0.3
                ? "停穩 1 秒，自動停槳"
                : "按 S 或下拉左桿降落"
              : Math.abs(vertical) > 0.41
                ? vertical > 0
                  ? "下降 ↓ 靠近餐台"
                  : "上升 ↑ 靠近餐台"
                : "放開搖桿，懸停 2 秒";
  $("meter").firstElementChild.style.width =
    (100 * g.hold) / (isG ? 1 : 2) + "%";
  $("cargo").hidden = !carrying;
  $("heat").textContent = "熱飯糰  " + Math.ceil(g.remaining) + " 秒";
  $("switch").textContent = (isG ? "改送司令台" : "改送警衛室") + " G";
  map($("mini").firstElementChild, false);
  renderer.render(scene, camera);
}
let last = 0,
  drawn = "";
function animate(now) {
  const seconds = clamp((now - last) / 1000, 0, 0.25);
  last = now;
  if (!screen) {
    const input = controls(),
      n = Math.ceil(seconds * 90);
    for (let i = 0; i < n; i++) delivery.move(seconds / n, input);
    if (delivery.outcome) panel("result");
  }
  if (!screen || drawn !== screen) {
    display();
    drawn = screen;
  }
  requestAnimationFrame(animate);
}
panel("order");
requestAnimationFrame(animate);
