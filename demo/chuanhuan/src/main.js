import { stageName, scoreLine, joinAdvice } from './class-kit.js';
import { installEntry } from './entry.js';
import { installController, confirmAction } from './controller.js';
import { studentGuide } from './student.js';
import { drawPad } from './flight-pad.js';
import { View } from './render.js'; import { Input, LAYOUT, bindStick } from './input.js'; import { Rumble, Sound, RECIPES } from './feedback.js'; import { LocalSession, NetSession } from './session.js';
import { ARENA as A, RING, BALL_R, hasGoal, throttle, HOVER_THROTTLE, GEARS, MODES, DEFAULTS, ROOM_MODES, isTimedMatch, GOLDEN_SECONDS, SHOOTOUT_LIMIT, PEN_LIMIT, TEAM_NAME, attackDir, wrap } from './sim.js';
import { Brief, STEPS, CHAPTERS } from './brief.js';
import { LEVELS, local } from './train.js';
const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('chuanhuan.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('chuanhuan.' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const set = { layout: 'us', rumble: 80, volume: 60, aim: true, shake: true, gfx: 'auto', cam: 'chase', ref: true, voice: true, ...store.get('set', {}) }, save = () => store.set('set', set);
// 舊版本的預設值曾儲存為直覺配置。新版第一次開啟以美國手教學，僅在單機設定自選其他配置。
if (!set.customLayout || !Object.hasOwn(LAYOUT, set.layout)) set.layout = 'us';
let view = null, classMode = false;
const lobby = { classId: '', teacher: false, roster: [], waiting: [], assignment: 'manual', league: null, self: '', introRev: 0 };
let intro = '';
// 第一堂、學生入口、所有教室比賽與教學練習固定使用美國手，與投影手把同步。
const controls = {
  get fixedLayout() {
    return !!(intro || directEntry || screen === 'learn' || screen === 'manual' ||
      S && (!S.local || S.fromEntry || S.learn || S.train || S.cfg.manual));
  },
  get layout() {
    return this.fixedLayout ? 'us' : set.layout;
  },
  get manual() { return !!S?.cfg.manual; },
  get learn() { return !!S?.learn; },
};
const inp = new Input(controls), rum = new Rumble(set), snd = new Sound({ get volume() { return intro ? 0 : set.volume; } });
let queueIntent = null, className = '';
function syncClassInfo(m) {
  const changed = lobby.classId !== m.classId;
  const wasPracticing = changed && hasClassAlias() && (S?.learn || S?.fromEntry || screen === 'learn' || screen === 'lessonEnd');
  const opened = !lobby.classId && m.classId;
  if (changed) {
    if (hasClassAlias()) $('nm').value = '';
    className = '';
    guide.clearClassProgress();
    guide.progress();
  }
  classMode = !!m.classroom;
  lobby.introRev = m.introRev;
  for (const key of ['classId', 'teacher', 'roster', 'waiting', 'assignment', 'league']) lobby[key] = m[key];
  // 學生入口跟隨老師。投影用的首頁、教師研習和單機教材不受影響。
  if (directEntry && intro !== (m.intro || '')) {
    intro = m.intro || '';
    lobby.self = '';
    pendingEntry = queueIntent = null;
    forgetRoom();
    snd.vol();
    guide.startPilot(!!intro);
    $('learnExit').textContent = $('learn').querySelector('.bk').textContent = $('bSignIn').textContent =
      intro ? '回第一堂' : '回學生登入';
    $('bPs').hidden = !!intro;
    $('toast').hidden = true;
    show(intro ? 'introClass' : 'studentEntry');
    return;
  }
  // 換班時結束舊座號的單機練習，避免稍後以共用暱稱存下成績。
  if (wasPracticing) {
    releaseSession(); relabel(); back = [];
    show('studentEntry');
    toast('老師已結束原本的課堂，請重新選座號。', true);
  } else if (opened && (S?.fromEntry || directEntry && (S?.learn || screen === 'learn'))) {
    toast('老師開好場地了！' + (screen === 'learn' || screen === 'lessonEnd' || screen === 'pause'
      ? '按「回學生登入」就能報到。' : '按選單，回學生登入。'));
  }
}
function ensureView() {
  if (view) return true;
  try {
    view = new View($('gl'), set);
    view.mode = set.cam;
    view.side = 1;
    return true;
  } catch {
    toast('這台裝置無法建立 3D 球場。請開啟 WebGL 2 或改用其他裝置。');
    return false;
  }
}
const online = /^https?:$/.test(location.protocol) && !window.__SOLO__, isHost = online && location.pathname === '/host';
const directEntry = online && location.pathname === '/student';
if (directEntry) {
  $('learnExit').textContent = $('learn').querySelector('.bk').textContent = '回學生登入';
}
const lobbyScreen = () => directEntry || classMode || lobby.teacher || rooms.some(r => r.managed) ? 'studentEntry' : 'rooms';
let S = null, demo = null, playing = false, screen = 'home', back = [], room = null, meSlot = -1, hostWatch = 0, rooms = [], opts = { ...DEFAULTS, mode: 'standard', court: 'small', ai: 0, ...store.get('opts', {}) }, solo = store.get('slot', 0), aimT = 0, lastFree = false;

// ── 畫面切換 ──
const SCR = ['home', 'rooms', 'manual', 'solo', 'room', 'pad', 'set', 'pause', 'end', 'host', 'train', 'tend', 'brief', 'auth', 'recover', 'learn', 'lessonEnd', 'studentEntry', 'introClass'];
function renderIntro() {
  const practice = intro === 'practice', ready = net.up && practice;
  $('introTitle').textContent = !net.up ? '等老師連線' : practice ? '可以試飛了' : '抬頭看老師';
  $('introNote').textContent = !net.up ? '請先放下手把。連上校內網路後，這一頁會自動再試。'
    : practice ? '左搖桿輕輕往上推，快到 1.5 公尺就回中。停穩再換右手練前進。'
    : '先放下手把，一起看投影。輪到試飛時，這裡會出現黃色按鈕。';
  $('introLaunch').hidden = $('introLaunch').disabled = !ready;
  $('introHint').textContent = !ready ? net.up ? '已連上教室，請留在這一頁。' : '正在重新連線…'
    : '美國手　·　自動定高　·　鍵盤 W 上升';
  $('introQuad').toggleAttribute('hidden', ready);
  $('introPad').hidden = !ready;
  if (ready && !$('introPad').firstChild) $('introPad').innerHTML = drawPad([0, -0.8, 0, 0], 'welcomePad');
}
function show(n) {
  if (intro && (n === 'studentEntry' || n === 'home')) n = 'introClass';
  if (pendingEntry && screen !== n) pendingEntry.cancelled = true;
  const finished = ['end', 'tend', 'lessonEnd'].includes(n);
  if (n === 'pause' || finished) stopEffects();
  if (screen === 'pad' && n !== 'pad') rum.clear();
  if ($('confirmAction').open && screen !== n) $('confirmAction').close('cancel');
  screen = n;
  SCR.forEach((s) => { $(s).hidden = s !== n; });
  if (n) $(n).scrollTop = 0;
  $('hud').hidden = (!playing && !hostWatch) || finished;
  $('hud').classList.toggle('learning', !!S?.learn);
  $('hud').classList.toggle('manual', !!S?.cfg?.manual);
  $('missionHud').hidden = !S?.learn || !!n;
  $('collect').hidden = !S?.held;
  inp.playing = playing && !n && !S?.held;
  $('hbk').hidden = !(hostWatch && !n);
  if (n === 'pad') padScreen();
  if (n === 'studentEntry') renderEntry();
  if (n === 'introClass') renderIntro();
  if (n === 'home' && !view && !isHost) startHome();
  if (S && S.local) S.paused = !!n && !finished;
  if (n === 'pause') {
    $('pv').hidden = $('pv').previousElementSibling.hidden = !!S.learn;
    $('bAgain').hidden = !S.learn;
    $('bSignIn').hidden = !S.learn || !directEntry;
    $('bQt').textContent = S.learn ? '回到任務' : S.fromEntry ? '回學生登入' : '離開比賽';
    if (!S.learn) viewSeg();
  }
  if (n && inp.source === 'pad') focusPrimary(focusables());
}
function focusPrimary(controls) {
  if (screen === 'studentEntry') return entry.focus();
  const primary = { introClass: 'introLaunch', home: 'bLearn', manual: 'manualLaunch', learn: 'learnStart', lessonEnd: $('learnRetry').classList.contains('go') ? 'learnRetry' : 'learnNext', rooms: 'quickJoin', room: 'seatReady', pause: 'bRs' }[screen];
  (controls.find(b => b.id === primary) || controls[0])?.focus();
}
const go = (n) => { back.push(screen); show(n); }, ret = () => show(back.pop() ?? (playing ? 'pause' : 'home'));
document.querySelectorAll('.bk').forEach((b) => { b.onclick = ret; });
let tt;
function toast(message, untilEntry = false) {
  const box = $('toast');
  box.textContent = message;
  box.toggleAttribute('data-until-entry', untilEntry);
  box.hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => { box.hidden = true; }, 3200);
}
function entered() {
  // 快速換場後立即收起上一場的訊息，保留裝置斷線等無關通知。
  if ($('toast').hasAttribute('data-until-entry')) $('toast').hidden = true;
}
const focusables = () => (screen ? [...$(screen).querySelectorAll('button,input,select')].filter((e) => !e.disabled && e.offsetParent) : []);
inp.on('nav', (k) => {
  if (!screen || screen === 'auth' || S?.held) return;
  const dialog = $('confirmAction');
  if (dialog.open) {
    if (k === 'back') dialog.close('cancel');
    else if (k === 'ok' && dialog.contains(document.activeElement)) document.activeElement.click();
    else if (k === 'left' || k === 'up') dialog.querySelector('[value="cancel"]').focus();
    else if (k === 'right' || k === 'down') $('confirmGo').focus();
    return;
  }
  const L = focusables(), a = document.activeElement, i = L.indexOf(a);
  if (screen === 'introClass' && !L.length) return;
  if (a?.tagName === 'SELECT' && (k === 'left' || k === 'right' || k === 'ok')) {
    const options = [...a.options].filter(o => !o.disabled);
    if (!options.length) return;
    const i = options.indexOf(a.selectedOptions[0]);
    if (k === 'ok' && i >= 0) return L.find(b => ['entryWait','entryQuick'].includes(b.id))?.focus();
    a.value = options[(i < 0 ? 0 : i + (k === 'left' ? -1 : 1) + options.length) % options.length].value;
    a.dispatchEvent(new Event('change'));
    return;
  }
  if (k === 'ok') {
    // 測試頁常用 A 喚醒手把，只有已選到震動範例時才執行，避免誤按返回。
    if (screen === 'pad' && !$('rec').contains(a)) return;
    if (i >= 0) a.click(); else focusPrimary(L);
    return;
  }
  if (k === 'back') {
    if (screen === 'pause') return resume();
    if (screen === 'studentEntry' && (lobby.self || pendingEntry)) return;
    if (back.length && !/^(home|room|end|host|tend|lessonEnd)$/.test(screen)) ret();
    return;
  }
  if (a && a.type === 'range' && (k === 'left' || k === 'right')) { a.value = +a.value + (k === 'left' ? -5 : 5); a.dispatchEvent(new Event('input', { bubbles: true })); return; }
  if (!L.length) return; if (i < 0) return focusPrimary(L); const r = a.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2]; let best = null, bd = 1e9;
  for (const e of L) { if (e === a) continue; const q = e.getBoundingClientRect(), x = q.left + q.width / 2 - c[0], y = q.top + q.height / 2 - c[1]; const [f, s] = k === 'up' ? [-y, x] : k === 'down' ? [y, x] : k === 'left' ? [-x, y] : [x, y]; if (f < 6) continue; const d = f + Math.abs(s) * 2; if (d < bd) { bd = d; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); snd.blip(900); }
});
inp.on('menu', () => { if ($('confirmAction').open || S?.held) return; if (playing && !screen) { inp.reset(); back = []; $('pi').textContent = S.learn ? '任務已暫停，可以繼續或從頭練習。' : S.cfg.manual ? '練習已暫停。鍵盤油門已歸零，繼續後用 W 慢慢加油門。手把請先確認左桿位置。' : S.local ? '比賽已暫停。' : '連線比賽不會暫停，你的球機會停在原地。'; show('pause'); } else if (screen === 'pause') resume(); });
const resume = () => { back = []; show(''); if (!background && !S?.held && !S?.stale?.()) snd.crowd(0.05); };
// 視角：畫面右上角按鈕、選單、手把 Y、鍵盤 V 都能換
const VIEWS = { chase: ['跟隨球機', '跟在球機後面'], pilot: ['定點：球門後', '站在自家球門後方'], side: ['定點：場邊', '站在球場側邊'], fpv: ['第一人稱', '坐在球機裡'] };
function setView(m) { view.mode = VIEWS[m] ? m : 'chase'; if (!S?.learn && !S?.cfg.manual && S?.opt.mode !== 'def') { set.cam = view.mode; save(); } $('vbtn').textContent = '視角：' + VIEWS[view.mode][0]; }
const viewSeg = () => seg($('pv'), Object.entries(VIEWS).map(([k, v]) => [k, v[0], v[1]]), view.mode, setView);
const nextView = () => { if (!playing || screen || S?.learn || S?.held) return; const m = Object.keys(VIEWS); setView(m[(m.indexOf(view.mode) + 1) % m.length]); snd.blip(1000); };
inp.on('view', nextView); $('vbtn').onclick = () => { $('vbtn').blur(); nextView(); };
let turn = null; inp.on('turn', () => { const m = playing && !screen && !S.learn && !S.held && S.me(); if (m) { turn = wrap(m.yaw + Math.PI); snd.blip(880); } });
function pilot() {
  // 手動鍵盤油門會保留。倒數時不累加看不見的油門，開飛後才讀取第一筆輸入。
  if (S?.cfg.manual && S.sim.phase === 'count') return { t: -1, y: 0, p: 0, r: 0, b: 0, g: inp.gear };
  const o = inp.read(); if (turn != null) { const m = S.me(), d = wrap(turn - m.yaw); if (Math.abs(d) < 0.12 || Math.abs(o.y) > 0.3) turn = null; else o.y = Math.max(-1, Math.min(1, -d * 2.2)); } return o; }
