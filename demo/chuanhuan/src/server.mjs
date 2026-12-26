// 教室伺服器：只保存本次啟動期間的房間和連線資料。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { DEFAULTS, ROOM_MODES } from './sim.js';
import { actionScope } from './class-actions.js';
import { Classroom, MAX_ROOMS, MAX_ROSTER } from './classroom.mjs';
import { serveTutorial } from './tutorial.mjs';

const MAX_CLIENTS = 160, INPUT_LIMIT = 150, CONTROL_LIMIT = 12;
const ips = () => {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const addr of list || []) {
    if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
      const virtual = /vethernet|wsl|virtual|vmware|docker|tailscale|zerotier|vpn|tap|tun|loopback/i.test(name);
      out.push([Number(virtual), addr.address]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
};
const local = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const str = (v, n) => typeof v === 'string'
  ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n)
  : '';
const pick = (v, ok, d) => ok.includes(v) ? v : d;

function cleanRoster(raw) {
  if (!Array.isArray(raw) || raw.length > MAX_ROSTER) return null;
  // 多保留一字以偵測超長姓名，避免截斷後與名單上的其他同學同名。
  const names = raw.map(v => str(v, 11));
  if (names.some(n => !n || n.length > 10) || new Set(names).size !== names.length) return null;
  return names;
}

export function cleanOpt(o, teacher = false) {
  const sets = pick(o?.sets, [1, 3], 1);
  return {
    mode: pick(o?.mode, ROOM_MODES, DEFAULTS.mode),
    minutes: pick(o?.minutes, [1, 2, 3, 5], DEFAULTS.minutes),
    sets,
    ...(teacher && sets === 1 && o?.timed === true ? { timed: true } : {}),
    goal: pick(o?.goal, ['easy', 'std'], 'easy'),
    ai: pick(o?.ai, [0, 1, 2], 1),
  };
}

