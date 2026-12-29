const $ = (id) => document.getElementById(id);
const campus = buildCampus(),
  scene = campus.scene;
const camera = new T.PerspectiveCamera(62, 1, 0.045, 870);
let renderer;
try {
  renderer = new T.WebGLRenderer({
    canvas: $("world"),
    antialias: devicePixelRatio < 1.4,
    powerPreference: "high-performance",
  });
} catch (e) {
  $("copy").textContent =
    "這個瀏覽器無法開啟 WebGL。請用開啟硬體加速的 Chrome、Edge 或 Safari 開啟試玩連結。";
  throw e;
}
renderer.localClippingEnabled = true;
scene.children.forEach((o) => {
  if (o.isLight) o.intensity *= 0.76;
});
const mat = (c) => new T.MeshLambertMaterial({ color: c });
function solid(parent, shape, c, x, y, z) {
  const mesh = new T.Mesh(shape, mat(c));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function box(group, c, x, y, z, w, h, d) {
  return solid(group, new T.BoxGeometry(w, h, d), c, x, y, z);
}
function station(site) {
  const g = new T.Group();
  scene.add(g);
  g.position.set(site.x, site.base, site.z);
  const ring = new T.Mesh(
    new T.RingGeometry(0.98, 1.17, 64),
    new T.MeshBasicMaterial({ color: site.color, side: T.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.055;
  ring.userData.groundMark = true;
  g.add(ring);
  if (site !== sites.G) {
    box(g, site.color, 0, 0.43, 0, 1.19, 0.78, 0.85);
    box(g, 0xffefc5, 0, 0.86, 0, 1.31, 0.11, 0.96);
    if (site.role === "shop") {
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          solid(
            g,
            new T.CylinderGeometry(0.14, 0.14, 0.1, 16),
            0x1d353c,
            i * 0.49,
            0.15,
            j * 0.45,
          ).rotation.x = Math.PI / 2;
      for (let i = 0; i < 7; i++)
        box(g, i % 2 ? 0xf9d08b : 0xfff8df, -0.6, 0.66, (i - 3) * 0.118, 0.02, 0.23, 0.115);
    }
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = site.color;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "white";
    ctx.font = "900 94px sans-serif";
    ctx.fillText("G", 27, 99);
    const sign = new T.Mesh(
      new T.PlaneGeometry(1.22, 1.22),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas) }),
    );
    sign.rotation.x = -Math.PI / 2;
    sign.position.y = 0.045;
    sign.userData.groundMark = true;
    g.add(sign);
  }
  return g;
}
for (const site of Object.values(sites)) if (site.role !== "start") station(site);
const schoolHit = campusCollider(scene);
const district = buildDistrict(scene);
const prepareScene = flightDetail(scene);
const delivery = new Delivery((p, r = 0.2) => {
  if (p.x >= -70 && p.x <= 50 && p.z >= -60 && p.z <= 126 && schoolHit(p, r)) return true;
  return district.hit(p, r);
});
const pad = new T.Group();
scene.add(pad);
Island.launchPad(pad, false);
pad.scale.set(2, 1, 2);
pad.rotation.y = Math.PI / 2;
pad.position.set(sites.H.x - 2 * Island.PAD.z, 0, sites.H.z);
const drone = Island.makeDrone(scene);
drone.root.scale.setScalar(1.85);
const shadow = solid(scene, new T.CircleGeometry(0.32, 32), 0x122627, 0, 0.075, 0);
shadow.rotation.x = -Math.PI / 2;
shadow.material.transparent = true;
shadow.material.opacity = 0.37;
const sky = makeHorizon(scene);
const meal = makeCargo(scene),
  parcel = meal.group;
const landingCue = makeLandingCue(scene);
const cradle = makeCradle(scene);
function recipient(site, dx, dz, color) {
  const g = new T.Group();
  scene.add(g);
  g.position.set(site.x + dx, site.base, site.z + dz);
  for (const i of [-1, 1]) {
    box(g, 0x173249, i * 0.13, 0.345, 0, 0.19, 0.69, 0.22);
    box(g, color, i * 0.31, 1, 0, 0.13, 0.51, 0.22);
  }
  box(g, color, 0, 0.98, 0, 0.48, 0.68, 0.33);
  solid(g, new T.SphereGeometry(0.225, 14, 10), 0xf5ba8d, 0, 1.51, 0);
  solid(g, new T.CylinderGeometry(0.23, 0.235, 0.15, 14), color, 0, 1.67, 0);
  box(g, color, 0, 1.61, 0.19, 0.43, 0.045, 0.21);
  g.lookAt(site.x, site.base, site.z);
  return g;
}
const recipients = new Map();
for (const [index, site] of Object.values(sites)
  .filter((s) => ["drop", "guard"].includes(s.role))
  .entries()) {
  const uniform = [
    0x20768b, 0xa54155, 0xcd7214, 0xb54d36, 0x21837d, 0x73519a, 0xe2ac3d, 0x54812d, 0x254c79,
  ][index];
  const person =
    site === sites.T
      ? recipient(site, 0, 1.65, uniform)
      : recipient(site, site === sites.G ? 1.75 : 1.65, site === sites.G ? 0.22 : 0, uniform);
  recipients.set(site, person);
  district.add(person.position.x, site.base + 0.9, person.position.z, 0.7, 1.8, 0.48);
}
// Reduce only the 3D buffer on slow devices. DOM controls and maps stay sharp.
let quality = 1,
  windowTime = 0,
  frameSamples = 0;
function adaptQuality(seconds) {
  if (!seconds || screen || document.hidden) {
    windowTime = 0;
    frameSamples = 0;
    return;
  }
  windowTime += seconds;
  if (++frameSamples < 12 || windowTime < 0.7) return;
  const average = windowTime / frameSamples;
  let next = quality;
  if (average > 0.08) next = 0.55;
  else if (average > 0.044 && quality > 0.78) next = 0.78;
  else if (average < 0.021 && quality < 1 && frameSamples >= 36) next = quality === 0.55 ? 0.78 : 1;
  if (next !== quality) {
    quality = next;
    resize();
  }
  windowTime = 0;
  frameSamples = 0;
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 1.5, 1560 / Math.max(innerWidth, innerHeight)) * quality,
  );
  renderer.setSize(innerWidth, innerHeight, false);
}
resize();
addEventListener("resize", resize);
