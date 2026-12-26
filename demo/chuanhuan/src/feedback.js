// 回饋引擎：震動混合器＋合成音效
// 手把一次只能放一個震動，新的會蓋掉舊的，所以這裡自己把所有事件混成一條，再每 45 毫秒送一次。
const cl = (v) => Math.max(0, Math.min(1, v));
export class Rumble {
  constructor(set) { this.set = set; this.q = []; this.cont = {}; this.next = 0; this.out = { s: 0, w: 0, l: 0, r: 0 }; this.on = false;
    this.generation = 0;
    this.act = null; this.padIndex = null; this.failed = new WeakSet(); this.noTrigger = new WeakSet();
  }
  // s：左邊大馬達（悶、重）　w：右邊小馬達（細、快）　l／r：左右扳機　shape：decay 漸弱、rise 漸強、flat 平
  pulse(ms, s, w, o = {}) { this.q.push({ t: performance.now() + (o.at || 0), ms, s, w, l: o.l || 0, r: o.r || 0, shape: o.shape || 'decay' }); if (this.q.length > 24) this.q.shift(); this.next = Math.min(this.next, performance.now() + (o.at || 0)); }
  keep(k, s, w) { if (s + w < 0.02) delete this.cont[k]; else this.cont[k] = [s, w]; }
  mode(a) {
    if (!a || this.failed.has(a)) return 'no';
    if (typeof a.playEffect === 'function') {
      if (!this.noTrigger.has(a) && a.effects?.includes?.('trigger-rumble')) return 'trigger';
      // 舊版瀏覽器有 playEffect 但沒有 effects，明確給空清單則不可假定支援。
      if (a.effects == null || a.effects.includes?.('dual-rumble')) return 'dual';
    }
    return typeof a.pulse === 'function' ? 'single' : 'no';
  }
  actuator(pad) {
    if (!pad) return null;
    return [pad.vibrationActuator, pad.hapticActuators?.[0]].find(a => this.mode(a) !== 'no') || null;
  }
  stop() {
    ++this.generation;
    const act = this.act;
    if (this.on && act) {
      try {
        const p = typeof act.reset === 'function' ? act.reset()
          : typeof act.pulse === 'function' ? act.pulse(0, 0)
          : act.playEffect(this.lastEffect, { duration: 0, strongMagnitude: 0, weakMagnitude: 0 });
        Promise.resolve(p).catch(() => {});
      } catch { /* 裝置已拔除 */ }
    }
    this.on = false;
  }
  clear() {
    this.stop(); this.q = []; this.cont = {}; this.next = 0;
    this.out = { s: 0, w: 0, l: 0, r: 0 };
    this.act = null; this.padIndex = null;
    try { if (this.touching) navigator.vibrate?.(0); } catch { /* 不支援手機震動 */ }
    this.touching = false;
  }
  tick(pad) {
    const act = this.actuator(pad);
    if (this.act && (act !== this.act || pad?.index !== this.padIndex)) this.clear();
    this.act = act; this.padIndex = pad?.index;
    const now = performance.now(); if (now < this.next) return; this.next = now + 45;
    let s = 0, w = 0, l = 0, r = 0;
    this.q = this.q.filter((e) => now < e.t + e.ms);
    for (const e of this.q) { if (now < e.t) continue; const u = (now - e.t) / e.ms, g = e.shape === 'flat' ? 1 : e.shape === 'rise' ? 0.3 + 0.7 * u : 1 - 0.75 * u; s = Math.max(s, e.s * g); w = Math.max(w, e.w * g); l = Math.max(l, e.l * g); r = Math.max(r, e.r * g); }
    for (const k in this.cont) { s = Math.max(s, this.cont[k][0]); w = Math.max(w, this.cont[k][1]); }
    const m = this.set.rumble / 100; s = cl(s * m); w = cl(w * m); l = cl(l * m); r = cl(r * m);
    this.out = { s, w, l, r };
    if (!act) return;
    if (s + w + l + r < 0.02) { this.stop(); return; }
    const mode = this.mode(act);
    const trigger = mode === 'trigger' && (l > 0.02 || r > 0.02 || !act.effects.includes('dual-rumble'));
    this.lastEffect = trigger ? 'trigger-rumble' : 'dual-rumble';
    const generation = ++this.generation;
    const reject = () => {
      if (this.generation !== generation || this.act !== act) return;
      if (trigger) this.noTrigger.add(act);
      else this.failed.add(act);
      if (this.act === act) this.stop();
    };
    this.on = true;
    try {
      const effect = mode !== 'single'
        ? act.playEffect(this.lastEffect, {
          startDelay: 0, duration: 110, strongMagnitude: s, weakMagnitude: w,
          ...(trigger ? { leftTrigger: l, rightTrigger: r } : {}),
        })
        : act.pulse(Math.max(s, w), 110);
      Promise.resolve(effect).then(result => { if (result === false) reject(); }, reject);
    } catch { reject(); }
  }
  support(pad) {
    if (!pad) return 'none';
    return this.mode(this.actuator(pad));
  }
  touch(ms) {
    try { if (this.set.rumble > 0 && navigator.vibrate) this.touching = navigator.vibrate(ms); } catch { /* 略 */ }
  }
}

