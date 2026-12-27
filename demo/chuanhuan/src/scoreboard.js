import { studentUrls, localStudentUrl, drawQR, formatClock, modeName, flagLabel, stageName, scoreLine, joinAdvice, downloadResults } from './class-kit.js';
import { roundRobin, standings, rankTable, recorded, leagueCSV, leaguePrint } from './round-robin-model.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
let data = null, tab = query.get('show') === 'join' ? 'join' : 'all';
let switchOnStart = tab === 'join' && query.get('auto') === '1';
let selected = Number(query.get('room')) || 0, page = 0, auto = true, turn = Date.now();
let lan = Number(query.get('lan')) || 0, last = '', inFlight = false, online = false;
let schedule = null, pickedRound = 0, rankKey = '', fixtureKey = '', rankPage = 0;
const ranksPerPage = 12;
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const part = (tag, label, name) => {
  const el = document.createElement(tag);
  if (name) el.className = name;
  el.textContent = label;
  return el;
};

// 只用賽程表的隊名及完整數字比分。不要把房間名稱、學生名單帶到投影、下載或列印。
function fixtureOf(r) {
  const m = r.match;
  if (!schedule || !m) return;
  const game = schedule.rounds[m.round - 1]?.games[m.court - 1];
  return game?.id === m.id ? game : undefined;
}
function setData(next) {
  const old = schedule && data.league;
  const l = next.assignment === 'league' && next.league;
  const valid = l && Number.isInteger(l.teams) && l.teams % 2 === 0 && l.teams >= 2 && l.teams <= 24 &&
    Number.isInteger(l.round) && l.round >= 1 && l.round < l.teams && l.scores;
  const changed = valid && (!old || old.teams !== l.teams || l.round < old.round || l.done < old.done);
  if (changed || old && !valid) {
    schedule = valid ? roundRobin(l.teams, l.teams / 2) : null;
    rankKey = fixtureKey = last = '';
    for (const id of ['leagueRanking', 'leagueFixtures', 'leagueRound', 'games', 'single', 'matches']) $(id).replaceChildren();
    delete $('matches').dataset.ids;
    if (old) { tab = tab === 'join' ? 'join' : 'all'; selected = 0; }
    if (schedule) $('leagueRound').replaceChildren(...schedule.rounds.map((_, i) => new Option('第 ' + (i + 1) + ' 輪', i + 1)));
  }
  if (schedule && (changed || old.round !== l.round)) {
    pickedRound = l.round;
    rankPage = 0;
    if (old) selected = 0;
    if (tab === 'league') tab = 'all';
    page = 0; turn = Date.now();
  }
  // 只在狀態變化時換頁，讓老師隨時能手動回看本輪比分。
  if (schedule && (l.finished || l.complete) &&
      (changed || old.round !== l.round || !old.finished && !old.complete) &&
      (tab === 'all' || tab === 'join' && switchOnStart)) {
    tab = 'league'; selected = 0; pickedRound = l.round; rankPage = 0; switchOnStart = false;
  }
  data = next;
  $('league').hidden = !schedule;
  $('shell').classList.toggle('leagueMode', !!schedule);
}

