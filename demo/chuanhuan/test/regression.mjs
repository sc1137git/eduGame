// 規則與裝置回歸測試，只載入原始碼，不需開啟瀏覽器。
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Sim, DT, ARENA, RING, BALL_R, attackDir, emptyInput, PEN_LIMIT } from '../src/sim.js'
import { Train } from '../src/train.js'
import { Rumble } from '../src/feedback.js'
import { NetSession } from '../src/session.js'

function match(mode = 'standard', options = {}) {
  const game = new Sim({ mode, ...options })
  game.human.fill(true)
  game.start()
  game.phase = 'play'
  return game
}

function advance(game, count) {
  for (let n = 0; n < count; n++) game.step()
}

function place(game, id, state) {
  const drone = Object.assign(game.drones[id], state)
  game.prev[id] = drone.z
  return drone
}

test('正常對照｜兩模式、兩門徑、雙方各檢查完整穿越、折返、反向及重複計分', () => {
  for (const mode of ['standard', 'attack']) {
    for (const goal of ['easy', 'std']) {
      for (const team of [0, 1]) {
        const dir = attackDir(team)
        for (const path of ['full', 'partial', 'reverse']) {
          const game = match(mode, { goal })
          const d = place(game, team * 3, {
            y: RING.y,
            z: dir * (RING.z + (path === 'reverse' ? 0.35 : -0.05)),
            vz: dir * (path === 'reverse' ? -4 : 4)
          })
          advance(game, 2)
          assert.equal(game.score[team], 0)
          if (path === 'partial') d.vz = -dir * 4
          advance(game, 18)
          assert.equal(game.score[team], path === 'full' ? 1 : 0)
        }
      }
    }
  }
})

test('正常對照｜標準模式防守穿環不算分，未回場的前鋒搶攻會判罰', () => {
  const game = match()
  place(game, 1, { x: 0, y: RING.y, z: -RING.z + 0.15, vz: -3 })
  advance(game, 7)
  assert.deepEqual(game.score, [0, 0])
  assert.ok(game.events.some(e => e.k === 'nogoal' && e.why === 'role'))
  const next = match()
  place(next, 0, { x: 0, y: RING.y, z: -RING.z + 0.15, vz: -3, armed: false })
  advance(next, 7)
  assert.deepEqual(next.pens, [0, 1])
  assert.deepEqual(next.score, [0, 0])
})

test('罰球｜四台未獲指定的球機要留在地面', () => {
  const game = match()
  game.pens[0] = 1
  game.endRegular()
  for (let n = 0; n < 240 && !game.pen?.live; n++) game.step()
  assert.ok(game.pen?.live)
  assert.ok(![game.pen.sid, game.pen.did].includes(2))
  game.inputs[2] = { ...emptyInput(), t: 1 }
  advance(game, 60)
  assert.equal(game.drones[2].y, BALL_R)
})

test('回場｜同幀中先回中線、後整顆穿過球門，應得分而無犯規', () => {
  const game = match()
  const f = place(game, 0, { y: RING.y, z: -RING.z + 0.15, vz: -3 })
  const m = place(game, 1, { x: 1, y: 2, z: -0.24, vz: 3, armed: false })
  advance(game, 5)
  const f0 = f.z, m0 = m.z
  game.step()
  const backAt = -m0 / (m.z - m0)
  const scoreAt = (-RING.z - BALL_R - f0) / (f.z - f0)
  assert.ok(0 < backAt && backAt < scoreAt && scoreAt < 1)
  assert.deepEqual({ goals: game.score[0], fouls: game.stats[0].f }, { goals: 1, fouls: 0 })
})

test('堵門｜離開十秒後重新堵門，應按相同門檻再判罰', () => {
  const game = match()
  const d = place(game, 1, { x: 0, y: RING.y, z: RING.z })
  advance(game, 90)
  assert.equal(game.stats[1].f, 1)
  d.z = RING.z - 0.7
  advance(game, 600)
  d.z = RING.z
  advance(game, 90)
  assert.equal(game.stats[1].f, 2)
})

