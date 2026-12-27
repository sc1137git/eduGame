// 老師端使用者帳戶只儲存一次配對。啟動教室但尚未登入主控時，不會向入口宣告老師在線。
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIPv4 } from 'node:net';
import { campusHost, campusNetworks, loopback } from './campus-network.mjs';
import { normalizePairKey, signPulse, classroomProof } from './campus-protocol.mjs';

const notices = {
  unpaired: '尚未設定校內入口。下方可做一次配對。',
  pending: '正在確認校內入口…',
  ready: '校內入口已連線，學生可用固定書籤。',
  idle: '已配對，登入主控後自動上線。',
  invalid: '請填校內入口的完整網址和 20 字配對碼。',
  denied: '入口或本機不在允許的校內網段，請洽網管。',
  offline: '暫時連不到校內入口，請確認網址、網路和入口主機。',
  cert: '無法驗證校內憑證。請網管核對網域、憑證和信任設定。',
  file: '無法讀寫配對設定，請檢查使用者目錄的檔案權限。',
  401: '配對未通過。請核對配對碼及兩台電腦的時間。',
  403: '入口拒絕連線。請網管確認校內網址、網段和網卡。',
  409: '另一台老師電腦正在使用這個入口，請等它下線。',
  429: '入口忙碌中，請稍候再試。',
};

function normalize(origin, raw) {
  const key = normalizePairKey(raw);
  if (typeof origin !== 'string' || origin.length > 280 || !key) return null;
  const s = origin.trim().replace(/\/student\/?$/, '');
  try {
    if (!campusHost(s)) return null;
    return { origin: new URL(s).origin, key };
  } catch { return null; }
}
function load(file) {
  if (!file || !fs.existsSync(file)) return null;
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > 1024 || process.platform !== 'win32' && info.mode & 0o077) throw Error();
  const { origin, key } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const pair = normalize(origin, key);
  if (!pair) throw Error();
  return pair;
}
function save(file, pair) {
  if (!file) return;
  if (!pair) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + '.' + randomBytes(8).toString('hex');
  fs.writeFileSync(tmp, JSON.stringify(pair) + '\n', { flag: 'wx', mode: 0o600 });
  try { fs.renameSync(tmp, file); }
  finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}

async function post(pair, payload, allowed, local, port, signal) {
  const hub = new URL(pair.origin);
  const address = isIPv4(hub.hostname) ? hub.hostname
    : (await lookup(hub.hostname, { family: 4 })).address;
  // 校內 DNS 逾時後才完成時，不能又送出一筆舊的上線通知。
  signal.throwIfAborted();
  if (!allowed(address) || local !== loopback(address)) return { status: 'denied' };
  const secure = hub.protocol === 'https:';
  if (loopback(address) && +(hub.port || (secure ? 443 : 80)) === port) return { status: 'invalid' };
  // 只使用剛核對的 IPv4，保留原網域給 HTTP Host 及 TLS 憑證檢查。禁止轉址。
  return new Promise(resolve => {
    const req = (secure ? https : http).request(pair.origin + '/api/pulse', {
      method: 'POST', signal, agent: false, family: 4,
      lookup(host, opts, cb) { cb(null, address, 4); },
      headers: { 'Content-Type': 'application/json' },
    });
    const finish = (status, url) => { clearTimeout(limit); resolve({ status, url, address }); };
    const limit = setTimeout(() => req.destroy(), 3000);
    // 只有伺服器憑證、無法追溯到校方信任根時，Node 也可能回報 UNABLE_TO_VERIFY_LEAF_SIGNATURE。
    req.on('error', error => finish(/CERT|ISSUER|SELF_SIGNED|TLS|UNABLE_TO_VERIFY_LEAF_SIGNATURE/.test(error.code || '') ? 'cert' : 'offline'));
    req.on('socket', socket => {
      const send = () => {
        // 由作業系統選出能到入口的網卡，不記死上次的 IPv4。
        const it = socket.localAddress;
        if (!allowed(it) || !isIPv4(it)) { finish('denied'); req.destroy(); return; }
        const url = 'http://' + it + (port === 80 ? '' : ':' + port) + '/student';
        const signed = signPulse(pair.key, { ...payload, at: Date.now(), url });
        req.on('response', res => {
          let response = '';
          res.setEncoding('utf8');
          res.on('error', () => finish('offline'));
          res.on('data', piece => {
            response += piece;
            if (response.length > 1024) { finish('offline'); req.destroy(); }
          });
          res.on('end', () => {
            if (res.statusCode !== 200) return finish(notices[res.statusCode] ? String(res.statusCode) : 'offline');
            try {
              if (JSON.parse(response).ok === true) return finish('ready', url);
            } catch {}
            finish('offline');
          });
        });
        req.end(JSON.stringify(signed));
      };
      socket.once(secure ? 'secureConnect' : 'connect', send);
    });
  });
}

