import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import os from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';
import { actionScope } from '../src/class-actions.js';
import { Classroom } from '../src/classroom.mjs';
import { createClassroom } from '../src/server.mjs';
import { DEFAULTS, DT } from '../src/sim.js';

async function setup(t) {
  const server = createClassroom({ html: 'game', teacherHtml: 'lesson', boardHtml: 'board' });
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  const addr = '127.0.0.1:' + server.srv.address().port, origin = 'http://' + addr;
  const board = async () => (await fetch(origin + '/api/scoreboard')).json();
  t.after(() => server.close());
  async function connect(name, extra = {}) {
    const ws = new WebSocket('ws://' + addr, { origin });
    const messages = [];
    const send = m => ws.send(JSON.stringify(m));
    async function next(type, check = () => true) {
      const signal = AbortSignal.timeout(3000);
      for (;;) {
        const i = messages.findIndex(m => m.t === type && check(m));
        if (i >= 0) return messages.splice(i, 1)[0];
        await once(ws, 'message', { signal });
      }
    }
    let seat;
    ws.on('message', data => {
      const m = JSON.parse(data);
      if (m.t === 'room' && m.seat && seat !== m.seat && ws.readyState === WebSocket.OPEN) {
        seat = m.seat;
        send({ t: 'confirmSeat', seat });
      }
      messages.push(m);
    });
    await once(ws, 'open');
    send({ t: 'hello', name, ...extra });
    const hi = await next('hi');
    return { ws, messages, send, next, hi };
  }
  const teacher = await connect('教師', { host: true, code: server.code });
  return { teacher, connect, origin, board, code: server.code };
}

const ticket = m => ({ id: m.r.id, uid: m.r.uid, seat: m.seat });
const fake = name => ({ name, send() {} });

