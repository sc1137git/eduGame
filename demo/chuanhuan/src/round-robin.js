import {
  roundRobin, standings, recorded, validScore, rankingRule, rankTable, leagueCSV, leaguePrint,
} from './round-robin-model.js';

const demos = [[4, 2], [5, 2], [10, 5]];
const numbers = (start, end) => Array.from({ length: end - start + 1 }, (_, i) =>
  `<option>${i + start}</option>`).join('');
const teamButton = (team, side, selected) =>
  `<button type="button" data-team="${team}" aria-label="看 ${team} 隊的對手" aria-pressed="${team === selected}" class="rr-kit ${side}">
    <svg viewBox="0 0 86 76" aria-hidden="true"><path d="M25 4l8-2q10 13 20 0l8 2 21 15-10 18-9-5v40H23V32l-9 5L4 19Z"/>
    <path d="M18 10l9 18M68 10l-9 18M33 2q10 13 20 0" fill="none" stroke="white" stroke-width="3" opacity=".65"/></svg>
    <b>${team}</b>
  </button>`;

function printFromPage(root, html) {
  const frame = document.createElement('iframe');
  frame.className = 'rr-print';
  frame.title = '單循環賽程列印';
  frame.tabIndex = -1;
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view || !view.document.querySelector('table')) return;
    view.onafterprint = () => frame.remove();
    view.print();
  };
  frame.srcdoc = html;
  root.querySelector('.rr-print')?.remove();
  root.append(frame);
}

