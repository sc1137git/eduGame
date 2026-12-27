import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  roundRobin, standings, recorded, leagueCSV, leaguePrint,
} from '../src/round-robin-model.js';

test('單循環｜4、5、10 隊投影範例，30 人每隊 3 人共打 45 場', () => {
  const first = roundRobin(4, 2);
  assert.deepEqual(first.rounds.map(r => r.games.map(g => g.red + g.blue)), [
    ['AB', 'CD'], ['BC', 'DA'], ['AC', 'DB'],
  ]);
  assert.equal(first.total, 6);
  assert.equal(first.batches, 1);
  assert.equal(roundRobin(4, 1).batches, 2);
  const odd = roundRobin(5, 2);
  assert.deepEqual(odd.rounds.map(r => r.bye), ['E', 'B', 'A', 'C', 'D']);
  assert.equal(odd.total, 10);
  const full = roundRobin(10, 5);
  assert.equal(full.total, 45);
  assert.equal(full.rounds.length, 9);
  assert.equal(full.batches, 1);
  for (const invalid of [1, 1.5, 4.2, 25, -2, null, NaN, '4']) assert.throws(() => roundRobin(invalid, 3), RangeError);
  for (const invalid of [0, -2, 1.5, 13, Infinity, '2']) assert.throws(() => roundRobin(4, invalid), RangeError);
});

test('單循環｜所有 2 到 24 隊與 1 到 12 個場地組合，對手不重複、輪空平均、紅藍平衡且同批無場地衝突', () => {
  for (let teams = 2; teams <= 24; teams++) {
    for (let courts = 1; courts <= 12; courts++) {
      const schedule = roundRobin(teams, courts), ids = new Set(), byes = [];
      const balance = Object.fromEntries(schedule.teams.map(t => [t, 0]));
      assert.equal(schedule.teams.length, teams);
      assert.equal(schedule.rounds.length, teams - 1 + (teams % 2));
      for (const { games, bye } of schedule.rounds) {
        const current = [], fields = new Set();
        assert.equal(games.length, Math.floor(teams / 2));
        if (bye !== null) { byes.push(bye); current.push(bye); }
        for (const { id, red, blue, court, batch } of games) {
          const slot = batch + '/' + court;
          assert.equal(id, [red, blue].sort().join(''));
          assert.ok(!ids.has(id));
          assert.ok(!fields.has(slot));
          assert.ok(1 <= batch && batch <= schedule.batches);
          assert.ok(1 <= court && court <= courts);
          ids.add(id);
          fields.add(slot);
          current.push(red, blue);
          balance[red]++;
          balance[blue]--;
        }
        assert.deepEqual(current.sort(), schedule.teams);
      }
      assert.equal(ids.size, teams * (teams - 1) / 2);
      assert.deepEqual(byes.sort(), teams % 2 ? schedule.teams : []);
      for (const count of Object.values(balance)) assert.equal(Math.abs(count), teams % 2 ? 0 : 1);
    }
  }
});

test('單循環｜雙方都填才算完賽，0 比 0 是和局，場地數改變時保留原有比分', () => {
  const s = roundRobin(4, 1);
  for (const pair of [null, [], [0], [0, null], ['', 2], [-1, 0], [1.5, 0], [12, 1000], [1, 2, 3]]) assert.ok(!recorded(pair));
  assert.equal(standings(s, { AB: [0, null] }).done, 0);
  const scores = { AB: [2, 1], CD: [0, 0], AD: [2, 1], BC: [null, 2], XX: [10, 0] };
  const result = standings(s, scores);
  assert.equal(result.done, 3);
  assert.deepEqual(result, standings(roundRobin(4, 6), scores));
  assert.deepEqual(result.rows.map(r => [r.team, r.played, r.points, r.diff]), [
    ['D', 2, 4, 1], ['A', 2, 3, 0], ['C', 1, 1, 0], ['B', 1, 0, -1],
  ]);
  assert.deepEqual(result.rows[0], {
    team:'D', rank:1, played:2, won:1, drawn:1, lost:0, goals:2, against:1, diff:1, points:4,
  });
  scores.AD = [1, 2];
  assert.equal(standings(s, scores).rows[0].points, 6);
});

test('單循環｜同分先比淨勝球、再比進球、仍同分並列。輪空沒有積分', () => {
  const s = roundRobin(5, 2);
  const rank = scores => standings(s, scores).rows.map(r => [r.team, r.rank]);
  assert.equal(standings(s, {}).rows[0].rank, '');
  assert.deepEqual(rank({ AB: [0, 0], CD: [2, 2] }), [['C', 1], ['D', 1], ['A', 3], ['B', 3], ['E', 5]]);
  assert.deepEqual(rank({ AB: [4, 3], CD: [2, 0] }), [['C', 1], ['A', 2], ['E', 3], ['B', 4], ['D', 5]]);
  for (const count of [2, 5, 10, 23, 24]) {
    const schedule = roundRobin(count, 2);
    const all = Object.fromEntries(schedule.rounds.flatMap(r => r.games.map(g => [g.id, [0, 0]])));
    for (const row of standings(schedule, all).rows) {
      assert.equal(row.played, count - 1);
      assert.equal(row.points, count - 1);
      assert.equal(row.rank, 1);
    }
  }
});

