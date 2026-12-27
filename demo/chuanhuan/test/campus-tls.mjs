// 入口和老師機只監聽本機隨機埠。測試憑證只在暫存資料夾存留，不變更系統信任庫。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once, on } from 'node:events';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createCampusHub } from '../src/campus-hub.mjs';
import { newPairKey } from '../src/campus-protocol.mjs';
import { createClassroom } from '../src/server.mjs';

function certificates(dir) {
  const openssl = (...args) => {
    const result = spawnSync('openssl', args, { cwd: dir, stdio: 'ignore', timeout: 15000 });
    assert.equal(result.status, 0, '無法產生本機短期測試憑證，請確認 OpenSSL 支援 req 與 x509');
  };
  fs.writeFileSync(path.join(dir, 'local.cnf'), [
    '[req]', 'distinguished_name=subject', '[subject]',
    '[ca]', 'basicConstraints=critical,CA:TRUE', 'keyUsage=critical,keyCertSign,cRLSign',
    '[server]', 'basicConstraints=critical,CA:FALSE', 'extendedKeyUsage=serverAuth',
    'subjectAltName=DNS:localhost', 'keyUsage=critical,digitalSignature,keyEncipherment',
  ].join('\n'));
  const req = ['req', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-config', 'local.cnf'];
  openssl(...req, '-x509', '-days', '1', '-extensions', 'ca', '-subj', '/CN=Temporary local CA',
    '-keyout', 'ca.key', '-out', 'ca.crt');
  openssl(...req, '-subj', '/CN=localhost', '-keyout', 'server.key', '-out', 'server.csr');
  openssl('x509', '-req', '-sha256', '-in', 'server.csr', '-CA', 'ca.crt', '-CAkey', 'ca.key',
    '-set_serial', '2', '-days', '1', '-extfile', 'local.cnf', '-extensions', 'server', '-out', 'server.crt');
}

async function listen({ srv }) {
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  return srv.address().port;
}

function get(url, origin) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { family: 4, agent: false, signal: AbortSignal.timeout(5000),
      headers: origin ? { Origin: origin } : {} }, res => {
      const data = [];
      res.on('error', reject);
      res.on('data', chunk => data.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(data).toString('utf8') }));
    });
    req.on('error', reject);
  });
}

async function connect(origin, greeting) {
  const ws = new WebSocket(origin.replace(/^http/, 'ws'), { origin, family: 4, handshakeTimeout: 4000 });
  const messages = on(ws, 'message', { signal: AbortSignal.timeout(10000) });
  const next = async (type, predicate = () => true) => {
    for (;;) {
      const { value } = await messages.next();
      const m = JSON.parse(value[0]);
      if (m.t === type && predicate(m)) return m;
    }
  };
  const send = m => ws.send(JSON.stringify(m));
  await once(ws, 'open');
  send({ t: 'hello', ...greeting });
  const hi = await next('hi');
  return { send, next, hi, ws };
}

