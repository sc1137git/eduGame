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
import { Room } from './room.mjs';

const MAX_ROOMS = 12, MAX_CLIENTS = 160, INPUT_LIMIT = 150, CONTROL_LIMIT = 12;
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

export function cleanOpt(o) {
  return {
    mode: pick(o?.mode, ROOM_MODES, DEFAULTS.mode),
    minutes: pick(o?.minutes, [1, 2, 3, 5], DEFAULTS.minutes),
    sets: pick(o?.sets, [1, 3], 1),
    goal: pick(o?.goal, ['easy', 'std'], 'easy'),
    ai: pick(o?.ai, [0, 1, 2], 1),
  };
}

export function createClassroom({
  html = fs.readFileSync(new URL('./game.html', import.meta.url)),
  keepMs = 25000, idleMs = 5000,
} = {}) {
  const clients = new Set(), rooms = new Map();
  const code = randomBytes(5).toString('hex').toUpperCase();
  const addresses = ips();
  const hosts = new Set(['localhost', '127.0.0.1', os.hostname().toLowerCase(), ...addresses]);
  let nextId = 1, dirty = false;
  const lobby = () => { dirty = true; };
  const port = () => srv.address().port;
  const suffix = () => port() === 80 ? '' : ':' + port();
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
    if ((req.method === 'GET' || req.method === 'HEAD') && (route === '/' || route === '/host')) {
      return res.end(html);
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
    c.name = str(m.name, 10) || '飛手';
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
      t: 'hi', host: c.host, status,
      urls: c.host ? (srv.address().address === '127.0.0.1' ? ['127.0.0.1'] : addresses)
        .map(ip => 'http://' + ip + suffix()) : [],
    });
    if (status === 'seat') {
      // 新憑證尚未送達便再次斷線時，原分頁仍可拿手上的憑證重試。
      c.priorSeat = resume.seat;
      r.restore(c, seat);
    }
    if (status === 'watch') r.watch(c);
    lobby();
  }

  function closeRoom(r) {
    rooms.delete(r.id);
    for (const x of r.members) {
      x.room = null; x.tok = null;
      x.send({ t: 'closed', uid: r.uid });
    }
    r.members.clear();
    lobby();
  }

  function handle(c, m) {
    if (!c.hello) return m.t === 'hello' ? hello(c, m) : undefined;
    const r = c.room;
    const boss = c.local && c.host;
    const target = boss ? rooms.get(m.id) : r;
    const manage = target && (boss || target.owner() === c);
    const msg = (message) => c.send({ t: 'msg', m: message });
    switch (m.t) {
      case 'confirmSeat':
        if (r && c.tok && m.seat === c.tok) {
          c.confirmed = true;
          c.priorSeat = null;
        }
        return;
      case 'name':
        if (!r) c.name = str(m.name, 10) || '飛手';
        return;
      case 'i': case 'neutral':
        return r?.input(c, m);
      case 'create': {
        if (r) return;
        if (rooms.size >= MAX_ROOMS) return msg('最多同時開 ' + MAX_ROOMS + ' 個房間。');
        const id = nextId++;
        const n = new Room(id, str(m.name, 14) || '第 ' + id + ' 場', cleanOpt(m.opt), boss, lobby);
        rooms.set(id, n);
        if (!boss) n.take(c, Number.isInteger(m.slot) && m.slot >= 0 && m.slot < 6 ? m.slot : 0);
        return lobby();
      }
      case 'join': {
        if (r || boss) return;
        const n = rooms.get(m.id);
        if (!n) return msg('這個房間已經關閉了。');
        if (n.state === 'play') return msg('比賽已經開始，請先觀戰。');
        if (!n.take(c, m.slot)) msg('座位已有人，請換一個空位。');
        return;
      }
      case 'slot':
        if (r && r.slots.includes(c) && Number.isInteger(m.slot)) r.take(c, m.slot);
        return;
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
      case 'opt':
        if (manage && target.state !== 'play') {
          target.opt = cleanOpt(m.opt);
          target.push();
        }
        return;
      case 'start':
        if (manage) target.start();
        return;
      case 'startall':
        if (boss) for (const n of rooms.values()) if (n.slots.some(p => p && !p.off)) n.start();
        return;
      case 'stop':
        if (manage) target.stop();
        return;
      case 'close':
        if (boss && target) closeRoom(target);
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
      t: 'rooms', l: Array.from(rooms.values(), r => r.info()),
      n: [...clients].filter(c => c.hello && !c.host).length,
    });
    for (const c of clients) if (c.hello && (!c.room || c.host)) c.send(msg);
  });
  every(500, () => {
    const now = performance.now();
    for (const r of rooms.values()) {
      for (const c of r.slots) if (c?.off && now - c.off >= keepMs) r.detach(c, false, now);
      if (!r.keep && r.idle != null && now - r.idle > idleMs) closeRoom(r);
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
    for (const ip of urls) console.log('    http://' + ip + ':' + port);
    const teacher = 'http://localhost:' + port + '/host';
    console.log('\n老師大螢幕　' + teacher + '\n本機老師控制碼　' + classroom.code);
    console.log('控制碼請勿投影或交給學生。上課時請讓此視窗保持開啟，關閉即停止。\n');
    if (process.argv.includes('--open') && process.platform === 'win32') execFile('explorer.exe', [teacher]);
  });
}
