import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { portalHTML } from '../src/portal.js';

const origin = 'http://192.168.7.42:8080';
const entry = origin + '/student';

test('學生入口｜只接受主控提供的正規 IPv4 網址，拒絕改寫目的地', () => {
  for (const valid of [origin, 'http://10.2.3.4', 'http://172.16.3.75:65535', 'http://127.0.0.1:8080']) {
    const html = portalHTML(valid);
    assert.ok(html.includes('href="' + valid + '/student"'));
    assert.match(html, /name="referrer" content="no-referrer"/);
    assert.doesNotMatch(html, /<script\s+src|\/host|teacherCode|WebSocket|localStorage|sessionStorage/i);
  }
  for (const bad of [
    '', null, {}, [origin], 'https://192.168.1.5', 'http://localhost', 'http://[::1]',
    'http://0.0.0.0', 'http://127.1', 'http://169.254.1.1', 'http://255.255.255.255',
    'http://010.2.3.4', 'http://10.2.3.256', 'http://10.2.3.4:0', 'http://10.2.3.4:65536',
    'http://name@10.2.3.4', origin + '/', origin + '/host', origin + '?to=other', origin + '#next',
    origin + '" onload="alert(1)', origin + '</script>', origin + '\n',
  ]) assert.throws(() => portalHTML(bad), TypeError);
});

// 在無網路的測試環境跑實際要下載的腳本。手動推進計時器，模擬逾時和舊影像遲到。
function openPortal(blockNavigation = false) {
  const script = portalHTML(origin).match(/<script>([\s\S]+?)<\/script>/)[1];
  const nodes = {}, requests = [], visits = [], timers = new Map(), events = {};
  const listen = (name, fn) => { events[name] = fn; };
  const document = { getElementById: id => (nodes[id] ??= {}), addEventListener: listen };
  runInNewContext(script, {
    document, addEventListener: listen,
    location: {
      search: '?origin=http://other.invalid',
      replace(url) {
        if (blockNavigation) throw new Error('瀏覽器封鎖跳轉');
        visits.push(url);
      },
    },
    Image: class {
      set src(value) { requests.push({ url: value, load: this.onload, error: this.onerror }); }
      removeAttribute() {}
    },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  }, { timeout: 1000 });
  function next() {
    assert.equal(timers.size, 1);
    const [fn, ms] = timers.entries().next().value;
    timers.delete(fn);
    fn();
    return ms;
  }
  return { nodes, document, events, requests, visits, timers, next };
}

test('學生入口｜老師未上線時自動重試，逾時後的舊回應不會造成誤跳轉', () => {
  const { nodes, requests, visits, next, timers } = openPortal();
  assert.equal(requests.length, 1);
  requests[0].error();
  assert.equal(nodes.retry.disabled, false);
  assert.equal(next(), 4000);
  assert.equal(next(), 3000);
  nodes.retry.onclick();
  requests[1].load();
  assert.deepEqual(visits, []);
  assert.equal(requests.length, 3);
  for (const { url } of requests) {
    const target = new URL(url);
    assert.equal(target.origin + target.pathname, origin + '/teacher-online.svg');
    assert.match(target.search, /^\?t=\d+$/);
  }
  requests[2].load();
  assert.match(nodes.title.textContent, /老師已上線/);
  next();
  assert.deepEqual(visits, [entry]);
  assert.equal(timers.size, 0);
});

test('學生入口｜切到背景暫停偵測，回來只發一次，離開後清除計時器', () => {
  const { document, events, requests, timers, visits } = openPortal();
  document.hidden = true;
  events.visibilitychange();
  assert.equal(timers.size, 0);
  document.hidden = false;
  events.visibilitychange();
  events.online();
  assert.equal(requests.length, 2);
  events.pagehide();
  requests[1].load();
  assert.equal(timers.size, 0);
  assert.deepEqual(visits, []);
});

test('學生入口｜自動跳轉被擋時保留手動入口，不再輪詢', () => {
  const { requests, nodes, next, timers, visits } = openPortal(true);
  requests[0].load();
  next();
  assert.match(nodes.hint.textContent, /按下方按鈕/);
  assert.deepEqual(visits, []);
  assert.equal(timers.size, 0);
});
