import { printSheet, worksheet, teamCards, advancedSheet } from './lesson-print.js';
import { mountDownwash } from './downwash.js';
import { mountScience } from './flight-science.js';
import { mountSafety } from './flight-safety.js';
import { mountLeague } from './round-robin.js';
import { PEN_LIMIT, GOLDEN_SECONDS, SHOOTOUT_LIMIT } from './sim.js';

const $ = id => document.getElementById(id);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const online = /^https?:$/.test(location.protocol) && /^\/teacher\/?$/.test(location.pathname);
const game = online ? '/' : 'index.html';
for (const link of document.querySelectorAll('[data-page]')) {
  const page = link.dataset.page;
  link.href = page === 'game' ? game : game + '#' + page;
  if (link.target === '_blank') link.title = '另開遊戲分頁';
}
$('openControls').href = online ? '/controls' : 'controls.html';
if (online) {
  $('introMovie').href = '/intro.mp4';
  $('leagueMovie').href = '/league.mp4';
  $('advancedMovie').href = '/advanced.mp4';
}
$('online').hidden = !online;
$('offline').hidden = online;
if (online) $('host').href = 'http://localhost' + (location.port ? ':' + location.port : '') + '/host';
else $('scoreboard').removeAttribute('href');
$('print').onclick = () => window.print();
$('printMission').onclick = () => printSheet(worksheet);
$('printTeams').onclick = () => printSheet(teamCards);
$('printAdvanced').onclick = () => printSheet(advancedSheet);

const movie = $('movie');
// 前兩關用獨立短片，讓快轉、重播與全螢幕播放都停在第一堂的範圍。
let guideTime = 0;
function playFrom(seconds) {
  movie.currentTime = seconds;
  movie.play().catch(() => { /* 行動瀏覽器可以再按播放鍵 */ });
}
function showMovie(firstOnly) {
  const title = firstOnly ? '前兩關手把示範　57 秒' : '操作影片';
  const src = firstOnly ? (online ? '/first-flight.mp4' : '第一堂試飛.mp4') : 'tutorial.mp4';
  $('movieError').hidden = true;
  $('chapters').hidden = firstOnly;
  $('tutorialTitle').textContent = title;
  movie.setAttribute('aria-label', title + '，含華語旁白與繁體中文字幕');
  if (movie.getAttribute('src') !== src || movie.error) movie.src = src;
  $('tutorial').showModal();
  playFrom(firstOnly ? 0 : guideTime);
}
$('watchGuide').onclick = () => showMovie(false);
$('showPadMovie').onclick = () => showMovie(true);
$('closeGuide').onclick = () => $('tutorial').close();
$('tutorial').onclose = () => {
  movie.pause();
  if (!$('chapters').hidden) guideTime = movie.ended ? 0 : movie.currentTime;
};
$('chapters').onclick = e => {
  const chapter = e.target.closest('button');
  if (chapter) playFrom(Number(chapter.dataset.time));
};
movie.onerror = () => { $('movieError').hidden = false; };

// 研習計時只影響這一頁。投影和教案共享同一段與倒數。
mountScience($('science'));
mountDownwash($('science'));
mountSafety($('safety'));
mountLeague($('league'));
const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
function followLesson(tab) {
  const target = tab.getAttribute('aria-controls');
  let index = plan.findIndex(p => p.target === target);
  if (target === 'science' && !$('science').querySelector('[data-step="0"][aria-pressed="true"]')) index = 1;
  $('lessonRoute').hidden = index < 0;
  if (index < 0) return;
  if (phase !== index) setPhase(index);
  $('routeHint').textContent = (phase + 1) + ' / ' + plan.length + '　' + plan[phase].title;
  $('routeNext').textContent = plan[phase + 1] ? plan[phase + 1].title + ' →' : '回顧與收隊 →';
}
$('science').addEventListener('click', () => {
  if (!$('science').hidden) followLesson($('tab-science'));
});
$('routeNext').onclick = () => {
  if (phase === plan.length - 1) {
    $('tab-plan').click();
    $('phase-body').querySelector('details').open = true;
  } else {
    setPhase(phase + 1);
    $('phase-action').click();
  }
};
$('routeStart').onclick = () => $('start').click();
function selectTab(tab, focus = false) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  followLesson(tab);
  if (focus) tab.focus({ preventScroll: true });
}
tabs.forEach((t, i) => {
  t.onclick = () => {
    selectTab(t);
    $('work').scrollIntoView();
  };
  t.onkeydown = e => {
    const idx = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (idx == null) return;
    e.preventDefault();
    selectTab(tabs[(idx + tabs.length) % tabs.length], true);
  };
});

