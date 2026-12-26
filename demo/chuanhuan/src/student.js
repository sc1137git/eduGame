import { LESSONS } from './learn.js';

const $ = id => document.getElementById(id);
const ARROWS = { up: '↑', down: '↓', forward: '↑', back: '↓', left: '←', right: '→' };
const WORDS = { up: '上升', down: '下降', forward: '前進', back: '後退', left: '左移', right: '右移' };
const LESSON_WORD = ['控高', '煞停', '進攻', '回場', '防守'];
const takeaway = [
  '輕推就能上升，放開就能保持高度。',
  '球機會滑行，想停在哪裡，就提前一點放開。',
  '從前面對準圓心，整顆穿過才得分。',
  '標準攻守得分後，三位隊員都要各自回到己方一次。',
  '站在自家球門前攔截。標準攻守時，停在環裡太久會犯規。',
];

function side(action, layout) {
  if (action === 'up' || action === 'down') return layout === 'us' ? '左' : '右';
  if (action === 'left' || action === 'right') return layout === 'easy' ? '左' : '右';
  return layout === 'us' ? '右' : '左';
}
export function keyLabel(action, source, layout) {
  if (action === 'release') return '放開';
  if (source === 'kb') return ({ up: 'W', down: 'S' })[action] || ARROWS[action];
  return side(action, layout) + (source === 'touch' ? '圓盤 ' : '搖桿 ') + ARROWS[action];
}

// 每張示意圖只畫該關會用到的移動路徑。參照球場的紅、藍方向。
function diagram(i) {
  const red = '#ff796e', blue = '#61baff', gold = '#ffd35a';
  const ball = (x, y, color) => `<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="2.5">
    <circle r="26" fill="#0a1926"/><ellipse rx="15" ry="26"/><ellipse rx="26" ry="11"/>
    <path d="m-18-18 36 36m0-36-36 36"/><rect x="-7" y="-4" width="14" height="8" rx="3" fill="${color}"/></g>`;
  const hoop = (x, y, color) => `<ellipse cx="${x}" cy="${y}" rx="27" ry="52" stroke="${color}" stroke-width="11"/>`;
  const arrow = d => `<path d="${d}" stroke="${gold}" stroke-width="4" stroke-dasharray="9 8" marker-end="url(#point)"/>`;
  const label = (x, y, t) => `<text x="${x}" y="${y}" fill="white" font-size="20" font-weight="700" text-anchor="middle">${t}</text>`;
  const aim = (x, y) => `<circle cx="${x}" cy="${y}" r="27" stroke="#4ee2c0" stroke-width="2" stroke-dasharray="4 4"/>`;
  const paths = [
    `<path d="M120 51H390M120 149H390" stroke="#adc6d4" stroke-dasharray="4 4"/>` + label(160, 40, '2 公尺') + ball(285, 148, red) + aim(285, 51) + arrow('M285 117V86'),
    '<path d="M260 14V185" stroke="white" stroke-width="3"/>' + ball(114, 100, red) + aim(260, 100) + arrow('M154 100H217') + label(317, 42, '中線'),
    ball(99, 53, red) + arrow('M99 90V118H314') + hoop(363, 118, blue) + arrow('M350 118H443') + label(237, 94, '對準圓心'),
    ball(82, 70, red) + hoop(382, 70, blue) + arrow('M119 70H449Q477 70 477 102V124Q477 155 441 155H159') + label(160, 49, '先得分') + label(245, 141, '再回家'),
    hoop(88, 92, red) + ball(185, 145, red) + ball(426, 65, blue) + arrow('M383 65H232') + aim(185, 65) + arrow('M185 112V100') + label(331, 124, '在環前攔截'),
  ];
  return `<svg viewBox="0 0 520 200" fill="none" aria-hidden="true">
    <defs><marker id="point" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0 5 2.5 0 5Z" fill="${gold}"/></marker></defs>
    <rect x="16" y="12" width="244" height="176" fill="${red}" opacity=".085"/>
    <rect x="260" y="12" width="244" height="176" fill="${blue}" opacity=".1"/>
    <path d="M16 12H504V188H16ZM260 12V188" stroke="#537081" stroke-width="2"/>
    <circle cx="260" cy="100" r="44" stroke="#537081"/>${paths[i]}</svg>`;
}

