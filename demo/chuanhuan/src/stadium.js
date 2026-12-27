import { RING } from './sim.js';
// 練習用體育場、從地上升起的球門、場邊裁判
import * as T from 'three';
import { FIELD as F } from './train.js';
export const mesh = (g, m, x = 0, y = 0, z = 0, p) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); if (p) p.add(o); return o; };
const lam = (color, o = {}) => new T.MeshLambertMaterial({ color, ...o });

export function makeStadium(board) {
  const s = new T.Group(), c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), k = 1024 / 84, X = (v) => 512 + v * k;
  g.fillStyle = '#9fb0ac'; g.fillRect(0, 0, 1024, 1024);
  const oval = (r, half) => { g.beginPath(); g.arc(X(0), X(-half), r * k, Math.PI, 0); g.arc(X(0), X(half), r * k, 0, Math.PI); g.closePath(); };
  oval(21, 13); g.fillStyle = '#c9583f'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; for (let i = 0; i < 5; i++) { oval(21 - i * 1.5, 13); g.stroke(); }
  oval(15, 13); g.fillStyle = '#4c9a45'; g.fill(); g.save(); g.clip(); for (let z = -30; z < 30; z += 6) { g.fillStyle = '#57a84f'; g.fillRect(0, X(z), 1024, 3 * k); } g.restore();
  g.fillStyle = '#2f69a6'; g.fillRect(X(-F.hx), X(-F.hz), F.hx * 2 * k, F.hz * k); g.fillStyle = '#b5473c'; g.fillRect(X(-F.hx), 512, F.hx * 2 * k, F.hz * k);
  g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.strokeRect(X(-F.hx), X(-F.hz), F.hx * 2 * k, F.hz * 2 * k); g.beginPath(); g.moveTo(X(-F.hx), 512); g.lineTo(X(F.hx), 512); g.stroke(); g.beginPath(); g.arc(512, 512, F.hx * 0.30 * k, 0, 7); g.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const fl = mesh(new T.PlaneGeometry(84, 84), new T.MeshLambertMaterial({ map: t }), 0, 0, 0, s); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  // 看台：操場形狀的階梯
  const path = (r, n = 64) => { const o = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); o.push([ca * r, sa * r + (sa >= 0 ? 13 : -13)]); } return o; };
  const cA = new T.Color(0xe8ecea), cB = new T.Color(0x2b6f8f), pos = [], col = [], tri = (a, b, d, e, cc) => { for (const p of [a, d, b, b, d, e]) { pos.push(...p); col.push(cc.r, cc.g, cc.b); } };
  for (let i = 0; i < 8; i++) { const r = 24 + i * 1.3, y0 = 0.9 + i * 0.75, y1 = y0 + 0.75, a = path(r), b = path(r + 1.3); for (let j = 0; j < 64; j++) { tri([a[j][0], i ? y0 : 0, a[j][1]], [a[j + 1][0], i ? y0 : 0, a[j + 1][1]], [a[j][0], y1, a[j][1]], [a[j + 1][0], y1, a[j + 1][1]], cA); tri([a[j][0], y1, a[j][1]], [a[j + 1][0], y1, a[j + 1][1]], [b[j][0], y1, b[j][1]], [b[j + 1][0], y1, b[j + 1][1]], cB); } }
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); bg.computeVertexNormals(); mesh(bg, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 0, 0, 0, s);
  // 觀眾
  const N = 760, im = new T.InstancedMesh(new T.CapsuleGeometry(0.27, 0.45, 2, 6), new T.MeshLambertMaterial(), N), m = new T.Matrix4(), cc = new T.Color(), pal = [0xf2efe4, 0xe2705f, 0x5aa5dd, 0xf0c84a, 0x34505a, 0x7cc3a2]; let q = 7; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const row = i % 8, a = rn() * 6.283, r = 24.7 + row * 1.3, sa = Math.sin(a); m.setPosition(Math.cos(a) * r, 0.9 + row * 0.75 + 0.75 + 0.45, sa * r + (sa >= 0 ? 13 : -13)); im.setMatrixAt(i, m); im.setColorAt(i, cc.set(pal[(rn() * 6) | 0])); } s.add(im);
  // 燈塔與大螢幕
  for (const x of [-27, 27]) for (const z of [-33, 33]) { mesh(new T.CylinderGeometry(0.25, 0.4, 17, 8), lam(0xdfe6e6), x, 8.5, z, s); const l = mesh(new T.BoxGeometry(4.4, 2.6, 0.4), lam(0xffffff, { emissive: 0xfff6d8, emissiveIntensity: 0.6 }), x, 17.5, z, s); l.lookAt(0, 4, 0); }
  for (const z of [-1, 1]) { const b = mesh(new T.PlaneGeometry(15, 4.7), board, 0, 11.5, z * 47, s); if (z > 0) b.rotation.y = Math.PI; mesh(new T.BoxGeometry(16, 5.6, 0.6), lam(0x20272b), 0, 11.5, z * 47.5, s); for (const x of [-6, 6]) mesh(new T.CylinderGeometry(0.3, 0.3, 9, 8), lam(0x20272b), x, 4.5, z * 47.6, s); }
  // 飛行範圍：四根桿子和很淡的網線
  const pts = [], L = (...a) => pts.push(...a); for (const x of [-F.hx, F.hx]) { for (let z = -F.hz; z <= F.hz; z += 1.5) L(x, 0, z, x, F.h, z); for (let y = 0; y <= F.h; y += 1) L(x, y, -F.hz, x, y, F.hz); } for (const z of [-F.hz, F.hz]) { for (let x = -F.hx; x <= F.hx; x += 1.6) L(x, 0, z, x, F.h, z); for (let y = 0; y <= F.h; y += 1) L(-F.hx, y, z, F.hx, y, z); }
  const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); s.add(new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16 }))); for (const x of [-F.hx, F.hx]) for (const z of [-F.hz, F.hz]) mesh(new T.CylinderGeometry(0.05, 0.05, F.h, 8), lam(0xffffff), x, F.h / 2, z, s);
  return s;
}

