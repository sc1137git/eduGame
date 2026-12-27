// 先執行 npm run build，再以 node test/campus-load.mjs 測試。
// 入口與教室分別使用本機臨時埠。只有主控和投影連教室，所有學生只連入口。
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';
import { createClassroom } from '../dist/server.mjs';
import { createCampusHub } from '../dist/campus-hub.mjs';
import { newPairKey } from '../src/campus-protocol.mjs';
import { leagueCSV, roundRobin, standings } from '../src/round-robin-model.js';

const tournament = process.argv.includes('--league');

const roster = Array.from({ length: 30 }, (_, i) => '同學' + (i + 1));
const clients = [], gaps = [];
let timer, measuring = false, bytes = 0, failure, closing = false;
const key = newPairKey(), hub = createCampusHub({ key }), school = createClassroom();

async function listen({ srv }) {
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  return 'http://127.0.0.1:' + srv.address().port;
}
async function until(note, check, timeout = 15000) {
  const deadline = performance.now() + timeout;
  do {
    if (failure) throw failure;
    if (await check()) return;
    await wait(30);
  } while (performance.now() < deadline);
  assert.fail('逾時，未完成' + note);
}
async function json(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(res.status, 200);
  return res.json();
}
function connect(origin, hello) {
  const ws = new WebSocket('ws://' + new URL(origin).host, { origin, handshakeTimeout: 10000 });
  const c = { ws, seq: 0, send(m) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); } };
  clients.push(c);
  ws.on('open', () => c.send({ t: 'hello', ...hello }));
  ws.on('error', err => { if (!closing) failure ??= err; });
  ws.on('close', code => {
    if (!closing) failure ??= Error((hello.name || '主控') + ' 意外斷線 ' + code);
  });
  ws.on('message', data => {
    let m;
    try { m = JSON.parse(data); }
    catch (err) { failure ??= err; return; }
    if (m.t === 'denied' || m.t === 'msg') failure ??= Error(m.m || '登入失敗');
    if (m.t === 'room' && m.seat && m.seat !== c.room?.seat) c.send({ t: 'confirmSeat', seat: m.seat });
    if (m.t === 's' && measuring && !hello.host) {
      const now = performance.now();
      if (c.last) gaps.push(now - c.last);
      c.last = now;
      bytes += data.length;
    }
    if (['hi', 'rooms', 'campus', 'waiting', 'room', 'go', 's', 'left', 'closed'].includes(m.t)) c[m.t] = m;
  });
  return c;
}

// 紅隊前鋒先升到 1.5 公尺，穿環後回場。其餘球機練習不同高度，避免互相擋住。
function fly(c) {
  if (c.s.held || c.s.p !== 'play' || c.left) return;
  const { me } = c.room, [, y, z] = c.s.d[me];
  const height = me ? 0.8 + 0.2 * Math.sin(c.seq / 40 + me) : 1.5;
  const p = me === 0 && y > 1.30 ? (c.s.sc[0] ? (z < 0 ? -0.7 : 0) : 0.7) : 0;
  c.send({ t: 'i', game: c.s.game, q: ++c.seq, i: { t: height - y, p, r: 0, y: 0, b: 0, g: 1 } });
}

