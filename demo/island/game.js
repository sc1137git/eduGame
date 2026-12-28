(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const start = document.body.dataset.start;
  if (start && !params.has('scene') && !params.has('scenes')) {
    if (start === 'scenes') params.set('scenes', '');
    else params.set('scene', start);
  }
  const help = '正向穿環得分，退回中線再進攻';
  const dialog = $('dialog');
  const msg = $('game-msg');
  const inspect = params.has('inspect');
  const stepMode = inspect && params.has('t');
  let view;

  function error(message) {
    $('loading').hidden = false;
    $('loading').textContent = message;
    const retry = document.createElement('button');
    retry.className = 'primary';
    retry.textContent = '重新載入';
    retry.onclick = () => location.reload();
    $('loading').appendChild(retry);
  }

  try {
    view = Island.createScene($('canvas-container'), params);
  } catch (e) {
    console.error(e);
    error('無法開啟 3D 場景，請確認瀏覽器支援 WebGL 並已開啟硬體加速。');
    return;
  }

  const destinations = [...document.querySelectorAll('button[data-scene]')];
  const explore = {
    island: '自由探索群島', stars: '自由探索月面基地', desert: '自由探索沙丘與石拱',
    taipei: '自由探索信義區', bitan: '沿河低飛，穿過碧潭吊橋'
  };
  let current;
  function showDestination() {
    current?.removeAttribute('aria-current');
    current = destinations.find(button => button.dataset.scene === view.destinationId);
    const name = current.querySelector('b').textContent;
    document.title = '無人機足球｜' + name + ' · eduGame';
    document.body.dataset.world = view.destinationId;
    $('canvas-container').setAttribute('aria-label', name + '無人機足球場');
    $('world-name').textContent = name;
    $('btn-worlds').setAttribute('aria-label', name + '，切換飛行場景');
    current.setAttribute('aria-current', 'true');
  }
  showDestination();
  let openedFromPause = false;

  const { Flight, axes, clamp } = Island;
  const game = new Flight(), pressed = new Set(), joy = axes(), tilt = axes();
  const pad = new Island.FlightPad();
  const releases = [];
  const state = {
    screen: 'ready', manual: false, ground: params.get('takeoff') === 'pad', props: true, battery: true,
    tilt: false, tiltBase: null, snap: true, noticeLeft: 0
  };
  const toggled = (id, active) => $(id).setAttribute('aria-checked', String(active));
  let time = stepMode ? Number(params.get('t')) : 0;
  let last = 0, sampleFrames = 0, sampleTime = 0, dirty = true;
  const fineMotion = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function updateText(id, value) {
    if ($(id).textContent !== value) $(id).textContent = value;
  }
  const two = n => String(n).padStart(2,'0');
  function telemetry() {
    const secs = Math.ceil(Math.max(0, game.remaining - 1e-7));
    updateText('timer-val', two(Math.floor(secs / 60)) + ':' + two(secs % 60));
    updateText('score', two(game.score));
    updateText('height', game.y.toFixed(1));
    updateText('speed-val', game.speed.toFixed(1));
    $('scoreboard').classList.toggle('urgent', secs <= 15);
  }

  function notice(text, kind = 'status', seconds = 1.65) {
    $('notice').hidden = false;
    $('notice').dataset.kind = kind;
    $('notice').textContent = text;
    state.noticeLeft = seconds;
    dirty = true;
  }

  function flightHint() {
    const { PAD, GATE } = Island;
    if (pad.connected && pad.centerFirst) return '請先將手把兩支搖桿回中';
    if (game.pad && game.y < .2 && Math.hypot(game.x, game.z - PAD.z) < PAD.radius + .06) {
      return '上推左搖桿或按 W 起飛';
    }
    if (game.mode === 'free') {
      if (Math.hypot(game.x,game.z) > 26.9) return '已到飛行邊界，請轉向';
      if (view.destinationId === 'desert' && Math.hypot(game.x,game.z - PAD.z) < 2) {
        return '朝右側石拱低飛，從拱下穿過';
      }
      if (view.destinationId === 'bitan' && game.z < -14) return '已抵達吊橋北側';
      return explore[view.destinationId];
    }
    if (!game.canScore) return '退回黃旗中線，再次進攻';
    if (game.z < GATE.z) return '先退到球門前，再向前穿環';
    if (game.y < GATE.height - GATE.radius) return '上升至 1.2 公尺，對準球門';
    if (game.y > GATE.height + GATE.radius) return '下降至 1.2 公尺，對準球門';
    if (game.score && game.z > 0) return '已回中線，準備進攻';
    return '對準球門，向前穿環';
  }

  function flightEvent(event) {
    switch (event) {
      case 'goal':
        notice('進球！ +1', 'goal', 1.1);
        break;
      case 'blocked': notice('守門員攔截，換個角度試試'); break;
      case 'miss': notice('退後對準紅白球門再試一次'); break;
      case 'reverse': notice('反向穿環不計分'); break;
      case 'end':
        telemetry();
        state.screen = 'ended';
        $('result').textContent = '本局得分　' + game.score;
        openPage('pause');
        break;
    }
  }

  function clearControls() {
    pressed.clear();
    pad.release();
    for (const release of releases) release();
    state.tiltBase = null;
    tilt.pitch = tilt.roll = 0;
    Object.assign(game.input, axes());
    game.speed = 0;
  }

  function setView(fixed) {
    view.setFixed(fixed);
    $('btn-view').setAttribute('aria-pressed', String(fixed));
    $('btn-view').title = fixed ? '切換成跟隨視角 (V)' : '切換成定點視角 (V)';
    state.snap = true;
    dirty = true;
  }

  function changeView() {
    setView(!view.fixed);
    notice(view.fixed ? '定點視角 · 1.5 公尺' : '跟隨視角 · 可縮放');
  }

  function updateSetup() {
    const fitted = state.props && state.battery;
    $('setup').hidden = fitted;
    $('start').hidden = !fitted;
    $('btn-prop').disabled = state.props;
    $('btn-batt').disabled = state.battery;
    $('btn-prop').textContent = state.props ? '已安裝螺旋槳' : '1. 安裝螺旋槳';
    $('btn-batt').textContent = state.battery ? '已安裝電池' : '2. 安裝電池';
    msg.textContent = fitted ? (game.pad ? '從 H 起飛，開始後按 W 或上推左搖桿' : help) : '完成兩項裝機練習，再選擇飛行模式';
    dirty = true;
  }

  function reset(mode) {
    const play = Boolean(mode), free = mode === 'free';
    if (play && (!state.props || !state.battery)) return;
    closePage();
    clearControls();
    game.pad = state.manual || state.ground;
    game.reset(mode);
    state.screen = play ? 'playing' : 'ready';
    document.body.dataset.state = state.screen;
    $('notice').hidden = true;
    $('instruments').hidden = !play;
    $('btn-pause').hidden = !play;
    $('btn-help').hidden = play;
    $('clock-group').hidden = $('score-group').hidden = free;
    $('free-label').hidden = !free;
    if (play) {
      $('start').hidden = $('setup').hidden = true;
      msg.textContent = flightHint();
    } else {
      state.props = state.battery = !state.manual;
      setView(false);
      view.setZoom(1);
      updateSetup();
    }
    last = 0;
    state.snap = dirty = true;
    telemetry();
  }

  function home() {
    if (state.screen !== 'playing') return;
    clearControls();
    game.x = game.yaw = 0;
    game.z = Island.PAD.z;
    game.y = game.pad ? Island.PAD.top + Island.PAD.skids : Island.GATE.height;
    game.canScore = true;
    view.setZoom(1);
    state.snap = true;
    msg.textContent = flightHint();
    notice('已返回起點');
  }

  function openPage(page) {
    clearControls();
    const ended = state.screen === 'ended';
    const choosing = page === 'worlds';
    openedFromPause = choosing && dialog.open && !$('pause-page').hidden;
    dialog.classList.toggle('choosing', choosing);
    for (const name of ['help','settings','pause','worlds']) $(name + '-page').hidden = name !== page;
    $('dialog-title').textContent = { worlds: '選擇飛行場景', help: '操作說明', settings: '飛行設定', pause: ended ? '時間到！' : '飛行暫停' }[page];
    $('worlds-note').hidden = state.screen !== 'playing';
    $('worlds-note').textContent = openedFromPause ? '切換場景會結束本局。關閉選單可返回暫停畫面。' : '切換場景會結束本局。關閉選單即可繼續飛行。';
    $('result').hidden = !ended;
    $('btn-reset').className = ended ? 'primary' : 'secondary';
    $('btn-continue').hidden = ended;
    $('btn-close').hidden = ended && !choosing;
    $('btn-reset').textContent = ended ? '再挑戰一次' : '重置場地';
    $('btn-goalie').disabled = game.mode === 'free';
    $('btn-build').disabled = state.screen !== 'ready';
    $('btn-ground').parentElement.hidden = state.screen !== 'ready';
    $('btn-ground').disabled = state.manual;
    toggled('btn-ground', state.ground || state.manual);
    $('btn-build').parentElement.hidden = state.screen !== 'ready';
    $('btn-goalie').parentElement.hidden = game.mode === 'free';
    if (!dialog.open) dialog.showModal();
    $('pad-pause').hidden = !pad.connected;
    if (pad.connected) {
      $('pad-pause').textContent = '十字鍵 ↑ ↓ 選擇，A／× 確認';
      if (page === 'pause') $(ended ? 'btn-reset' : 'btn-continue').focus();
    }
    dialog.scrollTop = 0;
    if (choosing) current.focus({preventScroll:true});
    dirty = true;
  }
  function closePage() {
    if (dialog.open) dialog.close();
    pad.release();
    last = 0;
    dirty = true;
    state.tiltBase = null;
    tilt.roll = tilt.pitch = 0;
  }
  function dismissPage() {
    if (openedFromPause) openPage('pause');
    else if (state.screen !== 'ended') closePage();
  }
  function moveDestination(direction) {
    const index = destinations.indexOf(document.activeElement);
    const count = destinations.length;
    destinations[index < 0 ? 0 : (index + direction + count) % count].focus();
  }
  // Keep the same canvas, controller and settings, including in the offline file.
  for (const button of destinations) button.onclick = () => {
    const id = button.dataset.scene;
    if (button === current) dismissPage();
    else {
      view.select(id);
      showDestination();
      time = stepMode ? Number(params.get('t')) : 0;
      sampleTime = sampleFrames = 0;
      openedFromPause = false;
      reset();
    }
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      const url = new URL(location.href);
      url.searchParams.delete('scenes');
      url.searchParams.set('scene', id);
      try { history.replaceState(history.state, '', url.href); } catch { /* Embedded view */ }
    }
  };
  function pause() {
    if (dialog.open && state.screen !== 'ended') closePage();
    else if (state.screen === 'playing') openPage('pause');
  }

  $('btn-view').onclick = changeView;
  $('btn-start').onclick = () => reset('match');
  $('btn-free').onclick = () => reset('free');
  $('btn-prop').onclick = () => { state.props = true; updateSetup(); };
  $('btn-batt').onclick = () => { state.battery = true; updateSetup(); };
  $('btn-ground').onclick = () => {
    state.ground = !state.ground;
    game.pad = state.ground;
    game.reset();
    state.snap = true;
    toggled('btn-ground', state.ground);
    const url = new URL(location.href);
    if (state.ground) url.searchParams.set('takeoff', 'pad');
    else url.searchParams.delete('takeoff');
    if (location.protocol.startsWith('http')) {
      try { history.replaceState(history.state, '', url.href); } catch { /* Embedded view */ }
    }
    updateSetup();
  };
  $('btn-build').onclick = () => {
    state.manual = !state.manual;
    game.pad = state.manual || state.ground;
    $('btn-ground').disabled = state.manual;
    toggled('btn-ground', game.pad);
    game.reset();
    state.snap = true;
    state.props = state.battery = !state.manual;
    toggled('btn-build', state.manual);
    updateSetup();
  };
  $('btn-goalie').onclick = () => {
    game.defence = !game.defence;
    toggled('btn-goalie', game.defence);
    dirty = true;
  };
  $('btn-help').onclick = () => openPage('help');
  $('btn-choose').onclick = $('btn-worlds').onclick = () => openPage('worlds');
  $('btn-settings').onclick = () => openPage('settings');
  $('btn-pause').onclick = pause;
  $('btn-home').onclick = home;
  $('btn-exit').onclick = () => reset();
  $('btn-reset').onclick = () => reset(game.mode);
  for (const id of ['btn-continue','btn-close','btn-apply','btn-got-it']) $(id).onclick = dismissPage;
  dialog.addEventListener('cancel', e => {
    e.preventDefault();
    dismissPage();
  });
  $('quality').onchange = () => {
    view.setQuality($('quality').value);
    sampleFrames = sampleTime = 0;
    dirty = true;
  };
  if (['low','high'].includes(params.get('quality'))) {
    $('quality').value = params.get('quality');
    $('quality').onchange();
  }

  function motion(e) {
    if (!state.tilt || dialog.open || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
    if (!state.tiltBase) state.tiltBase = { beta: e.beta, gamma: e.gamma };
    const angle = (screen.orientation?.angle || window.orientation || 0) * Math.PI / 180;
    const beta = e.beta - state.tiltBase.beta, gamma = e.gamma - state.tiltBase.gamma;
    const neutral = x => Math.abs(x) < 1.3 ? 0 : clamp(x / 25, -1, 1);
    tilt.pitch = neutral(gamma * Math.sin(angle) - beta * Math.cos(angle));
    tilt.roll = neutral(gamma * Math.cos(angle) + beta * Math.sin(angle));
  }

  $('btn-tilt').onclick = async () => {
    const detail = $('tilt-detail');
    try {
      if (!state.tilt) {
        if (!window.DeviceOrientationEvent) throw new Error();
        if (typeof DeviceOrientationEvent.requestPermission === 'function') {
          const permission = await DeviceOrientationEvent.requestPermission();
          if (permission !== 'granted') throw new Error();
        }
        window.addEventListener('deviceorientation', motion);
        detail.textContent = '關閉選單時，將裝置保持在舒適角度校正';
      } else {
        window.removeEventListener('deviceorientation', motion);
        detail.textContent = '傾斜裝置控制水平移動';
      }
      state.tilt = !state.tilt;
      toggled('btn-tilt', state.tilt);
      state.tiltBase = null;
      tilt.pitch = tilt.roll = 0;
    } catch {
      detail.textContent = '無法取得感測器權限，請改用搖桿';
    }
  };

  // One captured pointer per stick. Releasing either finger leaves the other intact.
  function joystick(name, xAxis, yAxis, negative, positive, up, down) {
    const zone = $('joy-' + name), knob = $('knob-' + name);
    // The Mode 2 transmitter mirrors the same inputs, even without a Gamepad API device.
    const preview = $('preview-' + name), shaft = $('shaft-' + name);
    const caps = zone.parentNode.querySelectorAll('kbd');
    let pointer = null, cx, cy, radius;
    function render() {
      const x = joy[xAxis] + pad.input[xAxis] + pressed.has(positive) - pressed.has(negative);
      const y = joy[yAxis] + pad.input[yAxis] + pressed.has(up) - pressed.has(down);
      const length = Math.max(1, Math.hypot(x,y));
      const scale = 32 / .36 / length;
      knob.style.transform = 'translate(' + x * scale + '%, ' + -y * scale + '%)';
      zone.classList.toggle('active', Boolean(x || y));
      const px = 32 * x / length, py = -32 * y / length;
      shaft.setAttribute('x2', px);
      shaft.setAttribute('y2', py);
      preview.setAttribute('transform', 'translate(' + px + ' ' + py + ')');
      preview.classList.toggle('active', Boolean(x || y));
      updateText('controller-source', pad.connected ? '已連線' :
        joy.throttle || joy.yaw || joy.pitch || joy.roll ? '螢幕搖桿' : '鍵盤');
      [up,down,negative,positive].forEach((key, i) => caps[i].classList.toggle('held', pressed.has(key)));
    }
    function move(e) {
      if (pointer !== e.pointerId) return;
      const dx = e.clientX - cx, dy = cy - e.clientY;
      const scale = Math.max(radius,Math.hypot(dx,dy));
      joy[xAxis] = dx / scale;
      joy[yAxis] = dy / scale;
      render();
    }
    function release(e) {
      if (e && e.pointerId !== pointer) return;
      pointer = null;
      joy[xAxis] = joy[yAxis] = 0;
      render();
    }
    releases.push(release);
    zone.addEventListener('pointerdown', e => {
      if (pointer !== null || e.button !== 0) return;
      if (state.screen === 'ready') reset('match');
      if (state.screen !== 'playing') return;
      const rect = zone.getBoundingClientRect();
      radius = rect.width * .32;
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
      pointer = e.pointerId;
      zone.setPointerCapture(pointer);
      move(e);
    });
    zone.addEventListener('pointermove', move);
    for (const event of ['pointercancel','pointerup','lostpointercapture']) zone.addEventListener(event, release);
    return render;
  }

  const sticks = [joystick('left','yaw','throttle','a','d','w','s'),
    joystick('right','roll','pitch','arrowleft','arrowright','arrowup','arrowdown')];

  function padMenu(action) {
    if (!$('worlds-page').hidden) {
      if (action === 'pause' || action === 'back') dismissPage();
      else if (action === 'confirm') {
        if (destinations.includes(document.activeElement)) document.activeElement.click();
        else dismissPage();
      } else if (action === 'left' || action === 'up') moveDestination(-1);
      else if (action === 'right' || action === 'down') moveDestination(1);
      return;
    }
    if (action === 'pause' || action === 'back') {
      if (state.screen === 'ended') reset();
      else closePage();
      return;
    }
    const items = [...dialog.querySelectorAll('section:not([hidden]) :is(button,select):enabled')];
    const index = items.indexOf(document.activeElement);
    if (action === 'up' || action === 'down') {
      const next = index < 0 ? 0 : (index + (action === 'up' ? -1 : 1) + items.length) % items.length;
      items[next]?.focus();
    } else if (items[index] === $('quality')) {
      const select = $('quality');
      if (['confirm','left','right'].includes(action)) {
        const n = select.options.length;
        select.selectedIndex = (select.selectedIndex + n + (action === 'left' ? -1 : 1)) % n;
        select.onchange();
      }
    } else if (action === 'confirm') {
      (items[index] || $('btn-close')).click();
    }
  }

  function padAction(action) {
    if (dialog.open) return padMenu(action);
    const ready = state.screen === 'ready';
    if (action === 'up') openPage('settings');
    else if (action === 'down') openPage('help');
    else if (action === 'left' || action === 'right') openPage('worlds');
    else if (action === 'view') changeView();
    else if (action === 'back') home();
    else if (action === 'pause' && !ready) pause();
    else if (ready && (action === 'confirm' || action === 'pause')) {
      if (!state.props) $('btn-prop').click();
      else if (!state.battery) $('btn-batt').click();
      else reset('match');
    } else if (ready && action === 'alt') reset('free');
    else if (!view.fixed && (action === 'zoomIn' || action === 'zoomOut')) {
      view.setZoom(view.zoom * (action === 'zoomIn' ? .8 : 1.25));
      dirty = true;
    }
  }

  function padChanged(lost) {
    const messages = {
      waiting: '尚未偵測到手把。連接後在遊戲中按一下手把按鍵。',
      connected: '實體手把已連線。請將雙搖桿回中，按 Start／Options 暫停。',
      unsupported: '手把沒有標準雙搖桿配置。可嘗試切換至 XInput 模式。',
      unavailable: '此瀏覽器未開放手把功能。請用支援手把的瀏覽器開啟 HTTPS 網頁。'
    };
    document.body.classList.toggle('pad-on', pad.connected);
    sticks.forEach(render => render());
    updateText('pad-status', messages[pad.status]);
    if (lost) {
      suspend();
      if (dialog.open && !$('pause-page').hidden && state.screen === 'playing') {
        $('pad-pause').hidden = false;
        $('pad-pause').textContent = '手把已斷線。可重新連接或改用螢幕搖桿，再按繼續。';
      } else if (!dialog.open) notice('手把已斷線');
    } else if (pad.connected && !dialog.open) {
      notice('手把已連線 · Start 暫停', 'status', 2.5);
    } else if (pad.connected && !$('pause-page').hidden) {
      $('pad-pause').hidden = false;
      $('pad-pause').textContent = '手把已連線。十字鍵 ↑ ↓ 選擇，A／× 確認';
      $(state.screen === 'ended' ? 'btn-reset' : 'btn-continue').focus();
    }
  }

  function pollPad() {
    if (pad.status === 'unavailable' || !document.hasFocus()) return;
    const before = pad.status;
    let pads;
    // Some embedded browsers deny access through Permissions Policy.
    try { pads = navigator.getGamepads?.(); } catch { pads = null; }
    const sample = pad.sample(pads);
    if (before !== pad.status) padChanged(before === 'connected');
    if (sample?.action) padAction(sample.action);
    if (sample?.moved && !dialog.open) sticks.forEach(render => render());
  }
  window.addEventListener('gamepaddisconnected', e => {
    if (e.gamepad.index !== pad.index) return;
    pad.disconnect();
    padChanged(true);
  });
  const keys = new Set(['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright']);
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const key = e.key.toLowerCase();
    if (dialog.open) {
      if (!$('worlds-page').hidden && key.startsWith('arrow')) {
        e.preventDefault();
        moveDestination(key === 'arrowleft' || key === 'arrowup' ? -1 : 1);
      } else if (key === 'm' && !e.repeat && !$('worlds-page').hidden) dismissPage();
      if (key === 'p' && !e.repeat && !$('pause-page').hidden && state.screen === 'playing') {
        e.preventDefault();
        closePage();
      }
      return;
    }
    if (keys.has(key)) {
      e.preventDefault();
      if (state.screen === 'ready' && !e.repeat) reset('match');
      if (state.screen === 'playing') pressed.add(key);
      sticks.forEach(render => render());
    } else if (!e.repeat) {
      if (key === 'v') changeView();
      if (key === 'r') home();
      if (key === 'h') openPage('help');
      if (key === 'm') openPage('worlds');
      if (key === 'escape' || key === 'p') { e.preventDefault(); pause(); }
      if (key === ' ' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        if (state.screen === 'ready') reset('match');
        else pause();
      }
    }
  });
  window.addEventListener('keyup', e => {
    if (pressed.delete(e.key.toLowerCase())) sticks.forEach(render => render());
  });

  // Pinch is restricted to the canvas so using both sticks doesn't change zoom.
  const canvas = view.canvas, touches = new Map();
  let startSpread = 0, startZoom;
  function spread() {
    const [a, b] = touches.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.addEventListener('pointerdown', e => {
    if (view.fixed || e.pointerType !== 'touch') return;
    touches.set(e.pointerId, e);
    canvas.setPointerCapture(e.pointerId);
    if (touches.size === 2) { startSpread = spread(); startZoom = view.zoom; }
  });
  canvas.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, e);
    if (touches.size === 2 && !view.fixed && startSpread) {
      view.setZoom(startZoom * startSpread / Math.max(1,spread()));
      dirty = true;
    }
  });
  for (const event of ['pointercancel','pointerup','lostpointercapture']) {
    canvas.addEventListener(event, e => { touches.delete(e.pointerId); startSpread = 0; });
  }
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (view.fixed || e.ctrlKey) return;
    view.setZoom(view.zoom * Math.exp(clamp(e.deltaY * .0015, -.36, .36)));
    dirty = true;
  }, { passive: false });

  function suspend() {
    clearControls();
    pad.ignoreHeldButtons();
    touches.clear();
    if (state.screen === 'playing' && !dialog.open) openPage('pause');
    last = 0;
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  window.addEventListener('resize', () => { clearControls(); state.snap = dirty = true; });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    suspend();
    error('3D 顯示暫時中斷，正在恢復畫面。');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    $('loading').hidden = true;
    dirty = true;
  });

  const control = axes();
  const keyAxis = (a,b) => Number(pressed.has(a)) - Number(pressed.has(b));
  function tick(dt) {
    const playing = state.screen === 'playing';
    if (!dialog.open) {
      time += dt;
      state.noticeLeft -= dt;
      if (state.noticeLeft <= 0) $('notice').hidden = true;
      if (playing) {
        control.throttle = joy.throttle + pad.input.throttle + keyAxis('w','s');
        control.yaw = joy.yaw + pad.input.yaw + keyAxis('d','a');
        control.pitch = joy.pitch + pad.input.pitch + keyAxis('arrowup','arrowdown') + tilt.pitch;
        control.roll = joy.roll + pad.input.roll + keyAxis('arrowright','arrowleft') + tilt.roll;
        game.update(dt, control, flightEvent, view.clearance, view.ceiling);
        telemetry();
        updateText('game-msg', flightHint());
      }
    }
    view.render(game, time, dt, playing || (fineMotion && !state.manual),
      state.props, state.battery, state.snap);
    dirty = state.snap = false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    // Poll while paused as well, so the same button can resume the game.
    if (!document.hidden) pollPad();
    if (document.hidden || (!dirty && (dialog.open || stepMode))) { last = 0; return; }
    const dt = last ? Math.max(0, now - last) * .001 : 0;
    if (!dirty && state.screen === 'ready' && dt < 1 / (fineMotion ? 31 : 6)) return;
    last = now;
    if (dt && !stepMode && !dialog.open && state.screen === 'playing') {
      // Exclude shader compilation. Slow devices retain the same physics and
      // controls while dropping the planar mirror pass and finest three waves.
      if (game.elapsed > .75 && $('quality').value === 'auto') {
        sampleTime += dt;
        sampleFrames++;
        if (sampleTime >= 2.5) {
          view.reduceCost(sampleFrames / sampleTime);
          sampleFrames = sampleTime = 0;
        }
      }
    }
    // Use wall time for a fair three-minute challenge even on slow displays.
    // While exploring there is no clock to catch up after a stalled frame.
    tick(stepMode ? 0 : game.mode === 'free' ? Math.min(dt, 1) : dt);
  }

  reset();
  if (inspect) {
    window.islandDebug = { game, view, state, tick, stats: view.stats };
    if (params.has('clean')) $('hud').hidden = true;
    if (params.has('fixed')) setView(true);
    if (params.has('zoom')) view.setZoom(Number(params.get('zoom')));
  }
  tick(0);
  $('loading').hidden = true;
  if (params.has('scenes') && !params.has('clean')) openPage('worlds');
  requestAnimationFrame(frame);
})();
