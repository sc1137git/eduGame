// 第一次上課。投影不用手把和 WebGL，最後的個人試飛使用圖卡記錄的搖桿輸入。
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createClassroom } from '../dist/server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const frames = JSON.parse(readFileSync(new URL('../src/controls/frames.json', import.meta.url), 'utf8'));
const server = createClassroom();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--use-angle=swiftshader', '--enable-webgl'],
});
let origin;
const errors = [];
const projector = { width: 1366, height: 768 };
const phone = { width: 360, height: 740 };

async function open(path, viewport = projector) {
  const p = await browser.newPage({ viewport, reducedMotion: 'reduce', locale: 'zh-TW' });
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', req => {
    const u = new URL(req.url());
    if (/^https?:$/.test(u.protocol) && u.origin !== origin) errors.push('課堂不應自動要求外站資源 ' + u.origin);
  });
  await p.addInitScript(() => {
    if (window !== window.top) {
      window.print = () => {
        window.top.document.body.dataset.sheet = document.querySelector('h1')?.textContent;
        window.dispatchEvent(new Event('afterprint'));
      };
      return;
    }
    localStorage.setItem('chuanhuan.set', JSON.stringify({ gfx: 'low', volume: 0, voice: false }));
  });
  await p.goto(origin + path);
  await p.evaluate(() => document.fonts.ready);
  return p;
}
async function widthCheck(p, area) {
  const size = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(size[0] <= size[1] + 1, area + ' 不應左右捲動畫面，實際寬度 ' + size.join('/'));
}
async function inView(p, selector) {
  const box = await p.locator(selector).boundingBox();
  const { width, height } = p.viewportSize();
  assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
    selector + ' 未完整顯示 ' + JSON.stringify(box));
}
async function panel(p, id) {
  await p.waitForSelector('#' + id);
  assert.equal(await p.getAttribute('#tab-' + id, 'aria-selected'), 'true');
  assert.equal(await p.locator('[role=tabpanel]:visible').count(), 1);
  await widthCheck(p, id);
}
async function plan(p) {
  await p.click('#showPlan');
  await panel(p, 'plan');
  for (const [selector, title] of [['#printMission', '我的第一堂飛行課'], ['#printTeams', '四隊單循環　剪下來排一排']]) {
    await p.click(selector);
    await p.waitForFunction(text => document.body.dataset.sheet === text, title);
    assert.equal(await p.locator('#handoutPrint').count(), 0);
  }
  const phases = p.locator('#phases button');
  assert.equal(await phases.count(), 6);
  assert.equal(await p.locator('#print-plan tr').count(), 6);
  const duration = [6, 8, 6, 8, 6, 6];
  for (const [i, minutes] of duration.entries()) {
    assert.equal(await phases.nth(i).getAttribute('aria-pressed'), 'true');
    assert.equal(await p.innerText('#digits'), '0' + minutes + ':00');
    assert.equal(await p.locator('#phase-body li').count(), 2);
    if (p.viewportSize().width === projector.width) await inView(p, '#phase-action');
    await p.click('#phase-body summary');
    assert.ok(await p.isVisible('#phase-body details p'));
    await p.click('#phase-body summary');
    await p.click('#next');
  }
  assert.ok(await p.isDisabled('#prev'));
  await p.click('#start');
  await p.click('#phase-action');
  await panel(p, 'science');
  await p.waitForFunction(() => document.querySelector('#digits').textContent !== '06:00');
  await p.click('#routeStart');
  assert.equal(await p.innerText('#routeDigits'), await p.textContent('#digits'));
  await p.click('#routeStart');
  await p.click('#routePlan');
  await panel(p, 'plan');
  assert.match(await p.innerText('#start'), /暫停/);
  await p.click('#start');
  await p.click('#retry');
  assert.equal(await p.innerText('#digits'), '06:00');
}
async function science(p) {
  const answers = [2, 0, 1, 0];
  for (const [i, answer] of answers.entries()) {
    if (i === 1) await p.click('#routeNext');
    else if (i > 1) await p.click('#sciNext');
    await panel(p, 'science');
    assert.equal(await p.getAttribute('#science [data-step][aria-pressed=true]', 'data-step'), String(i));
    assert.equal(await p.locator('#science [data-scene]').count(), 0);
    const guesses = p.locator('#science [data-guess]:visible');
    assert.equal(await guesses.count(), i === 0 ? 3 : 2);
    if (i === 0) {
      assert.match(await p.innerText('#sciPrompt'), /左上角的甲順時針轉/);
      assert.deepEqual(await guesses.allTextContents(), ['乙 右上', '丙 左下', '丁 右下']);
    }
    await guesses.nth(i === 0 ? 1 : 1 - answer).click();
    assert.ok(await guesses.evaluateAll(nodes => nodes.every(b => b.scrollWidth <= b.clientWidth + 1)));
    assert.equal(await p.getAttribute('#science [data-result=right]', 'data-guess'), String(answer));
    if (i === 0) assert.match(await p.innerText('#sciExplain'), /右下角的丁和甲同向/);
    await p.click('#sciReveal');
    await p.click('#science [data-guess="' + answer + '"]');
    assert.match(await p.innerText('#sciExplain'), /猜對/);
    const images = new Set();
    for (let j = 0; j < 3; j++) {
      await p.click('#science [data-scene="' + j + '"]');
      images.add(await p.getAttribute('#sciDiagram svg', 'aria-label'));
    }
    assert.equal(images.size, 3);
    if (i === 0) assert.match(await p.innerText('#sciExplain'), /對角同向.*相鄰反向/);
    assert.equal(await p.isVisible('#sciWash'), i === 1);
    if (i === 1) {
      assert.match(await p.innerText('#sciExplain'), /向下.*向上/);
      await p.click('#sciWash');
      await p.click('#washPlay');
      await p.waitForFunction(() => document.getElementById('washTime').value === '60');
      assert.equal(await p.textContent('#washDrop'), '下降 37 公分');
      for (const [x, expected] of [[10, '1.25 公尺'], [30, '1.50 公尺']]) {
        await p.click('[data-cm="' + x + '"]');
        assert.equal(await p.inputValue('#washTime'), '0');
        await p.press('#washTime', 'End');
        assert.equal(await p.textContent('#washHeight'), expected);
      }
      await p.keyboard.press('Escape');
      await p.waitForSelector('#washLab', { state: 'hidden' });
      assert.equal(await p.getAttribute('[data-step][aria-pressed=true]', 'data-step'), '1');
    }
    if (i === 2) assert.match(await p.innerText('#sciExplain'), /等速上升/);
    if (i === 3) assert.match(await p.innerText('#sciExplain'), /重力.*保持高度/);
  }
}
async function safety(p) {
  const answers = [1, 0, 1, 0];
  for (const [i, answer] of answers.entries()) {
    assert.equal(await p.getAttribute('[data-safety][aria-pressed=true]', 'data-safety'), String(i));
    await p.locator('#sfChoices button').nth(1 - answer).click();
    assert.ok(await p.locator('#sfChoices button').nth(answer).evaluate(b => b.classList.contains('sf-good')));
    assert.match(await p.innerText('#sfReply'), [/人群/, /註冊/, /目視/, /馬達停止/][i]);
    await p.click('#sfAgain');
    assert.equal(await p.innerText('#sfReply'), '');
    await p.locator('#sfChoices button').nth(answer).click();
    await p.click('#sfNext');
  }
  await p.click('#sfLaw summary');
  const law = await p.innerText('#sfLaw');
  for (const word of ['戶外', '學校', '250 公克', '目視', '民用航空法', '遙控無人機管理規則']) assert.ok(law.includes(word));
  const refs = await p.locator('#sfLaw a').evaluateAll(links => links.map(a => new URL(a.href).hostname));
  assert.ok(refs.length >= 2 && refs.every(name => name.endsWith('.gov.tw')));
  await p.click('#sfLaw summary');
}
async function league(p) {
  for (const [idx, teams] of [4, 5, 10].entries()) {
    await p.click('[data-demo="' + idx + '"]');
    const rounds = teams % 2 ? teams : teams - 1;
    const total = teams * (teams - 1) / 2;
    assert.equal(await p.locator('#rr-steps button').count(), rounds);
    assert.ok((await p.innerText('#rr-total')).includes('共 ' + total + ' 場'));
    const pairs = new Set(), byes = new Set();
    for (let i = 0; i < rounds; i++) {
      const names = await p.locator('#rr-matches [data-team]').evaluateAll(list => list.map(b => b.dataset.team));
      assert.equal(new Set(names).size, teams - teams % 2);
      for (let j = 0; j < names.length; j += 2) pairs.add(names.slice(j, j + 2).sort().join(''));
      if (teams === 5) {
        const bye = (await p.innerText('#rr-bye')).match(/([A-E]) 隊輪空/)[1];
        assert.ok(!names.includes(bye));
        byes.add(bye);
      }
      await p.click('#rr-next');
    }
    assert.equal(pairs.size, total);
    if (teams === 5) assert.equal(byes.size, 5);
    await p.click('#rr-reveal');
    assert.match(await p.innerText('#rr-answer'), new RegExp('＝ ' + total + ' 場'));
    await p.click('#rr-reveal');
  }
  await p.click('[data-demo="0"]');
  await p.click('#rr-info summary');
  const scores = p.locator('#rr-scores input');
  await scores.nth(0).fill('２');
  assert.match(await p.innerText('#rr-feedback'), /只填一邊/);
  await scores.nth(1).fill('0');
  assert.match(await p.innerText('#rr-progress'), /1／6/);
  await p.click('#rr-info summary');
}
async function judging(p) {
  for (const [i, answer] of [1, 0, 0, 1, 1, 0, 1].entries()) {
    assert.equal(await p.locator('#questions button').nth(i).getAttribute('aria-pressed'), 'true');
    await p.locator('#choices button').nth(answer).click();
    assert.match(await p.innerText('#reason'), /答對/);
    await p.click('#another');
  }
}
async function practice(p) {
  const advanced = p.locator('#try details:has(#printAdvanced) > summary');
  await advanced.click();
  await p.click('#printAdvanced');
  await p.waitForFunction(() => document.body.dataset.sheet === '進階練習　油門和裁判旗號');
  assert.equal(await p.locator('#handoutPrint').count(), 0);
  await advanced.click();
  assert.equal(await p.locator('#lessons button').count(), 5);
  for (const [i, expected] of [[/左搖桿/, /W/, /左側圓盤/], [/右搖桿/, /↑/, /右側圓盤/]].entries()) {
    await p.locator('#lessons button').nth(i).click();
    for (let n = 0; n < 3; n++) {
      await p.locator('#device button').nth(n).click();
      assert.match(await p.innerText('#demo'), expected[n]);
    }
  }
  assert.equal(await p.getAttribute('#openControls', 'href'), '/controls');
  assert.equal(await p.getAttribute('#try a[data-page=learn]', 'href'), '/#learn');
  assert.equal(await p.locator('canvas').count(), 0);
}
async function route(viewport) {
  const p = await open('/teacher', viewport);
  const desktop = viewport === projector;
  if (desktop) await plan(p);
  await p.click('#showScience');
  await panel(p, 'science');
  assert.match(await p.innerText('#routeHint'), /1 \/ 6/);
  await science(p);
  assert.match(await p.innerText('#routeHint'), /2 \/ 6/);
  assert.equal(await p.innerText('#routeDigits'), '08:00');
  let n = 2;
  for (const [name, run] of [['safety', safety], ['league', league], ['cases', judging], ['try', practice]]) {
    if (desktop) await inView(p, '#routeNext');
    await p.click('#routeNext');
    await panel(p, name);
    assert.ok((await p.innerText('#routeHint')).startsWith(++n + ' / 6'));
    if (desktop) await run(p);
  }
  if (desktop) await inView(p, '#routeNext');
  await p.click('#routeNext');
  await panel(p, 'plan');
  assert.ok(await p.isVisible('#phase-body details p'));
  assert.equal(await p.locator('#phases button').last().getAttribute('aria-pressed'), 'true');
  await p.click('#tab-setup');
  await panel(p, 'setup');
  assert.equal(await p.getAttribute('#leagueMovie', 'href'), '/league.mp4');
  assert.equal(await p.getAttribute('#introMovie', 'href'), '/intro.mp4');
  await p.click('#tab-plan');
  await p.click('#phase-action');
  await panel(p, 'try');
  await p.click('#routePlan');
  await p.locator('#phases button').first().click();
  await p.click('#phase-action');
  assert.equal(await p.getAttribute('#science [data-step][aria-pressed=true]', 'data-step'), '0');
  await p.click('#sciNext');
  assert.match(await p.innerText('#routeHint'), /2 \/ 6/);
  await p.click('#routePlan');
  assert.equal(await p.locator('#phases button').nth(1).getAttribute('aria-pressed'), 'true');
  await p.close();
  console.log(viewport.width + 'px 帶課導覽通過。');
}

