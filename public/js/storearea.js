// 店の周りの商圏:1kmメッシュ(国勢調査2020の人口・世帯・年齢、経済センサス2021の従業者・小売と飲食の事業所)と駅の乗降客数を、
// 店から半径数kmの範囲で集める。データは1次メッシュ(約80km四方)ごとのファイルに分かれていて、店の周りの分だけ読む。
import { meshCenter, distKm } from "./newstation.js";

const firstMesh = (lat, lon) => `${String(Math.floor(lat * 1.5)).padStart(2, "0")}${String(Math.floor(lon - 100)).padStart(2, "0")}`;
const cache = new Map();
async function loadFile(code) { if (!cache.has(code)) cache.set(code, import(`./smesh/${code}.js`).then((m) => m.default).catch(() => null)); return cache.get(code); }
let indexP = null; export const meshIndex = () => (indexP ??= import("./smesh/index.js").then((m) => m.default));
// lat, lon から km 以内のメッシュと駅を集める
export async function loadCatchment(lat, lon, km = 3) {
  const codes = new Set(); for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) codes.add(firstMesh(lat + (dy * km) / 111, lon + (dx * km) / 91));
  await Promise.all([...codes].map(loadFile)); const cells = [], stations = [];
  for (const code of codes) { const f = await loadFile(code); if (!f) continue; // row[0] は8桁のメッシュコードの下4桁。上4桁はファイル名(1次メッシュ)
    for (const row of f.c) { const full = Number(code) * 10000 + row[0], [la, lo] = meshCenter(full); if (Math.abs(la - lat) > km / 100 || Math.abs(lo - lon) > km / 80) continue; const d = distKm(lat, lon, la, lo); if (d > km) continue;
      cells.push({ lat: la, lon: lo, d, pop: row[1], hh: row[2], kids: row[3], old: row[4], emp: row[5], rEst: row[6], rEmp: row[7], fEst: row[8], fEmp: row[9] }); }
    for (const s of f.st) { const d = distKm(lat, lon, s[1], s[0]); if (d <= km) stations.push({ lon: s[0], lat: s[1], riders: s[2], name: s[3], d }); } }
  stations.sort((a, b) => a.d - b.d);
  return { cells, stations };
}
// 1kmメッシュ(緯度30秒×経度45秒)のうち、店から半径 r km の円に入る面積の割合(メッシュの中を7×7の点で調べる)
export function insideShare(c, lat, lon, r) {
  if (c.d > r + 0.8) return 0; if (c.d < r - 0.8) return 1;
  let n = 0; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const la = c.lat + ((i + 0.5) / 7 - 0.5) / 120, lo = c.lon + ((j + 0.5) / 7 - 0.5) / 80; if (distKm(lat, lon, la, lo) <= r) n++; }
  return n / 49;
}
// 半径 r km 以内の合計(メッシュは、円に入る面積の割合だけ数える)
export function sumWithin(cells, r, lat, lon) {
  const o = { pop: 0, hh: 0, kids: 0, old: 0, emp: 0, rEst: 0, rEmp: 0, fEst: 0, fEmp: 0, n: 0 };
  for (const c of cells) { const f = lat == null ? (c.d <= r ? 1 : 0) : insideShare(c, lat, lon, r); if (!f) continue; for (const k of Object.keys(o)) if (k !== "n") o[k] += c[k] * f; o.n += f; }
  return o;
}

