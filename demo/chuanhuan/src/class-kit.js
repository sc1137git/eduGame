// 主控與投影共用的區網網址、匿名賽果及顯示格式。
import qrcode from 'qrcode-generator';

export function studentUrls(urls) {
  // 使用伺服器列出的區網位址。查詢參數只能選編號，不能更改 QR 目的地。
  return [...new Set((urls || []).filter(v => {
    try {
      const u = new URL(v);
      return u.protocol === 'http:' && v === u.origin && /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname);
    } catch { return false; }
  }))];
}
export function localStudentUrl(url) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host.startsWith('127.') || host === '[::1]';
  } catch { return false; }
}
export function drawQR(el, url) {
  if (el.dataset.url === url) return;
  el.dataset.url = url || '';
  el.replaceChildren();
  if (!url) return;
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  el.innerHTML = q.createSvgTag({ cellSize: 5, margin: 20, scalable: true });
}
export function formatClock(seconds) {
  const t = Math.max(0, Math.ceil(seconds || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
export const modeName = opt => (opt.mode === 'standard' ? '標準攻守' : '全攻擊球') + (opt.court === 'small' ? ' · 小場' : '') + (opt.timed ? ' · 到點收場' : '');
// 主控與記分板共用。罰球結束垂旗時不提示其他球員發動進攻。
export function flagLabel(f, team, penalty = false) {
  const side = team ? '藍' : '紅';
  if (f.angle === 180) return side + ' 180° 進球';
  if (penalty) return side + ' 0° 等待';
  if (f.pending) return side + ' 90° 待回 ' + f.pending + ' 台';
  return side + ' 0° 可進攻';
}
export const stageName = r => {
  if (r.state === 'lobby') return '等待開賽';
  if (r.state === 'end') return r.w === 0 ? '紅隊獲勝' : r.w === 1 ? '藍隊獲勝' : '平手';
  if (r.p === 'count') return '準備起飛';
  if (r.p === 'pause') return '局間休息';
  if (r.p === 'pen' && r.pn) return (r.pn.team ? '藍隊' : '紅隊') + (r.pn.so ? '點球' : '罰球');
  return r.ov ? '黃金球' : r.opt.sets > 1 ? `第 ${r.sn} 局` : '比賽中';
};
export function joinAdvice(rooms, assignment = 'manual', waiting = 0, teacher = true) {
  if (assignment === 'random' && rooms.length) {
    if (rooms.some(r => r.state === 'play')) return '先按「觀戰」，下一輪再報到';
    if (!teacher) return '老師暫時離線，請等老師回來';
    const seats = rooms.filter(r => r.managed).reduce((n, r) => n + 6 - r.online - r.offline, 0);
    if (!seats && !waiting) return '座位已滿，入座後按「我準備好了」';
    return seats <= waiting ? '名額已滿，請等老師分隊或加開場地' : '按「等老師分隊」，入座後按「我準備好了」';
  }
  const open = rooms.filter(r => r.state !== 'play' && r.online + r.offline < 6);
  if (open.some(r => r.managed)) return '按「快速入座」，再按「我準備好了」';
  if (open.length) return '選擇還有空位的場地，按「加入」';
  if (rooms.some(r => r.state !== 'lobby')) return '先按「觀戰」，下一輪再加入';
  return rooms.length ? '座位已滿，請等老師加開場地或開賽後觀戰' : '等待老師分場，也可以先練新手任務';
}
export function scoreLine(r) {
  const text = r.opt.sets > 1 ? '局數 ' + r.st.join('：') : '比分 ' + r.sc.join('：');
  return text + (r.so ? '　點球 ' + r.so.join('：') : '');
}

// 只匯出匿名、伺服器計算的數字與固定欄名，沒有使用者輸入的文字。
export function classCSV(history) {
  const list = [['紀錄', '場次', '玩法', '紅隊本局得分', '藍隊本局得分', '紅隊勝局', '藍隊勝局', '紅隊點球', '藍隊點球', '結果']];
  for (const r of history) {
    const score = [...r.sc, ...r.st, ...(r.so || ['', ''])];
    list.push([Number(r.round), Number(r.id), modeName(r.opt), ...score.map(x => x === '' ? '' : Number(x)), stageName({ ...r, state: 'end' })]);
  }
  return '\ufeff' + list.map(row => row.join(',')).join('\r\n') + '\r\n';
}
export function downloadResults(history) {
  const url = URL.createObjectURL(new Blob([classCSV(history)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = '穿環-班級賽果-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
