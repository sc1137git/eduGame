// 學生只連校內入口。入口只轉接遊戲的文字訊息，不轉送老師主控、網頁請求、Cookie 或網址參數。
import WebSocket, { WebSocketServer } from 'ws';
import { randomBytes } from 'node:crypto';
import { checkClassroomProof } from './campus-protocol.mjs';

export function attachStudentRelay(srv, target, secret) {
  const links = new Set();
  const wss = new WebSocketServer({
    server: srv, path: '/', perMessageDeflate: false, maxPayload: 4096,
    verifyClient: ({ req }) => links.size < 150 && req.url === '/' && !!target(req),
  });
  // IP、主控或配對換了就斷開舊連線。遊戲沿用原本的座位與斷線重連機制。
  function refresh() {
    for (const link of links) {
      const t = target(link.req);
      if (!t || t.url !== link.url || t.session !== link.session) link.stop();
    }
  }
  const timer = setInterval(refresh, 1000);
  timer.unref();
  wss.on('connection', (child, req) => {
    const current = target(req);
    if (!current) return child.terminate();
    const { session, url } = current;
    const endpoint = new URL(url);
    const nonce = randomBytes(16).toString('hex');
    const teacher = new WebSocket('ws://' + endpoint.host + '/campus', {
      origin: endpoint.origin, perMessageDeflate: false, handshakeTimeout: 3500,
      maxPayload: 512000, headers: { 'X-Class-Request': nonce },
    });
    const link = { req, url, session, stop };
    links.add(link);
    // 老師剛換 IP 時，新分配到舊位置的主機必須通過驗證才會收到任何學生資料。
    let trusted = false, first = null, alive = true;
    function stop() {
      if (!links.delete(link)) return;
      clearInterval(heartbeat);
      child.terminate();
      teacher.terminate();
    }
    const heartbeat = setInterval(() => {
      if (!alive || child.readyState !== WebSocket.OPEN) return stop();
      alive = false;
      child.ping();
    }, 8000);
    child.on('pong', () => { alive = true; });
    for (const ws of [teacher, child]) {
      ws.on('error', stop);
      ws.on('close', stop);
    }
    function send(socket, data) {
      if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 512000) return stop();
      socket.send(data, { binary: false });
    }
    teacher.on('upgrade', response => {
      trusted = checkClassroomProof(secret, session, nonce, response.headers['x-class-proof']);
    });
    teacher.on('open', () => {
      if (!trusted) return stop();
      if (first) { send(teacher, first); first = null; }
    });
    teacher.on('message', (body, binary) => {
      if (!trusted || binary) return stop();
      send(child, body);
    });
    child.on('message', (body, binary) => {
      if (binary) return stop();
      if (trusted && teacher.readyState === WebSocket.OPEN) return send(teacher, body);
      // 遊戲握手在兩段連線都就緒前抵達時，只保留一份，避免排隊累積。
      if (first) return stop();
      first = body;
    });
  });
  function close() {
    clearInterval(timer);
    for (const link of links) link.stop();
    wss.close();
  }
  return { refresh, close };
}
