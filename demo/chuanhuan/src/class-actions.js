// 多個主控分頁共用。只核對這一次操作會影響的場次，不把比分或計時列入。
export function actionScope(rooms, action, id) {
  const targets = Array.from(rooms).filter(r => {
    if (action === 'stopall') return r.state === 'play';
    if (action === 'resetClass') return true;
    if (action === 'classOpt') return r.managed;
    return r.id === id;
  });
  return JSON.stringify(targets.map(r => {
    const key = [r.uid, r.game, r.state];
    // 空場關閉或示範之前，第一位學生入座就要撤銷舊指令。
    if (action === 'start' || action === 'close') key.push(r.slots.some(Boolean));
    // 另一個主控若先改過賽制，舊確認框不能再覆蓋它、清除全班的準備狀態。
    if (action === 'classOpt') {
      const { mode, goal, minutes, sets, ai, timed, court } = r.opt;
      key.push(mode, goal, minutes, sets, ai, !!timed, court === 'small');
    }
    return key;
  }));
}
