// 固定入口、教室與主控都用真正的 HTTP / WebSocket。只在本機隨機埠測試，不需建置。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket, { WebSocketServer } from 'ws';
import { createClassroom } from '../src/server.mjs';
import { createCampusHub } from '../src/campus-hub.mjs';
import { classroomProof, LEASE_MS, newPairKey, signPulse } from '../src/campus-protocol.mjs';

const online = { online: true, url: '/student' };
const offline = { online: false, url: null };
const json = async url => (await fetch(url, { signal: AbortSignal.timeout(4000) })).json();
async function until(f, label) {
  const deadline = performance.now() + 5000;
  do {
    const answer = await f();
    if (answer) return answer;
    await delay(10);
  } while (performance.now() < deadline);
  assert.fail('等待逾時，' + label);
}

async function listen(service, port = 0) {
  service.srv.listen(port, '127.0.0.1');
  await once(service.srv, 'listening');
  service.port = service.srv.address().port;
  service.base = 'http://127.0.0.1:' + service.port;
  service.board = () => json(service.base + '/api/scoreboard');
  service.status = () => json(service.base + '/api/status');
  return service;
}

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '穿環 校內 '));
  const file = path.join(dir, 'teacher.json');
  const key = newPairKey(), schools = [], hubs = [], clients = new Set();
  t.after(async () => {
    for (const c of clients) c.terminate();
    for (const s of [...schools, ...hubs]) if (s.srv.listening) await s.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function hub(port = 0, options = {}) {
    const s = createCampusHub({ html: '等老師', gameHtml: '學生球場', key, ...options });
    hubs.push(s);
    return listen(s, port);
  }
  async function school(options = {}) {
    const s = createClassroom({ html: '球場', boardHtml: '記分板', teacherHtml: '研習',
      campusFile: file, campusEveryMs: 60000, ...options });
    schools.push(s);
    return listen(s);
  }
  async function open(s, greeting, expect = 'hi') {
    const ws = new WebSocket(s.base.replace('http:', 'ws:'), { origin: s.base, family: 4, handshakeTimeout: 4000 });
    clients.add(ws);
    ws.on('close', () => clients.delete(ws));
    const send = m => ws.send(JSON.stringify(m));
    const messages = [];
    let seat;
    ws.on('message', data => {
      const m = JSON.parse(data);
      if (m.t === 'room' && m.seat && seat !== m.seat) {
        seat = m.seat;
        send({ t: 'confirmSeat', seat });
      }
      messages.push(m);
    });
    const next = (type, predicate = () => true) => until(() => {
      const i = messages.findIndex(m => m.t === type && predicate(m));
      if (i >= 0) return messages.splice(0, i + 1).pop();
      assert.notEqual(ws.readyState, WebSocket.CLOSED, '還沒收到 ' + type + ' 就已斷線');
    }, '等待 ' + type);
    const closed = () => until(() => ws.readyState === WebSocket.CLOSED, '等待連線關閉');
    await once(ws, 'open');
    send({ t: 'hello', ...greeting });
    const hi = expect ? await next(expect) : null;
    const campus = async f => (await next('campus', m => !m.campus.busy && f(m.campus))).campus;
    return { hi, send, next, campus, closed, close() { ws.close(); return closed(); } };
  }
  const login = s => open(s, { name: '老師', host: true, code: s.code });
  async function pair(host, target, raw = key) {
    host.send({ t: 'campusPair', origin: target.base + '/student', key: raw });
    return host.campus(c => c.ready && !c.error && c.origin === target.base + '/');
  }
  return { file, key, hub, school, open, login, pair };
}

test('校內實連｜只允許登入主控配對，錯誤設定不覆蓋舊資料，固定網址不透露控制碼', async t => {
  const { file, key, hub, school, open, login, pair } = setup(t);
  const target = await hub(), s = await school();
  assert.deepEqual(await target.status(), offline);
  assert.equal(await (await fetch(target.base + '/student')).text(), '等老師');
  await open(s, { host: true, code: '錯誤' }, 'denied');
  const user = await open(s, { name: '同學' });
  user.send({ t: 'campusPair', origin: target.base, key });
  assert.equal(user.hi.campus, undefined);
  const host = await login(s);
  assert.equal(host.hi.host, true);
  assert.equal(host.hi.campus.state, 'unpaired');
  for (const [origin, raw, warning] of [
    [target.base + '/host', key, /網址/], [s.base, key, /網址/],
    ['http://192.0.2.2', key, /校內網段/], [target.base, '太短', /配對碼/],
    [target.base, newPairKey(), /配對未通過/],
  ]) {
    host.send({ t: 'campusPair', origin, key: raw });
    assert.equal((await host.campus(c => warning.test(c.error))).state, 'unpaired');
  }
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(await target.status(), offline);
  const ready = await pair(host, target, key.toLowerCase().match(/.{5}/g).join('-'));
  assert.equal(ready.persistent, true);
  assert.equal(JSON.stringify(ready).includes(key), false);
  const saved = fs.readFileSync(file, 'utf8');
  assert.deepEqual(JSON.parse(saved), { origin: target.base, key });
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o077, 0);
  assert.deepEqual(await target.status(), online);
  assert.equal(await (await fetch(target.base + '/student')).text(), '學生球場');
  const board = await s.board();
  assert.equal(board.campusUrl, target.base + '/');
  assert.equal(board.campusReady, true);
  for (const secret of [key, s.code]) assert.equal(JSON.stringify(board).includes(secret), false);
  await open(target, { host: true, code: s.code }, 'denied');
  const child = await open(target, { name: '同學' });
  assert.equal(child.hi.host, false);
  assert.equal(child.hi.campus, undefined);
  assert.deepEqual(child.hi.urls, []);
  child.send({ t: 'campusForget' });
  host.send({ t: 'campusPair', origin: target.base, key: newPairKey() });
  assert.equal((await host.campus(c => /配對未通過/.test(c.error))).ready, true);
  assert.equal(fs.readFileSync(file, 'utf8'), saved);
  assert.deepEqual(await target.status(), online);
  host.send({ t: 'campusForget' });
  await host.campus(c => c.state === 'unpaired' && !c.origin);
  await child.closed();
  assert.deepEqual(await target.status(), offline);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await s.board()).campusUrl, undefined);
});