test('終場｜哨響後的碰撞不可再增加阻擋次數', () => {
  const game = match('attack')
  game.score = [1, 0]
  game.time = DT
  place(game, 0, { y: RING.y, z: -RING.z + 0.65, vz: -4 })
  place(game, 4, { x: 0, y: RING.y, z: -RING.z + 0.44 })
  game.step()
  assert.equal(game.phase, 'end')
  const finalSaves = game.snapshot().s[4].s
  advance(game, 6)
  assert.equal(game.snapshot().s[4].s, finalSaves)
})

test('練習｜正面穿過時剛好有一幀落在門面，應計一次', () => {
  const train = new Train({ mode: 'atk', lv: 0 })
  train.start()
  const g = train.cfg.rings[0]
  g.up = 1
  const d = train.drones[0]
  d.x = g.x
  d.y = g.y
  let count = 0
  for (const n of [0.3, 0.1, 0, -0.1, -0.3]) {
    d.z = g.z + n
    if (train.through(d, g)) count++
  }
  assert.equal(count, 1)
})

test('震動｜清除效果後，即使不再有下一幀，也要停止先前的裝置', () => {
  const calls = []
  const pad = { vibrationActuator: {
    effects: ['dual-rumble'],
    playEffect(k) { calls.push(k); return Promise.resolve('complete') },
    reset() { calls.push('reset'); return Promise.resolve('complete') }
  } }
  const rumble = new Rumble({ rumble: 80 })
  rumble.pulse(300, 0.6, 0.3)
  rumble.tick(pad)
  rumble.clear()
  assert.deepEqual(calls, ['dual-rumble', 'reset'])
})

test('手把｜只有 pulse 的裝置不能標成支援雙馬達', () => {
  const pad = { hapticActuators: [{ pulse: () => Promise.resolve(true) }] }
  const rumble = new Rumble({ rumble: 80 })
  assert.notEqual(rumble.support(pad), 'dual')
})

test('黃金球｜同幀內較早完整通過者應獲勝，交換隊色後結果對稱', () => {
  const winners = []
  for (const first of [0, 1]) {
    const game = match('attack')
    game.endRegular()
    for (const team of [0, 1]) {
      const dir = attackDir(team)
      place(game, team * 3, {
        y: RING.y,
        z: dir * (RING.z - (team === first ? 0.14 : 0.15)),
        vz: dir * 3
      })
    }
    advance(game, 5)
    assert.equal(game.phase, 'play')
    game.step()
    assert.equal(game.phase, 'end')
    winners.push(game.winner)
  }
  assert.deepEqual(winners, [0, 1])
})

test('黃金球｜完全同時進球各得一分，保持平手繼續', () => {
  const game = match('attack')
  game.endRegular()
  for (const team of [0, 1]) {
    const dir = attackDir(team)
    place(game, team * 3, { y: RING.y, z: dir * (RING.z - 0.15), vz: dir * 3 })
  }
  advance(game, 6)
  assert.equal(game.phase, 'play')
  assert.deepEqual(game.score, [1, 1])
})

test('回場｜同一幀若進球先、回場後，搶攻仍判犯規', () => {
  const game = match()
  place(game, 0, { y: RING.y, z: -RING.z + 0.15, vz: -3 })
  place(game, 1, { x: 1, y: 2, z: -0.27, vz: 3, armed: false })
  advance(game, 6)
  assert.equal(game.drones[1].armed, true)
  assert.deepEqual(game.score, [0, 0])
  assert.deepEqual(game.pens, [0, 1])
})

test('罰球｜守門者堵門被移開，未指定的 AI 和玩家停在地面', () => {
  const game = match()
  game.human[5] = false
  game.pens[0] = 1
  game.endRegular()
  advance(game, 160)
  const d = place(game, game.pen.did, { y: RING.y, z: -RING.z })
  advance(game, 100)
  assert.ok(Math.abs(d.x) > game.cfg.inner + BALL_R)
  assert.equal(game.drones[5].y, BALL_R)
  assert.deepEqual(game.pens, [1, 0])
  assert.ok(game.events.some(e => e.k === 'pushed'))
})