test('只有已通過控制碼的主控算老師在線，最後一位老師離開時通知座位、觀眾與大廳', async t => {
  const { teacher, connect, origin, board, code } = await setup(t);
  const port = new URL(origin).port;
  const probe = (method, name = os.hostname().toUpperCase() + '.local') => new Promise((resolve, reject) => {
    const request = http.request(origin + '/teacher-online.svg?fresh=1', {
      method, headers: { Host: name + ':' + port, Origin: 'null' },
    }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', text => { body += text; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    request.on('error', reject);
    request.end();
  });
  assert.equal(teacher.hi.teacher, true);
  const first = await probe('GET');
  assert.equal(first.status, 200);
  assert.equal(first.headers['content-type'], 'image/svg+xml');
  assert.equal(first.headers['cache-control'], 'no-store');
  assert.equal(first.headers['cross-origin-resource-policy'], 'cross-origin');
  assert.match(first.body, /^<svg [^>]+\/>$/);
  assert.ok(!first.body.includes(code));
  assert.equal((await probe('HEAD')).body, '');
  assert.equal((await probe('GET', os.hostname())).status, 200);
  assert.equal((await probe('GET', os.hostname() + '.local.example.invalid')).status, 403);
  const second = await connect('第二位老師', { host: true, code });
  teacher.send({ t: 'prepare', count: 1 });
  await teacher.next('rooms', m => m.classroom);
  const seated = await connect('甲'), viewer = await connect('乙'), lobby = await connect('丙');
  seated.send({ t: 'quickjoin' });
  await seated.next('room');
  teacher.send({ t: 'startall' });
  await seated.next('go');
  viewer.send({ t: 'watch', id: 1 });
  await viewer.next('go');
  teacher.ws.close();
  await once(teacher.ws, 'close');
  assert.equal((await board()).teacher, true);
  second.ws.close();
  await Promise.all([seated, viewer, lobby].map(c => c.next('rooms', m => !m.teacher)));
  assert.equal((await board()).teacher, false);
  for (const method of ['GET', 'HEAD']) {
    const absent = await probe(method);
    assert.equal(absent.status, 404);
    assert.equal(absent.headers['cache-control'], 'no-store');
    assert.equal(absent.body, '');
  }
  const locked = new WebSocket(origin.replace('http:', 'ws:'), { origin });
  await once(locked, 'open');
  locked.send(JSON.stringify({ t: 'hello', host: true, code: 'wrong' }));
  assert.equal(JSON.parse((await once(locked, 'message'))[0]).t, 'denied');
  const guest = await connect('旁聽');
  assert.equal(guest.hi.teacher, false);
  guest.send({ t: 'wait', name: '旁聽' });
  assert.equal((await guest.next('waiting')).name, '');
  assert.match((await guest.next('msg')).m, /老師尚未上線/);
  await connect('教師', { host: true, code });
  await seated.next('rooms', m => m.teacher);
  assert.equal((await probe('GET')).status, 200);
});

test('名單先完整驗證再建立或追加，已入座、重連與已排隊的名字不能重複登記', async t => {
  const { teacher, connect, board } = await setup(t);
  const roster = ['甲同學', '乙同學', '丙同學'];
  for (const invalid of [null, '甲', [''], ['王', ' 王 '], [1], ['超過十字的姓名應完整拒絕']]) {
    teacher.send({ t: 'prepare', count: 2, roster: invalid });
    await teacher.next('msg');
  }
  teacher.send({ t: 'prepare', count: 2, roster, assignment: 'other' });
  await teacher.next('msg');
  assert.equal((await board()).rooms.length, 0);
  teacher.send({ t: 'prepare', count: 2, roster });
  const list = await teacher.next('rooms', m => m.classroom);
  assert.deepEqual(list.roster, roster);
  assert.equal(list.assignment, 'manual');
  const a = await connect('未選擇'), b = await connect('乙同學'), c = await connect('另一位');
  assert.deepEqual(a.hi.roster, roster);
  a.send({ t: 'join', id: 2 });
  assert.match((await a.next('msg')).m, /名單/);
  a.send({ t: 'join', id: 2, name: '甲同學' });
  const first = await a.next('room');
  assert.equal(first.r.slots[first.me].n, '甲同學');
  assert.equal(first.r.assignment, 'manual');
  b.send({ t: 'quickjoin', name: '甲同學' });
  assert.match((await b.next('msg')).m, /已有人/);
  b.send({ t: 'wait', name: '乙同學' });
  assert.equal((await b.next('waiting')).name, '乙同學');
  b.send({ t: 'name', name: '丙同學' });
  b.send({ t: 'wait', name: '丙同學' });
  assert.equal((await b.next('waiting')).name, '乙同學');
  assert.match((await b.next('msg')).m, /取消排隊/);
  c.send({ t: 'join', id: 1, name: '乙同學' });
  assert.match((await c.next('msg')).m, /已有人/);
  a.ws.close();
  await teacher.next('rooms', m => m.l[1]?.slots[0]?.off);
  c.send({ t: 'wait', name: '甲同學' });
  assert.equal((await c.next('waiting')).name, '');
  assert.match((await c.next('msg')).m, /已有人/);
  const back = await connect('不是原姓名', { resume: ticket(first) });
  assert.equal(back.hi.status, 'seat');
  assert.deepEqual(back.hi.waiting, ['乙同學']);
  assert.equal((await back.next('room')).r.slots[0].n, '甲同學');
  const info = await board();
  assert.equal(info.waitingCount, 1);
  assert.ok(!('roster' in info || 'waiting' in info));
  for (const n of roster) assert.ok(!JSON.stringify(info).includes(n));
  c.send({ t: 'addNames', roster: ['丁同學'] });
  c.send({ t: 'quickjoin', name: '丁同學' });
  assert.match((await c.next('msg')).m, /名單/);
  teacher.send({ t: 'addNames', roster: ['甲同學', '丁同學'] });
  await teacher.next('msg');
  teacher.send({ t: 'addNames', roster: ['丁同學'] });
  const appended = await back.next('rooms', m => m.roster.length === 4);
  assert.deepEqual(appended.roster, [...roster, '丁同學']);
  assert.equal(appended.l.length, 2);
  c.send({ t: 'quickjoin', name: '丁同學' });
  assert.equal((await c.next('room')).r.slots[0].n, '丁同學');
  teacher.send({ t: 'shuffle' });
  const assigned = await b.next('room');
  assert.equal(assigned.r.slots[assigned.me].n, '乙同學');
  assert.deepEqual((await board()).rooms.map(r => r.online), [2, 1]);
  const after = await teacher.next('rooms', m => m.l[0].slots.filter(Boolean).length === 2);
  assert.equal(after.l[1].slots[0].n, '甲同學');
});

test('隨機分隊只能由老師操作，單人也可分配，學生無法自選場地或換位，空場可獨立示範', async t => {
  const { teacher, connect, board } = await setup(t);
  const roster = ['小華', '小芳', '小林'];
  const c = await connect('小華');
  c.send({ t: 'wait', name: '小華' });
  assert.equal((await c.next('waiting')).name, '');
  await c.next('msg');
  teacher.send({ t: 'prepare', count: 2, roster, assignment: 'random' });
  const opened = await c.next('rooms', m => m.assignment === 'random');
  assert.ok(opened.l.every(r => r.assignment === 'random'));
  for (const op of ['join', 'quickjoin']) {
    c.send({ t: op, id: 1, name: '小華' });
    assert.match((await c.next('msg')).m, /隨機/);
  }
  c.send({ t: 'wait', name: '小華' });
  assert.equal((await c.next('waiting')).name, '小華');
  c.send({ t: 'shuffle' });
  c.send({ t: 'watch', id: 2 });
  assert.match((await c.next('msg')).m, /取消排隊/);
  assert.equal((await board()).waitingCount, 1);
  teacher.send({ t: 'shuffle' });
  const seated = await c.next('room');
  assert.equal(seated.r.slots[seated.me].n, '小華');
  c.send({ t: 'slot', slot: seated.me + 1 });
  assert.match((await c.next('msg')).m, /原座位/);
  c.send({ t: 'ready', value: true });
  assert.equal((await c.next('room', m => m.r.slots[m.me].ready)).me, seated.me);
  assert.equal((await board()).waitingCount, 0);
  teacher.send({ t: 'startall' });
  await c.next('go');
  const other = seated.r.id === 1 ? 2 : 1;
  assert.equal((await board()).rooms.find(r => r.id === other).state, 'lobby');
  teacher.send({ t: 'start', id: other });
  await teacher.next('rooms', m => m.l.every(r => r.state === 'play'));
  const viewer = await connect('小芳');
  viewer.send({ t: 'wait', name: '小芳' });
  assert.equal((await viewer.next('waiting')).name, '');
  assert.match((await viewer.next('msg')).m, /比賽結束/);
  viewer.send({ t: 'watch', id: other });
  assert.ok((await viewer.next('s')).h.every(x => !x));
  teacher.send({ t: 'shuffle' });
  assert.match((await teacher.next('msg')).m, /比賽結束/);
  teacher.send({ t: 'stopall' });
  await viewer.next('watchEnd');
  c.ws.close();
  await teacher.next('rooms', m => m.l.some(r => r.slots.some(s => s?.off)));
  const restored = await connect('小林', { resume: ticket(seated) });
  const back = await restored.next('room');
  assert.equal(restored.hi.assignment, 'random');
  assert.equal(back.r.assignment, 'random');
  assert.equal(back.me, seated.me);
  assert.equal(back.r.slots[back.me].n, '小華');
});

test('斷線等候者釋出名字，取消、重設與關閉最後一場會通知等候的本人', async t => {
  const { teacher, connect, board } = await setup(t);
  const prepare = { t: 'prepare', count: 1, roster: ['一號', '二號'], assignment: 'random' };
  teacher.send(prepare);
  await teacher.next('rooms', m => m.classroom);
  const a = await connect('一號'), b = await connect('二號');
  a.send({ t: 'wait', name: '一號' });
  await a.next('waiting');
  await teacher.next('rooms', m => m.waiting.length === 1);
  a.ws.close();
  await teacher.next('rooms', m => m.n === 1 && !m.waiting.length);
  for (const op of ['cancelWait', 'resetClass', 'close']) {
    b.send({ t: 'wait', name: '一號' });
    assert.equal((await b.next('waiting')).name, '一號');
    const current = await teacher.next('rooms', m => m.waiting.includes('一號'));
    if (op === 'cancelWait') b.send({ t: op });
    else teacher.send({ t: op, id: current.l[0].id });
    assert.equal((await b.next('waiting')).name, '');
    assert.equal((await board()).waitingCount, 0);
    if (op === 'cancelWait') continue;
    const cleared = await b.next('rooms', m => !m.classroom && !m.l.length);
    assert.deepEqual(cleared.roster, []);
    assert.equal(cleared.assignment, 'manual');
    if (op === 'resetClass') {
      teacher.send(prepare);
      await teacher.next('rooms', m => m.l[0]?.id !== current.l[0].id && m.classroom);
    }
  }
});

test('關閉第一場保留原班排隊資格，換班後不接受舊的排隊與入座訊息', async t => {
  const { teacher, connect, board } = await setup(t);
  assert.equal(teacher.hi.classId, '');
  const open = { t: 'prepare', count: 2, roster: ['甲'] };
  teacher.send(open);
  const first = await teacher.next('rooms', m => m.classroom);
  const { classId } = first;
  assert.ok(classId);
  const c = await connect('甲');
  assert.equal(c.hi.classId, classId);
  c.send({ t: 'wait', name: '甲', classId });
  assert.equal((await c.next('waiting')).name, '甲');
  teacher.send({ t: 'close', id: first.l[0].id });
  const remaining = await c.next('rooms', m => m.l.length === 1);
  assert.equal(remaining.classId, classId);
  assert.deepEqual(remaining.waiting, ['甲']);
  c.send({ t: 'wait', name: '甲', classId: '舊班級' });
  assert.equal((await c.next('waiting')).name, '甲');
  assert.match((await c.next('msg')).m, /班級已經變動/);
  teacher.send({ t: 'resetClass' });
  assert.equal((await c.next('waiting')).name, '');
  teacher.send(open);
  const second = await c.next('rooms', m => m.classroom && m.classId !== classId);
  assert.ok(second.classId);
  for (const op of ['join', 'quickjoin', 'wait']) {
    c.send({ t: op, id: second.l[0].id, name: '甲', classId });
    if (op === 'wait') assert.equal((await c.next('waiting')).name, '');
    assert.match((await c.next('msg')).m, /班級已經變動/);
  }
  const info = await board();
  assert.ok(!('classId' in info));
  assert.equal(info.waitingCount, 0);
  assert.ok(info.rooms.every(r => !r.online));
  c.send({ t: 'join', id: second.l[0].id, name: '甲', classId: second.classId });
  assert.equal((await c.next('room')).r.id, second.l[0].id);
});

test('另一主控換班後，原班的補名單、分隊、開賽與集合不能影響新班', async t => {
  const { teacher, connect, board, code } = await setup(t);
  const other = await connect('另一主控', { host: true, code });
  teacher.send({ t: 'prepare', count: 1, roster: ['甲'], classId: '' });
  const { classId } = await teacher.next('rooms', m => m.classroom);
  other.send({ t: 'resetClass', classId });
  other.send({ t: 'prepare', count: 1, roster: ['乙'], classId: '' });
  const current = await other.next('rooms', m => m.classroom && m.classId !== classId);
  const player = await connect('乙');
  player.send({ t: 'quickjoin', classId: current.classId });
  await player.next('room');
  const stale = async request => {
    teacher.send({ ...request, classId });
    assert.match((await teacher.next('msg')).m, /班級已經變動/);
  };
  await stale({ t: 'addNames', roster: ['丙'] });
  await stale({ t: 'create' });
  await stale({ t: 'shuffle' });
  await stale({ t: 'rotate' });
  await stale({ t: 'startall' });
  const visitor = await connect('旁聽');
  assert.deepEqual(visitor.hi.roster, ['乙']);
  assert.deepEqual((await board()).rooms.map(r => r.state), ['lobby']);
  other.send({ t: 'startall', classId: current.classId });
  await player.next('go');
  await stale({ t: 'hold', value: true });
  await stale({ t: 'stopall' });
  const active = await board();
  assert.equal(active.held, false);
  assert.equal(active.rooms[0].state, 'play');
});

test('舊主控晚到的賽制變更不會覆蓋新設定或重設學生的準備狀態', async t => {
  const { teacher, connect, board, code } = await setup(t);
  const other = await connect('老師乙', { host: true, code });
  teacher.send({ t: 'prepare', count: 5, opt: { ...DEFAULTS, mode: 'standard' } });
  const { classId, l } = await other.next('rooms', m => m.l.length === 5);
  const prior = actionScope(l, 'classOpt');
  const student = await connect('小鹿');
  student.send({ t: 'quickjoin', name: '小鹿', classId });
  await student.next('room');
  teacher.send({ t: 'classOpt', opt: { ...l[0].opt, timed: true }, scope: prior, classId });
  await student.next('room', m => m.r.opt.timed);
  student.send({ t: 'ready', value: true });
  await student.next('room', m => m.r.slots[m.me].ready);
  other.send({ t: 'classOpt', opt: DEFAULTS, scope: prior, classId });
  assert.match((await other.next('msg')).m, /場次已經變動/);
  const { rooms } = await board();
  assert.ok(rooms.every(r => r.opt.mode === 'standard' && r.opt.timed));
  assert.equal(rooms[0].ready, 1);
});

test('全部停賽後才收到另一主控的集合指令，候場仍能再次開賽', async t => {
  const { teacher, connect, board, code } = await setup(t);
  const other = await connect('另一主控', { host: true, code });
  teacher.send({ t: 'prepare', count: 1 });
  const { classId } = await teacher.next('rooms', m => m.classroom);
  const player = await connect('甲');
  player.send({ t: 'quickjoin', classId });
  await player.next('room');
  teacher.send({ t: 'startall', classId });
  const first = await player.next('go');
  other.send({ t: 'stopall', classId });
  await player.next('room', m => m.r.state === 'lobby');
  teacher.send({ t: 'hold', value: true, classId });
  teacher.send({ t: 'startall', classId });
  const second = await player.next('go');
  assert.notEqual(second.game, first.game);
  assert.equal((await board()).held, false);
  teacher.send({ t: 'hold', value: true, classId });
  await player.next('s', m => m.game === second.game && m.held);
  assert.equal((await board()).held, true);
});

test('空場的關閉指令遇到剛入座的學生，須重新確認', async t => {
  const { teacher, connect, board } = await setup(t);
  teacher.send({ t: 'prepare', count: 1 });
  const { classId, l } = await teacher.next('rooms', m => m.classroom);
  const id = l[0].id;
  const player = await connect('甲');
  player.send({ t: 'join', id, classId });
  const seated = await player.next('room');
  teacher.send({ t: 'close', id, classId, scope: actionScope(l, 'close', id) });
  assert.match((await teacher.next('msg')).m, /場次已經變動/);
  assert.equal((await board()).rooms[0].online, 1);
  teacher.send({ t: 'close', id, classId, scope: actionScope([seated.r], 'close', id) });
  assert.equal((await player.next('closed')).uid, seated.r.uid);
  assert.deepEqual((await board()).rooms, []);
});

test('主控確認期間有人排隊不得開賽，有人入座或比賽開始時取消 AI 示範', async t => {
  const { teacher, connect, board } = await setup(t);
  teacher.send({ t: 'prepare', count: 2 });
  const list = await teacher.next('rooms', m => m.classroom);
  const [a, b] = list.l;
  const demo = id => ({ t: 'start', id, demo: true, scope: actionScope(list.l, 'start', id) });
  const c = await connect('甲');
  c.send({ t: 'wait', name: '甲' });
  await c.next('waiting');
  for (const request of [demo(b.id), { t: 'start', id: a.id }, { t: 'startall' }]) {
    teacher.send(request);
    assert.match((await teacher.next('msg')).m, /等候分隊/);
  }
  teacher.send({ t: 'shuffle' });
  const seat = await c.next('room');
  assert.equal(seat.r.id, a.id);
  teacher.send(demo(b.id));
  assert.match((await teacher.next('msg')).m, /AI 示範/);
  assert.ok((await board()).rooms.every(r => r.state === 'lobby'));
  c.send({ t: 'leave', uid: seat.r.uid });
  await c.next('left');
  teacher.send(demo(b.id));
  await teacher.next('rooms', m => m.l[1]?.state === 'play');
  teacher.send(demo(a.id));
  assert.match((await teacher.next('msg')).m, /AI 示範/);
  assert.deepEqual((await board()).rooms.map(r => r.state), ['lobby', 'play']);
});

test('五場依人數及紅藍隊平衡分配，不移動保留席、已分配或剛結算的學生', () => {
  const school = new Classroom(() => {}, () => true);
  const roster = Array.from({ length: 31 }, (_, i) => (i + 1) + ' 號');
  school.prepare(5, DEFAULTS, roster);
  const players = roster.map(fake), [first] = school.rooms.values();
  assert.ok(first.take(players[0], 3));
  first.detach(players[0], true);
  const enqueue = clients => clients.forEach(c => assert.equal(school.wait(c, c.name), ''));
  enqueue(players.slice(1, 15));
  assert.equal(school.shuffle(), true);
  const initial = [...school.rooms.values()].map(r => r.slots.slice());
  let red = 0;
  for (const slots of initial) {
    assert.equal(slots.filter(Boolean).length, 3);
    const n = slots.slice(0, 3).filter(Boolean).length;
    assert.ok(n === 1 || n === 2);
    red += n;
  }
  assert.ok(red === 7 || red === 8);
  assert.equal(first.slots[3], players[0]);
  first.start();
  first.sim.phase = 'play';
  first.sim.score = [1, 0];
  first.sim.time = DT;
  first.step();
  assert.equal(first.state, 'end');
  enqueue(players.slice(15, 30));
  assert.ok(school.wait(players[30], players[30].name));
  assert.equal(school.quickJoin(players[30]), false);
  assert.equal(school.shuffle(), true);
  assert.equal(school.waiting.size, 0);
  assert.equal(school.freeSeats, 0);
  const added = [...school.rooms.values()].map(r => r.slots);
  assert.equal(new Set(added.flat()).size, 30);
  initial.forEach((slots, i) => slots.forEach((c, j) => {
    if (c) assert.equal(added[i][j], c);
  }));
  assert.equal(first.state, 'end');
  assert.equal(school.history.length, 1);
});

test('七十二人名單上限、預留排隊席和縮減場地，不允許超額', async t => {
  const { teacher, connect, board } = await setup(t);
  const roster = Array.from({ length: 72 }, (_, i) => (i + 1) + ' 號');
  teacher.send({ t: 'addNames', roster: ['額外'] });
  await teacher.next('msg');
  teacher.send({ t: 'prepare', count: 2, roster: [...roster, '額外'] });
  await teacher.next('msg');
  teacher.send({ t: 'prepare', count: 2, roster });
  await teacher.next('rooms', m => m.roster.length === 72);
  teacher.send({ t: 'addNames', roster: ['額外'] });
  await teacher.next('msg');
  const players = [];
  for (const name of roster.slice(0, 7)) {
    const c = await connect(name);
    c.send({ t: 'wait', name });
    assert.equal((await c.next('waiting')).name, name);
    players.push(c);
  }
  teacher.send({ t: 'close', id: 2 });
  assert.equal((await players[6].next('waiting')).name, '');
  assert.equal((await board()).waitingCount, 6);
  players[6].send({ t: 'join', id: 1 });
  assert.match((await players[6].next('msg')).m, /空位/);
  teacher.send({ t: 'create' });
  const opened = await teacher.next('rooms', m => m.l.some(r => r.id === 3));
  assert.deepEqual(opened.roster, roster);
  players[6].send({ t: 'join', id: 3 });
  assert.equal((await players[6].next('room')).r.id, 3);
});

test('研習頁、學生頁與計分板分流，計分資料不包含私人欄位', async t => {
  const { teacher, connect, origin, board, code } = await setup(t);
  for (const [route, html] of [['/', 'game'], ['/student', 'game'], ['/host', 'game'],
    ['/teacher', 'lesson'], ['/scoreboard?screen=1', 'board']]) {
    assert.equal(await (await fetch(origin + route)).text(), html);
  }
  const denied = await fetch(origin + '/api/scoreboard', { headers: { Origin: 'https://example.invalid' } });
  assert.equal(denied.status, 403);
  assert.deepEqual(teacher.hi.urls, [origin]);
  assert.deepEqual(await board(), {
    classroom: false, held: false, teacher: true, assignment: 'manual', waitingCount: 0,
    urls: [origin], rooms: [], history: [],
  });
  teacher.send({ t: 'create', name: '私有場名', opt: { mode: 'standard', note: '私有備註' } });
  const room = (await teacher.next('rooms', m => m.l.length)).l[0];
  const student = await connect('私人姓名');
  student.send({ t: 'join', id: room.id });
  const entered = await student.next('room');
  assert.equal(entered.r.managed, true);
  assert.equal(entered.r.owner, -1);
  // 即使是第一位加入的學生，也不能操作老師房間或全班控制。
  student.send({ t: 'opt', opt: { mode: 'attack' } });
  student.send({ t: 'start' });
  student.send({ t: 'hold', value: true });
  student.send({ t: 'rotate' });
  student.send({ t: 'resetClass' });
  student.send({ t: 'ready', value: true });
  await student.next('room', m => m.r.slots[0]?.ready);
  const info = await board();
  const [r] = info.rooms;
  assert.equal(info.held, false);
  assert.equal(r.state, 'lobby');
  assert.equal(r.opt.mode, 'standard');
  assert.deepEqual([r.online, r.ready, r.offline], [1, 1, 0]);
  for (const word of ['私人姓名', '私有場名', '私有備註', code, entered.seat, room.uid]) {
    assert.ok(!JSON.stringify(info).includes(word));
  }
  teacher.send({ t: 'start', id: room.id });
  await student.next('go');
  student.send({ t: 'stop' });
  student.send({ t: 'stopall' });
  const live = await student.next('s', m => m.k > 4);
  assert.equal(live.held, false);
  assert.equal((await board()).rooms[0].ready, 0);
});

test('班級分場有數量上限，快速加入平均入座，重按不會換位或另占座', async t => {
  const { teacher, connect, board } = await setup(t);
  const guest = await connect('學生');
  guest.send({ t: 'prepare', count: 2 });
  guest.send({ t: 'quickjoin' });
  await guest.next('msg');
  for (const count of [0, 1.5, 13, '2']) {
    teacher.send({ t: 'prepare', count });
    await teacher.next('msg');
  }
  assert.equal((await board()).rooms.length, 0);
  teacher.send({ t: 'prepare', count: 2 });
  const opened = await teacher.next('rooms', m => m.classroom);
  assert.equal(opened.l.length, 2);
  assert.ok(opened.l.every(r => r.managed && r.owner === -1));
  teacher.send({ t: 'prepare', count: 2 });
  await teacher.next('msg');
  const seats = [];
  for (const name of ['甲', '乙', '丙', '丁']) {
    const c = await connect(name);
    assert.equal(c.hi.classroom, true);
    c.send({ t: 'create' });
    await c.next('msg');
    c.send({ t: 'quickjoin' });
    const first = await c.next('room');
    seats.push([first.r.id, first.me]);
    c.send({ t: 'quickjoin' });
    c.send({ t: 'ready', value: true });
    const next = await c.next('room', m => m.r.slots[m.me].ready);
    assert.deepEqual(ticket(next), ticket(first));
    assert.equal(next.me, first.me);
  }
  assert.deepEqual(seats, [[1, 0], [2, 0], [1, 3], [2, 3]]);
  assert.deepEqual((await board()).rooms.map(r => [r.online, r.ready]), [[2, 2], [2, 2]]);
  for (const r of opened.l) teacher.send({ t: 'close', id: r.id });
  await teacher.next('rooms', m => !m.classroom && !m.l.length);
  const regular = await connect('甲');
  regular.send({ t: 'create' });
  const own = await regular.next('room');
  assert.equal(own.r.owner, own.me);
  assert.equal(own.r.managed, false);
  teacher.send({ t: 'prepare', count: 1 });
  await teacher.next('msg');
  regular.send({ t: 'start' });
  await regular.next('go');
});

test('十二場共七十二席，滿場及保留席不會重複指派，重設保留學生自建房', () => {
  const school = new Classroom(() => {});
  assert.ok(school.prepare(12, DEFAULTS));
  const seats = new Set();
  for (let i = 0; i < 72; i++) {
    const player = fake('學生' + i);
    assert.ok(school.quickJoin(player));
    seats.add(player.tok);
    if (i === 0) player.room.detach(player, true);
  }
  assert.equal(seats.size, 72);
  assert.equal(school.quickJoin(fake('等候者')), false);
  assert.equal(school.create('', DEFAULTS, true), null);
  assert.ok(school.reset());
  const own = school.create('', DEFAULTS, false);
  const host = fake('學生房主');
  own.take(host, 0);
  const managed = school.create('', DEFAULTS, true);
  const guest = fake('乙');
  assert.ok(school.quickJoin(guest));
  assert.equal(guest.room, managed);
  school.reset();
  assert.equal(guest.room, null);
  assert.equal(school.rooms.size, 1);
  assert.equal(own.owner(), host);
});

test('集合凍結賽況，保留席和觀眾能取得凍結快照，全部停止會解除集合', async t => {
  const { teacher, connect, board } = await setup(t);
  teacher.send({ t: 'prepare', count: 1 });
  await teacher.next('rooms', m => m.classroom);
  const c = await connect('甲');
  c.send({ t: 'quickjoin' });
  const seat = ticket(await c.next('room'));
  teacher.send({ t: 'startall' });
  await c.next('s');
  teacher.send({ t: 'hold', value: true });
  await c.next('room', m => m.r.held);
  const frozen = await c.next('s', m => m.held);
  const before = await board();
  assert.equal(before.held, true);
  await wait(150);
  assert.deepEqual(await board(), before);
  assert.equal(c.messages.filter(m => m.t === 's' && m.held).length, 0);
  const viewer = await connect('觀眾');
  assert.equal(viewer.hi.held, true);
  viewer.send({ t: 'watch', id: seat.id });
  await viewer.next('go');
  assert.equal((await viewer.next('s')).k, frozen.k);
  c.ws.close();
  await viewer.next('room', m => m.r.slots[0]?.off);
  assert.equal((await board()).rooms[0].offline, 1);
  const again = await connect('甲', { resume: seat });
  assert.equal(again.hi.status, 'seat');
  await again.next('go');
  const restored = await again.next('s');
  assert.deepEqual([restored.held, restored.k, restored.h[0]], [true, frozen.k, 1]);
  for (const op of ['rotate', 'resetClass', 'startall']) {
    teacher.send({ t: op });
    await teacher.next('msg');
  }
  teacher.send({ t: 'hold', value: false });
  await again.next('room', m => !m.r.held);
  await again.next('s', m => !m.held && m.k > frozen.k);
  teacher.send({ t: 'hold', value: true });
  await again.next('room', m => m.r.held);
  teacher.send({ t: 'stopall' });
  await viewer.next('watchEnd');
  assert.equal((await again.next('room', m => m.r.state === 'lobby')).r.held, false);
  assert.equal((await board()).held, false);
  teacher.send({ t: 'resetClass' });
  await again.next('closed');
  assert.equal((await board()).classroom, false);
});

test('換位與輪替不跨隊，斷線保留席重連後取得新位置', async t => {
  const { teacher, connect } = await setup(t);
  teacher.send({ t: 'prepare', count: 1 });
  await teacher.next('rooms', m => m.classroom);
  const players = [];
  for (const name of ['甲', '乙', '丙', '丁']) {
    const c = await connect(name);
    c.send({ t: 'quickjoin' });
    c.ticket = ticket(await c.next('room'));
    players.push(c);
  }
  const [a, b, c, d] = players;
  d.send({ t: 'slot', slot: 5 });
  await d.next('room', m => m.me === 5);
  c.ws.close();
  await a.next('room', m => m.r.slots[1]?.off);
  teacher.send({ t: 'rotate' });
  const moved = await b.next('room', m => m.me !== 3);
  assert.equal(moved.r.slots[0].off, 1);
  assert.equal(moved.r.slots[3].n, '丁');
  assert.equal((await a.next('room', m => m.me !== 0)).me, 2);
  const restored = await connect('丙', { resume: c.ticket });
  assert.equal((await restored.next('room')).me, 0);
});

test('集合前與集合中的操控都不會在繼續比賽時重播', () => {
  const school = new Classroom(() => {});
  const r = school.create('', DEFAULTS, true), c = fake('甲');
  r.take(c, 0);
  r.start();
  r.sim.phase = 'play';
  const steer = q => r.input(c, { t: 'i', game: r.game, q, i: { t: 1 } }, 1000);
  steer(1);
  r.step(1010);
  assert.equal(r.sim.inputs[0].t, 1);
  steer(2);
  school.hold(true);
  steer(3);
  for (let i = 0; i < 100; i++) r.step(1020);
  assert.equal(r.sim.tick, 1);
  school.hold(false);
  r.step(1030);
  assert.equal(r.sim.inputs[0].t, 0);
  assert.equal(c.q.length, 0);
});

test('各場不同步結束時禁止全部重開或輪替，停止不抹除賽果，重賽保留匿名紀錄', () => {
  const school = new Classroom(() => {});
  school.prepare(2, DEFAULTS);
  const [a, b] = school.rooms.values();
  a.take(fake('甲'), 0);
  b.take(fake('乙'), 3);
  school.startAll();
  const finish = () => {
    a.sim.phase = 'play';
    a.sim.score = [2, 1];
    a.sim.time = DT;
    a.step();
  };
  finish();
  const game = a.game;
  assert.equal(school.startAll(), false);
  assert.equal(school.rotate(), false);
  assert.equal(school.reset(), false);
  assert.equal(a.game, game);
  const late = fake('新人');
  assert.ok(school.quickJoin(late));
  assert.equal(late.room, a);
  school.hold(true);
  school.stopAll();
  assert.deepEqual([a.state, b.state], ['end', 'lobby']);
  a.opt = { ...DEFAULTS, mode: 'standard' };
  const board = school.scoreboard([]);
  assert.equal(board.rooms[0].opt.mode, 'attack');
  assert.deepEqual(board.history, [{ id: a.id, round: 1, opt: DEFAULTS, sc: [2, 1], st: [1, 0], so: 0, w: 0 }]);
  assert.equal(school.rotate(), true);
  assert.equal(a.state, 'lobby');
  assert.equal(a.final, null);
  for (let i = 0; i < 120; i++) { a.start(); finish(); }
  assert.equal(school.history.length, 120);
  assert.equal(school.history[0].round, 2);
  assert.equal(school.history.at(-1).round, 121);
  assert.equal(school.reset(), true);
  assert.deepEqual(school.history, []);
  assert.equal(school.round, 0);
});

test('計分板只計尚未罰完的球，點球大戰另外顯示', () => {
  const school = new Classroom(() => {});
  const r = school.create('', { ...DEFAULTS, mode: 'standard' }, true);
  const board = () => school.scoreboard([]).rooms[0];
  r.start();
  const s = r.sim;
  s.phase = 'play';
  s.pens = [1, 1];
  s.endRegular();
  assert.deepEqual(board().pe, [1, 1]);
  assert.deepEqual(board().pn, { team: 0, so: 0, live: 0, t: 2.6 });
  s.finishPenalty(false);
  assert.deepEqual(board().pe, [0, 1]);
  assert.equal(board().pn.done, 1);
  assert.equal(board().pn.ok, 0);
  s.afterPenalties();
  s.finishPenalty(false);
  s.afterPenalties();
  assert.deepEqual(board().pe, [0, 0]);
  assert.deepEqual(board().so, [0, 0]);
  assert.equal(board().pn.so, 1);
});

test('舊主控未確認的停賽、結束課堂不能套用到下一輪或新班級', async t => {
  const { teacher, connect, board, code } = await setup(t);
  const second = await connect('另一分頁', { host: true, code });
  teacher.send({ t: 'prepare', count: 2, opt: DEFAULTS });
  const old = (await teacher.next('rooms', m => m.classroom)).l;
  const pupil = await connect('學生');
  pupil.send({ t: 'quickjoin' });
  await pupil.next('room');
  pupil.send({ t: 'classOpt', opt: { mode: 'standard' } });
  teacher.send({ t: 'startall' });
  const firstGame = (await teacher.next('rooms', m => m.l[0]?.state === 'play')).l;
  assert.equal(firstGame[0].opt.mode, DEFAULTS.mode);
  second.send({ t: 'stopall' });
  second.send({ t: 'startall' });
  const nextGame = (await teacher.next('rooms', m => m.l[0]?.game && m.l[0].game !== firstGame[0].game)).l;
  teacher.send({ t: 'stopall', scope: actionScope(firstGame, 'stopall') });
  assert.match((await teacher.next('msg')).m, /場次已經變動/);
  assert.equal((await board()).rooms[0].state, 'play');
  teacher.send({ t: 'hold', value: true });
  await pupil.next('room', m => m.r.held);
  teacher.send({ t: 'stop', id: old[0].id, scope: actionScope(nextGame, 'stop', old[0].id) });
  await pupil.next('room', m => m.r.state === 'lobby' && !m.r.held);
  assert.equal((await board()).held, false);
  second.send({ t: 'resetClass' });
  second.send({ t: 'prepare', count: 1, opt: DEFAULTS });
  await teacher.next('rooms', m => m.l.length === 1 && m.l[0].uid !== old[0].uid);
  teacher.send({ t: 'resetClass', scope: actionScope(old, 'resetClass') });
  assert.match((await teacher.next('msg')).m, /場次已經變動/);
  assert.equal((await board()).rooms.length, 1);
});

test('主控與投影同步舉旗、分批回場、放下旗子和罰球進球', () => {
  let changes = 0;
  const school = new Classroom(() => { changes++; });
  const r = school.create('', { ...DEFAULTS, mode: 'standard' }, true);
  const board = () => school.scoreboard([]).rooms[0];
  r.start();
  const s = r.sim;
  s.phase = 'play';
  s.human.fill(true);
  const locate = (id, z) => {
    Object.assign(s.drones[id], { z, vx: 0, vy: 0, vz: 0 });
    s.prev[id] = z;
  };
  locate(0, -1); locate(1, -1);
  s.goalBy(s.drones[0]);
  const check = (angle, pending) => {
    assert.deepEqual(r.info().flags[0], { angle, pending });
    assert.deepEqual(board().flags, r.info().flags);
    assert.ok(!('names' in board()));
  };
  changes = 0;
  r.step();
  check(180, 2);
  for (let n = 0; n < 44; n++) r.step();
  check(90, 2);
  locate(1, 0.4); r.step();
  check(90, 1);
  locate(0, 0.4); r.step();
  check(0, 0);
  r.step();
  assert.equal(changes, 4);
  s.startPenalty({ team: 0, so: false });
  assert.equal(board().flags, undefined);
  s.finishPenalty(true); r.step();
  check(180, 0);
  assert.ok(r.info().penalty);
  assert.equal(board().pn.ok, 1);
  for (let n = 0; n < 44; n++) r.step();
  check(0, 0);
});
