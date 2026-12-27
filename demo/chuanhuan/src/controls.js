import { drawPad, CARDS } from './flight-pad.js';
import frames from './controls/frames.json';

const $ = id => document.getElementById(id);
// /controls 是教室路由。靜態備課包的 /controls.html 使用同目錄的中文檔名。
if (/^https?:$/.test(location.protocol) && /^\/controls\/?$/.test(location.pathname)) $('movie').href = '/student.mp4';
$('print').onclick = () => window.print();
const panels = CARDS.map(([title, move, tip, lv, frame], i) => {
  const data = frames[i];
  const b = document.createElement('button');
  b.textContent = (i + 1) + '　' + title;
  b.onclick = () => select(i);
  $('steps').append(b);
  const group = document.createElement('article');
  group.innerHTML = `<h2><span>第 ${lv} 關</span>${title}</h2>
    <div class="card">
      <img width="1088" height="612" src="data:image/webp;base64,${data.image}" alt="第 ${lv} 關遊戲截圖，${data.metric}，${title}">
      <div class="pad"><strong>${move}</strong>${drawPad(data.axes, 'stick' + i)}
        <div class="legend"><span>左桿　升降與轉向</span><span>右桿　前後與橫移</span></div>
      </div>
    </div>
    <p><b>看一看</b>${tip}</p>`;
  $('cards').append(group);
  return { group, b };
});
let current = 0;
function select(i) {
  current = Math.max(0, Math.min(panels.length - 1, i));
  panels.forEach(({ group, b }, j) => {
    group.hidden = j !== current;
    b.setAttribute('aria-pressed', String(j === current));
  });
  $('n').textContent = (current + 1) + ' / ' + panels.length;
  $('back').disabled = current === 0;
  $('next').textContent = current === panels.length - 1 ? '回第一張 ↺' : current === 3 ? '加分挑戰 →' : '下一張 →';
  const here = panels[current].b;
  const strip = $('steps');
  strip.scrollLeft = Math.max(0, here.offsetLeft - strip.offsetLeft + (here.offsetWidth - strip.clientWidth) / 2);
}
$('back').onclick = () => select(current - 1);
$('next').onclick = () => select((current + 1) % panels.length);
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    select(current + (e.key === 'ArrowRight' ? 1 : -1));
    if ($('steps').contains(document.activeElement)) panels[current].b.focus({ preventScroll: true });
  }
});
function showHash() {
  const page = Number(location.hash.slice(1));
  select(Number.isInteger(page) && page > 0 && page <= panels.length ? page - 1 : 0);
}
window.addEventListener('hashchange', showHash);
showHash();