export function createCampusClient({ file, networks, details, notify, everyMs = 4000, transport = post }) {
  const allowed = campusNetworks(networks);
  let pair, candidate, state = 'unpaired', online = false, closed = false;
  let error = '', busy = false, reply = null, refresh = false, seq = 0, job, badge;
  const session = randomBytes(16).toString('hex');
  try { pair = load(file); if (pair) state = 'idle'; }
  catch { state = 'file'; }
  function info() {
    return {
      origin: pair ? pair.origin + '/' : '', ready: state === 'ready' && online,
      persistent: !!file, state, note: notices[state], error: notices[error] || '', busy,
    };
  }
  function publish() {
    const next = JSON.stringify(info());
    if (badge !== next) { badge = next; notify(); }
  }
  async function pulse(p, active) {
    const { local, port } = details();
    if (!port) return { status: 'offline' };
    const controller = new AbortController();
    let limit;
    try {
      return await Promise.race([
        transport(p, { session, seq: ++seq, online: active }, allowed, local, port, controller.signal),
        new Promise(resolve => {
          limit = setTimeout(() => {
            controller.abort();
            resolve({ status: 'offline' });
          }, 3800);
        }),
      ]);
    } catch { return { status: 'offline' }; }
    finally { clearTimeout(limit); }
  }
  function update() {
    if (closed || !pair) return;
    if (job) { refresh = true; return; }
    if (state === 'idle' && !online) return;
    const was = online;
    if (was && state === 'idle') { state = 'pending'; publish(); }
    job = pulse(pair, was).then(result => {
      if (closed || busy) return;
      // 登出時若較早的上線封包仍在傳輸，必須補送新的下線通知。
      if (!online && was) { refresh = true; return; }
      if (!online) { state = 'idle'; reply = null; }
      else if (was) { state = result.status; if (state === 'ready') reply = result; }
      publish();
    }).finally(() => { job = null; if (refresh && !busy) { refresh = false; update(); } });
  }
  const tick = setInterval(() => { if (!busy && online) update(); }, everyMs);
  tick.unref();
  async function configure(origin, key, remove = false) {
    if (busy || closed) return;
    const next = remove ? null : normalize(origin, key);
    if (!remove && !next) { error = 'invalid'; publish(); return; }
    busy = true; error = ''; publish();
    try {
      await job;
      if (!online || closed) return;
      candidate = next;
      const validation = next ? await pulse(next, true) : null;
      if (next && validation.status !== 'ready') {
        // 即使第一份上線通知的回覆中斷，仍盡力撤銷，不能影響舊配對。
        if (validation.status === 'offline' && !pair && !closed) await pulse(next, false);
        error = validation.status;
        return;
      }
      if (closed || !online) { if (next) await pulse(next, false); return; }
      try { save(file, next); }
      catch {
        if (next && next.origin !== pair?.origin) await pulse(next, false);
        error = 'file'; return;
      }
      const prior = pair;
      pair = next; reply = validation;
      state = pair ? 'ready' : 'unpaired';
      if (prior && prior.origin !== pair?.origin) {
        await pulse(prior, false);
        // 同一入口可能同時有校內網域和 IP 兩個名稱。
        if (pair) refresh = true;
      }
    } finally {
      candidate = null; busy = false; publish();
      if (refresh || !online) { refresh = false; update(); }
    }
  }
  return {
    info, configure,
    active(value) {
      if (online === value || closed) return;
      online = value;
      if (busy) refresh = true;
      else update();
    },
    refresh() { if (!busy && online) update(); },
    proof(nonce, peer) {
      return online && !closed && pair && reply?.address === peer ? classroomProof(pair.key, session, nonce) : '';
    },
    async close() {
      closed = true; clearInterval(tick);
      // 可能已收到上線但仍未回應。趁監聽埠仍在，撤銷配對中和已配對的上線通知。
      const stop = [];
      if (pair && state !== 'idle') stop.push(pulse(pair, false));
      if (candidate && (candidate.origin !== pair?.origin || candidate.key !== pair?.key)) stop.push(pulse(candidate, false));
      await Promise.all(stop);
    },
  };
}
