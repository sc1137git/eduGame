import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { Classroom } from '../src/classroom.mjs';
import { createClassroom } from '../src/server.mjs';
import { DEFAULTS, DT, Sim } from '../src/sim.js';
import { roundRobin, standings } from '../src/round-robin-model.js';

const names = n => Array.from({ length: n }, (_, i) => '同學' + (i + 1) + '號');
const player = name => ({ name, send() {} });
const toTicket = m => ({ id: m.r.id, uid: m.r.uid, seat: m.seat });
const finalFrame = (r, red = 0, blue = 0) => {
  // 只在單元測試裡快轉到最後一幀，實際計時、終場結算、記分和廣播仍由原程式執行。
  r.sim.phase = 'play';
  r.sim.time = DT;
  r.sim.score = [red, blue];
  r.step(performance.now());
  assert.equal(r.state, 'end');
};

test('單循環｜4、7、30、72 人依名單固定隊友與輪換前鋒，所有對手各賽一次，計分匿名完整', () => {
  for (const n of [4, 7, 30, 72]) {
    const roster = names(n), count = Math.ceil(n / 6), teams = count * 2;
    const s = new Classroom(() => {}, () => true);
    assert.ok(s.prepare(count, { ...DEFAULTS, sets: 3, timed: false, minutes: 2 }, roster, 'league'));
    assert.equal(s.startAll(), false);
    assert.equal(s.leagueNext(1), false);
    const schedule = roundRobin(teams, count);
    const pupils = roster.map(player);
    for (const c of [...pupils].reverse()) assert.ok(s.quickJoin(c));
    const original = pupils.map(c => c.tok), games = new Set(), opponents = new Map();
    const expected = {};
    for (let round = 1; round < teams; round++) {
      const lobby = s.lobby(), info = s.scoreboard([]);
      assert.equal('scores' in lobby.league, false);
      assert.equal(lobby.assignment, 'league');
      assert.deepEqual(lobby.league, {
        round, rounds: teams - 1, teams, total: schedule.total, done: (round - 1) * count, finished: false, complete: false,
      });
      assert.deepEqual(info.league, { ...lobby.league, scores: expected });
      assert.equal(info.rooms.length, count);
      assert.equal(s.leagueNext(round), false);
      for (const r of s.rooms.values()) {
        const { red, blue, court, id } = r.match;
        assert.equal(r.id, court);
        assert.equal(r.name, '第 ' + court + ' 場 · ' + red + ' 對 ' + blue);
        assert.equal(r.match.round, round);
        assert.equal(r.opt.minutes, 1);
        assert.equal(r.opt.sets, 1);
        assert.equal(r.opt.timed, true);
        assert.equal(games.has(id), false);
        games.add(id);
        for (const [x, y] of [[red, blue], [blue, red]]) {
          if (!opponents.has(x)) opponents.set(x, new Set());
          opponents.get(x).add(y);
        }
        assert.deepEqual(info.rooms[court - 1].match, r.match);
        assert.deepEqual(r.info().match, r.match);
        assert.deepEqual(r.result().match, r.match);
        assert.equal(r.state, 'lobby');
      }
      pupils.forEach((c, i) => {
        const seat = c.room.slots.indexOf(c);
        assert.ok(seat >= 0);
        assert.equal(seat % 3, (i % 3 - (round - 1) % 3 + 3) % 3);
        assert.equal(seat < 3 ? c.room.match.red : c.room.match.blue, schedule.teams[Math.floor(i / 3)]);
        assert.equal(c.tok, original[i]);
        assert.equal(c.ready, false);
        c.room.setReady(c, true);
      });
      assert.ok(s.startAll());
      for (const r of s.rooms.values()) {
        const red = round % 3, blue = r.id % 3;
        expected[r.match.id] = [red, blue];
        finalFrame(r, red, blue);
        const before = s.history.length;
        s.record(r);
        assert.equal(s.history.length, before);
        assert.deepEqual(r.info().result.match, r.match);
      }
      const board = s.scoreboard([]);
      assert.ok(board.league.finished);
      assert.equal(board.league.complete, round === teams - 1);
      assert.equal(board.league.done, round * count);
      assert.deepEqual(board.league.scores, expected);
      assert.equal(board.history.length, Math.min(120, round * count));
      assert.equal(board.history.at(-1).match.round, round);
      assert.doesNotMatch(JSON.stringify(board), /同學|seat|uid|roster|token/);
      assert.equal(s.startAll(), false);
      assert.equal(s.leagueNext(round - 1), false);
      assert.equal(s.leagueNext(round), round < teams - 1);
    }
    assert.equal(games.size, schedule.total);
    for (const set of opponents.values()) assert.equal(set.size, teams - 1);
    const { rows, done } = standings(schedule, s.scoreboard([]).league.scores);
    assert.equal(done, schedule.total);
    assert.ok(rows.every(r => r.played === teams - 1 && r.points === r.won * 3 + r.drawn));
    assert.ok(s.reset());
    assert.deepEqual(s.history, []);
    assert.equal(s.rooms.size, 0);
    assert.equal('league' in s.scoreboard([]), false);
    assert.ok(pupils.every(c => !c.room && !c.tok && !c.previousRooms));
    assert.ok(s.prepare(1, DEFAULTS, [], 'random'));
    assert.equal('league' in s.lobby(), false);
    assert.equal('match' in s.scoreboard([]).rooms[0], false);
  }
});

