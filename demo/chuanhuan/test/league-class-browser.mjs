// 先 npm run build，再 node test/league-class-browser.mjs。加入 --quick 可略過三輪完賽。
// 每輪以伺服器實際時間跑滿一分鐘，不修改時鐘、模擬狀態、比分或前端收到的封包。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
import { createClassroom } from '../dist/server.mjs';
import { leagueCSV, roundRobin, rowValues, standings } from '../src/round-robin-model.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const quick = process.argv.includes('--quick');
const server = createClassroom(), errors = [];
const schedule = roundRobin(4, 2);
const roster = Array.from({ length: 10 }, (_, i) => '試飛班' + (i + 1) + '號');
const scores = {};
let browser, origin, host, board;

async function open(path, width = 1152, height = 720) {
  // newPage 各自建立 context，三人有各自的座位票、儲存空間和連線。
  const p = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(25000);
  p.on('pageerror', e => errors.push(path + ' ' + e.message));
  p.on('crash', () => errors.push(path + ' 分頁異常關閉'));
  await p.addInitScript(() => {
    localStorage.setItem('chuanhuan.set', JSON.stringify({ gfx: 'low', volume: 0, voice: false }));
  });
  await p.goto(origin + path);
  return p;
}

function anonymous(text) {
  for (const name of roster) assert.ok(!text.includes(name), '投影、API 和 CSV 不應包含個人姓名');
}