test('校內實連｜多人選姓名、抽籤、AI 補位、觀戰、控制回執及入口重開後復位', async t => {
  const { hub, school, open, login, pair } = setup(t);
  const target = await hub(), s = await school({ campusEveryMs: 200 });
  const host = await login(s);
  await pair(host, target);
  const roster = ['小榕', '小樺', '小柳'];
  host.send({ t: 'prepare', count: 1, roster, assignment: 'random', opt: { minutes: 1, sets: 1, timed: true } });
  const { classId } = await host.next('rooms', m => m.classroom);
  const players = await Promise.all(roster.map(async name => {
    const p = await open(target, { name });
    assert.deepEqual(p.hi.roster, roster);
    p.send({ t: 'wait', name, classId });
    assert.equal((await p.next('waiting')).name, name);
    return p;
  }));
  const spectator = await open(target, { name: '觀眾' });
  spectator.send({ t: 'wait', name: roster[0], classId });
  assert.match((await spectator.next('msg')).m, /已有人/);
  await host.next('rooms', m => m.waiting.length === roster.length);
  host.send({ t: 'shuffle', classId });
  const seats = await Promise.all(players.map(p => p.next('room', m => m.r.slots.filter(Boolean).length === 3)));
  assert.equal(new Set(seats.map(m => m.me)).size, 3);
  assert.equal(new Set(seats.map(m => m.seat)).size, 3);
  seats.forEach((m, i) => {
    assert.equal(m.r.slots[m.me].n, roster[i]);
    assert.equal(JSON.stringify(m.r).includes(m.seat), false);
    players[i].send({ t: 'ready', value: true });
  });
  await host.next('rooms', m => m.l[0].slots.filter(s => s.ready).length === 3);
  host.send({ t: 'startall', classId });
  const { game, names } = await players[0].next('go');
  assert.equal(names.filter(n => !roster.includes(n)).length, 3);
  players[0].send({ t: 'i', game, q: 1, i: {} });
  await players[0].next('s', m => m.game === game && m.a === 1);
  const { id, uid } = seats[0].r;
  spectator.send({ t: 'watch', id });
  assert.equal((await spectator.next('room')).me, -1);
  assert.equal((await spectator.next('go')).game, game);
  const resume = { id, uid, seat: seats[0].seat };
  const other = await open(target, { resume });
  assert.equal(other.hi.status, 'busy');
  host.send({ t: 'hold', classId, value: true });
  await players[1].next('s', m => m.held);
  const board = await s.board();
  for (const name of roster) assert.equal(JSON.stringify(board).includes(name), false);
  assert.equal(board.rooms[0].online, 3);
  await target.close();
  await Promise.all(players.map(p => p.closed()));
  await host.campus(c => c.state === 'offline' && !c.ready);
  // 入口離線與保留席通知可能以任意順序到達，直接查教室目前的席位。
  await until(async () => (await s.board()).rooms[0].offline === 3, '等待三位學生進入斷線保留');
  const duringRestart = await s.board();
  assert.equal(duringRestart.campusUrl, target.base + '/');
  assert.equal(duringRestart.campusReady, false);
  const reboot = await hub(target.port);
  await host.campus(c => c.ready);
  const back = await open(reboot, { resume });
  assert.equal(back.hi.status, 'seat');
  const restored = await back.next('room');
  assert.equal(restored.me, seats[0].me);
  assert.notEqual(restored.seat, resume.seat);
  assert.equal((await back.next('go')).game, game);
  assert.equal((await back.next('s')).held, true);
  host.send({ t: 'hold', classId, value: false });
  await back.next('s', m => !m.held);
  host.send({ t: 'stopall', classId });
  await back.next('room', m => m.r.state === 'lobby');
  host.send({ t: 'resetClass', classId });
  assert.equal((await back.next('closed')).uid, uid);
  assert.equal((await open(reboot, { resume: { ...resume, seat: restored.seat } })).hi.status, 'lost');
});

