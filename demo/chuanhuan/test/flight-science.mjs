import test from 'node:test';
import { trial } from '../src/downwash.js';
import { Sim, DT } from '../src/sim.js';
import assert from 'node:assert/strict';
import { forceModel, heightMarks, mountScience } from '../src/flight-science.js';

test('懸停與等速上升的力一樣，原來的速度不同', () => {
  for (const scene of [0, 2]) {
    const m = forceModel(false, scene);
    assert.equal(m.up, m.gravity);
    assert.equal(m.forward, 0);
  }
  assert.deepEqual(heightMarks(0), [0, 0, 0, 0]);
  const moving = heightMarks(2);
  assert.ok(moving[1] > 0);
  moving.forEach((v, i) => assert.equal(v, moving[1] * i));
  const accel = forceModel(false, 1), rising = heightMarks(1);
  assert.ok(accel.up > accel.gravity);
  assert.ok(rising[1] > 0);
  rising.forEach((v, i) => assert.equal(v, rising[1] * i * i));
});

test('從懸停前傾時向上的分量變小，補推力才保持高度', () => {
  const [level, tilt, boost] = [0, 1, 2].map(i => forceModel(true, i));
  assert.equal(level.up, level.gravity);
  assert.equal(level.forward, 0);
  assert.equal(tilt.thrust, level.thrust);
  assert.ok(tilt.up < tilt.gravity && tilt.forward > 0);
  assert.equal(boost.angle, tilt.angle);
  assert.ok(boost.thrust > tilt.thrust && boost.forward > tilt.forward);
  assert.equal(boost.up, boost.gravity);
  for (const m of [level, tilt, boost]) assert.ok(Math.abs(Math.hypot(m.up, m.forward) - m.thrust) < 1e-10);
});

// 只提供投影教具用到的按鈕、文字與屬性。隱藏的頁籤也能初始化，不靠元素寬高。
function lesson() {
  let focused;
  class Node {
    nodes = new Map();
    dataset = {};
    setAttribute(name, value) { this[name] = value; }
    focus() { focused = this; }
    set textContent(s) { this.text = s; this.nodes.clear(); }
    get textContent() { return this.text; }
    set innerHTML(s) {
      this.html = s;
      this.nodes.clear();
      for (const [, id] of s.matchAll(/ id="(\w+)"/g)) this.nodes.set('#' + id, new Node());
      for (const [, name, value] of s.matchAll(/ data-(\w+)="(\d+)"/g)) {
        const key = '[data-' + name + ']';
        if (!this.nodes.has(key)) this.nodes.set(key, []);
        const button = new Node();
        button.dataset[name] = value;
        this.nodes.get(key).push(button);
      }
    }
    get innerHTML() { return this.html; }
    querySelector(key) { return this.nodes.get(key); }
    querySelectorAll(key) { return this.nodes.get(key) || []; }
  }
  const root = new Node();
  mountScience(root);
  return {
    step: root.querySelectorAll('[data-step]'),
    guess: root.querySelectorAll('[data-guess]'),
    scenes: () => root.querySelector('#sciScenes').querySelectorAll('[data-scene]'),
    diagram: () => root.querySelector('#sciDiagram').innerHTML,
    explain: () => root.querySelector('#sciExplain').innerHTML,
    game: () => root.querySelector('#sciGame').innerHTML,
    reveal: root.querySelector('#sciReveal'), next: root.querySelector('#sciNext'), focused: () => focused,
  };
}

test('四題可預測、改看比較圖、再猜、直接看結果與循環，鍵盤焦點跟隨操作', () => {
  const l = lesson(), key = { detail: 0 };
  assert.equal(l.step.length, 4);
  for (const [i, answer] of [2, 0, 1, 0].entries()) {
    assert.equal(l.step[i]['aria-pressed'], 'true');
    assert.equal(l.scenes().length, 0);
    assert.equal(l.guess.filter(b => !b.hidden).length, i === 0 ? 3 : 2);
    const wrong = i === 0 ? 1 : 1 - answer;
    l.guess[wrong].onclick(key);
    assert.equal(l.guess[wrong].dataset.result, 'wrong');
    assert.equal(l.guess[answer].dataset.result, 'right');
    assert.ok(l.guess.every(b => b.disabled));
    assert.equal(l.scenes().length, 3);
    assert.equal(l.scenes()[i === 3 ? 1 : 2], l.focused());
    const views = new Set();
    for (const b of l.scenes()) {
      b.onclick();
      assert.equal(b['aria-pressed'], 'true');
      views.add(l.diagram());
    }
    assert.equal(views.size, 3);
    l.reveal.onclick(key);
    assert.equal(l.focused(), l.guess[0]);
    assert.ok(l.guess.every(b => b.disabled === b.hidden && !b.dataset.result));
    l.guess[answer].onclick();
    assert.match(l.explain(), /猜對了/);
    l.step[i].onclick();
    l.reveal.onclick();
    assert.match(l.explain(), /觀察結果/);
    l.next.onclick();
  }
  assert.equal(l.step[0]['aria-pressed'], 'true');
});

test('轉向先只揭示甲，對角成對。氣流與推力可分開看，手把說明符合美國手配置', () => {
  const l = lesson();
  assert.equal(l.diagram().match(/sci-spin/g).length, 1);
  assert.match(l.diagram(), /左上角的甲順時針轉/);
  assert.deepEqual(l.guess.map(b => b.textContent), ['乙 右上', '丙 左下', '丁 右下']);
  for (const b of l.guess.slice(0, 2)) {
    b.onclick();
    assert.equal(b.dataset.result, 'wrong');
    assert.equal(l.guess[2].dataset.result, 'right');
    assert.match(l.explain(), /右下角的丁和甲同向/);
    l.reveal.onclick();
  }
  l.reveal.onclick();
  assert.deepEqual([...l.diagram().matchAll(/>(.時針)</g)].map(m => m[1]), ['順時針', '逆時針', '逆時針', '順時針']);
  assert.equal(l.diagram().match(/sci-reverse/g).length, 2);
  l.step[1].onclick();
  l.reveal.onclick();
  l.scenes()[0].onclick();
  assert.match(l.diagram(), /sci-air/);
  assert.doesNotMatch(l.diagram(), /總推力/);
  l.scenes()[1].onclick();
  assert.doesNotMatch(l.diagram(), /sci-air/);
  assert.match(l.diagram(), /總推力/);
  l.step[2].onclick();
  assert.match(l.game(), /左搖桿控制升降/);
  l.step[3].onclick();
  assert.match(l.game(), /右搖桿往前推/);
});

test('下洗投影比較｜換位置重跑相同一秒，與實戰每一幀的高度相同', () => {
  for (const [x, drop] of [[0, 37], [10, 25], [30, 0]]) {
    const heights = trial(x);
    assert.equal(heights.length, Math.round(1 / DT) + 1);
    assert.equal(Math.round((heights[0] - heights.at(-1)) * 100), drop);
    const game = new Sim({ mode: 'standard', court: 'small' });
    game.start();
    game.human.fill(true);
    game.phase = 'play';
    const red = game.drones[0], blue = game.drones[3];
    for (const d of game.drones) d.bench = d !== red && d !== blue;
    Object.assign(red, { x: 0, y: 1.95, z: 0 });
    Object.assign(blue, { x: x / 100, y: 1.5, z: 0 });
    game.wash();
    for (const height of heights.slice(1)) {
      game.step();
      assert.equal(blue.y, height);
      assert.equal(red.y, 1.95);
    }
  }
});
