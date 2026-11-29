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
