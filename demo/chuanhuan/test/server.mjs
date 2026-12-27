import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';
import { createClassroom, cleanOpt } from '../src/server.mjs';
import { Room } from '../src/room.mjs';
import { DT, DEFAULTS } from '../src/sim.js';

async function setup(t, limits) {
  const server = createClassroom({ html: 'test', ...limits });
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  const addr = '127.0.0.1:' + server.srv.address().port;
  const origin = 'http://' + addr;
  const clients = [];
  t.after(async () => {
    clients.forEach(c => c.ws.terminate());
    await server.close();
  });
  async function connect(name, extra = {}, confirm = true) {
    const ws = new WebSocket('ws://' + addr, { origin });
    const c = { ws, messages: [],
      send(m) { ws.send(JSON.stringify(m)); },
      async next(type, check = () => true) {
        for (let i = 0; i < 200; i++) {
          const at = this.messages.findIndex(m => m.t === type && check(m));
          if (at !== -1) return this.messages.splice(at, 1)[0];
          await wait(10);
        }
        assert.fail(name + ' 沒收到 ' + type);
      },
      async close() { ws.close(); await once(ws, 'close'); },
    };
    clients.push(c);
    ws.on('message', d => {
      const m = JSON.parse(d);
      if (confirm && m.t === 'room' && m.seat && m.seat !== c.seat && ws.readyState === 1) {
        c.seat = m.seat;
        c.send({ t: 'confirmSeat', seat: m.seat });
      }
      c.messages.push(m);
    });
    await once(ws, 'open');
    c.send({ t: 'hello', name, ...extra });
    return c;
  }
  return { connect, code: server.code, origin, addr };
}

const resume = m => ({ id: m.r.id, uid: m.r.uid, seat: m.seat, watch: m.me === -1 });

test('房間只接受連線模式與數值白名單', () => {
  for (const mode of ['atk', 'def', 'free', '__proto__', null, {}, []]) {
    assert.deepEqual(cleanOpt({ mode, minutes: {}, ai: -1 }), DEFAULTS);
  }
  assert.deepEqual(cleanOpt(null), DEFAULTS);
  assert.deepEqual(cleanOpt({ timed: true }), DEFAULTS);
  assert.deepEqual(cleanOpt({ timed: 'true' }, true), DEFAULTS);
  assert.equal(cleanOpt({ timed: true, sets: 3 }, true).timed, undefined);
  assert.equal(cleanOpt({ timed: true, sets: 1 }, true).timed, true);
  assert.equal(cleanOpt({ mode: 'standard' }).mode, 'standard');
});

test('本機老師仍需控制碼，普通玩家不能變更身分或執行老師操作', async t => {
  const { code, connect, addr } = await setup(t);
  const refused = new WebSocket('ws://' + addr, { origin: 'https://example.invalid' });
  const [reason] = await once(refused, 'error');
  assert.match(reason.message, /403|401/);
  const guest = await connect('一般玩家', { host: true });
  await guest.next('denied');
  const teacher = await connect('教師', { host: true, code });
  assert.equal((await teacher.next('hi')).host, true);
  teacher.send({ t: 'create' });
  const room = (await teacher.next('rooms', m => m.l.length)).l[0];
  const c = await connect('玩家');
  assert.equal((await c.next('hi')).host, false);
  c.send({ t: 'hello', host: true, code });
  c.send({ t: 'close', id: room.id });
  c.send({ t: 'join', id: room.id });
  const entered = await c.next('room');
  assert.equal(entered.r.id, room.id);
  assert.ok(!JSON.stringify(entered.r).includes(entered.seat));
  assert.ok(!JSON.stringify(entered.r).includes(code));
  teacher.send({ t: 'close', id: room.id });
  assert.equal((await c.next('closed')).uid, room.uid);
});