async function lessonMovie() {
  const p = await open('/teacher');
  const supported = await p.evaluate(() => !!document.querySelector('#movie').canPlayType('video/mp4; codecs="avc1.640028,mp4a.40.2"'));
  await p.click('#tab-try');
  await p.click('#showPadMovie');
  assert.equal(await p.getAttribute('#movie', 'src'), '/first-flight.mp4');
  assert.ok(await p.isHidden('#chapters'));
  if (supported) {
    await p.waitForFunction(() => document.getElementById('movie').duration === 57);
    await p.evaluate(() => { document.getElementById('movie').currentTime = 56.7; });
    await p.waitForFunction(() => document.getElementById('movie').ended);
  }
  await p.click('#closeGuide');
  await p.click('#watchGuide');
  assert.equal(await p.getAttribute('#movie', 'src'), 'tutorial.mp4');
  assert.ok(await p.isVisible('#chapters'));
  if (supported) {
    await p.waitForFunction(() => document.getElementById('movie').duration === 339);
    await p.click('#chapterStudent');
    await p.waitForFunction(() => document.getElementById('movie').currentTime >= 120);
    await p.evaluate(() => document.getElementById('movie').pause());
  }
  await p.click('#closeGuide');
  await p.click('#showPadMovie');
  assert.equal(await p.getAttribute('#movie', 'src'), '/first-flight.mp4');
  if (supported) {
    await p.waitForFunction(() => document.getElementById('movie').duration === 57);
    assert.ok(await p.evaluate(() => document.getElementById('movie').currentTime < 3));
    assert.ok(await p.isHidden('#movieError'));
  }
  await p.click('#closeGuide');
  await p.click('#watchGuide');
  if (supported) {
    await p.waitForFunction(() => document.getElementById('movie').duration === 339);
    assert.ok(await p.evaluate(() => document.getElementById('movie').currentTime >= 120));
  }
  await p.close();
  console.log(supported ? '前兩關短片獨立結束與重播、長片章節及續播通過。' : '此瀏覽器不支援 H.264，已確認影片選擇與章節顯示。');
}