test('單循環｜一人也能啟動全班，純電腦場完賽後停止未完的比賽，重開只重打未完成場', () => {
  const s = new Classroom(() => {}, () => true);
  const roster = names(7);
  assert.ok(s.prepare(2, { ...DEFAULTS, minutes: 5 }, roster, 'league'));
  const a = s.rooms.get(1), b = s.rooms.get(2);
  const c = player(roster[6]);
  assert.equal(s.quickJoin(player('未列名')), false);
  assert.ok(s.quickJoin(c));
  assert.equal(c.room, b);
  assert.equal(s.quickJoin(player(roster[6])), false);
  assert.equal(b.take(c, 1), false);
  assert.equal(s.create('', DEFAULTS, true), null);
  assert.equal(s.addNames(['其他人']), false);
  assert.equal(s.shuffle(), false);
  assert.equal(s.rotate(), false);
  assert.equal(s.setOptions(DEFAULTS), false);
  s.close(a);
  assert.equal(s.rooms.size, 2);
  assert.equal(a.opt.minutes, 5);
  assert.ok(s.startAll());
  assert.equal(a.sim.human.some(Boolean), false);
  assert.equal(b.sim.human.filter(Boolean).length, 1);
  assert.equal(s.reset(), false);
  assert.equal(s.quickJoin(player(roster[0])), false);
  const firstGame = a.game, stoppedGame = b.game;
  finalFrame(a, 3, 2);
  s.hold(true);
  assert.equal(s.leagueNext(1), false);
  s.stopAll();
  assert.ok(!s.held && a.state === 'end' && b.state === 'lobby');
  assert.deepEqual(s.scoreboard([]).league.scores, { AB: [3, 2] });
  assert.equal(s.leagueNext(1), false);
  b.detach(c);
  assert.ok(s.quickJoin(player(roster[0])));
  assert.equal(s.startAll(), false);
  assert.ok(s.quickJoin(c));
  assert.ok(s.startAll());
  assert.equal(a.game, firstGame);
  assert.notEqual(b.game, stoppedGame);
  finalFrame(b, 0, 0);
  assert.deepEqual(s.scoreboard([]).league.scores, { AB: [3, 2], CD: [0, 0] });
  assert.equal(s.history.length, 2);
  assert.ok(s.leagueNext(1));
  assert.equal(s.leagueNext(1), false);
});

test('單循環｜斷線席跨輪時沿用原到期時間，原票確認前可重試，結束課堂後同號新場不承認舊票', () => {
  const s = new Classroom(() => {}, () => true);
  const roster = names(7);
  s.prepare(2, DEFAULTS, roster, 'league');
  const a = player(roster[0]), b = player(roster[1]);
  for (const c of [a, b]) assert.ok(s.quickJoin(c));
  const original = { id: a.room.id, uid: a.room.uid, seat: a.tok };
  const earlier = { ...original, seat: '原分頁的上一張票' };
  a.priorSeat = earlier.seat;
  a.confirmed = false;
  a.room.detach(a, true, 321);
  for (let round = 1; round < 3; round++) {
    assert.ok(s.startAll());
    for (const r of s.rooms.values()) finalFrame(r);
    assert.ok(s.leagueNext(round));
    const current = [...s.rooms.values()].find(r => r.slots.includes(a));
    assert.ok(!current.members.has(a) && !a.room);
    assert.equal(current.ticketSeat(original), current.slots.indexOf(a));
    assert.equal(current.ticketSeat(earlier), current.slots.indexOf(a));
    assert.equal(current.ticketSeat({ seat: a.tok }), -1);
    assert.equal(a.confirmed, false);
    assert.equal(a.off, 321);
  }
  const old = [...s.rooms.values()];
  assert.ok(s.startAll());
  for (const r of old) finalFrame(r);
  assert.ok(s.reset());
  assert.ok(s.prepare(2, DEFAULTS, roster, 'league'));
  assert.ok(s.quickJoin(player(roster[0])));
  for (const r of s.rooms.values()) assert.equal(r.ticketSeat(original), -1);
  for (const r of old) s.record(r);
  assert.equal(s.history.length, 0);
  assert.equal(s.league.summary().done, 0);
});

