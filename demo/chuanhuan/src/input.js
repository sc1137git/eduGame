// 手把／鍵盤／觸控輸入
const dz = (v, d = 0.1) => { const a = Math.abs(v); if (a < d) return 0; const n = (a - d) / (1 - d); return Math.sign(v) * (0.65 * n + 0.35 * n * n * n); };
export const LAYOUT = {
  us: { name: '美國手 Mode 2', left: '升降＋轉向', right: '前後＋橫移' },
  easy: { name: '直覺', left: '前後左右', right: '高度＋轉向' },
  jp: { name: '日本手', left: '前後＋轉向', right: '高度＋左右' },
};
function map(layout, lx, ly, rx, ry) {            // 上推為正
  if (layout === 'us') return { t: ly, y: lx, p: ry, r: rx };
  if (layout === 'jp') return { p: ly, y: lx, t: ry, r: rx };
  return { p: ly, r: lx, t: ry, y: rx };
}
export class Input {
  constructor(set) {
    this.keyThrottle = 0; this.set = set; this.keys = {}; this.pad = null; this.prevB = []; this.cb = {}; this.source = 'kb'; this.gear = 1;
    this.touch = { lx: 0, ly: 0, rx: 0, ry: 0, b: 0 }; this.raw = { lx: 0, ly: 0, rx: 0, ry: 0, boost: 0 };
    addEventListener('keydown', (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.code !== 'Escape') return;
      if (this.playing && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (!e.repeat) {
        // 切視角、按選單不應讓已微推的實體左桿失去油門控制。
        if (/^(Key[WSAD]|Arrow|Space)/.test(e.code)) this.source = 'kb';
        this.keys[e.code] = 1;
        if (e.code === 'KeyV') this.fire('view'); if (e.code === 'KeyQ') this.fire('turn'); if (e.code === 'Escape') this.fire('menu');
        if (/^Digit[123]$/.test(e.code)) this.setGear(+e.code[5] - 1);
      }
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = 0; });
    addEventListener('blur', () => this.reset());
    addEventListener('gamepadconnected', (e) => this.fire('pad', e.gamepad));
    addEventListener('gamepaddisconnected', (e) => {
      if (this.idx !== e.gamepad.index) return;
      this.idx = null; this.pad = null; this.reset();
      if (this.source === 'pad') this.source = 'kb';
      this.fire('padoff');
    });
  }
  on(k, f) { this.cb[k] = f; } fire(k, v) { if (this.cb[k]) this.cb[k](v); }
  setGear(g) { g = Math.max(0, Math.min(2, g)); if (g !== this.gear) { this.gear = g; this.fire('gear', g); } }
  reset() {
    this.keys = {};
    this.keyThrottle = 0;
    Object.assign(this.touch, { lx: 0, ly: 0, rx: 0, ry: 0, b: 0 });
    this.fire('neutral');
  }
  poll(active = true) {
    let pads = []; try { pads = [...navigator.getGamepads()].filter((p) => p && p.connected); } catch { /* 瀏覽器不開放手把 */ }
    // 誰在動就用誰；沒有人動就維持原本那支
    const act = (p) => p.buttons.some((b) => b.pressed) || p.axes.slice(0, 4).some((a, i) =>
      Math.abs(a) > (this.set.manual && i === 1 ? 0.075 : this.set.learn ? 0.15 : 0.35));
    let p = pads.find((q) => q.index === this.idx);
    const mover = pads.find(act);
    if (!p || (mover && mover !== p && !act(p))) p = mover || p || pads[0];
    if (this.pad && this.idx !== p?.index) this.reset();
    this.pad = p || null;
    if (!p) return;
    if (this.idx !== p.index) { this.idx = p.index; this.prevB = p.buttons.map((b) => b.pressed); }
    if (active && act(p)) this.source = 'pad';
    const was = this.prevB, now = p.buttons.map((b) => b.pressed), hit = (i) => now[i] && !was[i];
    this.prevB = now;
    if (!active) return;
    if (hit(4)) this.setGear(this.gear - 1); if (hit(5)) this.setGear(this.gear + 1);
    if (hit(3)) this.fire('view'); if (hit(1)) this.fire('turn'); if (hit(9)) this.fire('menu');
    for (const [i, k] of [[0, 'ok'], [1, 'back'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) if (hit(i)) this.fire('nav', k);
  }
  read() {
    const K = this.keys, T = this.touch, p = this.pad;
    let o;
    if (this.source === 'pad' && p) {
      const a = p.axes; this.raw = { lx: a[0] || 0, ly: -(a[1] || 0), rx: a[2] || 0, ry: -(a[3] || 0) };
      const r = this.raw; o = map(this.set.layout, dz(r.lx), dz(r.ly), dz(r.rx), dz(r.ry));
      o.b = (p.buttons[7] && p.buttons[7].value > 0.4) || (p.buttons[0] && p.buttons[0].pressed) ? 1 : 0;
    } else if (this.source === 'touch') {
      o = map(this.set.layout, dz(T.lx, 0.06), dz(T.ly, 0.12), dz(T.rx, 0.12), dz(T.ry, 0.12)); o.b = T.b;
    } else {
      const v = (a, b) => (K[a] ? 1 : 0) - (K[b] ? 1 : 0);
      o = { t: v('KeyW', 'KeyS'), y: v('KeyD', 'KeyA'), p: v('ArrowUp', 'ArrowDown'), r: v('ArrowRight', 'ArrowLeft'), b: K.Space ? 1 : 0 };
    }
    if (this.set.manual) {
      // 進階自由練習。實體左桿、觸控左桿直接映射油門。鍵盤每幀調整 0.5%，放開保留油門。
      if (this.source === 'pad' && p || this.source === 'touch') {
        o.t = Math.max(-1, Math.min(1, this.source === 'touch' ? T.ly : this.raw.ly));
        this.keyThrottle = (o.t + 1) / 2;
      } else {
        this.keyThrottle = Math.min(1, Math.max(0, this.keyThrottle + 0.005 * o.t));
        o.t = 2 * this.keyThrottle - 1;
      }
    }
    o.g = this.gear; return o;
  }
}
export function bindStick(el, on) {
  const knob = el.querySelector('i'); let id = null;
  const mv = (e) => { const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.75), y = (e.clientY - r.top - R) / (R * 0.75); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; on(x, -y); };
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); mv(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); });
  const up = (e) => { if (e.pointerId === id) { id = null; knob.style.transform = ''; on(0, 0); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
