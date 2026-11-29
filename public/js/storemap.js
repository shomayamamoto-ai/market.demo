// 店のまわりの地図。町丁・字の境界と人口(令和2年国勢調査 小地域)、市区町村の人口(令和7年国勢調査)、鉄道(路線ごとの色)、駅、商圏の円、競合店。
// 立体(three.js):Googleマップの立体表示のように、地面を斜めから見る。線路と駅を太くはっきり描き、店は赤いピン、競合店は青いピン。
// 平面(SVG):真上から見た地図。どちらも、ドラッグ・ピンチ・ボタンで動かせ、町や駅をタップすると説明が出る。
import IDX from "./town/index.js";
import CP from "./citypop.js";
import { esc } from "./charts.js";

export const MAP_CREDIT = "町丁・字の境界と人口:総務省統計局「令和2年国勢調査 小地域(町丁・字等)」の境界データ(政府統計の総合窓口 e-Stat)を加工。市区町村の人口:総務省統計局「令和7年国勢調査 人口等基本集計」。鉄道:「国土数値情報(鉄道データ)」(国土交通省、令和7年)を加工。駅の乗降客数:「国土数値情報(駅別乗降客数データ)」(国土交通省)を加工";
// 人口密度(1km²あたりの人数)の区分。色は style.css の --map-t0〜t4(平面)と LAND(立体)
export const DENSITY = [[0, "1,000人未満"], [1000, "1,000〜5,000人"], [5000, "5,000〜1万人"], [10000, "1万〜2万人"], [20000, "2万人以上"]];
export const densityOf = (t) => (t.area > 0 ? t.pop / t.area : 0);
export const densityClass = (t) => { const d = densityOf(t); let k = 0; DENSITY.forEach(([v], i) => { if (d >= v) k = i; }); return k; };

// ── 路線の色と名前 ──
// 見分けやすくするための目安の色。よく知られた路線は、駅や案内で使われている色に近い色にする。分からない路線は名前から決まる色
const LINE_COLORS = [
  ["3号線銀座線", "#f39700"], ["丸ノ内線", "#e60012"], ["2号線日比谷線", "#9caeb7"], ["5号線東西線", "#00a7db"], ["9号線千代田線", "#009944"], ["8号線有楽町線", "#d7c447"], ["11号線半蔵門線", "#9b7cb6"], ["7号線南北線", "#00ada9"], ["13号線副都心線", "#bb641d"],
  ["1号線浅草線", "#e85298"], ["6号線三田線", "#0079c2"], ["10号線新宿線", "#6cbb5a"], ["12号線大江戸線", "#b6007a"],
  ["御堂筋線", "#e5171f"], ["谷町線", "#522886"], ["四つ橋線", "#0078ba"], ["(中央線)", "#019a66"], ["千日前線", "#e44d93"], ["堺筋線", "#814721"], ["長堀鶴見緑地線", "#a9cc51"], ["今里筋線", "#ee7b1a"],
  ["東山線", "#e8a300"], ["名城線", "#7d5aa3"], ["名港線", "#7d5aa3"], ["鶴舞線", "#0068b7"], ["桜通線", "#e94b6c"], ["上飯田線", "#f39ca1"],
  ["空港線", "#f37021"], ["箱崎線", "#0071bc"], ["七隈線", "#00a15e"], ["烏丸線", "#00843d"],
];
const JR_COLORS = [["山手線", "#80c241"], ["中央線", "#f15a22"], ["総武線", "#e8b800"], ["京葉線", "#c9252f"], ["常磐線", "#00b261"], ["武蔵野線", "#f15a22"], ["南武線", "#e8b800"], ["横浜線", "#80c241"], ["東海道線", "#f68b1e"], ["東北線", "#00b2e5"], ["根岸線", "#00b2e5"], ["赤羽線", "#00ac9a"], ["青梅線", "#f15a22"], ["大阪環状線", "#f2763e"]];
const PALETTE = ["#3366cc", "#dc3912", "#ff9900", "#109618", "#990099", "#0099c6", "#dd4477", "#66aa00", "#b82e2e", "#316395", "#994499", "#22aa99", "#aaaa11", "#6633cc", "#e67300", "#8b0707", "#329262", "#5574a6"];
export function lineColor(r) {
  if (r.kind === 1) return "#1e50a2"; // 新幹線
  const list = r.kind === 2 ? JR_COLORS : LINE_COLORS, hit = list.find(([k]) => r.name.includes(k));
  if (hit) return hit[1];
  if (r.kind === 2) return "#4a5560"; // そのほかのJR線
  let h = 0; for (const c of `${r.comp}${r.name}`) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length];
}
// 表示用の路線名:「3号線銀座線」→「銀座線」、「1号線(御堂筋線)」→「御堂筋線」、JRは「JR山手線」、「本線」「1号線」だけの名前は会社名をつける
export function lineLabel(r) {
  let n = r.name.replace(/^\d+号線\((.+)\)$/, "$1").replace(/^\d+号線(?=\D)/, "");
  if (/^(本線|\d+号線)$/.test(n)) n = `${r.comp.replace(/(電気鉄道|電鉄|旅客鉄道|鉄道|高速電気軌道)$/, "")}${n}`;
  return r.kind <= 2 ? (n.startsWith("JR") ? n : `JR${n}`) : n;
}

