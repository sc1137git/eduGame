$("switch").onclick = () => delivery.toggle();
$("home").onclick = () => {
  if (delivery.phase !== "receipt") delivery.home();
};
$("help").onclick = () => panel("help");
$("mini").onclick = () => panel("map");
$("aim").onclick = () => delivery.faceTarget();
$("view").onclick = () => changeView();
$("ground").onclick = () => changeView("ground");
$("fpv").onclick = () => changeView("fpv");
$("down").onclick = () => {
  lens.overhead = !lens.overhead;
};
const keyName = (e) =>
  e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
addEventListener("keydown", (e) => {
  const k = keyName(e);
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat) {
    if (!screen) e.preventDefault();
    return;
  }
  if (screen) {
    if (["help", "map"].includes(screen) && ["q", "escape", "h"].includes(k)) panel("");
    else if (k === "enter") {
      e.preventDefault();
      const focused = document.activeElement;
      (focused.tagName === "BUTTON" &&
      focused.matches("#cover button") &&
      focused.matches(":focus-visible") &&
      focused.offsetWidth
        ? focused
        : $("primary")
      ).click();
    } else if (k === "v" && screen === "briefing") changeView();
    else if (k === "escape" && ["instructions", "briefing"].includes(screen)) panel("order");
    else if (k === "g" && screen === "map" && !$("secondary").hidden) $("secondary").click();
    else if (["order", "result"].includes(screen) && /^[0-9]$/.test(k))
      selectLevel(Number(k) || 10);
    return;
  }
  if (k.startsWith("arrow") || k === " ") e.preventDefault();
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
addEventListener("keyup", (e) => keys.delete(keyName(e)));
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
    pads[i] = [(e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5].map(
      (v) => clamp(v * 3, -1, 1),
    );
  };
  stick.onlostpointercapture = () => (pads[i] = [0, 0]);
}
function getPad() {
  try {
    return Array.from(navigator.getGamepads?.() || []).find((p) => p && p.mapping === "standard");
  } catch {
    return null;
  }
}
let lastButtons = [];
function padButtons(pad) {
  const active = pad?.buttons.map((b) => b.pressed) || [];
  const tapped = (n) => active[n] && !lastButtons[n];
  if (screen) {
    if (tapped(0)) $("primary").click();
    else if (tapped(1) && !$("secondary").hidden) $("secondary").click();
    else if (tapped(9) && ["map", "help"].includes(screen)) panel("");
    else if (screen === "order" && (tapped(14) || tapped(15)))
      selectLevel(clamp(delivery.order.level + (tapped(14) ? -1 : 1), 1, 10));
    else if (screen === "briefing" && tapped(3)) changeView();
  } else {
    for (const [i, name] of [
      [0, "aim"],
      [1, "down"],
      [2, "switch"],
      [3, "view"],
      [8, "mini"],
      [9, "help"],
    ])
      if (tapped(i)) $(name).click();
  }
  lastButtons = active;
}
function controls(pad = getPad()) {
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
function guidance(g, d, bird) {
  const delta = g.target.y - g.pos.y,
    isG = g.guard,
    high = g.pos.y >= 28;
  if (g.phase === "receipt")
    return isG ? "已停槳，警衛取餐中" : g.destination.person + "正在確認收餐";
  if (g.blocked) return "碰到障礙，先退開再調整高度";
  if (g.shake >= 70) return "快打翻了！放開搖桿，讓餐點穩定";
  if (g.pos.y < g.start.y + 0.11 && range(g.pos, g.start) < 1) return "按 W 或上推左桿起飛";
  if (d > 2.45) {
    if (!bird && lens.mode === "ground" && lens.occluded) return "視線受阻，按 V 切換機頭視角";
    if (d > 38 && g.order.level >= 3 && !high) return "可升到 30 m 越過屋頂，按 F 對準";
    if (d < 13 && Math.abs(delta) > 6) return "剩 2 m 放開右桿，按 B 俯視落點";
    if (bird)
      return lens.mode === "fpv" ? "機腹俯視，畫面上方是機頭" : "地圖朝上，前進仍以機頭為準";
    return "按 F 對準，剩 2 m 放開右桿";
  }
  if (d > 1) return "放開右桿，自動對準中心";
  if (isG) return g.pos.y < 0.3 ? "停穩 1 秒，自動停槳" : "按 S 或下拉左桿降落";
  if (Math.abs(delta) > 0.4)
    return (delta > 0 ? "W 上升 " : "S 下降 ") + Math.abs(delta).toFixed(1) + " m，接近後放開";
  return g.phase === "pickup" ? "放開搖桿，懸停 2 秒取餐" : "放開搖桿，懸停 2 秒交餐";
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
  pad.position.set(g.start.x - 2 * Island.PAD.z, g.start.base, g.start.z);
  drone.root.position.copy(p);
  const pitch = -0.018 * g.velocity.dot(front);
  const bank = -0.016 * (g.velocity.x * Math.cos(yaw) + g.velocity.z * Math.sin(yaw));
  drone.root.rotation.set(pitch, -yaw, bank, "YXZ");
  drone.animate(
    performance.now() / 1000,
    p.y > 0.33 && p.distanceTo(new V(g.start.x, g.start.y, g.start.z)) > 0.04,
    true,
    true,
  );
  const floor = p.z > 37 && p.z < 65 && p.x > -48 && p.x < 36 ? 0.86 : 0;
  shadow.position.set(p.x, floor + 0.075, p.z);
  shadow.scale.setScalar(1 + Math.min(0.76, p.y * 0.048));
  shadow.material.opacity = clamp(0.4 - p.y * 0.015, 0.08, 0.4);
  meal.show(g);
  landingCue(g);
  if (received) {
    parcel.position.set(goal.x + (isG ? 0.46 : 0), isG ? 0.22 : goal.base + 1.09, goal.z);
    parcel.position.lerp(
      recipients
        .get(goal)
        .position.clone()
        .add(new V(0, 1, 0)),
      clamp(1 - g.receipt, 0, 1),
    );
  } else if (carrying) {
    const lower = clamp((0.62 - p.y) / 0.37, 0, 1);
    parcel.position.set(p.x + 0.46 * lower, Math.max(0.2, p.y - 0.32), p.z);
  } else parcel.position.set(g.order.shop.x, g.order.shop.base + 1.09, g.order.shop.z);
  parcel.visible = !g.outcome;
  const { bird, fpv, ground } = lens.update(g, screen === "order");
  drone.root.visible = !fpv && p.distanceTo(camera.position) > 0.43;
  if (fpv && carrying) parcel.visible = false;
  cradle.visible = carrying && !fpv && p.y > 0.56;
  cradle.position.copy(p);
  cradle.rotation.y = -yaw;
  parcel.scale.setScalar(carrying ? 0.8 : 1);
  parcel.rotation.y = carrying ? -yaw : 0;
  $("ground").setAttribute("aria-pressed", !fpv);
  $("fpv").setAttribute("aria-pressed", fpv);
  $("down").setAttribute("aria-pressed", bird);
  $("down").textContent = bird ? "返回 B" : "俯視 B";
  $("reticle").hidden = !fpv;
  $("reticle").classList.toggle("nadir", fpv && bird);
  shadow.visible = !(bird && fpv);
  if (bird && fpv && isG && p.y < 0.7) parcel.visible = false;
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
  const dx = goal.x - p.x,
    dz = goal.z - p.z;
  const right = dx * Math.cos(yaw) + dz * Math.sin(yaw),
    ahead = dx * front.x + dz * front.z;
  const arrow = "↑↗→↘↓↙←↖"[(Math.round((Math.atan2(right, ahead) * 4) / Math.PI) + 8) % 8];
  const marker = new V(goal.x, goal.base + (bird ? 0.06 : 1.55), goal.z).project(camera);
  const beacon = $("beacon");
  beacon.hidden =
    received ||
    d < 1.35 ||
    Math.abs(marker.z) > 1 ||
    Math.abs(marker.x) > 0.94 ||
    Math.abs(marker.y) > 0.88 ||
    (ground && lens.occluded);
  if (!beacon.hidden) {
    const w = innerWidth,
      h = innerHeight;
    let left = clamp(((marker.x + 1) * w) / 2, 82, w - 82);
    let top = clamp(((1 - marker.y) * h) / 2 - 8, h < 510 ? 106 : 150, h - 120);
    if (ground && Math.abs(marker.x) < 0.33) top = Math.min(top, h / 2 - 50);
    // Float clear of the map, the Mode 2 transmitter and the lens selector.
    if (top < (w < 600 ? 236 : 339)) {
      if (w >= 960 && h >= 600) left = Math.max(left, 295);
      left = Math.min(left, w - (w < 600 ? 188 : Math.min(w * 0.16, 205) + 102));
    }
    if (h < 500 && top < 119) top = 119;
    if (w > 780 && h > 550 && Math.abs(left - w / 2) < 212) top = Math.max(top, 168);
    if (w < 590) left = clamp(left, 81, w - 81);
    beacon.style.left = left + "px";
    beacon.style.top = top + "px";
    beacon.style.background = goal.color;
    beacon.textContent = goal.name + " · " + d.toFixed(1) + " m";
  }
  $("alt").textContent = "高度 " + p.y.toFixed(1) + " m";
  $("speed").textContent = g.velocity.length().toFixed(1) + " m/s";
  $("money").textContent = g.points + " 分 · " + g.coins + " 幣";
  $("guide").textContent = received
    ? "交接確認"
    : (carrying ? "送餐" : "取餐") + "  /  目標高度 " + goal.y.toFixed(1) + " m";
  $("target").textContent = received
    ? goal.person + "取餐中"
    : goal.name + "　" + (d < 1 ? "◎" : arrow) + " " + d.toFixed(1) + " m";
  $("tip").textContent = guidance(g, d, bird);
  if (g.hold > 0)
    $("guide").textContent =
      (isG ? "降落" : carrying ? "交餐" : "取餐") +
      "中　" +
      Math.max(0, (isG ? 1 : 2) - g.hold).toFixed(1) +
      " 秒";
  $("meter").firstElementChild.style.width = (100 * g.hold) / (isG ? 1 : 2) + "%";
  $("cargo").hidden = !carrying;
  if (carrying) {
    $("heat").textContent =
      g.order.dish + (g.order.seconds ? "  " + Math.ceil(g.remaining) + " 秒" : "");
    $("heat").classList.toggle("warning", !!g.order.seconds && g.remaining <= 15);
    $("liquid").hidden = !g.order.liquid;
    $("sway").textContent = "搖晃 " + Math.floor(g.shake) + "%";
    $("liquid").lastElementChild.firstElementChild.style.width = g.shake + "%";
    $("liquid").classList.toggle("warning", g.shake >= 70);
    $("switch").hidden = !g.order.allowGuard;
    $("switch").textContent = switchTitle(g) + " G";
  }
  map($("mini").firstElementChild, false);
  sky.position.copy(camera.position);
  prepareScene(camera, quality < 0.8);
  renderer.render(scene, camera);
}
let last = 0,
  drawn = "";
addEventListener("resize", () => {
  drawn = "";
});
function animate(now) {
  const seconds = clamp((now - last) / 1000, 0, 0.25);
  last = now;
  adaptQuality(seconds);
  const gamepad = getPad();
  padButtons(gamepad);
  if (!screen) {
    const input = controls(gamepad),
      n = Math.ceil(seconds * 90);
    for (let i = 0; i < n; i++) delivery.move(seconds / n, input);
    if (delivery.outcome) {
      logbook.record();
      panel("result");
    }
  }
  if (!screen || drawn !== screen) {
    display();
    drawn = screen;
  }
  requestAnimationFrame(animate);
}
panel("order");
requestAnimationFrame(animate);
