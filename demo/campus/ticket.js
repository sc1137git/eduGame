const lens = new FlightCamera(camera);
const logbook = new FlightLog(
  delivery,
  (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })(),
);
lens.toggle(logbook.mode);
let screen = "order",
  keys = new Set(),
  pads = [
    [0, 0],
    [0, 0],
  ];
const two = (n) => String(n).padStart(2, "0");
const levelTitle = (g) =>
  "第 " + two(g.order.level) + " 關" + (g.order.level === 10 ? " ・ " + (g.index - 8) + "/2" : "");
const switchTitle = (g) => (g.guard ? "改送" + g.order.drop.name : "改送警衛室");
function clear() {
  keys.clear();
  pads = [
    [0, 0],
    [0, 0],
  ];
}
function changeView(mode) {
  lens.toggle(mode);
  logbook.mode = lens.mode;
  if (!delivery.outcome) logbook.save();
  $("choose-ground").setAttribute("aria-pressed", lens.mode === "ground");
  $("choose-fpv").setAttribute("aria-pressed", lens.mode === "fpv");
}
function showMap() {
  map($("atlas"), true);
  $("scale").textContent = ["任務範圍", "全區街圖", "機身附近"][mapScale] + "　⇄";
}
function selectLevel(n) {
  mapScale = 0;
  logbook.choose(n);
  lens.overhead = false;
  panel("order");
}
function renderLevels() {
  const n = logbook.cleared.size;
  $("level-summary").innerHTML =
    "<b>選擇關卡</b><span>已通關 " +
    n +
    " / 10" +
    (logbook.canSave ? "" : " · 本頁暫存") +
    "</span>";
  const buttons = [];
  for (let i = 1; i <= 10; i++) {
    const button = document.createElement("button");
    button.textContent = two(i);
    button.classList.toggle("done", logbook.cleared.has(i));
    button.setAttribute("aria-current", delivery.order.level === i ? "step" : "false");
    button.title =
      "第 " +
      i +
      " 關　" +
      orders[i - 1].title +
      (i === 10 && logbook.checkpoint ? "（接續第二單）" : "");
    button.setAttribute("aria-label", button.title);
    button.onclick = () => selectLevel(i);
    buttons.push(button);
  }
  $("level-list").replaceChildren(...buttons);
}
function panel(type) {
  clear();
  if (screen !== type) mapScale = 0;
  screen = type;
  $("cover").hidden = !type;
  document.body.classList.toggle("menu", !!type);
  if (!type) {
    document.activeElement?.blur();
    return;
  }
  $("cover").dataset.panel = type;
  const g = delivery,
    o = g.order,
    dest = g.destination,
    first = type === "order",
    briefing = type === "briefing",
    bigMap = type === "map",
    result = type === "result",
    success = g.outcome === "success",
    all = logbook.cleared.size === 10;
  $("level").textContent =
    "LV " + two(o.level) + (o.level === 10 ? " · " + (g.index - 8) + "/2" : "");
  $("eyebrow").textContent = "中正空運隊　/　" + levelTitle(g);
  $("levels").hidden = !(first || result);
  if (first || result) renderLevels();
  $("ticket").hidden = !first;
  $("preflight").hidden = !briefing;
  $("choose-ground").setAttribute("aria-pressed", lens.mode === "ground");
  $("choose-fpv").setAttribute("aria-pressed", lens.mode === "fpv");
  const ctx = $("dish").getContext("2d");
  ctx.clearRect(0, 0, 160, 160);
  mealIcon(ctx, o.shop.code, 80, 80, 148);
  $("meal").textContent = o.dish;
  $("risk").textContent = [o.seconds ? "保溫 " + o.seconds + " 秒" : "", o.liquid ? "防灑" : ""]
    .filter(Boolean)
    .join(" ＋ ");
  $("route").hidden = !(first || bigMap || briefing);
  $("route").innerHTML = [o.shop, dest]
    .map(
      (s, i) =>
        '<div><span style="background:' +
        s.color +
        '">' +
        s.code +
        "</span><b>" +
        s.name +
        "</b><small>" +
        (i ? s.person + "收餐" : "取餐") +
        " · " +
        s.y.toFixed(1) +
        " m</small></div>",
    )
    .join("");
  let title,
    copy,
    action,
    other = "";
  if (first) {
    title = o.title;
    copy = "<b>" + o.skill + "</b>　" + o.hint;
    if (o.level === 1) copy += "<br>確認收餐 +100 分，冷掉 −30 分且沒有收入。";
    if (o.liquid) copy += "<br>急轉或急煞會搖晃，打翻扣 30 分，這單沒有收入。";
    if (g.index === 10) copy += "<br><em>第一單已完成，這次從第二單開始。</em>";
    action = "接單看地圖";
    other = "操作說明";
  } else if (briefing) {
    title = o.level === 2 ? "教材園起飛" : "從黃色 H 起飛";
    const routeTip =
      o.level < 3
        ? "按 W 約半秒升空，按 ↑ 朝取餐台前進。"
        : "建議先升到 <em>30 m</em> 越過屋頂，抵達後按 S 下降。可自由選擇路線。";
    copy =
      routeTip +
      "<br><b>F</b> 轉向目標，剩 2 m 放開右桿。<br>在指定高度停穩 2 秒。<b>V</b> 隨時切換視角。";
    if (o.allowGuard) copy += "<br>取餐後可按 G 改送警衛室。";
    action = "開始試飛";
    other = "返回選關";
  } else if (type === "help" || type === "instructions") {
    title = "飛行說明";
    copy =
      "左桿　<b>W / S</b> 升降　<b>A / D</b> 轉向<br>右桿　<b>↑ ↓</b> 前後　<b>← →</b> 平移<br><b>V</b> 切換 H 定點與機頭第一人稱<br><b>B</b> 俯視落點　<b>F</b> 對準　<b>Q</b> 地圖<br><b>R</b> 回起點　<b>Esc</b> 暫停　<b>G</b> 改送<br><br>對準餐台，在目標高度停穩 2 秒。選警衛室須降落停穩 1 秒。取餐後才倒數，冷掉或打翻扣 30 分，該單沒有收入。";
    action = type === "instructions" ? "返回選關" : "繼續飛行";
    if (type === "help" && g.phase !== "receipt") other = "返回選關";
  } else if (bigMap) {
    title = "外送地圖";
    copy =
      "目前目標　<em>" +
      g.target.name +
      " · " +
      range(g.pos, g.target).toFixed(1) +
      " m</em><br>深色箭頭代表機頭。虛線指示方向，可直飛或繞過建築。點地圖切換範圍。";
    if (g.phase === "carry" && o.allowGuard) other = switchTitle(g);
    action = "繼續飛行";
  } else if (result) {
    title = success
      ? g.index === 9
        ? "第一單送達"
        : all
          ? "十關全數完成！"
          : "送達成功！"
      : g.outcome === "cold"
        ? "餐點冷掉了"
        : o.shop === sites.F
          ? "熱湯灑出來了"
          : "飲料打翻了";
    const info = success
      ? dest.person + "已在" + dest.name + "收餐。"
      : g.outcome === "cold"
        ? "保溫時間用完了。取餐前可先規劃回程。"
        : "下次轉向前先減速，搖晃時鬆開搖桿。";
    copy =
      info +
      '<br><em class="result-pay">' +
      (success ? "+100 分　+50 金幣" : "−30 分　0 金幣") +
      "</em><br>累計 " +
      g.points +
      " 分　" +
      g.coins +
      " 金幣";
    if (g.index === 10 && !success) copy += "<br>保留第一單成果，只需重接第二單。";
    if (g.index === 10 && success) copy += "<br>兩單都已送達。";
    action = !success
      ? "重接這一單"
      : g.index === 9
        ? "接第二單"
        : g.index === 10
          ? all
            ? "從第一關再玩"
            : "挑戰未過關卡"
          : "下一關　→";
    if (success && g.index !== 9) other = "再玩本關";
  }
  $("heading").textContent = title;
  $("copy").innerHTML = copy;
  $("primary").textContent = action;
  $("primary").hidden = false;
  $("secondary").hidden = !other;
  $("secondary").textContent = other;
  showMap();
  $("cover").scrollTop = 0;
}
$("primary").onclick = () => {
  if (screen === "result") {
    delivery.reset(logbook.nextIndex);
    lens.overhead = false;
    panel("order");
  } else if (screen === "order") panel("briefing");
  else if (screen === "instructions") panel("order");
  else panel("");
};
$("secondary").onclick = () => {
  if (screen === "order") panel("instructions");
  else if (screen === "map") {
    delivery.toggle();
    panel("map");
  } else if (screen === "briefing") panel("order");
  else selectLevel(delivery.order.level);
};
$("choose-ground").onclick = () => changeView("ground");
$("choose-fpv").onclick = () => changeView("fpv");
$("scale").onclick = () => {
  mapScale = (mapScale + 1) % 3;
  showMap();
};
$("atlas").onclick = () => $("scale").click();