inp.on('gear', () => { if (S?.learn || S?.held) return; snd.blip(700 + inp.gear * 250); rum.pulse(40, 0, 0.4, { shape: 'flat' }); });
inp.on('pad', () => { toast('手把已連接'); rum.pulse(120, 0.3, 0.5); hint(); }); inp.on('neutral', () => { turn = null; rum.clear(); S?.neutralize?.(); });
inp.on('padoff', () => { toast('手把斷線了'); hint(); if (playing && !screen && S.local) inp.fire('menu'); });
const hint = () => { let ok = false; try { ok = [...navigator.getGamepads()].some(Boolean); } catch { /* 略 */ } $('hn').textContent = ok ? '手把已就緒。' :
  navigator.maxTouchPoints ? '觸控操作時，依提示推動左、右圓盤。' :
  !navigator.getGamepads || !window.isSecureContext ? '這個網址可能無法使用手把，請用鍵盤 W、S 和方向鍵。' :
  '使用手把請先插上，再按任一個按鈕。'; };

// ── 選項按鈕 ──
function seg(el, list, cur, cb) { el.innerHTML = list.map(([v, n, d]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${n}${d ? `<small>${d}</small>` : ''}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); cb(b.dataset.v); }; }
function optForm(el, o, cb) {
  el.innerHTML = '<h3>玩法</h3><div class="seg"></div><h3>球門（球徑 20 公分）</h3><div class="seg"></div><h3>電腦程度</h3><div class="seg"></div><h3>時間</h3><div class="seg"></div><h3>場地（長 × 寬 × 高）</h3><div class="seg"></div>'; const rules = document.createElement('p'); rules.className = 'rules'; el.append(rules);
  const hostForm = el.id === 'ho';
  const leagueForm = hostForm && $('hLeague').checked;
  const describe = () => {
    if (hostForm) {
      if (o.sets !== 1) o.timed = false;
      $('hTimed').checked = isTimedMatch(o);
      $('hTimed').disabled = leagueForm || o.sets !== 1;
    }
    rules.textContent = isTimedMatch(o)
      ? (o.mode === 'standard' ? '只有前鋒能得分，犯規只記錄，不罰球。' : '每台球機都可以得分。') + '時間到就結算，同分算平手。'
      : o.mode === 'standard'
      ? `全隊各自回場一次才能再得分。每隊每局最多 ${PEN_LIMIT} 次罰球。整場平手時兩隊各踢 3 球，再輪流加踢，最多各 ${SHOOTOUT_LIMIT / 2} 球，仍同分就平手。`
      : `平手加賽 ${GOLDEN_SECONDS} 秒，先進球就贏。完全同時進球各得一分，時間到仍同分就平手。`;
  };
  describe();
  const q = el.querySelectorAll('.seg'), ch = () => { describe(); if (!isHost) store.set('opts', o); cb && cb(o); };
  if (hostForm) $('hTimed').onchange = () => { o.timed = $('hTimed').checked; ch(); };
  seg(q[0], ROOM_MODES.map((m) => [m, MODES[m].name, hostForm && m === 'standard' ? '只有前鋒能得分，得分後全隊回場' : MODES[m].desc]), o.mode, (v) => { o.mode = v; ch(); });
  seg(q[1], [['easy', '教學大環', '內徑 80 公分'], ['std', '20 公分組', '內徑 30 公分']], o.goal, (v) => { o.goal = v; ch(); });
  seg(q[2], [[0, '入門'], [1, '普通'], [2, '高手']], o.ai, (v) => { o.ai = +v; ch(); });
  seg(q[3], [['1x1', '1 分鐘'], ['3x1', '3 分鐘'], ['5x1', '5 分鐘'], ['3x3', '三局兩勝', '每局 3 分鐘']], o.minutes + 'x' + o.sets, (v) => { [o.minutes, o.sets] = v.split('x').map(Number); ch(); });
  if (leagueForm) q[3].querySelector('[data-v="3x3"]').disabled = true;
  seg(q[4], [['small', '新手小場', '6 × 3 × 2.5 m，環心 1.5 m'], ['full', '20 公分組場地', '8 × 4 × 3 m，環心 2 m']], o.court || 'full', (v) => { o.court = v; ch(); });
}
const optText = (o) => `${MODES[o.mode].name}・${o.goal === 'easy' ? '教學大環' : '30 公分環'}・${o.sets > 1 ? '三局兩勝' : o.minutes + ' 分鐘'}・電腦${['入門', '普通', '高手'][o.ai]}${o.court === 'small' ? '・新手小場' : '・20 公分組場地'}${isTimedMatch(o) ? '・到點收場' : ''}`;

// ── 首頁與單機 ──
$('nm').value = store.get('name', ''); $('nm').onchange = () => {
  if (!hasClassAlias()) store.set('name', $('nm').value.trim());
  net.rename();
  guide.progress();
};
const myName = () => $('nm').value.trim() || '飛手';
$('bSolo').onclick = () => { optForm($('so'), opts); seg($('sp'), [[0, '前鋒', '負責穿環得分'], [1, '防守', '守住自家球門']], solo, (v) => { solo = +v; store.set('slot', solo); }); go('solo'); };
$('bGo').onclick = () => { lastFree = false; startLocal({ ...opts }, solo); }; $('bFree').onclick = () => { lastFree = true; startLocal({ mode: 'free', court: opts.court, goal: opts.goal, minutes: 3 }, 0); };
if (online) $('manualFilm').href = '/advanced.mp4';
function manualPractice() {
  if (intro) return;
  $('manualPad').innerHTML = drawPad([0, -0.25, 0, 0], 'manualExample');
  go('manual');
}
$('bManual').onclick = manualPractice;
$('manualLaunch').onclick = () => {
  if (intro || screen !== 'manual') return;
  startLocal({ mode: 'free', court: 'small', goal: 'easy', throttle: 'manual' }, 0, back.at(-1) === 'studentEntry');
};
$('entryPad').onclick = $('bPad').onclick = $('bPp').onclick = () => go('pad'); $('bSet').onclick = $('bPs').onclick = () => { setScreen(); go('set'); };
$('bRs').onclick = resume; $('mbtn').onclick = () => { $('mbtn').blur(); inp.fire('menu'); }; $('bQt').onclick = $('bEx').onclick = quit; $('bJoin').onclick = () => { net.rename(); go(lobbyScreen()); };
$('bAg').onclick = () => {
  if (S?.local) return startLocal(S.opt, S.slot, S.fromEntry);
  if (ticket && S?.game) remember({ ...ticket, dismissedGame: S.game });
  releaseSession(); show('room'); roomScreen();
};
// ── 新手任務 ──
const startLesson = lv => {
  if (intro && (intro !== 'practice' || !net.up || lv < 0 || lv > 1)) return;
  startLocal({ mode: 'learn', lv }, 0);
};
const hasClassAlias = () => !!className && myName() === className;
const guide = studentGuide({ store, name: myName, classAlias: hasClassAlias, input: inp, settings: { layout: 'us' }, firstClass: () => !!intro, confirm: confirmAction, start: startLesson });
function openTasks(preferred) {
  if (!ensureView()) return;
  releaseSession();
  relabel();
  back = [directEntry ? 'studentEntry' : 'home'];
  guide.open(preferred);
  show('learn');
}
$('introLaunch').onclick = () => {
  if (net.up && intro === 'practice') { guide.startPilot(true); openTasks(0); }
};
$('bLearn').onclick = () => { guide.startPilot(false); openTasks(); };
$('learnNext').onclick = () => {
  const next = Number($('learnNext').dataset.next);
  if (next >= 0) return startLesson(next);
  if (intro) return quit();
  quit();
  if (net.up && screen === 'studentEntry') return;
  $(net.up ? 'bJoin' : 'bSolo').click();
};
$('bAgain').onclick = () => startLesson(S.opt.lv);
$('learnRetry').onclick = () => {
  if ($('learnRetry').dataset.handoff === 'true') {
    guide.startPilot(true);
    startLesson(0);
  } else startLesson(S.opt.lv);
};
$('learnBack').onclick = () => openTasks(S.opt.lv);
$('learnExit').onclick = $('bSignIn').onclick = quit;
$('bQt').onclick = () => S?.learn ? openTasks(S.opt.lv) : quit();
$('teacherLink').href = online ? '/teacher' : 'teacher.html';
$('teacherLink').hidden = !!window.__CAMPUS__;
$('boardLink').hidden = !online || !!window.__CAMPUS__;
$('entryCampus').hidden = !window.__CAMPUS__;