test('罰球｜超過上限仍記犯規，但不多發罰球。點球戰同分到上限即平手', () => {
  const g = match()
  for (let i = 0; i < 6; i++) g.foul(g.drones[4], 'ring')
  assert.equal(g.pens[0], PEN_LIMIT)
  assert.equal(g.stats[4].f, 6)
  assert.equal(g.events.at(-1).awarded, false)
  g.endRegular()
  for (let i = 0; i < 22000 && g.phase !== 'end'; i++) g.step()
  assert.equal(g.phase, 'end')
  assert.equal(g.events.filter(e => e.k === 'penalty' && !e.so).length, 5)
  assert.equal(g.so.n, 16)
  assert.equal(g.winner, -1)
})

test('練習｜只進半顆就折返或碰到門面退回，都不計分', () => {
  const t = new Train({ mode: 'atk', lv: 0 })
  t.start()
  const g = t.cfg.rings[0], p = t.drones[0]
  g.up = 1
  p.y = g.y
  for (const n of [0.3, 0.05, 0, -0.05, 0, 0.05, 0.3, 0, 0, 0.3]) {
    p.z = g.z + n
    assert.equal(t.through(p, g), false)
  }
})

test('網路預測｜罰球旁觀者不送操作、背景不累積音效、結算後停送', () => {
  const game = match()
  game.pens[0] = 1
  game.endRegular()
  advance(game, 160)
  const sent = []
  const s = new NetSession({ send: m => sent.push(m) }, { opt: game.opt, names: [], game: 'A' }, 2)
  const frame = (k, hidden = false) => s.snap({ ...game.snapshot(), game: 'A', k, e: [{ k: 'go' }], a: 0 }, hidden)
  for (let i = 1; i < 128; i++) frame(i)
  assert.equal(s.events.length, 64)
  assert.equal(s.buf.length, 24)
  frame(128, true)
  assert.equal(s.events.length, 0)
  s.update(0.1, () => ({ ...emptyInput(), t: 1 }))
  assert.equal(s.me().y, BALL_R)
  assert.equal(sent.length, 0)
  s.snap({ game: 'B', k: 130 })
  assert.equal(s.meta.k, 128)
  game.closeSet()
  frame(131)
  s.update(0.1, () => emptyInput())
  assert.equal(sent.length, 0)
  s.close()
  assert.equal(s.buf.length, 0)
})

test('震動｜裝置拒絕 pulse 不留下未處理的 Promise，介面降級', async () => {
  const pad = { hapticActuators: [{ pulse: () => Promise.reject(Error('device')) }] }
  const rumble = new Rumble({ rumble: 80 })
  rumble.pulse(100, 1, 0.2)
  rumble.tick(pad)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(rumble.support(pad), 'no')
  assert.equal(rumble.on, false)
})

test('進球｜從門後退出半顆就折返不算，先整顆退回才可再進', () => {
  for (const mode of ['standard', 'attack', 'pen']) for (const goal of ['easy', 'std']) {
    for (const team of [0, 1]) for (const full of [false, true]) {
      const game = match(mode === 'pen' ? 'standard' : mode, { goal })
      if (mode === 'pen') {
        game.startPenalty({ team, so: false })
        game.pen.live = true
        game.pen.t = 10
        game.drones[game.pen.did].x = 2
      }
      const id = team * 3, dir = attackDir(team)
      const d = place(game, id, { x: 0, z: (RING.z + 0.5) * dir, y: RING.y })
      game.inputs[id].p = -1
      advance(game, full ? 45 : 31)
      game.inputs[id].p = 1
      let closest = Infinity
      for (let n = 0; n < 120; n++) {
        game.step()
        closest = Math.min(closest, d.z * dir)
      }
      assert.equal(closest <= RING.z - BALL_R, full)
      assert.ok(closest < RING.z)
      assert.equal(game.score[team], Number(full))
    }
  }
})

