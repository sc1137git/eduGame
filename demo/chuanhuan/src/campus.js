const classroom = '/student#campus';
const entryKey = 'chuanhuan:campus-entry';
const prompts = {
  first: ['自動偵測中', '正在找老師', '請留在這一頁。\n找到老師後，就會自動進入教室。'],
  waiting: ['自動偵測中', '等老師上線', '請留在這一頁。\n老師上線後，就會自動進入教室。'],
  offline: ['連線中斷', '請連上校內網路', '請選老師指定的 Wi-Fi，或檢查網路線。\n連上後，這一頁會自動再試。'],
  error: ['正在重試', '暫時連不到入口', '請確認已連上校內網路。\n如果大家都連不上，請告訴老師。'],
  entering: ['連線成功', '老師已上線！', '正在進入教室。\n先聽老師說明，開賽才選座號。'],
  manual: ['找到教室了', '老師已上線！', '請按「進入教室」。\n先聽老師說明，開賽才選座號。'],
};

export function watchCampus(win) {
  const doc = win.document, get = id => doc.getElementById(id);
  const retry = get('retry'), enter = get('enter');
  let timer, pending, away = false, tried = false;
  const visible = () => !away && !doc.hidden;

  // 老師未上線時，從舊書籤 /student 也可能開到等待頁。先還原固定入口，
  // 以免稍後只改變 #campus 片段，瀏覽器卻沒有重新讀取遊戲。
  if (win.location.pathname === '/student') {
    try { win.history.replaceState(null, '', '/'); }
    catch { win.location.replace('/'); return; }
  }

  // 同一分頁剛被送回入口時，暫停自動進場，避免在兩頁之間跳個不停。
  // 只留時間，不存姓名、座號或主機資料。無法存取時仍有手動按鈕。
  try {
    const last = Number(win.sessionStorage.getItem(entryKey));
    tried = last > 0 && Math.abs(Date.now() - last) < 15000;
  } catch { tried = true; }

  function markEntry() {
    tried = true;
    try { win.sessionStorage.setItem(entryKey, String(Date.now())); return true; }
    catch { return false; }
  }

  function show(state) {
    if (doc.body.dataset.state !== state) {
      doc.body.dataset.state = state;
      [get('signal').textContent, get('title').textContent, get('hint').textContent] = prompts[state];
    }
    enter.hidden = state !== 'entering' && state !== 'manual';
    if (enter.hidden) enter.removeAttribute('href');
    else enter.href = classroom;
    retry.hidden = state === 'entering';
  }

  function cancel() {
    win.clearTimeout(timer);
    pending?.abort();
    pending = null;
    retry.disabled = false;
  }

  function pause() {
    cancel();
    show('first');
  }

  function again(state) {
    cancel();
    if (!visible()) return;
    show(state);
    // 限校內的網路可能被裝置判斷為離線，仍繼續查詢。
    timer = win.setTimeout(check, 2400);
  }

  function go() {
    cancel();
    if (!visible()) return;
    if (!markEntry()) return again('manual');
    try { win.location.replace(classroom); }
    catch { return again('manual'); }
    // 瀏覽器有時會擋下跳轉卻不拋錯。
    timer = win.setTimeout(() => again('manual'), 3000);
  }

  async function check(confirmed = false) {
    if (pending || !visible()) return;
    win.clearTimeout(timer);
    const request = pending = new AbortController();
    retry.disabled = true;
    const fail = () => {
      if (request === pending) again(win.navigator.onLine === false ? 'offline' : 'error');
    };
    timer = win.setTimeout(fail, 2600);
    try {
      if (win.location.protocol !== 'http:' && win.location.protocol !== 'https:') return fail();
      const reply = await win.fetch('/api/status', {
        signal: request.signal, cache: 'no-store', mode: 'same-origin',
        redirect: 'error', credentials: 'omit',
      });
      if (request !== pending) return;
      if (reply.status !== 200 || !/^application\/json(?:;|$)/i.test(reply.headers.get('Content-Type'))) return fail();
      const data = await reply.json();
      if (request !== pending) return;
      if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 2) return fail();
      if (data.online === false && data.url === null) {
        tried = false;
        try { win.sessionStorage.removeItem(entryKey); } catch {}
        return again('waiting');
      }
      // 只接受固定的學生路徑。連結始終由本站產生，絕不拼接回覆中的網址。
      if (data.online !== true || data.url !== '/student') return fail();
      if (tried) return again('manual');
      if (confirmed) return go();
      cancel();
      show('entering');
      timer = win.setTimeout(() => check(true), 650);
    } catch { fail(); }
  }

  enter.onclick = () => {
    if (enter.hidden) return;
    markEntry();
    again('manual');
  };
  retry.onclick = () => { tried = false; check(); };
  win.addEventListener('offline', () => again('offline'));
  win.addEventListener('online', () => check());
  win.addEventListener('pagehide', () => { away = true; pause(); });
  win.addEventListener('pageshow', () => { if (away) { away = false; check(); } });
  doc.addEventListener('visibilitychange', () => visible() ? check() : pause());
  show('first');
  check();
}

if (typeof window !== 'undefined') watchCampus(window);