export class Sound {
  constructor(set) { this.set = set; this.ac = null; }
  unlock() {
    if (!this.ac) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const ac = (this.ac = new A()); this.out = ac.createGain(); const c = ac.createDynamicsCompressor(); this.out.connect(c); c.connect(ac.destination);
      const n = ac.sampleRate; this.nb = ac.createBuffer(1, n, n); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      // 四顆馬達各自略微走音，疊起來才像真的螺旋槳
      this.mg = ac.createGain(); this.mg.gain.value = 0; this.mf = ac.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 900; this.mg.connect(this.mf); this.mf.connect(this.out);
      this.mo = [0, 1, 2, 3].map((i) => { const o = ac.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = 150; const g = ac.createGain(); g.gain.value = 0.22; o.connect(g); g.connect(this.mg); o.start(); return o; });
      // 觀眾席底噪
      const src = ac.createBufferSource(); src.buffer = this.nb; src.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.5; this.cg = ac.createGain(); this.cg.gain.value = 0; src.connect(f); f.connect(this.cg); this.cg.connect(this.out); src.start();
    }
    if (this.ac.state === 'suspended') this.ac.resume();
    this.vol();
  }
  vol() { if (this.ac) this.out.gain.value = (this.set.volume / 100) ** 1.5; }
  motor(on, inp, d) {
    if (!this.ac) return; const t = this.ac.currentTime;
    this.mg.gain.setTargetAtTime(on ? (d.stun > 0 ? 0.03 : 0.1 + 0.05 * Math.abs(inp.t)) : 0, t, 0.06);
    if (!on) return;
    const tl = Math.hypot(d.pit, d.rol), base = d.stun > 0 ? 70 : 150 + 45 * inp.t + 90 * tl + (d.bt > 0 ? 110 : 0) - 30 * d.wash;
    const mix = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    this.mo.forEach((o, i) => o.frequency.setTargetAtTime(Math.max(40, base * (1 + 0.013 * i) - 40 * d.pit * mix[i][0] - 40 * d.rol * mix[i][1] + 7 * d.yr * mix[i][2]), t, 0.04));
    this.mf.frequency.setTargetAtTime(d.bt > 0 ? 2400 : 800 + 900 * tl, t, 0.05);
  }
  crowd(v) { if (this.ac) this.cg.gain.setTargetAtTime(v, this.ac.currentTime, 0.4); }
  tone(type, a, b, dur, v, at = 0, pan = 0) {
    if (!this.ac) return; const t = this.ac.currentTime + at, o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); this.wire(o, g, pan); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, v, f, type = 'lowpass', at = 0, pan = 0) {
    if (!this.ac) return; const t = this.ac.currentTime + at, s = this.ac.createBufferSource(), fl = this.ac.createBiquadFilter(), g = this.ac.createGain(); s.buffer = this.nb; fl.type = type; fl.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); this.wire(fl, g, pan); s.start(t, Math.random() * 0.5, dur + 0.02);
  }
  wire(n, g, pan) { n.connect(g); if (pan && this.ac.createStereoPanner) { const p = this.ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.out); } else g.connect(this.out); }
  hit(v, pan) { const p = cl(v / 6); this.noise(0.09 + 0.1 * p, 0.25 + 0.6 * p, 700 + 900 * p, 'lowpass', 0, pan); this.tone('sine', 170 + 60 * p, 48, 0.16 + 0.1 * p, 0.3 + 0.5 * p, 0, pan); this.tone('square', 900, 420, 0.035, 0.08 * p, 0, pan); }
  wall(v, pan) { const p = cl(v / 5); this.noise(0.12, 0.12 + 0.35 * p, 420, 'lowpass', 0, pan); this.tone('sine', 110, 55, 0.13, 0.15 + 0.3 * p, 0, pan); }
  ring(v, pan) { const p = 0.1 + 0.2 * cl(v / 4); for (const f of [523, 1187, 1911]) this.tone('sine', f, f * 0.985, 0.5, p * 300 / f, 0, pan); this.noise(0.04, p, 2500, 'highpass', 0, pan); }
  boost() { this.noise(0.45, 0.22, 1500, 'bandpass'); this.tone('sawtooth', 160, 620, 0.35, 0.06); }
  stun() { this.tone('sawtooth', 420, 55, 0.7, 0.16); this.noise(0.3, 0.2, 500); }
  beep(hi) { this.tone('square', hi ? 1174 : 587, hi ? 1174 : 587, hi ? 0.4 : 0.12, 0.09); }
  tick() { this.tone('sine', 1568, 1568, 0.05, 0.09); }
  blip(f = 1320) { this.tone('triangle', f, f, 0.05, 0.12); }
  whistle(l) { if (!this.ac) return; for (let i = 0; i < (l ? 14 : 5); i++) this.tone('sine', i % 2 ? 2800 : 3000, 2900, 0.07, 0.12, i * 0.055); }
  goal(mine) { const N = mine ? [523, 659, 784, 1047] : [392, 330, 262]; N.forEach((f, i) => { this.tone('square', f, f, 0.28, 0.07, i * 0.09); this.tone('triangle', f / 2, f / 2, 0.3, 0.14, i * 0.09); }); this.noise(mine ? 1.8 : 0.9, mine ? 0.3 : 0.12, 900, 'bandpass'); }
}