// ── データの読み込み ──
// Google の Polyline の方式の文字列 → [[経度, 緯度], …](10万分の1度)
export function decodePolyline(s) {
  const out = []; let i = 0, lat = 0, lon = 0;
  while (i < s.length) {
    for (let k = 0; k < 2; k++) { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i <= s.length); const d = r & 1 ? ~(r >> 1) : r >> 1; if (k === 0) lat += d; else lon += d; }
    out.push([lon / 1e5, lat / 1e5]);
  }
  return out;
}
const cache = new Map();
const loadPref = (i) => { if (!cache.has(i)) cache.set(i, import(`./town/${String(i).padStart(2, "0")}.js`).then((m) => m.default).catch(() => null)); return cache.get(i); };
// lat, lon から km 以内に入りそうな町と鉄道を集める
export async function loadTownsNear(lat, lon, km) {
  const dLat = km / 111, dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
  // 県ごとに、町がある0.1度四方のます目の一覧から、範囲にかかる県を選ぶ(離島のある県の大きな四角で、関係ない県を読まないように)
  const want = new Set(); for (let y = Math.floor((lat - dLat) * 10); y <= Math.floor((lat + dLat) * 10); y++) for (let x = Math.floor((lon - dLon) * 10); x <= Math.floor((lon + dLon) * 10); x++) want.add(y * 10000 + x);
  const prefs = Object.entries(IDX.cells).filter(([, cs]) => cs.some((c) => want.has(c))).map(([i]) => Number(i));
  const files = (await Promise.all(prefs.map(loadPref))).filter(Boolean), towns = [], rails = [], water = [], seen = new Set();
  for (const f of files) {
    for (const [city, list] of Object.entries(f.cities)) for (const [name, pop, hh, area, cx, cy, rings] of list) {
      const m = Math.sqrt(Math.max(area, 0)) / 111 + 0.002; // 大きな町は、代表点が少し遠くても範囲にかかる
      if (Math.abs(cy - lat) > dLat + m || Math.abs(cx - lon) > dLon + m * 1.3) continue;
      towns.push({ pref: f.pref, city, name, pop, hh, area, cx, cy, rings: rings.map(decodePolyline) });
    }
    for (const [kind, name, comp, code] of f.rail) { if (seen.has(code)) continue; const pts = decodePolyline(code);
      if (pts.some(([x, y]) => Math.abs(y - lat) <= dLat && Math.abs(x - lon) <= dLon)) { seen.add(code); rails.push({ kind, name, comp, pts }); } }
    for (const code of f.water ?? []) { const pts = decodePolyline(code); if (pts.some(([x, y]) => Math.abs(y - lat) <= dLat * 1.2 && Math.abs(x - lon) <= dLon * 1.2)) water.push(pts); }
  }
  return { towns, rails, water };
}
// 市区町村の人口(令和7年国勢調査)。県名と市区町村名から引く。政令指定都市の区なら、市全体も返す
const PREF_CODE = Object.fromEntries(Object.entries(CP.prefs).map(([c, r]) => [r[0], c]));
export function cityPop(prefName, cityName) {
  const pc = PREF_CODE[prefName], code = pc && CP.byName[pc]?.[cityName]; if (!code) return null;
  const r = CP.cities[code], o = { code, name: r[0], pop: r[1], pop2020: r[2], change: r[3], hh: r[4], area: r[5], density: r[6] };
  const m = cityName.match(/^(.+?市)(.+区)$/), parentCode = m && CP.byName[pc]?.[m[1]];
  if (parentCode) { const p = CP.cities[parentCode]; o.parent = { name: p[0], pop: p[1], change: p[3] }; }
  return o;
}
// 点が町の中にあるか(輪をまたぐ回数が奇数なら中。穴も同じ考え方で扱える)
export function inTown(t, lon, lat) {
  let c = false;
  for (const r of t.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c; }
  return c;
}
// 町のうち、店から半径 r km の円に入る面積の割合(町の範囲を14×14の点で調べる。町の中に人が均等に住んでいると仮定して、人口の割合の目安にする)
export function shareInCircle(t, lat, lon, rKm) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90; for (const r of t.rings) for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.94, n = 14; let a = 0, b = 0;
  const far = Math.max(Math.abs(x0 - lon) * kx, Math.abs(x1 - lon) * kx, Math.abs(y0 - lat) * ky, Math.abs(y1 - lat) * ky);
  const near = Math.max(0, Math.max(x0 - lon, lon - x1, 0) * kx) ** 2 + Math.max(0, Math.max(y0 - lat, lat - y1, 0) * ky) ** 2;
  if (near > rKm * rKm) return 0; // 町の範囲が円にかからない
  if (far * Math.SQRT2 <= rKm) return 1; // 町の範囲がまるごと円の中
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = x0 + ((i + 0.5) / n) * (x1 - x0), y = y0 + ((j + 0.5) / n) * (y1 - y0); if (!inTown(t, x, y)) continue; a++; if (((x - lon) * kx) ** 2 + ((y - lat) * ky) ** 2 <= rKm * rKm) b++; }
  return a ? b / a : 0;
}
// 商圏にかかる町の一覧(円に入る人口の目安の多い順)
export function townsInCircle(towns, lat, lon, rKm) {
  return towns.map((t) => { const s = shareInCircle(t, lat, lon, rKm); return { t, share: s, pop: t.pop * s }; }).filter((x) => x.share > 0).sort((a, b) => b.pop - a.pop);
}
export const storeTownOf = (towns, lat, lon) => towns.find((t) => inTown(t, lon, lat)) ?? null;
const fmt = (v) => Math.round(v).toLocaleString("ja-JP");
const man = (v) => (v >= 1e4 ? `${(v / 1e4).toLocaleString("ja-JP", { maximumFractionDigits: v >= 1e5 ? 1 : 2 })}万人` : `${fmt(v)}人`);
const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)}km` : `${Math.round(m)}m`);
// 地図に出す市区町村の名前と人口:町の代表点を、面積の重みで平均した場所に置く
function cityLabels(towns, inView) {
  const g = new Map();
  for (const t of towns) { if (!inView(t)) continue; const k = `${t.pref}|${t.city}`, o = g.get(k) ?? { pref: t.pref, city: t.city, x: 0, y: 0, w: 0 }; const w = Math.max(t.area, 0.01); o.x += t.cx * w; o.y += t.cy * w; o.w += w; g.set(k, o); }
  return [...g.values()].map((o) => ({ ...o, cx: o.x / o.w, cy: o.y / o.w, info: cityPop(o.pref, o.city) })).sort((a, b) => b.w - a.w);
}

// ── 平面の地図(SVG) ──
export function createStoreMap(root, { lat, lon, radius = 1, stations = [], data, competitors = [], onPick }) {
  root.innerHTML = ""; root.classList.add("smap");
  const k = { x: 111320 * Math.cos((lat * Math.PI) / 180), y: 110940 }, P = (x, y) => [(x - lon) * k.x, -(y - lat) * k.y], toLL = (mx, my) => [lon + mx / k.x, lat - my / k.y];
  const NS = "http://www.w3.org/2000/svg", el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v); return e; };
  const stage = document.createElement("div"); stage.className = "smap-stage"; root.appendChild(stage);
  const svg = el("svg", { role: "img", "aria-label": "店のまわりの地図", tabindex: "0" }); stage.appendChild(svg);
  const gTown = el("g"), gCircle = el("g"), gRail = el("g"), gFrame = el("g"), gTop = el("g"); svg.append(gTown, gCircle, gRail, gFrame, gTop);
  const towns = data.towns, here = storeTownOf(towns, lat, lon), ring = (r) => `M${r.map(([x, y]) => P(x, y).map((v) => v.toFixed(1)).join(" ")).join("L")}Z`;
  for (const t of towns) gTown.appendChild(el("path", { d: t.rings.map(ring).join(""), class: `smap-town t${densityClass(t)}`, "fill-rule": "evenodd" }));
  for (const w of data.water ?? []) gTown.appendChild(el("path", { d: ring(w), class: "smap-water" }));
  gCircle.append(el("circle", { cx: 0, cy: 0, r: radius * 1000, class: "smap-circle" }), el("circle", { cx: 0, cy: 0, r: radius * 2000, class: "smap-circle2" }));
  // 鉄道:白いふち取りの上に、路線の色の線(Googleマップの路線図のように)
  const rails = data.rails.map((r) => ({ ...r, color: lineColor(r), label: lineLabel(r), d: `M${r.pts.map(([x, y]) => P(x, y).map((v) => v.toFixed(1)).join(" ")).join("L")}` }));
  for (const r of rails) gRail.append(el("path", { d: r.d, class: "smap-rail casing" }));
  for (const r of rails) gRail.append(el("path", { d: r.d, class: `smap-rail line${r.kind === 3 ? " subway" : ""}`, stroke: r.color }));
  if (here) gFrame.appendChild(el("path", { d: here.rings.map(ring).join(""), class: "smap-frame", "fill-rule": "evenodd" }));
  const ctl = document.createElement("div"); ctl.className = "smap-ctl";
  ctl.innerHTML = `<button type="button" data-a="in" aria-label="拡大">＋</button><button type="button" data-a="out" aria-label="縮小">−</button><button type="button" data-a="home" aria-label="店を中心に戻す">⌖</button>`;
  const legend = document.createElement("details"); legend.className = "smap-legend"; legend.open = (root.clientWidth || innerWidth) > 560;
  legend.innerHTML = `<summary>凡例</summary><div class="smap-lrow"><i class="sw pin"></i>あなたの店 <i class="sw pin comp"></i>競合店(登録した店)</div><div class="smap-lrow"><i class="sw frame"></i>店のある町${here ? `(${esc(here.name || here.city)})` : ""}</div><div class="smap-lrow"><i class="sw circle"></i>商圏(半径${radius}km、点線は${radius * 2}km)</div>
    <div class="smap-lrow"><i class="sw rail-c"></i>鉄道(路線ごとの色は見分けるための目安)</div><div class="smap-lrow"><i class="sw st"></i>駅(大きさ=1日の乗降客数)</div>
    <div class="smap-lh">町の色:人口密度(1km²あたり)</div>${DENSITY.map(([, l], i) => `<div class="smap-lrow"><i class="sw t${i}"></i>${l}</div>`).join("")}`;
  const tip = document.createElement("div"); tip.className = "smap-tip"; tip.hidden = true;
  const scale = document.createElement("div"); scale.className = "smap-scale"; const north = document.createElement("div"); north.className = "smap-north"; north.textContent = "N"; north.setAttribute("aria-hidden", "true");
  const hint = document.createElement("div"); hint.className = "smap-hint"; hint.hidden = true;
  stage.append(ctl, legend, tip, scale, north, hint);
  const credit = document.createElement("p"); credit.className = "smap-credit"; credit.textContent = `${MAP_CREDIT}。町の境界は統計の区域で、実際の町名の範囲と少し違うことがあります。`; root.appendChild(credit);
  const near3 = stations.filter((s) => s.d != null).sort((a, b) => a.d - b.d).slice(0, 3).map((s) => s.d), half0 = Math.min(6000, Math.max(1500, radius * 2200, ...(near3.map((d) => d * 1000 + 300))));
  const view = { cx: 0, cy: 0, s: 1 }, size = () => [stage.clientWidth || 600, stage.clientHeight || 400];
  const home = () => { const [w, h] = size(); view.cx = 0; view.cy = 0; view.s = (2 * half0) / Math.min(w, h); draw(); };
  const maxR = Math.max(1, ...stations.map((s) => s.riders || 0));
  let comps = competitors;
  // 拡大縮小で大きさが変わらないもの(駅の印・文字・ピン)を描き直す
  const draw = () => {
    const [w, h] = size(), s = view.s; svg.setAttribute("viewBox", `${view.cx - (w * s) / 2} ${view.cy - (h * s) / 2} ${w * s} ${h * s}`);
    gTop.innerHTML = ""; const boxes = [], free = (x, y, bw, bh) => { const b = [x, y, x + bw, y + bh]; if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false; boxes.push(b); return true; };
    const text = (x, y, str, cls, px) => { const t = el("text", { x, y, class: cls, style: `font-size:${px * s}px;stroke-width:${3.2 * s}px` }); t.textContent = str; gTop.appendChild(t); return t; };
    const sx = (mx) => (mx - view.cx) / s + w / 2, sy = (my) => (my - view.cy) / s + h / 2, inV = (x, y, m = 0) => Math.abs(sx(x) - w / 2) <= w / 2 + m && Math.abs(sy(y) - h / 2) <= h / 2 + m;
    const pinAt = (x, y, cls) => { const g = el("g", { class: `smap-pin ${cls}`, transform: `translate(${x} ${y}) scale(${s})` }); g.innerHTML = `<path d="M0 0 C -9 -14 -11 -18 -11 -23 A 11 11 0 1 1 11 -23 C 11 -18 9 -14 0 0Z"/><circle cx="0" cy="-23" r="4.5"/>`; gTop.appendChild(g); boxes.push([sx(x) - 12, sy(y) - 36, sx(x) + 12, sy(y)]); };
    // 市区町村の名前と人口(いちばん大きな文字)
    for (const c of cityLabels(towns, (t) => inV(...P(t.cx, t.cy))).slice(0, 4)) { const [x, y] = P(c.cx, c.cy), str = c.info ? `${c.city} ${man(c.info.pop)}` : c.city, bw = str.length * 15 + 10;
      if (free(sx(x) - bw / 2, sy(y) - 30, bw, 22)) text(x, y - 12 * s, str, "smap-label city", 16); }
    // 競合店(青いピン)と店(赤いピン)
    for (const c of comps) { const [x, y] = P(c.lon, c.lat); if (!inV(x, y, 20)) continue; pinAt(x, y, "comp"); const bw = c.name.length * 12 + 6; if (free(sx(x) + 12, sy(y) - 34, bw, 17)) text(x + 12 * s, y - 22 * s, c.name, "smap-label comp", 12); }
    pinAt(0, 0, "me");
    if (here) { const [x, y] = P(here.cx, here.cy), label = here.name || here.city, bw = label.length * 14 + 8; if (free(sx(x) - bw / 2, sy(y) + 8, bw, 18)) text(x, y + 22 * s, label, "smap-label here", 14); }
    // 駅:乗降客数の多い順に、名前が重ならないように置く
    for (const st of [...stations].sort((a, b) => (b.riders || 0) - (a.riders || 0))) { const [x, y] = P(st.lon, st.lat); if (!inV(x, y, 20)) continue;
      const r = 4 + 6 * Math.sqrt(Math.max(0, st.riders || 0) / maxR); gTop.appendChild(el("circle", { cx: x, cy: y, r: r * s, class: "smap-st" }));
      const label = st.name, bw = label.length * 12.5 + 4, X0 = sx(x), Y0 = sy(y);
      for (const [bx, by, tx, ty, anchor] of [[X0 + r + 2, Y0 - 9, r + 3, 4.5, "start"], [X0 - r - 2 - bw, Y0 - 9, -(r + 3), 4.5, "end"], [X0 - bw / 2, Y0 - r - 20, 0, -(r + 5), "middle"], [X0 - bw / 2, Y0 + r + 2, 0, r + 15, "middle"]])
        if (free(bx, by, bw, 18)) { text(x + tx * s, y + ty * s, label, "smap-label st", 12.5).setAttribute("text-anchor", anchor); break; } }
    // 路線の名前:路線ごとに、画面の中心にいちばん近い点に1つ(色つきの札)
    const byLine = new Map(); for (const r of rails) { let best = null; for (const [px, py] of r.pts) { const [x, y] = P(px, py); if (!inV(x, y, -30)) continue; const d = Math.hypot(sx(x) - w / 2, sy(y) - h / 2); if (!best || d < best.d) best = { x, y, d }; } if (best) { const o = byLine.get(r.label); if (!o || best.d < o.d) byLine.set(r.label, { ...best, r }); } }
    for (const o of [...byLine.values()].sort((a, b) => a.d - b.d).slice(0, 10)) { const bw = o.r.label.length * 11.5 + 12; if (!free(sx(o.x) - bw / 2, sy(o.y) - 9, bw, 18)) continue;
      const g = el("g", { transform: `translate(${o.x} ${o.y}) scale(${s})` }); g.innerHTML = `<rect x="${-bw / 2}" y="-9" width="${bw}" height="18" rx="9" fill="${o.r.color}" class="smap-line-pill"/><text x="0" y="4.2" class="smap-line-text">${esc(o.r.label)}</text>`; gTop.appendChild(g); }
    // ほかの町の名前:画面で大きく見える町だけ
    const big = towns.filter((t) => t !== here && t.name && Math.sqrt(t.area * 1e6) / s > 95).sort((a, b) => b.area - a.area).slice(0, 60);
    for (const t of big) { const [x, y] = P(t.cx, t.cy), bw = t.name.length * 11.5 + 4; if (!inV(x, y)) continue; if (free(sx(x) - bw / 2, sy(y) - 8, bw, 16)) text(x, y + 4 * s, t.name, "smap-label town", 11.5); }
    const L = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((v) => v / s >= 70) ?? 20000; scale.innerHTML = `<i style="width:${(L / s).toFixed(0)}px"></i><span>${km(L)}</span>`;
  };
  const zoomAt = (f, px, py) => { const [w, h] = size(), s0 = view.s, s1 = Math.min(60, Math.max(0.4, s0 / f)), mx = view.cx + (px - w / 2) * s0, my = view.cy + (py - h / 2) * s0; view.s = s1; view.cx = mx - (px - w / 2) * s1; view.cy = my - (py - h / 2) * s1; draw(); };
  const pts = new Map(); let drag = null, pinch = null, moved = 0, downAt = 0, picking = null;
  const local = (e) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); moved = 0; downAt = performance.now();
    if (pts.size === 1) drag = { p: local(e), cx: view.cx, cy: view.cy }; else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: view.s }; drag = null; } });
  svg.addEventListener("pointermove", (e) => { if (!pts.has(e.pointerId)) return; const p = local(e); pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); moved += 10; if (d > 0) zoomAt((d / pinch.d) * (view.s / pinch.s), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return; }
    if (drag) { const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1]; moved = Math.max(moved, Math.hypot(dx, dy)); if (moved > 4) { view.cx = drag.cx - dx * view.s; view.cy = drag.cy - dy * view.s; draw(); } } });
  const up = (e) => { if (!pts.has(e.pointerId)) return; const p = local(e); pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (drag && moved <= 4 && performance.now() - downAt < 600) tap(p); if (!pts.size) drag = null; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", (e) => { pts.delete(e.pointerId); drag = null; pinch = null; });
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const [px, py] = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), px, py); }, { passive: false });
  svg.addEventListener("dblclick", (e) => { const [px, py] = local(e); zoomAt(2, px, py); });
  svg.addEventListener("keydown", (e) => { const step = 80 * view.s, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (m) { view.cx += m[0]; view.cy += m[1]; draw(); e.preventDefault(); } else if (e.key === "+" || e.key === "=") { const [w, h] = size(); zoomAt(1.5, w / 2, h / 2); } else if (e.key === "-") { const [w, h] = size(); zoomAt(1 / 1.5, w / 2, h / 2); } });
  ctl.addEventListener("click", (e) => { const a = e.target.closest("button")?.dataset.a, [w, h] = size(); if (a === "in") zoomAt(1.6, w / 2, h / 2); else if (a === "out") zoomAt(1 / 1.6, w / 2, h / 2); else if (a === "home") home(); });
  // 場所を選ぶモード(店を動かす・競合店を置く):次のタップの場所を返す
  const setPick = (mode, text) => { picking = mode; hint.hidden = !mode; hint.textContent = text ?? ""; stage.classList.toggle("picking", !!mode); };
  function tap([px, py]) {
    const [w, h] = size(), mx = view.cx + (px - w / 2) * view.s, my = view.cy + (py - h / 2) * view.s, [x, y] = toLL(mx, my);
    if (picking) { const m = picking; setPick(null); onPick?.(m, y, x); return; }
    let html = "";
    const near = (lo, la, lim) => { const [qx, qy] = P(lo, la); return Math.hypot(qx - mx, qy - my) / view.s < lim; };
    const c = comps.find((o) => near(o.lon, o.lat, 16)), st = !c && stations.filter((s) => near(s.lon, s.lat, 14)).sort((a, b) => (b.riders || 0) - (a.riders || 0))[0];
    if (c) html = `<b>${esc(c.name)}</b>(競合店)<br>店から ${km(Math.hypot(...P(c.lon, c.lat)))}`;
    else if (st) html = `<b>${esc(st.name)}駅</b><br>1日の乗降客数 ${st.riders > 0 ? `${fmt(st.riders)}人` : "公表なし"}<br>店から ${km(Math.hypot(...P(st.lon, st.lat)))}`;
    else { const t = towns.find((o) => inTown(o, x, y)); if (t) { const cp = cityPop(t.pref, t.city); html = `<b>${esc(t.name || "(名前なし)")}</b>(${esc(t.city)})<br>人口 ${fmt(t.pop)}人・世帯 ${fmt(t.hh)}(2020年)<br>人口密度 ${fmt(densityOf(t))}人/km²<br>店から ${km(Math.hypot(...P(t.cx, t.cy)))}${cp ? `<br>${esc(cp.name)}の人口 ${fmt(cp.pop)}人(2025年)` : ""}${t === here ? "<br>店のある町です" : ""}`; } }
    if (!html) { tip.hidden = true; return; }
    tip.innerHTML = html; tip.hidden = false; const tw = tip.offsetWidth, th = tip.offsetHeight; tip.style.left = `${Math.min(w - tw - 6, Math.max(6, px + 10))}px`; tip.style.top = `${Math.min(h - th - 6, Math.max(6, py + 10))}px`;
  }
  new ResizeObserver(() => draw()).observe(stage); home();
  return { here, setPick, home, setCompetitors: (list) => { comps = list; draw(); } };
}

// ── 立体の地図(three.js) ──
// 地面を斜めから見る。町は平らな面(色=人口密度)、線路は太い帯(路線の色)、駅は白い丸、店は赤いピン、競合店は青いピン。名前の札は、拡大縮小しても読める大きさ
export function createMap3D(root, { lat, lon, radius = 1, stations = [], data, label, competitors = [], onPick }) {
  const THREE = window.THREE; root._stop3d?.(); root.innerHTML = ""; root.classList.add("visual", "stage3d", "map3d");
  if (!THREE) { root.innerHTML = `<p class="note" style="padding:16px">3D表示の部品を読み込めませんでした。「平面の地図」をお使いください。</p>`; return null; }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); root.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 16 / 9, 1, 20000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a4, 1.05)); const sun = new THREE.DirectionalLight(0xffffff, 0.45); sun.position.set(-300, 600, 400); scene.add(sun);
  const U = 20, kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110940, X = (x) => ((x - lon) * kx) / U, Z = (y) => -((y - lat) * ky) / U, toLL = (x, z) => [lat - (z * U) / ky, lon + (x * U) / kx];
  const limit = Math.max(3, radius * 2.6), inLimit = (lo, la, pad = 0) => Math.hypot((lo - lon) * kx, (la - lat) * ky) / 1000 <= limit + pad;
  const towns = data.towns.filter((t) => inLimit(t.cx, t.cy, Math.sqrt(t.area))), here = storeTownOf(towns, lat, lon);
  // 地面:水の色(町のない所が海や川・湖に見える)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshBasicMaterial({ color: 0xa9d3e4 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6; scene.add(ground);
  scene.fog = new THREE.Fog(0xe9f2f8, 400, 900); // 遠くをぼかして、データの範囲の切れ目を見えにくくする(地図アプリと同じ見せ方)
  const waterMat = new THREE.MeshBasicMaterial({ color: 0xa9d3e4 });
  for (const w of data.water ?? []) { if (!w.some(([x, y]) => inLimit(x, y, 2))) continue; const g = new THREE.ShapeGeometry(new THREE.Shape(w.map(([x, y]) => new THREE.Vector2(X(x), -Z(y))))); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, waterMat); m.position.y = 0.03; scene.add(m); }
  // 町:平らな面。色は人口密度(薄い→濃い)。店のある町は赤い枠
  const LAND = [0xf5f2ec, 0xf1e7d8, 0xebd8c0, 0xe3c4a4, 0xd9ae89], mats = LAND.map((c) => new THREE.MeshLambertMaterial({ color: c })), hereMat = new THREE.MeshLambertMaterial({ color: 0xfbdcd5 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xcdc3b5 }), signed = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a; };
  const pickables = [], edgePos = [];
  for (const t of towns) {
    const shapes = []; for (const r of t.rings) { const v = r.map(([x, y]) => new THREE.Vector2(X(x), -Z(y))); if (signed(r) >= 0 || !shapes.length) shapes.push(new THREE.Shape(v)); else shapes[shapes.length - 1].holes.push(new THREE.Path(v)); }
    const g = new THREE.ShapeGeometry(shapes); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, t === here ? hereMat : mats[densityClass(t)]); m.userData = { town: t }; scene.add(m); pickables.push(m);
    for (const r of t.rings) for (let i = 1; i < r.length; i++) edgePos.push(X(r[i - 1][0]), 0.05, Z(r[i - 1][1]), X(r[i][0]), 0.05, Z(r[i][1]));
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3)); scene.add(new THREE.LineSegments(g, edgeMat)); }
  // 太い線(帯):折れ線の左右に幅をつけて三角形でつなぐ
  const strip = (acc, pts, w, y) => { // 折れ線の左右に幅をつけた帯を、acc(位置と三角形の番号)に足す
    if (pts.length < 2) return; const base = acc.pos.length / 3;
    for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      acc.pos.push(pts[i][0] + (nx * w) / 2, y, pts[i][1] + (nz * w) / 2, pts[i][0] - (nx * w) / 2, y, pts[i][1] - (nz * w) / 2); if (i) { const k = base + 2 * i; acc.idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  };
  const meshOf = (acc, color, opacity = 1) => { if (!acc.pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(acc.pos, 3)); g.setIndex(acc.idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })); scene.add(m); return m; };
  const ribbon = (pts, w, y, color, opacity = 1) => { const acc = { pos: [], idx: [] }; strip(acc, pts, w, y); return meshOf(acc, color, opacity); };
  if (here) for (const r of here.rings) { const pts = r.map(([x, y]) => [X(x), Z(y)]); ribbon(pts, 1.3, 0.15, 0xc0392b); }
  // 商圏:半透明の円と、赤い縁(半径 r)・金色の縁(2r)
  const rU = (radius * 1000) / U, disk = new THREE.Mesh(new THREE.CircleGeometry(rU, 96), new THREE.MeshBasicMaterial({ color: 0xd93025, transparent: true, opacity: 0.08, depthWrite: false })); disk.rotation.x = -Math.PI / 2; disk.position.y = 0.2; scene.add(disk);
  const circlePts = (r) => Array.from({ length: 161 }, (_, i) => [r * Math.cos((i / 160) * Math.PI * 2), r * Math.sin((i / 160) * Math.PI * 2)]);
  ribbon(circlePts(rU), 0.9, 0.25, 0xd93025); ribbon(circlePts(rU * 2), 0.6, 0.25, 0xc9a45c, 0.8);
  // 鉄道:白いふち取りの帯の上に、路線の色の帯(新幹線とJRは少し太く)
  const rails = data.rails.map((r) => ({ ...r, color: lineColor(r), label: lineLabel(r), p: r.pts.map(([x, y]) => [X(x), Z(y)]) })).filter((r) => r.pts.some(([x, y]) => inLimit(x, y, 1)));
  { const casing = { pos: [], idx: [] }, byColor = new Map();
    for (const r of rails) { strip(casing, r.p, r.kind <= 2 ? 5.2 : 4.4, 0.5); const acc = byColor.get(r.color) ?? { pos: [], idx: [] }; strip(acc, r.p, r.kind <= 2 ? 3.2 : 2.6, 0.6); byColor.set(r.color, acc); }
    meshOf(casing, 0xffffff); for (const [c, acc] of byColor) meshOf(acc, new THREE.Color(c).getHex()); }
  // 名前の札(画面上でいつも同じ大きさ。重ならないよう数をしぼる)
  const sprites = [], tag = (text, { x, z, y = 6, bg = "rgba(255,255,255,.94)", fg = "#1f2430", border = "rgba(0,0,0,.18)", size = 0.03, bold = 700, priority = 0 }) => {
    const fs = 44, pad = 18, cv = document.createElement("canvas"), c = cv.getContext("2d"); c.font = `${bold} ${fs}px sans-serif`; const w = Math.ceil(c.measureText(text).width) + pad * 2, h = fs + 22; cv.width = w; cv.height = h;
    const c2 = cv.getContext("2d"); c2.fillStyle = bg; c2.strokeStyle = border; c2.lineWidth = 3; const rr = h / 2; c2.beginPath(); c2.moveTo(rr, 1.5); c2.lineTo(w - rr, 1.5); c2.arc(w - rr, rr, rr - 1.5, -Math.PI / 2, Math.PI / 2); c2.lineTo(rr, h - 1.5); c2.arc(rr, rr, rr - 1.5, Math.PI / 2, (Math.PI * 3) / 2); c2.closePath(); c2.fill(); c2.stroke();
    c2.font = `${bold} ${fs}px sans-serif`; c2.fillStyle = fg; c2.textBaseline = "middle"; c2.fillText(text, pad, h / 2 + 2);
    const tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false })); sp.scale.set((size * w) / h, size, 1); sp.position.set(x, y, z); sp.renderOrder = 10 + priority; sp.userData.priority = priority; scene.add(sp); sprites.push(sp); return sp;
  };
  // 市区町村の名前と人口(大きな札)
  for (const c of cityLabels(towns, () => true).slice(0, 4)) tag(c.info ? `${c.city}  人口 ${man(c.info.pop)}` : c.city, { x: X(c.cx), z: Z(c.cy), y: 18, size: 0.04, bg: "rgba(31,36,48,.86)", fg: "#ffffff", border: "rgba(255,255,255,.4)", bold: 800, priority: 3.3 }); // 大きな駅の名前のほうを優先
  // 駅:白い丸(縁は濃い灰色)。大きさ=乗降客数。乗降客数の多い駅から名前の札
  const maxR = Math.max(1, ...stations.map((s) => s.riders || 0)), stIn = stations.filter((s) => inLimit(s.lon, s.lat)).sort((a, b) => (b.riders || 0) - (a.riders || 0));
  const ring2 = new THREE.MeshLambertMaterial({ color: 0x3a3f48 }), white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  stIn.forEach((s, i) => { const r = 2.6 + 4.2 * Math.sqrt(Math.max(0, s.riders || 0) / maxR), x = X(s.lon), z = Z(s.lat);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(r + 1, r + 1, 1.2, 28), ring2); a.position.set(x, 1, z); scene.add(a); const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.6, 28), white); b.position.set(x, 1.3, z); b.userData = { station: s }; scene.add(b); pickables.push(b);
    if (i < 16) tag(`${s.name}駅`, { x, z, y: 9, size: 0.028, priority: 3 + Math.max(0, s.riders || 0) / maxR }); });
  // 路線の名前:路線ごとに、店にいちばん近い点に1つ
  const byLine = new Map(); for (const r of rails) for (const [x, z] of r.p) { const d = Math.hypot(x, z); const o = byLine.get(r.label); if (!o || d < o.d) byLine.set(r.label, { d, x, z, r }); }
  [...byLine.values()].sort((a, b) => a.d - b.d).slice(0, 8).forEach((o) => tag(o.r.label, { x: o.x, z: o.z, y: 4, size: 0.026, bg: o.r.color, fg: "#ffffff", border: "rgba(255,255,255,.7)", priority: 2 }));
  // ピン(店=赤、競合店=青)
  const pin = (x, z, color, s = 1) => { const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color }); const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6 * s, 9 * s, 24), m); cone.rotation.x = Math.PI; cone.position.y = 4.5 * s; const head = new THREE.Mesh(new THREE.SphereGeometry(3.8 * s, 24, 16), m); head.position.y = 10 * s;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(1.5 * s, 16, 12), white); dot.position.set(0, 10 * s, 3.2 * s); g.add(cone, head, dot); g.position.set(x, 0, z); scene.add(g); return g; };
  const me = pin(0, 0, 0xd93025, 1.6); tag(label ? `あなたの店:${label}` : "あなたの店", { x: 0, z: 0, y: 26, size: 0.032, bg: "#d93025", fg: "#ffffff", border: "rgba(255,255,255,.8)", priority: 9 });
  let compObjs = [];
  const drawComps = (list) => { for (const o of compObjs) scene.remove(o); compObjs = [];
    for (const c of list) { if (!inLimit(c.lon, c.lat, 1)) continue; const g = pin(X(c.lon), Z(c.lat), 0x1a73e8, 1); g.traverse((o) => (o.userData = { comp: c })); pickables.push(...g.children); compObjs.push(g, tag(c.name, { x: X(c.lon), z: Z(c.lat), y: 18, size: 0.026, bg: "#1a73e8", fg: "#ffffff", border: "rgba(255,255,255,.8)", priority: 6 })); } };
  drawComps(competitors);
  // 凡例・操作ボタン・説明の吹き出し
  const legend = document.createElement("details"); legend.className = "j-legend m3-legend"; legend.open = (root.clientWidth || innerWidth) > 560;
  legend.innerHTML = `<summary>地図の見方</summary><div class="j-row"><span style="color:#d93025">●</span> あなたの店 <span style="color:#1a73e8;margin-left:6px">●</span> 競合店(登録した店)</div><div class="j-row"><span style="color:#d93025">○</span> 商圏 半径${radius}km(金色は${radius * 2}km)</div>
    <div class="j-row"><span style="color:#3a3f48">◎</span> 駅(大きさ=1日の乗降客数)</div><div class="j-row"><span style="color:#00a7db">━</span> 鉄道(色は路線を見分けるための目安)</div><div class="j-row"><span style="color:#d9ae89">■</span> 町(色が濃いほど人口密度が高い)</div><div class="j-row"><span style="color:#c0392b">□</span> 店のある町${here ? `(${esc(here.name || here.city)})` : ""}</div>
    <p class="j-note">ドラッグで回す、右ドラッグ・2本指で移動、ホイール・ピンチで拡大縮小。町や駅をタップすると説明が出ます。</p>`;
  const ctl = document.createElement("div"); ctl.className = "smap-ctl m3-ctl"; ctl.innerHTML = `<button type="button" data-a="in" aria-label="拡大">＋</button><button type="button" data-a="out" aria-label="縮小">−</button><button type="button" data-a="home" aria-label="店を中心に戻す">⌖</button><button type="button" data-a="north" aria-label="北を上にする">N</button><button type="button" data-a="top" aria-label="真上から見る">真上</button>`;
  const tip = document.createElement("div"); tip.className = "smap-tip"; tip.hidden = true; const hint = document.createElement("div"); hint.className = "smap-hint"; hint.hidden = true;
  root.append(legend, ctl, tip, hint);
  // カメラ:注視点(店)のまわりを回る。最初は北を上にして、斜め上から
  const limitU = (limit * 1000) / U, maxDist = limitU * 1.7, dist0 = Math.min(maxDist, Math.max(230, rU * 5.2));
  const cam = { tx: 0, tz: 0, yaw: 0, pitch: 0.92, dist: dist0 }, home = () => { Object.assign(cam, { tx: 0, tz: 0, yaw: 0, pitch: 0.92, dist: dist0 }); setCam(); };
  const setCam = () => { cam.dist = Math.min(maxDist, Math.max(40, cam.dist)); const off = Math.hypot(cam.tx, cam.tz), lim = limitU * 0.9; if (off > lim) { cam.tx *= lim / off; cam.tz *= lim / off; }
    camera.position.set(cam.tx + cam.dist * Math.sin(cam.yaw) * Math.cos(cam.pitch), cam.dist * Math.sin(cam.pitch), cam.tz + cam.dist * Math.cos(cam.yaw) * Math.cos(cam.pitch)); camera.lookAt(cam.tx, 0, cam.tz);
    scene.fog.near = cam.dist * 1.05; scene.fog.far = cam.dist * 2.4; render(); };
  // 札が重なったら、大事な札(店→競合店→市区町村→大きな駅→路線名)を残して、ほかを隠す。
  // 先にカメラの位置を反映する(一度も描いていない地図をすぐ画像にするときも、札が正しく出るように)
  const vec = new THREE.Vector3(), declutter = () => { camera.updateMatrixWorld(); const w = root.clientWidth || 600, h = root.clientHeight || 400, k = h / (2 * Math.tan((camera.fov * Math.PI) / 360)), boxes = [];
    for (const sp of [...sprites].sort((a, b) => b.userData.priority - a.userData.priority)) { vec.copy(sp.position).project(camera); if (vec.z > 1 || Math.abs(vec.x) > 1.2 || Math.abs(vec.y) > 1.2) { sp.visible = false; continue; }
      const sx = ((vec.x + 1) / 2) * w, sy = ((1 - vec.y) / 2) * h, ph = sp.scale.y * k, pw = sp.scale.x * k, b = [sx - pw / 2 - 2, sy - ph / 2 - 2, sx + pw / 2 + 2, sy + ph / 2 + 2];
      const hit = boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]); sp.visible = !hit; if (!hit) boxes.push(b); } };
  let pending = false; const render = () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; if (!root.isConnected) return; declutter(); renderer.render(scene, camera); }); };
  const resize = () => { const w = root.clientWidth || 600, h = root.clientHeight || 400; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); render(); };
  new ResizeObserver(resize).observe(root); resize(); setCam();
  const dom = renderer.domElement; dom.style.touchAction = "none"; const ptr = new Map(); let start = null, moved = 0, downAt = 0, pinch = null, picking = null;
  const pan = (dx, dy) => { const s = cam.dist / 520, c = Math.cos(cam.yaw), sn = Math.sin(cam.yaw); cam.tx -= (dx * c + dy * sn * 1) * s; cam.tz -= (-dx * sn + dy * c) * s; setCam(); };
  dom.addEventListener("contextmenu", (e) => e.preventDefault());
  dom.addEventListener("pointerdown", (e) => { dom.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; downAt = performance.now(); start = { b: e.button, shift: e.shiftKey };
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; } });
  dom.addEventListener("pointermove", (e) => { const q = ptr.get(e.pointerId); if (!q) return; const nq = [e.clientX, e.clientY]; ptr.set(e.pointerId, nq); moved += Math.hypot(nq[0] - q[0], nq[1] - q[1]);
    if (ptr.size === 2 && pinch) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; cam.dist *= pinch.d / Math.max(1, d); pan(m[0] - pinch.m[0], m[1] - pinch.m[1]); pinch = { d, m }; return; }
    if (start && (start.b === 2 || start.shift)) pan(nq[0] - q[0], nq[1] - q[1]); else { cam.yaw -= (nq[0] - q[0]) * 0.006; cam.pitch = Math.min(1.53, Math.max(0.3, cam.pitch + (nq[1] - q[1]) * 0.004)); setCam(); } });
  const end = (e) => { if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId); if (ptr.size < 2) pinch = null; if (!ptr.size && moved < 6 && performance.now() - downAt < 600) tap(e); };
  dom.addEventListener("pointerup", end); dom.addEventListener("pointercancel", (e) => { ptr.delete(e.pointerId); pinch = null; });
  dom.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist *= 1 + e.deltaY * 0.0012; setCam(); }, { passive: false });
  ctl.addEventListener("click", (e) => { const a = e.target.closest("button")?.dataset.a; if (a === "in") cam.dist /= 1.5; else if (a === "out") cam.dist *= 1.5; else if (a === "home") return home(); else if (a === "north") cam.yaw = 0; else if (a === "top") cam.pitch = cam.pitch > 1.4 ? 0.92 : 1.53; setCam(); });
  // タップ:町・駅・競合店の説明。場所を選ぶモードでは、その地点を返す
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  function tap(e) {
    const r = dom.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; v2.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1); ray.setFromCamera(v2, camera);
    if (picking) { const hit = ray.intersectObject(ground)[0]; if (hit) { const m = picking; setPick(null); const [la, lo] = toLL(hit.point.x, hit.point.z); onPick?.(m, la, lo); } return; }
    const h = ray.intersectObjects(pickables, false)[0], u = h?.object.userData ?? {}; let html = "";
    if (u.comp) html = `<b>${esc(u.comp.name)}</b>(競合店)<br>店から ${km(Math.hypot((u.comp.lon - lon) * kx, (u.comp.lat - lat) * ky))}`;
    else if (u.station) html = `<b>${esc(u.station.name)}駅</b><br>1日の乗降客数 ${u.station.riders > 0 ? `${fmt(u.station.riders)}人` : "公表なし"}<br>店から ${km(Math.hypot((u.station.lon - lon) * kx, (u.station.lat - lat) * ky))}`;
    else if (u.town) { const t = u.town, cp = cityPop(t.pref, t.city); html = `<b>${esc(t.name || "(名前なし)")}</b>(${esc(t.city)})<br>人口 ${fmt(t.pop)}人・世帯 ${fmt(t.hh)}(2020年)<br>人口密度 ${fmt(densityOf(t))}人/km²${cp ? `<br>${esc(cp.name)}の人口 ${fmt(cp.pop)}人(2025年)` : ""}${t === here ? "<br>店のある町です" : ""}`; }
    if (!html) { tip.hidden = true; return; }
    tip.innerHTML = html; tip.hidden = false; const tw = tip.offsetWidth, th = tip.offsetHeight; tip.style.left = `${Math.min(r.width - tw - 6, Math.max(6, px + 10))}px`; tip.style.top = `${Math.min(r.height - th - 6, Math.max(6, py + 10))}px`;
  }
  const setPick = (mode, text) => { picking = mode; hint.hidden = !mode; hint.textContent = text ?? ""; root.classList.toggle("picking", !!mode); };
  root._stop3d = () => {};
  // 報告書用の画像:いまの見た目をそのまま絵にする(描いた直後に読み出すので、描画のバッファを残す設定はいらない)
  const snapshot = () => { try { declutter(); renderer.render(scene, camera); return renderer.domElement.toDataURL("image/png"); } catch { return null; } };
  return { here, setPick, home, snapshot, setCompetitors: (list) => { drawComps(list); render(); } };
}
