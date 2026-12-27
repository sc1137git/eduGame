// 老師主控只發命令，座位、權限、比分和計時以伺服器為準。
import { actionScope } from './class-actions.js';
import { leagueCSV, roundRobin } from './round-robin-model.js';
import { drawQR, flagLabel, studentUrls, localStudentUrl, downloadResults } from './class-kit.js';

const $ = id => document.getElementById(id);
const seated = r => r.slots.filter(c => c && !c.off);
const ready = r => seated(r).filter(c => c.ready).length;
const anyPlaying = list => list.some(r => r.state === 'play');

export function confirmAction(title, body, action, onYes) {
  const dialog = $('confirmAction');
  if (dialog.open) return;
  $('confirmTitle').textContent = title;
  $('confirmBody').textContent = body;
  $('confirmGo').textContent = action;
  dialog.returnValue = 'cancel';
  dialog.onclose = () => {
    dialog.onclose = null;
    if (dialog.returnValue === 'confirm') onYes();
  };
  dialog.showModal();
}

export function installController({ net, watch, toast, optForm, optText, roomRow, updateList }) {
  const settings = { court: 'small', mode: 'standard', goal: 'easy', minutes: 1, sets: 1, ai: 0 };
  let urls = [], rooms = [], held = false, live = false, closing = null, timer;
  let assignment = 'random', appending = null, classNames = [], classId = '';
  let league = null, beforeLeague = null;
  let intro = '', introRev = null;
  const readNames = field => $(field).value.split(/\r?\n/).map(n => n.trim()).filter(Boolean);
  function invalidNames(names) {
    if (names.length > 72) return '每梯最多 72 位，請分梯次上課。';
    if (new Set(names).size < names.length) return '名字不能重複，可加上座號區分。';
    if (names.some(n => n.length > 10)) return '每個名字最多 10 字。';
    return '';
  }
  function prepare(single) {
    const count = estimate();
    if (intro || introRev === null || !count || (single && $('hLeague').checked)) return;
    const names = readNames('hNames');
    const roster = names.length ? names : Array.from({ length: single ? 6 : +$('hPlayers').value }, (_, i) => (i + 1) + ' 號');
    send({ t: 'prepare', introRev, count: single ? 1 : count, opt: settings, roster, assignment: $('hLeague').checked ? 'league' : assignment });
  }
  function send(message) {
    if (!net.send({ classId, ...(league ? { round: league.round } : {}), ...message })) toast('主控尚未連線，請稍候再試。');
  }
  let pending = null, lastOpt = '';
  function ask(message, title, body, name) {
    const scope = actionScope(rooms, message.t, message.id), originClass = classId, originRound = league?.round;
    pending = { ...message, scope };
    confirmAction(title, body, name, () => {
      pending = null;
      if (originClass !== classId || originRound !== league?.round || scope !== actionScope(rooms, message.t, message.id)) return toast('場次已變動，請再確認一次。');
      send({ ...message, scope });
    });
  }
  function refreshSettings(opt) {
    Object.assign(settings, { timed: false, court: 'full' }, { ...opt });
    const describe = () => {
      $('hFormat').textContent = optText(settings);
      if ($('hLeague').checked) estimate();
    };
    optForm($('ho'), settings, describe);
    describe();
  }
  function roster(online, prepared, lost) {
    $('hRoster').hidden = !online && !lost;
    $('hRosterTitle').textContent = '查看各場名單' +
      (!live && prepared < online ? '　' + (online - prepared) + ' 人尚未準備' : '') +
      (lost ? '　' + lost + ' 席重連中' : '');
    if (!$('hRoster').open) return;
    const row = (el, label, cls) => {
      const item = document.createElement('span');
      item.className = cls;
      item.textContent = label;
      el.append(item);
    };
    $('hSeating').replaceChildren(...rooms.map(r => {
      const line = document.createElement('div');
      row(line, '第 ' + r.id + ' 場', 'court');
      for (const team of [0, 1]) {
        const seats = r.slots.slice(team * 3, team * 3 + 3);
        const names = seats.map((c, i) => {
          const role = !i && r.opt.mode === 'standard' ? '★ ' : '';
          const flag = !c ? '' : c.off ? '（重連中）' : c.ready ? ' ✓' : '';
          return role + (c?.n || '電腦') + flag;
        });
        const label = r.match ? (team ? r.match.blue : r.match.red) + ' 隊 · ' : '';
        row(line, label + (team ? '藍隊　' : '紅隊　') + names.join('、'), team ? 'blue' : 'red');
      }
      return line;
    }));
  }
  function estimate() {
    const names = readNames('hNames'), problem = invalidNames(names);
    if (names.length) $('hPlayers').value = names.length;
    $('hPlayers').disabled = !!names.length;
    const n = Number($('hPlayers').value);
    const count = Math.ceil(n / 6);
    const tournament = $('hLeague').checked, min = tournament ? 4 : 1;
    const valid = Number.isInteger(n) && n >= min && n <= 72;
    $('hPlayers').min = min;
    $('hEstimate').textContent = valid ? count + ' 場' : '請填 ' + min + ' 至 72';
    const fill = count * 6 - n;
    $('hPlanNote').textContent = valid
      ? `共 ${count * 6} 席，${fill ? '預計 ' + fill + ' 席由電腦補上' : '每場剛好 6 人'}。實際人數以開賽時為準。`
      : '一台裝置一位飛手。超過 72 人時，請分梯次輪流上場。';
    $('hAssignment').hidden = $('hPlanNote').hidden = $('hMk').hidden = tournament;
    $('hLeagueEstimate').hidden = !tournament;
    $('hPrepare').textContent = tournament ? '建立單循環賽' : '一鍵分場';
    if (tournament) {
      const teams = count * 2, rounds = teams - 1;
      $('hLeaguePlan').textContent = valid
        ? teams + ' 隊 · ' + count + ' 場地 · ' + rounds + ' 輪 · 共 ' + (count * rounds) + ' 場'
        : '請填 4 至 72 台裝置，或貼上同樣人數的代號。';
      $('hLeagueSeats').textContent = valid ? '依名單順序每 3 人一隊。' +
        (names.length ? 'A 隊是' + names.slice(0, 3).join('、') + '。' : '1 至 3 號是 A 隊。') +
        (fill ? '空缺由 AI 補 ' + fill + ' 席。' : '') +
        (fill >= 3 ? '最後一隊全由 AI 參賽。' : '') +
        '每場 ' + settings.minutes + ' 分鐘，到點收場。全程至少 ' + (rounds * settings.minutes) + ' 分鐘，另留換場時間。' : '';
    }
    $('hNamesNote').textContent = problem || (names.length ? names.length + ' 個代號，分場數已更新'
      : valid ? '使用 1 至 ' + n + ' 號，或點此貼上名單' : '貼上代號或填入裝置數');
    $('hNamesNote').classList.toggle('invalid', !!problem);
    $('hPrepare').disabled = introRev === null || !valid || !!problem;
    $('hMk').disabled = introRev === null || !valid || !!problem || names.length > 6;
    $('hMinus').disabled = n <= min || !!names.length;
    $('hPlus').disabled = n >= 72 || !!names.length;
    return valid && !problem ? count : 0;
  }
  function selectLeague(on) {
    $('hLeague').checked = on;
    if (on) {
      beforeLeague = { ...settings };
      refreshSettings({ ...settings, sets: 1, timed: true });
    } else {
      refreshSettings(beforeLeague || settings);
      beforeLeague = null;
    }
    estimate();
  }
  $('hLeague').onchange = () => selectLeague($('hLeague').checked);
  let campus = {};
  function studentEntry() {
    const index = Number($('hLan').value) || 0, base = urls[index];
    const fixed = campus.origin;
    $('hLock').textContent = fixed ? '鎖定並離線' : '鎖定';
    $('hLock').title = fixed ? '鎖定最後一個主控會中斷固定入口的學生連線。請在下課後使用。' : '鎖定這個主控畫面';
    const url = fixed || (base ? base + '/student' : '');
    const local = localStudentUrl(url);
    $('hCopy').disabled = !url || local;
    $('hEntryTitle').textContent = fixed ? '校內固定入口' : '學生入口 · 臨時直連';
    $('campusState').textContent = campus.busy ? '正在確認配對…' : campus.note || '';
    $('campusState').classList.toggle('paired', !!campus.ready && !campus.busy);
    $('campusState').classList.toggle('lost', !!fixed && !campus.ready && !campus.busy);
    $('campusError').hidden = !campus.error;
    $('campusError').textContent = campus.error || '';
    $('campusPair').disabled = $('campusForget').disabled = !!campus.busy;
    $('campusForget').hidden = !campus.origin;
    $('hLan').hidden = !!fixed || urls.length < 2;
    drawQR($('qr'), url);
    $('qr').hidden = !url;
    $('hu').textContent = url || '找不到區網位址';
    $('hu2').textContent = !url ? '請連上教室網路，會自動更新。'
      : local ? '目前只有這台電腦能測試。上課請用校內入口。'
      : fixed && !campus.ready ? '請確認入口已連線，再請同學加入。固定書籤不用更換。'
      : fixed ? '全班只要把這個網址加入書籤。下次換 IP 也會自動找老師。'
      : '這是臨時網址，老師換 IP 就會改變。要用同一個書籤，請設定校內入口。';
    $('hPort').textContent = location.port || '80';
    $('hBoard').href = '/scoreboard?lan=' + index;
    $('hJoinTop').href = $('hJoin').href = '/scoreboard?show=join&auto=1&lan=' + index;
  }
  function info(m) {
    // 重新驗證後等完整大廳同步，不重送斷線前在另一個主控已經失效的命令。
    if (m.t === 'hi') waitForLobby();
    const previous = urls[Number($('hLan').value) || 0];
    urls = studentUrls(m.urls);
    const wasPairing = campus.busy;
    campus = m.campus || {};
    if (m.t === 'hi' || wasPairing && !campus.busy && !campus.error) {
      $('campusUrl').value = campus.origin || '';
      if (campus.ready) $('campusSetup').open = false;
    }
    $('hLan').replaceChildren(...urls.map((url, i) => new Option(new URL(url).hostname, String(i))));
    $('hLan').value = String(Math.max(0, urls.indexOf(previous)));
    studentEntry();
  }
  $('campusForm').onsubmit = e => {
    e.preventDefault();
    if (campus.busy) return;
    send({ t: 'campusPair', origin: $('campusUrl').value, key: $('campusKey').value });
    $('campusKey').value = '';
  };
  $('campusForget').onclick = () => {
    const prior = campus.origin;
    confirmAction('解除校內入口配對？', '使用固定入口的同學會斷線。下次使用需要重新配對。', '解除配對',
      () => { if (!campus.busy && prior === campus.origin) send({ t: 'campusForget' }); });
  };
  function waitForLobby() {
    introRev = null;
    for (const id of ['hHold', 'hIntroListen', 'hIntroPractice', 'hIntroEnd', 'hPrepare', 'hMk']) $(id).disabled = true;
  }
  function requestIntro(value) {
    if (rooms.length || introRev === null || intro === value) return;
    send({ t: 'intro', value, from: intro, introRev });
  }
  // 狀態只來自伺服器，其他主控換段、結束或重連時也會更新。
  function showIntro(n) {
    const enabled = !!intro, practice = intro === 'practice';
    $('hIntro').hidden = $('hIntroTeacher').hidden = !enabled;
    $('hIntro').dataset.mode = intro;
    for (const id of ['hBr', 'hTeacher', 'hBoard', 'hMatchActions', 'hHold', 'hAll', 'hBottomOps', 'hIntroHelp']) $(id).hidden = enabled;
    $('hHold').classList.toggle('startIntro', !rooms.length);
    $('hHold').disabled = enabled || (!!rooms.length && !held && !live);
    if (rooms.length) $('hHold').setAttribute('aria-pressed', String(held));
    else $('hHold').removeAttribute('aria-pressed');
    $('hHold').textContent = !rooms.length ? '第一堂課' : held ? '繼續比賽' : '全班集合';
    $('hHold').title = !rooms.length ? '讓學生先看老師，再開放前兩關試飛' : '';
    if (!enabled) return;
    $('hStatus').textContent = practice ? '第一堂課 · 試飛中' : '第一堂課 · 看老師';
    const count = '已連線 ' + n + ' 台（依學生分頁估算）';
    if ($('hc').textContent !== count) $('hc').textContent = count;
    $('hIntroListen').disabled = !practice;
    $('hIntroPractice').disabled = practice;
    $('hIntroListen').setAttribute('aria-pressed', String(!practice));
    $('hIntroPractice').setAttribute('aria-pressed', String(practice));
    $('hIntroEnd').disabled = false;
    const heading = practice ? '第 1、2 關已開放' : '放下手把，看老師';
    if ($('hIntroHeading').textContent !== heading) {
      $('hIntroHeading').textContent = heading;
      $('hIntroGuide').textContent = practice ? '一人試飛，隊友觀察高度。停穩後再換下一位。' : '請全班先聽講解。準備好再按「開放前兩關」。';
    }
  }
  $('hIntroListen').onclick = () => requestIntro('listen');
  $('hIntroPractice').onclick = () => requestIntro('practice');
  $('hIntroEnd').onclick = () => requestIntro('');
  function clear() {
    if ($('confirmAction').open) $('confirmAction').close('cancel');
    clearTimeout(timer);
    closing = pending = null;
    $('hRoster').open = false;
    $('hSeating').replaceChildren();
    campus = {};
    $('campusKey').value = $('campusUrl').value = '';
    $('campusState').textContent = $('campusError').textContent = '';
    $('campusSetup').open = false;
    rooms = []; urls = []; held = live = false;
    $('hNames').value = $('hMoreNames').value = $('hWaitList').textContent = '';
    classNames = [];
    league = null;
    intro = '';
    showIntro(0);
    waitForLobby();
    selectLeague(false);
    classId = lastOpt = '';
    appending = null;
    estimate();
    drawQR($('qr'), '');
    $('hr').replaceChildren();
    $('hLan').replaceChildren();
    $('hu').textContent = $('hu2').textContent = '';
  }
  function list(all, n, frozen, info) {
    const { waiting, roster: names, assignment: method } = info;
    const nextIntro = !all.length && ['listen', 'practice'].includes(info.intro) ? info.intro : '';
    const introChanged = intro !== nextIntro;
    const reconnect = introRev === null;
    intro = nextIntro;
    introRev = info.introRev;
    if (reconnect) estimate();
    // 兩位老師可能在同一個大廳更新週期內結束舊班、開好新班，不能只看場地數。
    const changed = classId !== info.classId;
    const nextLeague = info.league || null;
    const newRound = nextLeague?.round !== league?.round;
    if (changed) {
      classId = info.classId;
      closing = appending = null;
      clearTimeout(timer);
      lastOpt = '';
      $('hMoreNames').value = $('hNames').value = '';
      $('hNamesBox').open = $('hExtra').open = false;
      $('hSeating').replaceChildren();
      if (!nextLeague && ($('hLeague').checked || league)) selectLeague(false);
      estimate();
    }
    league = nextLeague;
    classNames = names;
    const random = method === 'random';
    const first = !rooms.length && all.length;
    rooms = all;
    const cancelDemo = pending?.demo && (waiting.length || rooms.some(r => r.state === 'play' || r.slots.some(Boolean)));
    if (pending && (changed || introChanged || newRound || cancelDemo || !$('confirmAction').open || pending.scope !== actionScope(rooms, pending.t, pending.id))) {
      pending = null;
      if ($('confirmAction').open) {
        $('confirmAction').close('cancel');
        toast('場次已變動，請再確認一次。');
      }
    }
    held = frozen;
    live = anyPlaying(rooms);
    const players = rooms.flatMap(seated);
    const online = players.length;
    const prepared = players.filter(c => c.ready).length;
    const lost = rooms.reduce((sum, r) => sum + r.slots.filter(c => c?.off).length, 0);
    const playing = rooms.filter(r => r.state === 'play').length;
    const managed = rooms.filter(r => r.managed);
    if (changed || introChanged || newRound || first || !rooms.length && $('hSetup').hidden) {
      $('host').scrollTop = 0;
      $('hOptions').open = false;
      $('hRoster').open = false;
    }
    const canSeat = managed.some(r => r.state !== 'play' && r.slots.some(c => !c));
    $('hExtra').hidden = !names.length || !!league;
    $('hAdd').hidden = $('hRotate').hidden = !!league || !!intro;
    $('hLeagueLive').hidden = !league;
    $('hCSV').textContent = league ? '下載賽程與積分 CSV' : '下載賽果 CSV';
    if (appending && appending.every(name => names.includes(name))) {
      if (readNames('hMoreNames').join('\n') === appending.join('\n')) {
        $('hMoreNames').value = '';
        $('hExtra').open = false;
      }
      appending = null;
      toast('名單已更新，學生可以直接選名字。');
    }
    $('hShuffle').hidden = !waiting.length;
    $('hShuffle').disabled = held || live || !canSeat;
    $('hShuffle').textContent = '隨機分隊（' + waiting.length + ' 人）';
    $('hWaiting').hidden = !waiting.length;
    $('hWaitingCount').textContent = waiting.length + ' 人等待分隊' + (!canSeat ? '，請加開場地' : '');
    $('hWaitList').textContent = waiting.join('、');
    const key = managed.length ? optText(managed[0].opt) : '';
    if (key && key !== lastOpt) {
      refreshSettings(managed[0].opt);
      $('hOptions').open = false;
    }
    lastOpt = key;
    $('hSetup').hidden = $('hPrepBtns').hidden = !!rooms.length;
    $('hPlan').hidden = !!intro || !!league || live || (!!rooms.length && !managed.length);
    $('hPlan').classList.toggle('compact', !!rooms.length);
    $('hApply').hidden = !managed.length;
    $('hApply').disabled = held || live;
    roster(online, prepared, lost);
    $('hLive').hidden = !rooms.length;
    if (!intro) {
      $('hStatus').textContent = held ? '全班集合中' : live ? `${playing} 場進行中`
        : !rooms.length ? '準備上課' : !online ? '等待學生入座' : `${prepared} / ${online} 人準備好`;
      $('hc').textContent = `${n} 人連線　${online} 人入座　${rooms.length} 個場地` + (lost ? `　${lost} 席重連中` : '');
      if (waiting.length && !held && !live) $('hStatus').textContent = waiting.length + ' 人已報到，等候分隊';
      else if (random && !online && !live && rooms.length) $('hStatus').textContent = '等待學生報到';
    }
    $('hAll').disabled = held || live || !online || !!waiting.length;
    $('hRotate').disabled = held || live || !managed.some(r => r.slots.some(Boolean));
    showIntro(n);
    $('hAdd').disabled = rooms.length >= 12 || held;
    $('hStop').disabled = !live;
    $('hReset').disabled = live;
    $('hHelp').textContent = held ? '比賽時間已凍結。講解完畢後，按「繼續比賽」。'
      : live ? '中途講解請用「全班集合」。停賽會放棄該場進度。'
      : !managed.length ? '目前有學生自建房。要一鍵分場，請先讓學生離開或逐間關閉。'
      : waiting.length ? '按「隨機分隊」將等候的學生平均分到各場。已入座的同學會留在原位。'
      : random && !online ? '學生在入口選名字，按「等老師分隊」。報到後就能按「隨機分隊」。'
      : !online ? '學生在入口選名字，再按「加入」或「快速入座」。空位由電腦代打。'
      : '人數確認後可直接開賽。空場不會開始，未按準備的飛手也能上場。';
    if (league) {
      const { round, rounds, teams, done, total, finished, complete } = league;
      $('hLeagueRound').textContent = '單循環 · 第 ' + round + '／' + rounds + ' 輪' + (complete ? ' · 全部完賽' : finished ? ' · 本輪結束' : '');
      $('hLeagueScore').textContent = teams + ' 隊 · 已記錄 ' + done + '／' + total + ' 場。記分板可看積分。';
      $('hLeagueNext').hidden = complete;
      $('hLeagueNext').disabled = held || live || !finished || complete;
      $('hLeagueNext').textContent = complete ? '全部完賽' : '排第 ' + (round + 1) + ' 輪';
      const readyToStart = managed.some(r => r.state === 'lobby' && seated(r).length > 0);
      $('hAll').disabled = held || live || finished || !readyToStart;
      if (finished) $('hStatus').textContent = complete ? '單循環賽結束' : '第 ' + round + ' 輪結束';
      if (!live && !held) $('hHelp').textContent = complete
        ? '記分板可投影總成績。結束課堂會清除賽果，請先下載賽程與積分。'
        : finished ? '請先討論這一輪。按「排第 ' + (round + 1) + ' 輪」會保留隊友、自動換對手和位置。確認後再按「全部開始」。'
        : !readyToStart ? '學生選座號，按「加入固定隊」。請至少讓一位同學入座未賽場地。'
        : '請核對入座人數。按「全部開始」會啟動所有未賽場地，缺席和整個空場都由電腦代打。';
    }
    updateList($('hr'), rooms.map(r => {
      const playing = r.state === 'play';
      const empty = !seated(r).length;
      const activeNote = playing && `${seated(r).length} 人 · ${6 - seated(r).length} 台電腦`;
      const signals = playing && r.flags?.map((f, i) => flagLabel(f, i, r.penalty)).join('　');
      const demo = !held && !live && !online && !lost && !waiting.length && !r.slots.some(Boolean);
      const primary = playing ? '<button data-a="stop">停賽</button>'
        : demo ? '<button data-a="demo">AI 示範</button>'
        : `<button data-a="start" ${held || waiting.length || empty ? 'disabled' : ''}>${r.state === 'end' ? '重賽' : '開始'}</button>`;
      if (league) return roomRow(r,
        '<button data-a="watch" ' + (r.state === 'lobby' ? 'disabled' : '') + '>觀戰</button>',
        activeNote || (r.state === 'end' ? '已記分' : empty ? '全場電腦代打' : '已準備 ' + ready(r) + '／' + seated(r).length + ' 人'), signals);
      const actions = primary +
        `<button data-a="watch" ${r.state === 'lobby' ? 'disabled' : ''}>觀戰</button><button class="txt" data-a="close">${closing === actionScope([r], 'close', r.id) ? '再按一次關閉' : '關閉'}</button>`;
      const caption = activeNote || `${r.managed ? '老師管理' : '學生自建'}${seated(r).length && r.managed ? ' · 已準備 ' + ready(r) + ' / ' + seated(r).length : ''}`;
      return roomRow(r, actions, caption, signals);
    }).join(''));
  }
  $('hPlayers').oninput = $('hNames').oninput = estimate;
  $('hAssignment').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    assignment = b.dataset.mode;
    for (const el of $('hAssignment').children) el.setAttribute('aria-pressed', String(b === el));
  };
  $('hCopy').onclick = async () => {
    const url = $('hu').textContent;
    try {
      await navigator.clipboard.writeText(url);
      toast('已複製學生連結，可貼到班級群組。');
    } catch {
      const selection = getSelection();
      selection.selectAllChildren($('hu'));
      toast('請按 Ctrl+C 或 ⌘C 複製選取的學生網址。');
    }
  };
  $('hAppend').onclick = () => {
    const names = readNames('hMoreNames');
    if (!names.length) return toast('請輸入要加入的名字。');
    if (names.some(n => classNames.includes(n))) return toast('這個名字已在名單裡，請確認姓名或補上座號。');
    if (names.length + classNames.length > 72) return toast('本梯名單最多 72 位，請分梯次上課。');
    const problem = invalidNames(names);
    if (problem) return toast(problem);
    appending = names;
    send({ t: 'addNames', roster: names });
  };
  $('hShuffle').onclick = () => send({ t: 'shuffle' });
  $('hMinus').onclick = () => { $('hPlayers').stepDown(); estimate(); };
  $('hPlus').onclick = () => { $('hPlayers').stepUp(); estimate(); };
  $('hLan').onchange = studentEntry;
  $('hRoster').ontoggle = () => {
    if ($('hRoster').open) roster(rooms.flatMap(seated).length, rooms.reduce((n, r) => n + ready(r), 0),
      rooms.flatMap(r => r.slots).filter(c => c?.off).length);
  };
  refreshSettings(settings);
  $('hApply').onclick = () => ask({ t: 'classOpt', opt: { ...settings } }, '調整下一輪的賽制？',
    optText(settings) + '。老師管理的各場會重新等待準備，保留座位和已完成的賽果。', '套用賽制');
  estimate();
  $('hPrepare').onclick = () => prepare(false);
  $('hMk').onclick = () => prepare(true);
  $('hAdd').onclick = () => send({ t: 'create', introRev, opt: rooms.find(r => r.managed)?.opt || settings });
  $('hAll').onclick = () => send({ t: 'startall' });
  $('hLeagueNext').onclick = () => {
    if (league?.finished && !league.complete) send({ t: 'leagueNext' });
  };
  $('hHold').onclick = () => rooms.length ? send({ t: 'hold', value: !held }) : requestIntro('listen');
  $('hRotate').onclick = () => send({ t: 'rotate' });
  $('hStop').onclick = () => ask({ t: 'stopall' }, '要停止全部比賽嗎？',
    '進行中的場次會放棄本場比分，飛手會回到等待室。已完賽的紀錄會保留。', '全部停賽');
  $('hReset').onclick = () => ask({ t: 'resetClass' }, '要結束課堂嗎？',
    '老師管理的場地會全部關閉，班級賽果也會清除。需要留存請先取消並下載賽果。學生自建的場地會保留。', '結束並清除');
  $('hCSV').onclick = async () => {
    try {
      const reply = await fetch('/api/scoreboard', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!reply.ok) throw Error();
      const { history, league: tournament } = await reply.json();
      if (tournament) {
        const csv = leagueCSV(roundRobin(tournament.teams, tournament.teams / 2), tournament.scores);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = '穿環-單循環-' + tournament.teams + '隊.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        return;
      }
      if (!history.length) return toast('比賽結束後才有賽果可以下載。');
      downloadResults(history);
    } catch { toast('無法讀取賽果，請檢查網路。'); }
  };
  $('hr').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = +b.parentNode.dataset.id, t = b.dataset.a;
    const r = rooms.find(x => x.id === id);
    if (!r) return;
    const scope = actionScope(rooms, t, id);
    if (t === 'close' && closing !== scope && (r.slots.some(Boolean) || r.state === 'play')) {
      closing = scope;
      for (const btn of $('hr').querySelectorAll('[data-a="close"]')) btn.textContent = btn === b ? '再按一次關閉' : '關閉';
      clearTimeout(timer);
      timer = setTimeout(() => {
        closing = null;
        for (const btn of $('hr').querySelectorAll('[data-a="close"]')) btn.textContent = '關閉';
      }, 5000);
      return;
    }
    if (t === 'watch') return watch(id);
    if (t === 'demo') return ask({ t: 'start', id, demo: true }, '開啟一場 AI 示範？',
      '這場由六台電腦對戰。學生可觀戰，示範結束或停賽後才能進入這個場地。', '開始示範');
    if (t === 'stop') return ask({ t, id }, '要停止這場比賽嗎？', '本場比分會清除，飛手將回到等待室。', '停賽');
    if (t === 'close') closing = null;
    send({ t, id, scope });
  };
  return { info, list, clear, cancelAppend() { appending = null; } };
}
