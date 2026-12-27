import { Train, LEVELS, local, FIELD } from '../src/train.js';
import { steer, emptyInput, BALL_R, DT } from '../src/sim.js';
const clamp = (v, a) => Math.max(-a, Math.min(a, v));

// 測試飛手只送搖桿輸入。對準後沿門的法線穿過，跨過門面時不再反轉目標。
function attack(d, g, v, run) {
  const q = local(d, g), a = Math.sin(g.yaw), b = Math.cos(g.yaw);
  if (run.g !== g || run.time > 5) {
    Object.assign(run, { g, side: Math.sign(q.n) || 1, commit: false, time: 0, x: g.x, y: g.y, z: g.z });
  }
  const dist = q.n * run.side;
  if (!run.commit && dist > 0.50 && dist < 2.6 && q.o < (g.inner - BALL_R) * 0.9) run.commit = true;
  if (run.commit || dist < 0.8) run.time += DT;
  const normal = clamp(((run.commit ? -0.65 : 0.94) * run.side - q.n) * 2, v);
  const drift = ((g.x - run.x) * b - (g.z - run.z) * a) / DT;
  const lateral = clamp(-q.l * 3 + drift, v);
  const up = clamp((g.y - d.y) * 3 + (g.y - run.y) / DT, v);
  Object.assign(run, { x: g.x, y: g.y, z: g.z });
  return steer(d, clamp(normal * a + lateral * b, v), up, clamp(normal * b - lateral * a, v), d.yaw);
}

function defend(s, d, v) {
  const e = s.drones.filter(q => q.id > 2 && !q.bench && !s.ai[q.id]?.done && !s.ai[q.id]?.blocked)
    .sort((a, b) => b.z - a.z)[0];
  let tx = 0, ty = 2, tz = 1.7;
  if (e) {
    tx = e.x * 0.35;
    ty = 2 + (e.y - 2) * 0.35;
    if (e.z > 0.85) { tx = e.x; ty = e.y; tz = e.z + 0.1; }
  }
  return steer(d, clamp((tx - d.x) * 3, v), clamp((ty - d.y) * 3, v), clamp((tz - d.z) * 3, v), d.yaw);
}

for (const mode of ['atk', 'def']) for (let lv = 0; lv < LEVELS[mode].length; lv++) for (const v of [1.4, 3]) {
  const runs = 6, stars = [];
  let time = 0, ok = 0, miss = 0, bad = 0;
  for (let n = 0; n < runs; n++) {
    const s = new Train({ mode, lv }), run = {};
    s.start();
    for (let i = 0; i < 60 * 600 && s.phase !== 'end'; i++) {
      const d = s.drones[0], g = s.cfg.rings.find(r => !r.down);
      s.inputs[0] = !g ? emptyInput() : mode === 'atk' ? attack(d, g, v, run) : defend(s, d, v);
      s.step();
      s.events.length = 0;
      for (const q of s.drones) if (!q.bench &&
        (!Number.isFinite(q.x + q.y + q.z) || Math.abs(q.x) > FIELD.hx - BALL_R ||
         Math.abs(q.z) > FIELD.hz - BALL_R || q.y < BALL_R || q.y > FIELD.h - BALL_R)) bad++;
    }
    if (s.phase !== 'end' || s.ok + s.miss !== s.L.n) {
      bad++;
      console.error('未完賽', mode, lv + 1, v, n, s.ok, s.miss);
    }
    time += s.time; ok += s.ok; miss += s.miss; stars.push(s.stars);
  }
  const s = new Train({ mode, lv });
  s.start();
  for (let i = 0; i < 60 * 200 && s.phase !== 'end'; i++) { s.step(); s.events.length = 0; }
  console.log(mode, lv + 1, 'speed', v, 'time', (time / runs).toFixed(0), 'ok', (ok / runs).toFixed(1),
    'miss', (miss / runs).toFixed(1), 'stars', stars.join(''), 'bad', bad,
    mode === 'def' ? '| idle player saves ' + s.ok + '/' + LEVELS.def[lv].n : '');
  if (bad) process.exitCode = 1;
}
