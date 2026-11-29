// 住所 → 緯度経度。国土交通省「位置参照情報」(大字・町丁目レベル、令和7年・19.0b版)を県ごとに読み込み、
// 「都道府県 → 市区町村 → 町丁目」の順に、いちばん長く一致する名前を探す。番地より細かい位置は分からない(町丁目の代表点)。
const PREFS = ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"];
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
const stripGun = (name) => name.replace(/^.+?郡/, ""); // 「西多摩郡瑞穂町」→「瑞穂町」(郡を書かない住所に合わせる)
// 町丁目名の比べ方:「大字」「字」を外し、数字の丁目は漢数字にそろえる
const townKey = (t) => normalize(t).replace(/^大字/, "").replace(/^字/, "");
export async function geocode(address) {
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
  return { lat: city[1].lat, lon: city[1].lon, level: "city", label: `${P.pref}${city[0]}`, pref: P.pref };
}
export const GEOCODE_CREDIT = "出典:「位置参照情報ダウンロードサービス」(国土交通省)(https://nlftp.mlit.go.jp/isj/)の大字・町丁目レベル位置参照情報(令和7年整備・19.0b版)をもとに、このツールで加工して作成";
