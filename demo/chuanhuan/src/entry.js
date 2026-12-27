// 學生只選自己的姓名和場地。名單、排隊與座位的最終狀態由老師電腦送來。
const $ = id => document.getElementById(id);
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const emptySeats = r => r.slots.filter(s => !s).length;
const watchable = r => r.state === 'play' || r.state === 'end';
const nickname = value => value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();

export function installEntry({ enter, wait, cancel, learn, practice, manual, home, currentName, saveName }) {
  const screen = $('studentEntry'), field = $('entryName'), select = $('entryRoster');
  const quick = $('entryQuick'), queue = $('entryWait'), stop = $('entryCancel');
  const board = $('entryRooms'), rows = new Map();
  let state, saved, used, rooms, random, playing, free, league;

  function scheduledSeat() {
    if (!league) return null;
    const index = state.roster.indexOf(name());
    if (index < 0) return null;
    const team = String.fromCharCode(65 + Math.floor(index / 3));
    const room = rooms.find(r => r.match?.red === team || r.match?.blue === team);
    return room && { team, room, side: room.match.red === team ? '紅' : '藍' };
  }

  // 同學報到時，只改該姓名的可選狀態。不換掉整份下拉選單或改選下一位。
  function roster(names) {
    const before = select.value;
    const options = new Map(Array.from(select.options).slice(1).map(o => [o.value, o]));
    names.forEach((name, i) => {
      const option = options.get(name) || new Option(name, name);
      options.delete(name);
      const taken = used.has(name);
      if (option.disabled !== taken) option.disabled = taken;
      text(option, taken ? name + '（已使用）' : name);
      const here = select.options[i + 1];
      if (here !== option) select.insertBefore(option, here || null);
    });
    for (const o of options.values()) o.remove();
    const keep = names.includes(before) ? before : '';
    if (select.value !== keep) select.value = keep;
  }

  function name() {
    if (!state.roster.length) return nickname(field.value);
    return state.roster.includes(select.value) && !used.has(select.value) ? select.value : '';
  }

  function hint() {
    if (!state.up) return '正在連線到老師的電腦。';
    if (state.busy) return '正在確認，請稍等一下。';
    if (select.value && used.has(select.value)) return '這個姓名已有人使用。請選自己的姓名，或請老師幫忙。';
    if (!rooms.length) return state.teacher ? '比賽要等老師分場。新手任務不用填名字。' : '等老師上線，可以先做新手任務或和 AI 練習。';
    if (league) {
      if (league.complete) return '單循環已結束，一起看記分板。';
      const seat = scheduledSeat();
      if (!seat) return '先選自己的座號，看看你在哪一隊。';
      const { room, team, side } = seat;
      const label = '第 ' + league.round + ' 輪，' + team + ' 隊在第 ' + room.match.court + ' 場，穿' + side + '色。';
      return label + (room.state === 'play' ? '先觀戰，賽後再加入。' : '按「加入固定隊」入座。');
    }
    if (random && !state.teacher) return '等老師回來，就能排隊分隊。';
    if (random && playing) return '這一輪開打了！先觀戰，全部比完再排隊。';
    if (!free) return playing ? '目前沒有空位，可以先觀戰。' : '座位都有人了，請等老師安排。';
    if (state.roster.length && state.roster.every(n => used.has(n))) return '名單上的同學都報到了。找不到自己的名字，請告訴老師。';
    if (!name()) return state.roster.length ? '先選自己的座號和姓名。' : '先輸入暱稱，最多 10 個字。';
    return random ? '按下「等老師分隊」，輪到你就會自動入座。' : '可以快速入座，也可以選老師指定的場地。';
  }

  function actions() {
    if (!state) return;
    const ready = state.up && !state.busy && !state.self;
    const canJoin = ready && free > 0 && !!name();
    const seat = scheduledSeat();
    quick.disabled = !canJoin || random || !!league && (!seat || seat.room.state === 'play' || league.complete);
    queue.disabled = !canJoin || !random || !state.teacher || playing;
    stop.disabled = !state.self || (state.up && state.busy);
    $('entryManual').disabled = $('entryPad').disabled = $('entryAI').disabled = $('entryLearn').disabled = $('entryHome').disabled = !!state.self || (state.up && state.busy);
    text($('entryHint'), hint());
    $('entryHint').classList.toggle('taken', used.has(select.value));
    for (const { room, join, watch, row } of rows.values()) {
      row.classList.toggle('assigned', seat?.room === room);
      join.disabled = quick.disabled || room.state === 'play' || !emptySeats(room);
      watch.disabled = !ready || !watchable(room);
    }
  }

  // 同一場的「加入」與「觀戰」各用自己的按鈕，避免按住時開賽而誤觸另一動作。
  function roomRow(room) {
    const row = document.createElement('div'), info = document.createElement('div');
    const title = document.createElement('b'), detail = document.createElement('small');
    const buttons = document.createElement('div');
    row.className = 'entryRow';
    row.setAttribute('role', 'group');
    buttons.className = 'entryActions';
    info.append(title, detail);
    row.append(info, buttons);
    board.append(row);
    function button(action) {
      const el = document.createElement('button');
      el.type = 'button';
      el.dataset.entry = action;
      el.dataset.id = room.id;
      buttons.append(el);
      return el;
    }
    const join = button('join'), watch = button('watch');
    join.onclick = () => send(join, room.id);
    watch.onclick = () => { if (!watch.disabled) enter({ t: 'watch', id: room.id }); };
    return { row, title, detail, join, watch };
  }

  function roomList() {
    const shown = rooms.filter(r => !random || watchable(r));
    const keys = new Set(shown.map(r => r.uid ?? r.id));
    for (const [key, item] of rows) {
      if (!keys.has(key)) { item.row.remove(); rows.delete(key); }
    }
    for (const room of shown) {
      const key = room.uid ?? room.id;
      if (!rows.has(key)) rows.set(key, roomRow(room));
      const item = rows.get(key);
      item.room = room;
      const seats = emptySeats(room), live = room.state === 'play';
      text(item.title, room.name || '第 ' + room.id + ' 場');
      item.row.setAttribute('aria-label', item.title.textContent);
      const status = live ? (room.held ? '集合中' : '比賽中') : room.state === 'end' ? '已完賽' : '等候開賽';
      text(item.detail, status + (live || random || league ? '' : seats ? ' · 還有 ' + seats + ' 個空位' : ' · 已滿'));
      item.join.hidden = random || live || !!league;
      text(item.join, seats ? '加入' : '已滿');
      item.watch.hidden = !watchable(room);
      text(item.watch, live ? '觀戰' : '看結果');
    }
    $('entryEmpty').hidden = !!shown.length;
    text($('entryRoomTitle'), league ? '單循環賽' : random ? (shown.length ? '觀戰與結果' : '等候區') : '比賽場地');
    text($('entryCount'), league ? '第 ' + league.round + '／' + league.rounds + ' 輪' : !rooms.length ? '' : random ? state.waiting.length + ' 人等候' : free + ' 個空位');
    text($('entryEmptyTitle'), !state.up ? '連線中' : !rooms.length ? (state.teacher ? '聽到口令再試飛' : '等老師分場') : state.self ? '準備上場' : '先報到，再分隊');
    text($('entryEmptyNote'), !state.up ? '請留在這個畫面。' : !rooms.length ?
      (state.teacher ? '先聽老師說明。最後練習時，按「新手任務」，從第 1 關開始。' : '老師開好場地後，就可以入座。') : '分好隊後，這裡會顯示你的場地和隊伍。');
  }

  function update(next) {
    if (state && state.classId !== next.classId) select.value = '';
    state = next;
    random = state.assignment === 'random';
    league = state.assignment === 'league' && state.league;
    text(quick, league ? '加入固定隊' : '快速入座');
    rooms = state.up ? state.rooms.filter(r => r.managed) : [];
    playing = state.rooms.some(r => r.state === 'play');
    free = Math.max(0, rooms.reduce((n, r) => n + (r.state === 'play' ? 0 : emptySeats(r)), 0) - state.waiting.length);
    used = new Set(state.waiting);
    for (const r of state.rooms) for (const s of r.slots) if (s) used.add(s.n);
    const online = state.up && state.teacher;
    $('entryStatus').classList.toggle('online', online);
    text($('entryStatus'), !state.up ? '連線中' : online ? '老師已上線' : '老師尚未開啟主控台');
    const listed = state.roster.length > 0;
    const intro = online && !rooms.length && !state.self && !listed;
    screen.classList.toggle('firstClass', intro);
    $('entryRule').textContent = league ? '隊友固定。比完留在原畫面，下一輪自動換場。' : intro ? '聽到「集合」，請放下手把看老師。' : '紅、藍兩隊各 3 人，空位由電腦補上。';
    field.hidden = listed;
    select.hidden = !listed;
    $('entryLabel').htmlFor = listed ? select.id : field.id;
    text($('entryLabel'), listed ? '你的座號和姓名' : intro ? '暱稱（試飛可以不填）' : '你的暱稱');
    const current = currentName();
    if (saved !== current && document.activeElement !== field) {
      field.value = current;
      saved = current;
    }
    roster(state.roster);
    quick.hidden = random;
    queue.hidden = !random;
    $('entryIdentify').hidden = !!state.self;
    $('entryWaiting').hidden = !state.self;
    text($('entryWho'), state.self);
    text($('entryQueue'), !state.up ? '正在重新連線。要離開，請先取消等候。' : online ?
      '請留在這裡，老師分隊後會自動入座。要離開，請先取消等候。' : '老師暫時離線了，請稍等一下。');
    roomList();
    actions();
  }

  function send(button, id) {
    const value = name();
    if (button.disabled || !value) return;
    saveName(value);
    if (button === queue) wait(value);
    else if (button === quick) enter({ t: 'quickjoin', name: value });
    else enter({ t: 'join', id, name: value });
  }
  field.oninput = select.onchange = actions;
  field.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing || e.repeat) return;
    e.preventDefault();
    send(random ? queue : quick);
  };
  quick.onclick = () => send(quick);
  queue.onclick = () => send(queue);
  stop.onclick = () => cancel();
  function startPractice(start) {
    // 清空暱稱或座號已被使用時，不帶入上一位同學的練習身分。
    saveName(name());
    start();
  }
  $('entryLearn').onclick = () => startPractice(learn);
  $('entryManual').onclick = () => startPractice(manual);
  $('entryAI').onclick = () => startPractice(practice);
  $('entryHome').onclick = () => home();

  function focus() {
    if (!state || screen.hidden || screen.contains(document.activeElement)) return;
    const primary = state.self ? stop : screen.classList.contains('firstClass') ? $('entryLearn') : random ? queue : quick;
    const control = !primary.disabled ? primary : state.roster.length ? select : field;
    control.focus({ preventScroll: true });
  }
  return { update, focus };
}
