// 投影頁與離線 teacher.html 共用，不連線、不取得學生名單。
const page = (title, content) => `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8">
  <title>穿環！無人機足球　${title}</title><style>
  @page{size:A4 portrait;margin:13mm 15mm}
  *{box-sizing:border-box}body{margin:0;font:12pt/1.55 "Noto Sans CJK TC","Microsoft JhengHei",sans-serif;color:#142c3e}
  header{display:flex;align-items:center;justify-content:space-between;border-bottom:1mm solid #23495c;padding-bottom:2.5mm}
  .tag{font-size:10.5pt;letter-spacing:.6mm;color:#1a655e;font-weight:700}
  h1,h2,p{margin:0}h1{font-size:21pt}h2{font-size:14pt;margin-bottom:1.2mm}
  .who{font-size:12pt;line-height:2.3}b{color:#125951}aside{border-left:.7mm solid #44727e;padding-left:3mm}
  section{padding:3.5mm 0;border-bottom:.28mm solid #8ba5ad;break-inside:avoid}
  section>div{display:grid;grid-template-columns:48mm 1fr;align-items:center;gap:3mm}
  p+p{margin-top:1.4mm}.line{display:inline-block;border-bottom:.33mm solid #375662;min-width:14mm}
  table{width:100%;border-collapse:collapse;margin:2.4mm 0}
  th,td{border:.3mm solid #617f8e;text-align:center;padding:1mm 2mm}
  th{font-size:11pt;color:#214257}td{height:9mm}.note{font-size:10.5pt;color:#2c5061}
  .cut{display:grid;grid-template-columns:1fr 1fr;margin:4mm 0;border:.35mm dashed #45737d}
  .card{text-align:center;min-height:80mm;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1mm;break-inside:avoid}
  .card:nth-child(2n){border-left:.35mm dashed #45737d}
  .card:nth-child(n+3){border-top:.35mm dashed #45737d}
  .card svg{width:61mm;height:55mm}.card p{font-size:12pt;font-weight:700}
  .leader{border-bottom:.3mm solid #31566c;display:inline-block;width:12mm;height:7mm}
  .step{display:inline-block;border:.35mm solid #205760;line-height:6mm;width:7mm;height:7mm;font-size:11pt;text-align:center;margin-right:2mm;border-radius:50%;vertical-align:1px}
  footer{padding-top:3mm;font-size:11pt}svg{display:block;width:100%}
  </style></head><body><header><div><div class="tag">穿環！無人機足球　／　自然 × 體育</div><h1>${title}</h1></div>
  <div class="who">班級 ________　組別 ________<br>座號 ________　日期 ________</div></header>${content}</body></html>`;

const blank = '<span class="line"></span>';
const title = (n, s) => `<h2><span class="step">${n}</span>${s}</h2>`;
const quad = `<svg viewBox="-8 -6 236 174" role="img" aria-label="俯視四軸球機，甲左上、乙右上、丙左下、丁右下。">
  <path d="M48 41 172 119M48 119 172 41" stroke="#2a485d" stroke-width="13" stroke-linecap="round"/>
  <rect x="86" y="48" width="48" height="64" rx="17" fill="white" stroke="#2a485d" stroke-width="4"/>
  <path d="M99 73 110 60 121 73M110 60V94" stroke="#2a485d" stroke-width="4" fill="none"/>
  ${Array.from('甲乙丙丁', (name, i) => `<g transform="translate(${i % 2 ? 172 : 48} ${i < 2 ? 41 : 119})">
    <circle r="31" fill="white" stroke="#2a485d" stroke-width="3"/>
    <ellipse rx="26" ry="8" transform="rotate(-40)" fill="white" stroke="#266a6d" stroke-width="3"/>
    <circle r="6" fill="#193b50"/><text x="${i % 2 ? 40 : -40}" y="${i < 2 ? -18 : 34}" fill="#172c40" font-size="20" text-anchor="middle">${name}</text></g>`).join('')}
  </svg>`;

