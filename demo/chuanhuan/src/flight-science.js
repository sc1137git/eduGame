// 投影用的受力示意圖。機頭向右，圖中向上為正，先忽略阻力。和遊戲的飛行控制分開。
const lessons = [
  {
    name: '看旋翼', prompt: '從上往下看，左上角的甲順時針轉。哪支槳跟它同向？',
    guess: ['乙 右上', '丙 左下', '丁 右下'], answer: 2,
    cue: '找找看四個馬達，每一個都帶動一支螺旋槳。圖中省略了外面的保護籠。',
    view: '從上往下看，機頭朝上。左上角的甲順時針轉。', initial: 2, result: 2,
    scenes: [
      ['看馬達', '找金色的圓心。四個馬達分別帶動四支螺旋槳。'],
      ['看槳葉', '每支螺旋槳都有槳葉。圖中一支槳有兩片槳葉，兩片一起轉。'],
      ['看轉向', '右下角的丁和甲同向。圖中對角同向，相鄰反向。穩定懸停時，兩對槳扭轉機身的作用互相抵消。'],
    ],
    game: '今天只用模擬器。球形保護籠直徑 20 公分，包住馬達和螺旋槳。',
  },
  {
    name: '看氣流', prompt: '槳把空氣往下推。空氣會把球機往哪裡推？',
    guess: ['往上推', '往下推'], answer: 0,
    cue: '用手掌比一比空氣流動的方向，再用另一隻手比出球機受到的推力。',
    view: '從側面看，先觀察螺旋槳和空氣。', initial: 0, result: 2,
    scenes: [
      ['看氣流', '馬達帶動螺旋槳，槳把空氣往下推。藍色虛線畫的是氣流。'],
      ['看推力', '空氣也會往上推螺旋槳。四支槳受到的推力合起來，就是球機的總推力。'],
      ['一起看', '槳推空氣向下，空氣推球機向上。這兩個力分別作用在空氣和球機上。'],
    ],
    game: '遊戲裡，上方球機吹下來的氣流會把下方的球機往下壓。',
  },
  {
    name: '試懸停', prompt: '球機正在上升，總推力調回跟重力一樣大，會立刻停住嗎？',
    guess: ['會停住', '會繼續上升'], answer: 1,
    cue: '先不算空氣阻力。比一比向上的總推力和向下的重力，箭頭越長，力越大。',
    view: '球機正在上升，現在兩個力一樣大。', initial: 2, result: 2,
    scenes: [
      ['原地懸停', '原本靜止，總推力向上、重力向下。兩個力一樣大，球機就能停在空中。'],
      ['加大推力', '從靜止開始，向上的總推力比重力大。球機會越升越快，圓點越隔越遠。'],
      ['上升中調回', '不算阻力，兩力平衡時仍會等速上升。要停住，先減小推力讓它減速，停住再平衡。'],
    ],
    game: '美國手用左搖桿控制升降。第一堂回中會自動定高。進階手動油門要自己調整推力。',
  },
  {
    name: '試前傾', prompt: '球機從懸停開始，只往前傾，總推力大小不變，還能維持高度嗎？',
    guess: ['會往下掉', '能維持高度'], answer: 0,
    cue: '想像把向上的箭頭往前轉。箭頭一樣長，頂端還會一樣高嗎？',
    view: '從側面看，機頭朝右。每次都從懸停開始。', initial: 0, result: 1,
    scenes: [
      ['水平懸停', '球機原本停在空中，總推力全部向上，大小剛好跟重力相等。'],
      ['只往前傾', '總推力斜往前，球機開始向前加速。向上的部分變小，支撐不住重量，就會下降。'],
      ['前傾並補力', '前傾時同時加大總推力，讓向上的部分仍等於重力，就能向前加速又保持高度。'],
    ],
    game: '美國手用右搖桿往前推。真機要維持高度，飛手或飛控系統得補足推力。',
  },
];

