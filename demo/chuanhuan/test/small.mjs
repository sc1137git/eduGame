// 直接跑共用模擬、實際的攝影機投影和本機教室，無須先建置網頁。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Fog, Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import WebSocket from 'ws';
import { Input } from '../src/input.js';
import { View } from '../src/render.js';
import { LocalSession, NetSession } from '../src/session.js';
import { createClassroom, cleanOpt } from '../src/server.mjs';
import { BALL_R, DT, Sim, collideArena, emptyInput, makeDrone } from '../src/sim.js';

const courts = {
  small: { A: { hx: 1.5, h: 2.5, hz: 3 }, ring: { y: 1.5, z: 1.8, tube: 0.05 }, inner: 0.4, spawn: 2.55 },
  full: { A: { hx: 2, h: 3, hz: 4 }, ring: { y: 2, z: 2.5, tube: 0.05 }, inner: 0.4, spawn: 3.55 },
};

function inside(A, x, y, z) {
  return Math.abs(x) <= A.hx - BALL_R && y >= BALL_R && y <= A.h - BALL_R && Math.abs(z) <= A.hz - BALL_R;
}

function advance(s, frames) {
  for (let i = 0; i < frames; i++) s.step();
}

function match(court, mode = 'standard', options = {}) {
  const s = new Sim({ court, mode, ...options });
  s.human.fill(true);
  s.start();
  advance(s, Math.round(s.timer / DT));
  assert.equal(s.phase, 'play');
  return s;
}

function place(s, id, position) {
  const d = Object.assign(s.drones[id], position);
  s.prev[id] = d.z;
  return d;
}

function shoot(s, id) {
  const dir = id < 3 ? -1 : 1, { ring } = s.cfg;
  const d = place(s, id, { x: 0, y: ring.y, z: dir * (ring.z - 0.05), vz: dir * 4 });
  const before = [...s.score];
  advance(s, 2);
  assert.ok(dir * d.z > ring.z && dir * d.z < ring.z + BALL_R);
  assert.deepEqual(s.score, before, '尚未整顆穿過球門');
  advance(s, 4);
  assert.ok(dir * d.z > ring.z + BALL_R);
  return d;
}

test('20 公分組場地、教學小場與新手任務混用，尺寸、球門、衝刺和場界各自獨立', () => {
  const small = new Sim({ court: 'small' });
  const full = new Sim();
  const lesson = new LocalSession({ mode: 'learn', lv: 2 }, 0);
  assert.equal(lesson.cfg.inner, 0.4);
  assert.equal(lesson.cfg.boost, false);
  for (const [s, expected] of [[small, courts.small], [full, courts.full]]) {
    const { A, ring, inner } = expected;
    assert.deepEqual(s.cfg.A, A);
    assert.deepEqual(s.cfg.ring, ring);
    assert.equal(s.cfg.inner, inner);
    assert.equal(s.cfg.boost, true);
    for (const sign of [-1, 1]) {
      const d = Object.assign(makeDrone(0, 0, 0), {
        x: sign * A.hx, y: sign * A.h, z: sign * A.hz, vx: sign, vy: sign, vz: sign,
      });
      collideArena(d, s.cfg);
      assert.deepEqual([d.x, d.y, d.z], [sign * (A.hx - BALL_R), sign < 0 ? BALL_R : A.h - BALL_R, sign * (A.hz - BALL_R)]);
      assert.ok(d.vx * sign < 0 && d.vy * sign < 0 && d.vz * sign < 0);
      const events = [];
      Object.assign(d, { x: inner + ring.tube, y: ring.y, z: sign * (ring.z - 0.1), vz: sign * 3 });
      collideArena(d, s.cfg, events);
      assert.equal(events[0].k, 'ring');
      assert.ok(d.vz * sign < 0);
    }
  }
  for (const court of ['small', 'full']) assert.equal(new Sim({ court, goal: 'std' }).cfg.inner, 0.15);
  for (const court of [undefined, 'full', 'unknown', ['small']]) {
    assert.deepEqual(new Sim(cleanOpt({ court })).cfg.A, courts.full.A);
  }
});

