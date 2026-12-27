// 以真實記分板頁面檢查 30 人單循環、舊班切換和最大賽程。測試資料不會送往外站。
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createClassroom } from '../dist/server.mjs';
import { roundRobin, standings, rowValues, leagueCSV } from '../src/round-robin-model.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
const school = createClassroom();
const errors = [];
const p = await browser.newPage({ viewport: { width: 1366, height: 768 }, locale: 'zh-TW' });
p.setDefaultTimeout(15000);
p.on('pageerror', e => errors.push(e.message));
await p.addInitScript(() => {
  window.print = () => {
    window.parent.printed = document.body.innerText;
    window.dispatchEvent(new Event('afterprint'));
  };
});
function sample(n, round, state) {
  const schedule = roundRobin(n, n / 2), scores = {}, history = [];
  const finished = state === 'end', complete = finished && round === n - 1;
  const opt = { sets: 1, mode: 'standard', timed: true, minutes: 1 };
  const base = { assignment: 'league', teacher: true, urls: ['http://10.0.0.2:8080'], waitingCount: 0 };
  for (let i = 1; i <= round; i++) {
    base.rooms = schedule.rounds[i - 1].games.map((game, j) => {
      const match = { ...game, round: i }, id = j + 31;
      const sc = [(j + i) % 3, j % 2], w = sc[0] === sc[1] ? -1 : sc[0] > sc[1] ? 0 : 1;
      const result = { opt, id, sc, w, match, st: [0, 0], so: 0, name: '不該投影的名字' };
      if (finished || i < round) {
        scores[game.id] = sc;
        history.push({ ...result, round: history.length + 1 });
      }
      return { ...result, online: 6, offline: 0, ready: 5, state, p: state, tm: 42, pe: [0, 0] };
    });
  }
  base.history = history.slice(-120);
  base.league = { teams: n, round, rounds: n - 1, total: schedule.total, done: history.length, scores, finished, complete };
  return base;
}
let snapshot, failed = false;
async function refresh(next) {
  snapshot = next;
  const request = p.waitForResponse(r => r.url().endsWith('/api/scoreboard'));
  await p.evaluate(() => dispatchEvent(new Event('online')));
  await request;
  await p.waitForSelector(failed ? '#offline' : '#connection.ok');
}
async function verifySize() {
  const [w, h, width, height] = await p.evaluate(() => [
    document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight,
  ]);
  assert.ok(w <= width + 1, '記分板寬度 ' + w + ' 大於畫面 ' + width);
  if (width >= 1024 && await p.isHidden('#results')) {
    assert.ok(h <= height + 1, '投影高度 ' + h + ' 大於畫面 ' + height);
  }
}
async function csv(selector) {
  const [download] = await Promise.all([p.waitForEvent('download'), p.click(selector)]);
  const expected = leagueCSV(roundRobin(snapshot.league.teams, snapshot.league.teams / 2), snapshot.league.scores);
  assert.equal(readFileSync(await download.path(), 'utf8'), expected);
}
try {
  school.srv.listen(0, '127.0.0.1');
  await once(school.srv, 'listening');
  const origin = 'http://127.0.0.1:' + school.srv.address().port;
  // 唯一進行的比賽是罰球，未得分前沒有 flags，0.75 秒內仍須看得到舉旗。
  const penBoard = await browser.newPage();
  await penBoard.clock.install({ time: new Date('2026-04-12T06:00:00Z') });
  await penBoard.clock.pauseAt(new Date('2026-04-12T06:00:05Z'));
  const before = sample(2, 1, 'play');
  Object.assign(before.rooms[0], { p: 'pen', pn: { team: 0, live: 1, so: 0, t: 2 } });
  let polls = 0;
  await penBoard.route('**/api/scoreboard', route => {
    polls++;
    return route.fulfill({ json: before });
  });
  await penBoard.goto(origin + '/scoreboard?show=all');
  await penBoard.waitForSelector('#connection.ok', { timeout: 5000 });
  assert.equal(polls, 1);
  before.rooms[0].flags = [{ angle: 180, pending: 0 }, { angle: 0, pending: 0 }];
  Object.assign(before.rooms[0].pn, { live: 0, done: 1, ok: 1 });
  await penBoard.clock.runFor(500);
  await penBoard.getByText('紅 180° 進球', { exact: true }).first().waitFor({ state: 'attached', timeout: 4000 });
  assert.equal(polls, 2);
  await penBoard.close();
  await p.goto(origin + '/scoreboard?show=join&auto=1');
  await p.waitForSelector('#welcome');
  assert.ok(await p.isHidden('#league'));
  await p.route('**/api/scoreboard', route => failed ? route.fulfill({ status: 503 }) : route.fulfill({ json: snapshot }));
  await refresh(sample(10, 1, 'lobby'));
  await p.waitForSelector('#league');
  assert.match(await p.innerText('#welcome ol'), /座號.*加入固定隊.*不用再報到/s);
  await verifySize();
  await refresh(sample(10, 1, 'play'));
  await p.waitForSelector('#overview');
  assert.equal(await p.locator('#matches .live').count(), 5);
  assert.equal(await p.innerText('#matches .match:first-child .teams .red'), 'A 隊');
  assert.equal(await p.innerText('#matches .match:first-child .teams .blue'), 'B 隊');
  await verifySize();
  await p.setViewportSize({ width: 1024, height: 768 });
  await p.waitForFunction(() => document.querySelectorAll('#matches .live').length === 5 && document.querySelector('#paging').hidden);
  await verifySize();
  const tile = p.locator('#matches .match:first-child .bottomline');
  for (const [angle, pending, message] of [[180, 2, '180° 進球'], [90, 1, '90° 待回 1 台'], [0, 0, '0° 可進攻']]) {
    const current = sample(10, 1, 'play');
    for (const room of current.rooms) room.flags = [{ angle, pending }, { angle: 0, pending: 0 }];
    await refresh(current);
    await tile.getByText('紅 ' + message).waitFor();
    assert.match(await tile.innerText(), /藍 0° 可進攻/);
    await verifySize();
  }
  const extended = sample(10, 1, 'play');
  for (const room of extended.rooms) Object.assign(room, {
    opt: { ...room.opt, sets: 3, timed: false }, sn: 3, st: [1, 1], pe: [3, 4],
    flags: [{ angle: 90, pending: 3 }, { angle: 90, pending: 2 }],
  });
  await refresh(extended);
  const court = p.locator('#matches .match:first-child');
  await court.getByText('罰球 3：4').waitFor();
  assert.match(await court.innerText(), /局數 1：1/);
  await verifySize();
  const penalty = structuredClone(extended);
  for (const room of penalty.rooms) Object.assign(room, {
    p: 'pen', pn: { team: 0, ok: 1, t: 1.8, live: 0, done: 1 },
    flags: [{ angle: 180, pending: 0 }, { angle: 0, pending: 0 }],
  });
  await refresh(penalty);
  await tile.getByText('藍 0° 等待').waitFor();
  assert.match(await tile.innerText(), /紅 180° 進球/);
  await verifySize();
  await p.setViewportSize({ width: 1920, height: 1080 });
  await refresh({ ...snapshot, held: true });
  await p.waitForSelector('#held');
  await verifySize();
  await refresh(sample(10, 1, 'play'));
  await p.waitForSelector('#held', { state: 'hidden' });
  await p.click('#join');
  assert.match(await p.innerText('#secondStep'), /觀戰.*賽後.*加入固定隊/);
  await p.click('#all');
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.click('#matches .match:first-child');
  await p.waitForSelector('#spotlight');
  assert.match(await p.innerText('#roomTitle'), /第 1 輪.*場地 1/);
  await verifySize();
  await refresh(sample(10, 1, 'end'));
  await p.waitForSelector('#leagueBoard');
  await verifySize();
  const expected = standings(roundRobin(10, 5), snapshot.league.scores).rows;
  const rows = await p.locator('#leagueRanking tbody tr').evaluateAll(all => all.map(r => [...r.cells].map(c => c.textContent)));
  assert.deepEqual(rows, expected.map(row => rowValues(row).map(String)));
  await p.click('#leagueNext');
  assert.equal(await p.inputValue('#leagueRound'), '2');
  assert.equal(await p.innerText('#leagueFixtures .fixture:first-child b'), '對');
  await p.click('#leagueNow');
  assert.equal(await p.inputValue('#leagueRound'), '1');
  await csv('#leagueCSV');
  await p.click('#leaguePrint');
  await p.waitForFunction(() => window.printed?.includes('已登錄 5／45 場'));
  assert.doesNotMatch(await p.evaluate(() => window.printed), /不該投影/);
  await p.click('#past');
  assert.equal(await p.locator('#games .history').count(), 5);
  assert.match(await p.innerText('#games'), /第 1 輪.*場地 1.*A 隊 對 B 隊/s);
  await csv('#export');
  await p.click('#league');
  failed = true;
  await refresh(snapshot);
  assert.equal(await p.locator('#leagueRanking tbody tr').count(), 10);
  failed = false;
  await refresh(sample(10, 2, 'lobby'));
  await p.waitForSelector('#overview');
  assert.match(await p.innerText('#overviewTitle'), /第 2／9 輪/);
  assert.notEqual(await p.innerText('#matches .match:first-child .teams .blue'), 'B 隊');
  await refresh(sample(10, 9, 'play'));
  await p.waitForFunction(() => document.querySelector('#overviewTitle').textContent.includes('第 9／9 輪'));
  await p.click('#join');
  assert.match(await p.innerText('#secondStep'), /最後一輪.*觀戰/);
  await p.click('#all');
  await refresh(sample(10, 9, 'end'));
  await p.waitForSelector('#leagueBoard');
  assert.match(await p.innerText('#rankingTitle'), /最終/);
  assert.ok(await p.isHidden('#rankPage'));
  await verifySize();
  for (const width of [1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 768 });
    for (const id of ['all', 'join', 'past', 'league']) {
      await p.click('#' + id);
      if (id === 'join') {
        assert.match(await p.innerText('#welcome ol'), /賽程積分/);
        assert.doesNotMatch(await p.innerText('#welcome ol'), /加入固定隊/);
      }
      await verifySize();
    }
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  await refresh(sample(24, 23, 'end'));
  await p.waitForSelector('#rankPage');
  assert.equal(await p.locator('#leagueRanking tbody tr:visible').count(), 12);
  await verifySize();
  await p.click('#rankPage');
  await p.waitForSelector('#leagueRanking tbody tr:nth-child(24)');
  assert.ok(await p.isHidden('#leagueRanking tbody tr:first-child'));
  await verifySize();
  assert.match(await p.innerText('#leagueProgress'), /276／276/);
  await csv('#leagueCSV');
  assert.doesNotMatch(await p.innerText('body'), /不該投影/);
  await refresh({ teacher: true, urls: [], rooms: [], history: [], assignment: 'manual', waitingCount: 0 });
  await p.waitForSelector('#welcome');
  assert.ok(await p.isHidden('#league'));
  assert.equal(await p.locator('#leagueRanking tr').count(), 0);
  assert.match(await p.innerText('#lastStep'), /新手任務/);
  await p.click('#join');
  await refresh(sample(2, 1, 'lobby'));
  await p.waitForSelector('#league');
  failed = true;
  await refresh(snapshot);
  failed = false;
  await refresh(sample(2, 1, 'end'));
  await p.waitForSelector('#leagueBoard');
  assert.ok(await p.isDisabled('#leagueNext'));
  assert.ok(await p.isDisabled('#leaguePrev'));
  assert.equal(await p.locator('#leagueRanking tbody tr:visible').count(), 2);
  assert.deepEqual(errors, []);
  console.log('投影固定隊、積分榜、離線恢復、換輪換班、CSV、列印和 276 場完整匯出通過。');
} finally {
  await browser.close();
  await school.close();
}
