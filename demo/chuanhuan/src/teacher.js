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
$('online').hidden = !online;
$('offline').hidden = online;
if (online) $('host').href = 'http://localhost' + (location.port ? ':' + location.port : '') + '/host';
else $('scoreboard').removeAttribute('href');
$('print').onclick = () => window.print();

const movie = $('movie');
function playFrom(seconds) {
  if (!movie.getAttribute('src')) movie.src = 'tutorial.mp4';
  movie.currentTime = seconds;
  movie.play().catch(() => { /* 行動瀏覽器可以再按播放鍵 */ });
}
$('watchGuide').onclick = () => {
  $('tutorial').showModal();
  playFrom(movie.ended ? 0 : movie.currentTime);
};
$('closeGuide').onclick = () => $('tutorial').close();
$('tutorial').onclose = () => movie.pause();
$('chapters').onclick = e => {
  const chapter = e.target.closest('button');
  if (chapter) playFrom(Number(chapter.dataset.time));
};
movie.onerror = () => { $('movieError').hidden = false; };

// 所有研習操作都留在本頁。換工具不會暫停教案計時，也不會連入教室。
const tabs = [...document.querySelectorAll('[role=tab]')];
function selectTab(tab, focus = false) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  if (focus) tab.focus({ preventScroll: true });
}
tabs.forEach((t, i) => {
  t.onclick = () => {
    selectTab(t);
    if (innerHeight < 950) $('work').scrollIntoView();
  };
  t.onkeydown = e => {
    const idx = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (idx == null) return;
    e.preventDefault();
    selectTab(tabs[(idx + tabs.length) % tabs.length], true);
  };
});
selectTab(tabs[0]);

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
    end: 4, title: '安全與場地', heading: '認識球門，練習集合',
    say: '紅隊要攻哪個環？聽到「集合」，就放下手把、抬頭看我。',
    steps: ['收好線材，請學生坐穩。投影賽前說明，停在「認識場地」。', '讓學生指出中線和對方球門，接著演練一次集合口令。'],
    ask: '紅隊該往哪裡飛？',
    reply: '朝藍色球門飛，紅色球門留給自己防守。請學生用手比出進攻方向。',
    target: 'brief', action: '播放場地示範',
    print: '看場地示範，指出中線與對方球門。喊「集合」，全班放下手把、抬頭。'
  },
  {
    end: 12, title: '試飛與停穩', heading: '先穩住，再往前飛',
    say: '輕輕推，慢慢放。到兩公尺時，試著讓球機停在那裡。',
    steps: ['先在主控填裝置數，按「一鍵分場」，分享學生連結。示範升降和鬆手，再請學生選座號、按「新手任務」，輪流試前兩關。', '觀察員提醒高度，飛手練停在中線。熟練的同學再挑戰對準藍環。'],
    ask: '常常飛過頭，可以怎麼改？',
    reply: '縮小推桿幅度，或把長按改成短按。快到目標就鬆手，留一點減速距離。',
    target: 'try', action: '查看五關帶法',
    print: '主控按「一鍵分場」，分享學生連結。示範升到 2 公尺、鬆手停穩，輪流試前兩關。'
  },
  {
    end: 18, title: '得分與回場', heading: '看一次進球，當一次裁判',
    say: '現在玩標準攻守。先找出前鋒，再看球機有沒有整顆穿過去。',
    steps: ['播放賽前說明的「得分與回場」，在「怎樣算得分」暫停，請全班預判。', '用判例練習問「只過半顆」和「先後回場」。請學生說理由後再揭曉。'],
    ask: '得分時，一台防守球在自家半場，也要再飛出去嗎？',
    reply: '不用。已經在己方半場就算回場，其他隊友各自回來一次即可。',
    target: 'cases', action: '開啟判例練習',
    print: '標準攻守只有前鋒能得分。看整顆穿環，問「三台要同時回來嗎？」'
  },
  {
    end: 23, title: '分組與入座', heading: '一台一席，先確認隊友',
    say: '用小組代號入座。看看自己是哪一隊，說出你負責的工作。',
    steps: ['確認主控台已分場。第一次可用「標準攻守」、大球門、1 分鐘。要準時輪換，展開「調整賽制」勾「到點收場」，再按「套用至下一輪」並確認。', '練完回到學生登入，確認座號。按「等老師分隊」後，老師按「隨機分隊」。自選模式就按指定場地的「加入」。最後按「我準備好了」。'],
    ask: '每隊三台球機，誰負責什麼？',
    reply: '一名前鋒穿環得分，兩名防守可分別守門與掩護。設備不足時，換人操作前先說好交接順序。',
    target: 'setup', action: '試算分組與檢查連線',
    print: '回學生登入，選座號報到。老師按「隨機分隊」，或讓學生自選場地。入座後按準備。'
  },
  {
    end: 35, title: '輪換對戰', heading: '打短局，輪流當前鋒',
    say: '進球就喊「回家」。三人各自回場一次，再說「可以進攻」。',
    steps: ['確認大家準備好後按「全部開始」，投影「場次總覽」。要講解時按「全班集合」，講完按「繼續比賽」。', '各場都結束後按「隊內換位」，再開下一輪。共用裝置的小組也要換人。預留罰球時間，來不及就少打一場。'],
    ask: '防守要站在哪裡，才能攔截又不堵門？',
    reply: '站在自家環前，左右移動攔截。標準攻守的防守球停在自家環內滿 1.5 秒會犯規。',
    target: 'cases', action: '複習堵門與罰球', caseIndex: 4,
    print: '全部開始。需要說明時全班集合，再繼續比賽。賽後隊內換位，換手再開。限時可勾「到點收場」。'
  },
  {
    end: 40, title: '回顧與收隊', heading: '用一句話說出下一步',
    say: '說一個隊友幫到你的時刻。下一場，你想換一種什麼做法？',
    steps: ['記分板切到「賽果」。每組用一個具體動作說明成功或失分原因。', '要留存紀錄，先按「下載賽果 CSV」。「結束課堂」會清除班級賽果。最後請學生關閉遊戲、收妥線材。'],
    ask: '怎麼知道孩子真的學會了？',
    reply: '請每組示範一次鬆手停穩，說出一次有效進球和回場條件，再舉出一個合作例子。',
    target: 'cases', action: '挑一題做離堂檢核', caseIndex: 2,
    print: '各組分享合作例子。要留存就先下載賽果 CSV，再結束課堂、收好線材。'
  }
];
const span = i => [i ? plan[i - 1].end : 0, plan[i].end].map(n => String(n).padStart(2, '0')).join('–');

