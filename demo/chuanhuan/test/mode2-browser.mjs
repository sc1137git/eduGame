// 在實際頁面測試課堂操作、回場旗號和提示。手把採 Gamepad API 模擬值。
import { once } from 'node:events';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createClassroom } from '../dist/server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = createClassroom();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader'],
});
const errors = [];
const sizes = [[1152, 648], [360, 740], [740, 360], [1024, 600], [640, 480], [375, 560], [480, 320], [560, 320], [640, 360], [320, 568], [1366, 768]];

async function hud(p, items) {
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    const boxes = await p.evaluate(ids => ids.map(id => {
      const el = document.getElementById(id);
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { id, left, right, top, bottom };
    }), items);
    for (const [i, a] of boxes.entries()) {
      const desc = width + '×' + height + ' ' + JSON.stringify(a);
      assert.ok(a.left >= -1 && a.right <= width + 1 && a.top >= -1 && a.bottom <= height + 1 && a.left < a.right, desc);
      for (const b of boxes.slice(i + 1)) {
        assert.ok(Math.min(b.right, a.right) - Math.max(b.left, a.left) <= 1 ||
          Math.min(b.bottom, a.bottom) - Math.max(b.top, a.top) <= 1, desc + ' 與 ' + JSON.stringify(b) + ' 重疊');
      }
    }
  }
}
const stop = async p => {
  await p.click('#mbtn');
  await p.click('#bQt');
  await p.waitForSelector('#studentEntry');
};
try {
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  const url = 'http://127.0.0.1:' + server.srv.address().port;
  const p = await browser.newPage({ viewport: { width: 1152, height: 648 }, locale: 'zh-TW', hasTouch: true });
  p.setDefaultTimeout(25000);
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => {
    localStorage.setItem('chuanhuan.set', JSON.stringify({
      gfx: 'low', cam: 'chase', layout: 'easy', shake: false, volume: 0, voice: false,
    }));
    const pad = { index: 0, connected: true, id: '模擬手把', mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  });
  await p.goto(url + '/student');
  await p.waitForSelector('#entryManual');
  assert.equal(await p.evaluate(() => window.__game.set.layout), 'us');
  await p.click('#entryHome');
  await p.click('#bSet');
  assert.ok(await p.isHidden('#layoutOptions'));
  assert.match(await p.innerText('#layoutNote'), /學生入口全程使用美國手 Mode 2/);
  assert.ok(await p.isVisible('#set [data-s="volume"]'));
  await p.goto(url + '/');
  await p.click('#bSet');
  await p.click('#lay [data-v="jp"]');
  assert.equal(await p.evaluate(() => window.__game.inp.set.layout), 'jp');
  await p.goto(url + '/student');
  await p.waitForSelector('#entryManual');
  await p.evaluate(() => {
    const { set } = window.__game;
    set.layout = 'jp';
    set.customLayout = true;
  });
  await p.click('#entryManual');
  assert.equal(await p.getAttribute('#manualFilm', 'href'), '/advanced.mp4');
  assert.match(await p.getAttribute('#manualPad svg', 'aria-label'), /左搖桿 ↑，右搖桿 回中/);
  await p.click('#manualLaunch');
  await p.waitForFunction(() => window.__game.S?.meta.p === 'count');
  await p.keyboard.down('w');
  await p.waitForFunction(() => window.__game.S.meta.tm <= 1.3);
  assert.equal(await p.evaluate(() => window.__game.inp.keyThrottle), 0);
  assert.equal(await p.isVisible('#flightStatus'), false);
  await p.keyboard.up('w');
  await p.waitForFunction(() => window.__game.S?.meta.p === 'play');
  assert.deepEqual(await p.evaluate(() => {
    const { S, view, inp } = window.__game;
    return [S.cfg.manual, inp.set.layout, view.mode, view.fence.visible, ...view.rings.map(r => r.g.visible),
      view.refs.some(r => r.g.visible)];
  }), [true, 'us', 'side', false, false, false, false]);
  await hud(p, ['sc', 'flightStatus', 'msg', 'vbtn', 'mbtn']);
  const power = percent => p.waitForFunction(percent => document.getElementById('flightStatus').textContent
    .includes('手動油門 ' + percent + '%'), percent);
  await p.evaluate(() => { navigator.getGamepads()[0].axes[1] = -0.1; });
  await power(55);
  await p.keyboard.press('v');
  await p.waitForFunction(() => window.__game.view.mode !== 'side');
  assert.equal(await p.evaluate(() => window.__game.inp.source), 'pad');
  assert.equal(await p.evaluate(() => window.__game.set.cam), 'chase');
  await p.evaluate(() => { navigator.getGamepads()[0].axes[1] = 0; });
  await power(50);
  await p.keyboard.down('w');
  await p.waitForFunction(() => window.__game.inp.keyThrottle > 0.62);
  await p.keyboard.up('w');
  const held = await p.evaluate(() => window.__game.inp.keyThrottle);
  await p.waitForFunction(() => window.__game.S.me().y > 0.2);
  assert.equal(await p.evaluate(() => window.__game.inp.keyThrottle), held);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.waitForSelector('#pause');
  assert.equal(await p.evaluate(() => window.__game.inp.keyThrottle), 0);
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.tap('#bRs');
  await p.waitForSelector('#tl');
  await power(50);
  await p.setViewportSize({ width: 740, height: 360 });
  const stick = await p.locator('#tl').boundingBox();
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{
    x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 - stick.width * 0.375 * 0.1,
  }] });
  await power(55);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await power(50);
  await cdp.detach();
  await stop(p);
  assert.equal(await p.evaluate(() => window.__game.inp.set.manual), false);
  console.log('進階油門、無網無門、模擬手把、鍵盤、觸控微調和離開保護通過。');

  await p.tap('#entryLearn');
  for (const [lv, key] of ['w', 'ArrowUp'].entries()) {
    await p.click('#learnList [data-level="' + lv + '"]');
    await p.click('#learnStart');
    await p.waitForSelector('#missionCoach');
    if (!lv) {
      await p.evaluate(() => { navigator.getGamepads()[0].axes[1] = -0.3; });
      await p.waitForFunction(() => window.__game.inp.source === 'pad' && window.__game.S.me().y > 0.15);
      await p.evaluate(() => { navigator.getGamepads()[0].axes[1] = 0; });
    }
    await p.keyboard.down(key);
    await p.waitForFunction(lv => lv ? window.__game.S.me().z < -1.7 : window.__game.S.me().y > 2.33, lv);
    await p.keyboard.up(key);
    await p.waitForFunction(() => {
      const { view, S } = window.__game, d = S.me();
      const y = (1 - view.project(d.x, d.y, d.z).y) * innerHeight / 2;
      return y >= document.getElementById('missionCoach').getBoundingClientRect().bottom + 14 && y < innerHeight;
    });
    await p.click('#mbtn');
    await p.click('#bQt');
    await p.waitForSelector('#learnStart');
  }
  await p.goto(url + '/student');
  await p.waitForSelector('#entryAI');
  await p.click('#entryAI');
  await p.waitForFunction(() => window.__game.S?.meta.p === 'play');
  assert.deepEqual(await p.evaluate(() => {
    const { S, inp, view } = window.__game;
    return [S.opt.mode, S.cfg.manual, inp.set.layout, view.fence.visible, ...view.rings.map(r => r.g.visible)];
  }), ['standard', false, 'us', true, true, true]);
  await p.evaluate(() => {
    const { sim } = window.__game.S;
    sim.human.fill(true);
    window.__game.S.names[1] = '一二三四五六七八九十';
    for (const d of sim.drones) {
      Object.assign(d, { y: 1.1, vx: 0, vy: 0, vz: 0, pit: 0, rol: 0, x: (d.id % 3 - 1) * 0.6,
        z: [-1, -1, 1, -2.6, -2.6, -2.6][d.id] });
      sim.prev[d.id] = d.z;
    }
    sim.goalBy(sim.drones[0]);
  });
  const notice = (a, text) => p.waitForFunction(([a, text]) => window.__game.view.refs[1].angle === a &&
    document.getElementById('flightStatus').textContent.includes(text), [a, text]);
  await notice(180, '2 台未回場');
  await notice(90, '2 台未回場');
  await p.evaluate(() => { window.__game.S.sim.drones[0].z = 0.5; });
  await notice(90, '1 台未回場');
  await hud(p, ['sc', 'flightStatus', 'msg', 'vbtn', 'mbtn']);
  await p.waitForFunction(() => document.getElementById('refc').classList.contains('on') &&
    document.getElementById('rft').textContent.includes('還沒回場'));
  await p.evaluate(() => {
    const ref = document.getElementById('refc');
    ref.style.transition = 'none';
    ref.style.translate = '0 0';
    window.__game.S.paused = true;
  });
  await hud(p, ['sc', 'flightStatus', 'msg', 'vbtn', 'mbtn', 'refc']);
  await p.evaluate(() => {
    window.__game.S.paused = false;
    window.__game.S.sim.drones[1].z = 0.6;
  });
  await notice(0, '可進攻');
  assert.equal(await p.evaluate(() => document.getElementById('refc').classList.contains('on')), false);
  await stop(p);
  assert.deepEqual(errors, []);
  console.log('學生入口 3 對 3 練習，隊友未回場、個別警告、三種旗號與十一種視窗尺寸通過。');
} finally {
  await browser.close();
  await server.close();
}