test('等待室換座、比賽鎖位、重連憑證與離開意圖', async t => {
  const { connect } = await setup(t);
  const a = await connect('甲');
  a.send({ t: 'create' });
  const first = await a.next('room');
  const id = first.r.id;
  const b = await connect('<i>乙</i>');
  b.send({ t: 'join', id });
  assert.equal((await b.next('room')).me, 3);
  b.send({ t: 'slot', slot: 5 });
  const moved = await b.next('room');
  assert.equal(moved.me, 5);
  assert.equal(moved.r.slots[3], 0);
  const saved = resume(moved);
  const duplicate = await connect('另一分頁', { resume: saved });
  assert.equal((await duplicate.next('hi')).status, 'busy');
  assert.equal(b.ws.readyState, WebSocket.OPEN);
  a.send({ t: 'start' });
  await b.next('go');
  const late = await connect('丙');
  late.send({ t: 'join', id });
  assert.match((await late.next('msg')).m, /觀戰/);
  b.send({ t: 'slot', slot: 1 });
  b.send({ t: 'join', id });
  assert.deepEqual((await b.next('s')).h, [1, 0, 0, 0, 0, 1]);
  await b.close();
  await a.next('room', m => m.r.slots[5]?.off === 1);
  const again = await connect('乙', { resume: saved });
  assert.equal((await again.next('hi')).status, 'seat');
  const restored = await again.next('room');
  assert.notEqual(saved.seat, restored.seat);
  assert.equal(restored.me, 5);
  assert.equal(restored.r.names[5], '<i>乙</i>');
  await again.next('go');
  assert.equal((await again.next('s')).h[5], 1);
  await again.close();
  await a.next('room', m => m.r.slots[5]?.off === 1);
  const stale = await connect('舊視窗', { resume: saved });
  assert.equal((await stale.next('hi')).status, 'lost');
  const leave = await connect('乙', { resume: { ...resume(restored), leave: true } });
  assert.equal((await leave.next('hi')).status, 'left');
  await a.next('room', m => m.r.state === 'play' && !m.r.slots[5]);
  await a.next('s', m => m.h[5] === 0);
});

test('過期座位不能恢復，觀戰重連與比賽停止可返回列表', async t => {
  const { connect } = await setup(t, { keepMs: 80 });
  const a = await connect('甲');
  a.send({ t: 'create' });
  const { r } = await a.next('room');
  const b = await connect('乙');
  b.send({ t: 'join', id: r.id });
  const seat = resume(await b.next('room'));
  a.send({ t: 'start' });
  await b.next('go');
  await b.close();
  await a.next('room', m => m.r.slots[3]?.off === 1);
  await wait(130);
  const lost = await connect('乙', { resume: seat });
  assert.equal((await lost.next('hi')).status, 'lost');
  lost.send({ t: 'watch', id: r.id });
  const ticket = resume(await lost.next('room'));
  await lost.next('s');
  await lost.close();
  const watch = await connect('觀眾', { resume: ticket });
  assert.equal((await watch.next('hi')).status, 'watch');
  assert.equal((await watch.next('room')).me, -1);
  await watch.next('s');
  a.send({ t: 'stop' });
  await watch.next('watchEnd');
  await watch.next('rooms', m => m.l[0].state === 'lobby');
  await a.next('room', m => m.r.state === 'lobby' && !m.r.slots[3]);
  watch.send({ t: 'join', id: r.id });
  assert.equal((await watch.next('room')).me, 3);
});

function fake(name) {
  return { name, messages: [], send(m) { this.messages.push(typeof m === 'string' ? JSON.parse(m) : m); } };
}