// 一座升降球門：地面艙門＋立柱＋環。up 從 0 到 1。
export function makeLift(g, color) {
  const root = new T.Group(), up = new T.Group(); root.add(up); const m = lam(color, { emissive: color, emissiveIntensity: 0.55, transparent: true });
  const ring = mesh(new T.TorusGeometry(g.inner + RING.tube, RING.tube, 14, 56), m, 0, 0, 0, up); ring.castShadow = true; const h = mesh(new T.CircleGeometry(g.inner, 40), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false }), 0, 0, 0, up);
  const len = 6, pole = mesh(new T.CylinderGeometry(0.07, 0.09, len, 12), lam(0xe9eef0), 0, -g.inner - 2 * RING.tube - len / 2, 0, up); pole.castShadow = true;
  const hatch = mesh(new T.CircleGeometry(0.75, 32), new T.MeshBasicMaterial({ color: 0x15211f }), 0, 0.012, 0, root); hatch.rotation.x = -Math.PI / 2; const rim = mesh(new T.RingGeometry(0.72, 0.92, 32), new T.MeshBasicMaterial({ color: 0xffd23e }), 0, 0.016, 0, root); rim.rotation.x = -Math.PI / 2;
  return { root, up, m, h, set(q) { const e = 1 - (1 - q.up) ** 3; root.position.set(q.x, 0, q.z); root.rotation.y = q.yaw; up.position.y = -(q.inner + 0.4) + (q.y + q.inner + 0.4) * e; } };
}

