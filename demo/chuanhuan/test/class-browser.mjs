// 研習、學生、控制台與投影的實際瀏覽器流程。只在本機臨時埠啟動。
import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createClassroom } from '../dist/server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-webgl'],
});
const server = createClassroom(), errors = [];
server.srv.listen(0, '127.0.0.1');
await once(server.srv, 'listening');
const origin = 'http://127.0.0.1:' + server.srv.address().port;
const boardData = async () => (await fetch(origin + '/api/scoreboard')).json();
async function open(link, width = 1024, height = 768) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(25000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    localStorage.setItem('chuanhuan.set', JSON.stringify({ gfx: 'low', volume: 0, voice: false }));
  });
  await p.goto(new URL(link, origin).href);
  return p;
}
async function host() {
  const p = await open('/host');
  await p.fill('#teacherCode', server.code);
  await p.click('#authGo');
  await p.waitForSelector('#qr svg');
  assert.equal(await p.evaluate(() => window.__game.view), null);
  return p;
}
async function confirm(p, selector) {
  await p.click(selector);
  await p.click('#confirmGo');
}
async function chooseName(p, value) {
  await p.waitForFunction(name => [...document.querySelector('#entryRoster').options]
    .some(o => o.value === name && !o.disabled), value);
  await p.selectOption('#entryRoster', value);
}
async function waiting(control, names) {
  await control.waitForFunction(value => document.querySelector('#hWaitList').textContent === value, names.join('、'));
  const data = await boardData();
  assert.equal(data.waitingCount, names.length);
  assert.ok(!('roster' in data) && !('waiting' in data));
}
async function disconnect(p) {
  await p.context().setOffline(true);
  await p.evaluate(() => window.__game.net.ws.close());
  await p.waitForFunction(() => !window.__game.net.up);
}
async function reconnect(p) {
  await p.context().setOffline(false);
  await p.waitForFunction(() => window.__game.net.up);
  await p.waitForSelector('#entryStatus.online');
}
async function seat(p) {
  await p.waitForSelector('#room');
  return [await p.innerText('#ro'), await p.getAttribute('#tms .me', 'data-k')];
}
try {
  const guide = await open('/teacher');
  assert.equal(await guide.locator('#phases button').count(), 6);
  assert.equal(await guide.locator('#print-plan tr').count(), 6);
  await guide.click('#tab-try');
  assert.equal(await guide.locator('#lessons button').count(), 5);
  await guide.click('#device button:nth-child(2)');
  assert.match(await guide.innerText('#layout'), /方向鍵/);
  await guide.click('#tab-cases');
  assert.equal(await guide.locator('#questions button').count(), 7);
  await guide.click('#answer');
  assert.match(await guide.innerText('#answer'), /再答/);
  await guide.click('#tab-setup');
  await guide.fill('#pupils', '30');
  await guide.fill('#devices', '10');
  assert.match(await guide.innerText('#estimate'), /10 人，開 2 場.*3 人輪流.*2 席/s);
  assert.equal(await guide.locator('canvas').count(), 0);
  await guide.close();

  const arrival = await open('/student', 390, 844);
  await arrival.waitForFunction(() => document.querySelector('#entryStatus').textContent === '老師尚未開啟主控台');
  assert.equal(await arrival.isDisabled('#entryQuick'), true);
  assert.equal(await arrival.getAttribute('.entryVideo', 'href'), '/student.mp4');
  assert.equal(await arrival.evaluate(() => window.__game.view), null);
  await arrival.fill('#entryName', '小熊');
  await arrival.click('#entryLearn');
  await arrival.click('#learn .bk');
  await arrival.fill('#entryName', '');
  await arrival.setViewportSize({ width: 535, height: 418 });
  await arrival.emulateMedia({ reducedMotion: 'reduce' });
  await arrival.click('#entryAI');
  await arrival.waitForFunction(() => window.__game.S?.fromEntry && !window.__game.screen);
  assert.deepEqual(await arrival.evaluate(() => {
    const { S } = window.__game;
    return [S.local, S.slot, S.opt.minutes, S.opt.timed, S.opt.ai, S.sim.human.filter(Boolean).length, S.names.length];
  }), [true, 0, 1, true, 0, 1, 6]);
  assert.equal((await boardData()).rooms.length, 0);
  assert.equal(await arrival.evaluate(() => window.__game.S.names[0]), '飛手');
  await arrival.waitForSelector('#msg.go');
  await arrival.waitForFunction(() => document.querySelector('#big').textContent.includes('開始') &&
    getComputedStyle(document.querySelector('#big')).opacity === '0');
  assert.ok(await arrival.evaluate(() => {
    const bounds = id => document.getElementById(id).getBoundingClientRect();
    return bounds('msg').top >= bounds('tr1').bottom && bounds('vbtn').right <= bounds('sc').left;
  }));
  await arrival.setViewportSize({ width: 390, height: 844 });
  await arrival.click('#mbtn');
  await arrival.click('#bQt');
  await arrival.waitForSelector('#studentEntry');
  const control = await host();
  await arrival.waitForSelector('#entryStatus.online');
  assert.match(await arrival.innerText('#entryHint'), /等老師分場/);
  assert.equal(await control.innerText('#hu'), origin + '/student');
  await control.click('#hAssignment [data-mode="manual"]');
  await control.fill('#hPlayers', '30');
  assert.equal(await control.innerText('#hEstimate'), '5 場');
  await control.click('#hNamesBox summary');
  await control.fill('#hNames', '小鹿\n小鹿');
  assert.equal(await control.isDisabled('#hPrepare'), true);
  const roster = Array.from({ length: 30 }, (_, i) => i === 6 ? '7號小鹿' : (i + 1) + ' 號');
  await control.fill('#hNames', roster.join('\n'));
  assert.equal(await control.innerText('#hEstimate'), '5 場');
  await control.click('#hPrepare');
  await control.waitForSelector('#hr .room:nth-child(5)');
  assert.equal(await control.isDisabled('#hAll'), true);
  assert.equal(await control.locator('#hr [data-a="start"]:enabled').count(), 0);
  await arrival.waitForSelector('#entryRoster');
  assert.equal(await arrival.locator('#entryRoster option').count(), 31);
  assert.equal(await arrival.isVisible('#createOwn'), false);
  const screen = await open(await control.getAttribute('#hJoin', 'href'), 1366, 768);
  await screen.waitForSelector('#boardQR svg');
  assert.equal(await screen.innerText('#joinUrl'), origin + '/student');
  assert.equal(await screen.locator('canvas').count(), 0);
  console.log('教師研習、分組試算、主控和獨立投影入口通過。');

  const pupil = await open('/', 800, 570);
  await pupil.waitForFunction(() => window.__game?.net.up);
  await pupil.fill('#nm', '7號小鹿');
  await pupil.click('#bLearn');
  await pupil.click('#learnStart');
  await pupil.waitForSelector('#lessonHint');
  await pupil.keyboard.press('Escape');
  await pupil.click('#bAgain');
  for (let lv = 0; lv < 5; lv++) {
    await pupil.waitForFunction(i => window.__game.S?.opt.lv === i && !window.__game.screen, lv);
    await pupil.waitForFunction(i => document.querySelector('#lessonTitle').textContent.startsWith('第 ' + (i + 1) + ' 關'), lv);
    // 直接加速物理時鐘。沿用真正的按鍵監聽器及輸入軸，沒有設定位置或分數。
    await pupil.evaluate(() => {
      const { S, inp } = window.__game;
      const codes = { up: 'KeyW', down: 'KeyS', forward: 'ArrowUp', back: 'ArrowDown', right: 'ArrowRight', left: 'ArrowLeft' };
      for (let n = 0; n < 500 && !S.meta.lesson.done; n++) {
        const code = codes[S.meta.lesson.action];
        const send = type => code && document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        send('keydown');
        S.update(0.1, () => inp.read());
        send('keyup');
      }
      if (!S.meta.lesson.done) throw Error('依提示飛行未通過第 ' + (S.opt.lv + 1) + ' 關');
    });
    await pupil.waitForSelector('#lessonEnd');
    assert.match(await pupil.innerText('#earnedCount'), new RegExp((lv + 1) + ' / 5'));
    await pupil.click('#learnNext');
  }
  await pupil.waitForSelector('#studentEntry');
  assert.equal(await pupil.isVisible('#createOwn'), false);
  await chooseName(pupil, '7號小鹿');
  await pupil.click('#entryQuick');
  await pupil.waitForSelector('#room');
  assert.match(await pupil.innerText('#myRole'), /紅隊.*前鋒/);
  await control.waitForSelector('#hr .room:nth-child(2) [data-a="start"]:disabled');
  await arrival.waitForSelector('#entryRoster option[value="7號小鹿"]:disabled', { state: 'attached' });
  await chooseName(arrival, '2 號');
  await arrival.click('#entryRooms [data-entry="join"][data-id="2"]');
  assert.equal((await seat(arrival))[0], '第 2 場');
  await arrival.click('#bLv');
  await arrival.waitForSelector('#studentEntry');
  await arrival.close();
  await pupil.click('#seatReady');
  await control.waitForFunction(() => document.querySelector('#hStatus').textContent.includes('1 / 1'));
  await control.click('#hRosterTitle');
  await control.waitForSelector('#hSeating .red');
  assert.match(await control.innerText('#hSeating'), /7號小鹿 ✓/);
  assert.doesNotMatch(JSON.stringify(await boardData()), /7號小鹿/);
  await pupil.click('#tms [data-k="2"]');
  await pupil.waitForFunction(() => document.querySelector('#myRole').textContent.includes('防守'));
  assert.equal(await pupil.getAttribute('#seatReady', 'aria-pressed'), 'false');
  await pupil.click('#seatReady');
  console.log('五關依提示過關、進入比賽、換位及重新準備通過。');

  await control.click('#hAll');
  await screen.waitForSelector('#overview');
  await screen.waitForSelector('#matches .live');
  await pupil.waitForFunction(() => window.__game.S?.meta?.p === 'play');
  assert.equal((await boardData()).rooms.filter(r => r.state === 'play').length, 1);
  await screen.click('#matches .live');
  await screen.waitForSelector('#spotlight');
  await screen.click('#return');
  await pupil.click('#mbtn');
  await pupil.click('#bPs');
  await control.click('#hHold');
  await pupil.waitForSelector('#collect');
  await screen.waitForSelector('#held');
  assert.equal(await pupil.isVisible('#set'), false);
  const paused = await pupil.evaluate(() => {
    window.initialWS = window.__game.net.ws;
    return window.__game.S.meta.k;
  });
  await pupil.waitForTimeout(4300);
  assert.equal(await pupil.evaluate(() => window.__game.S.meta.k), paused);
  assert.equal(await pupil.evaluate(() => window.initialWS === window.__game.net.ws), true);
  assert.match(await screen.innerText('#summary'), /1 場暫停中/);
  await pupil.evaluate(() => window.__game.net.ws.close());
  await pupil.waitForSelector('#recover');
  await pupil.waitForSelector('#collect');
  assert.deepEqual(await pupil.evaluate(() => [window.__game.S.slot, window.__game.S.meta.k]), [2, paused]);
  await control.click('#hHold');
  await pupil.waitForFunction(k => !window.__game.S.held && window.__game.S.meta.k > k, paused);
  console.log('自動切換投影、空場不開賽、集合蓋過選單、長暫停與同席重連通過。');

  await control.click('#hStop');
  await control.click('#confirmAction button[value="cancel"]');
  assert.equal((await boardData()).rooms[0].state, 'play');
  await confirm(control, '#hStop');
  await pupil.waitForSelector('#room');
  await control.click('#hRotate');
  await pupil.waitForFunction(() => document.querySelector('#myRole').textContent.includes('前鋒'));
  await control.click('#hOptions summary');
  await control.click('#ho [data-v="attack"]');
  await control.check('#hTimed');
  assert.match(await control.innerText('#hFormat'), /到點收場/);
  await control.click('#ho [data-v="3x3"]');
  assert.equal(await control.isChecked('#hTimed'), false);
  assert.equal(await control.isDisabled('#hTimed'), true);
  await control.click('#ho [data-v="1x1"]');
  await control.check('#hTimed');
  await confirm(control, '#hApply');
  await pupil.waitForFunction(() => document.querySelector('#ri').textContent.includes('全攻擊球'));
  assert.ok((await boardData()).rooms.every(r => r.opt.mode === 'attack' && r.opt.timed === true));
  assert.match(await pupil.innerText('#ri'), /到點收場/);
  const studying = await open('/student');
  await chooseName(studying, '6 號');
  await studying.click('#entryLearn');
  await studying.click('#learnStart');
  await studying.waitForSelector('#lessonHint');
  await confirm(control, '#hReset');
  await studying.waitForSelector('#entryName');
  assert.deepEqual(await studying.evaluate(() => [
    window.__game.screen, !!window.__game.S, document.querySelector('#nm').value,
    Object.keys(localStorage).filter(k => k.includes('missions.') || k.includes('class.')),
  ]), ['studentEntry', false, '', []]);
  await studying.close();
  await pupil.waitForSelector('#studentEntry');
  await screen.waitForSelector('#welcome');
  assert.equal((await boardData()).rooms.length, 0);
  await pupil.close();
  console.log('取消停賽、停賽後換位、改賽制保留座位與結束課堂通過。');

  // 不貼名單時自動編座號。先在空場示範，學生可以觀戰，不能中途加入。
  await control.waitForSelector('#hPrepare');
  await control.click('#hAssignment [data-mode="random"]');
  await control.fill('#hPlayers', '7');
  await control.click('#hPrepare');
  await control.waitForSelector('#hr .room:nth-child(2) [data-a="demo"]');
  const first = await open('/student', 390, 844);
  await first.waitForSelector('#entryRoster');
  assert.equal(await first.locator('#entryRoster option').count(), 8);
  assert.equal(await first.isVisible('#entryQuick'), false);
  assert.equal(await first.locator('#entryRooms [data-entry="join"]:visible').count(), 0);
  await confirm(control, '#hr .room:first-child [data-a="demo"]');
  await first.waitForSelector('#entryRooms [data-entry="watch"]');
  await screen.waitForSelector('#matches .live');
  await control.waitForSelector('#hr [data-a="stop"]');
  assert.match(await control.innerText('#hr .room:first-child'), /0 人 · 6 台電腦/);
  const demo = (await boardData()).rooms.filter(r => r.state === 'play');
  assert.equal(demo.length, 1);
  assert.equal(demo[0].online, 0);
  await chooseName(first, '1 號');
  assert.equal(await first.isDisabled('#entryWait'), true);
  await first.click('#entryRooms [data-entry="watch"]');
  await first.waitForFunction(() => window.__game.S?.slot === -1 && !!window.__game.S.meta);
  await confirm(control, '#hr [data-a="stop"]');
  await first.waitForSelector('#studentEntry');
  await first.waitForSelector('#entryWait:enabled');
  console.log('老師開空場 AI 示範、學生觀戰、停賽返回報到通過。');

  // 兩人同時選到同一名字，第一人送出後，第二人的選單不可改選別人或重複報到。
  const second = await open('/student', 800, 570);
  await chooseName(second, '1 號');
  await first.click('#entryWait');
  await first.waitForSelector('#entryWaiting');
  assert.equal(await first.isVisible('#toast[data-until-entry]'), false);
  await waiting(control, ['1 號']);
  await second.waitForSelector('#entryRoster option[value="1 號"]:disabled', { state: 'attached' });
  assert.equal(await second.inputValue('#entryRoster'), '1 號');
  assert.equal(await second.isDisabled('#entryWait'), true);
  await chooseName(second, '2 號');
  await second.click('#entryWait');
  await second.waitForSelector('#entryWaiting');
  await waiting(control, ['1 號', '2 號']);
  await disconnect(second);
  await waiting(control, ['1 號']);
  await reconnect(second);
  await waiting(control, ['1 號', '2 號']);
  assert.equal(await second.innerText('#entryWho'), '2 號');

  // 斷線時取消後，連回同一堂課不可以又自動報到。
  await disconnect(second);
  await second.click('#entryCancel');
  await second.waitForSelector('#entryWaiting', { state: 'hidden' });
  await waiting(control, ['1 號']);
  await reconnect(second);
  await second.waitForSelector('#entryWait:enabled');
  assert.equal(await second.isVisible('#entryWaiting'), false);
  await waiting(control, ['1 號']);
  await second.click('#entryWait');
  await waiting(control, ['1 號', '2 號']);
  assert.equal(await control.isDisabled('#hAll'), true);
  await control.click('#hShuffle');
  const seats = await Promise.all([seat(first), seat(second)]);
  assert.notEqual(seats[0][0], seats[1][0]);
  assert.deepEqual(seats.map(([, slot]) => Math.floor(Number(slot) / 3)).sort(), [0, 1]);
  assert.match(await first.innerText('#tms .me'), /1 號/);
  assert.match(await second.innerText('#tms .me'), /2 號/);
  assert.deepEqual((await boardData()).rooms.map(r => r.online), [1, 1]);
  for (const p of [first, second]) {
    assert.equal(await p.locator('#tms .slot:not(.me):disabled').count(), 5);
    assert.match(await p.innerText('#rh'), /老師已經分好隊/);
  }
  console.log('排隊不可重名、等候重連、離線取消、隨機分場和禁止自行換位通過。');

  const late = await open('/student', 390, 844);
  await late.waitForSelector('#entryRoster option[value="1 號"]:disabled', { state: 'attached' });
  await control.click('#hExtra summary');
  await control.fill('#hMoreNames', '8號小熊');
  await control.click('#hAppend');
  await chooseName(late, '8號小熊');
  await late.click('#entryWait');
  await waiting(control, ['8號小熊']);
  assert.equal(await control.isDisabled('#hAll'), true);
  assert.doesNotMatch(JSON.stringify(await boardData()), /8號小熊/);
  await control.click('#hShuffle');
  await late.waitForSelector('#room');
  assert.match(await late.innerText('#tms .me'), /8號小熊/);
  assert.deepEqual(await Promise.all([seat(first), seat(second)]), seats);
  assert.deepEqual((await boardData()).rooms.map(r => r.online).sort(), [1, 2]);
  await confirm(control, '#hReset');
  for (const p of [first, second, late]) {
    await p.waitForSelector('#studentEntry');
    await p.waitForSelector('#entryName');
    assert.equal(await p.locator('#entryRoster option').count(), 1);
  }
  // 剛關閉上一班就入座新場，舊的「房間已經關閉」不能留在學生的準備頁。
  await control.click('#hAssignment [data-mode="manual"]');
  await control.fill('#hPlayers', '6');
  await control.click('#hPrepare');
  await chooseName(first, '1 號');
  await first.click('#entryQuick');
  await first.waitForSelector('#room');
  assert.equal(await first.isVisible('#toast[data-until-entry]'), false);
  await confirm(control, '#hReset');
  await first.waitForSelector('#studentEntry');
  await control.click('#hLock');
  await first.waitForFunction(() => document.querySelector('#entryStatus').textContent === '老師尚未開啟主控台');
  assert.equal(await control.isVisible('#auth'), true);
  assert.deepEqual(errors, []);
  console.log('遲到補名單、保留原席、投影不含姓名、下課清除名單與主控鎖定通過。');
} finally {
  await browser.close();
  await server.close();
}