test('過期操作回中立，換場後不沿用舊序號或輸入', () => {
  const r = new Room(1, '操控', DEFAULTS, false, () => {});
  const c = fake('甲');
  r.take(c, 0);
  r.start();
  r.sim.phase = 'play';
  const input = { t: 'i', game: r.game, q: 1, i: { t: 1 } };
  r.input(c, input, 1000);
  r.step(1010);
  assert.equal(r.sim.inputs[0].t, 1);
  r.step(1260);
  assert.equal(r.sim.inputs[0].t, 0);
  r.input(c, { ...input, q: 2 }, 1300);
  r.input(c, { t: 'neutral', game: r.game, q: 3 }, 1301);
  r.step(1310);
  assert.equal(r.sim.inputs[0].t, 0);
  r.stop();
  r.start();
  r.input(c, { ...input, q: 4 }, 1320);
  assert.equal(c.q.length, 0);
  assert.equal(c.ack, 0);
});

test('交接分開計分，奇數幀也發終場，晚到的觀眾取得相同結果', () => {
  const r = new Room(1, '統計', DEFAULTS, false, () => {});
  const a = fake('甲'), b = fake('乙');
  r.take(a, 0); r.take(b, 3);
  r.start();
  const s = r.sim;
  s.phase = 'play';
  s.goalBy(s.drones[0]);
  r.detach(a, true);
  s.stats[0].s++;
  const returned = fake('甲');
  r.restore(returned, 0);
  s.stats[0].k++;
  s.time = DT;
  r.step();
  const terminal = b.messages.filter(m => m.t === 's');
  assert.equal(terminal.length, 1);
  const final = terminal[0];
  assert.equal(final.p, 'end');
  assert.equal(final.k, 1);
  assert.deepEqual(final.rows.filter(row => row.i === 0).map(row => [row.n, row.g, row.s, row.k]),
    [['甲', 1, 0, 1], ['小隼', 0, 1, 0]]);
  for (let i = 0; i < 100; i++) r.step();
  assert.equal(b.messages.filter(m => m.t === 's').length, 1);
  r.detach(returned);
  const spectator = fake('觀眾');
  r.watch(spectator);
  const last = spectator.messages.at(-1);
  assert.deepEqual(last.e, []);
  assert.deepEqual(last.rows, final.rows);
  assert.equal(last.p, 'end');
});

test('入座確認｜首次回覆遺失不留空席，重連回覆遺失可用舊憑證再試', async t => {
  const { connect } = await setup(t);
  const owner = await connect('房主');
  owner.send({ t: 'create' });
  const { r } = await owner.next('room');
  const first = await connect('未確認', {}, false);
  first.send({ t: 'join', id: r.id });
  await first.next('room');
  await owner.next('room', m => m.r.slots[3]);
  await first.close();
  await owner.next('room', m => !m.r.slots[3]);
  const b = await connect('乙');
  b.send({ t: 'join', id: r.id });
  const ticket = resume(await b.next('room'));
  await b.close();
  await owner.next('room', m => m.r.slots[3]?.off === 1);
  const lost = await connect('網路中斷', { resume: ticket }, false);
  assert.equal((await lost.next('hi')).status, 'seat');
  await lost.next('room');
  await lost.close();
  await owner.next('room', m => m.r.slots[3]?.off === 1);
  const ok = await connect('再試', { resume: ticket });
  assert.equal((await ok.next('hi')).status, 'seat');
  assert.equal((await ok.next('room')).me, 3);
  await ok.close();
  await owner.next('room', m => m.r.slots[3]?.off === 1);
  const expired = await connect('舊憑證', { resume: ticket });
  assert.equal((await expired.next('hi')).status, 'lost');
});