async function cards(viewport) {
  const p = await open('/controls', viewport);
  const hand = [
    ['↑', '回中'], ['回中', '回中'], ['回中', '↑'], ['回中', '回中'],
    ['回中', '→'], ['回中', '↑'], ['回中', '↓'], ['回中', '→'], ['回中', '回中'],
  ];
  assert.equal(await p.locator('#steps button').count(), hand.length);
  assert.equal(await p.getAttribute('#movie', 'href'), '/student.mp4');
  await p.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  for (const [i, [left, right]] of hand.entries()) {
    const frame = frames[i], card = p.locator('#cards article:visible');
    assert.equal(await p.innerText('#n'), (i + 1) + ' / ' + hand.length);
    assert.equal(await card.locator('.pad svg').getAttribute('aria-label'), '左搖桿 ' + left + '，右搖桿 ' + right);
    assert.equal(await card.locator('h2 span').innerText(), '第 ' + frame.level + ' 關');
    assert.ok((await card.locator('img').getAttribute('alt')).includes(frame.metric));
    assert.ok(await card.locator('img').evaluate(img => img.naturalWidth >= 800 && img.naturalHeight >= 450));
    await widthCheck(p, '圖卡 ' + (i + 1));
    await inView(p, '#steps button[aria-pressed=true]');
    if (viewport === projector) {
      const image = await card.locator('img').getAttribute('src');
      const data = readFileSync(new URL('../src/controls/' + frame.level + '-' + frame.frame + '.webp', import.meta.url), 'base64');
      assert.ok(image === 'data:image/webp;base64,' + data, '第 ' + (i + 1) + ' 張圖卡應使用同一幀的遊戲截圖');
      const [img, pad] = await Promise.all([card.locator('img').boundingBox(), card.locator('.pad').boundingBox()]);
      assert.ok(img.x + img.width <= pad.x + 1 && pad.y < img.y + img.height, '投影時搖桿應與遊戲畫面左右並排');
      await inView(p, '#next');
    }
    if (i === 0) {
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.innerText('#n'), '2 / 9');
      await p.keyboard.press('ArrowLeft');
      assert.equal(await p.innerText('#n'), '1 / 9');
    }
    await p.click('#next');
  }
  assert.ok(await p.isDisabled('#back'));
  await p.emulateMedia({ media: 'print' });
  assert.equal(await p.locator('#cards article:visible').count(), hand.length);
  const labels = await p.locator('#cards h2').evaluateAll(list => list.map(h => getComputedStyle(h, '::before').content));
  assert.equal(labels.length, hand.length);
  for (const label of labels) assert.match(label, /美國手 Mode 2/);
  await p.route('**/controls.html', async route => {
    const response = await route.fetch({ url: origin + '/controls' });
    await route.fulfill({ response });
  });
  await p.goto(origin + '/controls.html');
  assert.equal(await p.getAttribute('#movie', 'href'), '學生操作.mp4');
  await p.close();
  console.log(viewport.width + 'px 九張實機圖卡、左右手、回中和列印通過。');
}