export function mountLeague(root) {
  root.innerHTML = `
    <div class="rr-top">
      <div><h2>單循環賽</h2><p>每隊和其他隊伍各比一次。</p></div>
      <div class="rr-presets" role="group" aria-label="賽程範例">
        <button type="button" data-demo="0">4 隊示範</button><button type="button" data-demo="1">5 隊輪空</button>
        <button type="button" data-demo="2">30 人分 10 隊</button><button type="button" data-demo="3">自訂</button>
      </div>
    </div>
    <div id="rr-custom" hidden>
      <label>隊數 <select id="rr-count">${numbers(2,24)}</select></label>
      <label>可用場地 <select id="rr-courts">${numbers(1,12)}</select></label>
      <span id="rr-batch-note"></span>
    </div>
    <div class="rr-board">
      <div class="rr-play">
        <div class="rr-line">
          <h3 id="rr-round" aria-live="polite"></h3>
          <div class="rr-controls">
            <button type="button" id="rr-prev">上一輪</button>
            <button type="button" id="rr-next">下一輪</button>
          </div>
        </div>
        <div id="rr-matches"></div>
        <div id="rr-bye"></div>
      </div>
      <div class="rr-path">
        <p id="rr-total"></p>
        <div class="rr-line">
          <label>看 <select id="rr-team" aria-label="選擇隊伍"></select> 隊的對手</label>
          <span id="rr-each"></span>
        </div>
        <div id="rr-steps" role="group" aria-label="點選輪次看對手"></div>
        <div id="rr-ask">
          <div class="rr-line"><span id="rr-prompt"></span><button type="button" id="rr-reveal" aria-controls="rr-answer">看答案</button></div>
          <p id="rr-answer" hidden></p>
        </div>
      </div>
    </div>
    <div class="rr-help">
      <p><b>抽籤分隊</b>決定誰跟你同隊</p>
      <p><b>正式賽程</b>隊友固定，逐輪換對手</p>
      <p><b>輪替上場</b>隊內換人操作或換位置</p>
    </div>
    <p class="rr-note">這裡可排賽、手動登分，切換輪次不會開賽。下次實戰在主控勾「班級單循環」，由記分板自動計分。</p>
    <details id="rr-info">
      <summary>手動登分與積分<span id="rr-progress"></span></summary>
      <div class="rr-entry">
        <div>
          <div class="rr-line">
            <h3>本輪比分</h3><label>選擇輪次 <select id="rr-select"></select></label>
          </div>
          <p id="rr-score-note">填雙方進球數才計分，未賽請留空。</p>
          <div id="rr-scores"></div>
          <p id="rr-feedback" role="status"></p>
        </div>
        <div class="rr-table">
          <h3>積分表</h3><p>${rankingRule}</p>
          <div id="rr-ranking" tabindex="0" role="region" aria-label="查看完整積分表"></div>
        </div>
      </div>
      <div class="rr-line rr-files"><p id="rr-storage"></p>
        <button type="button" id="rr-clear">清除比分</button>
      </div>
    </details>
    <div class="rr-files">
      <button type="button" id="rr-download">下載賽程與積分 CSV</button>
      <button type="button" id="rr-print">列印完整賽程與積分</button>
    </div>`;
  const $ = id => root.querySelector('#rr-' + id);
  let schedule, round = 0, team = 'A', scores = {}, persisted = true;
  const records = new Map();
  const cacheKey = () => 'chuanhuan.rr.v1.' + schedule.teams.length;
  const save = () => {
    try {
      if (Object.keys(scores).length) sessionStorage.setItem(cacheKey(), JSON.stringify(scores));
      else sessionStorage.removeItem(cacheKey());
      persisted = true;
    } catch { persisted = false; }
  };

  function configure(n, courts) {
    const same = schedule?.teams.length === n;
    schedule = roundRobin(n, courts);
    if (!same) {
      team = 'A';
      round = 0;
      if (!records.has(n)) {
        // 只接收賽程內的場次與數字，忽略不同版本或損壞的本機資料。
        const restored = {};
        try {
          const cache = JSON.parse(sessionStorage.getItem(cacheKey()));
          for (const { games } of schedule.rounds) for (const g of games) {
            const pair = cache?.[g.id];
            if (Array.isArray(pair) && pair.length === 2 && pair.some(validScore)) {
              restored[g.id] = pair.map(v => validScore(v) ? v : null);
            }
          }
        } catch { persisted = false; }
        records.set(n, restored);
      }
      scores = records.get(n);
    }
    $('team').innerHTML = schedule.teams.map(t => `<option>${t}</option>`).join('');
    $('team').value = team;
    $('count').value = n;
    $('courts').value = courts;
    $('select').innerHTML = schedule.rounds.map((r, i) => `<option value="${i}">第 ${i + 1} 輪</option>`).join('');
    $('total').textContent = `${n} 隊　${schedule.rounds.length} 輪　共 ${schedule.total} 場`;
    $('each').textContent = `每隊比 ${n - 1} 場`;
    $('batch-note').textContent = schedule.batches === 1 ? '每輪可以同時開賽。' :
      `每輪分 ${schedule.batches} 批，這一輪全部打完再換對手。`;
    displayRound(round);
  }

  function focusTeam(value) {
    team = value;
    $('team').value = team;
    root.querySelectorAll('[data-team]').forEach(b => b.setAttribute('aria-pressed', b.dataset.team === team));
    const opponents = schedule.rounds.map(r => {
      const g = r.games.find(g => g.red === team || g.blue === team);
      return g ? (g.red === team ? g.blue : g.red) : null;
    });
    $('steps').innerHTML = opponents.map((t, i) =>
      `<button type="button" data-round="${i}" aria-pressed="${i === round}">
        第 ${i + 1} 輪<b>${t ? t + ' 隊' : '輪空'}</b></button>`).join('');
    $('steps').classList.toggle('rr-many', opponents.length > 5);
    const n = schedule.teams.length;
    $('prompt').textContent = n === 2 ? '兩隊要打幾場才算單循環？' :
      !opponents[round] ? `${team} 隊這輪休息，總共要打幾場？` :
      n === 10 ? '每隊 3 人，隊友不變。對手有重複嗎？' :
      `找找看，${team} 隊有跟同一隊比兩次嗎？`;
    const why = n === 2 ? '兩隊只要打一場。' :
      !opponents[round] ? `每隊輪空一次，都比 ${n - 1} 場。` :
      `沒有！${team} 隊剛好遇到 ${n - 1} 個不同的對手。`;
    $('answer').textContent = why + `每場都算到兩隊，所以 ${n} × ${n - 1} ÷ 2 ＝ ${schedule.total} 場。`;
    showAnswer(false);
  }

  function showAnswer(visible) {
    $('answer').hidden = !visible;
    $('reveal').textContent = visible ? '收起答案' : '看答案';
    $('reveal').setAttribute('aria-expanded', visible);
  }

  function displayRound(i) {
    round = i;
    const { rounds, batches } = schedule;
    const { games, bye } = rounds[i];
    $('select').value = i;
    $('prev').disabled = i === 0;
    $('next').textContent = i === rounds.length - 1 ? '回第一輪' : '下一輪';
    $('next').disabled = rounds.length === 1;
    $('round').textContent = `第 ${i + 1} 輪`;
    const batchLabel = b => batches > 1 ? `第 ${b} 批　` : '';
    $('matches').innerHTML = games.map(g =>
      `<div class="rr-match">
        <span>${batchLabel(g.batch)}場地 ${g.court}</span>
        <div>${teamButton(g.red, 'rr-red', team)}<em data-result="${g.id}">對</em>${teamButton(g.blue, 'rr-blue', team)}</div>
      </div>`).join('');
    $('matches').classList.toggle('rr-many', games.length > 2);
    $('bye').textContent = bye ? `${bye} 隊輪空，這一輪休息。每隊都休息一輪。` :
      games.length === 1 ? '每一對只比一次。' : batches === 1 ?
        `${games.length} 個場地同時比，打完再換對手。` : `同一輪分 ${batches} 批，先後使用 ${schedule.courts} 個場地。`;
    focusTeam(team);
    const field = (g, side) => {
      const t = side ? g.blue : g.red;
      return `<input data-id="${g.id}" data-side="${side}" inputmode="numeric" autocomplete="off"
        aria-label="第 ${i + 1} 輪 ${t} 隊進球" value="${scores[g.id]?.[side] ?? ''}" placeholder="–">`;
    };
    $('scores').innerHTML = games.map(g =>
      `<div><span>${batchLabel(g.batch)}場地 ${g.court}</span><b>${g.red}</b>${field(g,0)}<span>比</span>${field(g,1)}<b>${g.blue}</b></div>`
    ).join('');
    refreshScores();
  }

  function refreshScores() {
    const { rows, done } = standings(schedule, scores);
    $('ranking').innerHTML = rankTable(rows);
    $('progress').textContent = `已登錄 ${done}／${schedule.total} 場`;
    const ids = Object.keys(scores);
    $('clear').disabled = ids.length === 0;
    $('storage').textContent = persisted ? '相同隊數沿用本分頁的比分。關閉分頁前請下載。' : '瀏覽器限制儲存，重新整理前請先下載。';
    const incomplete = ids.length - done;
    $('feedback').textContent = root.querySelector('input[aria-invalid=true]') ? '進球數請填 0 至 999 的整數。' :
      incomplete ? `有 ${incomplete} 場只填一邊，尚未計分。` : '';
    root.querySelectorAll('[data-result]').forEach(el => {
      const pair = scores[el.dataset.result];
      el.textContent = recorded(pair) ? pair.join('∶') : '對';
      el.classList.toggle('rr-wide', el.textContent.length > 4);
    });
  }

  function setDemo(index) {
    root.querySelectorAll('[data-demo]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.demo === index));
    $('custom').hidden = index !== 3;
    if (demos[index]) { round = 0; team = 'A'; configure(...demos[index]); }
  }
  root.querySelectorAll('[data-demo]').forEach(b => { b.onclick = () => setDemo(+b.dataset.demo); });
  $('count').onchange = $('courts').onchange = () => configure(+$('count').value, +$('courts').value);
  $('team').onchange = () => focusTeam($('team').value);
  $('reveal').onclick = () => showAnswer($('answer').hidden);
  $('matches').onclick = e => {
    const b = e.target.closest('[data-team]');
    if (b) focusTeam(b.dataset.team);
  };
  $('steps').onclick = e => {
    const b = e.target.closest('[data-round]');
    if (!b) return;
    displayRound(+b.dataset.round);
    $('steps').children[round].focus({ preventScroll: true });
  };
  $('prev').onclick = () => { if (round) displayRound(round - 1); };
  $('next').onclick = () => displayRound((round + 1) % schedule.rounds.length);
  $('select').onchange = () => displayRound(+$('select').value);
  $('scores').oninput = e => {
    const input = e.target, { id, side } = input.dataset;
    if (e.isComposing || !id) return;
    const value = input.value.trim().replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248));
    const valid = /^\d{1,3}$/.test(value);
    input.setAttribute('aria-invalid', !!value && !valid);
    if (valid) input.value = value;
    const pair = scores[id] ??= [null, null];
    pair[side] = valid ? Number(value) : null;
    if (!pair.some(validScore)) delete scores[id];
    save();
    refreshScores();
  };
  $('clear').onclick = () => {
    if (!window.confirm(`清除這份 ${schedule.teams.length} 隊賽程所有輪次的比分？其他隊數的比分會保留。`)) return;
    scores = {};
    records.set(schedule.teams.length, scores);
    save();
    displayRound(round);
  };
  $('download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([leagueCSV(schedule, scores)], { type: 'text/csv;charset=utf-8' }));
    a.download = '穿環-單循環-' + schedule.teams.length + '隊.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  $('print').onclick = () => printFromPage(root, leaguePrint(schedule, scores));
  setDemo(0);
}
