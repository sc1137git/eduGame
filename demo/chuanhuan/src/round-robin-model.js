// 對戰組合只看隊伍，改場地數只重排同一輪的批次。隊名固定用 A 到 X，不存學生姓名。
export function roundRobin(count, courts) {
  if (!Number.isInteger(count) || count < 2 || count > 24 ||
      !Number.isInteger(courts) || courts < 1 || courts > 12) throw RangeError('請選 2 到 24 隊、1 到 12 個場地。');
  const teams = Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i));
  const size = count + count % 2;
  // 首輪 A 對 B、C 對 D。固定 A，其他隊逐輪順移，遇到空位的隊伍輪空。
  const ring = Array(size);
  for (let i = 0; i < size / 2; ++i) {
    ring[i] = 2 * i;
    ring[size - 1 - i] = 2 * i + 1;
  }
  const rounds = [];
  for (let r = 0; r < size - 1; ++r) {
    const games = [];
    let bye = null;
    for (let i = 0; i < size / 2; ++i) {
      const a = Math.min(ring[i], ring[size - 1 - i]), b = Math.max(ring[i], ring[size - 1 - i]);
      if (b === count) { bye = teams[a]; continue; }
      // 循環距離較短的一側當紅方。偶數隊正對面的配對按奇偶交替，紅藍次數相差至多一次。
      const left = b - a < count / 2 || (b - a === count / 2 && a % 2 === 0);
      games.push({ id: teams[a] + teams[b], red: teams[left ? a : b], blue: teams[left ? b : a] });
    }
    // 輪流使用各場地及批次，避免固定的一隊佔用同一個場地。
    games.push(...games.splice(0, r % games.length));
    games.forEach((g, i) => {
      g.court = i % courts + 1;
      g.batch = Math.floor(i / courts) + 1;
    });
    rounds.push({ games, bye });
    ring.splice(1, 0, ring.pop());
  }
  return {
    teams, courts, rounds, total: count * (count - 1) / 2,
    batches: Math.ceil(Math.floor(count / 2) / courts),
  };
}

export const validScore = n => Number.isInteger(n) && n >= 0 && n <= 999;
export function recorded(pair) {
  return Array.isArray(pair) && pair.length === 2 && validScore(pair[0]) && validScore(pair[1]);
}

export function standings(schedule, scores) {
  const rows = schedule.teams.map(team => ({ team, played: 0, won: 0, drawn: 0, lost: 0, goals: 0, against: 0, diff: 0, points: 0 }));
  const byTeam = new Map(rows.map(row => [row.team, row]));
  function tally(team, goals, against) {
    const row = byTeam.get(team);
    row.played++;
    row.goals += goals;
    row.against += against;
    row.diff += goals - against;
    if (goals > against) { row.won++; row.points += 3; }
    else if (goals === against) { row.drawn++; row.points++; }
    else row.lost++;
  }
  let done = 0;
  for (const { games } of schedule.rounds) for (const g of games) {
    const pair = scores[g.id];
    if (!recorded(pair)) continue;
    ++done;
    tally(g.red, pair[0], pair[1]);
    tally(g.blue, pair[1], pair[0]);
  }
  const compare = (a, b) => b.points - a.points || b.diff - a.diff || b.goals - a.goals;
  rows.sort(compare);
  rows.forEach((row, i) => {
    row.rank = !done ? '' : i && compare(row, rows[i - 1]) === 0 ? rows[i - 1].rank : i + 1;
  });
  return { rows, done };
}

export const rankingRule = '課堂範例採勝 3 分、和 1 分、負 0 分。同分先比淨勝球，再比進球，仍相同就並列。';
export const tableHead = ['名次', '隊伍', '已賽', '勝', '和', '負', '進球', '失球', '淨勝球', '積分'];
export const rowValues = r => [r.rank, r.team, r.played, r.won, r.drawn, r.lost, r.goals, r.against, r.diff, r.points];
const gameHead = ['輪次', '批次', '場地', '紅方', '藍方', '紅方進球', '藍方進球', '輪空隊伍'];
function gameCells(g, scores, round) {
  const score = scores[g.id];
  return [round, g.batch, g.court, g.red, g.blue,
    validScore(score?.[0]) ? score[0] : '', validScore(score?.[1]) ? score[1] : ''];
}

export function leagueCSV(schedule, scores) {
  const rows = [gameHead];
  schedule.rounds.forEach(({ games, bye }, i) => {
    games.forEach((g, n) => rows.push([...gameCells(g, scores, i + 1), n ? '' : (bye || '')]));
  });
  rows.push([], tableHead, ...standings(schedule, scores).rows.map(rowValues), [], [rankingRule]);
  return '\ufeff' + rows.map(row => row.join(',')).join('\r\n') + '\r\n';
}

const tr = (fields, tag = 'td') => '<tr>' + fields.map(v => '<' + tag + '>' + v + '</' + tag + '>').join('') + '</tr>';
export function rankTable(rows) {
  return '<table aria-label="積分表"><thead>' + tr(tableHead, 'th') + '</thead><tbody>' +
    rows.map(r => tr(rowValues(r))).join('') + '</tbody></table>';
}

// 獨立列印文件，避免改動教師頁原本的 A4 帶課簡表。
export function leaguePrint(schedule, scores) {
  const { teams, courts, rounds, total } = schedule, { rows, done } = standings(schedule, scores);
  const matches = rounds.map(({ games, bye }, i) => '<tbody>' +
    games.map((g, n) => tr([...gameCells(g, scores, i + 1), n ? '' : (bye || '—')])).join('') + '</tbody>').join('');
  return `<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><title>單循環賽程與積分</title>
    <style>
    @page{size:A4 portrait;margin:13mm}body{font:11pt/1.5 "Microsoft JhengHei","Noto Sans CJK TC",sans-serif;margin:0}
    h1{font-size:18pt;margin:0}h2{font-size:13pt;margin:12pt 0 4pt;break-after:avoid}p{margin:4pt 0 7pt}
    table{width:100%;border-collapse:collapse;font-size:10pt}
    td,th{border:.6pt solid #78858b;padding:3pt 2pt;text-align:center}
    tbody,tr,section{break-inside:avoid}tbody+tbody{border-top:1.2pt solid #35434a}
    </style><body>
    <h1>穿環！無人機足球　單循環賽程</h1>
    <p>班級 ______________　日期 ______________　記錄員 ______________</p>
    <p>${teams.length} 隊　${courts} 個場地　${rounds.length} 輪　每隊 ${teams.length - 1} 場　共 ${total} 場</p>
    <table><thead>${tr(gameHead, 'th')}</thead>${matches}</table>
    <section><h2>積分表　已登錄 ${done}／${total} 場</h2>
    <p>${rankingRule}雙方都填好才列入積分。</p>${rankTable(rows)}</section></body></html>`;
}