// 遊戲事件 → 震動配方。每一種都刻意做得不一樣，閉著眼睛也分得出來。
export const RECIPES = {
  hit: { name: '撞到球機', hint: '越用力越重', play: (r, v = 4, side = 0) => { const p = cl(0.25 + v / 6.5); r.pulse(120 + 170 * p, p, 0.35 + 0.5 * p, { l: side <= 0.35 ? p : 0, r: side >= -0.35 ? p : 0 }); } },
  wall: { name: '撞到網子', hint: '悶悶一下', play: (r, v = 3) => { const p = cl(v / 6); r.pulse(90 + 60 * p, 0.25 + 0.55 * p, 0); } },
  ring: { name: '擦到球門框', hint: '清脆兩下', play: (r) => { r.pulse(55, 0, 0.95, { shape: 'flat' }); r.pulse(55, 0, 0.6, { at: 100, shape: 'flat' }); } },
  boost: { name: '衝刺', hint: '由弱到強', play: (r) => r.pulse(520, 0.25, 0.75, { shape: 'rise', r: 0.4 }) },
  stun: { name: '被撞到失控', hint: '重擊後一直抖', play: (r) => { r.pulse(220, 1, 1, { l: 1, r: 1 }); for (let i = 0; i < 4; i++) r.pulse(90, 0.5 - i * 0.09, 0, { at: 300 + i * 150, shape: 'flat' }); } },
  wash: { name: '被下洗氣流壓住', hint: '細細的顫動', play: (r) => { for (let i = 0; i < 8; i++) r.pulse(50, 0, 0.45, { at: i * 100, shape: 'flat' }); } },
  aim: { name: '對準球門', hint: '越近滴得越快', play: (r) => { [0, 260, 450, 580, 670, 740].forEach((t) => r.pulse(45, 0, 0.5, { at: t, shape: 'flat' })); } },
  goal: { name: '進球！', hint: '三連發加長震', play: (r) => { [0, 130, 260].forEach((t) => r.pulse(80, 0.6, 0.6, { at: t, shape: 'flat' })); r.pulse(600, 1, 0.9, { at: 400, l: 0.8, r: 0.8 }); } },
  lost: { name: '被進球', hint: '低沉一聲', play: (r) => r.pulse(500, 0.45, 0) },
  warn: { name: '快要犯規', hint: '急促警告', play: (r) => { for (let i = 0; i < 5; i++) r.pulse(60, 0.7, 0.3, { at: i * 120, shape: 'flat' }); } },
};