// 用重力大小為 1。前傾示意取直角三角形邊長比 3、4、5，讓斜箭頭、分量和比較條一致。
export function forceModel(tilt, scene) {
  const angle = tilt && scene !== 0 ? Math.atan2(3, 4) : 0;
  const thrust = tilt ? (scene === 2 ? 1.25 : 1) : (scene === 1 ? 1.4 : 1);
  return { tilt, angle, thrust, up: thrust * Math.cos(angle), forward: thrust * Math.sin(angle), gravity: 1 };
}

const mint = '#56f1c8', blue = '#74c7ff', gold = '#ffda69', coral = '#ff938a';
const txt = (x, y, text, color = '#f6faff', size = 22, align = 'middle') =>
  `<text x="${x}" y="${y}" fill="${color}" text-anchor="${align}" font-size="${size}">${text}</text>`;
const caption = label => txt(294, 318, label, '#cee5f3', 23);
function arrow(x, y, endX, endY, color) {
  const length = Math.hypot(endX - x, endY - y);
  const angle = Math.atan2(endY - y, endX - x) * 180 / Math.PI;
  return `<g transform="translate(${x} ${y}) rotate(${angle})" fill="${color}">
    <path d="M0-4H${length - 15}V-12L${length} 0  ${length - 15} 12V4H0Z"/></g>`;
}

function top(scene, seen) {
  const arrows = seen && scene === 2;
  const rotors = ['甲', '乙', '丙', '丁'].map((name, i) => {
    const clockwise = i === 0 || i === 3;
    const color = !arrows && i !== 0 ? '#95baca' : clockwise ? mint : gold;
    const turn = arrows || (!seen && !i);
    const side = i % 2 ? 1 : -1;
    return `<g transform="translate(${294 + side * 102} ${i < 2 ? 78 : 222})">
      <circle r="58" fill="#112d42" stroke="${color}" stroke-opacity=".24" stroke-width="2"/>
      <circle r="26" fill="#253e56" stroke="#87adc0" stroke-width="3"/>
      <g transform="rotate(${clockwise ? -32 : 32})">
        <g class="${turn ? clockwise ? 'sci-spin' : 'sci-spin sci-reverse' : ''}">
          <g transform="scale(${clockwise ? 1 : -1} 1)">
            <path fill="${scene === 1 ? mint : '#b4cfde'}" d="M0 3C13 5 22 16 43 11Q56 7 51-1C38-10 21-9 0-4C-14-6-28-16-44-11Q-56-7-51 1C-38 10-21 9 0 3Z"/>
            <path d="M42-3 47 8M-42 3-47-8" stroke="#2a5068" stroke-width="4"/>
          </g>
        </g>
      </g>
      <circle r="15" fill="${gold}" stroke="#0a1826" stroke-width="4"/>
      <circle r="5" fill="#805518"/>
      ${scene === 0 ? `<circle r="21" fill="none" stroke="${gold}" stroke-width="4"/>` : ''}
      ${turn ? `<g transform="scale(${clockwise ? 1 : -1} 1)" fill="none" stroke="${color}" stroke-width="5">
        <path d="M-58-29A65 65 0 1 1-46 46"/><path d="M-44 64-47 45-28 42"/>
      </g>` : ''}
      ${txt(side * 115, turn ? -9 : 10, name, '#ffffff', 28)}
      ${turn ? txt(side * 115, 30, clockwise ? '順時針' : '逆時針', color, 23) : ''}
    </g>`;
  }).join('');
  return `<g stroke="#325875" stroke-width="25"><path d="M192 78 396 222M192 222 396 78"/></g>
    <path d="M192 78 396 222M192 222 396 78" stroke="#84afc8" stroke-width="8"/>
    <path d="M294 66 256 106 267 211 321 211 332 106Z" fill="#236682" stroke="#8fb7ca" stroke-width="4"/>
    <rect x="266" y="116" width="56" height="70" rx="15" fill="#122f44"/>
    <path d="M282 111 294 97 306 111" stroke="${gold}" stroke-width="6"/>
    <path d="M281 140H307M281 151H307M281 162H307" stroke="#5793b4" stroke-width="4"/>
    ${txt(294, 49, '機頭', gold, 23)}${rotors}
    ${caption(!seen ? '從上往下看' : ['金色圓心是馬達', '綠色部分是槳葉', '對角同向，相鄰反向'][scene])}`;
}

