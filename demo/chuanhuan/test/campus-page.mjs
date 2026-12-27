import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { watchCampus } from '../src/campus.js';

const offline = { online: false, url: null };
const online = { online: true, url: '/student' };
const classroom = '/student#campus';
const html = readFileSync(new URL('../src/campus.html', import.meta.url), 'utf8');

// 驅動入口自己的事件與計時器。即使收到 abort，仍可送出較晚才到的舊回覆。
function page({ protocol = 'http:', pathname = '/', block = false, storage = new Map() } = {}) {
  const events = {}, timers = new Map(), requests = [], visits = [];
  const listen = (name, fn) => { events[name] = fn; };
  const nodes = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [
    id, { removeAttribute(name) { delete this[name]; } },
  ]));
  const document = { body: { dataset: {} }, getElementById: id => nodes[id], addEventListener: listen };
  const win = {
    document, addEventListener: listen, navigator: { onLine: true },
    get sessionStorage() {
      if (!storage) throw Error('拒絕存取');
      return {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: key => storage.delete(key),
      };
    },
    history: { replaceState(_state, _title, url) { win.location.pathname = url; } },
    location: {
      protocol, pathname, search: '?url=http://10.20.1.1/student', hash: '#http://10.20.1.2/student',
      replace(url) {
        if (block) throw Error('拒絕跳轉');
        visits.push(url);
      },
    },
    fetch(path, options) {
      return new Promise((resolve, reject) => requests.push({ path, options, resolve, reject }));
    },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  };
  watchCampus(win);
  const advance = () => {
    assert.equal(timers.size, 1);
    const [fn, ms] = timers.entries().next().value;
    timers.delete(fn);
    fn();
    return ms;
  };
  async function answer(data, request = requests.at(-1), status = 200, type = 'application/json; charset=utf-8') {
    request.resolve({ status, headers: { get: () => type }, json: async () => data });
    await new Promise(resolve => setImmediate(resolve));
  }
  return { win, nodes, events, requests, visits, timers, advance, answer, state: () => document.body.dataset.state };
}

test('固定入口｜HTTP 與 HTTPS 都向校內同一站查詢，確認兩次才自動進入', async () => {
  assert.match(html, /把這一頁加入書籤/);
  assert.doesNotMatch(html, /<form|<input|<script src/);
  for (const protocol of ['http:', 'https:']) {
    const p = page({ protocol });
    assert.equal(p.state(), 'first');
    await p.answer(offline);
    assert.equal(p.state(), 'waiting');
    assert.equal(p.nodes.enter.hidden, true);
    assert.equal(p.advance(), 2400);
    await p.answer(online);
    assert.equal(p.state(), 'entering');
    assert.equal(p.nodes.enter.href, classroom);
    assert.equal(p.advance(), 650);
    assert.deepEqual(p.visits, []);
    await p.answer(online);
    assert.deepEqual(p.visits, [classroom]);
    p.events.pagehide();
    assert.equal(p.timers.size, 0);
    assert.equal(p.requests.length, 3);
    for (const { path, options } of p.requests) {
      assert.equal(path, '/api/status');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      assert.equal(options.cache, 'no-store');
      assert.equal(options.mode, 'same-origin');
    }
  }
});

test('固定入口｜舊書籤還原根目錄，兩次確認之間下線會隱藏連結，重新上線才進入', async () => {
  const p = page({ pathname: '/student' });
  assert.equal(p.win.location.pathname, '/');
  await p.answer(online);
  p.advance();
  await p.answer(offline);
  assert.equal(p.state(), 'waiting');
  assert.equal(p.nodes.enter.href, undefined);
  assert.deepEqual(p.visits, []);
  p.advance();
  await p.answer(online);
  p.advance();
  await p.answer(online);
  assert.deepEqual(p.visits, [classroom]);
});

test('固定入口｜偵測逾時可恢復，遲到的回覆不會搶走新狀態', async () => {
  const p = page();
  p.advance();
  assert.ok(p.requests[0].options.signal.aborted);
  assert.equal(p.state(), 'error');
  p.nodes.retry.onclick();
  p.events.online();
  await p.answer(online, p.requests[0]);
  assert.equal(p.requests.length, 2);
  assert.equal(p.state(), 'error');
  await p.answer(online);
  p.advance();
  p.advance();
  assert.equal(p.state(), 'error');
  assert.equal(p.nodes.enter.href, undefined);
  await p.answer(online);
  assert.deepEqual(p.visits, []);
  p.advance();
  await p.answer(offline);
  assert.equal(p.state(), 'waiting');
});

