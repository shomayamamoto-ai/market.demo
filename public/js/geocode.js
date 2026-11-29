// 住所 → 緯度経度。国土交通省「位置参照情報」(大字・町丁目レベル、令和7年・19.0b版)を県ごとに読み込み、
// 「都道府県 → 市区町村 → 町丁目」の順に、いちばん長く一致する名前を探す。番地より細かい位置は分からない(町丁目の代表点)。
export const PREFS = ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"];
const KAN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
export const kanjiNum = (n) => (n < 10 ? KAN[n] : n < 100 ? `${n >= 20 ? KAN[Math.floor(n / 10)] : ""}十${KAN[n % 10]}` : String(n));
// 全角の数字・記号を半角に、ハイフンのいろいろな形を「-」にそろえる
export function normalize(s) {
  return String(s ?? "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[－‐―ー−–—]/g, (c, i, str) => (/\d/.test(str[i - 1] ?? "") ? "-" : c)).replace(/[\s　]/g, "").replace(/^〒?\d{3}-?\d{4}/, "");
}
const cache = new Map();
async function loadPref(i) { if (!cache.has(i)) cache.set(i, import(`./addr/${String(i).padStart(2, "0")}.js`).then((m) => m.default)); return cache.get(i); }
let cityList = null;
async function cities() { cityList ??= import("./addr/cities.js").then((m) => m.default.cities); return cityList; }
const stripGun = (name) => { const t = name.replace(/^.+?郡/, ""); return t.length >= 2 ? t : name; }; // 「西多摩郡瑞穂町」→「瑞穂町」(郡を書かない住所に合わせる。蒲郡市のように「市」だけ残る名前はそのまま)
// 町丁目名の比べ方:「大字」「字」を外し、数字の丁目は漢数字にそろえる
const townKey = (t) => normalize(t).replace(/^大字/, "").replace(/^字/, "");
// 郵便番号:日本郵便「郵便番号データ」(著作権を主張しない・自由に配布できるデータ)を、1けた目ごとのファイルで読む
const half = (s) => String(s ?? "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[\s　]/g, "").replace(/[－‐―ー−–—]/g, "-");
export const zipOf = (s) => { const m = half(s).match(/^〒?(\d{3})-?(\d{4})$/); return m ? m[1] + m[2] : null; };
const zcache = new Map();
const loadZip = (d) => { if (!zcache.has(d)) zcache.set(d, import(`./zip/${d}.js`).then((m) => m.default).catch(() => null)); return zcache.get(d); };
export async function zipLookup(zip7) {
  const Z = await loadZip(zip7[0]), r = Z?.z[zip7]; if (!r) return null;
  const [pref, city] = Z.c[r[0]]; return { zip: zip7, pref, city, town: r[1], more: (r[2] ?? 1) - 1 };
}
export async function geocode(address) {
  const zip = zipOf(address);
  if (zip) { // 郵便番号だけが入っているとき:住所に直してから探す
    const a = await zipLookup(zip); if (!a) return null;
    const g = await geocode(`${a.pref}${a.city}${a.town}`);
    return g && { ...g, label: `〒${zip.slice(0, 3)}-${zip.slice(3)} ${g.label}`, zip: a };
  }
  let s = normalize(address); if (!s) return null;
  let pi = PREFS.findIndex((p) => s.startsWith(p)) + 1;
  if (pi) s = s.slice(PREFS[pi - 1].length);
  else { // 都道府県が書いていないときは、市区町村の名前から探す(同じ名前が複数の県にあるときは、最初に見つかった県)
    const list = await cities(); let best = null;
    for (const [name, p] of list) for (const n of [name, stripGun(name)]) if (s.startsWith(n) && (!best || n.length > best[0].length)) best = [n, p];
    if (!best) return null; pi = best[1];
  }
  const P = await loadPref(pi); let city = null, cname = "";
  for (const [name, c] of Object.entries(P.cities)) for (const n of [name, stripGun(name)]) if (s.startsWith(n) && n.length > cname.length) { city = [name, c]; cname = n; }
  if (!city) { const all = Object.values(P.cities).flatMap((c) => c.towns); const la = all.reduce((a, t) => a + t[1], 0) / all.length, lo = all.reduce((a, t) => a + t[2], 0) / all.length; return { lat: la, lon: lo, level: "pref", label: P.pref, pref: P.pref }; }
  let rest = s.slice(cname.length);
  // 「神宮前1-2-3」「神宮前1丁目」→「神宮前一丁目」
  const m = rest.match(/^(\D+?)(\d+)(丁目|-|番|$)/);
  const cands = [rest]; if (m) cands.unshift(`${m[1]}${kanjiNum(Number(m[2]))}丁目`);
  let town = null, tlen = 0;
  for (const cand of cands) for (const t of city[1].towns) { const k = townKey(t[0]); if (k && cand.startsWith(k) && k.length > tlen) { town = t; tlen = k.length; } }
  if (town) return { lat: town[1], lon: town[2], level: "town", label: `${P.pref}${city[0]}${town[0]}`, pref: P.pref };
  // 丁目まで書いていないとき(郵便番号の町域「神宮前」など):その名前で始まる町丁目(神宮前一〜六丁目)の中心
  if (rest.length >= 2) { const hits = city[1].towns.filter((t) => townKey(t[0]).startsWith(rest));
    if (hits.length) return { lat: hits.reduce((a, t) => a + t[1], 0) / hits.length, lon: hits.reduce((a, t) => a + t[2], 0) / hits.length, level: "town", label: `${P.pref}${city[0]}${rest}${hits.length > 1 ? `(${hits.length}つの町丁目の中心)` : ""}`, pref: P.pref }; }
  return { lat: city[1].lat, lon: city[1].lon, level: "city", label: `${P.pref}${city[0]}`, pref: P.pref };
}
// 入力の途中で出す住所の候補。郵便番号(3けた以上)なら郵便番号の一覧、市区町村まで入っていれば町丁目、途中なら市区町村
export async function suggestAddress(text, max = 8) {
  const zd = half(text).replace(/^〒/, "").replace(/-/g, "");
  if (/^\d{3,7}$/.test(zd)) { const Z = await loadZip(zd[0]); if (!Z) return []; const out = [];
    for (const [k, r] of Object.entries(Z.z)) { if (!k.startsWith(zd)) continue; const [pref, city] = Z.c[r[0]];
      out.push({ value: `${k.slice(0, 3)}-${k.slice(3)}`, label: `〒${k.slice(0, 3)}-${k.slice(3)}  ${pref}${city}${r[1]}${(r[2] ?? 1) > 1 ? " ほか" : ""}`, kind: "zip" }); if (out.length >= max) break; }
    return out; }
  const s = normalize(text); if (s.length < 2) return [];
  const pi = PREFS.findIndex((p) => s.startsWith(p)) + 1, rest = pi ? s.slice(PREFS[pi - 1].length) : s, list = (await cities()).filter(([, p]) => !pi || p === pi);
  let hit = null; for (const [name, p] of list) for (const n of [name, stripGun(name)]) if (rest.startsWith(n) && (!hit || n.length > hit.n.length)) hit = { name, p, n };
  if (hit) {
    // 政令指定都市(大阪市など)で、区の名前を打っている途中なら、区の候補を出す
    const wards = list.filter(([n]) => n !== hit.name && n.startsWith(hit.name)), r0 = rest.slice(hit.n.length);
    if (wards.length) return wards.filter(([n]) => n.startsWith(hit.name + r0)).slice(0, max).map(([n, p]) => ({ value: `${PREFS[p - 1]}${n}`, label: `${PREFS[p - 1]}${n}`, kind: "city" }));
    // 市区町村まで入っている:町丁目の候補(数字の丁目は漢数字にそろえて比べる)
    const P = await loadPref(hit.p), c = P.cities[hit.name]; if (!c) return [];
    const r2 = rest.slice(hit.n.length), m = r2.match(/^(\D*?)(\d+)/), keys = m ? [`${m[1]}${kanjiNum(Number(m[2]))}`, r2] : [r2], out = [];
    if (!r2) out.push({ value: `${P.pref}${hit.name}`, label: `${P.pref}${hit.name}`, kind: "city", sub: "市区町村の中心" });
    for (const t of c.towns) { const k = townKey(t[0]); if (keys.some((q) => k.startsWith(q))) { out.push({ value: `${P.pref}${hit.name}${t[0]}`, label: `${P.pref}${hit.name}${t[0]}`, kind: "town" }); if (out.length >= max) break; } }
    return out; }
  const out = []; // 市区町村の名前の途中:市区町村の候補
  for (const [name, p] of list) { if (name.includes(rest) || stripGun(name).startsWith(rest)) { out.push({ value: `${PREFS[p - 1]}${name}`, label: `${PREFS[p - 1]}${name}`, kind: "city" }); if (out.length >= max) break; } }
  if (!out.length && pi && !rest) out.push(...list.slice(0, max).map(([name, p]) => ({ value: `${PREFS[p - 1]}${name}`, label: `${PREFS[p - 1]}${name}`, kind: "city" })));
  return out;
}
export const GEOCODE_CREDIT = "出典:「位置参照情報ダウンロードサービス」(国土交通省)(https://nlftp.mlit.go.jp/isj/)の大字・町丁目レベル位置参照情報(令和7年整備・19.0b版)をもとに、このツールで加工して作成";