for (const [court, { A, ring, spawn }] of Object.entries(courts)) {
  test(court + '｜三局兩勝換局時，六席都回到自己的起飛區並面向對方', () => {
    const s = match(court, 'attack', { sets: 3 });
    shoot(s, 2);
    assert.deepEqual(s.score, [1, 0]);
    assert.equal(s.drones[2].armed, false);
    assert.equal(s.eligible(s.drones[0]), true);
    s.endRegular();
    assert.equal(s.phase, 'pause');
    advance(s, Math.round(s.timer / DT));
    assert.equal(s.phase, 'count');
    assert.deepEqual(s.sets, [1, 0]);
    assert.deepEqual(s.score, [0, 0]);
    for (const d of s.drones) {
      const home = d.team === 0 ? 1 : -1;
      assert.equal(d.z, home * spawn);
      assert.equal(d.y, BALL_R);
      assert.ok(inside(A, d.x, d.y, d.z));
      assert.equal(Math.cos(d.yaw), home);
      assert.equal(s.prev[d.id], d.z);
      assert.ok(d.armed && !d.off && !d.stun && !d.vx && !d.vy && !d.vz);
    }
    assert.equal(new Set(s.drones.map(d => [d.x, d.z].join())).size, 6);
  });

  test(court + '｜兩隊都只有前鋒可計分，得分時在對面半場的隊友都要退過中線', () => {
    for (const team of [0, 1]) {
      const s = match(court), id = team * 3, dir = team ? 1 : -1;
      shoot(s, id + 1);
      assert.deepEqual(s.score, [0, 0]);
      assert.ok(s.events.some(e => e.k === 'nogoal' && e.why === 'role'));
      const mate = place(s, id + 1, { x: 1, z: dir * 0.1, vz: 0 });
      const striker = shoot(s, id);
      assert.equal(s.score[team], 1);
      assert.deepEqual(s.drones.slice(id, id + 3).map(d => d.armed), [false, false, true]);
      place(s, id, { z: dir * 0.01, vz: -dir });
      s.step();
      assert.ok(striker.armed && !s.eligible(striker));
      mate.vz = -dir * 2;
      advance(s, 5);
      assert.ok(mate.armed && s.eligible(striker));
      assert.ok(s.events.some(e => e.k === 'armed' && e.team === team));
    }
  });

  test(court + '｜守門者堵門會被警告和判罰，守門、主罰與場邊等候位置都在界內', () => {
    const s = match(court);
    place(s, 1, { x: 0, y: ring.y, z: ring.z });
    advance(s, 89);
    assert.ok(s.events.some(e => e.k === 'warn' && e.id === 1));
    assert.deepEqual(s.pens, [0, 0]);
    s.step();
    assert.deepEqual(s.pens, [0, 1]);
    s.endRegular();
    assert.equal(s.phase, 'pen');
    const goalie = s.drones[s.pen.did], striker = s.drones[s.pen.sid];
    assert.equal(striker.z, 0);
    assert.equal(goalie.y, ring.y);
    assert.ok(goalie.z > 0 && goalie.z < ring.z - BALL_R);
    assert.equal(s.drones.filter(d => d.off).length, 4);
    assert.ok(s.drones.every(d => inside(A, d.x, d.y, d.z)));
    advance(s, Math.round(s.pen.t / DT));
    shoot(s, striker.id);
    assert.deepEqual(s.score, [0, 1]);
    assert.equal(s.pen.ok, true);
  });
}

test('AI 補滿六席，三種難度和兩種賽制都能完成比賽，目標與球機留在小場內', t => {
  let seed = 19;
  t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (const mode of ['attack', 'standard']) for (const ai of [0, 1, 2]) {
    const s = new Sim({ court: 'small', mode, ai, minutes: 1, timed: true });
    s.start();
    for (let frame = 0; frame < 4000 && s.phase !== 'end'; frame++) {
      s.step();
      for (const d of s.drones) {
        const b = s.brains[d.id];
        assert.ok(inside(courts.small.A, d.x, d.y, d.z));
        assert.ok(inside(courts.small.A, b.tx, b.ty, b.tz));
      }
    }
    assert.equal(s.phase, 'end');
    assert.ok(s.score[0] + s.score[1] > 0);
    assert.ok(s.events.some(e => e.k === 'armed'));
    if (mode === 'standard') assert.ok(s.stats.every((p, id) => !p.g || id % 3 === 0));
  }
});

