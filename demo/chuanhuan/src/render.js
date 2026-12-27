import * as T from 'three';
import { makeStadium, makeLift, makeRef, makePilot } from './stadium.js';
import { ARENA as A, RING, BALL_R, attackDir, hasGoal, wrap } from './sim.js';
export const COL = [0xff5b4a, 0x37a6ff];
const lerp = (a, b, k) => a + (b - a) * k;

// 直式螢幕的橫向視野很窄。依球機和藍環各自的深度取景，讓學生看得到要往哪裡移。
export function framePortraitGoal(cam, me, cfg) {
  const fov = 68, widthPerMeter = cam.aspect * Math.tan(fov * Math.PI / 360);
  const x = me.x * 0.6, edge = cfg.inner + 2 * cfg.ring.tube;
  const playerDistance = (Math.abs(me.x - x) + BALL_R + 0.08) / widthPerMeter;
  // 平板接近正方形，飛到環後還需要留出垂直空間看到下緣。
  const goalDistance = Math.max(1.65, (Math.abs(x) + edge + 0.1) / widthPerMeter);
  const distance = Math.max(1.28, playerDistance, goalDistance - (me.z + cfg.ring.z));
  cam.position.set(x, me.y + 0.46, me.z + distance);
  cam.lookAt(x, me.y + 0.07, me.z - 0.8);
  return fov;
}

// 一般球門與升降球門的網格都只屬於該座球門，不能套用到共用材質的球場。
function releaseGoal(root) {
  root.removeFromParent();
  const owned = new Set();
  root.traverse(o => {
    if (o.geometry) owned.add(o.geometry);
    if (o.material) for (const m of [o.material].flat()) owned.add(m);
  });
  for (const item of owned) item.dispose();
}

function floorTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#b98549'; g.fillRect(0, 0, 512, 1024);
  // 上半（-z）是藍隊半場，下半是紅隊半場，底線中間深色塊是起飛區
  for (let x = 0; x < 512; x += 16) for (let y = -64; y < 1024; y += 128) { const o = (x / 16) % 2 * 64, l = (x * 7 + y * 3) % 23, h = y + o; for (const [a, b, c] of [[h, Math.min(h + 127, 511), '209 58%'], [Math.max(h, 512), h + 127, '6 52%']]) if (b > a) { g.fillStyle = `hsl(${c} ${37 + l * 0.22}%)`; g.fillRect(x, a, 15, b - a); } }
  for (const [y, c] of [[8, '#1c4674'], [1016 - 100, '#84301f']]) { g.fillStyle = c; g.fillRect(256 - 135, y, 270, 100); }
  const L = (col, w) => { g.strokeStyle = col; g.lineWidth = w; };
  L('#fff', 7); g.strokeRect(4, 4, 504, 1016); g.beginPath(); g.moveTo(0, 512); g.lineTo(512, 512); g.stroke(); g.beginPath(); g.arc(256, 512, 74, 0, 7); g.stroke(); L('#fff', 4); for (const y of [8, 916]) g.strokeRect(121, y, 270, 100);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); }

function cageGeo() {   // 足球烯風格的球籠：把二十面體的邊做成細管，合成一個幾何
  const ico = new T.IcosahedronGeometry(BALL_R * 0.98, 1), p = ico.attributes.position, seen = new Set(), pos = [], nor = [], idx = [];
  const v = (i) => new T.Vector3().fromBufferAttribute(p, i), key = (a) => a.toArray().map((n) => n.toFixed(3)).join();
  const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), cyl = new T.CylinderGeometry(BALL_R * 0.02, BALL_R * 0.02, 1, 5, 1, true);
  for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const A1 = v(i + a), B1 = v(i + b), k = [key(A1), key(B1)].sort().join('|'); if (seen.has(k)) continue; seen.add(k);
    const d = B1.clone().sub(A1); q.setFromUnitVectors(up, d.clone().normalize()); m.compose(A1.clone().add(B1).multiplyScalar(0.5), q, new T.Vector3(1, d.length(), 1));
    const g = cyl.clone().applyMatrix4(m), off = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const n of g.index.array) idx.push(n + off);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