test('固定入口｜背景與返回快取頁面會取消尚未完成的確認並重新查詢', async () => {
  const p = page();
  await p.answer(online);
  p.win.document.hidden = true;
  p.events.visibilitychange();
  p.events.online();
  assert.equal(p.timers.size, 0);
  assert.equal(p.requests.length, 1);
  p.win.document.hidden = false;
  p.events.visibilitychange();
  p.events.online();
  assert.equal(p.requests.length, 2);
  await p.answer(online);
  p.advance();
  p.events.pagehide();
  assert.equal(p.timers.size, 0);
  assert.equal(p.nodes.enter.href, undefined);
  p.events.pageshow();
  assert.equal(p.requests.length, 4);
  await p.answer(online, p.requests[2]);
  await p.answer(offline);
  assert.equal(p.state(), 'waiting');
  assert.deepEqual(p.visits, []);
});

test('固定入口｜只連校內網路仍會重試，恢復後免重新整理', async () => {
  const p = page();
  p.win.navigator.onLine = false;
  p.events.offline();
  assert.ok(p.requests[0].options.signal.aborted);
  assert.equal(p.state(), 'offline');
  p.advance();
  p.requests.at(-1).reject(Error('無網路'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.state(), 'offline');
  p.advance();
  await p.answer(online);
  p.advance();
  await p.answer(online);
  assert.deepEqual(p.visits, [classroom]);
});

test('固定入口｜異常回覆、絕對網址、其他路徑、查詢參數都不能跳轉', async () => {
  const p = page();
  for (const data of [
    null, [], {}, { ...online, online: 'true' }, { ...online, online: false }, { ...online, extra: 1 },
    ...['', null, 'http://school.test/student', 'http://192.168.1.5/student', '//school.test/student',
      '/student?x=123', '/student#abc', '/student/', '/host', '/a/../student', 'student'].map(url => ({ ...online, url })),
  ]) {
    await p.answer(data);
    assert.equal(p.state(), 'error');
    assert.equal(p.nodes.enter.href, undefined);
    p.advance();
  }
  await p.answer(online, undefined, 200, 'text/html');
  p.advance();
  await p.answer(online, undefined, 503);
  assert.equal(p.state(), 'error');
  assert.deepEqual(p.visits, []);
  assert.equal(page({ protocol: 'file:' }).requests.length, 0);
});

test('固定入口｜迅速返回時不來回跳，老師重新上線或學生按重試後才自動進場', async () => {
  for (const retry of [true, false]) {
    const storage = new Map();
    const first = page({ storage });
    await first.answer(online);
    first.advance();
    await first.answer(online);
    assert.deepEqual(first.visits, [classroom]);
    first.events.pagehide();
    assert.equal(storage.size, 1);
    const p = page({ storage });
    await p.answer(online);
    assert.equal(p.state(), 'manual');
    assert.equal(p.nodes.enter.href, classroom);
    for (let i = 0; i < 3; i++) {
      p.advance();
      await p.answer(online);
    }
    assert.deepEqual(p.visits, []);
    if (retry) p.nodes.retry.onclick();
    else {
      p.advance();
      await p.answer(offline);
      assert.equal(storage.size, 0);
      p.advance();
    }
    await p.answer(online);
    assert.equal(p.advance(), 650);
    await p.answer(online);
    assert.deepEqual(p.visits, [classroom]);
  }
});

test('固定入口｜手動進入會取消倒數，剛返回可自行進入，稍晚重開自動進入', async () => {
  const storage = new Map(), p = page({ storage });
  await p.answer(online);
  p.nodes.enter.onclick();
  assert.equal(p.advance(), 2400);
  await p.answer(online);
  assert.deepEqual(p.visits, []);
  assert.equal(p.state(), 'manual');
  const [key, timestamp] = storage.entries().next().value;
  assert.ok(+timestamp > Date.now() - 15000);
  storage.set(key, String(Date.now() - 16000));
  const again = page({ storage });
  await again.answer(online);
  assert.equal(again.advance(), 650);
  await again.answer(online);
  assert.deepEqual(again.visits, [classroom]);
});

test('固定入口｜瀏覽器封鎖儲存、阻擋或忽略跳轉時，仍保留同站按鈕', async () => {
  for (const options of [{ storage: null }, { block: true }, {}]) {
    const p = page(options);
    await p.answer(online);
    if (p.state() !== 'manual') {
      p.advance();
      await p.answer(online);
      if (!options.block) p.advance();
    }
    assert.equal(p.state(), 'manual');
    p.advance();
    await p.answer(online);
    assert.equal(p.nodes.enter.href, classroom);
    p.advance();
    await p.answer(offline);
    assert.equal(p.nodes.enter.href, undefined);
  }
});