test('美國手從地面起飛、鬆手定高、穿環再退回半場，小場能更快完成', () => {
  function fly(court) {
    const s = new LocalSession({ mode: 'free', court, goal: 'easy' }, 0);
    const pad = { buttons: [], axes: [0, 0, 0, 0] };
    const input = { source: 'pad', gear: 1, set: { layout: 'us' }, pad };
    const read = () => Input.prototype.read.call(input);
    for (let frame = 0; frame < 30 / DT; frame++) {
      const me = s.me(), error = courts[court].ring.y - me.y;
      if (s.meta.p === 'play') {
        if (s.meta.sc[0]) {
          if (me.z > 0 && me.armed) {
            assert.deepEqual(s.meta.sc, [1, 0]);
            assert.ok(s.events.some(e => e.k === 'armed'));
            return frame;
          }
          pad.axes[3] = 0.75;
        } else if (Math.abs(error) > 0.15) {
          pad.axes[1] = Math.max(-1, Math.min(1, -error));
        } else {
          pad.axes[1] = 0;
          pad.axes[3] = -0.75;
        }
      }
      s.update(DT, read);
    }
    assert.fail(court + ' 沒有在 30 秒內完成進球與回場');
  }
  assert.ok(fly('small') < fly('full'));
});

// 保留實際的 Three.js 攝影機、場地變換與球門網格。只略過 WebGL 繪圖和觀眾等裝飾。
function cameraView(aspect) {
  const s = new Scene();
  s.fog = new Fog(0, 14, 40);
  return Object.assign(Object.create(View.prototype), {
    s, cam: new PerspectiveCamera(66, aspect, 0.05, 80), look: new Vector3(), fov: 66,
    mode: 'chase', set: { gfx: 'mid' }, clock: 0, slow: 0, shake: 0,
    r: { render: (_, cam) => cam.updateMatrixWorld() },
    courtFloor: new Group(), fence: new Group(), boardGroup: new Group(), seating: new Group(), ringF: [0, 0], rings: [], stadOn: false,
    refs: [], lifts: new Map(), drones: [], P: { n: 0 }, pg: { attributes: { position: {}, color: {} } },
  });
}

test('橫向及直向追蹤視角都看得到自己和對方球門，大小場來回切換也不留下舊門', () => {
  for (const aspect of [1152 / 648, 390 / 844]) {
    const v = cameraView(aspect);
    function visible(x, y, z) {
      const p = v.project(x, y, z);
      assert.ok(!p.behind && Math.abs(p.x) < 1 && Math.abs(p.y) < 1, '畫面外 ' + JSON.stringify(p));
    }
    for (const court of ['small', 'full', 'small']) {
      const { A, ring, inner } = courts[court];
      const previous = v.rings.map(r => r.g);
      const s = new Sim({ court, mode: 'standard' });
      for (const me of s.drones) {
        const session = { cfg: s.cfg, opt: s.opt, view: [], me: () => me };
        v.frame(session, DT);
        const home = v.rings[me.team], target = v.rings[1 - me.team];
        const z = (me.team ? 1 : -1) * ring.z;
        assert.deepEqual(target.g.position.toArray(), [0, ring.y, z]);
        assert.ok(target.g.visible && target.m.opacity > 0.9);
        if (court === 'small') {
          assert.ok(home.m.opacity <= 0.3 && home.h.material.opacity < 0.1);
        }
        const edge = inner + 2 * ring.tube;
        for (const x of [-edge, edge]) visible(x, ring.y, z);
        for (const y of [-edge, edge]) visible(0, ring.y + y, z);
        visible(me.x, me.y, me.z);
        Object.assign(me, { y: ring.y, z: 0 });
        for (let i = 0; i < 60; i++) v.frame(session, DT);
        assert.ok(home.m.opacity > 0.9, '飛離自家門後恢復顯示門框');
        visible(me.x, me.y, me.z);
        visible(0, ring.y, z);
      }
      assert.ok(previous.every(g => !g.parent));
      assert.equal(v.s.children.length, 2);
      const full = courts.full.A;
      assert.deepEqual(v.fence.scale.toArray(), [A.hx / full.hx, A.h / full.h, A.hz / full.hz]);
      assert.deepEqual(v.courtFloor.scale.toArray(), [A.hx / full.hx, A.hz / full.hz, 1]);
    }
  }
});