$('showPlan').onclick = $('routePlan').onclick = () => $('tab-plan').click();
$('showScience').onclick = () => { setPhase(0); $('phase-action').click(); };

// 各段使用原生按鈕，鍵盤、觸控都可以切換。
function chooser(id, items, select, current) {
  const root = $(id);
  const buttons = items.map((item, i) => {
    const b = document.createElement('button');
    b.innerHTML = id === 'phases'
      ? `<span class="dot"></span><span class="range">${span(i)}</span><span>${item.title}</span>${icon('chevron')}`
      : `<span class="index">${String(i + 1).padStart(2, '0')}</span><span>${item.title}</span>${icon('chevron')}`;
    b.onclick = () => select(i);
    root.append(b);
    return b;
  });
  return i => {
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    $(current).textContent = items[i].heading || items[i].title;
  };
}

const plan = [
  {
    end: 6, title: '認識四軸', heading: '球形護籠裡有什麼？',
    say: '先不用拿手把。找找看，哪兩支螺旋槳轉的方向一樣？',
    steps: ['主控先按「第一堂課」，再投影「看旋翼」。請孩子數馬達，分辨一支螺旋槳和兩片槳葉。', '舉手猜甲跟哪一支同向，再揭曉。兩手食指朝相反方向繞圈，模仿相鄰的槳。'],
    ask: '為什麼要讓兩對槳反方向轉？',
    reply: '馬達帶動槳，槳也會讓機身有反方向扭轉的趨勢。懸停時兩對槳的扭轉效果可以互相抵消。',
    target: 'science', step: 0, action: '投影四軸，請全班猜',
    print: '數四個馬達、四支螺旋槳。圖中對角同向，相鄰反向，懸停時扭轉效果互相抵消。'
  },
  {
    end: 14, title: '推力與重力', heading: '向下吹風，怎麼往上飛？',
    say: '一手比出空氣往哪裡跑，另一手比出球機受到的推力。',
    steps: ['依序看「氣流、懸停、前傾」。先猜再比較箭頭。槳把空氣往下推，空氣把槳往上推。', '改變各馬達轉速能讓機身傾斜。向前傾，推力有一部分朝前。要保持高度，還要補足向上的力。'],
    ask: '兩個力一樣大，球機就會立刻停住嗎？',
    reply: '原本靜止，向上總推力等於重力才能維持懸停。忽略阻力時，原本往上飛的球機會繼續等速上升。第一堂自動定高會幫忙減速。',
    target: 'science', step: 1, action: '比較氣流、懸停和前傾',
    print: '槳推空氣向下，空氣推槳向上。靜止懸停時總推力等於重力。前傾要補推力才不掉高度。'
  },
  {
    end: 20, title: '真機安全與法規', heading: '操場上，誰能決定起飛？',
    say: '校慶時很多人想看空拍照片，可以把無人機直接飛到大家頭頂嗎？',
    steps: ['讓學生討論人群、日落、學校的小型真機。選出安全做法，說說理由。', '約定「不靠近、不伸手、找老師」。本課只在螢幕操作。聽到「集合」，手離開搖桿，抬頭看老師。'],
    ask: '學校的機器不到 250 公克，就可以自己帶到操場玩嗎？',
    reply: '不可以。戶外校機仍要註冊、標示和確認操作資格。學校須事先向民航局申請核准，並查空域與地方公告。模擬過關不代表取得真機操作證。',
    target: 'safety', action: '投影安全情境',
    print: '校慶能飛越人群嗎？校機很輕就能自己飛嗎？教「退開、手不碰、找老師」。今天只用模擬器。'
  },
  {
    end: 28, title: '體育課的循環賽', heading: '怎麼讓每隊都碰到一次？',
    say: '每隊都跟其他隊各比一次，這就叫單循環。請盯著 A 隊，看它會遇到誰。',
    steps: ['請四組各拿 A、B、C、D 隊卡。每輪先配對再換對手，輸了也繼續。全班檢查有沒有重複或漏掉。', '用「5 隊輪空」找出本輪休息的隊伍。切到「30 人分 10 隊」算場數，今天只排賽程。'],
    ask: '四隊每隊比三場，為什麼全班不是十二場？',
    reply: '同一場被兩隊各算一次，所以 4 × 3 ÷ 2 ＝ 6 場。兩個場地同時打，共 3 輪。分隊是找隊友，排賽程是找對手。',
    target: 'league', action: '用四隊排一次單循環',
    print: '每隊和其他隊各賽一次。4 隊每隊 3 場，全班 6 場。5 隊每輪 1 隊輪空。10 隊 9 輪共 45 場。'
  },
  {
    end: 34, title: '攻守與合作', heading: '當一次裁判，說出你的理由',
    say: '紅隊要攻藍環。前鋒只穿過半顆，算進球嗎？先跟旁邊的同學說一個理由。',
    steps: ['用「只過半顆」和「先後回場」判例討論。標準攻守由一名前鋒進攻、兩名防守協助攔截。', '三人分配飛手、觀察員和教練。觀察員看高度，教練只說一句提醒。約定輪流和尊重判決。'],
    ask: '得分後，三台都要同時退過中線嗎？',
    reply: '三台各自回場一次，已在己方半場就算。計分裁判在地面，進球舉旗 180°，平舉 90° 指回半場，垂下 0° 才能再攻。',
    target: 'cases', action: '投影判例，請學生判分',
    print: '前鋒整顆穿環，舉旗 180°。平舉 90° 指回半場。三台各自回過，旗回 0° 才能再攻。'
  },
  {
    end: 40, title: '小場試飛與回顧', heading: '輕推，提早放，停穩再換手',
    say: '現在才拿手把。左桿輕推到一點五公尺附近，提早放開。輪到下一位時，說一句有用的提醒。',
    steps: ['主控按「開放前兩關」。學生按「新手任務」，第一關按「換手再練」輪流，每人約 1 分鐘。有空才試第二關。', '最後一分鐘按「集合看老師」。組內選懸停、安全或單循環，各說一句。邀一組分享，收妥線材。'],
    ask: '要跟同學搶快嗎？',
    reply: '第一次能安全輪流、提早放開、說出觀察就達標。第三至五關和正式分場對戰留到下次。',
    target: 'try', action: '看手把和小場示範',
    print: '主控「開放前兩關」。左桿升降，回中自動定高。停穩換手。有空用右桿前進。最後 1 分鐘按「集合看老師」。'
  }
];
const span = i => [i ? plan[i - 1].end : 0, plan[i].end].map(n => String(n).padStart(2, '0')).join('–');