async function passLevel(p, i) {
  // 只加快模擬時鐘，沿用實際的 Gamepad 輸入、物理和過關判定。
  const actions = await p.evaluate(([push, neutral]) => {
    const { S, inp } = window.__game, pad = navigator.getGamepads()[0];
    pad.buttons[6].pressed = false;
    const seen = new Set();
    for (let frame = 0; frame < 600 && !S.meta.lesson.done; frame++) {
      const move = S.meta.lesson.action;
      seen.add(move);
      pad.axes = move === 'release' ? neutral : push;
      inp.poll();
      S.update(1 / 60, () => inp.read());
    }
    if (!S.meta.lesson.done) throw Error('依圖卡推桿再回中無法通過第 ' + (S.opt.lv + 1) + ' 關');
    return [...seen];
  }, [frames[i * 2].axes, frames[i * 2 + 1].axes]);
  assert.deepEqual(actions, [i ? 'forward' : 'up', 'release']);
  await p.waitForSelector('#lessonEnd');
}
async function student() {
  const demo = await open('/#learn', { width: 800, height: 600 });
  await demo.waitForSelector('#learn');
  assert.equal(await demo.innerText('#learnName'), '飛到一樣高');
  await demo.close();

  const p = await open('/student', { width: 800, height: 600 });
  await p.waitForSelector('#entryLearn');
  assert.equal(await p.getAttribute('#studentEntry a[href="/controls"]', 'target'), '_blank');
  assert.equal(await p.getAttribute('#studentEntry a[href="/join.mp4"]', 'target'), '_blank');
  await p.click('#entryPad');
  await p.evaluate(() => {
    const pad = {
      index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    window.padEvents = [];
    pad.vibrationActuator = {
      effects: ['dual-rumble'],
      playEffect() { window.padEvents.push('play'); return Promise.resolve('complete'); },
      reset() { window.padEvents.push('stop'); return Promise.resolve('complete'); },
    };
    pad.axes = [0, -1, 0.5, 0];
    // 用無功能的按鈕喚醒手把。
    pad.buttons[6].pressed = true;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  });
  await p.waitForFunction(() => document.querySelector('#p1').style.transform.includes('-38px')
    && document.querySelector('#p2').style.transform.includes('19px'));
  await p.waitForFunction(() => document.querySelector('#pn').textContent.includes('雙馬達'));
  assert.equal(await p.evaluate(() => window.__game.view), null);
  await p.focus('#rec button[data-k="goal"]');
  await p.evaluate(() => {
    const pad = navigator.getGamepads()[0];
    pad.buttons[0].pressed = true;
    window.__game.inp.poll();
    pad.buttons[0].pressed = false;
    window.__game.inp.poll();
  });
  await p.waitForFunction(() => window.padEvents.includes('play'));
  await p.evaluate(() => { navigator.getGamepads()[0].axes = [0, 0, 0, 0]; });
  await p.waitForFunction(() => ['p1', 'p2'].every(id =>
    new DOMMatrix(getComputedStyle(document.getElementById(id)).transform).isIdentity));
  await p.click('#pad .bk');
  assert.equal(await p.evaluate(() => window.__game.rum.q.length), 0);
  assert.ok(await p.evaluate(() => window.padEvents.includes('stop')));
  await p.click('#entryLearn');
  assert.match(await p.innerText('.learnStats'), /第一堂.*1、2 關/);
  assert.equal(await p.locator('#learnList button').count(), 5);
  await p.waitForFunction(() => document.querySelector('#learnKeys').textContent.includes('左搖桿'));
  await p.click('#learnStart');
  const expected = [['左搖桿 ↑', '飛到一樣高'], ['右搖桿 ↑', '停在中線']];
  for (const pass of [0, 1, 2, 3, 4]) {
    const i = pass % 2, [action, title] = expected[i];
    await p.waitForSelector('#lessonHint');
    await p.waitForFunction(name => document.querySelector('#lessonTitle').textContent.includes(name), title);
    assert.equal(await p.innerText('#lessonAction'), action);
    await passLevel(p, i);
    assert.match(await p.innerText('#earnedCount'), new RegExp((i + 1) + ' / 5'));
    if (i) {
      assert.match(await p.innerText('#earnedTip'), /換手/);
      assert.match(await p.innerText('#learnNext'), /加分挑戰/);
      assert.equal(await p.innerText('#learnRetry.go'), '換手再練');
    }
    if (i === 0) assert.match(await p.innerText('#learnNext'), /停在中線/);
    if (pass === 1) await p.click('#learnRetry');
    else if (pass === 3 || pass === 4) {
      await p.click('#learnExit');
      if (pass === 3) {
        await p.click('#entryLearn');
        assert.equal(await p.innerText('#learnCount'), '已通過 0 / 5 關');
        await p.click('#learnStart');
      }
    } else await p.click('#learnNext');
  }
  assert.equal(await p.evaluate(() => localStorage.getItem('chuanhuan.missions.飛手')), null);
  await p.waitForSelector('#studentEntry');
  await p.click('#entryLearn');
  await p.waitForSelector('#learnStart');
  assert.match(await p.innerText('#learnStart'), /第 1 關/);
  await p.setViewportSize({ width: 320, height: 568 });
  await p.evaluate(() => { document.getElementById('learn').scrollTop = 0; });
  await inView(p, '#learnStart');
  const host = await open('/host');
  await host.fill('#teacherCode', server.code);
  await host.click('#authGo');
  await host.click('#hHold');
  await p.waitForSelector('#introQuad');
  // 共用裝置已有其他同學的偏好和紀錄。第一堂用美國手，不另存設定和通關紀錄。
  await p.evaluate(() => {
    window.__game.set.layout = 'jp';
    window.__game.set.volume = 50;
    document.getElementById('nm').value = '學生甲';
    localStorage.setItem('chuanhuan.missions.學生甲', '7');
  });
  await host.click('#hIntroPractice');
  await p.click('#introLaunch');
  await inView(p, '#learnStart');
  await p.setViewportSize({ width: 800, height: 600 });
  await p.click('#learnStart');
  for (const order of [[0, 1], [1, 0]]) {
    if (order[0] === 1) {
      await p.click('#learnExit');
      await p.click('#introLaunch');
      assert.equal(await p.innerText('#learnCount'), '已通過 0 / 2 關');
      await p.click('#learnList [data-level="1"]');
      await p.click('#learnStart');
    }
    for (const [pass, i] of order.entries()) {
      await p.waitForFunction(lv => window.__game.S?.opt.lv === lv && !window.__game.screen, i);
      assert.equal(await p.evaluate(() => window.__game.inp.set.layout), 'us');
      await passLevel(p, i);
      assert.equal(await p.innerText('#learnRetry.go'), '換手再練');
      assert.equal(await p.innerText('#earnedCount'), '新手任務　' + (pass + 1) + ' / 2');
      if (!pass) {
        assert.match(await p.innerText('#learnNext'), i ? /回第 1 關/ : /加分挑戰/);
        await p.click('#learnNext');
      } else {
        assert.ok(await p.isHidden('#learnNext'));
        assert.match(await p.innerText('#earnedTitle'), /前兩關都完成/);
      }
    }
  }
  await p.click('#learnRetry');
  await p.waitForFunction(() => window.__game.S?.opt.lv === 0 && !window.__game.screen);
  await host.click('#hIntroListen');
  await p.waitForSelector('#introQuad');
  await host.click('#hIntroEnd');
  await p.waitForSelector('#studentEntry');
  assert.equal(await p.evaluate(() => window.__game.inp.set.layout), 'us');
  assert.equal(await p.evaluate(() => window.__game.set.layout), 'jp');
  assert.equal(await p.evaluate(() => localStorage.getItem('chuanhuan.missions.學生甲')), '7');
  await p.click('#entryLearn');
  assert.equal(await p.locator('#learnList button').count(), 5);
  await host.close();
  const board = await (await fetch(origin + '/api/scoreboard')).json();
  assert.equal(board.rooms.length, 0);
  await p.close();
  console.log('新手任務使用實際圖卡的手把輸入，升降停穩與停在中線均過關，未開比賽。');
}
try {
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  origin = 'http://127.0.0.1:' + server.srv.address().port;
  for (const viewport of [projector, phone]) await route(viewport);
  for (const viewport of [projector, phone]) await cards(viewport);
  await lessonMovie();
  await student();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