test('網路預測與主機各用當場的邊界，同時向牆飛行不會提早或延後反彈', () => {
  for (const court of ['small', 'full']) {
    const s = match(court);
    const { A } = courts[court];
    place(s, 0, { x: A.hx - BALL_R - 0.01, y: 1, z: 0, vx: 2 });
    const info = { game: court, opt: s.opt };
    const client = new NetSession({ send() {} }, info, 0);
    client.snap({ game: court, k: s.tick, a: 0, e: [], ...s.snapshot() });
    s.step();
    client.update(DT, emptyInput);
    assert.ok(client.pred.vx < 0);
    assert.equal(client.pred.x, A.hx - BALL_R);
    assert.equal(client.pred.vx, s.drones[0].vx);
    assert.equal(client.pred.x, s.drones[0].x);
    client.close();
  }
});

test('主控開小場後只更改第二場，兩場開賽、學生端與投影一致，下一輪可整班切換', async t => {
  const server = createClassroom({ html: 'test' }), sockets = [];
  server.srv.listen(0, '127.0.0.1');
  await once(server.srv, 'listening');
  t.after(async () => {
    for (const ws of sockets) ws.terminate();
    await server.close();
  });
  const addr = '127.0.0.1:' + server.srv.address().port, origin = 'http://' + addr;
  async function connect(fields) {
    const ws = new WebSocket('ws://' + addr, { origin }), messages = [];
    sockets.push(ws);
    ws.on('message', data => messages.push(JSON.parse(data)));
    const send = m => ws.send(JSON.stringify(m));
    async function next(type, check = () => true) {
      const signal = AbortSignal.timeout(5000);
      for (;;) {
        const i = messages.findIndex(m => m.t === type && check(m));
        if (i !== -1) return messages.splice(0, i + 1).pop();
        await once(ws, 'message', { signal });
      }
    }
    await once(ws, 'open');
    send({ t: 'hello', ...fields });
    assert.equal((await next('hi')).host, !!fields.host);
    return { next, send };
  }
  const host = await connect({ host: true, code: server.code });
  const opt = { mode: 'standard', court: 'small', minutes: 1, goal: 'easy' };
  host.send({ t: 'prepare', count: 2, opt });
  const { l } = await host.next('rooms', m => m.l.length === 2);
  assert.ok(l.every(r => r.opt.court === 'small'));
  host.send({ t: 'opt', id: l[1].id, opt: { ...opt, court: 'full' } });
  const mixed = await host.next('rooms', m => m.l[1].opt.court !== 'small');
  assert.equal(mixed.l[0].opt.court, 'small');
  const students = [];
  for (const r of mixed.l) {
    const c = await connect({ name: '飛手' + r.id });
    c.send({ t: 'join', id: r.id, slot: 0 });
    const room = await c.next('room');
    assert.equal(room.me, 0);
    assert.deepEqual(room.r.opt, r.opt);
    c.send({ t: 'confirmSeat', seat: room.seat });
    students.push(c);
  }
  host.send({ t: 'startall' });
  await host.next('rooms', m => m.l.every(r => r.state === 'play'));
  const board = await fetch(origin + '/api/scoreboard').then(r => r.json());
  assert.equal(board.rooms.length, 2);
  for (const [i, c] of students.entries()) {
    const { A, ring, spawn } = i ? courts.full : courts.small;
    const go = await c.next('go');
    const client = new NetSession(c, go, 0);
    const snapshot = await c.next('s', m => m.game === go.game);
    client.snap(snapshot);
    client.update(DT, emptyInput);
    assert.deepEqual(client.cfg.A, A);
    assert.deepEqual(client.cfg.ring, ring);
    assert.equal(client.me().z, spawn);
    assert.equal(client.view[3].z, -spawn);
    assert.deepEqual(snapshot.h, [1, 0, 0, 0, 0, 0]);
    const room = board.rooms.find(r => r.id === l[i].id);
    assert.equal(room.state, 'play');
    assert.deepEqual(room.opt, go.opt);
    assert.deepEqual(room.opt, mixed.l[i].opt);
    client.close();
  }
  host.send({ t: 'stopall' });
  await host.next('rooms', m => m.l.every(r => r.state === 'lobby'));
  for (const court of ['full', 'small']) {
    host.send({ t: 'classOpt', opt: { ...opt, court } });
    const rooms = await host.next('rooms', m => m.l.every(r => (r.opt.court ?? 'full') === court));
    assert.equal(rooms.l.length, 2);
    for (const c of students) {
      const room = await c.next('room', m => m.r.state === 'lobby' && (m.r.opt.court ?? 'full') === court);
      assert.equal(room.me, 0);
    }
  }
});