export function createClassroom(options = {}) {
  const { keepMs = 25000, idleMs = 5000 } = options;
  function page(name, supplied) {
    if (supplied != null) return supplied;
    const file = new URL(name, import.meta.url);
    // 單元測試可以只提供一份測試頁，不必先建置其他頁面。
    if (options.html != null && !fs.existsSync(file)) return options.html;
    return fs.readFileSync(file);
  }
  const html = page('./game.html', options.html);
  const studentMovie = options.studentFile ?? new URL('../學生操作.mp4', import.meta.url);
  const pages = new Map([
    ['/', html], ['/student', html], ['/host', html],
    ['/teacher', page('./teacher.html', options.teacherHtml)],
    ['/scoreboard', page('./scoreboard.html', options.boardHtml)],
  ]);
  const clients = new Set();
  const code = randomBytes(5).toString('hex').toUpperCase();
  const addresses = ips();
  const hostname = os.hostname().toLowerCase();
  const hosts = new Set(['localhost', '127.0.0.1', hostname, hostname + '.local', ...addresses]);
  let dirty = false, notifyAll = false;
  const lobby = () => { dirty = true; };
  const teacherOnline = () => [...clients].some(c => c.hello && c.host && c.local && c.ws.readyState === 1);
  const school = new Classroom(lobby, teacherOnline);
  const rooms = school.rooms;
  const port = () => srv.address().port;
  const suffix = () => port() === 80 ? '' : ':' + port();
  const urls = () => (srv.address().address === '127.0.0.1' ? ['127.0.0.1'] : addresses)
    .map(ip => 'http://' + ip + suffix());
  const validHost = (req) => {
    const host = req.headers.host?.toLowerCase();
    if (!host) return false;
    const name = host.split(':')[0];
    if (!hosts.has(name) || host !== name + suffix()) return false;
    return !['localhost', '127.0.0.1'].includes(name) || local(req);
  };
  const srv = http.createServer((req, res) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const route = req.url.split('?')[0];
    if (!validHost(req) || (route === '/host' && !local(req))) {
      res.writeHead(403);
      return res.end('請在執行伺服器的電腦使用老師網址。');
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (pages.has(route)) return res.end(pages.get(route));
      if (route === '/tutorial.mp4') return serveTutorial(req, res, options.tutorialFile);
      if (route === '/student.mp4') return serveTutorial(req, res, studentMovie);
      if (route === '/teacher-online.svg') {
        if (!teacherOnline()) {
          res.writeHead(404);
          return res.end();
        }
        // file: 學生入口只靠圖片載入事件偵測。其他頁面和資料維持原來源限制。
        res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
      }
      if (route === '/api/scoreboard') {
        if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host.toLowerCase()) {
          res.writeHead(403);
          return res.end();
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        return res.end(JSON.stringify(school.scoreboard(urls())));
      }
    }
    res.writeHead(404);
    res.end();
  });
  const wss = new WebSocketServer({
    server: srv, path: '/', maxPayload: 4096, perMessageDeflate: false,
    verifyClient: ({ req, origin }) => clients.size < MAX_CLIENTS && validHost(req)
      && origin === 'http://' + req.headers.host.toLowerCase(),
  });

  // 握手只認伺服器先前核發的座位憑證。仍在線的座位不被另一分頁取代。
  function hello(c, m) {
    if (m.host === true && (!c.local || m.code !== code)) {
      c.send({ t: 'denied' });
      c.ws.close(1008);
      return;
    }
    c.host = m.host === true;
    if (c.host) notifyAll = true;
    c.name = str(m.name, school.roster.length ? 11 : 10) || '飛手';
    c.hello = true;
    const resume = m.resume;
    const r = rooms.get(resume?.id);
    let status = resume ? 'lost' : 'fresh', seat = -1;
    if (r && r.uid === resume.uid) {
      if (resume.watch === true) {
        if (r.state !== 'lobby' && !resume.leave) status = 'watch';
      } else if (!c.host && typeof resume.seat === 'string') {
        seat = r.slots.findIndex(x => x && (x.tok === resume.seat || x.priorSeat === resume.seat));
        const previous = r.slots[seat];
        if (previous && !previous.off) status = 'busy';
        else if (previous && performance.now() - previous.off < keepMs) {
          if (resume.leave) { r.detach(previous); status = 'left'; }
          else status = 'seat';
        }
      }
    }
    c.send({
      t: 'hi', host: c.host, status, ...school.lobby(),
      urls: c.host ? urls() : [],
    });
    if (status === 'seat') {
      // 新憑證尚未送達便再次斷線時，原分頁仍可拿手上的憑證重試。
      c.priorSeat = resume.seat;
      r.restore(c, seat);
    }
    if (status === 'watch') r.watch(c);
    lobby();
  }

  function reportWaiting(c) {
    c.send({ t: 'waiting', name: school.waiting.has(c) ? c.name : '' });
  }

  function handle(c, m) {
    if (!c.hello) return m.t === 'hello' ? hello(c, m) : undefined;
    const r = c.room;
    const boss = c.local && c.host;
    const target = boss ? rooms.get(m.id) : r;
    const manage = target && (boss || (!target.managed && target.owner() === c));
    const msg = (message) => c.send({ t: 'msg', m: message });
    // 另一個主控可能已結束舊班，又開好下一班。舊畫面送出的全班操作不能跨班生效。
    if (m.classId !== undefined && m.classId !== school.classId && (boss || ['wait', 'quickjoin', 'join'].includes(m.t))) {
      if (m.t === 'wait') reportWaiting(c);
      return msg(boss ? '班級已經變動，這次操作已取消。請確認畫面後再試。' : '班級已經變動，請重新確認姓名和場地。');
    }
    if (boss && m.scope !== undefined && m.scope !== actionScope(rooms.values(), m.t, m.id)) {
      return msg('場次已經變動，這次操作已取消。請確認畫面後再試。');
    }
    if (school.waiting.has(c) && ['join', 'quickjoin', 'create', 'watch'].includes(m.t)) {
      return msg('請先取消排隊，再加入其他場地或觀戰。');
    }
    if (boss && school.waiting.size && (m.t === 'startall' || m.t === 'start')) {
      return msg('還有同學正在等候分隊，請先分配座位。');
    }
    switch (m.t) {
      case 'confirmSeat':
        if (r && c.tok && m.seat === c.tok) {
          c.confirmed = true;
          c.priorSeat = null;
        }
        return;
      case 'name':
        if (!r && !school.waiting.has(c)) c.name = str(m.name, school.roster.length ? 11 : 10) || '飛手';
        return;
      case 'i': case 'neutral':
        return r?.input(c, m);
      case 'prepare': {
        if (!boss) return;
        if (rooms.size) return msg('請先關閉現有房間，再建立班級。');
        const roster = cleanRoster(m.roster === undefined ? [] : m.roster);
        if (!roster) return msg('名單最多 72 名，每個姓名限 1 至 10 字，不能重複。');
        if (m.assignment !== undefined && !['manual', 'random'].includes(m.assignment)) return msg('請選擇手動或隨機分隊。');
        if (!school.prepare(m.count, cleanOpt(m.opt, boss), roster, m.assignment)) return msg('請選擇 1 到 ' + MAX_ROOMS + ' 個場地。');
        return;
      }
      case 'addNames': {
        if (!boss) return;
        const names = cleanRoster(m.roster);
        if (!names || !school.addNames(names)) return msg('請在有名單的班級補上未使用的姓名，每名限 1 至 10 字，共最多 72 名。');
        notifyAll = true;
        return;
      }
      case 'wait': case 'cancelWait': {
        let error;
        if (m.t === 'wait') error = school.wait(c, str(m.name, 11));
        else school.cancelWait(c);
        reportWaiting(c);
        if (error) msg(error);
        return;
      }
      case 'shuffle':
        if (boss && !school.shuffle()) msg('請等所有比賽結束並解除集合，再分配座位。');
        return;
      case 'create': {
        if (r) return;
        if (!boss && school.classroom) return msg('現在由老師分場，請加入老師的房間。');
        const n = school.create(str(m.name, 14), cleanOpt(m.opt, boss), boss);
        if (!n) return msg('最多同時開 ' + MAX_ROOMS + ' 個房間。');
        if (!boss) n.take(c, Number.isInteger(m.slot) && m.slot >= 0 && m.slot < 6 ? m.slot : 0);
        return;
      }
      case 'quickjoin': case 'join': {
        if (r || boss) return;
        if (school.assignment === 'random') return msg('老師將隨機分隊，請先排隊。');
        const name = m.name === undefined ? c.name : str(m.name, school.roster.length ? 11 : 10);
        const error = school.nameError(name);
        if (error) return msg(error);
        if (m.t === 'quickjoin') {
          if (!school.quickJoin(c, name)) msg('目前沒有可加入的老師場地，請等老師開場或先觀戰。');
          return;
        }
        const n = rooms.get(m.id);
        if (!n) return msg('這個房間已經關閉了。');
        if (n.state === 'play') return msg('比賽已經開始，請先觀戰。');
        if (n.managed && school.freeSeats <= school.waiting.size) return msg('已沒有空位，請等老師加開場地。');
        if (!n.take(c, m.slot, { name })) msg('座位已有人，請換一個空位。');
        return;
      }
      case 'slot':
        if (r?.assignment === 'random') return msg('老師已經隨機分隊，請留在原座位。');
        if (r && r.slots.includes(c) && Number.isInteger(m.slot)) r.take(c, m.slot);
        return;
      case 'ready':
        return r?.setReady(c, m.value);
      case 'watch':
        if (!rooms.get(m.id)?.watch(c)) msg('目前無法觀戰，請等比賽開始。');
        return;
      case 'leave':
        if (r && m.uid === r.uid) {
          r.detach(c);
          c.tok = null;
          lobby();
        }
        if (typeof m.uid === 'string') c.send({ t: 'left', uid: m.uid });
        return;
      case 'classOpt':
        if (boss && !school.setOptions(cleanOpt(m.opt, boss))) msg('請等所有場次結束再修改賽制。');
        return;
      case 'opt':
        if (manage && target.state !== 'play') {
          target.opt = cleanOpt(m.opt, boss);
          target.push();
        }
        return;
      case 'start':
        if (m.demo === true && (!boss || school.playing || [...rooms.values()].some(room => room.slots.some(Boolean)))) {
          return msg('已有人入座或比賽正在進行，這次 AI 示範已取消。');
        }
        if (manage && school.held) return msg('集合中，請等老師按繼續。');
        if (manage) target.start();
        return;
      case 'startall':
        if (boss && !school.startAll()) msg('請先解除集合並等各場比賽結束。');
        return;
      case 'stop':
        if (manage) {
          target.stop();
          if (!school.playing) school.hold(false);
        }
        return;
      case 'stopall':
        if (boss) school.stopAll();
        return;
      case 'hold':
        if (boss) school.hold(m.value);
        return;
      case 'rotate':
        if (boss && !school.rotate()) msg('請先等各場比賽結束，再輪換前鋒。');
        return;
      case 'resetClass':
        if (boss && !school.reset()) msg('請先等各場比賽結束或停止比賽，再結束班級。');
        return;
      case 'close':
        if (boss && target) school.close(target);
        return;
    }
  }

  wss.on('connection', (ws, req) => {
    const c = {
      ws, name: '飛手', room: null, local: local(req), alive: true,
      since: performance.now(), inputs: 0, controls: 0,
      send(data, replaceable = false) {
        if (ws.readyState !== 1) return;
        if (ws.bufferedAmount > 512000) return ws.terminate();
        if (replaceable && ws.bufferedAmount > 128000) return;
        ws.send(typeof data === 'string' ? data : JSON.stringify(data));
      },
    };
    clients.add(c);
    const deadline = setTimeout(() => { if (!c.hello) ws.terminate(); }, 8000);
    ws.on('pong', () => { c.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('message', (data, binary) => {
      if (ws.readyState !== 1) return;
      const now = performance.now();
      if (now - c.since >= 1000) { c.since = now; c.inputs = c.controls = 0; }
      if (++c.inputs > INPUT_LIMIT) return ws.close(1008);
      if (binary) return;
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (!m || typeof m.t !== 'string' || Array.isArray(m)) return;
      if (m.t !== 'i' && m.t !== 'neutral' && m.t !== 'leave' && ++c.controls > CONTROL_LIMIT) {
        return ws.close(1008);
      }
      try { handle(c, m); } catch (e) { console.error('訊息處理失敗', e.message); }
    });
    ws.on('close', () => {
      clearTimeout(deadline);
      clients.delete(c);
      if (c.host) notifyAll = true;
      school.cancelWait(c);
      // 首次入座但還沒收到房間資料就斷線，不要留下無人能復位的保留席。
      c.room?.detach(c, !!(c.confirmed || c.priorSeat));
      lobby();
    });
  });

  const timers = [];
  const every = (ms, f) => timers.push(setInterval(f, ms));
  let last = performance.now(), acc = 0;
  every(4, () => {
    const now = performance.now();
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      for (const r of rooms.values()) r.step(now);
    }
  });
  every(200, () => {
    if (!dirty) return;
    dirty = false;
    const msg = JSON.stringify({
      t: 'rooms', ...school.lobby(), l: Array.from(rooms.values(), r => r.info()),
      n: [...clients].filter(c => c.hello && !c.host).length,
    });
    for (const c of clients) if (c.hello && (notifyAll || !c.room || c.host)) c.send(msg);
    notifyAll = false;
  });
  every(500, () => {
    const now = performance.now();
    for (const r of rooms.values()) {
      for (const c of r.slots) if (c?.off && now - c.off >= keepMs) r.detach(c, false, now);
      if (!r.managed && r.idle != null && now - r.idle > idleMs) school.close(r);
    }
  });
  every(8000, () => {
    for (const c of clients) {
      if (!c.alive) c.ws.terminate();
      else if (c.ws.readyState === 1) { c.alive = false; c.ws.ping(); }
    }
  });
  function close() {
    for (const timer of timers) clearInterval(timer);
    for (const c of clients) c.ws.terminate();
    wss.close();
    return new Promise(resolve => srv.close(resolve));
  }
  return { srv, close, code, addresses };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT 必須是 1 到 65535 的整數');
  const classroom = createClassroom();
  const host = process.argv.includes('--local') ? '127.0.0.1' : '0.0.0.0';
  classroom.srv.on('error', e => {
    console.error(e.code === 'EADDRINUSE' ? '連接埠 ' + port + ' 已經被占用，請先關掉另一個伺服器。' : e.message);
    process.exit(1);
  });
  classroom.srv.listen(port, host, () => {
    console.log('\n穿環！無人機足球　教室伺服器已啟動\n');
    const urls = host === '127.0.0.1' ? [host] : classroom.addresses;
    console.log('學生請用瀏覽器開啟');
    if (!urls.length) console.log('找不到區網位址，請檢查網路。');
    for (const ip of urls) console.log('    http://' + ip + ':' + port + '/student');
    const teacher = 'http://localhost:' + port + '/host';
    console.log('\n教師研習教材　http://localhost:' + port + '/teacher');
    console.log('投影記分板　http://localhost:' + port + '/scoreboard');
    console.log('\n老師主控台　' + teacher + '\n本機老師控制碼　' + classroom.code);
    console.log('請只投影記分板。不要投影老師主控台或此視窗，也不要將控制碼交給學生。');
    console.log('上課時請讓此視窗保持開啟，關閉即停止。\n');
    if (process.argv.includes('--open') && process.platform === 'win32') execFile('explorer.exe', [teacher]);
  });
}