// 根據實際經過時間換算，切去示範分頁再回來時不累積背景節流誤差。
let phase = 0, left = 0, until = 0, timer = null;
const timerNote = '換段會重設計時，不會影響比賽。';
function displayTimer() {
  const sec = Math.ceil(left / 1000);
  const time = [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':');
  for (const el of [$('digits'), $('routeDigits')]) {
    if (el.textContent !== time) el.textContent = time;
    el.classList.toggle('time-up', sec === 0);
  }
}
function setRunning(running) {
  clearInterval(timer);
  timer = running ? setInterval(tick, 250) : null;
  const label = running ? '暫停' : !left ? '重計' : left < duration() ? '繼續' : '計時';
  $('start').innerHTML = icon(running ? 'pause' : 'play') + label;
  $('start').setAttribute('aria-label', label + '本段倒數');
  $('routeStart').textContent = label;
  $('routeStart').setAttribute('aria-label', label + '本段倒數');
}
function tick() {
  if (!timer) return;
  left = Math.max(0, until - Date.now());
  displayTimer();
  if (!left) {
    setRunning(false);
    $('countdown-note').textContent = '本段時間到。請自行決定何時換段。';
  }
}
const duration = () => (plan[phase].end - (phase ? plan[phase - 1].end : 0)) * 60000;
function resetTimer() {
  left = duration();
  setRunning(false);
  displayTimer();
  $('countdown-note').textContent = timerNote;
}
$('retry').onclick = resetTimer;
$('start').onclick = () => {
  if (timer) { tick(); setRunning(false); return; }
  if (!left) resetTimer();
  until = Date.now() + left;
  setRunning(true);
};
document.addEventListener('visibilitychange', tick);