function welcome() {
  const urls = studentUrls(data.urls);
  if (!urls[lan]) lan = 0;
  const url = data.campusUrl || (urls[lan] ? urls[lan] + '/student' : '');
  if ($('lan').dataset.urls !== urls.join(',')) {
    $('lan').dataset.urls = urls.join(',');
    $('lan').replaceChildren(...urls.map((u, i) => new Option(new URL(u).hostname, String(i))));
  }
  $('lan').value = String(lan);
  $('lan').hidden = !!data.campusUrl || urls.length < 2;
  $('boardQR').hidden = !url;
  drawQR($('boardQR'), url);
  text($('joinUrl'), url || '找不到區網位址');
  text($('joinNote'), localStudentUrl(url) ? (data.campusUrl ? '校內固定入口 · 本機測試中，其他裝置無法加入。' : '本機測試中，其他裝置無法加入。') : data.campusUrl ? (data.campusReady ? '校內固定入口 · 下次打開同一個書籤' : '校內固定入口 · 等候老師連線') : !url ? '請檢查老師電腦的網路，再重開伺服器。' :
    '請連上老師指定的 Wi-Fi');
  const entry = data.campusUrl ? '開校內書籤，或掃描 QR Code' : '掃描 QR Code 或輸入網址';
  if (data.intro) {
    const practice = data.intro === 'practice';
    text($('joinMode'), '第一堂 · 新手小場');
    text($('joinTitle'), practice ? '可以試飛了' : '抬頭看老師');
    text($('welcomeInfo'), practice ? '一人操作，隊友觀察。停穩再換手。' : '先放下手把，一起看投影。');
    text($('firstStep'), entry);
    text($('secondStep'), practice ? '按「新手任務」，不用選座號' : '留在畫面上，不用選座號');
    text($('lastStep'), practice ? '左桿上推，快到 1.5 公尺就回中' : '老師開放試飛後，才會出現黃色按鈕');
    return;
  }
  if (schedule) {
    const { round, rounds, teams, total, complete } = data.league;
    text($('joinMode'), '3 對 3 單循環賽');
    if (complete) {
      text($('joinTitle'), '恭喜完賽');
      text($('welcomeInfo'), `${teams} 隊　${rounds} 輪　${total} 場`);
      text($('firstStep'), '放下手把，看看「賽程積分」');
      text($('secondStep'), '找找自己隊伍的積分');
      text($('lastStep'), '跟隊友說說剛才怎麼合作');
      return;
    }
    const started = data.rooms.some(r => r.state === 'play');
    text($('joinTitle'), '固定隊友');
    text($('welcomeInfo'), `第 ${round}／${rounds} 輪　${teams} 隊　${count('online')} 人入座`);
    text($('firstStep'), entry);
    const final = round === rounds;
    text($('secondStep'), !started ? '選自己的座號，按「加入固定隊」'
      : final ? '最後一輪進行中，按「觀戰」' : '先觀戰，賽後選座號按「加入固定隊」');
    text($('lastStep'), final ? '比賽結束後，一起看積分榜' : '換輪不用再報到，留在原畫面');
    return;
  }
  const match = !!data.rooms.length;
  text($('firstStep'), entry);
  text($('joinMode'), match ? '3 對 3 班級賽' : '第一堂 · 新手小場');
  text($('joinTitle'), match ? '一起上場' : '先看再飛');
  text($('secondStep'), match ? '在「學生登入」選自己的座號或代號' : '等老師說「試飛」，不用選座號');
  text($('lastStep'), match ? joinAdvice(data.rooms, data.assignment, data.waitingCount, data.teacher) : '按「新手任務」，先練第 1 關');
  text($('welcomeInfo'), data.rooms.length ? `已開 ${data.rooms.length} 場　${data.waitingCount} 人等分隊　${count('online')} 人入座` : '先放下手把，看看球裡有幾支螺旋槳。');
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
  const game = fixtureOf(r);
  text(head.firstChild, single ? modeName(r.opt) : game ? '場地 ' + game.court : `第 ${r.id} 場`);
  text(teams.firstChild, game ? game.red + ' 隊' : '紅隊');
  text(teams.lastChild, game ? game.blue + ' 隊' : '藍隊');
  el.classList.toggle('live', live);
  el.classList.toggle('final', final);
  const winner = game && final && [0, 1].includes(r.w) ? (r.w ? game.blue : game.red) + ' 隊獲勝' : '';
  text(head.lastChild, live && data.held ? '暫停中' : winner || stageName(r));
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
  // 公開投影只列隊伍與待回場數，不顯示姓名。兩隊可同時得分。
  if (live && r.flags) {
    // 兩隊都回來後仍顯示 0°。隊名留在比分上方，罰球或局數留在中央。
    if (extra) text(teams.children[1], extra);
    if (sets) text(head.lastChild, (data.held ? '暫停中' : stageName(r)) + '　' + sets);
    text(foot.firstChild, flagLabel(r.flags[0], 0, !!r.pn));
    text(foot.lastChild, flagLabel(r.flags[1], 1, !!r.pn));
    return;
  }
  text(foot.firstChild, waiting ? teamsReady : game ? `紅方 ${game.red}　藍方 ${game.blue}` : sets || modeName(r.opt));
  text(foot.lastChild, waiting ? (r.offline ? `${r.offline} 席重連中` : '共 6 席') : extra || (final ? '已結束' : `${r.online} 人 · ${6 - r.online} 台電腦`));
}
function courtsPerPage() {
  return innerWidth > 1100 || (schedule && innerWidth >= 960) ? 6 : 4;
}
function games() {
  const per = courtsPerPage();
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
  const l = schedule && data.league;
  text($('overviewTitle'), l ? `單循環 · 第 ${l.round}／${l.rounds} 輪` : '比賽記分板');
  const state = l?.complete ? '全部完賽' : l?.finished ? '本輪完賽' : `${live} 場${data.held ? '暫停中' : '進行中'}`;
  text($('summary'), state + `　${count('online')} 人入座　` + (l ? `已賽 ${l.done}／${l.total} 場` : `${data.rooms.length} 個場地`));
  $('paging').hidden = total <= 1;
  text($('pages'), `${page + 1} / ${total}`);
  text($('cycle'), auto ? '停止輪播' : '自動輪播');
  $('cycle').setAttribute('aria-pressed', String(auto));
}
function history() {
  const h = schedule ? data.history.filter(fixtureOf) : data.history;
  const note = schedule ? `「賽程積分」可查全部 ${data.league.total} 場。` : '只保留本次課堂的最近 120 場。';
  text($('pastCount'), h.length ? `最近 ${h.length} 場，最新賽果排在前面。${note}` : '第一場比賽結束後，這裡會顯示賽果。');
  $('export').disabled = !schedule && !h.length;
  text($('export'), schedule ? '下載賽程與積分 CSV' : '下載賽果 CSV');
  const hash = JSON.stringify(h);
  if (hash === last) return;
  last = hash;
  $('games').replaceChildren(...[...h].reverse().map(r => {
    const row = part('div', '', 'history');
    const g = fixtureOf(r);
    if (g) {
      const result = r.w === 0 ? g.red + ' 隊獲勝' : r.w === 1 ? g.blue + ' 隊獲勝' : '平手';
      row.append(part('span', `第 ${r.match.round} 輪 · 場地 ${g.court}`), part('b', `${g.red} 隊 對 ${g.blue} 隊`),
        part('b', scoreLine(r)), part('b', result, ['red', 'blue'][r.w]));
      return row;
    }
    row.append(part('span', `紀錄 ${r.round}`), part('b', `第 ${r.id} 場　${modeName(r.opt)}`),
      part('b', scoreLine(r)), part('b', stageName({ ...r, state: 'end' }), ['red', 'blue'][r.w]));
    return row;
  }));
}
function rankPages() {
  const rows = $('leagueRanking').querySelectorAll('tbody tr');
  $('rankPage').hidden = rows.length <= ranksPerPage;
  if ($('rankPage').hidden) return;
  text($('rankPage'), rankPage ? '← 前 ' + ranksPerPage + ' 隊' : '後 ' + (rows.length - ranksPerPage) + ' 隊 →');
  rows.forEach((row, i) => { row.hidden = Math.floor(i / ranksPerPage) !== rankPage; });
}
function leagueBoard() {
  const l = data.league;
  const state = l.complete ? '全部完賽' : l.finished ? '本輪完賽' : '本輪對戰';
  text($('leagueTitle'), `第 ${l.round}／${l.rounds} 輪 · ${state}`);
  text($('leagueProgress'), `${l.teams} 隊單循環　已賽 ${l.done}／${l.total} 場`);
  text($('rankingTitle'), l.complete ? '最終積分榜' : '目前積分榜');
  const key = rankPage + '/' + JSON.stringify(l.scores);
  if (rankKey !== key) {
    rankKey = key;
    const { rows } = standings(schedule, l.scores);
    $('leagueRanking').innerHTML = rankTable(rows);
    rankPages();
  }
  const round = schedule.rounds[pickedRound - 1];
  $('leagueRound').value = pickedRound;
  $('leaguePrev').disabled = pickedRound <= 1;
  $('leagueNext').disabled = pickedRound >= schedule.rounds.length;
  $('leagueNow').disabled = pickedRound === l.round;
  const note = pickedRound === l.round ? state : pickedRound < l.round ? '已賽' : '預告';
  text($('fixtureHint'), note + '　左邊紅方，右邊藍方');
  const fixtures = round.games.map(g => {
    const result = l.scores[g.id];
    if (recorded(result)) return result.join('：');
    const room = data.rooms.find(r => fixtureOf(r) === g);
    return room?.state === 'play' ? data.held ? '暫停' : '比賽中' : '對';
  });
  const current = pickedRound + '/' + fixtures.join(',');
  if (current !== fixtureKey) {
    fixtureKey = current;
    $('leagueFixtures').replaceChildren(...round.games.map((game, i) => {
      const row = part('div', '', 'fixture');
      row.dataset.game = game.id;
      row.append(part('span', '場地 ' + game.court), part('strong', game.red + ' 隊', 'red'),
        part('b', fixtures[i]), part('strong', game.blue + ' 隊', 'blue'));
      return row;
    }));
  }
}
function downloadLeague() {
  if (!schedule) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([leagueCSV(schedule, data.league.scores)], { type: 'text/csv;charset=utf-8' }));
  a.download = '穿環-單循環-' + schedule.teams.length + '隊.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function printLeague() {
  if (!schedule) return;
  const frame = document.createElement('iframe');
  frame.id = 'leaguePaper';
  frame.title = '單循環賽程與積分列印';
  frame.tabIndex = -1;
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view?.document.querySelector('table')) return;
    view.onafterprint = () => frame.remove();
    view.print();
  };
  frame.srcdoc = leaguePrint(schedule, data.league.scores);
  document.querySelector('#leaguePaper')?.remove();
  document.body.append(frame);
}
function draw() {
  if (!data) return;
  if (switchOnStart && data.rooms.some(r => r.state === 'play')) {
    switchOnStart = false; tab = 'all'; turn = Date.now();
  }
  const selectedRoom = data.rooms.find(r => r.id === selected);
  if (!selectedRoom) selected = 0;
  const view = tab === 'past' ? 'results' : tab === 'league' && schedule ? 'leagueBoard'
    : tab === 'join' || !data.rooms.length ? 'welcome' : selectedRoom ? 'spotlight' : 'overview';
  for (const id of ['welcome', 'results', 'spotlight', 'overview', 'leagueBoard']) $(id).hidden = id !== view;
  for (const id of ['all', 'join', 'past', 'league']) $(id).setAttribute('aria-pressed', String(id === tab));
  $('held').hidden = !data.held;
  if (view === 'overview') games();
  if (view === 'welcome') welcome();
  if (view === 'results') history();
  if (view === 'leagueBoard') leagueBoard();
  if (view === 'spotlight') {
    const box = $('single');
    if (box.firstChild?.dataset.id !== String(selected)) box.replaceChildren(tile(selectedRoom, true));
    fill(box.firstChild, selectedRoom, true);
    const g = fixtureOf(selectedRoom);
    text($('roomTitle'), g ? `第 ${data.league.round} 輪 · 場地 ${g.court}` : `第 ${selected} 場`);
    $('before').disabled = $('after').disabled = data.rooms.length <= 1;
  }
  text($('prompt'), {
    leagueBoard: '選輪次看對手。積分會隨完賽結果更新。',
    overview: '選擇場次可放大比分',
    spotlight: '用左右方向鍵切換場次',
    results: '每場分數皆按紅隊、藍隊的順序排列',
    welcome: data.league?.complete ? '本次比賽已結束，老師可下載或列印賽程與積分。'
      : switchOnStart ? '開賽後會自動切換到比分。' : '一台裝置一位飛手。同組同學可輪流上場。',
  }[view]);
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
    shift(step, Math.ceil(data.rooms.length / courtsPerPage()));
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
for (const id of ['all', 'join', 'past', 'league']) $(id).onclick = () => show(id);
$('leagueRound').onchange = () => { pickedRound = +$('leagueRound').value; draw(); };
$('leaguePrev').onclick = () => { pickedRound--; draw(); };
$('leagueNext').onclick = () => { pickedRound++; draw(); };
$('leagueNow').onclick = () => { pickedRound = data.league.round; draw(); };
$('rankPage').onclick = () => { rankPage = 1 - rankPage; draw(); };
$('leagueCSV').onclick = downloadLeague;
$('leaguePrint').onclick = printLeague;
$('lan').onchange = () => { lan = Number($('lan').value); draw(); };
$('matches').onclick = e => {
  const b = e.target.closest('.match');
  if (b) { selected = Number(b.dataset.id); draw(); $('return').focus({ preventScroll: true }); }
};
$('return').onclick = () => show('all');
$('before').onclick = $('prev').onclick = () => change(-1);
$('after').onclick = $('next').onclick = () => change(1);
$('cycle').onclick = () => { auto = !auto; turn = Date.now(); draw(); };
$('export').onclick = () => schedule ? downloadLeague() : downloadResults(data.history);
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
    setData(await reply.json());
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
// 進球舉旗持續 0.75 秒。罰球與點球在進球前沒有 flags，也要每半秒查看一次。
let even = false;
setInterval(() => {
  even = !even;
  if (!document.hidden && (even || (online && !data?.held && data?.rooms.some(r => r.flags || r.p === 'pen')))) refresh();
}, 500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('online', refresh);
