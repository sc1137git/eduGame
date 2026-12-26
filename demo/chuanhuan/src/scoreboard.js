import { studentUrls, drawQR, formatClock, modeName, stageName, scoreLine, joinAdvice, downloadResults } from './class-kit.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
let data = null, tab = query.get('show') === 'join' ? 'join' : 'all';
let switchOnStart = tab === 'join' && query.get('auto') === '1';
let selected = Number(query.get('room')) || 0, page = 0, auto = true, turn = Date.now();
let lan = Number(query.get('lan')) || 0, last = '', inFlight = false, online = false;
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const part = (tag, label, name) => {
  const el = document.createElement(tag);
  if (name) el.className = name;
  el.textContent = label;
  return el;
};

function welcome() {
  const urls = studentUrls(data.urls);
  if (!urls[lan]) lan = 0;
  const url = urls[lan] ? urls[lan] + '/student' : '';
  if ($('lan').dataset.urls !== urls.join(',')) {
    $('lan').dataset.urls = urls.join(',');
    $('lan').replaceChildren(...urls.map((u, i) => new Option(new URL(u).hostname, String(i))));
  }
  $('lan').value = String(lan);
  $('lan').hidden = urls.length < 2;
  $('boardQR').hidden = !url;
  drawQR($('boardQR'), url);
  text($('joinUrl'), url || '找不到區網位址');
  text($('joinNote'), !url ? '請檢查老師電腦的網路，再重開伺服器。' :
    url.startsWith('http://127.') ? '本機測試中，其他裝置無法加入。' : '請連上老師指定的 Wi-Fi');
  text($('lastStep'), joinAdvice(data.rooms, data.assignment, data.waitingCount, data.teacher));
  text($('welcomeInfo'), data.rooms.length ? `已開 ${data.rooms.length} 場　${data.waitingCount} 人等分隊　${count('online')} 人入座` : '等候分場時，先認識你的球機。');
}
function count(key) { return data.rooms.reduce((n, r) => n + r[key], 0); }

