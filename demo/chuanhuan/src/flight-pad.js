// 美國手 Mode 2。沿用 Gamepad API 的原始軸值，往上為負。操作影片與手把圖卡共用這個圖。
export function stickPosition(axes, offset = 0) {
  const select = v => Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0;
  let x = select(axes[offset]), y = select(axes[offset + 1]);
  const d = Math.hypot(x, y);
  if (d > 1) { x /= d; y /= d; }
  const used = d >= 0.1;
  const direction = Math.abs(y) >= Math.abs(x) ? y < 0 ? '↑' : '↓' : x < 0 ? '←' : '→';
  return { x: x * 54, y: y * 54, arrow: used ? direction : '', used };
}
export function drawPad(axes, id = 'p') {
  const left = stickPosition(axes), right = stickPosition(axes, 2);
  function gimbal(v, hand, color, start) {
    const cx = start, cy = 159;
    const angle = v.arrow === '↓' ? 180 : v.arrow === '←' ? -90 : v.arrow === '→' ? 90 : 0;
    const muted = '#7594a7';
    return `<g transform="translate(${cx} ${cy})">
      <circle r="85" fill="#0b1723" stroke="#526579" stroke-width="4"/>
      <circle r="78" fill="url(#${id}well)" stroke="${v.used ? color : '#587289'}" stroke-width="${v.used ? 5 : 2}"/>
      <circle r="71" fill="none" stroke="${v.used ? color : muted}" opacity=".65" stroke-dasharray="2 8.14" stroke-width="4"/>
      <path d="M-61 0H61M0-61V61" stroke="#698396" stroke-width="2"/>
      <circle r="30" fill="none" stroke="#536e86" stroke-width="1.5"/>
      ${[0,90,180,270].map(a => `<path transform="rotate(${a})" d="M-7-52L0-61L7-52" fill="none" stroke="${v.used && a === angle ? color : muted}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
      <path d="M0 0L${v.x} ${v.y}" stroke="#020914" stroke-width="22" stroke-linecap="round"/>
      <path d="M0 0L${v.x} ${v.y}" stroke="${v.used ? color : muted}" stroke-width="11" stroke-linecap="round"/>
      <g transform="translate(${v.x} ${v.y})">
        <circle cy="4" r="23" fill="#040b10"/>
        <circle r="22" fill="url(#${id}knob)" stroke="${v.used ? color : muted}" stroke-width="3"/>
        <circle r="16" fill="${v.used ? color : '#304557'}" stroke="#0d1a29" stroke-width="2"/>
        ${v.used ? `<path d="M0 9V-9M-8-1L0-9L8-1" transform="rotate(${angle})" stroke="#0d1a29" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : '<circle r="6" fill="#a0b4c2"/>'}
      </g>
      <g transform="translate(0 113)">
        <rect x="-67" y="-19" width="134" height="38" rx="15" fill="#0a1826"/>
        <text y="9" font-size="24" font-weight="800" text-anchor="middle" fill="${color}">${hand}搖桿</text>
      </g></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 508 366" role="img" aria-label="左搖桿 ${left.arrow || '回中'}，右搖桿 ${right.arrow || '回中'}">
    <defs>
      <linearGradient id="${id}body" x2="0" y2="1"><stop stop-color="#566e82"/><stop offset=".38" stop-color="#30465d"/><stop offset="1" stop-color="#122636"/></linearGradient>
      <radialGradient id="${id}well"><stop stop-color="#283e51"/><stop offset=".76" stop-color="#172838"/><stop offset="1" stop-color="#09121e"/></radialGradient>
      <linearGradient id="${id}knob" x2=".22" y2="1"><stop stop-color="#8ea7b6"/><stop offset=".5" stop-color="#304053"/><stop offset="1" stop-color="#152433"/></linearGradient>
    </defs>
    <path d="M178 100V47Q178 33 193 33H315Q330 33 330 47V100" stroke="#b6c4cd" fill="none" stroke-width="9"/>
    <g fill="#4f677e" stroke="#abc4d1" stroke-width="2">
      <rect x="240" y="4" width="27" height="86" rx="10"/>
      <rect x="64" y="45" width="72" height="30" rx="8"/><rect x="372" y="45" width="72" height="30" rx="8"/>
    </g>
    <path d="M83 55L72 27M425 55L436 27" stroke="#b1c7d6" stroke-width="9" stroke-linecap="round"/>
    <path d="M48 77Q84 36 172 62L205 76H303L336 62Q424 36 460 77Q485 101 493 181L499 286Q502 346 448 352L390 355Q365 354 342 319H166Q143 354 118 355L60 352Q6 346 9 286L15 181Q23 101 48 77Z" fill="url(#${id}body)" stroke="#859dae" stroke-width="4"/>
    <g fill="none" stroke="#102134" stroke-width="5" stroke-linecap="round"><path d="M26 256L45 295M25 276L42 310M482 256L463 295M483 276L466 310"/></g>
    <rect x="226" y="93" width="56" height="152" rx="16" fill="#122232" stroke="#6b8294" stroke-width="2"/>
    <circle cx="254" cy="123" r="15" fill="#183040" stroke="#8fa9b4" stroke-width="2"/>
    <path d="M254 113V123M248 117a9 9 0 1 0 12 0" stroke="#6cf1c4" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M237 167H271M237 177H271M237 187H271M237 197H271" stroke="#536d80" stroke-linecap="round" stroke-width="4"/>
    <circle cx="254" cy="222" r="4" fill="#54e4bd"/>
    <path d="M185 304H323" stroke="#63798a" stroke-width="3" stroke-linecap="round"/>
    ${gimbal(left, '左', '#54efc5', 120)}
    ${gimbal(right, '右', '#ffd869', 388)}
  </svg>`;
}

// 每個註解都來自同一次過關的實際截圖和原始軸值。零位是鬆手後的位置。
export const CARDS = [
  ['升到 1.5 公尺', '左手往上推', '看上方的高度數字。快到 1.5 公尺時，讓左桿回中。', 1, 65],
  ['放手停穩', '兩支桿都回中', '讓球機停一下。遊戲會幫忙定高，真機的設定會不同。', 1, 135],
  ['飛向中線', '右手往前推', '往前推就是朝畫面上方推。眼睛先找到白色中線。', 2, 52],
  ['提早放開', '兩支桿都回中', '還沒到線就放！放開後還會滑一小段，停穩再換手。', 2, 95],
  ['對準藍環', '右手往右推', '先橫移，對正圓心後回中，等不再側滑才前進。', 3, 49],
  ['穿過球門', '右手往前推', '球機要從正面整顆穿過藍環。穿過一半就折返不算。', 3, 163],
  ['退回紅色半場', '右手往後拉', '進球 180°，平舉 90° 時退回紅色半場，垂下 0° 才再攻。', 4, 165],
  ['擋住藍球', '右手往右推', '移到黃色圈圈，再放開等來球。守在門前，別堵在門裡。', 5, 55],
  ['守門成功', '兩支桿都回中', '紅球在門前擋住藍球。沒擋到也沒關係，還有下一球。', 5, 185],
];
