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
  await host.click('#ho [data-v="1x1"]');
  await host.click('#hMk');
  await host.waitForSelector('#hr [data-a="start"]');
  const a = await page(url), b = await page(url);
  for (const [p, name] of [[a, '<i>甲</i>&'], [b, '乙']]) {
    await p.fill('#nm', name);
    await p.click('#bJoin');
    await p.click('#rl [data-a="join"]');
    await p.waitForSelector('#room');
  }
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
  await b.click('#bJoin');
  await b.waitForSelector('#rl [data-a="join"]:disabled');
  await a.waitForFunction(() => !window.__game.S.meta.h[4]);
  console.log('老師驗證、換位、玩家及觀眾復位、離線離場通過，等待終場。');
  await a.waitForSelector('#end', { timeout: 145000 });
  await b.waitForSelector('#rl [data-a="join"]:enabled');
  await b.click('#rl [data-a="watch"]');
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
  await host.click('#hLock');
  await host.waitForSelector('#auth');
  assert.equal(await host.evaluate(() => window.__game.net.ws === null), true);
  assert.deepEqual(errors, []);
  console.log('姓名純文字、晚到觀眾結算、離席、關房、老師鎖定通過。');
} finally {
  await browser.close();
  await classroom.close();
}