const highlight = chooser('phases', plan, i => { if (i !== phase) setPhase(i); }, 'phase-name');
function setPhase(i) {
  phase = i;
  const p = plan[i];
  highlight(i);
  resetTimer();
  $('phase-number').textContent = `第 ${i + 1} 段　／　${duration() / 60000} 分鐘`;
  $('phase-body').innerHTML = `
    <blockquote><svg viewBox="0 0 28 20" aria-hidden="true"><path fill="currentColor" d="M0 20V11Q0 1 12 0V5Q6 6 6 11H12V20ZM16 20V11Q16 1 28 0V5Q22 6 22 11H28V20Z"/></svg>${p.say}</blockquote>
    <ol>${p.steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <details class="talk"><summary><b>問一問</b>${p.ask}</summary><p>${p.reply}</p></details>
    <button class="plain" id="phase-action">${p.action}${icon('arrow')}</button>`;
  const action = $('phase-action');
  action.onclick = () => {
    if (p.target === 'science') $('science').querySelector('[data-step="' + p.step + '"]').click();
    if (p.target === 'safety') $('safety').querySelector('[data-safety="0"]').click();
    if (p.target === 'league') $('league').querySelector('[data-demo="0"]').click();
    if (p.target === 'try') setLesson(0);
    if (p.target === 'cases') setCase(p.caseIndex || 0);
    selectTab($('tab-' + p.target), true);
    $('work').scrollIntoView();
  };
  $('prev').disabled = i === 0;
  $('next').querySelector('span').textContent = i === plan.length - 1 ? '回第一段' : '下一段';
}
$('prev').onclick = () => setPhase(phase - 1);
$('next').onclick = () => setPhase((phase + 1) % plan.length);
setPhase(0);
selectTab(tabs[0]);
$('print-plan').innerHTML = plan.map((p, i) => `<tr><td>${span(i)}</td><td>${p.title}</td><td>${p.print}</td></tr>`).join('');