// 人物：裁判與選手共用。手臂轉軸在肩膀，z 往側邊抬、x 往前抬。
export function makePerson(color, ref) {
  const dark = lam(0x1d262a), skin = lam(0xe3b08a), shirt = lam(color), b = new T.Group(), legs = [-0.1, 0.1].map((x) => { const l = new T.Group(); l.position.set(x, 0.8, 0); mesh(new T.CylinderGeometry(0.075, 0.065, 0.78, 10), dark, 0, -0.38, 0, l); mesh(new T.BoxGeometry(0.11, 0.08, 0.24), lam(0xffffff), 0, -0.75, 0.04, l); b.add(l); return l; }), top = new T.Group(); top.position.y = 0.8; b.add(top);
  const tor = mesh(new T.CapsuleGeometry(0.19, 0.36, 4, 14), shirt, 0, 0.28, 0, top); tor.scale.z = 0.72; tor.castShadow = true; mesh(new T.SphereGeometry(0.15, 18, 14), skin, 0, 0.77, 0, top); const cap = mesh(new T.SphereGeometry(0.158, 18, 8, 0, 6.3, 0, 1.45), ref ? dark : lam(0x3a2a20), 0, 0.79, 0, top); cap.scale.y = 0.9; for (const x of [-0.05, 0.05]) mesh(new T.SphereGeometry(0.018, 8, 6), dark, x, 0.765, 0.143, top); mesh(new T.BoxGeometry(0.06, 0.012, 0.01), lam(0x9c4a3a), 0, 0.71, 0.14, top);
  if (ref) { for (const x of [-0.09, 0.09]) mesh(new T.BoxGeometry(0.05, 0.5, 0.285), dark, x, 0.28, 0, top); mesh(new T.BoxGeometry(0.2, 0.02, 0.14), dark, 0, 0.8, 0.17, top); }
  const arm = (x) => { const a = new T.Group(); a.position.set(x, 0.52, 0); mesh(new T.CapsuleGeometry(0.055, 0.2, 3, 8), shirt, 0, -0.13, 0, a); mesh(new T.CapsuleGeometry(0.042, 0.24, 3, 8), skin, 0, -0.38, 0, a); top.add(a); return a; };
  return { b, top, legs, l: arm(-0.25), r: arm(0.25) };
}
export function makePilot(color) {
  const q = makePerson(color), ctl = mesh(new T.BoxGeometry(0.24, 0.05, 0.15), lam(0x20272b), 0, 0.2, 0.42, q.top); for (const x of [-0.06, 0.06]) mesh(new T.CylinderGeometry(0.01, 0.01, 0.06, 6), lam(0xffd23e), x, 0.05, 0, ctl); let ph = 0;
  return { g: q.b, set(p, dt) { q.b.visible = !!p; if (!p) return; q.b.position.set(p.x, 0, p.z); q.b.rotation.y = p.yaw; ph += dt * 9; const w = p.walk ? Math.sin(ph) * 0.55 : 0; q.legs[0].rotation.x = w; q.legs[1].rotation.x = -w; q.b.position.y = p.walk ? Math.abs(Math.sin(ph)) * 0.03 : 0; q.top.rotation.x = (p.bend || 0) * 1.15; const f = p.carry > 0.5 || p.bend > 0.1 ? -1.15 : p.ctrl ? -1.0 : 0; q.l.rotation.x = f || -w; q.r.rotation.x = f || w; const z = f ? 0.22 : 0; q.l.rotation.z = z; q.r.rotation.z = -z; ctl.visible = !!p.ctrl; } };
}
// 地面裁判。每位計分裁判只握一支旗，主審不用旗。角度自垂直向下起算。
export function makeRef(color = null) {
  const person = makePerson(0xe9f04a, true);
  const g = person.b;
  // 即使關閉高成本的動態陰影，鞋底仍清楚接在場邊地面。
  const shade = mesh(new T.CircleGeometry(0.26, 24),
    new T.MeshBasicMaterial({ color: 0x071627, transparent: true, opacity: 0.46, depthWrite: false }),
    0, -0.016, 0.04, g);
  shade.rotation.x = -Math.PI / 2;
  shade.scale.y = 0.74;
  let flag = null;
  if (color !== null) {
    flag = new T.Group();
    flag.name = 'signalFlag';
    flag.position.y = -0.49;
    person.l.add(flag);
    mesh(new T.CylinderGeometry(0.013, 0.013, 0.68, 8), lam(0xffffff), 0, -0.26, 0, flag);
    const fabric = new T.MeshLambertMaterial({
      color, emissive: color, emissiveIntensity: 0.38, side: T.DoubleSide,
    });
    const cloth = mesh(new T.PlaneGeometry(0.40, 0.30), fabric, -0.20, -0.435, 0, flag);
    cloth.rotation.y = 0.24;
  }
  let angle = 0;
  function signal(degrees) {
    angle = flag && (degrees === 180 || degrees === 90) ? degrees : 0;
    // 兩位面向場內，朝局部 -X 平舉對應得分隊的半場。旗布始終在身體外側。
    person.l.rotation.z = -angle * Math.PI / 180;
    if (flag) flag.rotation.y = angle === 180 ? Math.PI : 0;
  }
  return { g, flag, get angle() { return angle; }, signal, stop: () => signal(0) };
}
