// 真實校內入口、老師電腦和 Chromium。兩台服務只監聽不同的本機臨時埠。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createCampusHub, loadCampusKey } from '../dist/campus-hub.mjs';
import { createClassroom } from '../dist/server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-webgl'],
});
const temp = mkdtempSync(join(tmpdir(), 'chuanhuan-browser-'));
const key = loadCampusKey(join(temp, 'campus-key'));
const campusFile = join(temp, 'teacher-campus.json');
const hub = createCampusHub({ key });
const errors = [], servers = [];
let campus, teacher;
async function listen(service) {
  service.srv.listen(0, '127.0.0.1');
  await once(service.srv, 'listening');
  servers.push(service);
  return 'http://127.0.0.1:' + service.srv.address().port;
}
async function open(origin, path, width = 1024, height = 768) {
  const p = await browser.newPage({ viewport: { width, height }, locale: 'zh-TW' });
  p.setDefaultTimeout(25000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', req => {
    const url = new URL(req.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) errors.push('讀取不同來源的資源 ' + url.origin);
  });
  p.on('websocket', ws => {
    if (ws.url() !== origin.replace(/^http/, 'ws') + '/') errors.push('連線到其他 WebSocket');
  });
  await p.addInitScript(() => {
    localStorage.setItem('chuanhuan.set', JSON.stringify({ gfx: 'low', volume: 0, voice: false }));
  });
  await p.goto(origin + path);
  return p;
}
async function login(host, service) {
  await host.fill('#teacherCode', service.code);
  await host.click('#authGo');
  await host.waitForSelector('#qr svg');
}
async function status(online) {
  const limit = Date.now() + 10000;
  for (;;) {
    const r = await fetch(campus + '/api/status');
    assert.equal(r.status, 200);
    const data = await r.json();
    if (data.online === online || Date.now() >= limit) {
      assert.deepEqual(data, { online, url: online ? '/student' : null });
      return;
    }
    await sleep(100);
  }
}
async function board() {
  const data = await (await fetch(teacher + '/api/scoreboard')).json();
  assert.equal(data.campusUrl, campus + '/');
  assert.ok(!JSON.stringify(data).includes(key));
  assert.doesNotMatch(JSON.stringify(data), /梅花鹿|小石虎/);
  return data;
}
async function joined(p) {
  await p.waitForURL(campus + '/student#campus');
  await p.waitForSelector('#entryStatus.online');
  await p.waitForSelector('#entryCampus');
  assert.equal(await p.getAttribute('#entryCampus a', 'href'), '/');
  assert.equal(await p.getAttribute('.entryVideo', 'href'), '/student.mp4');
  assert.equal(await p.evaluate(() => window.__game.net.ws.url), campus.replace(/^http/, 'ws') + '/');
  assert.ok(await p.evaluate(() => {
    const el = document.querySelector('#studentEntry');
    return el.scrollWidth <= el.clientWidth + 1;
  }), '手機或平板的學生登入頁不應橫向捲動');
}
async function checkIn(p, name) {
  await p.waitForSelector('#entryRoster');
  await p.selectOption('#entryRoster', name);
  await p.click('#entryWait');
  await p.waitForSelector('#entryWaiting');
  assert.equal(await p.innerText('#entryWho'), name);
}
async function verifyBoard(host) {
  const screen = await open(teacher, await host.getAttribute('#hJoin', 'href'), 1366, 768);
  await screen.waitForSelector('#boardQR svg');
  assert.equal(await screen.innerText('#joinUrl'), campus + '/');
  assert.match(await screen.innerText('#joinNote'), /固定入口/);
  assert.equal(await screen.isHidden('#lan'), true);
  assert.equal(await screen.locator('canvas').count(), 0);
  return screen;
}
try {
  campus = await listen(hub);
  const server = createClassroom({ campusFile });
  teacher = await listen(server);
  assert.notEqual(campus, teacher);
  const first = await open(campus, '/', 800, 600);
  const second = await open(campus, '/student#campus', 390, 844);
  for (const p of [first, second]) {
    await p.waitForSelector('body[data-state=waiting]');
    assert.equal(p.url(), campus + '/');
    assert.equal(await p.isHidden('#enter'), true);
  }
  const host = await open(teacher, '/host', 1366, 768);
  await login(host, server);
  await status(false);
  assert.equal(await host.innerText('#hu'), teacher + '/student');
  await host.click('#campusSetup summary');
  await host.fill('#campusUrl', campus + '/');
  await host.fill('#campusKey', '未填完整');
  await host.click('#campusPair');
  await host.waitForSelector('#campusError');
  assert.match(await host.innerText('#campusError'), /20/);
  assert.equal(existsSync(campusFile), false);
  await status(false);
  await host.fill('#campusKey', key);
  await host.click('#campusPair');
  await host.waitForSelector('#campusState.paired');
  assert.equal(await host.isHidden('#campusError'), true);
  assert.equal(await host.locator('#campusSetup').evaluate(el => el.open), false);
  assert.equal(await host.inputValue('#campusKey'), '');
  assert.equal(await host.innerText('#hu'), campus + '/');
  assert.ok(existsSync(campusFile));
  await status(true);
  await Promise.all([joined(first), joined(second)]);
  // 校內入口不提供主機專用的研習和投影路徑，學生回首頁時也不應看到失效連結。
  await second.click('#entryHome');
  await second.waitForSelector('#home');
  assert.equal(await second.isHidden('#teacherLink'), true);
  assert.equal(await second.isHidden('#boardLink'), true);
  await second.click('#bJoin');
  await second.waitForSelector('#studentEntry');
  const screen = await verifyBoard(host);
  assert.equal((await board()).rooms.length, 0);
  console.log('登入、首次配對、舊書籤與投影固定網址通過。');
  // 演練 40 分鐘第一堂的三種口令，也檢查中途進教室和試飛中集合。
  assert.equal(await host.innerText('#hHold'), '第一堂課');
  await host.click('#hHold');
  await host.waitForSelector('#hIntro[data-mode="listen"]');
  assert.ok(await host.isHidden('#hPlan'));
  assert.ok(await host.isVisible('#hIntroTeacher'));
  await screen.waitForFunction(() => document.querySelector('#joinTitle').textContent === '抬頭看老師');
  assert.match(await screen.innerText('#lastStep'), /黃色按鈕/);
  for (const p of [first, second]) {
    await p.waitForSelector('#introClass');
    assert.equal(await p.innerText('#introTitle'), '抬頭看老師');
    assert.ok(await p.isVisible('#introQuad'));
    assert.ok(await p.isHidden('#introLaunch'));
    assert.ok(await p.isHidden('#entryAI'));
    assert.ok(await p.isHidden('#entryHome'));
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => window.__game.screen), 'introClass');
  }
  await host.click('#hIntroPractice');
  await screen.waitForFunction(() => document.querySelector('#joinTitle').textContent === '可以試飛了');
  const late = await open(campus, '/', 320, 568);
  await late.waitForURL(campus + '/student#campus');
  for (const p of [first, second, late]) {
    await p.waitForSelector('#introLaunch');
    assert.equal(await p.innerText('#introTitle'), '可以試飛了');
    assert.ok(await p.isHidden('#introQuad'));
    assert.equal(await p.getAttribute('#introPad svg', 'aria-label'), '左搖桿 ↑，右搖桿 回中');
    assert.ok(await p.evaluate(() => {
      const page = document.getElementById('introClass');
      const rect = document.getElementById('introLaunch').getBoundingClientRect();
      return page.scrollWidth <= page.clientWidth + 1 && rect.bottom < innerHeight;
    }));
  }
  await late.close();
  await first.click('#introLaunch');
  assert.equal(await first.locator('#learnList button').count(), 2);
  assert.equal(await first.innerText('#learnCount'), '已通過 0 / 2 關');
  await first.click('#learnStart');
  await first.waitForSelector('#lessonHint');
  await first.keyboard.press('Escape');
  await first.waitForSelector('#pause');
  assert.ok(await first.isHidden('#bPs'));
  await first.click('#bPp');
  await first.waitForSelector('#pad');
  await second.click('#introLaunch');
  await second.click('#learnStart');
  await second.waitForSelector('#lessonHint');
  await host.click('#hIntroListen');
  for (const p of [first, second]) {
    await p.waitForSelector('#introQuad');
    assert.ok(await p.isHidden('#introLaunch'));
    assert.ok(await p.evaluate(() => !window.__game.S && !window.__game.inp.playing && !window.__game.rum.q.length));
  }
  await host.click('#hIntroPractice');
  await second.waitForSelector('#introLaunch');
  await second.evaluate(() => window.__game.net.ws.close());
  await second.waitForFunction(() => !window.__game.net.up && document.getElementById('introLaunch').hidden);
  await second.waitForFunction(() => window.__game.net.up && !document.getElementById('introLaunch').hidden);
  await host.click('#hIntroEnd');
  await host.waitForSelector('#hPlan');
  await Promise.all([joined(first), joined(second)]);
  assert.equal((await board()).rooms.length, 0);
  console.log('第一堂講解、開放前兩關、晚進教室、試飛和手把測試中集合、重連及結束課堂通過。');

  await host.click('#hAssignment [data-mode="random"]');
  await host.click('#hNamesBox summary');
  await host.fill('#hNames', '梅花鹿\n小石虎');
  await host.click('#hPrepare');
  await checkIn(first, '梅花鹿');
  await second.waitForSelector('#entryRoster option[value="梅花鹿"]:disabled', { state: 'attached' });
  await checkIn(second, '小石虎');
  await host.waitForFunction(() => document.querySelector('#hWaitList').textContent === '梅花鹿、小石虎');
  assert.equal((await board()).waitingCount, 2);
  await host.click('#hShuffle');
  const slots = [];
  for (const p of [first, second]) {
    await p.waitForSelector('#room');
    const slot = await p.getAttribute('#tms .me', 'data-k');
    assert.match(slot, /^[0-5]$/);
    slots.push(Number(slot));
    await p.click('#seatReady');
  }
  assert.notEqual(Math.floor(slots[0] / 3), Math.floor(slots[1] / 3));
  await host.waitForFunction(() => document.querySelector('#hStatus').textContent.includes('2 / 2'));
  await host.click('#hAll');
  await screen.waitForSelector('#matches .live');
  await host.waitForFunction(() => document.querySelector('#hr').textContent.includes('2 人 · 4 台電腦'));
  assert.match(await screen.innerText('#summary'), /2 人入座/);
  await host.waitForSelector('#hr .roomSignals');
  assert.match(await host.innerText('#hr .roomSignals'), /紅 0° 可進攻.*藍 0° 可進攻/);
  assert.match(await host.innerText('#hr .roomNote'), /2 人 · 4 台電腦/);
  for (const [i, p] of [first, second].entries()) {
    await p.waitForFunction(() => window.__game.S?.meta?.p === 'play');
    assert.deepEqual(await p.evaluate(() => {
      const { S, net } = window.__game;
      return [S.slot, S.names[S.slot], !!S.local, S.net === net, !!document.querySelector('canvas')];
    }), [slots[i], i ? '小石虎' : '梅花鹿', false, true, true]);
  }
  assert.equal((await board()).rooms[0].online, 2);
  console.log('同站報到、隨機分隊、真人對戰、AI 補位和投影開賽通過。');

  await host.click('#hHold');
  await first.waitForSelector('#collect');
  await screen.waitForSelector('#held');
  const paused = await first.evaluate(() => window.__game.S.meta.k);
  await first.context().setOffline(true);
  await first.evaluate(() => window.__game.net.ws?.close());
  await first.waitForSelector('#recover');
  await first.context().setOffline(false);
  await first.waitForSelector('#collect');
  assert.deepEqual(await first.evaluate(() => [window.__game.S.slot, window.__game.S.meta.k]), [slots[0], paused]);
  await first.reload();
  await first.waitForSelector('#collect');
  assert.deepEqual(await first.evaluate(() => [window.__game.S.slot, window.__game.S.meta.k]), [slots[0], paused]);
  await host.click('#hHold');
  await first.waitForFunction(k => window.__game.S?.meta?.k > k && !window.__game.S.held, paused);
  await host.click('#hStop');
  await host.click('#confirmGo');
  await first.waitForSelector('#room');
  await host.click('#hReset');
  await host.click('#confirmGo');
  await first.waitForSelector('#entryName');
  assert.equal((await board()).rooms.length, 0);
  console.log('集合、斷線復位、重新整理保留原席與結束課堂通過。');

  // 下一班學生還在等分隊時，老師直接鎖定並重開伺服器。名單和報到意願只屬於原班。
  await host.click('#hAssignment [data-mode="random"]');
  if (await host.isHidden('#hNames')) await host.click('#hNamesBox summary');
  await host.fill('#hNames', '小石虎\n梅花鹿');
  await host.click('#hPrepare');
  await checkIn(second, '小石虎');
  await host.waitForSelector('#hShuffle:enabled');
  await host.click('#hLock');
  await host.waitForSelector('#teacherCode');
  await status(false);
  await second.waitForFunction(() => !window.__game.net.up);
  await first.click('#entryCampus a');
  await first.waitForSelector('body[data-state=waiting]');
  await screen.close();
  await host.close();
  // 先保留舊的監聽埠，讓作業系統一定配置另一個埠給新開的老師服務。
  const next = createClassroom({ campusFile });
  const old = teacher;
  teacher = await listen(next);
  assert.notEqual(teacher, old);
  await server.close();
  servers.splice(servers.indexOf(server), 1);
  const reopened = await open(teacher, '/host');
  await status(false);
  await login(reopened, next);
  await reopened.waitForSelector('#campusState.paired');
  assert.equal(await reopened.innerText('#hu'), campus + '/');
  assert.equal(await reopened.inputValue('#campusUrl'), campus + '/');
  await status(true);
  await joined(first);
  await joined(second);
  await second.waitForSelector('#entryName');
  assert.equal(await second.inputValue('#entryName'), '');
  assert.equal(await second.isHidden('#entryWaiting'), true);
  assert.equal(await second.locator('#entryRoster option').count(), 1);
  await verifyBoard(reopened);
  const empty = await board();
  assert.equal(empty.rooms.length, 0);
  assert.equal(empty.waitingCount, 0);
  await reopened.click('#campusSetup summary');
  await reopened.click('#campusForget');
  await reopened.click('#confirmGo');
  await reopened.waitForSelector('#campusForget', { state: 'hidden' });
  await status(false);
  assert.equal(existsSync(campusFile), false);
  assert.deepEqual(errors, []);
  console.log('老師換埠後自動載入配對，等候頁、原學生頁與投影恢復連線，解除配對通過。');
} finally {
  await browser.close();
  for (const server of servers.reverse()) await server.close();
  rmSync(temp, { recursive: true, force: true });
}