// 3D:店の周りのメッシュを柱で表す(高さ=人口、色=店からの距離)。店は金色の柱、駅は紫の柱(高さ=乗降客数)。
// 人の点が、店に来る見込みに比例して、まわりのメッシュから店へ向かって歩く
export function createTradeArea3D(root, { lat, lon, cells, stations, radius = 1, pull = (c) => c.pop }) {
  const THREE = window.THREE; root._stop3d?.(); root.innerHTML = ""; root.classList.add("visual", "stage3d", "japan3d", "trade3d");
  if (!THREE) { root.innerHTML = `<p class="note" style="padding:16px">3D表示の部品を読み込めませんでした。</p>`; return null; }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); root.appendChild(renderer.domElement);
  const legend = document.createElement("div"); legend.className = "j-legend"; root.appendChild(legend);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 800);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.95)); const sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(30, 60, 20); scene.add(sun);
  const S = 6; // 1km を地図の6単位にする
  const xy = (la, lo) => [(lo - lon) * 91 * S, -(la - lat) * 111 * S];
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0xe4ddcc })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const ring = (r, color) => { const g = new THREE.RingGeometry(r * S - 0.15, r * S + 0.15, 96); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 })); m.position.y = 0.05; scene.add(m); };
  ring(radius, 0xb4473b); ring(Math.min(3, radius * 2), 0xc9a45c);
  const maxPop = Math.max(1, ...cells.map((c) => c.pop)), box = new THREE.BoxGeometry(S * 0.9, 1, S * 0.9), bars = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0xffffff }), cells.length), o = new THREE.Object3D(), col = new THREE.Color();
  cells.forEach((c, k) => { const [x, z] = xy(c.lat, c.lon), h = 0.2 + (c.pop / maxPop) * 18; o.position.set(x, h / 2, z); o.scale.set(1, h, 1); o.updateMatrix(); bars.setMatrixAt(k, o.matrix); bars.setColorAt(k, col.setHSL(c.d <= radius ? 0.03 : 0.11, 0.55, c.d <= radius ? 0.55 : 0.72)); });
  bars.instanceMatrix.needsUpdate = true; if (bars.instanceColor) bars.instanceColor.needsUpdate = true; scene.add(bars);
  const maxR = Math.max(1, ...stations.map((s) => s.riders || 0)), cyl = new THREE.CylinderGeometry(0.6, 0.6, 1, 10), sm = new THREE.MeshLambertMaterial({ color: 0x7a2fb0 });
  for (const s of stations.slice(0, 30)) { const [x, z] = xy(s.lat, s.lon), h = 1 + ((s.riders > 0 ? s.riders : 0) / maxR) * 24, m = new THREE.Mesh(cyl, sm); m.scale.y = h; m.position.set(x, h / 2, z); scene.add(m); }
  const store = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 26, 16), new THREE.MeshLambertMaterial({ color: 0xd4a017, emissive: 0x3a2a00 })); store.position.set(0, 13, 0); scene.add(store);
  // 店へ向かう人(メッシュから店へ。来る見込みの大きいメッシュほど多く出る)
  const N = 260, W = cells.map(pull), sumW = W.reduce((a, b) => a + b, 0) || 1, cum = []; let acc = 0; for (const w of W) { acc += w / sumW; cum.push(acc); }
  let rs = 5; const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296), pick = () => { const u = rnd(); let i = cum.findIndex((c) => c >= u); return i < 0 ? cells.length - 1 : i; };
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshLambertMaterial({ color: 0x2f6fd0 }), N); scene.add(dots);
  const P = Array.from({ length: N }, () => { const c = cells[pick()] ?? { lat, lon }; const [x, z] = xy(c.lat, c.lon); return { x, z, t: rnd(), v: 0.15 + rnd() * 0.15 }; });
  const place = () => P.forEach((p, k) => { const u = p.t; o.position.set(p.x * (1 - u), 0.6 + 2.5 * 4 * u * (1 - u), p.z * (1 - u)); o.scale.set(1, 1, 1); o.updateMatrix(); dots.setMatrixAt(k, o.matrix); });
  legend.innerHTML = `<h4>商圏の3D</h4><div class="j-row"><span style="color:#d4a017">■</span> 店</div><div class="j-row"><span style="color:#d0604a">■</span> 半径${radius}km以内の人口(高さ)</div><div class="j-row"><span style="color:#e0b070">■</span> その外側</div><div class="j-row"><span style="color:#7a2fb0">■</span> 駅(高さ=1日の乗降客数)</div><div class="j-row"><span style="color:#2f6fd0">●</span> 店へ来る人(見込みに比例)</div><p class="j-note">1本の柱が1km四方。国勢調査2020の人口。</p>`;
  const cam = { yaw: 0.6, pitch: 0.85, dist: Math.max(60, radius * S * 4) }, setCam = () => { camera.position.set(cam.dist * Math.sin(cam.yaw) * Math.cos(cam.pitch), cam.dist * Math.sin(cam.pitch), cam.dist * Math.cos(cam.yaw) * Math.cos(cam.pitch)); camera.lookAt(0, 0, 0); };
  const resize = () => { const w = root.clientWidth || 600, h = root.clientHeight || 360; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(root); resize(); setCam();
  const dom = renderer.domElement; dom.style.touchAction = "none"; let drag = null;
  dom.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; dom.setPointerCapture(e.pointerId); });
  dom.addEventListener("pointermove", (e) => { if (!drag) return; cam.yaw -= (e.clientX - drag[0]) * 0.006; cam.pitch = Math.min(1.45, Math.max(0.25, cam.pitch + (e.clientY - drag[1]) * 0.004)); drag = [e.clientX, e.clientY]; setCam(); });
  dom.addEventListener("pointerup", () => (drag = null)); dom.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.min(400, Math.max(20, cam.dist * (1 + e.deltaY * 0.001))); setCam(); }, { passive: false });
  let running = false, visible = false, last = performance.now();
  const frame = (now) => { if (!running || !root.isConnected) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const p of P) { p.t += p.v * dt; if (p.t >= 1) { const c = cells[pick()] ?? { lat, lon }; [p.x, p.z] = xy(c.lat, c.lon); p.t = 0; } }
    place(); dots.instanceMatrix.needsUpdate = true; cam.yaw += dt * 0.04; setCam(); renderer.render(scene, camera); requestAnimationFrame(frame); };
  const start = () => { if (running || !visible) return; running = true; last = performance.now(); requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else running = false; }).observe(root);
  place(); dots.instanceMatrix.needsUpdate = true; renderer.render(scene, camera);
  root._stop3d = () => { running = false; visible = false; };
  return { stop: root._stop3d };
}
