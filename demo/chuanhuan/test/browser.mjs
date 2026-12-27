// 選做的整合測試。以本機臨時連接埠跑一場完整比賽，使用真實 WebSocket 與 WebGL。
import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createClassroom } from '../dist/server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const classroom = createClassroom();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-webgl'],
});
const errors = [];
async function page(url) {
  const p = await browser.newPage({ viewport: { width: 800, height: 560 } });
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    localStorage.setItem('chuanhuan.set', JSON.stringify({ gfx: 'low', volume: 0, voice: false }));
  });
  await p.goto(url);
  await p.waitForFunction(() => !!window.__game);
  return p;
}

try {
  classroom.srv.listen(0, '127.0.0.1');
  await once(classroom.srv, 'listening');
  const url = 'http://127.0.0.1:' + classroom.srv.address().port;
  const host = await page(url + '/host');
  await host.fill('#teacherCode', 'ZZZZZZZZZZ');
  await host.click('#authGo');
  await host.waitForFunction(() => !document.querySelector('#authGo').disabled);
  assert.equal(await host.isVisible('#auth'), true);
  await host.fill('#teacherCode', classroom.code);
  await host.click('#authGo');
  await host.waitForSelector('#qr svg');
  const names = ['<i>甲</i>&', '乙'];
  await host.click('#hAssignment [data-mode="manual"]');
  await host.click('#hNamesBox summary');
  await host.fill('#hNames', names.join('\n'));
  await host.click('#hOptions summary');
  await host.click('#ho [data-v="attack"]');
  await host.click('#ho [data-v="1x1"]');
  await host.click('#hMk');
  await host.waitForSelector('#hr [data-a="demo"]');
  const student = await host.innerText('#hu');
  assert.equal(student, url + '/student');
  // 從遊戲首頁及老師分享的連結各進一位，兩邊都要通過同一份名單。
  const a = await page(url), b = await page(student);
  await a.click('#bJoin');
  const join = '#entryRooms [data-entry="join"]', watch = '#entryRooms [data-entry="watch"]';
  for (const [p, name] of [[a, names[0]], [b, names[1]]]) {
    await p.waitForSelector('#entryRoster');
    await p.selectOption('#entryRoster', name);
    await p.click(join);
    await p.waitForSelector('#room');
  }
  await host.waitForSelector('#hr [data-a="start"]:enabled');
  assert.equal(await b.locator('#tms i').count(), 0);
  assert.match(await b.innerText('#tms'), /<i>甲<\/i>&/);
  await b.click('#tms [data-k="4"]');
  await b.waitForSelector('#tms [data-k="4"].me');
  await host.click('#hAll');
  await host.click('#hr [data-a="watch"]');
  await a.waitForFunction(() => window.__game.S?.meta?.p === 'play');
  const id = await a.evaluate(() => window.__game.S.game);
  for (const [p, slot] of [[b, 4], [host, -1]]) {
    await p.waitForFunction(() => !!window.__game.S?.meta);
    await p.evaluate(() => window.__game.net.ws.close());
    await p.waitForSelector('#recover');
    await p.waitForFunction(() => !!window.__game.S?.meta);
    assert.deepEqual(await p.evaluate(() => [window.__game.S.game, window.__game.S.slot]), [id, slot]);
  }
  await host.click('#hbk');
  await b.evaluate(() => window.__game.net.ws.close());
  await b.click('#cancelResume');
  await b.waitForFunction(() => window.__game.net.up && !sessionStorage.getItem('ch.seat'));
  await b.waitForSelector(watch + ':enabled');
  await b.selectOption('#entryRoster', names[1]);
  assert.equal(await b.isDisabled(join), true);
  assert.equal(await b.isHidden(join), true);
  await a.waitForFunction(() => !window.__game.S.meta.h[4]);
  console.log('老師驗證、換位、玩家及觀眾復位、離線離場通過，等待終場。');
  await a.waitForSelector('#end', { timeout: 145000 });
  await b.waitForSelector(join + ':enabled');
  assert.equal(await b.innerText(watch), '看結果');
  await b.click(watch);
  await b.waitForSelector('#end');
  assert.equal(await a.locator('#et i').count(), 0);
  assert.match(await a.innerText('#et tr.me'), /<i>甲<\/i>&/);
  assert.equal(await b.locator('#et tr.me').count(), 0);
  for (const sel of ['#es', '#et']) assert.equal(await a.innerText(sel), await b.innerText(sel));
  await b.click('#bEx');
  await a.click('#bAg');
  assert.equal(await a.evaluate(() => window.__game.S === null), true);
  await a.click('#bLv');
  await a.waitForFunction(() => !sessionStorage.getItem('ch.seat'));
  await host.waitForFunction(() => document.querySelector('#hr').innerText.includes('0 人'));
  await host.click('#hr [data-a="close"]');
  await host.waitForSelector('#hr .room', { state: 'detached' });
  await b.waitForSelector('#entryEmpty');
  assert.equal(await b.locator('#entryRoster option').count(), 1);
  assert.equal(await b.isHidden('#entryRoster'), true);
  await host.click('#hLock');
  await host.waitForSelector('#auth');
  assert.equal(await host.evaluate(() => window.__game.net.ws === null), true);
  await b.waitForFunction(() => !document.querySelector('#entryStatus').classList.contains('online'));
  assert.deepEqual(errors, []);
  console.log('姓名純文字、晚到觀眾結算、離席、關房、老師鎖定通過。');
} finally {
  await browser.close();
  await classroom.close();
}