test('結算｜只復位原場原席參賽者，晚到觀眾看到原來的規則與姓名', () => {
  const r = new Room(1, '結算', { ...DEFAULTS, mode: 'standard', sets: 3 }, false, () => {});
  const a = fake('甲'), b = fake('乙');
  r.take(a, 0); r.take(b, 3);
  r.start();
  const game = r.game, s = r.sim;
  s.phase = 'play'; s.time = DT; s.score = [4, 2]; s.setNo = 3; s.sets = [1, 1];
  r.step();
  assert.equal(r.state, 'end');
  r.opt = { ...DEFAULTS };
  r.detach(a, true);
  const original = fake('甲');
  r.restore(original, 0);
  assert.equal(original.messages.at(-1).p, 'end');
  r.detach(original);
  const c = fake('丙');
  r.take(c, 0);
  r.detach(c, true);
  const newPlayer = fake('丙');
  r.restore(newPlayer, 0);
  assert.deepEqual(newPlayer.messages.map(m => m.t), ['room']);
  r.take(b, 4);
  r.detach(b, true);
  const moved = fake('乙');
  r.restore(moved, 4);
  assert.deepEqual(moved.messages.map(m => m.t), ['room']);
  const spectator = fake('觀眾');
  assert.ok(r.watch(spectator));
  const [info, go, final] = spectator.messages;
  assert.equal(info.r.opt.mode, 'attack');
  assert.equal(go.game, game);
  assert.equal(go.opt.mode, 'standard');
  assert.equal(go.opt.sets, 3);
  assert.equal(go.names[0], '甲');
  assert.deepEqual(final.st, [2, 1]);
  assert.equal(final.w, 0);
});

test('播報與列表｜進球即刷新比分，跨幀交接不改寫操作者', () => {
  let updates = 0;
  const r = new Room(1, '播報', DEFAULTS, false, () => updates++);
  const a = fake('甲'), b = fake('乙');
  r.take(a, 0); r.take(b, 3);
  r.start();
  const s = r.sim;
  s.phase = 'play';
  Object.assign(s.drones[0], { x: 0, y: s.cfg.ring.y, z: -s.cfg.ring.z + 0.15, vz: -3 });
  s.prev[0] = s.drones[0].z;
  s.tick = 1;
  updates = 0;
  for (let i = 0; i < 6; i++) r.step();
  assert.equal(updates, 1);
  assert.deepEqual(r.info().score, [1, 0]);
  r.detach(a, true);
  const info = r.info();
  assert.equal(info.slots[0].n, '甲');
  assert.equal(info.names[0], '小隼');
  r.step();
  const saved = b.messages.at(-1).e.find(e => e.k === 'goal');
  assert.equal(saved.name, '甲');
  s.ev('save', { id: 0 });
  r.step();
  r.restore(fake('甲'), 0);
  r.step();
  assert.equal(b.messages.at(-1).e.find(e => e.k === 'save').name, '小隼');
});

test('格式錯誤訊息與頻率限制不會干擾其他連線', async t => {
  const { connect } = await setup(t);
  const a = await connect('甲'), b = await connect('乙');
  await a.next('hi'); await b.next('hi');
  for (const x of ['{', 'null', 'true', '[]', '{}']) a.ws.send(x);
  const close = once(a.ws, 'close');
  for (let i = 0; i < 15; i++) a.send({ t: 'name', name: 1 });
  assert.equal((await close)[0], 1008);
  b.send({ t: 'create', name: '<b>房間</b>&', opt: { mode: 'atk' } });
  const { r } = await b.next('room');
  assert.equal(r.opt.mode, 'attack');
  assert.equal(r.name, '<b>房間</b>&');
});

test('防守員斷線後才確認阻擋，保留原操作者的播報與統計', () => {
  const r = new Room(1, '交接', { ...DEFAULTS, mode: 'standard' }, false, () => {});
  const keeper = fake('守門員'), shooter = fake('前鋒');
  r.take(keeper, 4);
  r.take(shooter, 0);
  r.start();
  const s = r.sim;
  Object.assign(s, { phase: 'play', tick: 31 });
  s.blocks[0] = { by: 4, player: true, tick: 1 };
  r.detach(keeper, true);
  r.step();
  const saved = shooter.messages.at(-1).e.find(e => e.k === 'save');
  assert.equal(saved.name, '守門員');
  assert.equal('player' in saved, false);
  assert.equal(s.stats[4].s, 1);
  r.restore(fake('守門員'), 4);
  assert.equal(r.rows[8].s, 1);
  assert.equal(r.rows[9].s, 0);
});
