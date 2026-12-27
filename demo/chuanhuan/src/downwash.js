// 用遊戲本身的定高、阻力與下洗計算固定一秒。每次比較只改變水平距離。
import { DT, BALL_R, makeDrone, stepDrone, emptyInput, updateDownwash } from './sim.js';

const START = 1.5, UPPER = 1.95, steps = Math.round(1 / DT);
export function trial(offsetCm) {
  const upper = makeDrone(0, 0, 0), lower = makeDrone(3, 1, 0);
  upper.y = UPPER;
  lower.y = START;
  lower.x = offsetCm / 100;
  const drones = [upper, lower], input = emptyInput(), cfg = { goals: [false, false] };
  const positions = [START];
  for (let i = 0; i < steps; i++) {
    updateDownwash(drones);
    for (const d of drones) stepDrone(d, input, cfg, DT);
    positions.push(lower.y);
  }
  return positions;
}

export function mountDownwash(root) {
  const el = id => root.querySelector('#' + id);
  const demo = el('washLab');
  const options = [...demo.querySelectorAll('[data-cm]')];
  const clock = el('washTime'), run = el('washPlay');
  let offset, heights, frame, start, request;
  function stop() {
    if (request) cancelAnimationFrame(request);
    request = 0;
    run.textContent = frame === steps ? '再看一次' : frame ? '繼續觀察' : '觀察 1 秒';
  }
  function draw(n) {
    frame = n;
    clock.value = n;
    const height = heights[n];
    const drop = Math.round((START - height) * 100);
    el('washLower').setAttribute('transform', 'translate(' + (85 + offset * 3) + ' ' + (48 + (UPPER - height) * 300) + ')');
    el('washHeight').textContent = height.toFixed(2) + ' 公尺';
    el('washDrop').textContent = drop ? '下降 ' + drop + ' 公分' : '高度不變';
    el('washElapsed').textContent = (frame * DT).toFixed(2) + ' 秒';
    clock.setAttribute('aria-valuetext', el('washElapsed').textContent);
    const message = n === steps
      ? (drop ? '下洗氣流把藍球往下壓。換個位置，看看下降多少。' : '藍球避開了這股下洗氣流。這次能保持高度。')
      : '兩台都自動定高。猜猜看，藍球會不會往下掉？';
    if (el('washResult').textContent !== message) el('washResult').textContent = message;
  }
  function select(cm) {
    offset = cm;
    heights = trial(cm);
    options.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.cm === cm)));
    draw(0);
    stop();
  }
  function animate(now) {
    if (!demo.open) return stop();
    draw(Math.min(steps, Math.max(0, Math.floor((now - start) / (1000 * DT)))));
    if (frame === steps) return stop();
    request = requestAnimationFrame(animate);
  }
  const size = 2 * BALL_R * 300 / 0.95; // #ball 的球籠外緣佔 viewBox 的 95%。
  el('washScene').innerHTML = `<svg viewBox="0 0 495 344" role="img" aria-label="紅球在上方，藍球的起點高 1.50 公尺，虛線代表下洗氣流方向。">
    <rect width="495" height="344" fill="#0a1e2e" rx="16"/>
    <path d="M18 183H232" fill="none" stroke="#89aebb" stroke-dasharray="5 4" stroke-width="2"/>
    <g stroke="#9cdbfa" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      ${[53, 85, 117].map(x => `<path d="M${x} 90v120" stroke-dasharray="5 7"/><path d="M${x - 6} 132l6 8 6-8"/>`).join('')}
    </g>
    <use href="#ball" color="#ff705c" x="${85 - size / 2}" y="${48 - size / 2}" width="${size}" height="${size}"/>
    <g id="washLower"><use href="#ball" color="#66baff" x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}"/></g>
    <g fill="#f0f7fb" font-weight="700"><text x="246" y="44" font-size="21" fill="#ff998b">紅球高度</text>
      <text x="246" y="84" font-size="31">${UPPER.toFixed(2)} 公尺</text>
      <text x="246" y="144" font-size="21" fill="#8ccfff">藍球高度</text>
      <text x="246" y="185" font-size="31" id="washHeight"></text>
      <text x="246" y="245" font-size="29" fill="#ffda69" id="washDrop"></text>
      <text x="246" y="303" font-size="21" fill="#b6d2e5">起點 1.50 公尺</text>
    </g></svg>`;
  el('sciWash').onclick = () => { select(0); demo.showModal(); };
  el('washClose').onclick = () => demo.close();
  demo.onclose = () => { if (!demo.open) stop(); };
  for (const b of options) b.onclick = () => select(+b.dataset.cm);
  clock.max = steps;
  clock.oninput = () => { draw(+clock.value); stop(); };
  run.onclick = () => {
    if (request) return stop();
    if (frame === steps) draw(0);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(steps); stop(); return; }
    start = performance.now() - frame * DT * 1000;
    run.textContent = '暫停';
    request = requestAnimationFrame(animate);
  };
}