async function socketClass(t) {
  const school = createClassroom({ html: '教室', boardHtml: '投影', teacherHtml: '研習', controlsHtml: '手把' });
  school.srv.listen(0, '127.0.0.1');
  await once(school.srv, 'listening');
  t.after(() => school.close());
  const origin = 'http://127.0.0.1:' + school.srv.address().port;
  const board = async () => (await fetch(origin + '/api/scoreboard')).json();
  const connect = async (name, extra = {}) => {
    const ws = new WebSocket(origin.replace(/^http/, 'ws'), { origin });
    const send = m => ws.send(JSON.stringify(m));
    const messages = [];
    let seat;
    ws.on('message', body => {
      const m = JSON.parse(body);
      if (m.t === 'room' && m.seat && seat !== m.seat) {
        seat = m.seat;
        send({ t: 'confirmSeat', seat });
      }
      messages.push(m);
    });
    async function next(type, filter = () => true) {
      const signal = AbortSignal.timeout(5000);
      for (;;) {
        const i = messages.findIndex(m => m.t === type && filter(m));
        if (i >= 0) return messages.splice(0, i + 1).pop();
        await once(ws, 'message', { signal });
      }
    }
    const close = () => { ws.close(); return once(ws, 'close'); };
    await once(ws, 'open');
    send({ t: 'hello', name, ...extra });
    return { send, next, close, hi: await next('hi') };
  };
  const login = () => connect('老師', { host: true, code: school.code });
  return { login, connect, board };
}

test('單循環實連｜拒絕異常名單、越權、插隊換位、額外開場、單場停賽與改賽制', async t => {
  const { connect, login, board } = await socketClass(t);
  const teacher = await login(), helper = await login();
  const roster = names(7);
  for (const [count, people] of [[1, []], [1, names(3)], [2, names(6)], [1, roster], [13, names(73)]]) {
    teacher.send({ t: 'prepare', assignment: 'league', count, roster: people });
    await teacher.next('msg');
  }
  assert.equal((await board()).rooms.length, 0);
  teacher.send({ t: 'prepare', assignment: 'league', count: 2, roster });
  const { classId, league } = await teacher.next('rooms', m => m.assignment === 'league');
  assert.equal('scores' in league, false);
  const student = await connect(roster[2]);
  for (const action of ['wait', 'join', 'create']) {
    student.send({ t: action, classId, id: 2, name: roster[2] });
    assert.match((await student.next('msg')).m, /固定隊/);
  }
  student.send({ t: 'quickjoin', name: roster[2] });
  await student.next('msg');
  student.send({ t: 'quickjoin', classId, name: roster[2], slot: 5, id: 2 });
  const first = await student.next('room');
  assert.equal(first.r.id, 1);
  assert.equal(first.me, 2);
  student.send({ t: 'slot', slot: 1 });
  await student.next('msg');
  student.send({ t: 'leagueNext', round: 1, classId });
  student.send({ t: 'startall', round: 1, classId });
  student.send({ t: 'resetClass', round: 1, classId });
  for (const action of ['create', 'addNames', 'shuffle', 'classOpt', 'opt', 'rotate', 'close', 'start', 'stop']) {
    helper.send({ t: action, classId, id: 1, round: 1, opt: { sets: 3 }, roster: ['其他人'] });
    assert.match((await helper.next('msg')).m, /固定賽程/);
  }
  teacher.send({ t: 'leagueNext', classId, round: 1 });
  assert.match((await teacher.next('msg')).m, /完賽/);
  const result = await board();
  assert.equal(result.league.round, 1);
  assert.equal(result.rooms.length, 2);
  assert.equal(result.rooms[0].online, 1);
  assert.equal(result.rooms[0].opt.sets, 1);
  assert.equal(result.rooms[0].state, 'lobby');
});