test('計時｜倒數、正規賽、黃金球及罰球皆在指定幀數結束', () => {
  const game = match('attack', { minutes: 1 })
  game.start()
  advance(game, 215)
  assert.equal(game.phase, 'count')
  game.step()
  assert.equal(game.phase, 'play')
  advance(game, 3599)
  assert.equal(game.over, false)
  game.step()
  assert.equal(game.over, true)
  assert.equal(game.time, 60)
  advance(game, 3599)
  assert.equal(game.phase, 'play')
  game.step()
  assert.equal(game.phase, 'end')
  const s = match()
  s.startPenalty({ team: 0, so: false })
  advance(s, 155)
  assert.equal(s.pen.live, false)
  s.step()
  assert.equal(s.pen.live, true)
  advance(s, 599)
  assert.equal(s.pen.live, true)
  s.step()
  assert.equal(s.pen.done, true)
})

test('點球｜前三輪即使差距已無法追上，也依說明讓雙方各踢三次', () => {
  const game = match()
  game.endRegular()
  for (let n = 1; n <= 6; n++) {
    assert.equal(game.so.n, n)
    game.finishPenalty(n % 2 === 0)
    game.afterPenalties()
  }
  assert.equal(game.phase, 'end')
  assert.equal(game.winner, 1)
})

test('阻擋｜全隊尚未回場的前鋒沒有得分資格，被撞不算阻擋', () => {
  for (const returned of [true, false]) {
    const g = match()
    place(g, 1, { z: -2, armed: returned })
    place(g, 0, { x: 0, y: RING.y, z: -RING.z + 0.65, vz: -4 })
    place(g, 4, { x: 0, y: RING.y, z: -RING.z + 0.45 })
    advance(g, 140)
    assert.equal(g.stats[4].s, Number(returned))
  }
})

test('罰球｜裁判移出堵門者不會撞停主罰者或獎勵阻擋', () => {
  const g = match()
  g.startPenalty({ team: 0, so: false })
  advance(g, 156)
  place(g, 4, { x: 0, y: RING.y, z: -RING.z })
  place(g, 0, { x: 0, y: RING.y, z: -RING.z + 0.5 })
  advance(g, 100)
  assert.ok(g.events.some(e => e.k === 'pushed'))
  assert.ok(!g.events.some(e => e.k === 'hit'))
  assert.equal(g.stats[4].s, 0)
})

test('衝刺｜等速對撞只彈開，單方衝刺仍能撞停對方', () => {
  for (const both of [true, false]) {
    const g = match('attack')
    for (const i of [0, 3]) {
      place(g, i, { y: RING.y, z: i === 0 ? 1 : -1 })
      g.inputs[i] = { ...emptyInput(), p: 1, b: Number(both || i === 0) }
    }
    advance(g, 40)
    assert.ok(g.events.some(e => e.k === 'hit'))
    assert.equal(g.stats[0].k, Number(!both))
    assert.equal(g.stats[3].k, 0)
  }
})

test('同時跨線｜先確認回場，黃金球不因隊友同時過線而漏判', () => {
  for (const mode of ['standard', 'attack']) for (const team of [0, 1]) {
    const g = match(mode)
    if (mode === 'attack') g.endRegular()
    const id = team * 3, dir = attackDir(team)
    place(g, id, { x: 0, y: RING.y, z: dir * (RING.z + BALL_R - 1.5), vz: dir * 3 })
    place(g, id + 1, { x: 1, y: 2, z: dir * 1.5, vz: -dir * 3, armed: mode === 'attack' })
    advance(g, 45)
    assert.equal(g.score[team], 1)
    assert.deepEqual(g.pens, [0, 0])
    if (mode === 'attack') assert.equal(g.winner, team)
    else assert.equal(g.drones[id + 1].armed, true)
  }
})

