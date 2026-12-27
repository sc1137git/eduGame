import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createCampusHub, loadCampusKey } from '../src/campus-hub.mjs';
import { newPairKey, normalizePairKey, signPulse, CLOCK_SKEW_MS, LEASE_MS } from '../src/campus-protocol.mjs';

const html = '<!doctype html><title>等老師上線</title>';
const A = 'a'.repeat(32), B = 'b'.repeat(32);
const address = 'http://192.168.42.9:8080/student';
const absent = { online: false, url: null };
const online = () => ({ online: true, url: '/student' });

async function setup(t, opts = {}) {
  const key = newPairKey();
  let clock = Date.now();
  const hub = createCampusHub({ html, key, now: () => clock, ...opts });
  hub.srv.listen(0, '127.0.0.1');
  await once(hub.srv, 'listening');
  t.after(() => hub.close());
  const port = hub.srv.address().port;
  const base = 'http://127.0.0.1:' + port;
  const packet = (seq, changes = {}) => signPulse(key, { session: A, seq, at: clock, url: address, online: true, ...changes });
  async function get(route = '/api/status', options = {}) {
    const response = await fetch(base + route, options);
    const text = await response.text();
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(!text.includes(key));
    return { status: response.status, headers: response.headers, text };
  }
  async function status() {
    const response = await get();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/json/);
    return JSON.parse(response.text);
  }
  const post = async (m, expected = 200, headers = {}) => {
    const result = await get('/api/pulse', {
      method: 'POST', body: typeof m === 'string' ? m : JSON.stringify(m),
      headers: { 'Content-Type': 'application/json', ...headers },
    });
    assert.equal(result.status, expected);
    assert.deepEqual(JSON.parse(result.text), { ok: expected === 200 });
  };
  function request(opts = {}, chunks = []) {
    return new Promise((resolve, reject) => {
      const req = http.request(base + '/api/status', opts, res => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      });
      req.on('error', reject);
      for (const c of chunks) req.write(c);
      req.end();
    });
  }
  return { port, key, packet, get, status, post, request, advance(ms) { clock += ms; } };
}

test('固定入口｜網址在老師離線時可開，學生只取得上線狀態和同站路徑', async t => {
  const { get, status, post, packet } = await setup(t);
  for (const route of ['/', '/student', '/?next=other.invalid']) {
    const page = await get(route);
    assert.equal(page.status, 200);
    assert.equal(page.text, html);
    assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  }
  assert.equal((await get('/student', { method: 'HEAD' })).text, '');
  assert.deepEqual(await status(), absent);
  await post(packet(1));
  assert.deepEqual(await status(), online(address));
  const batch = await Promise.all(Array.from({ length: 72 }, status));
  for (const state of batch) assert.deepEqual(state, online(address));
  for (const path of ['/host', '/api/scoreboard', '/api/pulse', '/campus-key', '/.chuanhuan/campus-key']) {
    assert.equal((await get(path)).status, 404);
  }
  assert.equal((await get('/api/status', { headers: { Origin: 'http://other.invalid' } })).status, 403);
  assert.equal((await get('/api/status', { method: 'HEAD' })).text, '');
});

test('固定入口｜已配對的老師機變更 IP 或埠後立刻更新，晚到的舊通知不會把學生帶回舊位置', async t => {
  const { status, post, packet, advance } = await setup(t);
  const move = 'http://10.33.14.57:9080/student';
  const first = packet(1);
  await post(first);
  advance(4000);
  const second = packet(2, { url: move });
  await post(second);
  await post(first, 409);
  assert.deepEqual(await status(), online(move));
  await post(packet(3, { online: false, url: move }));
  await post(second, 409);
  assert.deepEqual(await status(), absent);
  await post(packet(4, { url: move }));
  assert.deepEqual(await status(), online(move));
  advance(LEASE_MS - 1);
  assert.deepEqual(await status(), online(move));
  advance(1);
  assert.deepEqual(await status(), absent);
  await post(second, 409);
  assert.deepEqual(await status(), absent);
});

test('固定入口｜只有目前的老師能更新或下線，其他老師可在下線或逾時後使用', async t => {
  const { status, post, packet, advance } = await setup(t);
  const other = 'http://172.18.1.6/student';
  const second = (seq, active = true) => packet(seq, { session: B, url: other, online: active });
  await post(packet(1));
  const early = second(1);
  await post(early, 409);
  await post(second(2, false), 409);
  assert.deepEqual(await status(), online(address));
  await post(packet(2, { online: false }));
  assert.deepEqual(await status(), absent);
  await post(early, 409);
  await post(second(3));
  await post(packet(3), 409);
  assert.deepEqual(await status(), online(other));
  advance(LEASE_MS);
  await post(packet(4));
  assert.deepEqual(await status(), online(address));
});

test('固定入口｜校正老師機時鐘後，晚收到的舊序號也不能重新開課', async t => {
  const { status, post, packet, advance } = await setup(t);
  const old = packet(1);
  await post(packet(2, { online: false, at: old.at - CLOCK_SKEW_MS }));
  advance(4000);
  await post(old, 409);
  assert.deepEqual(await status(), absent);
});

