// 只接受主控選定的標準 HTTP IPv4 origin。校園網卡也可能有公有位址。
function checkOrigin(origin) {
  const invalid = () => { throw new TypeError('請選擇老師電腦的教室網址。'); };
  if (typeof origin !== 'string' || !/^http:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::[1-9]\d{0,4})?$/.test(origin)) invalid();
  let url;
  try { url = new URL(origin); } catch { invalid(); }
  const [a, b] = url.hostname.split('.').map(Number);
  if (url.origin !== origin || a === 0 || a >= 224 || (a === 169 && b === 254) ||
      (a === 127 && url.hostname !== '127.0.0.1')) invalid();
}

// 產生可離線開啟的獨立檔。入口只有一個固定目的地，不使用學生所在頁面的參數或儲存資料。
export function portalHTML(origin) {
  checkOrigin(origin);
  return `<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0a1926">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: ${origin}/teacher-online.svg; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<link rel="icon" href="data:,">
<title>學生入口｜穿環！無人機足球</title>
<style>
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;text-align:center;color:#f5fafc;background:radial-gradient(ellipse at 50% 32%,#153b50,transparent 65%),#0a1926;font:17px/1.6 "Microsoft JhengHei","PingFang TC","Noto Sans TC",system-ui,sans-serif}
main{width:min(100%,564px);padding:26px 16px}
header,button,a,.actions,.signal{display:flex;align-items:center;justify-content:center;gap:10px}
header{font-weight:800;color:#b5ccda;font-size:15px}
header b{color:white;font-size:20px;letter-spacing:.02em;font-style:italic}
header b::before{display:inline-block;content:"";width:22px;height:15px;margin-right:10px;transform:skew(-22deg);background:repeating-linear-gradient(90deg,#4ee2c0 0 5px,transparent 5px 8px)}
header span{border-left:1px solid #486379;padding-left:12px}
.court{width:min(100%,53vh,418px);display:block;margin:clamp(14px,4vh,36px) auto 10px}
.signal{color:#4ee2c0;font-size:16px;font-weight:750;letter-spacing:.09em}
.signal::before{width:10px;height:10px;content:"";border-radius:50%;background:currentColor;box-shadow:0 0 0 5px #4ee2c024}
h1{font-size:clamp(32px,7.9vw,52px);letter-spacing:.025em;line-height:1.3;margin:8px 0 10px;font-weight:900}
p{margin:0;color:#d1e1ed;text-wrap:balance}
.actions{flex-wrap:wrap;margin:26px auto 12px}
button,a{border-radius:13px;min-height:54px;font:inherit;font-weight:800;padding:12px 20px;cursor:pointer}
button{border:1px solid #527186;background:#193447;color:white}
button:disabled{opacity:.7;cursor:progress}
a{background:#ffd35a;color:#0a1926;text-decoration:none}
button svg,a svg{width:20px;height:20px}
button:hover:enabled,a:hover{filter:brightness(1.12)}
:focus-visible{outline:3px solid #4ee2c0;outline-offset:4px}
details{margin:0 auto;width:min(100%,400px);font-size:15px;color:#b5ccda}
summary{cursor:pointer;min-height:44px;padding:10px}
ol{margin:0;padding:6px 4px 0 1.8em;text-align:left}
li+li{margin-top:6px}
@media(max-width:385px){button,a{padding:10px 12px;gap:6px;font-size:16px}header b{font-size:17px}p{font-size:16px}}
@media(max-height:560px){main{padding-block:14px}.court{width:min(100%,39vh);margin:6px auto}h1{font-size:30px}.actions{margin:12px auto 0}}
@media(prefers-reduced-motion:no-preference){.ball{animation:hover 2.8s ease-in-out infinite}@keyframes hover{50%{transform:translateY(-6px)}}}
</style>
</head>
<body>
<main>
  <header><b>穿環！無人機足球</b><span>學生入口</span></header>
  <svg class="court" viewBox="0 0 400 198" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path d="M27 164H358M84 181H319M137 145H386M75 147L37 182M201 147L163 182M319 147L281 182" stroke="#265169" stroke-width="2"/>
    <ellipse cx="190" cy="168" rx="67" ry="8" fill="#061b2b" opacity=".62"/>
    <g transform="rotate(14 276 92)">
      <path d="M276 153V178" stroke="#467599" stroke-width="8"/>
      <ellipse cx="276" cy="89" rx="39" ry="68" stroke="#266693" stroke-width="14"/>
      <ellipse cx="280" cy="86" rx="39" ry="68" stroke="#52abff" stroke-width="11"/>
      <path d="M251 40Q260 19 280 18" stroke="#d6ecff" stroke-width="5"/>
    </g>
    <path d="M56 77H99M20 94H87M62 113H112" stroke="#4ee2c0" stroke-width="5"/>
    <path d="M105 19Q105 33 92 33Q105 33 105 47Q105 33 119 33Q105 33 105 19M344 92Q344 110 327 110Q344 110 344 128Q344 110 362 110Q344 110 344 92" fill="#ffd35a" stroke="#ffd35a" stroke-width="3"/>
    <g class="ball"><g transform="translate(173 88) rotate(-9)">
      <circle r="62" fill="#7d2c3c" stroke="#091825" stroke-width="8"/>
      <circle r="59" fill="#482c3d" stroke="#ff6b63" stroke-width="6"/>
      <g stroke="#ff6b63" stroke-width="5">
        <ellipse rx="32" ry="59"/><path d="M-49-34Q0-13 49-34M-49 34Q0 13 49 34M-59 0H59"/>
      </g>
      <path d="M-40-16V7H42V-16M-28 27V8H30V27" stroke="#89bed5" stroke-width="9"/>
      <g stroke="#dbfbff" stroke-width="5"><path d="M-54-16H-26M27-16H54M-43 27H-14M17 27H43"/></g>
      <rect x="-31" y="-18" width="70" height="40" rx="18" fill="#0a1926" stroke="#ffb4a8" stroke-width="3"/>
      <path d="M-13-4V3M23-4V3" stroke="#4ee2c0" stroke-width="6"/>
      <path d="M0 7Q6 14 12 7" stroke="#4ee2c0" stroke-width="3"/>
      <path d="M-43-39Q-31-53-9-58" stroke="#ffe0cf" stroke-width="4"/>
    </g></g>
  </svg>
  <div class="signal" id="signal" hidden>自動偵測中</div>
  <div role="status" aria-atomic="true">
    <h1 id="title">等待老師上線</h1>
    <p id="hint">請連上教室 Wi-Fi，按下方按鈕進入遊戲。</p>
  </div>
  <div class="actions">
    <button id="retry" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M20 10a8.5 8.5 0 1 0 0 5M20 3v7h-7"/></svg>立即重試</button>
    <a id="enter" href="${origin}/student" rel="noreferrer">手動進入遊戲<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M2 12h19M13 4l8 8-8 8"/></svg></a>
  </div>
  <details>
    <summary>找不到老師？</summary>
    <ol>
      <li>連上老師指定的 Wi-Fi，再按「立即重試」。</li>
      <li>請下載檔案，用瀏覽器開啟。如果詢問是否允許連線到區域網路，請先向老師確認。</li>
      <li>還是進不去？請老師分享最新的入口檔或 QR Code。</li>
    </ol>
  </details>
</main>
<script>
(() => {
  const get = id => document.getElementById(id);
  const retry = get('retry');
  let current, timer, found = false;
  get('signal').hidden = retry.hidden = false;
  get('hint').textContent = '請連上教室 Wi-Fi，老師上線就會自動進入遊戲。';

  function cancel() {
    clearTimeout(timer);
    if (current) {
      current.onload = current.onerror = null;
      current.removeAttribute('src');
      current = null;
    }
  }
  function check() {
    if (found || current || document.hidden) return;
    clearTimeout(timer);
    retry.disabled = true;
    const image = current = new Image();
    function finish(ok) {
      if (image !== current) return;
      cancel();
      if (!ok) {
        retry.disabled = false;
        timer = setTimeout(check, 4000);
        return;
      }
      found = true;
      retry.hidden = true;
      get('signal').textContent = '連線成功';
      get('title').textContent = '老師已上線！';
      get('hint').textContent = '即將進入遊戲。若畫面沒跳轉，請按下方按鈕。';
      timer = setTimeout(() => {
        try { location.replace('${origin}/student'); }
        catch { get('hint').textContent = '請按下方按鈕進入遊戲。'; }
      }, 600);
    }
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    timer = setTimeout(() => finish(false), 3000);
    image.src = '${origin}/teacher-online.svg?t=' + Date.now();
  }
  retry.onclick = check;
  addEventListener('online', check);
  addEventListener('pagehide', cancel);
  addEventListener('pageshow', event => { if (event.persisted) check(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !found) cancel();
    else check();
  });
  check();
})();
</script>
</body>
</html>`;
}

export function downloadPortal(origin) {
  const file = new Blob([portalHTML(origin)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.download = '學生入口.html';
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
