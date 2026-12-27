// 第一堂課只切換大廳提示。使用真實本機 WebSocket 驗證切換順序、權限和失效情境。
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createClassroom } from '../src/server.mjs';
import { Classroom } from '../src/classroom.mjs';
import { createCampusHub } from '../src/campus-hub.mjs';
import { newPairKey } from '../src/campus-protocol.mjs';
import { DEFAULTS } from '../src/sim.js';

const intro = (from, value, introRev) => ({ t: 'intro', from, value, introRev });

async function local(service) {
  service.srv.listen(0, '127.0.0.1');
  await once(service.srv, 'listening');
  return 'http://127.0.0.1:' + service.srv.address().port;
}

async function setup(t) {
  const server = createClassroom({ html: '教室', boardHtml: '投影', teacherHtml: '研習', controlsHtml: '手把' });
  const base = await local(server);
  t.after(() => server.close());
  const board = async () => (await fetch(base + '/api/scoreboard')).json();
  async function connect(origin = base, extra = {}, expect = 'hi') {
    const ws = new WebSocket(origin.replace(/^http/, 'ws'), { origin, handshakeTimeout: 4000 });
    const received = [];
    ws.on('message', data => received.push(JSON.parse(data)));
    const send = m => ws.send(JSON.stringify(m));
    const next = async (type, accept = () => true) => {
      const signal = AbortSignal.timeout(5000);
      for (;;) {
        const i = received.findIndex(m => m.t === type && accept(m));
        if (i >= 0) return received.splice(i, 1)[0];
        await once(ws, 'message', { signal });
      }
    };
    const state = async (introRev, mode) => {
      const m = await next('rooms', m => m.introRev >= introRev);
      assert.equal(m.introRev, introRev);
      assert.equal(m.intro, mode);
      return m;
    };
    await once(ws, 'open');
    send({ t: 'hello', ...extra });
    const hi = await next(expect);
    const closed = () => ws.readyState === WebSocket.CLOSED ? Promise.resolve() :
      once(ws, 'close', { signal: AbortSignal.timeout(5000) });
    return { send, next, state, hi, closed, close() { ws.close(); return closed(); } };
  }
  const login = () => connect(base, { host: true, code: server.code });
  return { login, connect, board, code: server.code };
}

test('第一堂課｜沒有老師或已有場地時不能啟動，投影只多顯示教學階段，保留名單和歷史', () => {
  let online = false;
  const school = new Classroom(() => {}, () => online);
  assert.equal(school.setIntro('listen', '', 0), false);
  online = true;
  const room = school.create('同學的房間', DEFAULTS, false);
  assert.equal(school.setIntro('practice', '', 0), false);
  school.record(room);
  school.close(room);
  const before = school.scoreboard([]);
  assert.equal(before.history.length, 1);
  assert.ok(school.setIntro('listen', '', school.introRev));
  assert.equal(school.create('', DEFAULTS, true), null);
  assert.equal(school.create('', DEFAULTS, false), null);
  assert.equal(school.prepare(1, DEFAULTS), false);
  assert.equal(school.reset(), false);
  assert.ok(school.setIntro('practice', 'listen', school.introRev));
  assert.deepEqual(school.scoreboard([]), { ...before, intro: 'practice' });
  assert.equal(school.rooms.size, 0);
  assert.ok(school.setIntro('', 'practice', school.introRev));
  assert.deepEqual(school.scoreboard([]), before);
  assert.ok(school.prepare(1, DEFAULTS));
});

test('第一堂課實連｜切換立即同步全班，後加入同學取得現況，純學生與錯誤控制碼無法帶班', async t => {
  const { login, connect, board } = await setup(t);
  const pupil = await connect();
  assert.equal(pupil.hi.intro, '');
  assert.equal(pupil.hi.introRev, 0);
  assert.equal(pupil.hi.teacher, false);
  await connect(undefined, { host: true, code: '錯誤' }, 'denied');
  pupil.send(intro('', 'listen', 0));
  assert.match((await pupil.next('msg')).m, /老師主控/);
  const host = await login(), other = await login();
  assert.equal(host.hi.intro, '');
  assert.equal(host.hi.introRev, 0);
  const before = await board();
  // 同一輪事件中連切兩次，不能只在 200 ms 的一般大廳廣播傳送最後狀態。
  host.send(intro('', 'listen', 0));
  host.send(intro('listen', 'practice', 1));
  for (const client of [host, other, pupil]) {
    const first = await client.state(1, 'listen');
    assert.equal(first.teacher, true);
    assert.equal(first.l.length, 0);
    const next = await client.state(2, 'practice');
    assert.equal(next.classroom, false);
    assert.equal(next.classId, '');
  }
  assert.deepEqual(await board(), { ...before, intro: 'practice' });
  const late = await connect();
  assert.equal(late.hi.intro, 'practice');
  assert.equal(late.hi.introRev, 2);
  for (const value of ['', 'listen']) {
    late.send(intro('practice', value, 2));
    assert.match((await late.next('msg')).m, /老師主控/);
  }
  other.send(intro('practice', '', 2));
  await Promise.all([host, other, pupil, late].map(c => c.state(3, '')));
  assert.equal('intro' in await board(), false);
  assert.equal('introRev' in await board(), false);
});