test('固定入口｜不接受錯誤配對、時鐘差距過大、未簽署及非學生頁的通知', async t => {
  const { status, post, packet, advance } = await setup(t);
  await post(packet(1));
  const m = packet(2, { online: false });
  for (const value of [
    null, 1, false, [], {}, { ...m, signature: '' }, { ...m, signature: '0'.repeat(64) },
    { ...m, online: true }, { ...m, seq: 7 }, { ...m, session: B }, { ...m, extra: '不需名單' },
    signPulse(newPairKey(), m), packet(0), packet(2, { at: m.at - CLOCK_SKEW_MS - 1 }),
    packet(2, { at: m.at + CLOCK_SKEW_MS + 1 }),
    packet(2, { url: 'http://192.168.42.9:8080/host' }), packet(2, { url: 'http://campus.invalid/student' }),
  ]) await post(value, 401);
  assert.deepEqual(await status(), online(address));
  await post(m);
  assert.deepEqual(await status(), absent);
  const future = packet(3, { at: m.at + CLOCK_SKEW_MS });
  await post(future);
  await post(packet(4, { online: false }));
  advance(CLOCK_SKEW_MS * 2);
  await post(future, 409);
  advance(1);
  await post(future, 401);
  assert.deepEqual(await status(), absent);
});

test('固定入口｜只收小型 JSON，錯誤、超量和瀏覽器來源的通知不影響後續連線', async t => {
  const { status, post, packet, request } = await setup(t);
  const h = { 'Content-Type': 'application/json' };
  await post('bad', 400);
  await post(' '.repeat(1025), 413);
  await post(packet(1), 415, { 'Content-Type': 'text/plain' });
  await post(packet(1), 403, { Origin: 'null' });
  assert.equal(await request({ method: 'POST', path: '/api/pulse', headers: h }, [' '.repeat(512), ' '.repeat(513)]), 413);
  assert.deepEqual(await status(), absent);
  await post(packet(1), 200, { 'Content-Type': 'application/json; charset=utf-8' });
  assert.deepEqual(await status(), online(address));
});

test('固定入口｜管理員指定的固定網域與實際直連埠皆可用，其他名稱或埠不可用', async t => {
  const { request, port, packet, status } = await setup(t, { origin: 'http://fly.school.invalid:8099/' });
  const get = Host => request({ headers: { Host } });
  for (const host of ['FLY.school.invalid:8099', '127.0.0.1:' + port, 'localhost:' + port, os.hostname() + ':' + port]) {
    assert.equal(await get(host), 200);
  }
  for (const host of ['other.invalid:' + port, 'fly.school.invalid', 'fly.school.invalid:8098', '127.0.0.1:1']) {
    assert.equal(await get(host), 403);
  }
  const headers = { Host: 'fly.school.invalid:8099', 'Content-Type': 'application/json' };
  const chunks = [JSON.stringify(packet(1))];
  assert.equal(await request({ method: 'POST', path: '/api/pulse', headers }, chunks), 200);
  assert.deepEqual(await status(), online(address));
});

test('固定入口｜校內 IPv4 清單同時限制學生來源和已簽署的目的地，未設定時僅開放私網與本機', async t => {
  const custom = await setup(t, { networks: '192.168.42.0/24, 192.0.2.8/32' });
  const specific = 'http://192.0.2.8:8080/student';
  await custom.post(custom.packet(1));
  await custom.post(custom.packet(2, { url: 'http://192.168.43.9:8080/student' }), 403);
  await custom.post(custom.packet(2, { url: 'http://10.32.1.1:8080/student' }), 403);
  await custom.post(custom.packet(2, { url: specific }));
  assert.deepEqual(await custom.status(), online(specific));
  const standard = await setup(t);
  await standard.post(standard.packet(1, { url: specific }), 403);
  await standard.post(standard.packet(1, { url: 'http://127.0.0.1:9000/student' }));
  if (process.platform === 'linux') {
    const ip = '127.0.0.2';
    // 測試只在本機使用另一個來源位址，模擬校外或校內來源。
    assert.equal(await standard.request({ localAddress: ip, headers: { Host: os.hostname() + ':' + standard.port } }), 403);
    const simulated = await setup(t, { networks: ip + '/32' });
    const headers = { Host: os.hostname() + ':' + simulated.port, 'Content-Type': 'application/json' };
    assert.equal(await simulated.request({ localAddress: ip, headers }), 200);
    const body = [JSON.stringify(simulated.packet(1, { url: 'http://127.0.0.1:8080/student' }))];
    assert.equal(await simulated.request({ localAddress: ip, headers, method: 'POST', path: '/api/pulse' }, body), 403);
  }
});

test('固定入口｜重開沿用配對碼，無效配對檔和設定不會被自動換掉或放行', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '校內入口 '));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const file = path.join(dir, '設定', 'campus-key');
  const key = loadCampusKey(file);
  assert.equal(key.length, 20);
  assert.equal(normalizePairKey(key), key);
  assert.equal(loadCampusKey(file), key);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(file).mode & 0o077, 0);
    fs.chmodSync(file, 0o644);
    assert.throws(() => loadCampusKey(file), /權限/);
    fs.chmodSync(file, 0o600);
  }
  fs.writeFileSync(file, '舊設定');
  assert.throws(() => loadCampusKey(file), /配對檔/);
  assert.equal(fs.readFileSync(file, 'utf8'), '舊設定');
  assert.throws(() => createCampusHub({ html, key: '' }), /配對碼/);
  for (const origin of ['http://fly.invalid/room', 'ftp://fly.invalid', 'http://user@fly.invalid', 'http://127.1', 'http://fly.invalid:65536']) {
    assert.throws(() => createCampusHub({ html, key, origin }), /CAMPUS_ORIGIN/);
  }
  for (const networks of ['0.0.0.0/0', '10.10.10.1/33', '10.1', '10.10.1.999/32', '']) {
    assert.throws(() => createCampusHub({ html, key, networks }), /CAMPUS_NETWORKS/);
  }
});