// 根據實際經過時間換算，切去示範分頁再回來時不累積背景節流誤差。
let phase = 0, left = 0, until = 0, timer = null;
const timerNote = '換段會重設計時，不會影響比賽。';
function displayTimer() {
  const sec = Math.ceil(left / 1000);
  const time = [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':');
  if ($('digits').textContent !== time) $('digits').textContent = time;
  $('digits').classList.toggle('time-up', sec === 0);
}
function setRunning(running) {
  clearInterval(timer);
  timer = running ? setInterval(tick, 250) : null;
  const label = running ? '暫停' : !left ? '重計' : left < duration() ? '繼續' : '計時';
  $('start').innerHTML = icon(running ? 'pause' : 'play') + label;
  $('start').setAttribute('aria-label', label + '本段倒數');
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
  if (p.target === 'brief') {
    const link = document.createElement('a');
    link.href = game + '#brief';
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'plain';
    link.innerHTML = p.action + icon('external');
    action.replaceWith(link);
  } else action.onclick = () => {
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
$('print-plan').innerHTML = plan.map((p, i) => `<tr><td>${span(i)}</td><td>${p.title}</td><td>${p.print}</td></tr>`).join('');

// 教師可以先指著靜態路線講解，再到另一分頁操作遊戲。
const lessons = [
  {
    title: '飛到一樣高', cue: '升到 2 公尺，放手停穩。',
    pad: '右搖桿往上輕推，快到目標時回中。太高就往下輕推。',
    key: '短按 W 上升，接近目標就放開。太高時輕點 S。',
    touch: '右側圓盤由中心往上滑，到目標前鬆手。太高就輕輕下滑。',
    check: '看上方的高度數字。看到「放開」就鬆手，等高度穩住。',
    art: `<path d="M28 54H277" class="dash"/><text x="55" y="43">2 公尺</text>
      <path d="M55 66V164m-7-98h14m-14 98h14" class="measure"/>
      <path d="M164 129V89" class="route"/>` + ball(164, 155, 48, .4) + ball(164, 54)
  },
  {
    title: '停在中線', cue: '往前飛，提早鬆手。',
    pad: '左搖桿慢慢往前推，快到中線時放回中央。',
    key: '按 ↑ 往前，接近中線先放開。飛過頭就輕點 ↓。',
    touch: '左側圓盤往上滑，接近中線時鬆手。',
    check: '讓學生比較「到線才放」和「提前放」的停點。',
    art: `<path d="M26 65H280" class="dash"/><text x="59" y="52">中線</text><path d="M150 130V94" class="route"/>` + ball(150, 157, 48, .4) + ball(150, 65)
  },
  {
    title: '對準藍環', cue: '先左右對正，再往前。',
    pad: '左搖桿左右修正，對準後回中，再往前推。',
    key: '短按 ← 或 → 對準藍環，再按 ↑ 往前。',
    touch: '左側圓盤向左或右滑，鬆手後再往上滑。',
    check: '看球機和圓心有沒有對正。左右滑動完全停穩後再前進。',
    art: ring(182, 55, '#52abff') + `<path d="M82 147H148" class="route"/><path d="M182 119V78" class="route"/>` + ball(54, 147, 48, .4) + ball(182, 147)
  },
  {
    title: '得分再回家', cue: '整顆穿過藍環，退回己方半場。',
    pad: '左搖桿往前推。看到得分後，保持朝向不變，往後拉。',
    key: '按 ↑ 穿過球門。得分後放開，再按 ↓ 退過中線。',
    touch: '左側圓盤往上滑，得分後鬆手，再往下滑回場。',
    check: '請同學指出中線，說說回到哪一側才可以再得分。',
    art: `<path d="M137 20V178" class="dash"/><text x="107" y="178">中線</text>
      <ellipse cx="211" cy="69" rx="15" ry="40" stroke="#52abff" stroke-width="7" fill="none"/>
      <path d="M87 69H257" class="route"/><path d="M265 90Q285 148 216 148H45" class="route"/>` + ball(56, 69, 51)
  },
  {
    title: '守住紅環', cue: '站在紅環前，左右攔住藍球。',
    pad: '左搖桿往來球方向平移。對準藍球就放開，等它飛來。',
    key: '短按 ← 或 → 對準藍球。鬆手等它飛來，沒擋住就試下一球。',
    touch: '左側圓盤左右滑，對上來球路線後鬆手。',
    check: '留意來球，不追到遠處。防守時要留在環前，別停在環裡。',
    art: ring(152, 160, '#ff6b63', 21) + `<path d="M150 103H58" class="route"/><path d="M150 103H247" class="route"/><path d="M94 57V84" class="dash"/>` + ball(94, 34, 39, 1, '#52abff') + ball(150, 103, 47)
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
  $('layout').textContent = device === 1 ? '方向鍵控制平移，W／S 控制高度。' : '手把與觸控採「直覺」配置。';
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
    why: '三台各自回過一次就好，順序不限。得分當下已在己方半場的球機也算回場。' },
  { title: '提前搶攻', q: '紅隊得分後還有一台沒回場，前鋒就再度完整穿過藍環。怎麼判？',
    choices: ['紅隊再得 1 分', '不計分，紅隊犯規'], right: 1,
    why: `紅隊還沒完成全隊回場，搶攻會犯規。藍隊每局最多獲得 ${PEN_LIMIT} 次罰球，超過上限仍記犯規。` },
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
  '標準攻守只有前鋒正面整顆穿環才得分。三台各回場一次才可再得分，已在己方半場也算。',
  `提前搶攻或防守堵住自家環滿 1.5 秒會犯規。每隊每局最多獲得 ${PEN_LIMIT} 次罰球。`,
  '罰球一對一，限時 10 秒。守門者堵門滿 1.5 秒會被移到環側。',
  `標準攻守整場平手，各踢 3 球再逐輪加踢，最多各 ${SHOOTOUT_LIMIT / 2} 球。全攻擊球平手加賽 ${GOLDEN_SECONDS} 秒。`,
  '課堂勾選「到點收場」時，犯規只記錄，不踢罰球。單局倒數結束就結算，平手不加賽。'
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