test('校內實連｜老師重開沿用配對，最後一個主控登出才下線，另一台不可搶用', async t => {
  const { file, hub, school, login, pair, open, key } = setup(t);
  const target = await hub(), s = await school();
  const host = await login(s);
  await pair(host, target);
  const second = await login(s);
  const outsider = await school({ campusFile: null });
  const other = await login(outsider);
  other.send({ t: 'campusPair', origin: target.base, key });
  assert.equal((await other.campus(c => /另一台/.test(c.error))).ready, false);
  await host.close();
  assert.equal((await s.board()).teacher, true);
  const pupil = await open(target, { name: '球員' });
  await second.close();
  await pupil.closed();
  assert.deepEqual(await target.status(), offline);
  const locked = await s.board();
  assert.equal(locked.teacher, false);
  assert.equal(locked.campusUrl, target.base + '/');
  assert.equal(locked.campusReady, false);
  await s.close();
  assert.ok(fs.existsSync(file));
  const restart = await school();
  assert.deepEqual(await target.status(), offline);
  assert.equal((await restart.board()).campusUrl, target.base + '/');
  assert.equal((await restart.board()).campusReady, false);
  const rejoin = await login(restart);
  assert.equal(rejoin.hi.campus.state, 'idle');
  await rejoin.campus(c => c.ready);
  const next = await open(target, { name: '球員' });
  assert.equal(next.hi.teacher, true);
  await restart.close();
  await next.closed();
  assert.deepEqual(await target.status(), offline);
  await pair(other, target);
  assert.deepEqual(await target.status(), online);
});

