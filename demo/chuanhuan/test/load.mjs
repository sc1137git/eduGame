// 從建置好的發行版啟動，僅使用本機的臨時連接埠。
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';
import { createClassroom } from '../dist/server.mjs';

const server = createClassroom(), clients = [], gaps = [];
let bytes = 0, timer;
async function until(predicate) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return;
    await wait(25);
  }
  assert.fail('等待房間狀態逾時');
}

try {
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  const addr = '127.0.0.1:' + server.srv.address().port;
  for (let i = 0; i < 30; i++) {
    const ws = new WebSocket('ws://' + addr, { origin: 'http://' + addr });
    const c = { ws, seq: 0, send(m) { ws.send(JSON.stringify(m)); } };
    clients.push(c);
    ws.on('message', data => {
      bytes += data.length;
      const m = JSON.parse(data);
      if (m.t === 'room') {
        if (m.seat && m.seat !== c.room?.seat) c.send({ t: 'confirmSeat', seat: m.seat });
        c.room = m;
      }
      if (m.t === 's') {
        const t = performance.now();
        if (c.last) gaps.push(t - c.last);
        c.last = t;
        c.snap = m;
      }
    });
    await once(ws, 'open');
    c.send({ t: 'hello', name: '生' + i });
    if (i % 6 === 0) c.send({ t: 'create', opt: { mode: i % 12 ? 'standard' : 'attack', minutes: 1 } });
  }
  await until(() => clients.every((c, i) => i % 6 || c.room));
  clients.forEach((c, i) => {
    if (i % 6) c.send({ t: 'join', id: clients[i - i % 6].room.r.id });
  });
  await until(() => clients.every(c => c.room?.me >= 0 && c.room.r.slots.every(Boolean)));
  console.log('rooms filled', new Set(clients.map(c => c.room.r.id)).size, 'players', clients.length);
  clients.forEach((c, i) => { if (i % 6 === 0) c.send({ t: 'start' }); });
  await until(() => clients.every(c => c.snap));
  clients[3].ws.send('{bad'); clients[4].ws.send('null');
  clients[5].send({ t: 'i', game: clients[5].snap.game, q: 1, i: { t: 'x', y: 1e99, p: null } });
  clients[7].send({ t: 'startall' });
  clients[8].send({ t: 'opt', opt: { mode: '__proto__' } });
  bytes = 0;
  const t0 = performance.now();
  timer = setInterval(() => {
    clients.forEach((c, i) => {
      c.seq++;
      c.send({ t: 'i', game: c.snap.game, q: c.seq,
        i: { t: Math.sin(c.seq / 40 + i), y: 0.3, p: 0.6, r: 0, b: c.seq % 200 < 3, g: 1 } });
    });
  }, 1000 / 60);
  await wait(12000);
  const seconds = (performance.now() - t0) / 1000;
  gaps.sort((a, b) => a - b);
  for (const c of clients) {
    assert.equal(c.ws.readyState, WebSocket.OPEN);
    assert.equal(c.snap.p, 'play');
    assert.ok(c.snap.a > 0 && c.seq - c.snap.a < 60);
    assert.ok(c.snap.d.flat().every(Number.isFinite));
  }
  console.log('KB/s total', Math.round(bytes / seconds / 1024), 'gap median', gaps[gaps.length >> 1].toFixed(1),
    'p99', gaps[Math.floor(gaps.length * 0.99)].toFixed(1), 'ack lag', Math.max(...clients.map(c => c.seq - c.snap.a)));
} finally {
  clearInterval(timer);
  for (const c of clients) c.ws.terminate();
  await server.close();
}
