// 校內固定入口。接受已配對老師機的簽章通知，只轉接學生的遊戲操作。
import http from 'node:http';
import https from 'node:https';
import { campusNetworks, campusHost, suffix, ipv4, loopback } from './campus-network.mjs';
import { attachStudentRelay } from './campus-relay.mjs';
import { serveTutorial } from './tutorial.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newPairKey, normalizePairKey, verifyPulse, LEASE_MS, CLOCK_SKEW_MS } from './campus-protocol.mjs';

const MAX_BYTES = 1024;

export function createCampusHub({ html, gameHtml, studentFile, key, origin, tls, now = Date.now, networks } = {}) {
  const secret = normalizePairKey(key);
  if (!secret) throw Error('校內入口的配對碼無效。');
  const page = html ?? fs.readFileSync(new URL('./campus.html', import.meta.url));
  // 入口也提供遊戲和影片，書籤永遠保留校內網址。只有即時操作經由入口轉接。
  const game = gameHtml ?? (html == null ? fs.readFileSync(new URL('./campus-student.html', import.meta.url)) : html);
  const controls = html ?? fs.readFileSync(new URL('./controls.html', import.meta.url));
  const movie = studentFile ?? new URL('../學生操作.mp4', import.meta.url);
  const allowed = campusNetworks(networks), proxyHost = campusHost(origin);
  const hostname = os.hostname().toLowerCase();
  function sameOrigin(req) {
    const host = req.headers.host?.toLowerCase();
    const scheme = proxyHost && host === proxyHost ? new URL(origin).protocol : tls ? 'https:' : 'http:';
    return !!host && req.headers.origin === scheme + '//' + host;
  }
  function validHost(req, peer) {
    const host = req.headers.host?.toLowerCase();
    if (!host || req.headersDistinct.host.length !== 1) return false;
    const name = host.split(':')[0], local = name === 'localhost' || loopback(name);
    if (local && !loopback(peer)) return false;
    if (host === proxyHost) return true;
    return host === name + suffix(req.socket.localPort, !!tls) &&
      (local || name === ipv4(req.socket.localAddress) || name === hostname || name === hostname + '.local');
  }

  // 同一台老師機重連、更換網卡或 IP 都能即時更新。不同場次不能搶走正在上課的入口。
  const seen = new Map();
  let teacher;
  function active(t) {
    if (teacher && (t < teacher.at || t - teacher.at >= LEASE_MS)) teacher = null;
    return teacher;
  }
  function pulse(m, peer) {
    const t = now();
    if (!verifyPulse(secret, m, t)) return 401;
    const ip = new URL(m.url).hostname;
    // 一般校網只接受實際發出通知的老師機，不讓一台老師指定其他校內主機。
    // 本機配對可用於同機架站；純本機目標一律不向其他裝置開放。
    if (!allowed(ip) || (!loopback(peer) && ip !== peer)) return 403;
    // 下線、逾時或別台主控佔用時也要記住序號，避免稍後收到同一通知誤顯示上線。
    for (const [id, p] of seen) if (p.until < t) seen.delete(id);
    const last = seen.get(m.session);
    if (last && m.seq <= last.seq) return 409;
    if (!last && seen.size >= 512) return 429;
    // 記住完整的時鐘容差。如果老師機校時往回跳，較早送出的封包仍有可能標著較晚時間。
    seen.set(m.session, { seq: m.seq, until: t + 2 * CLOCK_SKEW_MS });
    if (active(t) && teacher.session !== m.session) return 409;
    teacher = m.online ? { session: m.session, url: m.url, at: t } : null;
    relay.refresh();
    return 200;
  }

  function target(req) {
    const peer = ipv4(req.socket.remoteAddress);
    if (!allowed(peer) || !validHost(req, peer)) return null;
    const t = active(now());
    if (!t || (!loopback(peer) && loopback(new URL(t.url).hostname))) return null;
    return t;
  }

  const srv = (tls ? https : http).createServer({ ...tls, headersTimeout: 5000, requestTimeout: 10000, maxHeaderSize: 8192 }, (req, res) => {
    req.on('error', () => res.destroy());
    const reply = (status, data = { ok: false }) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    const peer = ipv4(req.socket.remoteAddress);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; connect-src 'self'; img-src data:; media-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    if (!allowed(peer) || !validHost(req, peer)) return reply(403);
    const route = req.url.split('?')[0];
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (route === '/' || route === '/student') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(route === '/student' && target(req) ? game : page);
      }
      if (route === '/controls') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(controls);
      }
      if (route === '/student.mp4') return serveTutorial(req, res, movie);
      if (route === '/advanced.mp4') return serveTutorial(req, res, new URL('../進階油門與旗號.mp4', import.meta.url));
      if (route === '/join.mp4') return serveTutorial(req, res, new URL('../報到操作.mp4', import.meta.url));
      if (route === '/api/status') {
        if (req.headers.origin && !sameOrigin(req)) return reply(403);
        const online = !!target(req);
        return reply(200, { online, url: online ? '/student' : null });
      }
    }
    if (req.method !== 'POST' || req.url !== '/api/pulse') return reply(404);
    // 只收老師機程式的 JSON。瀏覽器表單及跨來源要求不能登記。
    if (req.headers.origin !== undefined) return reply(403);
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'])) return reply(415);
    if (+req.headers['content-length'] > MAX_BYTES) return reply(413);
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      if (size > MAX_BYTES) return;
      size += chunk.length;
      if (size > MAX_BYTES) return reply(413);
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > MAX_BYTES) return;
      let m;
      try { m = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return reply(400); }
      const status = pulse(m, peer);
      reply(status, { ok: status === 200 });
    });
  });
  srv.maxConnections = 320;
  srv.setTimeout(10000);
  const relay = attachStudentRelay(srv, req => sameOrigin(req) ? target(req) : null, secret);
  const close = () => new Promise(resolve => { relay.close(); srv.close(resolve); srv.closeAllConnections(); });
  return { srv, close };
}

