import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Sim, DEFAULTS, DT, emptyInput } from '../src/sim.js';
import { LocalSession, NetSession } from '../src/session.js';
import { LESSONS } from '../src/learn.js';
import { keyLabel } from '../src/student.js';
import { classCSV, formatClock, stageName, scoreLine, studentUrls, localStudentUrl, joinAdvice } from '../src/class-kit.js';
import { actionScope } from '../src/class-actions.js';
import { Classroom } from '../src/classroom.mjs';

test('學生任務｜五關沿用單機主迴圈，提示對應鍵盤，暫停不掉進度', () => {
  const keys = { W: { t: 1 }, S: { t: -1 }, '↑': { p: 1 }, '↓': { p: -1 }, '→': { r: 1 }, '←': { r: -1 }, '放開': {} };
  for (const lv of LESSONS.keys()) {
    const s = new LocalSession({ mode: 'learn', lv }, 0, '小飛');
    assert.equal(s.learn, true);
    assert.equal(s.train, false);
    assert.equal(s.names[0], '小飛');
    s.paused = true;
    const before = structuredClone(s.meta);
    s.update(1, () => assert.fail('暫停時不應讀取輸入'));
    assert.deepEqual(s.meta, before);
    s.paused = false;
    for (let i = 0; i < 300 && !s.meta.lesson.done; i++) {
      const action = s.meta.lesson.action;
      const label = keyLabel(action, 'kb', 'easy');
      assert.ok(keys[label], action);
      // 慢慢看提示，每 0.5 秒才調一次，期間用 30 Hz 更新。
      const input = { ...emptyInput(), ...keys[label] };
      for (let j = 0; j < 15; j++) s.update(2 * DT, () => input);
    }
    assert.equal(s.meta.p, 'end', LESSONS[lv].name);
    assert.equal(s.events.filter(e => e.k === 'end').length, 1);
  }
});

test('學生提示｜三種配置下的手把和觸控與操作方向一致', () => {
  for (const src of ['touch', 'pad']) {
    const stick = src === 'touch' ? '圓盤 ' : '搖桿 ';
    for (const mode of ['easy', 'us', 'jp']) {
      assert.equal(keyLabel('right', src, mode), (mode === 'easy' ? '左' : '右') + stick + '→');
      assert.equal(keyLabel('up', src, mode), (mode === 'us' ? '左' : '右') + stick + '↑');
      assert.equal(keyLabel('back', src, mode), (mode === 'us' ? '右' : '左') + stick + '↓');
      assert.equal(keyLabel('release', src, mode), '放開');
    }
  }
});

test('集合｜同一刻集合再繼續，飛手和觀眾不誤判斷線，清掉舊輸入和音效', () => {
  const game = new Sim(DEFAULTS);
  game.start();
  game.phase = 'play';
  const frame = (k, held) => ({ ...game.snapshot(), k, held, game: 'new', a: 0, e: [{ k: 'go' }] });
  for (const slot of [0, -1]) {
    const sent = [];
    const s = new NetSession({ send: m => sent.push(m) }, { opt: game.opt, game: 'new', names: [] }, slot);
    s.snap(frame(10, false));
    s.update(2 * DT, () => ({ ...emptyInput(), t: 1 }));
    const n = sent.length;
    if (slot >= 0) assert.ok(n > 0);
    s.snap(frame(10, true));
    assert.equal(s.held, true);
    s.received -= 60000;
    assert.equal(s.stale(), false);
    assert.equal(s.live(), false);
    assert.deepEqual(s.events, []);
    assert.deepEqual(s.pend, []);
    s.snap(frame(9, false));
    assert.equal(s.held, true);
    s.update(1, () => assert.fail('集合中不應操控'));
    s.neutralize();
    assert.equal(sent.length, n);
    assert.equal(s.view[0].y, game.drones[0].y);
    s.snap({ ...frame(10, false), e: [] });
    assert.equal(s.held, false);
    assert.equal(s.buf.length, 1);
    assert.equal(s.stale(), false);
    assert.equal(s.inp.t, 0);
    s.update(2 * DT, emptyInput);
    assert.equal(sent.length > n, slot >= 0);
    s.close();
  }
});

test('投影｜滿場等候、滿場開打、可自動入座和自建場的提示分流', () => {
  const data = { state: 'lobby', managed: true, online: 5, offline: 1 };
  assert.match(joinAdvice([]), /等待老師/);
  assert.match(joinAdvice([{ ...data, offline: 0 }], 'random'), /等老師分隊/);
  assert.match(joinAdvice([{ ...data, offline: 0 }], 'random', 1), /名額已滿/);
  assert.match(joinAdvice([data]), /座位已滿/);
  assert.match(joinAdvice([data], 'random', 0), /我準備好了/);
  assert.doesNotMatch(joinAdvice([data], 'random', 0), /等老師分隊/);
  assert.match(joinAdvice([{ ...data, state: 'play' }]), /先按「觀戰」/);
  assert.match(joinAdvice([{ ...data, offline: 0 }]), /快速入座/);
  assert.match(joinAdvice([{ ...data, offline: 0, managed: false }]), /按「加入」/);
});