test('阻擋｜從背後推對方進門，正式賽與守門練習都不能記阻擋', () => {
  const g = match()
  place(g, 0, { x: 0, y: RING.y, z: -RING.z + 0.05, vz: -2 })
  place(g, 4, { x: 0, y: RING.y, z: -RING.z + 0.27, vz: -4 })
  advance(g, 10)
  assert.deepEqual(g.score, [1, 0])
  assert.equal(g.stats[4].s, 0)
  const t = new Train({ mode: 'def', lv: 0 })
  t.start()
  for (let i = 0; i < 300 && !t.shots; i++) t.step()
  Object.assign(t.drones[0], { x: 0, y: RING.y, z: RING.z - 0.35, vz: 4.2 })
  Object.assign(t.drones[3], { x: 0, y: RING.y, z: RING.z - 0.13, vz: 2 })
  t.ai[3].ox = t.ai[3].oy = 0
  advance(t, 13)
  assert.ok(t.events.some(e => e.k === 'hit'))
  assert.equal(t.ok, 0)
  assert.equal(t.miss, 1)
})

test('邊界｜兩台球機相撞不能把球體擠出場外', () => {
  const g = match('attack')
  place(g, 0, { x: ARENA.hx - BALL_R, z: 2, y: RING.y })
  place(g, 1, { x: ARENA.hx - 3 * BALL_R, z: 2, y: RING.y, vx: 4 })
  g.step()
  assert.ok(g.drones[0].x <= ARENA.hx - BALL_R)
})

test('時間｜堵門冷卻剛好兩秒後，再堵滿 1.5 秒會再度判罰', () => {
  const g = match()
  const d = place(g, 1, { x: 0, y: RING.y, z: RING.z })
  advance(g, 90)
  d.z = RING.z - 0.7
  advance(g, 120)
  assert.equal(d.ringT, 0)
  d.z = RING.z
  advance(g, 90)
  assert.equal(g.stats[1].f, 2)
})

test('震動｜上次裝置回覆晚到不能誤停新效果，空效果清單不冒稱支援', async () => {
  let reject, calls = 0
  const delayed = new Promise((resolve, fail) => { reject = fail })
  const act = { effects: [], playEffect: () => calls++ ? Promise.resolve('complete') : delayed, reset() {} }
  const pad = { index: 0, vibrationActuator: act }
  const rum = new Rumble({ rumble: 80 })
  assert.equal(rum.support(pad), 'no')
  act.effects.push('dual-rumble')
  for (let i = 0; i < 2; i++) {
    rum.clear()
    rum.pulse(110, 0.5, 0.5)
    rum.tick(pad)
  }
  reject(Error('上一次已中止'))
  await Promise.resolve()
  assert.equal(rum.support(pad), 'dual')
  assert.equal(rum.on, true)
  assert.equal(calls, 2)
})

test('網路預測｜進場後一直收不到首筆快照也會判定失聯', () => {
  const s = new NetSession({ send() {} }, { opt: {}, names: [], game: 'A' }, 0)
  assert.equal(s.stale(), false)
  s.received -= 501
  assert.equal(s.stale(), true)
})

test('介面｜主程式用到的固定 ID 都存在於原始頁面，且不重複', () => {
  const entry = readFileSync(new URL('../src/entry.html', import.meta.url), 'utf8')
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
    .replace('<!--STUDENT_ENTRY-->', () => entry)
  const js = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(ids).size, ids.length)
  for (const [, id] of js.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id)
})

test('阻擋｜從門後撞上整顆穿過球門的攻擊球只記進球', () => {
  for (const kind of ['regular', 'penalty', 'shootout']) for (const team of [0, 1]) {
    const g = match(), dir = attackDir(team), striker = team * 3, keeper = (1 - team) * 3 + 1
    if (kind !== 'regular') {
      if (kind === 'shootout') g.so = { n: 1, g: [0, 0] }
      g.startPenalty({ team, so: kind === 'shootout' })
      advance(g, 156)
    }
    place(g, striker, { y: RING.y, z: (RING.z - 0.15) * dir, vz: 3 * dir })
    place(g, keeper, { x: 0, y: RING.y, z: (RING.z + 0.30) * dir })
    advance(g, 6)
    assert.ok(g.events.some(e => e.k === 'hit'))
    assert.equal(g.stats[striker].g, 1)
    assert.equal(g.stats[keeper].s, 0)
  }
})