test('單循環｜CSV 和列印包含完整賽程、批次、輪空和積分。空白與 0 分分開處理', () => {
  const s = roundRobin(5, 1), scores = { AB: [2, 0], CD: [0, null] };
  const csv = leagueCSV(s, scores), sheet = leaguePrint(s, scores);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv.split('\r\n\r\n')[0].split('\r\n').length, 11);
  assert.match(csv, /1,1,1,A,B,2,0,E/);
  assert.match(csv, /1,2,1,C,D,0,,/);
  assert.match(csv, /1,A,1,1,0,0,2,0,2,3/);
  assert.match(sheet, /已登錄 1／10 場/);
  assert.match(sheet, /<td>A<\/td><td>B<\/td><td>2<\/td><td>0<\/td><td>E<\/td>/);
  const big = roundRobin(24, 1);
  assert.equal(leagueCSV(big, {}).split('\r\n\r\n')[0].split('\r\n').length, 277);
  assert.equal((leaguePrint(big, {}).match(/<tr>/g) || []).length, 276 + 24 + 2);
});

// 搭配現有瀏覽器測試環境。只載入原始教具，無須啟動教室或建置。
if (process.env.CHUANHUAN_LEAGUE_BROWSER === '1') {
  test('單循環｜隱藏頁初始化、輪次、登分、復原、列印、匯出及窄螢幕', async t => {
    const { createRequire } = await import('node:module');
    const { chromium } = createRequire(import.meta.url)('playwright');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    const fixture = `<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8">
      <link rel="stylesheet" href="teacher.css"><link rel="stylesheet" href="round-robin.css">
      <main class="wrap workspace"><section id="league" hidden></section></main>
      <script type="module">
        import {mountLeague} from './round-robin.js';
        const root = document.getElementById('league');
        mountLeague(root);
        root.hidden = false;
      </script></html>`;
    await page.addInitScript(() => {
      window.print = () => { window.top.printData = document.body.innerText; };
    });
    await page.route('**/*', route => {
      const name = new URL(route.request().url()).pathname.slice(1);
      if (!name) return route.fulfill({ contentType: 'text/html', body: fixture });
      if (!['round-robin.js', 'round-robin-model.js', 'round-robin.css', 'teacher.css'].includes(name)) return route.abort();
      return route.fulfill({ contentType: name.endsWith('.js') ? 'text/javascript' : 'text/css',
        body: readFileSync(new URL('../src/' + name, import.meta.url), 'utf8') });
    });
    await page.goto('http://league.invalid/');
    const text = id => page.textContent('#rr-' + id);
    const demo = i => page.click('[data-demo="' + i + '"]');
    const field = (side, id = 'AB') => page.locator('input[data-id="' + id + '"][data-side="' + side + '"]');
    const fits = async () => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    assert.match(await text('total'), /共 6 場/);
    assert.ok(await page.locator('#league').evaluate(el => el.offsetHeight <= 510));
    await page.click('#rr-reveal');
    assert.match(await text('answer'), /4 × 3 ÷ 2 ＝ 6 場/);
    assert.equal(await page.isVisible('#rr-answer'), true);
    await page.click('#rr-next');
    assert.equal(await page.isVisible('#rr-answer'), false);
    assert.equal(await text('round'), '第 2 輪');
    await page.click('[data-team="B"]');
    assert.equal(await page.inputValue('#rr-team'), 'B');
    await page.click('[data-round="2"]');
    assert.equal(await text('round'), '第 3 輪');
    await demo(1);
    assert.match(await text('bye'), /E 隊輪空/);
    await demo(2);
    assert.match(await text('total'), /共 45 場/);
    assert.equal(await page.locator('.rr-match').count(), 5);
    await demo(0);
    await page.click('#rr-info summary');
    await field(0).fill('２');
    assert.equal(await field(0).inputValue(), '2');
    assert.match(await text('progress'), /0／6/);
    await field(1).fill('-1');
    assert.match(await text('feedback'), /整數/);
    await field(1).fill('0');
    assert.match(await text('progress'), /1／6/);
    assert.equal(await page.textContent('#rr-ranking tbody tr:first-child td:last-child'), '3');
    await page.selectOption('#rr-select', '1');
    await page.selectOption('#rr-select', '0');
    assert.equal(await field(0).inputValue(), '2');
    await demo(1);
    assert.equal(await field(0).inputValue(), '');
    await demo(0);
    await demo(3);
    await page.selectOption('#rr-courts', '1');
    assert.match(await text('matches'), /第 2 批/);
    assert.equal(await field(1).inputValue(), '0');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#rr-download')]);
    assert.match(readFileSync(await download.path(), 'utf8'), /1,1,1,A,B,2,0/);
    await page.click('#rr-print');
    await page.waitForFunction(() => window.printData?.includes('已登錄 1／6 場'));
    await page.reload();
    await page.click('#rr-info summary');
    assert.equal(await field(0).inputValue(), '2');
    page.once('dialog', d => d.dismiss());
    await page.click('#rr-clear');
    assert.equal(await field(0).inputValue(), '2');
    page.once('dialog', d => d.accept());
    await page.click('#rr-clear');
    assert.equal(await field(0).inputValue(), '');
    await demo(3);
    await page.selectOption('#rr-count', '24');
    await page.selectOption('#rr-courts', '1');
    assert.equal(await page.locator('.rr-match').count(), 12);
    for (const width of [1366, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 768 });
      await fits();
    }
    assert.deepEqual(errors, []);
  });
}