// ── 練習關卡 ──
let tk = 'atk', tlv = 0; const best = store.get('stars', {}), starHtml = (n) => '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>`;
function trainScreen(k) { tk = k; $('th').textContent = MODES[k].name; $('tp').textContent = k === 'atk' ? '球門會從體育場的地面升起，穿過去就換下一個。越快完成，星星越多。' : '你守紅色球門，視角在球門後面。把飛過來的藍色球機撞開。'; $('tl5').innerHTML = LEVELS[k].map((l, i) => { const n = best[k + i] || 0; return `<button data-i="${i}"><span>第 ${i + 1} 關　${l.name}<small>${l.desc}</small></span><span class="st3" aria-label="${n} 顆星">${starHtml(n)}</span></button>`; }).join(''); go('train'); }
$('bAtk').onclick = () => trainScreen('atk'); $('bDef').onclick = () => trainScreen('def'); $('tl5').onclick = (e) => { const b = e.target.closest('button'); if (b) startTrain(tk, +b.dataset.i); };
function startTrain(k, i) { tk = k; tlv = i; startLocal({ mode: k, lv: i }, 0); feed(`第 ${i + 1} 關　${LEVELS[k][i].name}`); }
$('bNx').onclick = () => startTrain(tk, tlv + 1); $('bRe').onclick = () => startTrain(tk, tlv); $('bTx').onclick = quit; $('bTl').onclick = () => { quit(); trainScreen(tk); };
function trainEnd() { const m = S.meta, n = m.stars, L = LEVELS[tk][tlv], key = tk + tlv; if (n > (best[key] || 0)) { best[key] = n; store.set('stars', best); } $('te').textContent = ['再試一次', '過關！', '很棒！', '完美！'][n]; $('ts').innerHTML = starHtml(n); $('tr').textContent = tk === 'atk' ? `穿過 ${m.sc[0]} 個球門，花了 ${m.tm.toFixed(1)} 秒。${n < 3 ? `${L.par[n < 2 ? 1 : 0]} 秒內可以拿 ${n + 1} 顆星。` : ''}` : `擋下 ${m.sc[0]} 球，被進 ${m.sc[1]} 球。${n < 3 ? `擋下 ${Math.ceil(L.n * [0.5, 0.7, 0.9][n])} 球可以拿 ${n + 1} 顆星。` : ''}`; $('bNx').hidden = tlv >= 4 || n < 1; back = []; rum.clear(); show('tend'); }

// ── 賽前說明動畫 ──
function briefViewport() {
  if (S?.brief && STEPS[S.n].c === 3) {
    S.viewport = {
      top: $('bch').getBoundingClientRect().bottom / innerHeight,
      bottom: document.querySelector('#brief .cap').getBoundingClientRect().top / innerHeight,
    };
  }
}
addEventListener('resize', briefViewport);
if (typeof ResizeObserver !== 'undefined') {
  const sizes = new ResizeObserver(briefViewport);
  sizes.observe($('bch'));
  sizes.observe(document.querySelector('#brief .cap'));
}
let bback = 'home'; const bSync = () => { const s = STEPS[S.n]; $('bt').textContent = s.t; $('bx').textContent = s.x; $('btag').textContent = s.tag || ''; $('bn').textContent = `${S.n + 1}／${STEPS.length}`; $('bPv').disabled = S.n === 0; $('bNe').textContent = S.n === STEPS.length - 1 ? '看完了' : '下一步'; document.querySelectorAll('#bch button').forEach((b, i) => b.setAttribute('aria-pressed', i === s.c)); view.refs.forEach((r) => r.stop()); briefViewport(); say(s.x, true); };
function openBrief(from) { if (!ensureView()) return; bback = from; snd.unlock(); S = new Brief(); playing = false; S.names.forEach((n, i) => view.label(i, n, i % 3 === 0, false)); $('bch').innerHTML = CHAPTERS.map((c, i) => `<button data-c="${i}">${c}</button>`).join(''); S.hold = false; $('bHo').textContent = '暫停'; back = []; show('brief'); bSync(); }
function closeBrief() { try { speechSynthesis.cancel(); } catch { /* 略 */ } view.refs.forEach((r) => r.stop()); S = null; relabel(); show(bback === 'room' && !room ? 'rooms' : bback); }
const bGoTo = (n) => { if (n >= STEPS.length) return closeBrief(); S.go(n); bSync(); };
$('bBr').onclick = () => openBrief('home'); $('hBr').onclick = () => openBrief('host'); $('bRb').onclick = () => openBrief('room'); $('bCl').onclick = closeBrief; $('bNe').onclick = () => bGoTo(S.n + 1); $('bPv').onclick = () => bGoTo(S.n - 1); $('bAg2').onclick = () => bGoTo(S.n); $('bHo').onclick = () => { S.hold = !S.hold; $('bHo').textContent = S.hold ? '繼續' : '暫停'; try { S.hold ? speechSynthesis.pause() : speechSynthesis.resume(); } catch { /* 略 */ } };
$('bch').onclick = (e) => { const b = e.target.closest('button'); if (b) bGoTo(STEPS.findIndex((s) => s.c === +b.dataset.c)); };
addEventListener('keydown', (e) => { if (screen !== 'brief') return; if (e.code === 'ArrowRight' || e.code === 'PageDown') bGoTo(S.n + 1); else if (e.code === 'ArrowLeft' || e.code === 'PageUp') S.n && bGoTo(S.n - 1); else if (e.code === 'Escape') closeBrief(); });
function briefFrame() {
  for (const e of S.events.splice(0)) { if (e.k === 'goal') { view.flash(1 - e.team); view.burst(0, RING.y, attackDir(e.team) * RING.z, 110, [e.team ? 0x6fc0ff : 0xff8d7f, 0xffd23e, 0xffffff], 4, 2.5); snd.goal(1); } else if (e.k === 'bump') { const d = S.d[e.i]; snd.hit(3, 0); view.burst(d.x, d.y, d.z, 24, 0xffc36b, 2.4); } else if (e.k === 'go') snd.beep(1); else if (e.k === 'bad') snd.whistle(); else if (e.k === 'spin') { snd.tone('sawtooth', 60, 190, 1.4, 0.08); } else if (e.k === 'ok') snd.blip(1400); }
  S.hi.length ? S.names.forEach((n, i) => view.label(i, n, i % 3 === 0, S.hi.includes(i))) : S.names.forEach((n, i) => view.label(i, n, i % 3 === 0, false));
  const b = $('bbig'); if (b.textContent !== S.big) b.textContent = S.big; $('bp').style.transform = `scaleX(${Math.min(1, S.t / S.dur)})`; let sp = false; try { sp = speechSynthesis.speaking; } catch { /* 略 */ } if (S.end && !S.hold && !sp && S.n < STEPS.length - 1) bGoTo(S.n + 1);
}

// ── AI 裁判 ──
let rt = 0, recallId = null, zh = null;
const loadV = () => { try { const v = speechSynthesis.getVoices().filter(x => x.localService === true); zh = v.find((x) => /zh[-_]TW/i.test(x.lang)) || v.find((x) => /^zh/i.test(x.lang)) || null; } catch { /* 沒有語音功能 */ } }; loadV(); try { speechSynthesis.onvoiceschanged = loadV; } catch { /* 略 */ }
function say(t, urgent) { if (intro || background || !set.voice || !zh || set.volume === 0) return; try { if (urgent || speechSynthesis.pending) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = zh; u.lang = zh.lang; u.rate = 1.15; u.volume = Math.min(1, set.volume / 70); speechSynthesis.speak(u); } catch { /* 略 */ } }
function referee(kind, team, text, o = {}) {
  $('rft').textContent = text;
  recallId = o.recall ?? null;
  const c = $('refc');
  c.style.setProperty('--f', kind === 'goal' ? `var(--${team ? 'b' : 'r'})` : 'var(--y)');
  c.className = 'on';
  rt = kind === 'goal' ? 2.6 : 3;
  if (set.ref && o.say !== false) say(o.say || text, o.urgent);
}

let crowdTimer;
function stopEffects() {
  clearTimeout(crowdTimer);
  rum.clear(); snd.motor(false); snd.crowd(0);
  try { speechSynthesis.cancel(); } catch { /* 略 */ }
}
function releaseSession() {
  stopEffects();
  S?.close();
  S = null; playing = false; hostWatch = 0; turn = null; endT = 0; rt = 0; recallId = null;
  view?.refs.forEach(r => r.stop());
  $('tl').classList.remove('guideStick');
  $('trr').classList.remove('guideStick');
  inp.reset();
  $('flightStatus').hidden = true;
  $('refc').className = ''; $('big').classList.remove('on');
}
function begin(s) {
  releaseSession();
  if (!ensureView()) {
    if (!s.local) exitRoom(isHost ? 'host' : 'home');
    return;
  }
  S = s;
  setView(s.learn ? ['side', 'side', 'chase', 'chase', 'pilot'][s.opt.lv] : s.cfg.manual ? 'side' : s.opt.mode === 'def' ? 'pilot' : set.cam);
  view.snapCam = 1;
  playing = s.slot >= 0;
  if (!s.local && s.slot < 0) hostWatch = room.id;
  back = []; $('feed').replaceChildren(); aimT = 0;
  show('');
  if (playing) snd.unlock();
  if (!background && !S.held) snd.crowd(0.05);
  names();
}
function startLocal(o, slot, fromEntry = false) {
  const session = new LocalSession(o, slot, intro ? '我' : myName());
  session.fromEntry = fromEntry;
  begin(session);
}
function quit() {
  if (S?.local) {
    const toEntry = S.fromEntry || (S.learn && directEntry);
    releaseSession(); back = []; relabel();
    show(toEntry ? 'studentEntry' : 'home');
  }
  else exitRoom(isHost ? 'host' : directEntry ? 'studentEntry' : 'home');
}
const relabel = () => demo && demo.names.forEach((n, i) => view.label(i, n, false, false));
const names = () => { if (S) S.names.forEach((n, i) => view.label(i, n, S.opt.mode === 'standard' && i % 3 === 0, i === S.slot)); };