export function studentGuide({ store, name, classAlias = () => false, start, confirm, input, settings }) {
  let lv = 0, cleared = 0, lastInput = '';
  const key = () => (classAlias() ? 'class.' : 'missions.') + name();
  const temporary = new Map();
  function saveProgress(n) {
    if (!classAlias() && store.set(key(), n)) temporary.delete(key());
    else temporary.set(key(), n);
    progress();
  }
  const has = i => (cleared & (1 << i)) !== 0;
  const count = () => LESSONS.filter((_, i) => has(i)).length;
  function progress() {
    cleared = (temporary.get(key()) ?? (classAlias() ? 0 : Number(store.get(key(), 0)))) & ((1 << LESSONS.length) - 1);
    $('temporary').hidden = classAlias() || !temporary.has(key());
    $('progressNote').textContent = classAlias() ? '班級名單的進度只保留在這個分頁，結束課堂後會清除。' : temporary.has(key()) ? '目前只能在這個分頁保留進度。' :
      '不限時間，任何一關都能再練。依暱稱在這台裝置記錄進度。';
    $('learnHomeNote').textContent = cleared ? `已通過 ${count()} / ${LESSONS.length} 關` : '5 關，一步一步學飛';
  }
  function controls(force = false) {
    const current = input.source + settings.layout;
    if (!force && current === lastInput) return;
    lastInput = current;
    $('learnKeys').replaceChildren(...LESSONS[lv].actions.map(a => {
      const el = document.createElement('span'), k = document.createElement('kbd');
      k.textContent = keyLabel(a, input.source, settings.layout);
      el.append(k, WORDS[a]);
      return el;
    }));
  }
  function choose(i) {
    lv = i;
    const task = LESSONS[i];
    for (const b of $('learnList').children) b.setAttribute('aria-pressed', String(+b.dataset.level === i));
    $('learnName').textContent = task.name;
    $('learnGoal').textContent = task.goal;
    $('learnTip').textContent = task.tip;
    $('learnStart').textContent = (has(i) ? '再練' : '開始') + `第 ${i + 1} 關`;
    $('learnDiagram').innerHTML = diagram(i);
    controls(true);
  }
  function open(preferred) {
    progress();
    $('learnCount').textContent = `已通過 ${count()} / ${LESSONS.length} 關`;
    $('learnClear').disabled = !cleared;
    $('learnList').innerHTML = LESSONS.map((task, i) =>
      `<button data-level="${i}" class="${has(i) ? 'completed' : ''}"><b>${i + 1}</b><span>${task.name}</span><small>${has(i) ? '已通過' : LESSON_WORD[i]}</small></button>`).join('');
    choose(preferred ?? Math.max(0, LESSONS.findIndex((_, i) => !has(i))));
  }
  function finish(i, online) {
    lv = i;
    cleared |= 1 << lv;
    saveProgress(cleared);
    $('earnedCount').textContent = `新手任務　${count()} / ${LESSONS.length}`;
    $('earnedTitle').textContent = count() === LESSONS.length ? '五關全過了！' : LESSONS[i].name + '，成功！';
    $('earnedTip').textContent = takeaway[i];
    const next = nextTask();
    $('learnNext').textContent = next < 0 ? (online ? '前往教室比賽' : '挑戰自己比賽') : '下一關 · ' + LESSONS[next].name;
    $('learnNext').dataset.next = String(next);
  }
  function nextTask() {
    for (let n = 1; n <= LESSONS.length; n++) {
      const i = (lv + n) % LESSONS.length;
      if (!has(i)) return i;
    }
    return -1;
  }
  function hud(s, touch, view) {
    const g = s.meta.lesson, i = s.opt.lv, d = s.me();
    const setText = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
    setText('lessonTitle', `第 ${i + 1} 關　${LESSONS[i].name}`);
    setText('lessonMetric', i === 0 ? `高度 ${d.y.toFixed(1)} m` : i === 1 ? `離中線 ${Math.abs(d.z).toFixed(1)} m` : g.label);
    setText('lessonAction', keyLabel(g.action, input.source, settings.layout));
    setText('lessonHint', g.hint);
    $('lessonFill').style.transform = `scaleX(${g.progress})`;
    $('lessonTouch').hidden = !touch;
    const active = g.action === 'release' ? '' : side(g.action, settings.layout);
    for (const [id, hand] of [['tl', '左'], ['trr', '右']]) $(id).classList.toggle('guideStick', active === hand);
    setText('leftHelp', active === '左' ? ARROWS[g.action] : '');
    setText('rightHelp', active === '右' ? ARROWS[g.action] : '');
    const { x, y, z } = g.target, pos = view.project(x, y, z);
    const target = $('lessonTarget');
    target.hidden = g.done || pos.behind || !Number.isFinite(pos.x + pos.y) || Math.abs(pos.x) > 0.92 || Math.abs(pos.y) > 0.86;
    if (!target.hidden) {
      target.style.left = (pos.x + 1) * 50 + '%';
      target.style.top = (1 - pos.y) * 50 + '%';
      setText('targetName', g.label);
    }
    const marker = $('lessonMe');
    marker.hidden = i !== 0 && i !== 1 && i !== 4 && !(i === 3 && g.stage);
    if (!marker.hidden) {
      const p = view.project(d.x, d.y, d.z), edge = view.project(d.x + 0.2, d.y, d.z);
      marker.style.left = (p.x + 1) * 50 + '%';
      marker.style.top = (1 - p.y) * 50 + '%';
      marker.style.width = Math.max(30, Math.hypot((p.x - edge.x) * innerWidth, (p.y - edge.y) * innerHeight) + 8) + 'px';
    }
    view.board('', '', '第 ' + (i + 1) + ' 關');
  }
  $('learnList').onclick = e => {
    const b = e.target.closest('[data-level]');
    if (b) choose(+b.dataset.level);
  };
  $('learnClear').onclick = () => confirm('清除新手任務進度？', classAlias() ? '只清除這個分頁上目前座號或姓名的五關紀錄。' : '只清除這台裝置上目前暱稱的五關紀錄。', '清除我的進度', () => {
    saveProgress(0);
    open();
  });
  $('learnStart').onclick = () => start(lv);
  progress();
  function clearClassProgress() {
    for (const k of temporary.keys()) if (k.startsWith('class.')) temporary.delete(k);
  }
  return { open, hud, controls, progress, finish, clearClassProgress };
}