test('守門練習｜重用球機編號時，新來球從出生點開始，不能立即失分', t => {
  t.mock.method(Math, 'random', () => 0.5)
  for (let lv = 0; lv < 5; lv++) {
    const s = new Train({ mode: 'def', lv })
    s.start()
    let shots = 0
    for (let i = 0; i < 60 * 300 && s.phase !== 'end'; i++) {
      s.step()
      for (const e of s.events) {
        if (e.k === 'shot') shots++
        if (e.k === 'tmiss') {
          assert.ok(s.ai[e.id].t > DT)
          assert.ok(s.drones[e.id].z >= s.cfg.rings[0].z + BALL_R - 1e-9)
        }
      }
      s.events.length = 0
    }
    assert.equal(shots, s.L.n)
    assert.equal(s.phase, 'end')
  }
})

test('守門碰到後仍進球，只算進球，不重複報一次成功阻擋', () => {
  for (const court of ['full', 'small']) for (const goal of ['std', 'easy']) for (const team of [0, 1]) {
    const g = match('standard', { court, goal })
    const { ring } = g.cfg
    const dir = attackDir(team), goalkeeper = (1 - team) * 3 + 1
    place(g, team * 3, { x: 0, y: ring.y, z: (ring.z - 0.4) * dir, vz: 3.5 * dir })
    place(g, goalkeeper, { x: 0, y: ring.y, z: (ring.z - 0.16) * dir, vz: 1.2 * dir })
    advance(g, 42)
    assert.equal(g.score[team], 1)
    assert.equal(g.stats[goalkeeper].s, 0)
    assert.ok(!g.events.some(e => e.k === 'save'))
  }
})

test('20 公分球被擠向牆或窄環，球機仍分開，不計假進球', () => {
  const g = match('attack', { court: 'small' })
  for (const d of g.drones) {
    place(g, d.id, { x: 1.4 - 2 * BALL_R * d.id, y: 1, z: 0, yaw: 0 })
    Object.assign(g.inputs[d.id], { r: 1, g: 2 })
  }
  advance(g, 200)
  const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) >= 2 * BALL_R - 0.0001
  for (const a of g.drones) {
    assert.ok(a.x <= g.cfg.A.hx - BALL_R)
    for (const b of g.drones) if (a !== b) assert.ok(apart(a, b))
  }
  for (const court of ['small', 'full']) {
    const s = match('standard', { court, goal: 'std' })
    const { inner, ring } = s.cfg
    const a = place(s, 0, { x: inner - BALL_R, y: ring.y, z: -ring.z })
    const b = place(s, 4, { x: inner - 3 * BALL_R, y: ring.y, z: -ring.z, vx: 6 })
    advance(s, 1)
    assert.ok(apart(a, b))
    assert.deepEqual(s.score, [0, 0])
  }
})

test('十個攻守專項均要由正面整球穿過，球心恰好停在環面仍能繼續', () => {
  for (const mode of ['atk', 'def']) for (let lv = 0; lv < 5; lv++) {
    const t = new Train({ mode, lv })
    t.start()
    const g = t.cfg.rings[0], d = t.drones[mode === 'atk' ? 0 : 3]
    g.up = 1
    const pass = n => {
      const depth = n * (mode === 'atk' ? -1 : 1)
      Object.assign(d, { y: g.y, x: g.x + Math.sin(g.yaw) * depth, z: g.z + Math.cos(g.yaw) * depth })
      return t.through(d, g)
    }
    assert.deepEqual([0.13, 0, -0.13, -0.06, 0, 0.04, 0.099, 0.10, 0.12].map(pass),
      [false, false, false, false, false, false, false, true, false])
  }
})