async function data() {
  const response = await fetch(origin + '/api/scoreboard', { signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200);
  const text = await response.text();
  anonymous(text);
  return JSON.parse(text);
}

async function until(label, check, timeout = 25000) {
  const end = Date.now() + timeout;
  do {
    assert.deepEqual(errors, []);
    const info = await data();
    if (check(info)) return info;
    await wait(timeout > 25000 ? 1000 : 150);
  } while (Date.now() < end);
  assert.fail(label + ' 逾時');
}

async function confirm(selector) {
  await host.click(selector);
  await host.click('#confirmGo');
}

function checkRound(info, round) {
  const l = info.league;
  assert.equal(info.assignment, 'league');
  assert.deepEqual([l.teams, l.round, l.rounds, l.total], [4, round, 3, 6]);
  assert.equal(info.rooms.length, 2);
  const fixtures = schedule.rounds[round - 1].games;
  for (const game of fixtures) {
    const room = info.rooms.find(r => r.match?.court === game.court);
    assert.ok(room, '找不到場地 ' + game.court);
    const { red, blue, id } = room.match;
    assert.deepEqual([room.match.round, red, blue, id], [round, game.red, game.blue, game.id]);
    assert.deepEqual([room.opt.mode, room.opt.court, room.opt.minutes, room.opt.timed],
      ['standard', 'small', 1, true]);
  }
}

async function prepare(names) {
  await host.waitForSelector('#hPrepare');
  await host.fill('#hPlayers', String(names.length));
  await host.check('#hLeague');
  if (!await host.isVisible('#hNames')) await host.click('#hNamesBox summary');
  await host.fill('#hNames', names.join('\n'));
  await host.click('#hPrepare');
  const info = await until('建立班級單循環', d => d.rooms.length === 2);
  checkRound(info, 1);
  assert.equal(info.league.done, 0);
  assert.deepEqual(info.history, []);
  assert.ok(info.rooms.every(r => r.state === 'lobby' && !r.online && !r.offline));
  await board.waitForSelector('#league');
}

function position(player, round) {
  const { team, index } = player;
  const game = schedule.rounds[round - 1].games.find(g => [g.red, g.blue].includes(team));
  const blue = game.blue === team;
  const role = (index % 3 + 3 - (round - 1)) % 3;
  return { slot: (blue ? 3 : 0) + role, game, color: blue ? '藍隊' : '紅隊', job: role ? '防守' : '前鋒' };
}

async function join({ p, name }) {
  await p.waitForSelector('#entryRoster');
  await p.waitForFunction(value => [...document.querySelector('#entryRoster').options]
    .some(o => o.value === value && !o.disabled), name);
  await p.selectOption('#entryRoster', name);
  assert.match(await p.innerText('#entryQuick'), /加入固定隊/);
  assert.equal(await p.locator('#entryRooms [data-entry="join"]:visible').count(), 0);
  await p.click('#entryQuick');
  await p.waitForSelector('#room');
}

async function seat(player, round) {
  const { p, team, name } = player;
  const { slot, color, job } = position(player, round);
  await p.waitForSelector('#room');
  await p.waitForSelector('#tms .me[data-k="' + slot + '"]');
  assert.ok((await p.innerText('#tms .me')).includes(name));
  const role = (await p.innerText('#myRole')).replace(/\s/g, '');
  for (const expected of [team + '隊', color, job]) assert.ok(role.includes(expected), role + ' 缺少 ' + expected);
  assert.equal(await p.locator('#tms .slot:not(.me):disabled').count(), 5);
  assert.equal(await p.getAttribute('#seatReady', 'aria-pressed'), 'false');
  await p.click('#seatReady');
  await p.waitForSelector('#seatReady[aria-pressed=true]');
}

async function ready(players, round) {
  await Promise.all(players.map(player => seat(player, round)));
  const info = await until('全員準備', d => d.rooms.reduce((n, r) => n + r.ready, 0) === players.length);
  checkRound(info, round);
  assert.deepEqual(info.league.scores, scores);
  for (const room of info.rooms) {
    const n = players.filter(player => position(player, round).game.id === room.match.id).length;
    assert.deepEqual([room.state, room.online, room.ready], ['lobby', n, n]);
  }
}

async function verifyGame(player, players, round) {
  const { p, name } = player;
  const { slot, game } = position(player, round);
  await p.waitForFunction(() => window.__game.S?.meta?.p === 'play');
  const state = await p.evaluate(() => {
    const { S } = window.__game;
    return { local: !!S.local, slot: S.slot, names: S.names, human: S.meta.h, small: S.cfg.small, game: S.game };
  });
  assert.equal(state.local, false);
  assert.equal(state.small, true);
  assert.equal(state.slot, slot);
  assert.equal(state.names[slot], name);
  const human = Array(6).fill(0);
  for (const other of players) {
    const pos = position(other, round);
    if (pos.game.id !== game.id) continue;
    assert.equal(state.names[pos.slot], other.name);
    human[pos.slot] = 1;
  }
  assert.deepEqual(state.human, human, '每位真人在指定位置，其餘空位由 AI 補足');
  if (player.lastGame !== state.game) {
    if (slot % 3 === 0) player.turns++;
    player.lastGame = state.game;
  }
}

async function start(players, round) {
  await host.click('#hAll');
  await board.waitForSelector('#matches .match.live:nth-child(2)');
  await Promise.all(players.map(player => verifyGame(player, players, round)));
  const info = await until('兩場都已開賽', d => d.rooms.every(r => r.state === 'play' && r.p === 'play'));
  checkRound(info, round);
  assert.equal(await host.locator('#hLeagueNext:enabled:visible').count(), 0);
  const teams = await board.locator('#matches .match').evaluateAll(items => items.map(el =>
    ['.red', '.blue'].map(sel => el.querySelector('.teams ' + sel).textContent.replace(/\s/g, ''))));
  assert.deepEqual(teams, schedule.rounds[round - 1].games.map(g => [g.red + '隊', g.blue + '隊']));
  anonymous(await board.innerText('body'));
}

async function disconnect(p) {
  await p.context().setOffline(true);
  await p.evaluate(() => window.__game.net.ws.close());
  await p.waitForSelector('#recover');
  await until('座位保留重連', d => d.rooms.some(r => r.offline === 1));
}

async function reconnect(p) {
  await p.context().setOffline(false);
  await p.waitForFunction(() => window.__game.net.up);
}

async function holdAndResume(players) {
  await host.click('#hHold');
  await Promise.all(players.map(({ p }) => p.waitForSelector('#collect')));
  await board.waitForSelector('#held');
  const before = await data();
  assert.ok(before.held);
  const pilot = players[0];
  const tick = await pilot.p.evaluate(() => window.__game.S.meta.k);
  await disconnect(pilot.p);
  await reconnect(pilot.p);
  await pilot.p.waitForSelector('#collect');
  const after = await data();
  assert.deepEqual(after.rooms.map(r => r.tm), before.rooms.map(r => r.tm));
  assert.deepEqual(after.rooms.map(r => r.sc), before.rooms.map(r => r.sc));
  assert.equal(await pilot.p.evaluate(() => window.__game.S.meta.k), tick);
  await host.click('#hHold');
  await pilot.p.waitForFunction(k => !window.__game.S.held && window.__game.S.meta.k > k, tick);
  await verifyGame(pilot, players, 1);
  await board.waitForSelector('#held', { state: 'hidden' });
}

async function checkFixtures(round) {
  await board.selectOption('#leagueRound', String(round));
  for (const game of schedule.rounds[round - 1].games) {
    const row = board.locator('#leagueFixtures [data-game="' + game.id + '"]');
    assert.equal((await row.locator('.red').innerText()).replace(/\s/g, ''), game.red + '隊');
    assert.equal((await row.locator('.blue').innerText()).replace(/\s/g, ''), game.blue + '隊');
    assert.equal(await row.locator('b').innerText(), scores[game.id]?.join('：') ?? '對');
  }
}

async function download(p, selector) {
  const [file] = await Promise.all([p.waitForEvent('download'), p.click(selector)]);
  try {
    const csv = await readFile(await file.path(), 'utf8');
    anonymous(csv);
    assert.equal(csv, leagueCSV(schedule, scores));
  } finally {
    await file.delete();
  }
}

async function finish(players, round) {
  const info = await until('第 ' + round + ' 輪完賽', d => d.league.finished, 100000);
  checkRound(info, round);
  assert.equal(info.league.complete, round === 3);
  assert.equal(info.league.done, 2 * round);
  assert.equal(info.history.length, 2 * round);
  for (const room of info.rooms) {
    assert.equal(room.state, 'end');
    assert.equal(room.tm, 0);
    const { id } = room.match;
    assert.ok(!Object.hasOwn(scores, id), '兩隊不重複交手');
    assert.ok(room.sc.every(n => Number.isInteger(n) && n >= 0));
    scores[id] = room.sc;
  }
  assert.deepEqual(info.league.scores, scores);
  for (const r of info.history) assert.deepEqual(r.sc, scores[r.match.id]);
  await Promise.all(players.map(async player => {
    const { p } = player, { game } = position(player, round);
    await p.waitForSelector('#leagueEnd');
    assert.deepEqual(await p.evaluate(() => window.__game.S.meta.sc), scores[game.id]);
  }));
  await board.waitForSelector('#leagueBoard');
  await board.waitForSelector('#leagueRanking tbody tr:nth-child(4)');
  const ranks = await board.locator('#leagueRanking tbody tr').evaluateAll(rows =>
    rows.map(row => [...row.cells].map(cell => cell.textContent)));
  const expected = standings(schedule, scores);
  assert.deepEqual(ranks, expected.rows.map(r => rowValues(r).map(String)));
  for (const r of expected.rows) {
    assert.equal(r.played, round);
    assert.equal(r.points, 3 * r.won + r.drawn);
  }
  await checkFixtures(round);
  anonymous(await board.innerText('body'));
  console.log('第 ' + round + ' 輪完賽，學生端、記分板、積分榜與賽果相符。');
}

async function playLeague(players) {
  for (let round = 1; round <= 3; round++) {
    await ready(players, round);
    await start(players, round);
    if (round === 1) await holdAndResume(players);
    if (quick) {
      await confirm('#hStop');
      await Promise.all(players.map(({ p }) => p.waitForSelector('#room')));
      const stopped = await data();
      assert.equal(stopped.league.done, 0);
      assert.equal(await host.isDisabled('#hLeagueNext'), true);
      return;
    }
    await finish(players, round);
    if (round === 3) break;
    // 第 1 輪 A 隊在場地 1，第 2 輪換到場地 2。舊座位票必須能找回新場地。
    if (round === 1) await disconnect(players[0].p);
    await host.click('#hLeagueNext');
    await until('換輪', d => d.league.round === round + 1);
    if (round === 1) await reconnect(players[0].p);
    await board.waitForSelector('#overview');
  }
  assert.deepEqual(players.map(p => p.turns), [1, 1, 1]);
  assert.deepEqual(Object.keys(scores).sort(), ['AB', 'AC', 'AD', 'BC', 'BD', 'CD']);
  await host.waitForSelector('#hLeagueNext', { state: 'hidden' });
  assert.equal(await host.isDisabled('#hAll'), true);
  for (let i = 1; i <= 3; i++) await checkFixtures(i);
  await download(host, '#hCSV');
  await download(board, '#leagueCSV');
  await board.click('#past');
  await board.waitForSelector('#games .history:nth-child(6)');
  assert.equal(await board.locator('#games .history').count(), 6);
  anonymous(await board.innerText('body'));
  await board.click('#league');
  console.log('三位學生各一次前鋒，六組對戰完整。主控與記分板 CSV 一致且不含學生姓名。');
}

async function reset() {
  await confirm('#hReset');
  const info = await until('清除課堂', d => !d.rooms.length);
  assert.ok(!info.league);
  assert.deepEqual(info.history, []);
  await board.waitForSelector('#league', { state: 'hidden' });
  await board.waitForSelector('#welcome');
}

async function newClass(players) {
  // 舊班的學生斷線後才結束課堂。新班重用姓名與場地編號，也不可誤用先前的座位。
  const previous = players[0].p;
  await disconnect(previous);
  await reset();
  for (const { p } of players.slice(1)) await p.waitForSelector('#entryName');
  for (const id of Object.keys(scores)) delete scores[id];
  await prepare(roster.slice(0, 7));
  await reconnect(previous);
  for (const { p } of players) {
    await p.waitForSelector('#entryRoster');
    assert.equal(await p.inputValue('#entryRoster'), '');
    assert.equal(await p.locator('#entryRoster option').count(), 8);
    assert.equal(await p.isVisible('#room'), false);
  }
  assert.ok((await data()).rooms.every(r => !r.online && !r.offline));
  // 第 7 人獨自加入 C 隊，D 隊及 A 對 B 的整場都由電腦代打。
  const solo = { p: previous, name: roster[6], team: 'C', index: 6, turns: 0 };
  await join(solo);
  await ready([solo], 1);
  await start([solo], 1);
  const info = await data();
  assert.deepEqual(info.rooms.map(r => r.online), [0, 1]);
  await confirm('#hStop');
  await previous.waitForSelector('#room');
  assert.equal((await data()).league.done, 0);
  await reset();
  console.log('跨班清除座位與賽果、整場 AI 補位和中途停賽通過。');
}

try {
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  origin = 'http://127.0.0.1:' + server.srv.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader'],
  });
  host = await open('/host');
  await host.fill('#teacherCode', server.code);
  await host.click('#authGo');
  await host.waitForSelector('#qr svg');
  board = await open('/scoreboard?show=join&auto=1', 1366, 768);
  await board.waitForSelector('#welcome');
  await prepare(roster);
  await board.waitForFunction(() => document.querySelector('#welcome').textContent.includes('加入固定隊'));
  await board.click('#league');
  for (let i = 1; i <= 3; i++) await checkFixtures(i);
  await board.click('#join');
  const players = await Promise.all([0, 4, 8].map(async (index, i) => ({
    p: await open('/student', 640, 480), index, team: 'ABC'[i], name: roster[index], turns: 0,
  })));
  await join(players[0]);
  await players[1].p.waitForSelector('#entryRoster option[value="' + roster[0] + '"]:disabled', { state: 'attached' });
  await Promise.all(players.slice(1).map(join));
  console.log('三個獨立學生瀏覽器已依名單固定入座。' + (quick ? '快速模式略過三輪完賽。' : '開始三輪實時計時。'));
  await playLeague(players);
  await newClass(players);
  assert.deepEqual(errors, []);
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