// 選用 --league 走真實時鐘約十分鐘。每輪都是同 30 個 WebSocket，換場時不再按加入。
async function playLeague(host, students, classId, board) {
  const schedule = roundRobin(10, 5);
  const games = new Set(), pairs = new Set();
  const starts = students.map(() => 0);
  for (let round = 1; round <= 9; ++round) {
    const expected = schedule.rounds[round - 1].games;
    await until('全班自動入座，輪次 ' + round, () => students.every(c =>
      c.room?.r.match?.round === round && c.room.r.state === 'lobby' && c.room.r.slots.every(Boolean)));
    assert.equal(host.rooms.league.teams, 10);
    assert.equal(host.rooms.league.total, 45);
    assert.equal(new Set(students.map(c => c.room.r.id + '-' + c.room.me)).size, 30);
    students.forEach((c, i) => {
      const { r, me } = c.room, team = schedule.teams[Math.floor(i / 3)];
      const pair = expected.find(g => g.red === team || g.blue === team);
      assert.equal(r.id, pair.court);
      assert.equal(r.match.id, pair.id);
      assert.equal(r.slots[me].n, roster[i]);
      assert.equal(me, (pair.red === team ? 0 : 3) + (i % 3 - (round - 1) % 3 + 3) % 3);
      if (me % 3 === 0) starts[i]++;
      assert.equal(r.slots[me].ready, false);
      c.s = null;
      c.send({ t: 'ready', value: true });
    });
    await until('準備', () => host.rooms.league.round === round && host.rooms.l.every(r => r.slots.every(s => s.ready)));
    const begun = performance.now();
    host.send({ t: 'startall', classId, round });
    await until('循環賽開賽', () => students.every(c => c.s?.p === 'play'));
    assert.equal(new Set(students.map(c => c.s.game)).size, 5);
    for (const c of students) {
      assert.equal(c.go.game, c.s.game);
      assert.ok(!games.has(c.s.game));
      assert.deepEqual(c.s.h, [1, 1, 1, 1, 1, 1]);
      assert.equal(c.go.opt.timed, true);
      c.last = 0;
    }
    for (const c of students) games.add(c.s.game);
    measuring = true;
    timer = setInterval(() => students.forEach(fly), 1000 / 60);
    await until('各場記分', () => host.rooms.league.finished && students.every(c => c.s?.p === 'end'), 110000);
    clearInterval(timer);
    measuring = false;
    const result = await board();
    assert.equal(result.league.done, round * 5);
    assert.equal(result.league.complete, round === 9);
    assert.equal(result.history.length, round * 5);
    assert.ok(!JSON.stringify(result).includes('同學'));
    for (const r of result.rooms) {
      assert.equal(r.online, 6);
      assert.equal(r.match.round, round);
      assert.ok(!pairs.has(r.match.id));
      pairs.add(r.match.id);
      assert.deepEqual(result.league.scores[r.match.id], r.sc);
      assert.deepEqual(r.sc, students.find(c => c.room.r.id === r.id).s.sc);
      assert.ok(r.sc[0] > 0);
    }
    const table = standings(schedule, result.league.scores);
    assert.equal(table.done, pairs.size);
    assert.ok(table.rows.every(row => row.played === round));
    console.log('第', round, '輪完賽', pairs.size, '/ 45 場，', ((performance.now() - begun) / 1000).toFixed(1), '秒');
    if (round < 9) host.send({ t: 'leagueNext', classId, round });
  }
  assert.equal(games.size, 45);
  assert.equal(pairs.size, 45);
  assert.deepEqual(starts, Array(30).fill(3));
  const { league } = await board();
  const csv = leagueCSV(schedule, league.scores);
  assert.equal(csv.split('\r\n\r\n')[0].split('\r\n').length, 46);
  assert.ok(!csv.includes('同學'));
  assert.ok(standings(schedule, league.scores).rows.every(row => row.played === 9));
  host.send({ t: 'resetClass', classId, round: 9 });
  await until('回到入口', () => !host.rooms.league && students.every(c => c.closed));
  const cleared = await board();
  assert.equal(cleared.league, undefined);
  assert.equal(cleared.history.length, 0);
  console.log('30 位各輪 3 次前鋒。45 組配對不重複，積分、賽果、匿名與清除均通過。');
}