// ── 設定與手把測試 ──
function setScreen() {
  $('layoutOptions').hidden = controls.fixedLayout;
  $('layoutNote').textContent = controls.fixedLayout
    ? (directEntry ? '學生入口全程使用美國手 Mode 2。' : '本次飛行固定使用美國手 Mode 2。') +
      '左手升降和轉向，右手前後和橫移。只有進階油門要手動控高。'
    : '新手任務、進階油門與教室固定使用美國手。只有進階油門要手動控高。';
  if (!controls.fixedLayout) seg($('lay'), Object.entries(LAYOUT).map(([k, v]) => [k, v.name, `左：${v.left}<br>右：${v.right}`]), set.layout, (v) => { set.layout = v; set.customLayout = true; save(); });
  seg($('gfx'), [['auto', '自動'], ['low', '省電'], ['mid', '一般'], ['high', '精緻']], set.gfx, (v) => { set.gfx = v; if (view) { view.q = 1; view.resize(); } save(); });
}
document.querySelectorAll('[data-s]').forEach((e) => { const k = e.dataset.s, up = () => document.querySelectorAll(`[data-s=${k}]`).forEach((x) => { x.value = set[k]; x.nextElementSibling.textContent = set[k] ? set[k] + '%' : '關'; }); up(); e.oninput = () => { set[k] = +e.value; up(); save(); if (k === 'rumble') { rum.clear(); if (set.rumble > 0) rum.pulse(180, 0.7, 0.6); } else { snd.unlock(); snd.blip(); } }; });
document.querySelectorAll('[data-c]').forEach((e) => { e.checked = set[e.dataset.c]; e.onchange = () => { set[e.dataset.c] = e.checked; save(); }; });
$('rec').innerHTML = Object.entries(RECIPES).map(([k, r]) => `<button data-k="${k}">${r.name}<small>${r.hint}</small></button>`).join('');
$('rec').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; snd.unlock(); rum.clear(); const k = b.dataset.k; RECIPES[k].play(rum); ({ hit: () => snd.hit(4, 0), wall: () => snd.wall(3, 0), ring: () => snd.ring(3, 0), boost: () => snd.boost(), stun: () => snd.stun(), goal: () => snd.goal(1), lost: () => snd.goal(0), warn: () => snd.beep(0) })[k]?.(); };
function padScreen() { const s = rum.support(inp.pad), p = inp.pad; $('pn').textContent = !p ? (!window.isSecureContext && !navigator.getGamepads ? '這個網頁無法讀取手把。請使用學校的 HTTPS 入口，或改用鍵盤和觸控。' : '還沒偵測到手把。插上手把，按一個按鈕，再輕推搖桿。') : { no: '這支手把可以操作，但瀏覽器不提供震動。請改用 Chrome 或 Edge，或換一支手把。', single: '已連接，可使用單一強度震動。', dual: '已連接，支援雙馬達震動。', trigger: '已連接，支援雙馬達加扳機震動，撞擊時分得出左右。' }[s] + (p.mapping !== 'standard' ? '（按鍵對應不是標準格式，方向可能不對。）' : ''); const L = LAYOUT[controls.layout]; $('pl').innerHTML = `<b>${L.name}</b><br>左搖桿：${L.left}<br>右搖桿：${L.right}`; }

// ── 連線 ──
// 同一頁面的斷線復位意圖。只保存伺服器核發的座位憑證，不保存老師控制碼。
const resumeKey = isHost ? 'ch.watch.host' : 'ch.seat';
let ticket = null, teacherCode = '', reconnectTimer, conflictRetries = 0;
let pendingEntry = null, heldSeat = false;
function requestEntry(request) {
  if (pendingEntry || ticket?.leave) return toast('正在確認上一個操作，請稍候。');
  if (request.t === 'create') request.introRev = lobby.introRev;
  if (['join', 'quickjoin', 'wait'].includes(request.t)) request.classId = lobby.classId;
  if (net.send(request)) {
    pendingEntry = { cancelled: false };
    renderEntry();
  }
  else toast('還沒連上老師電腦，請稍後再試。');
}
try { if (online) ticket = JSON.parse(sessionStorage.getItem(resumeKey)); } catch { /* 隱私模式 */ }
function remember(value) {
  if (!value) heldSeat = false;
  ticket = value;
  try {
    if (value) sessionStorage.setItem(resumeKey, JSON.stringify(value));
    else sessionStorage.removeItem(resumeKey);
  } catch { /* 記憶體裡仍可復位 */ }
}

function forgetRoom() {
  releaseSession();
  room = null; meSlot = -1; hostWatch = 0; ownForm = ''; back = [];
  relabel();
}

function exitRoom(destination) {
  if (ticket) {
    // 直到伺服器確認以前保留「離開」，避免斷線重連又回到舊房間。
    remember({ ...ticket, leave: true });
    net.send({ t: 'leave', uid: ticket.uid });
  }
  forgetRoom();
  if (destination === 'rooms') destination = lobbyScreen();
  if (destination === 'rooms') back = ['home'];
  show(destination);
}

function lockHost(message = '') {
  clearTimeout(reconnectTimer);
  teacherCode = '';
  pendingEntry = null;
  const ws = net.ws;
  net.ws = null; net.up = false;
  ws?.close();
  remember(null); forgetRoom();
  controller.clear();
  rooms = [];
  $('authHint').textContent = message;
  $('authGo').disabled = false;
  show('auth');
  $('teacherCode').focus();
}

const net = {
  ws: null, up: false,
  send(o) {
    if (!this.up || this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(o));
    return true;
  },
  rename() { if (!ticket) this.send({ t: 'name', name: myName() }); },
  open() {
    if (!online || (isHost && !teacherCode)) return;
    clearTimeout(reconnectTimer);
    this.ws?.close();
    const w = this.ws = new WebSocket(location.origin.replace(/^http/, 'ws'));
    w.onopen = () => {
      if (w !== this.ws) return w.close();
      w.send(JSON.stringify({ t: 'hello', name: myName(), host: isHost,
        code: isHost ? teacherCode : undefined, resume: ticket }));
    };
    w.onclose = () => {
      if (this.ws !== w) return;
      const was = this.up;
      pendingEntry = null;
      this.ws = null; this.up = false;
      if (queueIntent) queueIntent.retry = true;
      status();
      if (intro) {
        forgetRoom();
        show('introClass');
      } else if (ticket && !ticket.leave) {
        forgetRoom();
        show('recover');
      } else if (was) toast('和老師電腦的連線中斷，正在重連…');
      if (isHost && screen === 'auth') {
        $('authHint').textContent = '連線中斷，正在重試。';
        $('authGo').disabled = false;
      }
      reconnectTimer = setTimeout(() => this.open(), 1500);
    };
    w.onmessage = (e) => {
      if (w === this.ws) this.on(JSON.parse(e.data));
    };
  },
  on(m) {
    if (m.t === 'campus') { controller?.info(m); return; }
    if (m.t === 'denied') return lockHost('請在伺服器電腦輸入本次啟動的老師控制碼。');
    if (m.t === 'hi') {
      if (isHost && !m.host) return lockHost('這個連線沒有老師權限。');
      if (m.status === 'busy' && heldSeat && (screen === 'recover' || ticket?.leave) && conflictRetries++ < 12) {
        // 舊連線可能還在等心跳逾時。只允許斷線中的原頁面短暫重試。
        this.ws.close();
        return;
      }
      conflictRetries = 0;
      this.up = true;
      syncClassInfo(m);
      status();
      controller?.info(m);
      if (m.status === 'seat' || m.status === 'watch') {
        if (ticket?.leave) this.send({ t: 'leave', uid: ticket.uid });
        return;
      }
      const leaving = ticket?.leave;
      remember(null);
      if (isHost && !S?.brief) show('host');
      else if (screen === 'recover') { back = ['home']; show(lobbyScreen()); }
      if (!leaving && m.status === 'busy') toast('原分頁仍在使用這個座位，請回原分頁操作。');
      if (!leaving && m.status === 'lost') toast('座位或房間已失效，請重新加入。');
      return;
    }
    if (m.t === 'left') {
      if (ticket?.leave && m.uid === ticket.uid) { remember(null); renderEntry(); }
      return;
    }
    if (m.t === 'rooms') {
      rooms = m.l;
      syncClassInfo(m);
      if (isHost) controller.list(rooms, m.n, !!m.held, m);
      else {
        if (screen === 'rooms' && classMode) show('studentEntry');
        if (screen === 'studentEntry' && lobby.self && queueIntent && !pendingEntry) {
          // 只重排原班的原名額，避免重連後加入另一堂課。
          if (lobby.classId !== queueIntent.classId) {
            lobby.self = ''; queueIntent = null;
          } else if (queueIntent.retry && lobby.teacher) {
            queueIntent.retry = false;
            requestEntry({ t: 'wait', name: lobby.self });
          }
        }
        roomList();
        renderEntry();
      }
      return;
    }
    if (m.t === 'waiting') {
      pendingEntry = null;
      if (m.name) entered();
      lobby.self = m.name;
      queueIntent = m.name ? { classId: lobby.classId, retry: false } : null;
      renderEntry();
      return;
    }
    if (m.t === 'msg') {
      if (isHost) controller.cancelAppend();
      pendingEntry = null;
      renderEntry();
      return toast(m.m);
    }
    if (m.t === 'closed' || m.t === 'watchEnd') {
      if (m.uid !== ticket?.uid) return;
      const leaving = ticket.leave;
      remember(null);
      if (leaving) return;
      forgetRoom();
      toast(m.t === 'closed' ? '房間已經關閉。' : '比賽已停止。', true);
      if (!isHost) back = ['home'];
      return show(isHost ? 'host' : lobbyScreen());
    }
    if (ticket?.leave) return;
    if (m.t === 's') {
      if (S && !S.local) {
        const held = S.held;
        S.snap(m, background || !!screen);
        if (held !== S.held) {
          inp.reset();
          inp.playing = playing && !screen && !S.held;
          $('collect').hidden = !S.held;
          $('tch').hidden = true;
          if (S.held) {
            if (playing && ['pause', 'set', 'pad'].includes(screen)) { back = []; show(''); }
            stopEffects();
            $('big').classList.remove('on');
            $('refc').className = '';
          }
        }
      }
      return;
    }
    if (m.t === 'room') {
      const cancelled = pendingEntry?.cancelled;
      lobby.self = ''; queueIntent = null;
      pendingEntry = null;
      const incoming = { id: m.r.id, uid: m.r.uid, seat: m.seat, watch: m.me < 0 };
      if (ticket?.uid === m.r.uid && ticket.dismissedGame && ticket.dismissedGame === m.r.game && m.r.state === 'end') {
        incoming.dismissedGame = ticket.dismissedGame;
      }
      if (cancelled) {
        remember({ ...incoming, leave: true });
        this.send({ t: 'leave', uid: m.r.uid });
        return;
      }
      entered();
      const confirm = m.seat && m.seat !== ticket?.seat;
      room = m.r; meSlot = m.me;
      heldSeat = meSlot >= 0;
      remember(incoming);
      if (confirm) this.send({ t: 'confirmSeat', seat: m.seat });
      if (S && !S.local) {
        if (room.state === 'lobby') releaseSession();
        else if (room.state === 'play' && room.game === S.game) {
          S.names = room.names;
          names();
        }
      }
      roomScreen();
      if (!S && meSlot >= 0 && room.state !== 'play' && screen !== 'room') {
        back = ['home']; show('room');
      }
      return;
    }
    if (m.t === 'go' && room && m.game === room.game) {
      if (S?.game === m.game || ticket?.dismissedGame === m.game && room.state === 'end') return;
      begin(new NetSession(net, { game: m.game, opt: m.opt, names: m.names, held: room.state === 'play' && room.held }, meSlot));
    }
  },
};