// 側面簡圖，遠近兩組槳在投影中重疊。黃色尖端為機頭。
export function quadSide(x, y, angle = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${angle * 180 / Math.PI})">
    <path d="M-32 0-47 28H-57M35 0 50 28H60" stroke="#b9d7e7" stroke-width="6"/>
    <path d="M-88-19 -80-1H80L88-19" stroke="#487897" stroke-width="13"/>
    <path d="M-88-19 -80-1H80L88-19" stroke="#b0cfe0" stroke-width="5"/>
    ${[-87, 87].map(cx => `<g transform="translate(${cx} -22)">
      <rect x="-12" y="-1" width="24" height="18" rx="5" fill="#273f57" stroke="#719ab3" stroke-width="3"/>
      <ellipse rx="45" ry="6" fill="${blue}" fill-opacity=".38" stroke="#8bc6ea" stroke-width="1.5"/>
      <path d="M-44-1 44 1" stroke="#d9f5ff" stroke-width="5"/>
      <circle r="6" fill="${gold}"/>
    </g>`).join('')}
    <path d="M-60 0 -32-21H28Q44-21 61 2L34 17H-31Z" fill="#307895" stroke="#a9d5eb" stroke-width="3"/>
    <path d="M31-14 53 0 31 11Z" fill="${gold}"/>
    <rect x="-29" y="-13" width="51" height="23" rx="8" fill="#0a2134"/>
    <path d="M-21-1H-12M8-1H15" stroke="${mint}" stroke-width="4"/>
  </g>`;
}

function flow(scene) {
  const air = scene !== 1, push = scene !== 0;
  return `${quadSide(294, 147)}
    ${push ? arrow(294, 147, 294, 25, mint) + txt(325, 65, '總推力', mint, 24, 'start') : ''}
    ${air ? [-1, 1].map(sign => `<g transform="translate(${294 + sign * 99} 0)">
      <path class="sci-air" d="M-22 164V224M0 164V244M22 164V224" stroke="${blue}" stroke-width="5" stroke-dasharray="10 11"/>
      <path d="M-12 237 0 250 12 237" stroke="${blue}" stroke-width="5"/>
    </g>`).join('') + txt(294, 231, '氣流', blue, 24) : ''}
    ${caption(['槳把空氣往下推', '空氣把球機往上推', '氣流往下，球機受到向上的推力'][scene])}`;
}

// 各點間隔相同時間。從靜止等加速時，位移與時間平方成正比。
export function heightMarks(scene) {
  return Array.from({ length: 4 }, (_, i) => [0, 18 * i * i, 54 * i][scene]);
}
function heights(scene) {
  return `<path d="M444 54V258" stroke="#496076" stroke-dasharray="5 7" stroke-width="2"/>
    ${txt(505, 38, '每秒位置', '#e3eff5', 23)}
    ${heightMarks(scene).map((h, i) => `<circle cx="444" cy="${245 - h}" r="7" fill="${gold}" stroke="#071e31" stroke-width="2"/>`).join('')}
    ${txt(511, 252, scene === 0 ? '原地' : '起點', gold, 23)}
    ${scene ? txt(511, 90, '之後', gold, 23) : txt(506, 116, '四點重合', gold, 23)}`;
}
function balance({ up, gravity }) {
  return `${txt(496, 48, '比一比', '#e3eff5', 23)}
    ${[up, gravity].map((n, i) => {
      const x = 465 + i * 64;
      return `<rect x="${x - 13}" y="${214 - n * 124}" width="26" height="${n * 124}" rx="4" fill="${i ? coral : mint}"/>
        ${txt(x, 247, i ? '重力' : '向上', i ? coral : mint, 23)}`;
    }).join('')}
    <path d="M427 90H565" stroke="#ebfaff" stroke-dasharray="6 6" stroke-width="2"/>
    <path d="M427 214H565" stroke="#9abacb" stroke-width="2"/>`;
}

function forces(tilt, scene, seen) {
  const m = forceModel(tilt, scene), x = seen ? 200 : 294, y = 158, scale = 94;
  const tipX = x + m.forward * scale, tipY = y - m.up * scale;
  return `${quadSide(x, y, m.angle)}
    ${m.angle ? `<path d="M${x} ${y}V${tipY}H${tipX}" stroke="${mint}" stroke-width="3" stroke-dasharray="6 6"/>
      ${txt(x - 9, tipY - 14, '向上', mint, 23, 'end')}${txt((x + tipX) / 2, tipY - 14, '向前', mint, 23)}` : ''}
    ${arrow(x, y, tipX, tipY, mint)}
    ${txt(tipX + 21, tipY + 13, '總推力', mint, 23, 'start')}
    ${arrow(x, y, x, y + m.gravity * scale, coral)}${txt(x + 20, y + 85, '重力', coral, 23, 'start')}
    <circle cx="${x}" cy="${y}" r="6" fill="#fff"/>
    ${seen ? `<path d="M399 28V277" stroke="#395468" stroke-width="2"/>${tilt ? balance(m) : heights(scene)}` : ''}
    ${caption(!seen ? tilt ? '機頭朝右，從原地懸停開始' : '上升中，推力與重力大小相等'
      : tilt ? ['維持原來的高度', '加速往前，也往下掉', '加速往前，保持高度'][scene]
        : ['停在原地', '越升越快', '繼續等速上升'][scene])}`;
}

function diagram(step, scene, seen) {
  const content = step === 0 ? top(scene, seen) : step === 1 ? flow(scene) : forces(step === 3, scene, seen);
  const desc = seen ? lessons[step].scenes[scene][1] : lessons[step].view;
  return `<svg viewBox="0 0 588 340" role="img" aria-label="${desc}" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;
}