export function worksheet() {
  return page('我的第一堂飛行課', `<section>${title(1, '數一數，再用手比方向')}
    <div>${quad}<div><p>從上往下看，有 ${blank} 個馬達、${blank} 支螺旋槳。</p>
    <p>看老師的動畫。哪一支槳和甲轉同一個方向？<br>圈起來　　乙　／　丙　／　丁</p>
    <p>畫上箭頭　空氣往 ${blank}　球機受推力往 ${blank}</p></div></div>
    <p>球機原本停在空中。要繼續懸停，向上的總推力要比重力　大　／　一樣大　／　小。</p>
    </section>
    <section>${title(2, '先想安全，再想起飛')}
    <p>校慶時操場擠滿人。學校的空拍機重 200 公克，我能自己飛到大家頭上嗎？</p>
    <p>圈起來　　可以　／　不可以　　　我的理由　<span class="line" style="width:78mm"></span></p>
    <p>球機掉在我腳邊，我會　　□ 伸手扶正　　　□ 退開，提醒同學，請老師處理</p></section>
    <section>${title(3, '體育課排賽程　每兩隊只碰面一次')}
    <p>四隊同時用兩個場地。照第一輪的例子排完另兩輪。每輪每隊只出場一次。</p>
    <table><thead><tr><th>輪次</th><th>第 1 場</th><th>第 2 場</th><th>A 隊的對手</th></tr></thead><tbody>
    <tr><th>第一輪</th><td>A　對　B</td><td>C　對　D</td><td>B</td></tr>
    ${['二','三'].map(n => `<tr><th>第${n}輪</th><td>　　　對　　　</td><td>　　　對　　　</td><td></td></tr>`).join('')}</tbody></table>
    <p>每隊比 ${blank} 場，全班共比 ${blank} 場。　想一想，多一隊時，誰要輪流休息？</p></section>
    <section>${title(4, '和隊友一起當裁判　球的直徑是 20 公分')}
    <p>前鋒只穿過半顆就退回來。□ 得分　□ 沒得分　平舉 90° 要 □ 回場　□ 進攻</p>
    <p>輪到同學操作時，我想給他的一句提醒　<span class="line" style="width:84mm"></span></p></section>
    <section>${title(5, '最後才試飛　停穩就好')}
    <p>美國手加自動定高。左桿上推（W），快到 1.5 公尺回中。右桿上推（↑）往前。</p>
    <p>□ 我有試飛　　□ 我有觀察同學　　放開後，球機　□ 立刻停　□ 還會滑一點</p>
    <p>今天我學到　<span class="line" style="width:145mm"></span></p></section>
    <footer>聽到「集合」就放下手把，抬頭看老師。今天只在螢幕上飛。</footer>`);
}

export function teamCards() {
  const card = name => `<div class="card"><svg viewBox="0 0 230 204" aria-label="${name} 隊">
    <path d="M80 8Q115 58 150 8L174 14 222 48 194 99 171 86V193H59V86L36 99 8 48 56 14Z" fill="none" stroke="#123f53" stroke-width="5" stroke-linejoin="round"/>
    <path d="M51 22 27 65M179 22 203 65M59 171H171" stroke="#34827e" stroke-width="6" fill="none"/>
    <text x="115" y="149" font-size="119" fill="#163849" font-family="Arial,sans-serif" text-anchor="middle" font-weight="900">${name}</text></svg>
    <p>${name} 隊　今天的三個對手</p>
    <p>${Array(3).fill('<span class="leader"></span>').join('　')}</p></div>`;
  return page('四隊單循環　剪下來排一排', `<section>
    <p>沿虛線剪開，每組一張。兩張卡放一起，代表要比一場。在空格寫下每輪的對手。</p>
    <p>第一輪排 A 對 B、C 對 D。下一輪換一個沒碰過的對手，輸了也要繼續。</p></section>
    <div class="cut">${Array.from('ABCD', card).join('')}</div>
    <aside><b>排好後，請四組輪流說</b><p>我的三個對手是誰？有沒有漏掉或重複？兩個場地同時比，要幾輪？</p>
    <p>如果多來 E 隊，每輪會有幾隊休息？請輪流安排，不要讓同一隊一直休息。</p></aside>
    <footer>教師提示　把每張隊卡排過一次算一輪。紅藍是當輪的顏色，A 到 D 才是固定隊名。</footer>`);
}

export function printSheet(make) {
  document.getElementById('handoutPrint')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'handoutPrint';
  frame.title = '列印第一堂教材';
  frame.style.cssText = 'width:0;height:0;position:fixed;inset:0;border:0';
  frame.tabIndex = -1;
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win?.document.querySelector('header')) return;
    win.onafterprint = () => frame.remove();
    win.print();
  };
  frame.srcdoc = make();
  document.body.append(frame);
}