test('第一堂課實連｜拒絕無效指令、跨班或過時操作，切回相同模式仍不接受另一分頁的舊指令', async t => {
  const { login, connect } = await setup(t);
  const a = await login(), b = await login();
  for (const bad of [
    intro('', '自由', 0), intro('', 1, 0), intro('', null, 0), intro('', 'listen', '0'),
    intro(undefined, 'listen', 0), intro('', 'practice', undefined), intro('practice', 'listen', 0),
    { ...intro('', 'listen', 0), classId: '另一班' },
  ]) {
    b.send(bad);
    await b.next('msg');
  }
  for (const [rev, from, to] of [[0, '', 'listen'], [1, 'listen', 'practice'], [2, 'practice', 'listen']]) {
    a.send(intro(from, to, rev));
    await a.state(rev + 1, to);
  }
  b.send(intro('listen', '', 1));
  assert.match((await b.next('msg')).m, /變動/);
  const pupil = await connect();
  assert.equal(pupil.hi.intro, 'listen');
  assert.equal(pupil.hi.introRev, 3);
  a.send(intro('listen', '', 3));
  await pupil.state(4, '');
  for (const t of ['prepare', 'create']) {
    b.send({ t, count: 1, introRev: 0 });
    assert.match((await b.next('msg')).m, /變動/);
  }
  a.send({ t: 'prepare', count: 1, introRev: 4 });
  const classroom = await a.next('rooms', m => m.classroom);
  a.send({ t: 'resetClass', classId: classroom.classId });
  const empty = await a.next('rooms', m => !m.l.length && m.introRev > 4);
  a.send(intro('', 'practice', 4));
  assert.match((await a.next('msg')).m, /變動/);
  a.send(intro('', 'practice', empty.introRev));
  await pupil.state(empty.introRev + 1, 'practice');
});

test('第一堂課實連｜自由開房與老師分場互斥，正常結束後可開單循環賽，不能中途打斷比賽', async t => {
  const { login, connect, board } = await setup(t);
  const host = await login(), pupil = await connect(), helper = await login();
  const roster = ['甲', '乙', '丙', '丁'];
  const prepare = { t: 'prepare', count: 1, assignment: 'league', roster };
  pupil.send({ t: 'create' });
  const { r } = await pupil.next('room');
  host.send(intro('', 'listen', 0));
  assert.match((await host.next('msg')).m, /關閉所有場地/);
  host.send({ t: 'close', id: r.id });
  const empty = await host.next('rooms', m => !m.l.length && m.introRev > 0);
  host.send(intro('', 'practice', empty.introRev));
  const current = await pupil.state(empty.introRev + 1, 'practice');
  for (const command of [{ t: 'create' }, prepare, { t: 'resetClass' }, { t: 'startall' }, { t: 'shuffle' }]) {
    helper.send(command);
    assert.match((await helper.next('msg')).m, /先結束第一堂課/);
  }
  for (const action of ['create', 'join', 'quickjoin', 'wait', 'watch']) {
    pupil.send({ t: action, name: '甲' });
    assert.match((await pupil.next('msg')).m, /第一堂課/);
  }
  assert.equal((await board()).rooms.length, 0);
  host.send(intro('practice', '', current.introRev));
  const ready = await host.state(current.introRev + 1, '');
  host.send({ ...prepare, introRev: ready.introRev });
  const { classId } = await host.next('rooms', m => m.league);
  pupil.send({ t: 'quickjoin', name: '甲', classId });
  await pupil.next('room', m => m.r.match);
  host.send({ t: 'startall', classId, round: 1 });
  await pupil.next('go');
  helper.send({ ...intro('', 'listen', ready.introRev), classId });
  assert.match((await helper.next('msg')).m, /關閉所有場地/);
  assert.equal((await board()).rooms[0].state, 'play');
});

test('第一堂課實連｜只在最後一位主控離線時清除，原學生、重連學生與新主控皆回到自由模式', async t => {
  const { login, connect } = await setup(t);
  const a = await login(), b = await login(), pupil = await connect();
  a.send(intro('', 'listen', 0));
  await pupil.state(1, 'listen');
  await a.close();
  const retained = await connect();
  assert.equal(retained.hi.intro, 'listen');
  assert.equal(retained.hi.teacher, true);
  b.send(intro('listen', 'practice', 1));
  await pupil.state(2, 'practice');
  await b.close();
  for (const c of [pupil, retained]) assert.equal((await c.state(3, '')).teacher, false);
  const next = await login();
  assert.equal(next.hi.intro, '');
  assert.equal(next.hi.introRev, 3);
  next.send(intro('', 'listen', 0));
  assert.match((await next.next('msg')).m, /變動/);
  next.send(intro('', 'practice', 3));
  await pupil.state(4, 'practice');
});

test('第一堂課實連｜固定入口同站學生能收到指令，主控重登後入口不會恢復舊課程', async t => {
  const { login, connect, code } = await setup(t);
  const key = newPairKey();
  const hub = createCampusHub({ html: '等候', gameHtml: '上課', key });
  const base = await local(hub);
  t.after(() => hub.close());
  const host = await login();
  host.send({ t: 'campusPair', origin: base, key });
  await host.next('campus', m => m.campus.ready && !m.campus.busy);
  await connect(base, { host: true, code }, 'denied');
  const pupil = await connect(base);
  host.send(intro('', 'practice', 0));
  await pupil.state(1, 'practice');
  host.send(intro('practice', 'listen', 1));
  await pupil.state(2, 'listen');
  await host.close();
  await pupil.closed();
  const next = await login();
  await next.next('campus', m => m.campus.ready);
  const back = await connect(base);
  assert.equal(back.hi.intro, '');
  assert.equal(back.hi.introRev, 3);
  next.send(intro('', 'listen', 3));
  await back.state(4, 'listen');
});