// 教師可以先指著靜態路線講解，再到另一分頁操作遊戲。
const lessons = [
  {
    title: '飛到一樣高', cue: '升到 1.5 公尺，回中自動定高。',
    pad: '左搖桿往上輕推，快到目標時回中。太高就往下輕推。',
    key: '按住 W 上升，看到「放開」就鬆手。太高時輕點 S。',
    touch: '左側圓盤由中心往上滑，到目標前鬆手。太高就輕輕下滑。',
    check: '看上方的高度數字。看到「放開」就鬆手，等高度穩住。',
    art: `<path d="M28 54H277" class="dash"/><text x="55" y="43">1.5 公尺</text>
      <path d="M55 66V164m-7-98h14m-14 98h14" class="measure"/>
      <path d="M164 129V89" class="route"/>` + ball(164, 155, 48, .4) + ball(164, 54)
  },
  {
    title: '停在中線', cue: '往前飛，提早鬆手。',
    pad: '右搖桿慢慢往前推，快到中線時放回中央。',
    key: '按住 ↑ 往前，看到「放開」就鬆手。飛過頭就輕點 ↓。',
    touch: '右側圓盤往上滑，接近中線時鬆手。',
    check: '讓學生比較「到線才放」和「提前放」的停點。',
    art: `<path d="M26 65H280" class="dash"/><text x="59" y="52">中線</text><path d="M150 130V94" class="route"/>` + ball(150, 157, 48, .4) + ball(150, 65)
  },
  {
    title: '對準藍環', cue: '先左右對正，再往前。',
    pad: '右搖桿左右修正，對準後回中，再往前推。',
    key: '短按 ← 或 → 對準藍環，再按 ↑ 往前。',
    touch: '右側圓盤向左或右滑，鬆手後再往上滑。',
    check: '看球機和圓心有沒有對正。左右滑動完全停穩後再前進。',
    art: ring(182, 55, '#52abff') + `<path d="M82 147H148" class="route"/><path d="M182 119V78" class="route"/>` + ball(54, 147, 48, .4) + ball(182, 147)
  },
  {
    title: '得分再回家', cue: '整顆穿過藍環，退回己方半場。',
    pad: '右搖桿往前推。看到得分後，保持朝向不變，往後拉。',
    key: '按 ↑ 穿過球門。得分後放開，再按 ↓ 退過中線。',
    touch: '右側圓盤往上滑，得分後鬆手，再往下滑回場。',
    check: '看到 180° 舉旗得分，90° 指回半場，等 0° 放下再攻。',
    art: `<path d="M104 20V178" class="dash"/><text x="78" y="179">中線</text>
      <ellipse cx="217" cy="69" rx="15" ry="40" stroke="#52abff" stroke-width="7" fill="none"/>
      <path d="M162 69H262" class="route"/><path d="M265 90Q285 143 216 143H45" class="route"/>` + ball(133, 69, 46)
  },
  {
    title: '守住紅環', cue: '站在紅環前，左右攔住藍球。',
    pad: '右搖桿先往右推，接近黃圈就放開，等藍球飛來。',
    key: '先按 → 靠近黃圈，放開等藍球。飛過頭就輕點 ←。',
    touch: '右側圓盤先往右滑，接近黃色圈圈時鬆手。',
    check: '留意來球，不追到遠處。防守時要留在環前，別停在環裡。',
    art: ring(150, 162, '#ff6b63', 20) + `<path d="M87 101H119" class="route"/>
      <circle cx="150" cy="101" r="24" fill="none" stroke="#ffd35a" stroke-width="3" stroke-dasharray="5 4"/>
      <path d="M150 49V74" class="dash"/><text x="219" y="106">停在這裡</text>` + ball(150, 26, 38, 1, '#52abff') + ball(58, 101, 44)
  }
];
function ball(x, y, size = 54, opacity = 1, color = '#ff6b63') {
  return `<use href="#ball" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" color="${color}" opacity="${opacity}"/>`;
}
function ring(x, y, color, r = 37) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="8"/>`;
}
let lesson = 0, device = 0;
const deviceButtons = [...$('device').children];
const markLesson = chooser('lessons', lessons, setLesson, 'lesson-name');
function setLesson(i) {
  lesson = i;
  const l = lessons[i];
  markLesson(i);
  $('diagram').innerHTML = `<svg viewBox="0 0 300 200" aria-hidden="true">
    <defs><marker id="tip" markerWidth="7" markerHeight="7" refX="5.5" refY="3" orient="auto"><path d="M0 0 6 3 0 6 2 3Z" fill="#ffd35a"/></marker></defs>
    ${l.art}</svg>`;
  $('demo').innerHTML = `<h4>示範口令</h4><p class="cue">${l.cue}</p>
    <h4>帶著做</h4><p>${[l.pad, l.key, l.touch][device]}</p>
    <h4>觀察重點</h4><p>${l.check}</p>`;
  $('layout').textContent = device === 1 ? '方向鍵控制平移，W／S 控制高度。' : '美國手 · 左桿升降與轉向，右桿前後與橫移。';
}
deviceButtons.forEach((b, i) => {
  b.onclick = () => {
    device = i;
    deviceButtons.forEach((button, k) => button.setAttribute('aria-pressed', k === i));
    setLesson(lesson);
  };
});
setLesson(0);

const cases = [
  { title: '只過半顆', q: '前鋒從正面穿環，球機只過了一半就被撞回來。這球算分嗎？',
    choices: ['算，碰到門面就好', '不算，還沒完全通過'], right: 1,
    why: '要從正面整顆穿過對方的球門環才得 1 分。只過一半或由背面穿回來，都不算分。' },
  { title: '防守穿環', q: '紅隊防守球從正面完整穿過藍環。紅隊得到幾分？',
    choices: ['0 分', '1 分'], right: 0,
    why: '標準攻守只有前鋒操控的攻擊球能得分。防守球可以守門，也能幫前鋒開路。' },
  { title: '先後回場', q: '得分後三台球機先後回過自家半場，沒有同時待在那裡。現在前鋒能再得分嗎？',
    choices: ['可以，各自回過一次', '不行，必須一起回來'], right: 0,
    why: '三台各自回過一次就好，順序不限。已在己方半場也算。得分時舉旗 180°，平舉 90° 指回半場，全隊回過後垂下 0° 才能再攻。' },
  { title: '提前搶攻', q: '紅隊得分後還有一台沒回場，前鋒就再度完整穿過藍環。怎麼判？',
    choices: ['紅隊再得 1 分', '不計分，紅隊犯規'], right: 1,
    why: `旗子仍平舉 90°。未回場的隊員 5 秒後會收到提醒。到點收場只記犯規，一般局藍隊最多獲得 ${PEN_LIMIT} 次罰球，超過上限仍記犯規。` },
  { title: '堵住球門', q: '一般比賽中，防守球停在自家環內滿 1.5 秒。這樣守門可以嗎？',
    choices: ['可以，防守球能堵門', '不行，會犯規'], right: 1,
    why: '防守球可在環前攔截，停在自家環內滿 1.5 秒就犯規。若在罰球期間堵門，守門者會被移到環側。' },
  { title: '罰球上場', q: '主罰者和守門者已準備好。其他四台可以起飛幫忙嗎？',
    choices: ['不行，留在地面', '可以，不能碰到環就好'], right: 0,
    why: '罰球是一對一，開球信號後有 10 秒。其他四台停在地上。整場平手會進入點球大戰，雙方先各踢 3 球，仍平手就逐輪加踢，最多各 ' + SHOOTOUT_LIMIT / 2 + ' 球。' },
  { title: '同時進球', mode: '全攻擊球', q: '黃金球加賽時，兩隊在完全相同的瞬間各進一球。誰贏？',
    choices: ['先判紅隊獲勝', '兩隊各得 1 分，繼續比賽'], right: 1,
    why: `全攻擊球平手加賽 ${GOLDEN_SECONDS} 秒，先進球者勝。完全同時進球就各得 1 分，繼續比賽。時間到仍同分就平手。` }
];
let caseNo = 0, revealed = false;
const markCase = chooser('questions', cases, setCase, 'case-title');
function setCase(i) {
  caseNo = i;
  markCase(i);
  revealed = false;
  const c = cases[i];
  $('case-mode').textContent = `判例 ${i + 1}／${cases.length}　·　${c.mode || '標準攻守'}`;
  $('case-title').textContent = c.q;
  $('reason').replaceChildren();
  $('answer').textContent = '揭曉答案';
  $('another').innerHTML = (i === cases.length - 1 ? '回第一題' : '下一題') + icon('chevron');
  $('choices').replaceChildren(...c.choices.map((name, j) => {
    const b = document.createElement('button');
    b.textContent = ['甲　', '乙　'][j] + name;
    b.onclick = () => reveal(j);
    return b;
  }));
}
function reveal(selected) {
  if (revealed) return;
  revealed = true;
  const c = cases[caseNo];
  const lead = selected == null ? '參考判決' : selected === c.right ? '答對了' : '再想一想';
  $('reason').innerHTML = `<strong>${lead}　·　${c.choices[c.right]}</strong><p>${c.why}</p>`;
  [...$('choices').children].forEach((b, j) => {
    b.disabled = true;
    if (j === c.right) { b.className = 'correct'; b.append(' ✓'); }
    else if (j === selected) { b.className = 'mistake'; b.append(' ✕'); }
  });
  $('answer').textContent = '再答一次';
}
$('answer').onclick = () => revealed ? setCase(caseNo) : reveal();
$('another').onclick = () => setCase((caseNo + 1) % cases.length);
setCase(0);
$('print-rules').innerHTML = [
  '戶外校機須註冊並標示、查操作證並向民航局申請核准。查空域和地方公告，通常須白天、目視、避開人群上空，不超過距地面或水面 400 呎。勿拿個人機 250 公克門檻套用校機。',
  '臺灣《民用航空法》第 99 條之 9、10、13、14 與《遙控無人機管理規則》第 6、19、20、30 至 32 條。實飛前請查民航局最新公告與 drone.caa.gov.tw。',
  '下次用 30 台分 5 場。想固定隊伍就勾「班級單循環」，每 3 人成隊，缺席由 AI 補。老師按「排第 2 輪」，核對後再開賽。'
].map(text => `<li>${text}</li>`).join('');

// 試算只用人數與設備數，不儲存班級資料。
function estimate() {
  const count = $('pupils').valueAsNumber;
  const devices = $('devices').valueAsNumber;
  if (!$('pupils').validity.valid || !$('devices').validity.valid) {
    $('estimate').textContent = '兩欄請填 1 到 72 的整數。更多人可分梯進行。';
    return;
  }
  const active = Math.min(count, devices);
  const rooms = Math.ceil(active / 6);
  const groups = Math.ceil(count / active);
  const seats = rooms * 6 - active;
  const sharing = groups === 1 ? '每人一台。' : groups > 3
    ? '建議分梯上課，每梯每台最多 3 人輪流。'
    : `每台最多 ${groups} 人輪流。`;
  $('estimate').innerHTML = `<strong>同時操作 ${active} 人，開 ${rooms} 場</strong>${sharing}${seats ? `空出的 ${seats} 席由電腦代打。` : '剛好坐滿。'}`;
}
$('pupils').oninput = $('devices').oninput = estimate;
estimate();
const checks = [...document.querySelectorAll('.checklist input')];
function updateChecks() {
  const done = checks.filter(c => c.checked).length;
  $('ready').textContent = done === checks.length ? '檢查完成' : `已確認 ${done}／${checks.length}`;
}
checks.forEach(c => { c.onchange = updateChecks; });
updateChecks();