export class View {
  constructor(el, set) {
    this.set = set; this.el = el; const r = (this.r = new T.WebGLRenderer({ antialias: set.gfx !== 'low', powerPreference: 'high-performance' })); el.appendChild(r.domElement);
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    this.s = new T.Scene(); this.s.background = new T.Color(0x0d1b24); this.s.fog = new T.Fog(0x0d1b24, 16, 42); this.cam = new T.PerspectiveCamera(66, 1, 0.05, 80); this.cam.position.set(9, 5, 0);
    this.lifts = new Map(); this.stadOn = false;
    this.look = new T.Vector3(0, 2.5, 0); this.shake = 0; this.fov = 66; this.mode = 'chase'; this.cy = 0; this.ringF = [0, 0]; this.clock = 0; this.slow = 0; this.q = 1; this.dirT = 0; this.dir = 0;
    this.build(); this.resize(); addEventListener('resize', () => this.resize());
  }
  build() {
    const s = this.s, add = (g, m, x = 0, y = 0, z = 0, p = s) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
    s.add(new T.HemisphereLight(0xcfe8ff, 0x6b4a2a, 1.5)); const sun = (this.sun = new T.DirectionalLight(0xfff1dc, 2.4)); sun.position.set(3, 12, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 22 }); sun.shadow.bias = -0.002; s.add(sun);
    const fl = this.courtFloor = add(new T.PlaneGeometry(A.hx * 2, A.hz * 2), new T.MeshLambertMaterial({ map: floorTex() })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
    const out = add(new T.PlaneGeometry(60, 60), new T.MeshLambertMaterial({ color: 0x24414b }), 0, -0.02); out.rotation.x = -Math.PI / 2;
    // 護網和場地單獨縮放，保持球機、球門、裁判的實際尺寸。
    const cageStart = s.children.length;
    const pts = [], step = 0.5, X = A.hx, Z = A.hz, H = A.h, L = (...a) => pts.push(...a);
    for (const x of [-X, X]) { for (let z = -Z; z <= Z; z += step) L(x, 0, z, x, H, z); for (let y = 0; y <= H; y += step) L(x, y, -Z, x, y, Z); }
    for (const z of [-Z, Z]) { for (let x = -X; x <= X; x += step) L(x, 0, z, x, H, z); for (let y = 0; y <= H; y += step) L(-X, y, z, X, y, z); }
    for (let x = -X; x <= X; x += 1) L(x, H, -Z, x, H, Z); for (let z = -Z; z <= Z; z += 1) L(-X, H, z, X, H, z);
    const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); s.add(new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xbfe0e8, transparent: true, opacity: 0.13 })));
    const pm = new T.MeshLambertMaterial({ color: 0xe9eef0 }); for (const x of [-X, X]) for (const z of [-Z, 0, Z]) add(new T.CylinderGeometry(0.03, 0.03, H, 8), pm, x, H / 2, z);
    for (const x of [-X, X]) { const b = add(new T.CylinderGeometry(0.05, 0.05, Z * 2, 8), pm, x, H, 0); b.rotation.x = Math.PI / 2; } for (const z of [-Z, Z]) { const b = add(new T.CylinderGeometry(0.05, 0.05, X * 2, 8), pm, 0, H, z); b.rotation.z = Math.PI / 2; }
    this.fence = new T.Group();
    for (const part of s.children.slice(cageStart)) this.fence.add(part);
    s.add(this.fence);
    // 體育館牆面：讓人飛到哪裡都分得出方向，紅隊那頭偏紅、藍隊那頭偏藍
    const wall = (w, h, col, x, z, ry) => { const o = add(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ color: col }), x, h / 2 - 0.02, z); o.rotation.y = ry; };
    wall(26, 9, 0x4f7f8f, 0, -13, 0); wall(26, 9, 0x8f6258, 0, 13, Math.PI); wall(26, 9, 0x3a6169, -13, 0, Math.PI / 2); wall(26, 9, 0x3a6169, 13, 0, -Math.PI / 2);
    for (const [z, col, ry] of [[-12.95, 0x37a6ff, 0], [12.95, 0xff5b4a, Math.PI]]) for (const y of [2.2, 2.7]) { const o = add(new T.PlaneGeometry(26, 0.28), new T.MeshLambertMaterial({ color: col }), 0, y, z); o.rotation.y = ry; }
    // 看台與觀眾
    const seatingStart = s.children.length;
    const stand = new T.MeshLambertMaterial({ color: 0x2f5a62 }); for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) add(new T.BoxGeometry(1, 0.5 * (i + 1), 15), stand, sx * (6 + i), 0.25 * (i + 1), 0);
    const N = 232, ppl = (this.ppl = new T.InstancedMesh(new T.CapsuleGeometry(0.15, 0.3, 3, 8), new T.MeshLambertMaterial(), N)); this.pp = []; const c = new T.Color(), m = new T.Matrix4();
    for (let i = 0; i < N; i++) { const sx = i % 2 ? 1 : -1, row = (i >> 1) % 4, col = i >> 3; const p = [sx * (6 + row), 0.5 * (row + 1) + 0.3, -7 + col * 0.5 + (row % 2) * 0.2]; this.pp.push(p); m.setPosition(...p); ppl.setMatrixAt(i, m); const h = Math.abs(p[2]) < 1.2 ? 0xf3e2b3 : p[2] > 0 ? 0xe2705f : 0x5aa5dd; ppl.setColorAt(i, c.set(h).offsetHSL((Math.sin(i * 9) * 0.03), 0, Math.sin(i * 5) * 0.09)); } s.add(ppl);
    this.seating = new T.Group();
    for (const part of s.children.slice(seatingStart)) this.seating.add(part);
    s.add(this.seating);
    this.arena = new T.Group(); [...s.children].forEach((o) => { if (!o.isLight) this.arena.add(o); }); s.add(this.arena);
    // +z 端看藍隊得分，-z 端看紅隊得分。中線主審不拿旗。
    this.refs = [1, -1, -1].map((side, i) => {
      const r = makeRef(i < 2 ? COL[1 - i] : null);
      r.g.rotation.y = -side * Math.PI / 2;
      this.arena.add(r.g);
      return r;
    });
    this.fref = makeRef(); this.fref.g.visible = false; s.add(this.fref.g);
    // 球門
    this.rings = []; this.glow = glowTex();
    // 球機
    const cage = cageGeo(), arm = new T.BoxGeometry(0.009, 0.008, 0.115), body = new T.BoxGeometry(0.038, 0.023, 0.055), prop = new T.CircleGeometry(0.029, 20), dark = new T.MeshLambertMaterial({ color: 0x20272b }), bandG = new T.TorusGeometry(BALL_R * 0.93, BALL_R * 0.07, 8, 40), nose = new T.BoxGeometry(0.025, 0.01, 0.015), led = new T.SphereGeometry(0.008, 8, 6);
    const disc = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.33, side: T.DoubleSide, depthWrite: false });
    this.drones = [0, 1, 2, 3, 4, 5].map((i) => {
      const discs = [], t = i < 3 ? 0 : 1, g = new T.Group(), tilt = new T.Group(); g.add(tilt); tilt.rotation.order = 'YXZ'; const cm = new T.MeshLambertMaterial({ color: COL[t], emissive: COL[t], emissiveIntensity: 0.45 });
      const cg = add(cage, cm, 0, 0, 0, tilt); cg.castShadow = true; add(body, new T.MeshLambertMaterial({ color: COL[t] }), 0, 0, 0, tilt).castShadow = true; for (const a of [1, -1]) add(arm, dark, 0, 0, 0, tilt).rotation.y = a * Math.PI / 4;
      for (const x of [-1, 1]) for (const z of [-1, 1]) { const d = add(prop, disc, x * 0.041, 0.011, z * 0.041, tilt); d.rotation.x = -Math.PI / 2; discs.push(d); add(led, new T.MeshBasicMaterial({ color: z < 0 ? 0xffffff : 0xff3322 }), x * 0.041, -0.006, z * 0.041, tilt); }
      add(nose, new T.MeshBasicMaterial({ color: 0xffffff }), 0, 0.005, -0.031, tilt); const band = i % 3 ? null : add(bandG, new T.MeshBasicMaterial({ color: COL[1 - t] }), 0, 0, 0, tilt); if (band) band.rotation.x = Math.PI / 2;
      const gl = new T.Sprite(new T.SpriteMaterial({ map: this.glow, color: COL[t], transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending })); gl.scale.setScalar(BALL_R * 3.75); g.add(gl);
      const nm = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false })); nm.position.y = 0.22; nm.scale.set(0.56, 0.14, 1); g.add(nm);
      const drop = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, -1, 0)]), new T.LineBasicMaterial({ color: COL[t], transparent: true, opacity: 0.5 })); s.add(drop);
      const dot = add(new T.RingGeometry(BALL_R * 0.6, BALL_R, 24), new T.MeshBasicMaterial({ color: COL[t], transparent: true, opacity: 0.75, depthWrite: false })); dot.rotation.x = -Math.PI / 2; s.add(g); return { g, tilt, cm, gl, nm, drop, dot, discs, band, label: '' };
    });
    // 火花
    const P = (this.P = { n: 420, i: 0, pos: new Float32Array(1260).fill(-99), col: new Float32Array(1260), v: new Float32Array(1260), life: new Float32Array(420) }); const pg = (this.pg = new T.BufferGeometry()); pg.setAttribute('position', new T.BufferAttribute(P.pos, 3)); pg.setAttribute('color', new T.BufferAttribute(P.col, 3));
    const pts2 = new T.Points(pg, new T.PointsMaterial({ size: 0.09, map: this.glow, vertexColors: true, transparent: true, depthWrite: false })); pts2.frustumCulled = false; s.add(pts2);
    // 計分板
    this.sb = document.createElement('canvas'); this.sb.width = 512; this.sb.height = 160; this.sbt = new T.CanvasTexture(this.sb); this.sbt.colorSpace = T.SRGBColorSpace; const bm = new T.MeshBasicMaterial({ map: this.sbt, toneMapped: false });
    this.boardGroup = new T.Group(); this.arena.add(this.boardGroup);
    this.bm = bm; for (const z of [-1, 1]) { const b = add(new T.PlaneGeometry(3.2, 1), bm, 0, 7, z * (Z + 5.8), this.boardGroup); if (z > 0) b.rotation.y = Math.PI; add(new T.BoxGeometry(3.4, 1.18, 0.1), dark, 0, 7, z * (Z + 5.87), this.boardGroup); }
  }
  // 切換場地：比賽用體育館，練習用體育場
  world(S) {
    const st = !!S.cfg.stad; if (st !== this.stadOn) {
      this.stadOn = st; if (st && !this.stad) this.s.add((this.stad = makeStadium(this.bm))); if (this.stad) this.stad.visible = st; this.arena.visible = !st; this.fref.g.visible = st && this.set.ref;
      const c = st ? 0xa9d4ea : 0x0d1b24; this.s.background.set(c); this.s.fog.color.set(c); const o = this.sun.shadow.camera, q = st ? 17 : 9; Object.assign(o, { left: -q, right: q, top: q, bottom: -q, far: st ? 34 : 22 }); o.updateProjectionMatrix(); this.sun.position.set(...(st ? [7, 18, 9] : [3, 12, 4])); this.snapCam = 1;
    }
    const flagDemo = S.brief && S.cam.flagDemo;
    this.rings.forEach((r, team) => { r.g.visible = !st && !flagDemo && hasGoal(S.cfg, team); });
    const live = st ? S.cfg.rings : [];
    for (const [g, l] of this.lifts) if (!live.includes(g)) { releaseGoal(l.root); this.lifts.delete(g); }
    for (const g of live) { let l = this.lifts.get(g); if (!l) { l = makeLift(g, COL[g.team]); this.lifts.set(g, l); this.s.add(l.root); if (!g.ref) { g.ref = 1; const c = Math.cos(g.yaw), q = Math.sin(g.yaw), k = g.x * c - g.z * q > 0 ? -1 : 1, e = g.inner + 1.5; this.fref.g.position.set(g.x + c * e * k, 0, g.z - q * e * k); this.fref.g.rotation.y = g.yaw + (g.team === 0 ? Math.PI : 0); } } l.set(g); if (g.up < 1 && !g.down && Math.random() < 0.5) this.burst(g.x + Math.random() - 0.5, 0.05, g.z + Math.random() - 0.5, 1, 0xe9dfc0, 0.8, 1); }
    this.fence.visible = this.seating.visible = !S.cfg.openField && !flagDemo;
    this.boardGroup.visible = !S.learn && !S.cfg.manual && !flagDemo;
    this.refs.forEach((r, i) => {
      r.g.visible = !S.cfg.openField && (this.set.ref || !!S.brief) &&
        (!S.learn || (S.opt.lv === 3 && i === 1)) && (!flagDemo || i === 1);
      r.signal((S.brief ? S.flags : S.meta?.flags)?.[1 - i]?.angle);
      if (r.flag) r.flag.visible = S.opt.mode !== 'attack';
    });
    if (S.brief && !this.pil) this.pil = [0, 1, 2, 3, 4, 5].map((i) => { const p = makePilot(COL[i < 3 ? 0 : 1]); this.arena.add(p.g); return p; }); if (this.pil) this.pil.forEach((p, i) => p.set(S.brief ? S.p[i] : null, this.dt));
    if (st) this.fref.g.visible = this.set.ref;
  }
  setRings(inner, ring = RING, field = A) {
    if (this.inner === inner && this.ring === ring && this.field === field) return;
    this.inner = inner;
    this.ring = ring;
    this.field = field;
    this.courtFloor.scale.set(field.hx / A.hx, field.hz / A.hz, 1);
    this.fence.scale.set(field.hx / A.hx, field.h / A.h, field.hz / A.hz);
    this.refs.forEach(({ g }, i) => {
      g.position.x = (i === 0 ? 1 : -1) * (field.hx + 0.85);
      g.position.z = i === 2 ? 0 : (i ? -1 : 1) * ring.z;
    });
    this.snapCam = 1;
    this.rings.forEach(r => releaseGoal(r.g));
    this.rings = [0, 1].map((t) => { const g = new T.Group(), z = -attackDir(t) * ring.z, m = new T.MeshLambertMaterial({ color: COL[t], emissive: COL[t], emissiveIntensity: 0.7, transparent: true }); const r = new T.Mesh(new T.TorusGeometry(inner + ring.tube, ring.tube, 14, 56), m); r.castShadow = true; g.add(r);
      const h = new T.Mesh(new T.CircleGeometry(inner, 40), new T.MeshBasicMaterial({ color: COL[t], transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false })); g.add(h); for (const sign of [-1, 1]) { const x = sign * (inner + ring.tube) * 0.52;
        const top = Math.sqrt((inner + ring.tube) ** 2 - x ** 2);
        const len = field.h - ring.y - top; const w = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, len, 5), new T.MeshLambertMaterial({ color: 0xffffff })); w.position.set(x, top + len / 2, 0); g.add(w); }
      g.position.set(0, ring.y, z); this.s.add(g); return { g, m, h }; });
  }
  label(i, txt, star, me) {
    const k = txt + star + me; const D = this.drones[i]; if (D.label === k) return; D.label = k; const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '700 32px "Microsoft JhengHei","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const s = (star ? '★ ' : '') + txt, w = Math.min(250, g.measureText(s).width + 26); g.fillStyle = me ? '#ffd23e' : 'rgba(9,20,27,.78)'; g.beginPath(); g.roundRect(128 - w / 2, 10, w, 44, 10); g.fill(); g.fillStyle = me ? '#16242c' : i < 3 ? '#ffb1a6' : '#a9d9ff'; g.fillText(s, 128, 34, 240); D.nm.material.map?.dispose(); D.nm.material.map = new T.CanvasTexture(c); D.nm.material.map.colorSpace = T.SRGBColorSpace; D.nm.material.needsUpdate = true;
  }
  board(a, b, time) { const k = a + '|' + b + '|' + time; if (k === this.bk) return; this.bk = k; const g = this.sb.getContext('2d'); g.fillStyle = '#0a1419'; g.fillRect(0, 0, 512, 160); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 110px "Arial Narrow",Arial,sans-serif'; g.fillStyle = '#ff6d5d'; g.fillText(a, 90, 86); g.fillStyle = '#4bb0ff'; g.fillText(b, 422, 86); g.font = '700 62px Arial,sans-serif'; g.fillStyle = '#ffd23e'; g.fillText(time, 256, 86); this.sbt.needsUpdate = true; }
  burst(x, y, z, n, col, sp = 3, up = 0) { const P = this.P, c = new T.Color(); for (let k = 0; k < n; k++) { const i = P.i = (P.i + 1) % P.n, a = Math.random() * 6.28, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), v = sp * (0.4 + Math.random() * 0.8); P.pos.set([x, y, z], i * 3); P.v.set([r * Math.cos(a) * v, u * v + up, r * Math.sin(a) * v], i * 3); P.life[i] = 0.5 + Math.random() * (up ? 1.4 : 0.4); c.set(Array.isArray(col) ? col[k % col.length] : col); P.col.set([c.r, c.g, c.b], i * 3); } }
  flash(team) { this.ringF[team] = 1; this.cheer = 1; }
  resize() { const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight; const q = { low: 0.75, mid: 1, high: Math.min(devicePixelRatio || 1, 2) }[this.set.gfx] || Math.min(devicePixelRatio || 1, 1.5); this.r.setPixelRatio(q * this.q); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const sh = this.set.gfx !== 'low' && this.q > 0.7; if (this.sun.castShadow !== sh) this.sun.castShadow = sh; }
  frame(S, dt) {
    this.clock += dt; this.dt = dt;
    // 罰球時，停在地面上的四台改用轉播鏡頭，結束後恢復飛手原本的視角。
    const player = S.me(), defending = S.opt.mode === 'def' || (S.learn && S.opt.lv === 4);
    const V = S.view, me = player?.off ? null : player, cam = this.cam, W = S.cfg.A || A, ring = S.cfg.ring || RING;
    if (!S.cfg.stad) this.setRings(S.cfg.inner, ring, W); this.world(S); this.s.fog.near = S.brief ? 26 : S.cfg.stad ? 45 : me ? 14 : 26; this.s.fog.far = S.brief ? 60 : S.cfg.stad ? 130 : me ? 40 : 60;
    // 自動降畫質：連續掉格就降解析度
    if (this.set.gfx === 'auto' && dt > 0.028 && dt < 0.2) { if (++this.slow > 70 && this.q > 0.5) { this.q -= 0.2; this.slow = 0; this.resize(); } } else this.slow = Math.max(0, this.slow - 0.3);
    for (const d of V) { const o = this.drones[d.id], vis = !d.bench; o.g.visible = vis; o.drop.visible = o.dot.visible = vis; if (!vis) continue; const wob = d.stun > 0 ? Math.sin(this.clock * 38) * 0.35 * Math.min(1, d.stun * 2) : 0; o.g.position.set(d.x, d.y, d.z); o.tilt.rotation.set(-d.pit + wob, d.yaw, -d.rol + wob * 0.7); o.cm.emissiveIntensity = d.stun > 0 ? (Math.sin(this.clock * 50) > 0 ? 0.9 : 0.05) : d.armed ? 0.5 : 0.08; o.gl.material.opacity = d.bt > 0 ? 0.95 : d.armed ? 0.4 : 0.1; o.gl.scale.setScalar(d.bt > 0 ? BALL_R * 6 : BALL_R * 3.75); if (o.isOff !== !!d.off) { o.isOff = !!d.off; o.discs.forEach((x) => { x.visible = !d.off; }); } if (d.off) { o.gl.material.opacity = 0; o.cm.emissiveIntensity = 0.12; } if (o.band) o.band.visible = S.opt.mode === 'standard'; o.drop.position.copy(o.g.position); o.drop.scale.y = Math.max(0.01, d.y - 0.02); o.dot.position.set(d.x, 0.015, d.z);
      if (d.bt > 0 && Math.random() < 0.7) this.burst(d.x, d.y, d.z, 1, 0xffd58a, 0.5); }
    for (const [g, l] of this.lifts) { const q = me && this.mode === 'chase' ? Math.hypot(cam.position.x - g.x, cam.position.y - g.y, cam.position.z - g.z) : 9, own1 = me && this.mode === 'pilot' && defending; l.m.opacity = lerp(l.m.opacity, q < 1.7 ? 0.25 : own1 ? 0.55 : 1, 0.15); l.m.emissiveIntensity = 0.45 + 0.25 * Math.sin(this.clock * 3); }
    this.rings.forEach((r, t) => { this.ringF[t] = Math.max(0, this.ringF[t] - dt * 0.7); const f = this.ringF[t], b = f > 0 ? Math.abs(Math.sin(this.clock * 16)) * f : 0; r.m.emissiveIntensity = 0.65 + 2 * b; const near = me && this.mode === 'chase' ? Math.hypot(cam.position.x, cam.position.y - ring.y, cam.position.z - r.g.position.z) : 9;
      // 小場在己方球門後起飛，跟隨視角先淡化自家門框，保留對方球門的視線。
      const start = S.cfg.small && !S.learn && me && t === me.team && this.mode === 'chase'
        && attackDir(t) * me.z <= -ring.z + 0.8;
      const through = near < 1.9 && (me.z - r.g.position.z) * (cam.position.z - r.g.position.z) < 0.3;
      r.m.opacity = S.learn && defending ? 0.2 : start ? 0.25 : lerp(r.m.opacity, through ? 0.22 : 1, 0.15);
      r.h.material.opacity = start ? 0.03 : 0.1 + 0.5 * b;
    });
    const P = this.P; for (let i = 0; i < P.n; i++) { if (P.life[i] <= 0) continue; P.life[i] -= dt; const j = i * 3; P.v[j + 1] -= 5 * dt; for (let k = 0; k < 3; k++) P.pos[j + k] += P.v[j + k] * dt; if (P.life[i] <= 0) P.pos[j + 1] = -99; } this.pg.attributes.position.needsUpdate = true; this.pg.attributes.color.needsUpdate = true;
    this.cheer = Math.max(0, (this.cheer || 0) - dt * 0.35); if (this.cheer > 0) { const m = new T.Matrix4(); this.pp.forEach((p, i) => { m.setPosition(p[0], p[1] + Math.abs(Math.sin(this.clock * 9 + i)) * 0.22 * this.cheer, p[2]); this.ppl.setMatrixAt(i, m); }); this.ppl.instanceMatrix.needsUpdate = true; }
    // 鏡頭
    let fov = 66; const own = me ? -attackDir(me.team) : 1; this.drones.forEach((o, i) => { o.g.visible = o.g.visible && !(me && this.mode === 'fpv' && i === me.id); o.nm.visible = !S.learn && !S.cfg.manual && !(me && i === me.id && !/pilot|side/.test(this.mode)); });
    let vo = 0;
    if (S.brief) {
      const c = S.cam, k = S.camCut ? 1 : 1 - Math.exp(-dt * 2.6);
      S.camCut = false;
      cam.position.lerp(new T.Vector3(...c.pos), k);
      this.look.lerp(new T.Vector3(...c.look), k);
      cam.lookAt(this.look);
      fov = c.fov;
      vo = 0.19;
      if (c.flagDemo) {
        const { top = 0.14, bottom = 0.59 } = S.viewport || {};
        const distance = cam.position.distanceTo(this.look);
        const height = Math.max(2.78 / Math.max(0.1, bottom - top), 2.28 / cam.aspect);
        fov = 360 / Math.PI * Math.atan(height / (2 * distance));
        vo = (1 - top - bottom) / 2;
      }
      if (k === 1 || c.flagDemo) this.fov = fov;
    }
    else if (S.cfg.manual && me && this.mode === 'side') {
      // 手動油門用固定高度的側視鏡頭，讓地板留在畫面中，推桿時看得出升降。
      const dist = 2.75 / Math.min(1, Math.max(0.66, cam.aspect));
      cam.position.set(me.x + dist * 0.85, 1.48, me.z + dist * 0.53);
      cam.lookAt(me.x, 1.34, me.z);
      this.fov = fov = 64;
      this.snapCam = 1;
    }
    else if (S.learn && me && S.opt.lv === 0) {
      // 固定鏡頭，真的看得出上升與停穩。沿場內斜角拍，避開裁判與白色網柱。
      cam.position.set(1.35, 1.28, me.z + 1.95);
      cam.lookAt(0, 1.14, me.z);
      this.fov = fov = 61;
      this.snapCam = 1;
    }
    else if (S.learn && me && (S.opt.lv === 1 || S.opt.lv === 3 && S.meta.lesson.stage)) {
      // 前推朝畫面上方，後退朝下。直立螢幕也同時看得到球機和中線。
      // 正上方看中線，空中圓點和地上的白線才會重合。把球機留在畫面中段。
      const home = S.opt.lv === 3, middle = home ? me.z * 0.5 : 0;
      const extra = Math.max(0, Math.abs(me.z) - (home ? 1.9 : 1.5));
      cam.position.set(0, me.y + (home ? 3.4 : 3.95) + extra * 1.5, middle);
      cam.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
      fov = 56;
      this.fov = fov;
      this.snapCam = 1;
    }
    else if (S.learn && me && S.opt.lv === 2 && cam.aspect < 1) {
      this.fov = fov = framePortraitGoal(cam, me, S.cfg);
      this.snapCam = 1;
    }
    else if (S.learn && defending && me) {
      // 守門練習看向球門前方。就算往場邊飛，直立手機也能同時看見球機和攔截點。
      const x = 0, target = S.cfg.rings[0].z - 0.8;
      const distance = Math.max(2.2, (Math.abs(me.x) + 0.26) / (0.55 * cam.aspect));
      cam.position.set(x, 2.05, target + distance);
      cam.lookAt(x, 1.54, target - 0.85);
      this.fov = fov = 62;
      this.snapCam = 1;
    }
    else if (me) {
      if (this.last !== me.id + this.mode) { this.last = me.id + this.mode; this.cy = me.yaw; this.snapCam = 1; }
      if (this.mode === 'fpv') { const c = Math.cos(me.yaw), s = Math.sin(me.yaw); cam.position.set(me.x - s * 0.1, me.y + 0.05, me.z - c * 0.1); cam.rotation.set(-me.pit * 0.75 + 0.06, me.yaw, -me.rol * 0.75, 'YXZ'); fov = 88; }
      else if (this.mode === 'pilot' || this.mode === 'side') { // 定點：人站著不動，只轉頭看球機；飛遠了會自動拉近
        const def = S.cfg.stad && S.opt.mode === 'def', pos = this.mode === 'side' ? (S.cfg.stad ? [W.hx + 3.5, 4.2, def ? 1.5 : me.z * 0.35] : [W.hx + 2.1, 3.6, own * 0.9]) : def ? [0, 2.48, W.hz + 0.25] : [me.x * 0.25, S.cfg.stad ? 2.3 : 1.7, own * (W.hz + (S.cfg.stad ? 1.5 : 1.35))], k = this.snapCam ? 1 : 1 - Math.exp(-dt * 4);
        cam.position.set(lerp(cam.position.x, pos[0], k), lerp(cam.position.y, pos[1], k), lerp(cam.position.z, pos[2], k)); const front = def && this.mode === 'pilot'; this.look.lerp(front ? new T.Vector3(me.x * 0.3, ring.y + (me.y - ring.y) * 0.2, 0.4) : new T.Vector3(me.x * 0.85, lerp(me.y, ring.y, 0.3), me.z), this.snapCam ? 1 : 1 - Math.exp(-dt * 7)); cam.lookAt(this.look);
        const dist = Math.hypot(me.x - cam.position.x, me.y - cam.position.y, me.z - cam.position.z); fov = front ? 62 : Math.max(this.mode === 'side' ? 42 : 24, Math.min(58, 2 * Math.atan(1.8 / dist) * 57.3)); }
      else { this.cy = wrap(this.cy + wrap(me.yaw - this.cy) * (this.snapCam ? 1 : 1 - Math.exp(-dt * 7))); const s = Math.sin(this.cy), c = Math.cos(this.cy), D = 1.05; const px = me.x + s * D, py = Math.min(W.h - 0.1, me.y + 0.39), pz = me.z + c * D, k = this.snapCam ? 1 : 1 - Math.exp(-dt * 13); cam.position.set(lerp(cam.position.x, px, k), lerp(cam.position.y, py, k), lerp(cam.position.z, pz, k)); cam.lookAt(me.x - s * 1.0, me.y + 0.11, me.z - c * 1.0); fov = me.bt > 0 ? 80 : S.cfg.small && cam.aspect >= 1 ? 59 : 68; }
      this.snapCam = 0;
    } else { // 觀戰：轉播鏡頭跟著最接近球門的人
      this.last = ''; this.dirT -= dt; if (this.dirT <= 0) { this.dirT = 7; this.dir = (this.dir + 1) % 3; } let f = V[0], best = 99; for (const d of V) { if (d.bench || d.off) continue; const g = Math.abs(Math.abs(d.z) - ring.z) + (d.armed ? 0 : 4) + (d.id === this.fol ? -1 : 0); if (g < best) { best = g; f = d; } } this.fol = f.id; const side = this.side || 1;
      const spot = this.dir === 1 ? [side * 4.4, 3.8, f.z * 0.5 + 1.5] : this.dir === 2 ? [side * 3.65, 2.2, f.z * 0.85] : [side * 5.2, 3.4, Math.sin(this.clock * 0.12) * 2.4], k = 1 - Math.exp(-dt * 1.3); cam.position.lerp(new T.Vector3(...spot), k); this.look.lerp(new T.Vector3(f.x * 0.4, 0.8 + f.y * 0.4, f.z * 0.65), 1 - Math.exp(-dt * 2)); cam.lookAt(this.look); fov = 60; }
    this.shake = Math.max(0, this.shake - dt * 2.6); if (this.shake > 0 && this.set.shake) { const a = this.shake * this.shake * 0.05; cam.position.x += (Math.random() - 0.5) * a * 2; cam.position.y += (Math.random() - 0.5) * a * 2; cam.rotation.z += (Math.random() - 0.5) * a; }
    this.fov = lerp(this.fov, fov, 1 - Math.exp(-dt * 8)); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    if (S.learn && me && (S.opt.lv <= 1 || S.opt.lv === 3 && S.meta.lesson.stage)) {
      // 飛過頭或剛切到回場俯視時，讓整顆球留在提示卡下方。
      // 先用未偏移的鏡頭計算，避免沿用上一幀的補償量而來回跳動。
      if (this.vo) cam.clearViewOffset();
      cam.updateMatrixWorld();
      const h = this.el.clientHeight;
      const point = new T.Vector3(me.x, me.y, me.z).applyMatrix4(cam.matrixWorldInverse);
      const radius = Math.max(16, h * BALL_R / (-2 * point.z * Math.tan(cam.fov * Math.PI / 360)) + 5);
      const top = h * (1 - point.applyMatrix4(cam.projectionMatrix).y) / 2 - radius;
      const reserved = document.getElementById('missionCoach').getBoundingClientRect().bottom + 5;
      vo = Math.min(0, (top - reserved) / h);
    }
    if (vo || this.vo) { const w = this.el.clientWidth, h = this.el.clientHeight; vo ? cam.setViewOffset(w, h, 0, h * vo, w, h) : cam.clearViewOffset(); this.vo = vo; }
    this.r.render(this.s, cam);
  }
  project(x, y, z) { const v = new T.Vector3(x, y, z).applyMatrix4(this.cam.matrixWorldInverse), behind = v.z > 0; const p = v.applyMatrix4(this.cam.projectionMatrix); return { x: behind ? -p.x : p.x, y: behind ? -p.y : p.y, behind }; }
}