async function probe(dir, trusted) {
  const tls = { key: fs.readFileSync(path.join(dir, 'server.key')), cert: fs.readFileSync(path.join(dir, 'server.crt')),
    minVersion: 'TLSv1.2' };
  const key = newPairKey();
  const hub = createCampusHub({ html: '等老師', gameHtml: '學生球場', tls, key });
  const campusFile = path.join(dir, 'teacher.json');
  const create = () => createClassroom({ html: '教室', teacherHtml: '研習', controlsHtml: '手把', boardHtml: '計分', campusFile });
  const login = async s => connect('http://127.0.0.1:' + await listen(s), { host: true, code: s.code });
  let school = create(), pulses = 0, serverName;
  hub.srv.on('request', req => {
    if (req.url === '/api/pulse') { pulses++; serverName = req.socket.servername; }
  });
  try {
    const port = await listen(hub);
    const base = 'https://localhost:' + port;
    const host = await login(school);
    assert.equal(host.hi.host, true);
    const wrong = trusted ? 'https://127.0.0.1:' + port : base;
    host.send({ t: 'campusPair', origin: wrong, key });
    const failure = (await host.next('campus', m => !m.campus.busy && !!m.campus.error)).campus;
    assert.equal(failure.ready, false);
    assert.match(failure.error, /憑證.*網管.*信任/);
    assert.equal(pulses, 0);
    assert.equal(fs.existsSync(campusFile), false);
    if (!trusted) {
      await assert.rejects(get(base + '/'), /certificate|issuer|verify/i);
      const refused = new WebSocket(base.replace(/^https/, 'wss'), { origin: base, family: 4, handshakeTimeout: 4000 });
      await assert.rejects(once(refused, 'open'), /certificate|issuer|verify/i);
      // 原本存好的配對遇上憑證不受信任時，主控還能提示問題，但不能誤報在線。
      await school.close();
      fs.writeFileSync(campusFile, JSON.stringify({ origin: base, key }), { mode: 0o600 });
      school = create();
      const again = await login(school);
      const { campus } = await again.next('campus', m => m.campus.state !== 'pending');
      assert.equal(campus.state, 'cert');
      assert.match(campus.note, /憑證.*網管.*信任/);
      assert.equal(campus.ready, false);
      assert.equal(pulses, 0);
      return;
    }
    const status = async () => JSON.parse((await get(base + '/api/status', base)).body);
    assert.deepEqual(await status(), { online: false, url: null });
    assert.equal((await get(base + '/student')).body, '等老師');
    host.send({ t: 'campusPair', origin: base + '/student', key });
    const ready = (await host.next('campus', m => !m.campus.busy)).campus;
    assert.ok(ready.ready);
    assert.equal(ready.origin, base + '/');
    assert.equal(serverName, 'localhost');
    assert.deepEqual(await status(), { online: true, url: '/student' });
    assert.equal((await get(base + '/student')).body, '學生球場');
    const wrongOrigin = 'http://localhost:' + port;
    assert.equal((await get(base + '/api/status', wrongOrigin)).status, 403);
    const refused = new WebSocket(base.replace(/^https/, 'wss'), { origin: wrongOrigin, family: 4, handshakeTimeout: 4000 });
    await assert.rejects(once(refused, 'open'), /Unexpected server response: 40[13]/);
    const name = '小海';
    host.send({ t: 'prepare', count: 1, roster: [name], assignment: 'random' });
    const { classId } = await host.next('rooms', m => m.classroom);
    const student = await connect(base, { name });
    assert.equal(student.hi.host, false);
    assert.equal(student.hi.teacher, true);
    assert.equal(student.hi.campus, undefined);
    student.send({ t: 'wait', name, classId });
    assert.equal((await student.next('waiting')).name, name);
    host.send({ t: 'shuffle', classId });
    const { seat, r, me } = await student.next('room');
    assert.equal(r.slots[me].n, name);
    student.send({ t: 'confirmSeat', seat });
    student.send({ t: 'ready', value: true });
    await host.next('rooms', m => m.l[0].slots[me].ready);
    host.send({ t: 'startall', classId });
    const { game } = await student.next('go');
    student.send({ t: 'i', q: 1, i: {}, game });
    await student.next('s', m => m.game === game && m.a === 1);
    const closed = once(student.ws, 'close');
    student.ws.close();
    await closed;
    await host.next('rooms', m => m.l[0].slots[me].off);
    const restored = await connect(base, { resume: { id: r.id, uid: r.uid, seat } });
    assert.equal(restored.hi.status, 'seat');
    assert.equal((await restored.next('room')).me, me);
    assert.equal((await restored.next('go')).game, game);
    const disconnected = once(restored.ws, 'close');
    host.ws.close();
    await disconnected;
    assert.deepEqual(await status(), { online: false, url: null });
    assert.ok(pulses >= 2);
  } finally {
    await school.close();
    await hub.close();
  }
}

// Node 只在啟動時讀取 NODE_EXTRA_CA_CERTS。兩種情境各用獨立程序，避免污染其他測試。
if (process.argv[2] === '--campus-tls-probe') {
  await probe(process.argv[3], process.argv[4] === 'trusted');
} else {
  test('校內原生 HTTPS 與 WSS', async t => {
    const check = spawnSync('openssl', ['version'], { stdio: 'ignore' });
    if (check.error?.code === 'ENOENT') return t.skip('未安裝 OpenSSL，無法產生短期本機憑證');
    assert.equal(check.status, 0);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), '穿環 TLS '));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    certificates(dir);
    for (const trusted of [false, true]) {
      await t.test(trusted ? '校方 CA 受信任後可配對、排隊、分隊及開賽，拒絕網域不符' : '未信任校方 CA 時說明問題並停止配對', () => {
        const env = { ...process.env };
        delete env.NODE_TEST_CONTEXT;
        delete env.NODE_TLS_REJECT_UNAUTHORIZED;
        delete env.NODE_EXTRA_CA_CERTS;
        if (trusted) env.NODE_EXTRA_CA_CERTS = path.join(dir, 'ca.crt');
        const file = path.join(dir, 'teacher.json');
        if (fs.existsSync(file)) fs.unlinkSync(file);
        const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--campus-tls-probe', dir,
          trusted ? 'trusted' : 'untrusted'], { env, timeout: 20000, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr || 'HTTPS 測試程序未正常結束');
      });
    }
  });
}
