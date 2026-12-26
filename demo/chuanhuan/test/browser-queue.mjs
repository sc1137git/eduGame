// 用獨立的老師、學生瀏覽器連線，檢查排隊及操作確認時的場地變動。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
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
const board = async () => (await fetch(origin + '/api/scoreboard')).json();
const host = await browser.newPage(), pupil = await browser.newPage();
const roster = '甲\n乙\n丙\n丁\n戊\n己\n庚';
for (const page of [host, pupil]) {
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message));
}
async function prepare(names, mode = 'random') {
  await host.click('#hAssignment [data-mode="' + mode + '"]');
  if (await host.isHidden('#hNames')) await host.click('#hNamesBox summary');
  await host.fill('#hNames', names);
  await host.click('#hPrepare');
  await host.waitForSelector('#hr [data-a="demo"]');
}
async function reset() {
  await host.click('#hReset');
  await host.click('#confirmGo');
  await host.waitForSelector('#hPrepare');
  assert.equal(await host.inputValue('#hNames'), '');
}
async function waiting(yes) {
  await host.waitForFunction(name => document.getElementById('hWaitList').textContent === name, yes ? '甲' : '');
  assert.equal((await board()).waitingCount, Number(yes));
}
async function queue() {
  await pupil.selectOption('#entryRoster', '甲');
  await pupil.click('#entryWait');
  await pupil.waitForSelector('#entryCancel:enabled');
  await waiting(true);
}
async function disconnect() {
  await pupil.context().setOffline(true);
  await pupil.evaluate(() => window.__game.net.ws?.close());
  await pupil.waitForFunction(() => !window.__game.net.up);
  await waiting(false);
}
async function reconnect() {
  await pupil.context().setOffline(false);
  await pupil.waitForSelector('#entryStatus.online');
}
async function askDemo() {
  await host.click('#hr .room:first-child [data-a="demo"]');
  await host.waitForSelector('#confirmAction[open]');
}
try {
  await host.goto(origin + '/host');
  await host.fill('#teacherCode', server.code);
  await host.click('#authGo');
  await prepare(roster);
  await host.waitForSelector('#hr .room:nth-child(2)');
  await pupil.goto(origin + '/student');

  await host.click('#hExtra summary');
  await host.fill('#hMoreNames', '甲');
  await host.click('#hAppend');
  assert.match(await host.innerText('#toast'), /已在名單/);
  await queue(); // 報到使主控重新整理名單，之前失敗的補登不能被誤報為成功。
  assert.doesNotMatch(await host.textContent('#toast'), /名單已更新/);
  assert.equal(await host.inputValue('#hMoreNames'), '甲');

  await host.click('#hr .room:first-child [data-a="close"]');
  await host.waitForSelector('#hr .room:nth-child(2)', { state: 'detached' });
  // 等學生收到關場之後的名單更新，再檢查同一班的排隊狀態。
  await host.fill('#hMoreNames', '辛');
  await host.click('#hAppend');
  await pupil.waitForSelector('#entryRoster option[value="辛"]', { state: 'attached' });
  assert.equal(await pupil.innerText('#entryWho'), '甲');
  await pupil.click('#entryCancel');
  await waiting(false);
  console.log('重複補名單與關閉首場後取消等候通過。');

  await queue();
  await disconnect();
  await reconnect();
  await waiting(true);
  await disconnect();
  await pupil.click('#entryCancel');
  await reconnect();
  await pupil.waitForSelector('#entryWait:enabled');
  await waiting(false);

  await queue();
  await disconnect();
  await reset();
  await prepare('甲\n新班');
  await reconnect();
  await pupil.waitForSelector('#entryRoster option[value="新班"]', { state: 'attached' });
  await pupil.waitForSelector('#entryIdentify');
  await waiting(false);
  assert.equal(await pupil.inputValue('#entryRoster'), '');
  assert.equal(await pupil.isDisabled('#entryWait'), true);
  assert.equal(await pupil.inputValue('#nm'), '');
  assert.equal(await pupil.inputValue('#entryName'), '');
  console.log('同班重連、離線取消、換班後不沿用同名學生的排隊紀錄通過。');

  await askDemo();
  await queue();
  assert.equal(await host.isVisible('#confirmAction'), false);
  await reset();

  // 第 1 場的示範確認尚未送出。無論學生加入第 1 場或第 2 場，都應撤銷確認。
  for (const target of [0, 1]) {
    await prepare(roster, 'manual');
    await askDemo();
    await pupil.selectOption('#entryRoster', '乙');
    await pupil.locator('#entryRooms [data-entry="join"]').nth(target).click();
    await pupil.waitForSelector('#room');
    await host.waitForSelector('#hr [data-a="start"]:enabled');
    assert.equal(await host.isVisible('#confirmAction'), false);
    const { rooms } = await board();
    assert.equal(rooms[target].online, 1);
    assert.deepEqual(rooms.map(r => r.state), ['lobby', 'lobby']);
    await reset();
    await pupil.waitForSelector('#entryName');
    assert.equal(await pupil.inputValue('#entryName'), '');
    assert.equal(await pupil.locator('#entryRoster option').count(), 1);
  }
  console.log('示範確認中有人入座會取消，結束課堂後不殘留姓名。');

  await prepare(roster);
  const other = await browser.newPage();
  other.on('pageerror', e => errors.push(e.message));
  await other.goto(origin + '/host');
  await other.fill('#teacherCode', server.code);
  await other.click('#authGo');
  await other.waitForSelector('#hr .room:nth-child(2)');
  await other.click('#hOptions summary');
  await other.click('#ho [data-v="attack"]');
  await other.click('#hApply');
  await other.waitForSelector('#confirmAction[open]');
  await host.click('#hOptions summary');
  await host.check('#hTimed');
  await host.click('#hApply');
  await host.click('#confirmGo');
  await other.waitForFunction(() => document.getElementById('hFormat').textContent.includes('到點收場'));
  assert.equal(await other.isVisible('#confirmAction'), false);
  assert.ok((await board()).rooms.every(r => r.opt.mode === 'standard' && r.opt.timed));
  await other.close();
  console.log('其他主控套用賽制後，舊確認框已取消。');

  await pupil.selectOption('#entryRoster', '乙');
  await pupil.click('#entryLearn');
  await pupil.click('#learn .bk');
  await pupil.click('#entryHome');
  await pupil.fill('#nm', '個人小鹿');
  await pupil.click('#bLearn');
  await pupil.click('#learnStart');
  await pupil.waitForSelector('#lessonHint');
  await reset();
  await pupil.waitForFunction(() => document.querySelector('#entryRoster option[value="乙"]') === null ||
    document.querySelector('#createOwn').hidden === false);
  assert.deepEqual(await pupil.evaluate(() => [window.__game.screen, window.__game.S?.names[0]]), ['', '個人小鹿']);
  console.log('從座號改用個人暱稱後，下課不打斷個人練習。');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