export function mountScience(root) {
  const guessSlots = Math.max(...lessons.map(lesson => lesson.guess.length));
  const buttons = (type, labels) => labels.map((name, i) =>
    `<button type="button" data-${type}="${i}">${name}</button>`).join('');
  root.innerHTML = `
    <div class="sci-head">
      <h2>四軸怎麼飛？</h2>
      <div class="sci-steps" role="group" aria-label="飛行原理">
        ${buttons('step', lessons.map(l => l.name))}
      </div>
    </div>
    <div class="sci-board">
      <div class="sci-visual">
        <div id="sciDiagram"></div>
        <div id="sciScenes" role="group" aria-label="切換觀察方式"></div>
      </div>
      <div class="sci-class">
        <div id="sciCounter"></div>
        <h3 id="sciPrompt"></h3>
        <div class="sci-options" role="group" aria-labelledby="sciPrompt">
          ${buttons('guess', Array(guessSlots).fill(''))}
        </div>
        <div id="sciExplain" role="status" aria-atomic="true"></div>
        <div class="sci-controls">
          <button type="button" id="sciReveal">直接看結果</button>
          <button type="button" id="sciNext">下一題</button>
        </div>
      </div>
    </div>
    <div class="sci-footer"><p id="sciGame"></p><button class="btn outline" type="button" id="sciWash" hidden>比較下洗</button></div>
    <dialog id="washLab" aria-labelledby="washHeading">
      <div class="washHead"><h2 id="washHeading">移到旁邊，還會下降嗎？</h2><button id="washClose" type="button">關閉</button></div>
      <div class="experiment">
        <div id="washScene"></div>
        <div>
          <p class="washQuestion">藍球從哪裡開始？</p>
          <div role="group" aria-label="與紅球相隔的水平距離">
            <button type="button" data-cm="0">正下方</button><button type="button" data-cm="10">偏 10 公分</button><button type="button" data-cm="30">偏 30 公分</button>
          </div>
          <p id="washResult" aria-live="polite"></p>
          <div class="washScrub"><input id="washTime" type="range" min="0" value="0" aria-label="觀察時間"><output id="washElapsed" for="washTime"></output></div>
          <button type="button" id="washPlay">觀察 1 秒</button>
        </div>
      </div>
      <footer>紅球的槳向下吹出氣流，這叫「下洗」。遊戲數字不能當成真機安全距離。</footer>
    </dialog>`;
  const get = id => root.querySelector('#' + id);
  const steps = [...root.querySelectorAll('[data-step]')], guesses = [...root.querySelectorAll('[data-guess]')];
  const reveal = get('sciReveal'), next = get('sciNext'), scenes = get('sciScenes');
  let step, seen, selected;
  function show(i) {
    const item = lessons[step];
    get('sciDiagram').innerHTML = diagram(step, i, seen);
    for (const b of scenes.querySelectorAll('[data-scene]')) b.setAttribute('aria-pressed', String(+b.dataset.scene === i));
    const label = !seen ? '先猜一猜' : selected == null || i !== item.result ? '觀察結果' : selected === item.answer ? '猜對了！' : '一起看圖';
    get('sciExplain').innerHTML = `<strong>${label}</strong><p>${seen ? item.scenes[i][1] : item.cue}</p>`;
  }
  function ask(i, event) {
    step = i;
    seen = false;
    selected = null;
    const item = lessons[i];
    steps.forEach((b, n) => b.setAttribute('aria-pressed', String(n === step)));
    get('sciCounter').textContent = `第 ${i + 1} 題 ／ 共 ${lessons.length} 題`;
    get('sciPrompt').textContent = item.prompt;
    guesses.forEach((b, n) => {
      b.hidden = n >= item.guess.length;
      b.disabled = b.hidden;
      b.textContent = item.guess[n] ?? '';
      delete b.dataset.result;
    });
    reveal.textContent = '直接看結果';
    next.textContent = i === lessons.length - 1 ? '回第一段' : '下一題';
    scenes.textContent = '請全班先舉手，再選一個答案。';
    get('sciWash').hidden = i !== 1;
    get('sciGame').innerHTML = `<strong>模擬器小提醒</strong>${item.game}`;
    show(item.initial);
    if (event?.detail === 0) guesses[0].focus();
  }
  function observe(n, event) {
    if (seen) return;
    seen = true;
    selected = n;
    const item = lessons[step];
    guesses.forEach((b, i) => {
      if (i === item.answer) { b.dataset.result = 'right'; b.textContent += ' ✓'; }
      else if (i === n) { b.dataset.result = 'wrong'; b.textContent += ' ✕'; }
      b.disabled = true;
    });
    reveal.textContent = '再猜一次';
    scenes.innerHTML = buttons('scene', item.scenes.map(s => s[0]));
    const options = scenes.querySelectorAll('[data-scene]');
    for (const b of options) b.onclick = () => show(+b.dataset.scene);
    show(item.result);
    if (event?.detail === 0) options[item.result].focus();
  }
  steps.forEach((b, i) => { b.onclick = event => ask(i, event); });
  guesses.forEach((b, i) => { b.onclick = event => observe(i, event); });
  reveal.onclick = event => seen ? ask(step, event) : observe(undefined, event);
  next.onclick = event => ask((step + 1) % lessons.length, event);
  ask(0);
}