function renderEntry() {
  if (entry && screen === 'studentEntry') {
    entry.update({ ...lobby, up: net.up, rooms, busy: !!pendingEntry || !!ticket?.leave });
  }
}
const entry = !isHost && installEntry({
  currentName: () => $('nm').value.trim(),
  saveName(name) {
    className = lobby.roster.includes(name) ? name : '';
    $('nm').value = name;
    guide.progress();
  },
  enter(message) { if (ensureView()) requestEntry(message); },
  wait(name) { if (ensureView()) requestEntry({ t: 'wait', name }); },
  cancel() {
    queueIntent = null;
    if (!net.up) { lobby.self = ''; renderEntry(); return; }
    requestEntry({ t: 'cancelWait' });
  },
  // 同一台裝置輪流操作。沒有開賽時，下一位按新手任務也從第一關開始。
  learn() {
    const guest = !$('nm').value.trim();
    guide.startPilot(guest);
    openTasks(guest ? 0 : undefined);
  },
  manual: manualPractice,
  practice() { startLocal({ mode: 'standard', court: 'small', goal: 'easy', minutes: 1, sets: 1, ai: 0, timed: true }, 0, true); },
  home() { guide.startPilot(false); back = []; show('home'); },
});
$('authForm').onsubmit = e => {
  e.preventDefault();
  teacherCode = $('teacherCode').value.trim().toUpperCase();
  $('teacherCode').value = '';
  $('authHint').textContent = '正在確認老師權限…';
  $('authGo').disabled = true;
  net.open();
};
$('hLock').onclick = () => lockHost();
$('cancelResume').onclick = () => exitRoom(isHost ? 'host' : directEntry ? 'studentEntry' : 'home');
function status() {
  $('hOffline').hidden = net.up;
  $('bJoin').disabled = !net.up;
  if (screen === 'introClass') renderIntro();
  renderEntry();
  $('quickJoin').disabled = !net.up;
  $('joinState').textContent = !online ? '請開老師給的網址' : net.up ? '和同學一起上場' : '正在連線到老師電腦…';
  if (!intro && screen === 'lessonEnd' && $('learnNext').dataset.next === '-1') {
    $('learnNext').textContent = net.up ? '前往教室比賽' : '挑戰自己比賽';
  }
}
function roomRow(r, buttons, caption = '', signals = '') {
  const state = r.state === 'lobby' ? '等待中' : r.state === 'play' && r.held ? '集合中'
    : r.result ? stageName({ ...r.result, state: 'end' }) + '　' + scoreLine(r.result) : '比賽中 ' + r.score.join('：');
  const offline = r.slots.filter(c => c?.off).length;
  const online = r.slots.filter(Boolean).length - offline;
  const title = r.managed ? r.name : '第 ' + r.id + ' 場 · ' + r.name;
  return `<div class="room"><div><b>${esc(title)}</b><small>${optText(r.opt)}</small>
    <small>${online} 人／6${offline ? '（' + offline + ' 席重連中）' : ''}　${state}</small>
    ${caption ? '<small class="roomNote">' + esc(caption) + '</small>' : ''}
    ${signals ? '<small class="roomSignals">' + esc(signals) + '</small>' : ''}</div>
    <div class="act" data-id="${r.id}">${buttons}</div></div>`;
}
// 只替換有變動的資料或操作列。其他場學生報到時，不中斷正在按住的按鈕。
function updateList(el, html) {
  const next = document.createElement('template');
  next.innerHTML = html;
  const rows = new Map(Array.from(el.children, row => [row.lastElementChild.dataset.id, row]));
  for (const row of Array.from(next.content.children)) {
    const id = row.lastElementChild.dataset.id, prev = rows.get(id);
    if (!prev) { el.append(row); continue; }
    rows.delete(id);
    if (!prev.firstElementChild.isEqualNode(row.firstElementChild)) prev.firstElementChild.replaceWith(row.firstElementChild);
    const buttons = prev.lastElementChild;
    if (buttons.isEqualNode(row.lastElementChild)) continue;
    const action = buttons.contains(document.activeElement) && document.activeElement.dataset.a;
    buttons.replaceWith(row.lastElementChild);
    if (action) prev.querySelector('[data-a="' + action + '"]:not(:disabled)')?.focus({ preventScroll: true });
  }
  for (const row of rows.values()) row.remove();
}
function roomList() {
  const managed = rooms.filter(r => r.managed);
  const available = managed.filter(r => r.state !== 'play' && r.slots.some(s => !s));
  $('quickArea').hidden = !managed.length && !classMode;
  $('quickJoin').disabled = !net.up || !available.length;
  $('seatCall').textContent = available.length ? '老師已經開好場地了！' : joinAdvice(rooms.map(r => ({
    state: r.state, managed: r.managed, online: r.slots.filter(Boolean).length, offline: 0,
  })));
  $('seatCall').nextElementSibling.hidden = !available.length;
  $('createOwn').hidden = classMode;
  $('rn').textContent = rooms.length || classMode ? '' : '現在還沒有房間，可以自己開一間。';
  updateList($('rl'), rooms.map((r) => roomRow(r, `<button class="go" data-a="join" ${r.state === 'play' || r.slots.every(Boolean) ? 'disabled' : ''}>加入</button><button data-a="watch" ${r.state === 'lobby' ? 'disabled' : ''}>觀戰</button>`)).join(''));
}
$('quickJoin').onclick = () => { snd.unlock(); requestEntry({ t: 'quickjoin' }); };
$('rl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; snd.unlock(); requestEntry({ t: b.dataset.a, id: +b.parentNode.dataset.id }); };
const mk = { ...opts }; optForm($('rc'), mk); $('bMk').onclick = () => requestEntry({ t: 'create', name: myName() + '的房間', opt: mk, slot: 0 });
$('bLv').onclick = () => exitRoom('rooms');
let ownForm = '';
function roomScreen() {
  if (!room || meSlot < 0) return;
  const match = room.match;
  const fixed = room.managed && (room.assignment === 'random' || !!match);
  const teamLabel = blue => match ? (blue ? match.blue : match.red) + ' 隊 · ' : '';
  const own = !room.managed && room.owner === meSlot;
  const blue = meSlot >= 3, std = room.opt.mode === 'standard', defend = std && meSlot % 3 !== 0;
  const ready = !!room.slots[meSlot]?.ready;
  $('ro').textContent = match ? '第 ' + match.round + ' 輪 · ' + room.name : room.managed ? room.name : '第 ' + room.id + ' 場 · ' + room.name;
  $('ri').textContent = optText(room.opt);
  $('myRole').style.color = blue ? 'var(--b)' : 'var(--r)';
  $('myRole').textContent = teamLabel(blue) + TEAM_NAME[+blue] + ' · ' + (std ? defend ? '防守' : '前鋒' : '飛手') + ' ' + (meSlot % 3 + 1) + ' 號';
  $('roleTask').textContent = defend ? '守住' + (blue ? '藍' : '紅') + '環，在環前把球擋開。' :
    '穿過' + (blue ? '紅' : '藍') + '環得分，再退回自己的半場。';
  $('seatReady').hidden = !room.managed;
  $('seatReady').setAttribute('aria-pressed', String(ready));
  $('seatReady').textContent = ready ? '✓ 準備好了，等老師' : '我準備好了';
  const focusedSlot = $('tms').contains(document.activeElement) ? document.activeElement.dataset.k : null;
  $('tms').innerHTML = [0, 1].map((t) => `<div class="team" style="--c:var(--${t ? 'b' : 'r'})"><h3>${teamLabel(t)}${TEAM_NAME[t]}</h3>${[0, 1, 2].map((i) => { const k = t * 3 + i, s = room.slots[k], role = room.opt.mode === 'standard' ? (i ? '防守' : '★ 前鋒') : '飛手'; return `<button class="slot ${k === meSlot ? 'me' : ''}" data-k="${k}" ${(s || fixed) && k !== meSlot ? 'disabled' : ''}>${s ? esc(s.n) + (s.off ? '（斷線）' : s.ready ? ' ✓' : '') : '空位'}<span>${s ? role : role + '，電腦代打'}</span></button>`; }).join('')}</div>`).join('');
  if (focusedSlot != null) $('tms').querySelector('[data-k="' + focusedSlot + '"]:not(:disabled)')?.focus({ preventScroll: true });
  $('rh').textContent = match ? '隊友固定。換輪時會自動換對手和位置，請先看自己是哪一色、要做什麼，再按準備。' : fixed ? '老師已經分好隊。看清楚自己的隊伍和任務，再按準備。' : room.managed ? '換位置請點空位，再按準備。等老師開始比賽。' : own ? '你是房主。點空位可以換位置，人到齊就開始。' : '點空位可以換位置。等房主或老師開始。'; $('bSt').hidden = !own; const k = own ? 'own' + room.id : ''; if (k !== ownForm) { ownForm = k; $('roo').innerHTML = ''; if (own) optForm($('roo'), { ...room.opt }, (o) => net.send({ t: 'opt', opt: o })); }
}
$('seatReady').onclick = () => {
  if (room?.managed && room.slots[meSlot]) net.send({ t: 'ready', value: !room.slots[meSlot].ready });
};
$('tms').onclick = (e) => { const b = e.target.closest('.slot'); if (b && !room?.match && +b.dataset.k !== meSlot) net.send({ t: 'slot', slot: +b.dataset.k }); }; $('bSt').onclick = () => { snd.unlock(); net.send({ t: 'start' }); };

// ── 老師主控台 ──
const controller = isHost ? installController({
  net, toast, optForm, optText, roomRow, updateList,
  async watch(id) {
    snd.unlock();
    if (!view) {
      if (!$('loadingView').hidden) return;
      const ws = net.ws, uid = rooms.find(r => r.id === id)?.uid;
      $('loadingView').hidden = false;
      try {
        // 先顯示提示，準備好繪圖資源再訂閱比賽，避免載入期間累積舊的快照。
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (ws !== net.ws || screen !== 'host' || !ensureView()) return;
        if (view.r.compileAsync) await view.r.compileAsync(view.s, view.cam);
        if (ws !== net.ws || screen !== 'host' || !rooms.some(r => r.uid === uid && r.state !== 'lobby')) return;
      } catch {
        return toast('無法啟用 3D 觀戰，仍可開啟記分板查看比分。');
      } finally {
        $('loadingView').hidden = true;
      }
    }
    requestEntry({ t: 'watch', id });
  },
}) : null;
$('hbk').onclick = () => exitRoom(isHost ? 'host' : 'rooms');

// ── 觸控 ──
const T = inp.touch; bindStick($('tl'), (x, y) => { T.lx = x; T.ly = y; }); bindStick($('trr'), (x, y) => { T.rx = x; T.ry = y; }); $('tb').onpointerdown = () => { T.b = 1; }; $('tb').onpointerup = $('tb').onpointercancel = () => { T.b = 0; };
addEventListener('pointerdown', (e) => { snd.unlock(); if (e.pointerType === 'touch' && inp.source !== 'touch') inp.source = 'touch'; }, true); addEventListener('keydown', () => snd.unlock(), { once: true });

// ── 事件 → 手感 ──
const E = { eL: 0, eR: 0, eT: 0, eB: 0 }, feed = (h) => { const d = document.createElement('div'); d.innerHTML = h; $('feed').append(d); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => d.remove(), 5000); };
const big = (a, b = '') => { const e = $('big'); e.innerHTML = a + (b ? `<small>${b}</small>` : ''); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); };
const who = (i, name) => `<b style="color:var(--${i < 3 ? 'r' : 'b'})">${esc(name ?? S.names[i])}</b>`;
function bump(me, nx, ny, nz, p) { const s = Math.sin(me.yaw), c = Math.cos(me.yaw), side = nx * c - nz * s, fr = -nx * s - nz * c; if (side < -0.35) E.eL = p; if (side > 0.35) E.eR = p; if (fr > 0.5 || ny > 0.5) E.eT = p; if (fr < -0.5 || ny < -0.5) E.eB = p; view.shake = Math.max(view.shake, p * 1.2); return side; }
function pan(d) { const me = S.me(); if (!me) return Math.max(-1, Math.min(1, d.z / 7)); const s = Math.sin(me.yaw), c = Math.cos(me.yaw), x = d.x - me.x, z = d.z - me.z; return Math.max(-0.9, Math.min(0.9, (x * c - z * s) / 3)); }
function event(e) {
  const ring = S.cfg.ring || RING;

  const actor = e.name ?? S.names[e.id];
  const me = S.me(), my = me ? me.id : -1, V = S.view, near = (d) => (me ? Math.max(0.12, 1 - Math.hypot(d.x - me.x, d.y - me.y, d.z - me.z) / 9) : 0.6), mt = me ? me.team : -1;
  switch (e.k) {
    case 'wall': case 'floor': case 'ring': { const d = V[e.id]; if (e.id === my) { RECIPES[e.k === 'ring' ? 'ring' : 'wall'].play(rum, e.v); rum.touch(30); const sd = bump(me, -e.nx, -e.ny, -e.nz, Math.min(1, e.v / 6)); snd[e.k === 'ring' ? 'ring' : 'wall'](e.v, sd * 0.6); } else snd[e.k === 'ring' ? 'ring' : 'wall'](e.v * near(d) * 0.6, pan(d)); view.burst(d.x - e.nx * BALL_R, d.y - e.ny * BALL_R, d.z - e.nz * BALL_R, Math.min(14, 3 + e.v * 3), e.k === 'ring' ? 0xffe9a0 : 0xcfe6ea, 1.6); break; }
    case 'hit': { const a = V[e.a], b = V[e.b], mine = e.a === my || e.b === my; if (mine) { const g = e.a === my ? 1 : -1, sd = bump(me, e.nx * g, e.ny * g, e.nz * g, Math.min(1, 0.25 + e.v / 6)); RECIPES.hit.play(rum, e.v, sd); rum.touch(40 + e.v * 12); snd.hit(e.v, sd * 0.7); } else snd.hit(e.v * near(a) * 0.7, pan(a)); view.burst((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.min(30, 6 + e.v * 5), 0xffc36b, 2.4); break; }
    case 'boost': if (e.id === my) { RECIPES.boost.play(rum); snd.boost(); } break;
    case 'stun': if (e.id === my) { RECIPES.stun.play(rum); rum.touch([200, 60, 80]); snd.stun(); view.shake = 1.6; big('失控！'); } else { snd.stun(); if (e.by === my) { rum.pulse(70, 0.5, 0.8, { at: 160, shape: 'flat' }); big('撞停！', esc(actor)); } } feed(`${who(e.by, e.byName)} 撞停 ${who(e.id, actor)}`); view.burst(V[e.id].x, V[e.id].y, V[e.id].z, 40, 0xff9a4a, 3.4); break;
    case 'goal': { const z = attackDir(e.team) * ring.z; view.flash(1 - e.team); view.burst(0, ring.y, z, 130, [e.team ? 0x6fc0ff : 0xff8d7f, 0xffd23e, 0xffffff], 4, 2.5); snd.crowd(0.22); clearTimeout(crowdTimer); crowdTimer = setTimeout(() => snd.crowd(0.05), 1600); feed(`${who(e.id, actor)} 進球`); referee('goal', e.team, `${e.team ? '藍' : '紅'}方得分！`, { at: e.team === 0 ? 1 : 0, say: `${e.team ? '藍' : '紅'}方得分，${S.meta.sc[0]} 比 ${S.meta.sc[1]}` }); if (e.team === mt) { snd.goal(1); if (e.id === my) { RECIPES.goal.play(rum); rum.touch([60, 40, 60, 40, 220]); big('進球！'); } else { rum.pulse(90, 0.4, 0.5, { shape: 'flat' }); rum.pulse(90, 0.4, 0.5, { at: 150, shape: 'flat' }); } } else { snd.goal(mt < 0); if (mt >= 0) RECIPES.lost.play(rum); else big(`<span style="color:var(--${e.team ? 'b' : 'r'})">${TEAM_NAME[e.team]}進球</span>`, esc(actor)); } break; }
    case 'rise': if (S.train) { snd.tone('sawtooth', 55, 130, 1.2, 0.12); snd.noise(1.2, 0.12, 300); rum.pulse(900, 0.22, 0, { shape: 'rise' }); } break;
    case 'home': view.snapCam = 1; snd.blip(700); break;
    case 'tgoal': RECIPES.goal.play(rum); rum.touch([60, 40, 60, 40, 220]); snd.goal(1); view.burst(e.x, e.y, e.z, 110, [0x6fc0ff, 0xffd23e, 0xffffff], 4, 2.5); big('穿過去了！', `${e.n}／${LEVELS.atk[S.opt.lv].n}`); referee('goal', 0, '得分！'); break;
    case 'shot': snd.whistle(); feed(`第 ${e.n} 球`); break;
    case 'tsave': RECIPES.goal.play(rum); snd.goal(1); view.burst(e.x, e.y, e.z, 50, [0xffd23e, 0xffffff], 3.4); big('擋下來了！'); referee('save', 0, '守門成功', { say: false }); break;
    case 'tmiss': RECIPES.lost.play(rum); snd.goal(0); big('被進了'); referee('goal', 1, '藍隊得分', { say: '進球' }); break;
    case 'pushed': snd.whistle(); if (e.id === my) rum.pulse(300, 0.8, 0.4, { shape: 'flat' }); referee('warn', 0, '不能停在球門裡', { urgent: true }); break;
    case 'recall': { // 得分後沒有回場
      const mine = e.id === my;
      if (S.meta.d?.[e.id]?.[14] || (me && (e.id < 3 ? 0 : 1) !== mt)) break;
      if (!mine && rt > 0 && recallId === my) break;
      referee('warn', 0, mine ? `${actor}，請回半場！` : `${actor} 還沒回場`, {
        recall: e.id, urgent: mine, say: mine || S.meta.h?.[e.id] || !me ? `${actor}，請退回己方半場` : false,
      });
      if (mine) { snd.whistle(); RECIPES.warn.play(rum); rum.touch([80, 50, 80]); }
      break; }
    case 'armed': if (e.id === my || (e.team === mt && S.opt.mode === 'standard')) { rum.pulse(60, 0, 0.6, { shape: 'flat' }); snd.blip(1568); } break;
    case 'nogoal': if (e.id === my) { if (e.why !== 'role') referee('warn', 0, '還沒回到己方半場，不算分！', { urgent: true }); rum.pulse(260, 0.5, 0, { shape: 'flat' }); snd.tone('square', 180, 140, 0.3, 0.1); toast(e.why === 'role' ? '你是防守，穿環不算分。' : S.opt.mode === 'standard' ? '本隊還有球機沒回場，這球不算。' : '要先回到己方半場，這球不算。'); } break;
    case 'warn': if (e.id === my) { RECIPES.warn.play(rum); snd.beep(0); toast('不要停在自家球門裡，快出來！'); } break;
    case 'foul': {
      const outcome = isTimedMatch(S.opt) ? '本場只記錄犯規' : e.awarded ? TEAM_NAME[e.to] + '得到罰球' : TEAM_NAME[e.to] + '已達罰球上限';
      referee('warn', 0, `${e.to ? '紅' : '藍'}方違規，${outcome}`, { urgent: true, at: e.why === 'ring' ? 1 - e.to : e.to });
      feed(`${who(e.id, actor)} 犯規，${outcome}`); snd.whistle();
      if (e.id === my) {
        rum.pulse(300, 0.8, 0.4, { shape: 'flat' });
        big('犯規！', e.why === 'ring' ? '停在自家球門裡太久' : '本隊還沒全部回過半場');
      }
      break;
    }
    case 'save': if (e.id === my) { rum.pulse(120, 0.3, 0.8, { at: 120 }); big('擋得好！'); snd.blip(1046); } feed(`${who(e.id, actor)} 守住球門`); break;
    case 'beep': big(e.n); snd.beep(0); rum.pulse(60, 0.2, 0.4, { shape: 'flat' }); break; case 'go': big('開始！'); snd.beep(1); rum.pulse(200, 0.5, 0.7); break; case 'tick': snd.tick(); if (e.n <= 3) rum.pulse(40, 0, 0.4, { shape: 'flat' }); break;
    case 'whistle': snd.whistle(1); break; case 'golden': big('黃金球', '下一球決勝負'); snd.whistle(); break; case 'shootout': big('點球大戰'); break;
    case 'penalty': big(e.so ? '點球' : '罰球', `<span style="color:var(--${e.team ? 'b' : 'r'})">${TEAM_NAME[e.team]}</span>，10 秒內穿環`); snd.whistle(); break;
    case 'penend': big(e.ok ? '進了！' : '沒進'); snd.goal(e.ok); view.dirT = 0; if (e.ok) { view.flash(1 - e.team); view.burst(0, ring.y, attackDir(e.team) * ring.z, 100, [0xffd23e, 0xffffff], 4, 2); } break;
    case 'setend': big(e.w < 0 ? '這局平手' : `${TEAM_NAME[e.w]}拿下這局`, '下一局馬上開始'); break; case 'end': turn = null; if (S.learn) snd.goal(1); else snd.whistle(1); break;
  }
}
let endT = 0;
function results() {
  if (S.learn) {
    guide.finish(S.opt.lv, net.up);
    back = [];
    show('lessonEnd');
    return;
  }
  if (S.train) return trainEnd();
  const m = S.meta, w = m.w, me = S.me(); if (S.opt.mode === 'free') return; const st = m.s; if (!st) return; const std = S.opt.mode === 'standard';
  $('eh').innerHTML = w < 0 ? '平手' : me ? (w === me.team ? '你們贏了！' : `${TEAM_NAME[w]}獲勝`) : `${TEAM_NAME[w]}獲勝`; $('eh').style.color = w < 0 ? '' : `var(--${w ? 'b' : 'r'})`; $('es').textContent = (S.opt.sets > 1 ? `局數 ${m.st[0]}：${m.st[1]}` : `比數 ${m.sc[0]}：${m.sc[1]}`) + (m.so ? `，點球 ${m.so[0]}：${m.so[1]}` : ''); $('ex').textContent = std ? '犯規' : '撞停';
  const rows = m.rows || st.map((v, i) => ({ ...v, i, n: S.names[i], bot: !m.h[i] }));
  const rank = r => r.g * 3 + r.s * 2 + r.k;
  $('et').replaceChildren();
  for (const row of [...rows].sort((a, b) => rank(b) - rank(a))) {
    const tr = $('et').insertRow();
    tr.className = row.i < 3 ? 'r' : 'b';
    if (row.i === S.slot && !row.bot) tr.classList.add('me');
    for (const value of [row.n + (row.bot ? '（電腦）' : ''), row.g, row.s, std ? row.f : row.k]) {
      tr.insertCell().textContent = String(value);
    }
  }
  const match = !S.local && meSlot >= 0 && room?.match;
  $('leagueEnd').hidden = !match;
  $('leagueEnd').textContent = match ? '第 ' + match.round + ' 輪 · ' + match.red + ' 對 ' + match.blue +
    (match.round === lobby.league?.rounds ? '　最後一輪完成，看看積分榜。' : '　留在這裡，下一輪會自動入座。') : '';
  $('bEx').textContent = S.fromEntry ? '回學生登入' : '離開';
  $('bAg').textContent = S.local ? '再來一場' : '回到房間'; $('bAg').hidden = !S.local && meSlot < 0; back = []; rum.clear(); show('end');
}


// ── 抬頭顯示 ──
const mc = $('map').getContext('2d'), fmt = (t) => { t = Math.max(0, Math.ceil(t)); return `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`; }; let lm = '';
function txt(id, v) { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; }
function hud(dt) {
  const ring = S.cfg.ring || RING, field = S.cfg.A || A;

  if (S.learn) {
    const touch = inp.source === 'touch' && playing;
    $('hud').classList.toggle('tc', touch);
    $('tch').hidden = !touch || !!screen;
    $('tr1').hidden = false;
    $('tb').hidden = true;
    guide.hud(S, touch && !screen, view);
    return;
  }
  const m = S.meta, me = S.me(); if (!m) return;
  if (rt > 0 && ((rt -= dt) <= 0 || (recallId !== null && (m.p !== 'play' || m.d?.[recallId]?.[14])))) {
    if (recallId !== null) { try { speechSynthesis.cancel(); } catch { /* 沒有語音功能 */ } }
    rt = 0; recallId = null; $('refc').className = '';
  }
  if (S.train) return hudTrain(dt, m, me);
  $('s1').hidden = false; const free = S.opt.mode === 'free', tch = inp.source === 'touch' && playing; $('hud').classList.toggle('tc', tch); $('tch').hidden = !tch || !!screen;
  txt('s0', m.sc[0]); txt('s1', free ? '–' : m.sc[1]); const tm = m.p === 'pen' ? (m.pn.live ? Math.ceil(m.pn.t) : '罰球') : fmt(m.p === 'count' ? S.opt.minutes * 60 : m.tm); txt('tm', free ? '練習' : tm); const label = m.ov ? '黃金球' : S.opt.sets > 1 ? `第 ${m.sn} 局　${m.st[0]}：${m.st[1]}` : MODES[S.opt.mode].name;
  const pen = isTimedMatch(S.opt) ? '到點收場' : m.so ? `點球 ${m.so[0]}：${m.so[1]}` : S.opt.mode === 'standard' ? `罰球 ${m.pe[0]}：${m.pe[1]}` : '';
  txt('st', free ? (S.cfg.manual ? '手動油門' : '自動定高') : pen ? label + '　' + pen : label);
  view.board(m.sc[0], free ? '-' : m.sc[1], free ? '練習' : tm); $('tm').style.color = !free && m.p === 'play' && m.tm < 10 ? 'var(--r)' : '';
  for (const k in E) { E[k] = Math.max(0, E[k] - dt * 2.4); $(k).style.opacity = E[k]; }
  const flag = me && m.flags?.[me.team];
  let status = '';
  if (m.p === 'play' && S.opt.mode === 'standard' && m.flags) {
    const notice = (f, i) => TEAM_NAME[i] + ' ' + f.angle + '°' +
      (f.pending ? (f.angle === 180 ? ' 進球，' : ' ') + f.pending + ' 台未回場' : ' 可進攻');
    status = me ? notice(flag, me.team) : m.flags.map(notice).join('　');
  }
  if (S.cfg.manual && me && m.p === 'play') {
    const percent = inp.source === 'kb' ? inp.keyThrottle : throttle(S.inp.t);
    status = '手動油門 ' + Math.round(percent * 100) + '%　水平平衡約 ' + Math.round(HOVER_THROTTLE * 100) + '%';
  } else if (me?.wash > 0.08 && m.p === 'play' && !flag?.pending) {
    status = '上方有下洗氣流，向旁邊移開';
  }
  $('flightStatus').hidden = !status;
  if (status) txt('flightStatus', status);
  for (const i of ['alt', 'arw', 'bot', 'msg', 'tr1']) $(i).hidden = !me; drawMap(me); if (!me) return;
  const std = S.opt.mode === 'standard', sc = !std || me.role === 0, tr = std ? !flag?.pending : me.armed, dir = attackDir(me.team); let t = '', c = '';
  if (m.p === 'play') { if (me.ringT > 0.3) { t = '離開自家球門！'; c = 'bad'; } else if (!(m.d?.[me.id]?.[14] ?? me.armed)) { t = '先退回自己的半場'; c = 'no'; } else if (std && !tr) { t = '等隊友回到己方半場'; c = 'no'; } else if (sc) { t = free ? '穿過藍色球門環' : `可以進攻，穿過${me.team ? '紅' : '藍'}色球門`; c = 'go'; } else { t = `擋住對方前鋒 ${S.names[(1 - me.team) * 3]}`; c = 'go'; } } else if (m.p === 'pen') { t = me.id === m.pn.sid ? '你來罰球！10 秒內穿環' : me.id === m.pn.did ? '你來守門！' : '看隊友表現'; c = 'no'; } else if (m.p === 'pause') t = `下一局 ${Math.ceil(m.tm)} 秒後開始`;
  if (m.p === 'play' && S.cfg.manual) {
    t = inp.source === 'kb' ? 'W 加油門，S 減油門，放開維持油門' : '左桿微推，回中不會定高';
    c = 'no';
  }
  if (t + c !== lm) { lm = t + c; $('msg').textContent = t; $('msg').className = c; } $('msg').hidden = !t;
  $('gr').textContent = '速度：' + GEARS[inp.gear].name; document.querySelectorAll('.bw').forEach((e) => { e.hidden = !S.cfg.boost; }); $('tb').hidden = !S.cfg.boost; $('bo').className = 'bw' + (me.boost >= 0.999 ? ' full' : ''); $('bo').firstChild.style.transform = `scaleX(${me.boost})`;
  const H = $('alt'), pc = (y) => (y / field.h) * 100 + '%', em = H.children[0], inn = S.cfg.inner - BALL_R; em.style.bottom = pc(ring.y - inn); em.style.height = ((inn * 2) / field.h) * 100 + '%'; H.children[1].style.bottom = H.children[2].style.bottom = pc(me.y); txtEl(H.children[2], me.y.toFixed(1) + ' m'); H.children[1].style.background = Math.abs(me.y - ring.y) < inn ? 'var(--ok)' : 'var(--y)';
  // 目標箭頭：看不到目標時指出方向
  const tg = me.armed ? (sc ? [0, ring.y, dir * ring.z] : [0, ring.y, -dir * ring.z]) : [me.x, me.y, -dir * 0.6], p = view.project(...tg), offs = p.behind || Math.abs(p.x) > 0.92 || Math.abs(p.y) > 0.85; $('arw').hidden = !offs || view.mode === 'pilot' || view.mode === 'side'; if (offs) { const L = Math.hypot(p.x, p.y) || 1, x = p.x / L, y = -p.y / L, R = Math.min(innerWidth, innerHeight) * 0.3; $('arw').firstChild.style.left = x * R * 1.3 + 'px'; $('arw').firstChild.style.top = y * R * 0.8 + 'px'; $('arw').firstChild.innerHTML = `<span style="position:static;display:inline-block;transform:rotate(${Math.atan2(y, x)}rad)">➤</span><small>${me.armed ? (sc ? '球門' : '自家球門') : '中線'}</small>`; }
  // 連續震動：下洗氣流、對準球門
  const w = playing && !screen && !background && !me.off && (m.p === 'play' || m.pn?.live) ? me.wash : 0; rum.keep('wash', 0, w > 0.08 ? w * 0.6 * (Math.sin(performance.now() / 22) > 0 ? 1 : 0.25) : 0);
  const zd = (ring.z - me.z * dir), v = me.vz * dir; if (!background && hasGoal(S.cfg, 1 - me.team) && set.aim && sc && tr && m.p === 'play' && !screen && zd > 0 && zd < 4 && v > 0.2) { const k = zd / v, x = me.x + me.vx * k, y = me.y + me.vy * k; aimT -= dt; if (Math.hypot(x, y - ring.y) < S.cfg.inner - BALL_R && aimT <= 0) { rum.pulse(45, 0, 0.45, { shape: 'flat' }); aimT = 0.09 + zd * 0.085; } } else aimT = 0;
}
// 練習關卡的抬頭顯示
function hudTrain(dt, m, me) {
  const atk = tk === 'atk', L = LEVELS[tk][S.opt.lv], tch = inp.source === 'touch' && playing; $('hud').classList.toggle('tc', tch); $('tch').hidden = !tch || !!screen; for (const i of ['alt', 'bot', 'tr1']) $(i).hidden = false; for (const k in E) { E[k] = Math.max(0, E[k] - dt * 2.4); $(k).style.opacity = E[k]; }
  txt('s0', m.sc[0]); $('s1').hidden = atk; txt('s1', m.sc[1]); const t = atk ? fmt(m.p === 'count' ? 0 : Math.floor(m.tm)) : `${m.sc[0] + m.sc[1]}／${L.n}`; txt('tm', t); txt('st', atk ? `共 ${L.n} 個球門` : '擋下　被進'); $('tm').style.color = ''; view.board(m.sc[0], atk ? L.n : m.sc[1], t);
  const g = S.cfg.rings.find((r) => !r.down), H = $('alt'), pc = (y) => (y / S.cfg.A.h) * 100 + '%'; let msg = '', c = 'go';
  if (g) { const inn = g.inner - BALL_R; H.children[0].style.bottom = pc(g.y - inn); H.children[0].style.height = pc(inn * 2); H.children[1].style.background = Math.abs(me.y - g.y) < inn ? 'var(--ok)' : 'var(--y)'; } H.children[1].style.bottom = H.children[2].style.bottom = pc(me.y); txtEl(H.children[2], me.y.toFixed(1) + ' m');
  let foe = null; if (!atk) for (const d of S.view) if (d.id > 2 && !d.bench && !S.sim.ai[d.id]?.done && !(d.stun > 0) && g && d.z < g.z + 0.3 && (!foe || d.z > foe.z)) foe = d;
  if (m.p === 'play') { if (me.ringT > 0.3) { msg = '離開球門，站到前面擋'; c = 'bad'; } else if (atk) msg = !g ? '回到起點' : g.up < 0.98 ? '球門升起來了' : local(me, g).n < -BALL_R ? '回到正面，再穿過藍環' : '從正面穿過藍環'; else msg = foe ? `距離球門 ${Math.max(0, g.z - foe.z).toFixed(0)} 公尺，撞開它！` : '準備下一球'; } if (msg + c !== lm) { lm = msg + c; $('msg').textContent = msg; $('msg').className = c; } $('msg').hidden = !msg;
  $('gr').textContent = '速度：' + GEARS[inp.gear].name; document.querySelectorAll('.bw').forEach((e) => { e.hidden = false; }); $('tb').hidden = false; $('bo').className = 'bw' + (me.boost >= 0.999 ? ' full' : ''); $('bo').firstChild.style.transform = `scaleX(${me.boost})`;
  const q = atk ? g : foe; let off = false; if (q) { const p = view.project(q.x, q.y, q.z); off = p.behind || Math.abs(p.x) > 0.92 || Math.abs(p.y) > 0.85; if (off) { const l = Math.hypot(p.x, p.y) || 1, x = p.x / l, y = -p.y / l, R = Math.min(innerWidth, innerHeight) * 0.3, el = $('arw').firstChild; el.style.left = x * R * 1.3 + 'px'; el.style.top = y * R * 0.8 + 'px'; el.innerHTML = `<span style="position:static;display:inline-block;transform:rotate(${Math.atan2(y, x)}rad)">➤</span><small>${atk ? '球門' : '來球'}</small>`; } } $('arw').hidden = !off;
  if (!background && atk && g && set.aim && g.up > 0.98 && m.p === 'play' && !screen) { const a = local(me, g), s = Math.sin(g.yaw), co = Math.cos(g.yaw), v = -(me.vx * s + me.vz * co), n = a.n; if (v > 0.2 && n > 0 && n < 5) { const k = n / v, f = local({ x: me.x + me.vx * k, y: me.y + me.vy * k, z: me.z + me.vz * k }, g); aimT -= dt; if (f.o < g.inner - BALL_R && aimT <= 0) { rum.pulse(45, 0, 0.45, { shape: 'flat' }); aimT = 0.09 + n * 0.08; } } else aimT = 0; }
  const c2 = mc, W = 208, Hh = 416, k = Math.min(96 / S.cfg.A.hx, 196 / S.cfg.A.hz), X = (x) => W / 2 + x * k, Y = (z) => Hh / 2 + z * k; c2.clearRect(0, 0, W, Hh); c2.fillStyle = 'rgba(9,20,27,.72)'; c2.beginPath(); c2.roundRect(2, 2, W - 4, Hh - 4, 16); c2.fill(); for (const r of S.cfg.rings) { if (r.down) continue; const a = Math.cos(r.yaw) * (r.inner + 0.5) * k, b = -Math.sin(r.yaw) * (r.inner + 0.5) * k; c2.strokeStyle = r.team ? '#4bb0ff' : '#ff6d5d'; c2.lineWidth = 9; c2.beginPath(); c2.moveTo(X(r.x) - a, Y(r.z) - b); c2.lineTo(X(r.x) + a, Y(r.z) + b); c2.stroke(); }
  for (const d of S.view) { if (d.bench) continue; if (d.id) { c2.fillStyle = '#4bb0ff'; c2.fillRect(X(d.x) - 9, Y(d.z) - 9, 18, 18); } else { c2.save(); c2.translate(X(d.x), Y(d.z)); c2.rotate(-d.yaw); c2.fillStyle = '#ffd23e'; c2.beginPath(); c2.moveTo(0, -20); c2.lineTo(13, 13); c2.lineTo(-13, 13); c2.fill(); c2.restore(); } }
}
const txtEl = (e, v) => { if (e.textContent !== v) e.textContent = v; };
function drawMap(me) {
  const ring = S.cfg.ring || RING, field = S.cfg.A || A;
   const g = mc, W = 208, H = 416, f = me && me.team === 1 ? -1 : 1, X = (x) => W / 2 + (x * f / field.hx) * 92, Y = (z) => H / 2 + (z * f / field.hz) * 196; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(9,20,27,.72)'; g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 16); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(12, H / 2); g.lineTo(W - 12, H / 2); g.stroke(); for (const t of [0, 1]) { if (!hasGoal(S.cfg, t)) continue; g.strokeStyle = t ? '#4bb0ff' : '#ff6d5d'; g.lineWidth = 9; const z = Y(-attackDir(t) * ring.z), r = (S.cfg.inner / field.hx) * 92; g.beginPath(); g.moveTo(W / 2 - r - 8, z); g.lineTo(W / 2 + r + 8, z); g.stroke(); }
  for (const d of S.view) { if (d.bench) continue; const x = X(d.x), y = Y(d.z), mine = me && d.id === me.id; g.fillStyle = d.team ? '#4bb0ff' : '#ff6d5d'; g.globalAlpha = d.armed ? 1 : 0.5; g.beginPath(); if (d.team) g.rect(x - 10, y - 10, 20, 20); else g.arc(x, y, 11, 0, 7); g.fill(); if (S.opt.mode === 'standard' && d.role === 0) { g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); } g.globalAlpha = 1; if (mine) { const a = d.yaw + (f < 0 ? Math.PI : 0); g.save(); g.translate(x, y); g.rotate(-a); g.fillStyle = '#ffd23e'; g.beginPath(); g.moveTo(0, -24); g.lineTo(14, 13); g.lineTo(-14, 13); g.fill(); g.restore(); } } }