test('投影｜時鐘、比賽階段、勝方及匿名 CSV，點球比分與三局比數分列', () => {
  const result = {
    id: 3, round: 8, opt: { mode: 'standard', sets: 3 }, state: 'end',
    sc: [4, 1], st: [1, 1], so: [0, 3], w: 1, name: '飛手甲', note: '=不應匯出',
  };
  assert.equal(stageName(result), '藍隊獲勝');
  assert.equal(scoreLine(result), '局數 1：1　點球 0：3');
  assert.equal(scoreLine({ ...result, opt: DEFAULTS, so: 0 }), '比分 4：1');
  assert.equal(stageName({ ...result, state: 'play', p: 'pen', pn: { so: 1, team: 0 } }), '紅隊點球');
  assert.equal(formatClock(60.01), '1:01');
  assert.equal(formatClock(-1), '0:00');
  const csv = classCSV([result]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /8,3,標準攻守,4,1,1,1,0,3,藍隊獲勝/);
  assert.doesNotMatch(csv, /飛手甲|不應匯出/);
});

test('投影｜學生網址只接受伺服器提供的 IPv4 HTTP 來源', () => {
  const url = 'http://192.168.1.5:8080';
  assert.deepEqual(studentUrls([url, url, url + '/host', 'http://localhost:8080', 'http://10.0.0.1',
    'http://192.168.1.5:8080/?code=abc', 'http://x@10.0.0.1', 'invalid']), [url, 'http://10.0.0.1']);
});

test('主控｜兩個分頁的確認指令以場次和本輪識別為準，計時與比分不影響', () => {
  const r = { uid: 'A', game: '1', state: 'play' };
  const old = actionScope([r], 'stopall');
  assert.equal(actionScope([{ ...r, score: [4, 1] }, { uid: 'B', state: 'lobby' }], 'stopall'), old);
  assert.notEqual(actionScope([{ ...r, game: '2' }], 'stopall'), old);
  assert.notEqual(actionScope([{ ...r, uid: 'B' }], 'resetClass'), actionScope([r], 'resetClass'));
});

test('主控｜其他主控改過賽制後，舊的套用確認會失效', () => {
  const r = { uid: 'A', managed: true, state: 'lobby', opt: { ...DEFAULTS, mode: 'standard' } };
  const scope = opt => actionScope([{ ...r, opt }], 'classOpt');
  const old = scope(r.opt);
  assert.equal(scope({ ...r.opt, timed: false }), old);
  for (const change of [{ mode: 'attack' }, { minutes: 1 }, { goal: 'std' }, { sets: 3 }, { ai: 0 }, { timed: true }]) {
    assert.notEqual(scope({ ...r.opt, ...change }), old);
  }
});

test('課堂輪替｜到點收場不延長，賽制在投影與匿名匯出保留', () => {
  const school = new Classroom(() => {});
  school.prepare(1, { ...DEFAULTS, mode: 'standard', minutes: 1, timed: true });
  const [room] = school.rooms.values();
  room.start();
  room.sim.phase = 'play';
  room.sim.time = DT;
  room.step();
  const { rooms, history } = school.scoreboard([]);
  assert.equal(rooms[0].state, 'end');
  assert.equal(rooms[0].opt.timed, true);
  assert.match(classCSV(history), /標準攻守 · 到點收場,0,0,0,0,,,平手/);
  assert.equal(school.setOptions({ ...DEFAULTS }), true);
  assert.ok(!school.scoreboard([]).rooms[0].opt.timed);
});

test('主控｜結算、換玩法和名單各自獨立，無人正在比賽就解除集合', () => {
  const school = new Classroom(() => {});
  school.prepare(2, { ...DEFAULTS, sets: 3, mode: 'standard' });
  const [a, b] = school.rooms.values();
  const player = { name: '小飛', send() {} };
  a.take(player, 0);
  a.start();
  assert.equal(school.setOptions(DEFAULTS), false);
  Object.assign(a.sim, { phase: 'play', time: DT, score: [4, 1], sets: [0, 1], setNo: 3 });
  a.sim.so = { g: [0, 3] };
  a.sim.closeSet();
  a.step();
  assert.equal(a.state, 'end');
  assert.deepEqual(a.info().result, a.result());
  assert.equal(a.info().result.w, 1);
  assert.deepEqual(school.history[0], { ...a.info().result, round: 1 });
  assert.equal(school.setOptions(DEFAULTS), true);
  assert.equal(a.state, 'lobby');
  assert.equal(a.slots[0], player);
  assert.equal(a.info().result, undefined);
  assert.equal(school.history[0].opt.sets, 3);
  assert.equal(b.opt.mode, DEFAULTS.mode);
  a.start();
  school.hold(true);
  school.close(a);
  assert.equal(b.held, false);
  assert.equal(school.held, false);
});

test('原始介面｜教師、主控、學生與記分板使用的固定 ID 都存在', () => {
  const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
  for (const [html, scripts] of [['index', ['main', 'controller', 'student', 'entry']], ['teacher', ['teacher']], ['scoreboard', ['scoreboard']]]) {
    const markup = [source(html + '.html'), html === 'index' ? source('entry.html') : '', ...scripts.map(script => source(script + '.js'))].join('\n');
    const ids = [...markup.matchAll(/(?<![\w-])id="([a-zA-Z0-9-]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, html + ' 出現重複 ID');
    for (const script of scripts) {
      const refs = [...source(script + '.js').matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]);
      assert.deepEqual(refs.filter(id => !ids.includes(id)), [], script);
    }
  }
});

test('教師分享｜本機測試網址僅用於預覽，不可當作全班的書籤', () => {
  for (const url of ['https://127.0.0.1/', 'http://localhost:8090', 'http://127.0.0.1:8080/student']) {
    assert.equal(localStudentUrl(url), true);
  }
  for (const url of ['https://fly.school.edu.tw/', 'http://10.0.0.123:8090/']) assert.equal(localStudentUrl(url), false);
});
