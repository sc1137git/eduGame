// 只處理紙上情境，課堂無須連網。官方連結供老師課前自行核對。
import { quadSide } from './flight-science.js';

const situations = [
  {
    name: '校慶操場', scene: '人群上空', title: '校慶人很多，能飛到大家頭上拍照嗎？',
    hint: '操場在戶外。你會先看見哪些危險？',
    choices: ['飛低一點就好', '先停下來，問老師'], correct: 1,
    explain: '一般情況下，不能飛越聚集的人群。即使學校同意使用操場，也要查空域和地方公告。',
    takeaway: '場地有人，先別飛。', mark: 'noCrowd',
  },
  {
    name: '迷你空拍機', scene: '學校的 200 公克空拍機', title: '學校的空拍機很輕，拿到操場就能自己飛嗎？',
    hint: '想一想，機器屬於誰？操作的人合格嗎？',
    choices: ['請學校先確認資格和許可', '不到 250 公克就能飛'], correct: 0,
    explain: '學校的真機即使很輕，戶外開放空間飛行仍要註冊、標明號碼，並確認操作證。學校要先向民航局申請核准。',
    takeaway: '遊戲過關，沒有拿到真機操作證。', mark: 'school',
  },
  {
    name: '天快黑了', scene: '日落以後', title: '太陽下山了，還能只看螢幕繼續飛嗎？',
    hint: '畫面裡看得到球場，看得到旁邊的障礙物嗎？',
    choices: ['畫面夠亮就可以', '停止飛行，告訴老師'], correct: 1,
    explain: '一般飛行要在日出後、日落前，眼睛要能直接看到真機。畫面和燈光都不能取代目視。',
    takeaway: '看不清楚，就不飛。', mark: 'sunset',
  },
  {
    name: '掉落的球機', scene: '課堂安全約定', title: '有護籠的球機掉到腳邊，可以馬上伸手撿嗎？',
    hint: '注意看，裡面的螺旋槳可能還在轉。',
    choices: ['退一步，舉手通知老師', '抓住護籠就沒事'], correct: 0,
    explain: '先退開，提醒身邊的同學。由負責的大人確認馬達停止、電源斷開，再處理球機。',
    takeaway: '手不碰，讓大人處理。', mark: 'down',
  },
];
function drawing(q) {
  const night = q.mark === 'sunset', ground = q.mark === 'down', crowd = q.mark === 'noCrowd';
  const people = (crowd ? [64, 108, 152, 196, 240, 284, 328, 372, 416, 460] : [90, 144]).map((x, i) => {
    const color = ['#f76f59', '#54dcb5', '#ffcf50', '#87c9ff'][i % 4];
    return `<g transform="translate(${x} ${244 - i % 2 * 12})">
      <path d="M-7 20V43M7 20V43" stroke="#14344d" stroke-width="9"/>
      <rect x="-13" y="-7" width="26" height="33" rx="8" fill="${color}"/>
      <circle cy="-13" r="13" fill="#f9c68d" stroke="#0a2031" stroke-width="2"/>
      <path d="M-13-14A13 13 0 0 1 13-14Q-2-18-13-14" fill="#102538"/></g>`;
  }).join('');
  return `<svg viewBox="0 0 520 310" role="img" aria-label="${q.scene}情境示意">
    <rect width="520" height="310" fill="${night ? '#1a2a49' : '#13334a'}"/>
    <circle cx="434" cy="${night ? 182 : 61}" r="31" fill="${night ? '#fa865e' : '#ffd058'}"/>
    <g stroke="#375973" stroke-width="2" fill="none"><path d="M0 54H126M351 99H520M304 38H388M28 39H75"/></g>
    <path d="M0 191L128 143 211 173 331 128 520 193V310H0Z" fill="#256872"/>
    <path d="M0 207H520V310H0Z" fill="#19715f"/>
    <path d="M0 245L520 216M0 292L520 254" stroke="#73b2a0" stroke-width="3"/>
    <path d="M32 204V128H95V105H145V128H230V204Z" fill="#afcdd1"/>
    <path d="M27 126H90V101H150V126H237" stroke="#ff8774" stroke-width="8" fill="none"/>
    <path d="M42 150H225M42 174H225" stroke="#235675" stroke-width="13" stroke-dasharray="18 8"/>
    <rect x="95" y="143" width="50" height="61" fill="#32617a"/>
    <circle cx="120" cy="121" r="12" fill="white"/><path d="M120 113V121L126 125" stroke="#163853" stroke-width="3" fill="none"/>
    ${people}
    <g transform="translate(${ground ? '351 245' : '288 95'}) rotate(${ground ? '26' : '-7'})">
      ${q.mark === 'school' ? `<g transform="scale(.68)">${quadSide(0, 0)}
        <rect x="-8" y="14" width="44" height="32" rx="8" fill="#112f47" stroke="#c5e0ee" stroke-width="3"/>
        <circle cx="19" cy="30" r="10" fill="#4fc2db" stroke="#fff" stroke-width="2"/>
        <path d="M-95 4L-99 46M-77 4V34M78 4V34M96 4L99 46" stroke="#7ddaf4" stroke-width="5" stroke-linecap="round"/>
      </g>` : '<use href="#ball" color="#ff7567" x="-55" y="-55" width="110" height="110"/>'}
      ${ground || q.mark === 'school' ? '' : '<path d="M-20 62L-24 81M0 62V90M20 62L24 81" stroke="#7ddaf4" stroke-width="4" stroke-linecap="round"/>'}
    </g>
    ${crowd ? '<path d="M260 153V193" stroke="#ffd15a" stroke-width="4" stroke-dasharray="6 5"/><path d="m248 184 12 13 12-13" stroke="#ffd15a" stroke-width="4" fill="none"/>' : ''}
    ${q.mark === 'school' ? '<rect x="341" y="104" width="118" height="41" rx="10" fill="#f9db79"/><text x="400" y="132" fill="#112f47" text-anchor="middle" font-size="21" font-weight="800">200 公克</text>' : ''}
    </svg>`;
}
export function mountSafety(root) {
  const $ = sel => root.querySelector(sel);
  root.innerHTML = `
    <div class="sf-head"><h2>真機安全與臺灣法規</h2><div class="sf-menu" role="group" aria-label="安全情境">
      ${situations.map((q, i) => `<button data-safety="${i}">${q.name}</button>`).join('')}
    </div></div>
    <article class="sf-card">
      <figure><div id="sfScene"></div><figcaption><b id="sfMarker"></b>　今天只在螢幕上飛</figcaption></figure>
      <div class="sf-prompt">
        <div class="overline" id="sfProgress"></div><h3 id="sfQuestion"></h3>
        <p id="sfHint"></p><div id="sfChoices" role="group" aria-labelledby="sfQuestion"></div>
        <div id="sfReply" role="status"></div>
        <div class="sf-actions"><button class="plain" id="sfAgain">重新作答</button><button class="btn dark" id="sfNext">下一題 →</button></div>
      </div>
    </article>
    <details id="sfLaw" class="notes">
      <summary>教師備課用　戶外真機的法規、資格與查詢入口</summary>
      <p><b>先分清楚範圍。</b>《民用航空法》第 99 條之 9 規定本章適用於建築物外開放空間的飛航活動。操場也要查。今天只用模擬器。若改在室內使用真機，仍要遵守校規、場地和器材安全規範。</p>
      <p><b>誰的機器？誰能操作？</b>依第 99 條之 10 及《遙控無人機管理規則》第 6、19、20 條，自然人所有的機器以最大起飛重量 250 公克以上為註冊門檻。學校所有的不分重量，須註冊並標明號碼。安排符合構造與重量等資格的專業操作證持有人操作校機。學習操作證須年滿 14 歲申請，持證學習另有指導和機型限制。國小課程不讓學生直接操作校機。</p>
      <p><b>在哪裡飛？</b>依第 99 條之 13、之 14，一般操作不得進入禁限航區與機場周邊公告範圍，須遵守地方公告。原則為白天、保持目視、避開人群上空，高度距地面或水面不超過 400 呎（約 122 公尺）。依管理規則第 28 條，原則上還須遠離建築物、障礙物等 30 公尺以上。符合高度上限也不代表當地能飛。</p>
      <p><b>校方事前確認。</b>依管理規則第 30 至 32 條，學校飛航活動須先向民航局申請核准，視區域、時間和操作另辦活動申請。依《民用航空法》第 99 條之 15 第 3 項，學校依第 99 條之 14 第 3 項從事活動前須投保責任保險。特殊情形須另查核准條件。請逐次查核最新中央與地方公告，圖資僅供查詢。</p>
      <p>依 2026 年 12 月 27 日查得的臺灣官方資料整理。教材內文可離線使用。以下外部資料只在老師主動開啟時連線。</p>
      <div class="sf-sources">
        <a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0090001" target="_blank" rel="noreferrer">民用航空法 ↗</a>
        <a href="https://www.caa.gov.tw/ContentAndMorefiles.aspx?a=1309&amp;lang=1" target="_blank" rel="noreferrer">民航局法規彙編 07-04A ↗</a>
        <a href="https://drone.caa.gov.tw/" target="_blank" rel="noreferrer">民航局空域查詢 ↗</a>
      </div>
    </details>`;
  let pos = 0;
  const buttons = [...root.querySelectorAll('[data-safety]')];
  function choose(i) {
    pos = i;
    const q = situations[i];
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    $('#sfScene').innerHTML = drawing(q);
    $('#sfMarker').textContent = q.scene;
    $('#sfProgress').textContent = (q.mark === 'down' ? '器材安全' : '戶外真機') + '　' + (i + 1) + ' / ' + situations.length;
    $('#sfQuestion').textContent = q.title;
    $('#sfHint').textContent = q.hint;
    $('#sfReply').replaceChildren();
    $('#sfAgain').disabled = true;
    $('#sfNext').textContent = pos === situations.length - 1 ? '回第一題 ↺' : '下一題 →';
    const answers = q.choices.map((caption, j) => {
      const btn = document.createElement('button');
      btn.textContent = caption;
      btn.onclick = () => {
        answers.forEach((b, n) => {
          b.className = n === q.correct ? 'sf-good' : n === j ? 'sf-retry' : '';
          b.textContent = (n === q.correct ? '✓ ' : n === j ? '再想想　' : '') + q.choices[n];
        });
        $('#sfReply').innerHTML = `<b>${q.takeaway}</b> ${q.explain}`;
        $('#sfAgain').disabled = false;
      };
      return btn;
    });
    $('#sfChoices').replaceChildren(...answers);
  }
  buttons.forEach((b, i) => b.onclick = () => choose(i));
  $('#sfAgain').onclick = () => choose(pos);
  $('#sfNext').onclick = () => choose((pos + 1) % situations.length);
  choose(0);
}