function tile(r, single = false) {
  const el = part(single ? 'article' : 'button', '', 'match');
  el.dataset.id = String(r.id);
  const head = part('div', '', 'topline'), middle = part('div', '', 'middle'), foot = part('div', '', 'bottomline');
  head.append(part('strong', single ? modeName(r.opt) : `第 ${r.id} 場`), part('span', '', 'status'));
  const teams = part('div', '', 'teams'), score = part('div', '', 'scores');
  teams.append(part('span', '紅隊', 'red'), part('span', '', 'format'), part('span', '藍隊', 'blue'));
  const clock = part('div', '', 'clock');
  clock.append(part('span', ''), part('i', ''));
  score.append(part('b', '', 'red'), clock, part('b', '', 'blue'));
  middle.append(teams, score);
  foot.append(part('span', ''), part('span', ''));
  el.append(head, middle, foot);
  return el;
}
function fill(el, r, single = false) {
  const live = r.state === 'play', final = r.state === 'end', waiting = !live && !final;
  const [head, middle, foot] = el.children;
  const [teams, scores] = middle.children;
  const [red, clock, blue] = scores.children;
  if (single) text(head.firstChild, modeName(r.opt));
  el.classList.toggle('live', live);
  el.classList.toggle('final', final);
  text(head.lastChild, live && data.held ? '暫停中' : stageName(r));
  text(teams.children[1], final && r.opt.sets > 1 ? '勝局' : waiting ? '準備中' : '本局得分');
  const points = final && r.opt.sets > 1 ? r.st : r.sc;
  text(red, waiting ? '–' : String(points[0]));
  text(blue, waiting ? '–' : String(points[1]));
  const seconds = r.pn ? r.pn.t : r.tm;
  const penalty = r.pn?.done ? r.pn.ok ? '罰進' : '未進' : r.pn?.live ? '主罰中' : '就位';
  text(clock.firstChild, final ? '完賽' : formatClock(waiting ? r.opt.minutes * 60 : seconds));
  text(clock.lastChild, live ? (r.pn ? penalty : r.ov ? '延長賽' : '倒數') : '');
  const teamsReady = `${r.online} 人入座 · ${r.ready} 人準備好`;
  const extra = r.so ? '點球 ' + r.so.join('：') : r.opt.mode === 'standard' && !r.opt.timed ? '罰球 ' + r.pe.join('：') : '';
  const sets = r.opt.sets > 1 ? final ? '末局 ' + r.sc.join('：') : '局數 ' + r.st.join('：') : '';
  text(foot.firstChild, waiting ? teamsReady : sets || modeName(r.opt));
  text(foot.lastChild, waiting ? (r.offline ? `${r.offline} 席重連中` : '共 6 席') : extra || (final ? '已結束' : `${r.online} 人 · ${6 - r.online} 台電腦`));
}
function games() {
  const per = innerWidth <= 1100 ? 4 : 6;
  const total = Math.ceil(data.rooms.length / per);
  if (page >= total) page = 0;
  if (online && auto && Date.now() - turn >= 10000 && !$('matches').contains(document.activeElement)) shift(1, total);
  const list = data.rooms.slice(page * per, page * per + per);
  const id = list.map(r => r.id).join(',');
  const box = $('matches');
  if (box.dataset.ids !== id) {
    box.dataset.ids = id;
    box.dataset.size = String(list.length);
    box.replaceChildren(...list.map(r => tile(r)));
  }
  list.forEach((r, i) => fill(box.children[i], r));
  const live = data.rooms.filter(r => r.state === 'play').length;
  text($('summary'), `${live} 場${data.held ? '暫停中' : '進行中'}　${count('online')} 人入座　${data.rooms.length} 個場地`);
  $('paging').hidden = total <= 1;
  text($('pages'), `${page + 1} / ${total}`);
  text($('cycle'), auto ? '停止輪播' : '自動輪播');
  $('cycle').setAttribute('aria-pressed', String(auto));
}
function history() {
  const h = data.history;
  text($('pastCount'), h.length ? `最近 ${h.length} 場，最新賽果排在前面。只保留本次課堂的最近 120 場。` : '第一場比賽結束後，這裡會顯示賽果。');
  $('export').disabled = !h.length;
  const hash = JSON.stringify(h);
  if (hash === last) return;
  last = hash;
  $('games').replaceChildren(...[...h].reverse().map(r => {
    const row = part('div', '', 'history');
    row.append(part('span', `紀錄 ${r.round}`), part('b', `第 ${r.id} 場　${modeName(r.opt)}`),
      part('b', scoreLine(r)), part('b', stageName({ ...r, state: 'end' }), ['red', 'blue'][r.w]));
    return row;
  }));
}
function draw() {
  if (!data) return;
  if (switchOnStart && data.rooms.some(r => r.state === 'play')) {
    switchOnStart = false; tab = 'all'; turn = Date.now();
  }
  const selectedRoom = data.rooms.find(r => r.id === selected);
  if (!selectedRoom) selected = 0;
  const view = tab === 'past' ? 'results' : tab === 'join' || !data.rooms.length ? 'welcome' : selectedRoom ? 'spotlight' : 'overview';
  for (const id of ['welcome', 'results', 'spotlight', 'overview']) $(id).hidden = id !== view;
  for (const id of ['all', 'join', 'past']) $(id).setAttribute('aria-pressed', String(id === tab));
  $('held').hidden = !data.held;
  if (view === 'overview') games();
  if (view === 'welcome') welcome();
  if (view === 'results') history();
  if (view === 'spotlight') {
    const box = $('single');
    if (box.firstChild?.dataset.id !== String(selected)) box.replaceChildren(tile(selectedRoom, true));
    fill(box.firstChild, selectedRoom, true);
    text($('roomTitle'), `第 ${selected} 場`);
    $('before').disabled = $('after').disabled = data.rooms.length <= 1;
  }
  text($('prompt'), { overview: '選擇場次可放大比分', spotlight: '用左右方向鍵切換場次', results: '每場分數皆按紅隊、藍隊的順序排列', welcome: switchOnStart ? '開賽後會自動切換到比分。' : '一台裝置一位飛手。同組同學可輪流上場。' }[view]);
}
function shift(step, total) {
  page = (page + step + total) % total;
  turn = Date.now();
}
function change(step) {
  if (!data?.rooms.length) return;
  if (selected) {
    const rows = data.rooms, i = rows.findIndex(r => r.id === selected);
    selected = rows[(i + step + rows.length) % rows.length].id;
  } else {
    auto = false;
    shift(step, Math.ceil(data.rooms.length / (innerWidth <= 1100 ? 4 : 6)));
  }
  draw();
}
function show(next) {
  switchOnStart = next === 'join' && !data?.rooms.some(r => r.state === 'play');
  tab = next;
  selected = 0;
  turn = Date.now();
  draw();
}
for (const id of ['all', 'join', 'past']) $(id).onclick = () => show(id);
$('lan').onchange = () => { lan = Number($('lan').value); draw(); };
$('matches').onclick = e => {
  const b = e.target.closest('.match');
  if (b) { selected = Number(b.dataset.id); draw(); $('return').focus({ preventScroll: true }); }
};
$('return').onclick = () => show('all');
$('before').onclick = $('prev').onclick = () => change(-1);
$('after').onclick = $('next').onclick = () => change(1);
$('cycle').onclick = () => { auto = !auto; turn = Date.now(); draw(); };
$('export').onclick = () => downloadResults(data.history);
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('full').hidden = true; }
};
document.addEventListener('fullscreenchange', () => {
  $('full').title = document.fullscreenElement ? '離開全螢幕' : '全螢幕';
  $('full').setAttribute('aria-label', $('full').title);
});
addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT') return;
  if (e.key === 'Escape' && selected) show('all');
  if (tab !== 'all') return;
  if (e.key === 'ArrowLeft') change(-1);
  if (e.key === 'ArrowRight') change(1);
});
addEventListener('resize', draw);

async function refresh() {
  if (inFlight) return;
  inFlight = true;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 3500);
  try {
    const reply = await fetch('/api/scoreboard', { cache: 'no-store', signal: ctl.signal });
    if (!reply.ok) throw Error();
    data = await reply.json();
    online = true;
    draw();
    text($('stamp'), '更新於 ' + new Date().toLocaleTimeString('zh-TW', { hour12: false }));
  } catch {
    online = false;
    text($('offline'), data ? '與老師電腦的連線中斷，畫面停在最後一次更新。正在重連…' : '還沒連到教室伺服器，正在重試。請確認網址和網路。');
  } finally {
    inFlight = false;
    clearTimeout(timer);
    $('offline').hidden = online;
    $('connection').className = online ? 'ok' : 'down';
    text($('connection'), online ? '即時連線' : '重連中');
  }
}
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('online', refresh);