// 使用者目錄和遊戲分開。Windows 依作業系統帳戶權限保護配對檔。
export function loadCampusKey(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(file, newPairKey() + '\n', { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > 128) throw Error('校內入口的配對檔格式不正確。');
  if (process.platform !== 'win32' && (info.mode & 0o077)) {
    throw Error('配對檔需限制為只有擁有者可讀寫。請管理員將檔案權限設為 600。');
  }
  const key = normalizePairKey(fs.readFileSync(file, 'utf8'));
  if (!key) throw Error('校內入口的配對檔無效。請檢查原檔，程式不會自動覆寫。');
  return key;
}

function start() {
  const port = Number(process.env.CAMPUS_PORT || process.env.PORT || 8090);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('校內入口連接埠必須是 1 至 65535 的整數。');
  const local = process.argv.includes('--local');
  const file = process.env.CAMPUS_KEY_FILE || path.join(os.homedir(), '.chuanhuan', 'campus-key');
  const origin = process.env.CAMPUS_ORIGIN, networks = process.env.CAMPUS_NETWORKS;
  const cert = process.env.CAMPUS_CERT_FILE, privateKey = process.env.CAMPUS_TLS_KEY_FILE;
  if (!!cert !== !!privateKey) throw Error('請一併指定校方的 HTTPS 憑證和私鑰。');
  const tls = cert ? { cert: fs.readFileSync(cert), key: fs.readFileSync(privateKey), minVersion: 'TLSv1.2' } : null;
  if (tls && origin && !origin.startsWith('https://')) throw Error('請將 CAMPUS_ORIGIN 設為學校的 HTTPS 網址。');
  const key = loadCampusKey(file);
  const { srv } = createCampusHub({ key, origin, networks, tls });
  srv.on('error', err => {
    console.error(err.code === 'EADDRINUSE' ? '校內入口連接埠 ' + port + ' 已被占用。' : err.message);
    process.exitCode = 1;
  });
  srv.listen(port, local ? '127.0.0.1' : '0.0.0.0', () => {
    const allowed = campusNetworks(networks);
    const addresses = local ? ['127.0.0.1'] : Object.values(os.networkInterfaces()).flat()
      .filter(a => a.family === 'IPv4' && !a.internal && allowed(a.address)).map(a => a.address);
    const hosts = !local && origin ? [campusHost(origin)] : addresses.map(ip => ip + suffix(port, !!tls));
    console.log('\n穿環！無人機足球　校內固定入口已啟動');
    console.log(local ? '只供本機測試' : '學生只需把以下校內入口加入書籤');
    for (const host of hosts) console.log('    ' + (origin && !local ? new URL(origin).protocol : tls ? 'https:' : 'http:') + '//' + host + '/');
    if (!hosts.length) console.log('未找到允許的網卡，請檢查校內連線和 CAMPUS_NETWORKS。');
    console.log('入口配對碼只給老師設定，請勿投影或分享給學生。');
    if (process.stdout.isTTY) console.log('配對碼　' + key.match(/.{5}/g).join('-'));
    else console.log('配對碼請由管理員在入口機查閱 ' + file);
    console.log('老師換 IP 可繼續使用原入口。請保持校內入口及其固定網址可用。\n');
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { start(); }
  catch (err) { console.error('無法啟動校內入口。' + err.message); process.exitCode = 1; }
}