test('校內實連｜用電腦名稱配對時保留完整入口，學生透過同站連線', async t => {
  const { hub, school, login, pair, open } = setup(t);
  const target = await hub(), s = await school();
  const dns = { base: 'http://localhost:' + target.port };
  const host = await login(s);
  await pair(host, dns);
  assert.equal((await s.board()).campusUrl, dns.base + '/');
  const child = await open(dns, { name: '小安' });
  assert.equal(child.hi.teacher, true);
  assert.equal(child.hi.host, false);
  const mismatch = new WebSocket(target.base.replace('http:', 'ws:'), { origin: dns.base });
  const [err] = await once(mismatch, 'error', { signal: AbortSignal.timeout(4000) });
  assert.match(err.message, /Unexpected server response: 40[13]/);
  assert.deepEqual(await target.status(), online);
  await host.close();
  await child.closed();
  assert.deepEqual(await target.status(), offline);
});

test('校內實連｜配對檔損壞時不自動覆蓋，無法存檔時撤銷上線', async t => {
  const { file, key, hub, school, login } = setup(t);
  const target = await hub();
  fs.writeFileSync(file, '舊設定', { mode: 0o600 });
  const s = await school(), host = await login(s);
  assert.equal(host.hi.campus.state, 'file');
  assert.equal(fs.readFileSync(file, 'utf8'), '舊設定');
  assert.deepEqual(await target.status(), offline);
  await s.close();
  const unwritable = await school({ campusFile: path.join(file, '子檔案') });
  const teacher = await login(unwritable);
  teacher.send({ t: 'campusPair', origin: target.base, key });
  assert.equal((await teacher.campus(c => /檔案/.test(c.error))).ready, false);
  assert.deepEqual(await target.status(), offline);
  assert.equal(fs.readFileSync(file, 'utf8'), '舊設定');
});

test('校內實連｜改配另一個入口後原連線中止，新入口復位，保留時間過後釋放姓名及座位', async t => {
  const { file, hub, school, login, pair, open } = setup(t);
  const first = await hub(), second = await hub(), s = await school({ keepMs: 1800 });
  const host = await login(s);
  await pair(host, first);
  const name = '小青';
  host.send({ t: 'prepare', count: 1, roster: [name], assignment: 'manual' });
  const { classId } = await host.next('rooms', m => m.classroom);
  const player = await open(first, { name });
  player.send({ t: 'quickjoin', classId, name });
  const { r, seat, me } = await player.next('room');
  player.send({ t: 'ready', value: true });
  await host.next('rooms', m => m.l[0].slots[me].ready);
  await pair(host, second);
  await player.closed();
  assert.deepEqual(await first.status(), offline);
  assert.deepEqual(await second.status(), online);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).origin, second.base);
  await host.next('rooms', m => m.l[0].slots[me].off);
  const resume = { id: r.id, uid: r.uid, seat };
  const restored = await open(second, { resume });
  assert.equal(restored.hi.status, 'seat');
  const renewal = await restored.next('room');
  assert.equal(renewal.me, me);
  assert.equal(renewal.r.slots[me].n, name);
  restored.send({ t: 'ready', value: true });
  await restored.next('room', m => m.r.slots[me].ready);
  await restored.close();
  await host.next('rooms', m => m.l[0].slots[me].off);
  await host.next('rooms', m => !m.l[0].slots[me]);
  const expired = await open(second, { resume: { ...resume, seat: renewal.seat } });
  assert.equal(expired.hi.status, 'lost');
  expired.send({ t: 'join', id: r.id, slot: me, name, classId });
  assert.equal((await expired.next('room')).r.slots[me].n, name);
});

