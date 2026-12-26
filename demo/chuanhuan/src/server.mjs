// 教室伺服器：一台電腦執行，其他人用瀏覽器連進來。不連外網、不存個資。
import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url'; import { exec } from 'child_process';
import { WebSocketServer } from 'ws'; import { Sim, DEFAULTS, MODES, cleanInput, emptyInput } from './sim.js';
const here = path.dirname(fileURLToPath(import.meta.url)), PORT = +process.env.PORT || 8080, KEEP = 25000, MAXROOM = 12;
const page = () => fs.readFileSync(path.join(here, 'game.html'));
let html = page();
const ips = () => { const o = []; for (const [n, l] of Object.entries(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')) o.push([/vethernet|wsl|virtual|vmware|docker|tailscale|zerotier|vpn|tap|tun|loopback/i.test(n) ? 1 : 0, i.address]); return o.sort((a, b) => a[0] - b[0]).map((x) => x[1]); };
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/' || u === '/host') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); return r.end(html); }
  r.writeHead(404); r.end();
});
const wss = new WebSocketServer({ server: srv, maxPayload: 4096, perMessageDeflate: false });
const clients = new Set(), rooms = new Map(); let rid = 1;
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, n);
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };
const pick = (v, ok, d) => (ok.includes(v) ? v : d);
const cleanOpt = (o = {}) => ({ mode: pick(o.mode, Object.keys(MODES).filter((m) => m !== 'free'), DEFAULTS.mode), minutes: pick(+o.minutes, [1, 2, 3, 5], DEFAULTS.minutes), sets: pick(+o.sets, [1, 3], 1), goal: pick(o.goal, ['easy', 'std'], 'easy'), ai: pick(+o.ai, [0, 1, 2], 1) });
class Room {
  constructor(name, opt) { this.id = rid++; this.name = name; this.opt = opt; this.slots = new Array(6).fill(null); this.state = 'lobby'; this.sim = null; this.born = Date.now(); }
  names() { const b = ['小隼', '阿鷹', '麻雀', '白鷺', '藍鵲', '黑鳶']; return this.slots.map((c, i) => (c ? c.name : b[i])); }
  owner() { return this.slots.filter(Boolean).sort((a, b) => a.joined - b.joined).find((c) => !c.off) || null; }
  members() { return [...clients].filter((c) => c.room === this); }
  info() { const o = this.owner(); return { id: this.id, name: this.name, opt: this.opt, state: this.state, names: this.names(), slots: this.slots.map((c) => (c ? { n: c.name, off: c.off ? 1 : 0 } : 0)), owner: o ? this.slots.indexOf(o) : -1, score: this.sim ? this.sim.score : [0, 0] }; }
  push() { const i = this.info(); for (const c of this.members()) send(c, { t: 'room', r: i, me: this.slots.indexOf(c) }); lobby(); }
  start() { this.sim = new Sim(this.opt); this.state = 'play'; this.slots.forEach((c, i) => { this.sim.human[i] = !!(c && !c.off); if (c) { c.q = []; c.ack = 0; c.last = emptyInput(); } }); this.sim.start(); this.ev = []; this.push(); for (const c of this.members()) send(c, { t: 'go' }); }
  stop() { this.state = 'lobby'; this.sim = null; this.push(); }
  step() {
    const s = this.sim; if (!s) return;
    this.slots.forEach((c, i) => { if (!c || c.off) return; if (c.q.length > 5) c.q.splice(0, c.q.length - 3); const q = c.q.shift(); if (q) { c.ack = q[0]; c.last = q[1]; } s.inputs[i] = c.last; });
    s.step(); if (s.events.length) { this.ev.push(...s.events); s.events.length = 0; }
    if (s.tick % 2 === 0) { const sn = s.snapshot(); sn.t = 's'; sn.k = s.tick; sn.e = this.ev; const body = JSON.stringify(sn).slice(0, -1); this.ev = []; for (const c of this.members()) if (c.ws.bufferedAmount < 200000) send(c, body + ',"a":' + (c.ack || 0) + '}'); }
    if (s.phase === 'end' && this.state === 'play') { this.state = 'end'; this.push(); }
  }
}
let dirty = false; const lobby = () => { dirty = true; };
setInterval(() => { if (!dirty) return; dirty = false; const m = JSON.stringify({ t: 'rooms', l: [...rooms.values()].map((r) => r.info()), n: [...clients].filter((c) => c.hello && !c.host).length }); for (const c of clients) if (c.hello && (!c.room || c.host)) send(c, m); }, 200);
function leave(c) { const r = c.room; c.room = null; if (!r) return; const i = r.slots.indexOf(c); if (i >= 0) { r.slots[i] = null; if (r.sim) r.sim.human[i] = false; } r.push(); if (!r.slots.some(Boolean) && !r.keep) { r.idle = Date.now(); } lobby(); }
function take(c, r, slot) { slot = pick(slot | 0, [0, 1, 2, 3, 4, 5], 0); if (r.slots[slot] && r.slots[slot] !== c) { slot = r.slots.findIndex((x) => !x); if (slot < 0) return send(c, { t: 'msg', m: '這個房間已經滿了，可以改成觀戰。' }); } const old = r.slots.indexOf(c); if (old >= 0) { r.slots[old] = null; if (r.sim) r.sim.human[old] = false; } else if (c.room) leave(c); c.room = r; c.joined = c.joined && old >= 0 ? c.joined : Date.now(); r.slots[slot] = c; c.q = []; c.ack = 0; c.last = emptyInput(); if (r.sim) r.sim.human[slot] = true; r.push(); }
wss.on('connection', (ws, q) => {
  const ip = q.socket.remoteAddress || ''; const c = { ws, name: '飛手', local: /^(::1|127\.|::ffff:127\.)/.test(ip), q: [], ack: 0, last: emptyInput(), room: null }; clients.add(c); ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); ws.on('error', () => {});
  ws.on('message', (d) => { let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; try { handle(c, m); } catch (e) { console.error('訊息處理失敗', e.message); } });
  ws.on('close', () => { clients.delete(c); const r = c.room; if (!r) return lobby(); const i = r.slots.indexOf(c); if (i < 0) return lobby(); c.off = Date.now(); if (r.sim) r.sim.human[i] = false; r.push(); });
});
function handle(c, m) {
  const r = c.room, inSlot = r && r.slots.includes(c), boss = c.local && c.host;
  switch (m.t) {
    case 'i': if (inSlot && r.sim && Number.isFinite(m.q) && c.q.length < 30) c.q.push([m.q, cleanInput(m.i)]); return;
    case 'hello': {
      c.name = str(m.name, 10) || '飛手'; c.tok = str(m.tok, 40); c.hello = true; c.host = !!m.host && c.local;
      send(c, { t: 'hi', host: c.host, urls: c.host ? ips().map((i) => `http://${i}:${PORT}`) : [] });
      if (c.tok) for (const rm of rooms.values()) { const i = rm.slots.findIndex((x) => x && x.tok === c.tok && x !== c); if (i >= 0) { const o = rm.slots[i]; clients.delete(o); o.room = null; try { o.ws.close(); } catch { /* 已斷 */ } c.joined = o.joined; c.room = rm; rm.slots[i] = c; if (rm.sim) { rm.sim.human[i] = true; } rm.push(); if (rm.sim) send(c, { t: 'go' }); break; } }
      return lobby(); }
    case 'create': { if (rooms.size >= MAXROOM) return send(c, { t: 'msg', m: `最多同時開 ${MAXROOM} 個房間。` }); const n = new Room(str(m.name, 14) || `第 ${rid} 場`, cleanOpt(m.opt)); n.keep = boss; rooms.set(n.id, n); if (!boss) take(c, n, m.slot); return lobby(); }
    case 'join': { const n = rooms.get(m.id); if (!n) return send(c, { t: 'msg', m: '這個房間已經關閉了。' }); let s = m.slot; if (s == null) { const cnt = (t) => n.slots.slice(t * 3, t * 3 + 3).filter(Boolean).length, t = cnt(0) <= cnt(1) ? 0 : 1; s = [0, 1, 2].map((x) => x + t * 3).find((x) => !n.slots[x]); } return take(c, n, s); }
    case 'slot': if (inSlot && r.state !== 'play') { if (r.slots[m.slot | 0]) return; take(c, r, m.slot); } return;
    case 'watch': { const n = rooms.get(m.id); if (!n) return; if (c.room !== n) { if (r) leave(c); c.room = n; } send(c, { t: 'room', r: n.info(), me: -1 }); if (n.sim) send(c, { t: 'go' }); return; }
    case 'leave': leave(c); return;
    case 'opt': { const n = boss ? rooms.get(m.id) : r; if (n && n.state !== 'play' && (boss || n.owner() === c)) { n.opt = cleanOpt(m.opt); n.push(); } return; }
    case 'start': { const n = boss ? rooms.get(m.id) : r; if (n && n.state !== 'play' && (boss || n.owner() === c)) n.start(); return; }
    case 'startall': if (boss) for (const n of rooms.values()) if (n.state !== 'play' && n.slots.some(Boolean)) n.start(); return;
    case 'stop': { const n = boss ? rooms.get(m.id) : r; if (n && (boss || n.owner() === c)) n.stop(); return; }
    case 'close': if (boss && rooms.has(m.id)) { const n = rooms.get(m.id); rooms.delete(m.id); for (const x of n.members()) { x.room = null; send(x, { t: 'closed' }); } lobby(); } return;
    case 'ping': send(c, { t: 'pong', n: m.n }); return;
  }
}
// 固定每秒 60 步；電腦短暫卡住時最多補 6 步
let last = performance.now(), acc = 0;
setInterval(() => { const n = performance.now(); acc = Math.min(acc + (n - last) / 1000, 0.1); last = n; while (acc >= 1 / 60) { acc -= 1 / 60; for (const r of rooms.values()) r.step(); } }, 4);
setInterval(() => { const now = Date.now(); for (const r of [...rooms.values()]) { let ch = false; r.slots.forEach((c, i) => { if (c && c.off && now - c.off > KEEP) { r.slots[i] = null; ch = true; } }); if (ch) r.push(); if (!r.keep && !r.slots.some(Boolean) && now - r.born > 5000) { rooms.delete(r.id); for (const x of r.members()) { x.room = null; send(x, { t: 'closed' }); } lobby(); } } }, 2000);
setInterval(() => { for (const c of clients) { if (!c.ws.isAlive) { c.ws.terminate(); continue; } c.ws.isAlive = false; c.ws.ping(); } }, 8000);
srv.on('error', (e) => { console.log(e.code === 'EADDRINUSE' ? `\n連接埠 ${PORT} 已經被占用。可能是伺服器已經開著了，請先關掉另一個黑色視窗。\n` : e); process.exit(1); });
srv.listen(PORT, '0.0.0.0', () => { const l = ips(); console.log('\n============================================\n  穿環！無人機足球　教室伺服器已啟動\n============================================\n\n學生請用 Chrome 或 Edge 開啟：\n'); (l.length ? l : ['（找不到區網位址，請檢查網路）']).forEach((i) => console.log('    http://' + i + ':' + PORT)); console.log(`\n老師大螢幕： http://localhost:${PORT}/host\n\n上課時請讓這個視窗開著，關掉就會停止。\n`); if (process.argv.includes('--open')) exec(process.platform === 'win32' ? `start "" "http://localhost:${PORT}/host"` : 'true'); });