test('單循環實連｜換場保留舊票與斷線席，觀眾退回，延遲離席或主控指令不影響新一輪', async t => {
  // 測試進程單獨縮短每場最後的等候，不在伺服器增設改時間或比分的入口。
  let finish = false;
  const step = Sim.prototype.step;
  t.mock.method(Sim.prototype, 'step', function () {
    if (finish) { this.phase = 'play'; this.time = DT; }
    step.call(this);
  });
  const { connect, login, board } = await socketClass(t);
  const teacher = await login(), helper = await login(), roster = names(7);
  teacher.send({ t: 'prepare', assignment: 'league', count: 2, roster, opt: { mode: 'standard', minutes: 1 } });
  const { classId } = await teacher.next('rooms', m => m.assignment === 'league');
  const action = (t, round, extra = {}) => teacher.send({ t, round, classId, ...extra });
  const join = async name => {
    const c = await connect(name);
    c.send({ t: 'quickjoin', name, classId });
    return [c, await c.next('room')];
  };
  const [a, first] = await join(roster[0]);
  const [b, second] = await join(roster[1]);
  const [c, third] = await join(roster[2]);
  const [d, fourth] = await join(roster[3]);
  const spectator = await connect('觀眾');
  action('startall', 1);
  await a.next('go');
  spectator.send({ t: 'watch', id: 1 });
  await spectator.next('go');
  await Promise.all([b.close(), c.close(), d.close()]);
  await teacher.next('rooms', m => m.l[0].slots.filter(s => s.off).length === 3);
  finish = true;
  await teacher.next('rooms', m => m.league?.finished);
  finish = false;
  assert.equal((await board()).league.done, 2);
  action('leagueNext', 1);
  const moved = await a.next('room', m => m.r.match.round === 2);
  assert.equal(moved.seat, first.seat);
  assert.notEqual(moved.r.uid, first.r.uid);
  assert.notEqual(moved.r.id, first.r.id);
  assert.equal(moved.me % 3, 2);
  assert.equal((await spectator.next('watchEnd')).uid, first.r.uid);
  a.send({ t: 'leave', uid: first.r.uid });
  assert.equal((await a.next('left')).uid, first.r.uid);
  assert.equal((await a.next('room')).r.uid, moved.r.uid);
  const busy = await connect('其他分頁', { resume: toTicket(first) });
  assert.equal(busy.hi.status, 'busy');
  const wrong = await connect('舊場次不符', { resume: { ...toTicket(second), uid: '不符' } });
  assert.equal(wrong.hi.status, 'lost');
  const back = await connect('重連', { resume: toTicket(second) });
  assert.equal(back.hi.status, 'seat');
  const restored = await back.next('room');
  assert.equal(restored.r.id, moved.r.id);
  assert.equal(restored.me % 3, 0);
  assert.equal(restored.r.slots[restored.me].n, roster[1]);
  assert.notEqual(restored.seat, second.seat);
  const leaving = await connect('離開', { resume: { ...toTicket(third), leave: true } });
  assert.equal(leaving.hi.status, 'left');
  const sameId = await connect('重連', { resume: toTicket(fourth) });
  assert.equal(sameId.hi.status, 'seat');
  const same = await sameId.next('room');
  assert.equal(same.r.id, fourth.r.id);
  assert.notEqual(same.r.uid, fourth.r.uid);
  for (const t of ['startall', 'stopall', 'hold', 'resetClass', 'leagueNext']) {
    helper.send({ t, classId, round: 1 });
    assert.match((await helper.next('msg')).m, /輪次/);
  }
  assert.ok((await board()).rooms.every(r => !r.offline && r.state === 'lobby'));
  for (const round of [2, 3]) {
    action('startall', round);
    await a.next('go');
    finish = true;
    await teacher.next('rooms', m => m.league?.round === round && m.league.finished);
    finish = false;
    if (round < 3) action('leagueNext', round);
  }
  const result = await board();
  assert.ok(result.league.complete);
  assert.equal(Object.keys(result.league.scores).length, 6);
  assert.equal(result.history.length, 6);
  for (const t of ['startall', 'leagueNext']) {
    action(t, 3);
    await teacher.next('msg');
  }
  leaving.send({ t: 'quickjoin', classId, name: roster[2] });
  assert.match((await leaving.next('msg')).m, /全部結束/);
  action('resetClass', 3);
  await a.next('closed');
  const clean = await board();
  assert.equal('league' in clean, false);
  assert.equal(clean.history.length, 0);
  assert.equal(clean.rooms.length, 0);
});