async function run() {
  const campus = await listen(hub), classroom = await listen(school);
  assert.notEqual(campus, classroom);
  const status = () => json(campus + '/api/status');
  const board = () => json(classroom + '/api/scoreboard');
  assert.deepEqual(await status(), { online: false, url: null });
  const host = connect(classroom, { host: true, code: school.code });
  await until('主控登入', () => host.hi?.host);
  host.send({ t: 'campusPair', origin: campus, key });
  await until('主控配對', () => host.campus?.campus.ready);
  assert.deepEqual(await status(), { online: true, url: '/student' });
  const opt = { court: 'small', mode: 'standard', minutes: 1, sets: 1, timed: true, goal: 'easy', ai: 0 };
  host.send({ t: 'prepare', count: 5, roster, assignment: tournament ? 'league' : 'random', opt });
  await until('建立五場', () => host.rooms?.l.length === 5);
  const { classId } = host.rooms;
  // 比照學生書籤先確認上線，再從同一個入口讀取遊戲。
  const page = await fetch(campus + '/student', { redirect: 'error', signal: AbortSignal.timeout(5000) });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /window\.__CAMPUS__=1/);
  const students = roster.map(name => connect(campus, { name }));
  await until('學生登入', () => students.every(c => c.hi?.classId === classId));
  students.forEach((c, i) => {
    assert.equal(c.hi.host, false);
    assert.deepEqual(c.hi.roster, roster);
    c.send({ t: tournament ? 'quickjoin' : 'wait', name: roster[i], classId });
  });
  if (tournament) return playLeague(host, students, classId, board);
  await until('全班報到', () => host.rooms.waiting.length === 30 && students.every(c => c.waiting?.name));
  assert.equal((await board()).waitingCount, 30);
  host.send({ t: 'shuffle', classId });
  await until('全班入座', () => students.every(c => c.room?.seat && c.room.r.slots.every(Boolean)));
  assert.equal(new Set(students.map(c => c.room.r.id + '-' + c.room.me)).size, 30);
  students.forEach((c, i) => {
    assert.equal(c.room.r.slots[c.room.me].n, roster[i]);
    c.send({ t: 'ready', value: true });
  });
  await until('全班準備', () => host.rooms.l.length === 5 && host.rooms.l.every(r => r.slots.every(s => s.ready)));
  host.send({ t: 'startall', classId });
  await until('五場開賽', () => students.every(c => c.s?.p === 'play'));
  assert.equal(new Set(students.map(c => c.s.game)).size, 5);
  for (const c of students) {
    assert.equal(c.go.game, c.s.game);
    assert.deepEqual(c.go.opt, opt);
    assert.deepEqual(c.s.h, [1, 1, 1, 1, 1, 1]);
  }
  const initial = await board();
  assert.equal(initial.rooms.length, 5);
  assert.equal(initial.campusUrl, campus + '/');
  assert.ok(initial.rooms.every(r => r.p === 'play' && r.online === 6 && r.opt.court === 'small'));
  const start = performance.now();
  measuring = true;
  timer = setInterval(() => students.forEach(fly), 1000 / 60);
  // 和投影頁一樣每秒取得匿名比分，不限制電腦速度或網路延遲。
  let projection = initial;
  do {
    await wait(1000);
    if (failure) throw failure;
    const next = await board();
    assert.equal(next.rooms.length, 5);
    for (const r of next.rooms) {
      const prev = projection.rooms.find(other => other.id === r.id);
      assert.ok(prev && r.p === 'play' && r.tm <= prev.tm && r.online === 6);
      assert.ok(r.sc.every((n, i) => Number.isInteger(n) && n >= prev.sc[i]));
    }
    projection = next;
  } while (performance.now() - start < 12000);
  measuring = false;
  const seconds = (performance.now() - start) / 1000;
  const lag = Math.max(...students.map(c => c.seq - c.s.a));
  const sent = students.map(c => c.seq);
  await until('各席確認操作', () => students.every((c, i) => sent[i] > 0 && c.s.a >= sent[i]));
  await until('各場投影進球', async () => (await board()).rooms.filter(r => r.sc[0] > 0).length === 5);
  host.send({ t: 'hold', value: true, classId });
  await until('全班集合', () => students.every(c => c.s.held));
  const held = await board(), ticks = students.map(c => c.s.k);
  assert.equal(held.held, true);
  assert.equal(held.rooms.length, 5);
  assert.ok(!JSON.stringify(held).includes('同學'));
  for (const c of students) {
    const room = held.rooms.find(r => r.id === c.room.r.id);
    assert.deepEqual(room.sc, c.s.sc);
    assert.equal(room.tm, c.s.tm);
    assert.ok(room.sc[0] > 0 && room.tm < initial.rooms.find(r => r.id === room.id).tm);
    assert.ok(c.s.d.flat().every(Number.isFinite));
  }
  await wait(500);
  assert.deepEqual((await board()).rooms, held.rooms);
  assert.deepEqual(students.map(c => c.s.k), ticks);
  host.send({ t: 'hold', value: false, classId });
  await until('繼續比賽', () => students.every((c, i) => !c.s.held && c.s.k > ticks[i] && c.s.a > sent[i]));
  const leaving = students.filter(c => c.room.me === 1);
  const pilots = students.filter(c => c.room.me === 0);
  assert.equal(leaving.length, 5);
  leaving.forEach(c => c.send({ t: 'leave', uid: c.room.r.uid }));
  await until('每場由一台 AI 補位', () => leaving.every(c => c.left?.uid === c.room.r.uid) &&
    pilots.every(c => c.s.h[1] === 0 && c.s.h.filter(Boolean).length === 5));
  // 離席前只做垂直運動，驗證接手者真的有水平移動。
  const positions = pilots.map(c => c.s.d[1]);
  await until('五台 AI 開始移動', () => pilots.every((c, i) => [0, 2].some(k => positions[i][k] !== c.s.d[1][k])));
  const resumed = await board();
  assert.equal(resumed.held, false);
  assert.equal(resumed.rooms.length, 5);
  assert.ok(resumed.rooms.every(r => r.online === 5 && r.offline === 0 && r.p === 'play'));
  clearInterval(timer);
  host.send({ t: 'stopall', classId });
  await until('停賽', () => host.rooms.l.length === 5 && host.rooms.l.every(r => r.state === 'lobby'));
  host.send({ t: 'resetClass', classId });
  await until('結束班級', () => host.rooms.l.length === 0 && students.every(c => c.left || c.closed));
  assert.equal((await board()).rooms.length, 0);
  closing = true;
  host.ws.close();
  await until('主控登出後入口下線', async () => !(await status()).online &&
    clients.every(c => c.ws.readyState === WebSocket.CLOSED));
  assert.ok(gaps.length);
  gaps.sort((a, b) => a - b);
  console.log('固定入口 30 人、5 場、集合恢復、AI 補位、登出均通過',
    seconds.toFixed(2) + ' 秒，學生快照合計', Math.round(bytes / seconds / 1024), 'KiB/s',
    '間隔中位數', gaps[gaps.length >> 1].toFixed(1), 'ms，p99', gaps[Math.floor(gaps.length * 0.99)].toFixed(1),
    'ms，取樣結束時單人最多待確認', lag, '筆');
}
try {
  await run();
} finally {
  closing = true;
  clearInterval(timer);
  for (const c of clients) c.ws.terminate();
  try { await school.close(); }
  finally { await hub.close(); }
}