// ── 主迴圈 ──
function mkDemo() { demo = new LocalSession({ mode: 'attack', court: 'small', ai: 0, minutes: 5, goal: 'easy' }, -1); demo.names.forEach((n, i) => view.label(i, n, false, false)); }
let last = performance.now(), background = document.hidden;
function quiet() {
  background = true;
  inp.reset();
  if (S) S.events.length = 0;
  if (S?.cfg.manual && playing && !screen) inp.fire('menu');
  stopEffects();
}
function focused() {
  background = document.hidden;
  if (!background && S && !S.brief && !S.held && !screen && !S.stale?.()) snd.crowd(0.05);
}
addEventListener('blur', quiet);
addEventListener('focus', focused);
addEventListener('pagehide', quiet);
// 登入頁可先測手把，不需要為了移動兩個圓點建立 3D 場景。
function padFrame() {
  const axes = inp.pad?.axes;
  const distance = i => (Number.isFinite(axes?.[i]) ? Math.max(-1, Math.min(1, axes[i])) : 0) * 38;
  for (let i = 0; i < 2; i++) {
    $('p' + (i + 1)).style.transform = 'translate(' + distance(i * 2) + 'px,' + distance(i * 2 + 1) + 'px)';
  }
  const o = rum.out;
  [o.s, o.w, o.l, o.r].forEach((v, i) => { $('v' + i).style.transform = 'scaleY(' + v + ')'; });
  if ((padFrame.n = (padFrame.n || 0) + 1) % 20 === 0) padScreen();
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; inp.poll(!background && !S?.held);
  if (screen === 'learn') guide.controls();
  if (screen === 'pad') {
    padFrame();
    if (!S) { rum.tick(background ? null : inp.pad); return; }
  }
  if (!view || (!S && (isHost || screen === 'studentEntry' || screen === 'introClass'))) return;
  // 等候學生、選關時不用持續重畫 3D 球場。保留手把導航及測試頁的回饋。
  if (!S && demo && !['home', 'set', 'pad'].includes(screen)) return;
  const cur = S || demo;
  if (S) {
    if (background && S.brief) return;
    S.update(dt, () => screen || background ? { t: 0, y: 0, p: 0, r: 0, b: 0, g: inp.gear } : pilot());
    if (S.brief) briefFrame();
    if (!S) { rum.clear(); return; }
    const stale = S.stale?.(), silent = stale || S.held;
    if (silent) {
      if (!S.silent) { stopEffects(); S.silent = true; }
      if (stale && performance.now() - S.received > 4000) net.ws?.close();
    } else if (S.silent) {
      S.silent = false;
      if (!background && !screen && S.meta?.p !== 'end') snd.crowd(0.05);
    }
    if (S.events.length) {
      const q = S.events.splice(0);
      if (!silent && !background && !screen) q.forEach(event);
    }
    if (S.meta && !silent && !S.learn) hud(dt);
    const me = S.me();
    snd.motor(!background && !silent && playing && !screen && !!me && !me.off && S.meta && S.meta.p !== 'end', S.inp, me || {});
    // 結算以狀態為準。重連、背景分頁或晚到的觀眾不一定收過 end 事件。
    if (S.meta?.p === 'end' && !S.finished) {
      S.finished = true;
      endT = S.learn ? 0.75 : 1.6; turn = null;
    }
    if (endT > 0) {
      endT -= dt;
      if (endT <= 0) results();
    }
  } else { if (!demo) mkDemo(); demo.update(dt); demo.events.length = 0; if (demo.meta.p === 'end') demo = null; }
  if (cur && (!S?.held || !S.frozenFrame)) { if (S) S.frozenFrame = !!S.held && !!S.meta; view.frame(S && (S.meta || S.brief) ? S : demo || cur, dt); }
  // 先更新鏡頭再投影引導框，轉換視角時不沿用上一幀的座標。
  if (S?.learn && S.meta) hud(dt);
  rum.tick(background || screen && screen !== 'pad' && screen !== 'set' && !rum.q.length ? null : inp.pad);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    quiet();
    if (playing && S?.local && !screen) inp.fire('menu');
  } else focused();
});
// 主控僅在示範或觀戰時需要 WebGL。分場和集合可在無 3D 加速的教師機操作。
function startHome() {
  if (ensureView()) return hint();
  for (const id of ['bLearn', 'bSolo', 'bFree', 'bManual', 'bAtk', 'bDef', 'bBr']) $(id).disabled = true;
  $('hn').textContent = '這台裝置需要 WebGL 2 才能飛行。教師研習與記分板仍能使用。';
}
if (!isHost && !directEntry) startHome();
status();
show(isHost ? 'auth' : ticket && !ticket.leave ? 'recover' : directEntry ? 'studentEntry' : 'home');
if (isHost) { $('hbk').textContent = '回到老師畫面'; $('teacherCode').focus(); }
else {
  if (online) net.open();
  if (view && !ticket) {
    if (location.hash === '#learn') openTasks();
    if (location.hash === '#brief') openBrief('home');
    if (location.hash === '#manual') manualPractice();
  }
}
requestAnimationFrame(loop);
window.__game = { get S() { return S; }, get demo() { return demo; }, inp, rum, get view() { return view; }, set, event, get screen() { return screen; }, net };