// 讓入口先收到 HTTP 通知並完成登記，只延後一次回應，模擬老師恰好在等待途中登出。
function delayReply(target) {
  let release;
  function intercept(req, res) {
    if (req.url !== '/api/pulse') return;
    target.srv.off('request', intercept);
    const end = res.end.bind(res);
    res.end = (...args) => { release = () => end(...args); return res; };
  }
  target.srv.prependListener('request', intercept);
  return until(() => release, '等待老師上線通知');
}

test('校內實連｜網卡變更立即更新，最後一位主控在等候回覆時登出也會下線', async t => {
  const { hub, school, login, pair } = setup(t);
  const target = await hub();
  let address = '192.168.7.10';
  const s = await school({ networkEveryMs: 25,
    networkInterfaces: () => ({ lan: [{ address, family: 'IPv4', internal: false }] }) });
  const host = await login(s);
  await pair(host, target);
  const incoming = delayReply(target);
  address = '192.168.7.99';
  const release = await incoming;
  assert.deepEqual(s.addresses, [address]);
  assert.deepEqual(await target.status(), online);
  await host.close();
  await until(async () => !(await s.board()).teacher, '主控已登出');
  release();
  await until(async () => !(await target.status()).online, '補送最後一次下線通知');
});

test('校內實連｜首次配對等待回覆時停止老師機，入口也不會留下在線紀錄', async t => {
  const { file, hub, school, login, key } = setup(t);
  const target = await hub(), s = await school(), host = await login(s);
  const incoming = delayReply(target);
  host.send({ t: 'campusPair', origin: target.base, key });
  const release = await incoming;
  assert.deepEqual(await target.status(), online);
  const closing = s.close();
  await host.closed();
  release();
  await closing;
  await until(async () => !(await target.status()).online, '中止配對後入口下線');
  assert.equal(fs.existsSync(file), false);
});

test('校內實連｜同一老師換連接埠會斷開舊連線，失效或未證明身分的端點收不到學生資料', async t => {
  const { key, hub, open } = setup(t);
  let now = Date.now(), seq = 0;
  const session = 'b'.repeat(32);
  const target = await hub(0, { now: () => now });
  async function endpoint(label, trusted) {
    const srv = http.createServer();
    const ws = new WebSocketServer({ server: srv, path: '/campus' });
    const received = [];
    ws.on('headers', (headers, req) => {
      if (trusted) headers.push('X-Class-Proof: ' + classroomProof(key, session, req.headers['x-class-request']));
    });
    ws.on('connection', client => client.on('message', msg => {
      received.push(JSON.parse(msg));
      client.send(JSON.stringify({ t: 'hi', label }));
    }));
    t.after(() => {
      for (const client of ws.clients) client.terminate();
      ws.close();
      srv.close();
    });
    const { base } = await listen({ srv });
    const announce = async () => {
      const m = signPulse(key, { session, seq: ++seq, at: now, url: base + '/student', online: true });
      const res = await fetch(target.base + '/api/pulse', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
      assert.deepEqual(await res.json(), { ok: true });
    };
    return { received, announce };
  }
  const a = await endpoint('原教室', true), b = await endpoint('新教室', true), stale = await endpoint('已更換主機', false);
  await a.announce();
  const first = await open(target, { name: '小燕' });
  assert.equal(first.hi.label, '原教室');
  await stale.announce();
  await first.closed();
  const blocked = await open(target, { name: '小兔' }, null);
  await blocked.closed();
  assert.equal(stale.received.length, 0);
  await b.announce();
  const next = await open(target, { name: '小河' });
  assert.equal(next.hi.label, '新教室');
  assert.deepEqual(a.received.map(m => m.name), ['小燕']);
  assert.deepEqual(b.received.map(m => m.name), ['小河']);
  now += LEASE_MS;
  assert.deepEqual(await target.status(), offline);
  await next.closed();
});
