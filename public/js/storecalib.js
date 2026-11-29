// 実績で精度を上げる:すでにある店の住所と実際の年間売上から、この画面の予測とのずれの傾向を求め、案件の予測を補正する。
// 補正の形:売上 = k × 全国の1店あたり売上 × 場所の有利さ^d
//  ・k(この会社・この店の力):3店以上で求める。店が少ないうちは控えめにする(log k に n/(n+2) を掛ける。仮定)
//  ・d(場所の差の反映):6店以上あり、店ごとの場所の有利さに十分な違いがあるときだけ、店のデータから求める(0〜1.5の範囲)。それ以外は画面の設定のまま
//  ・確かめ方:1店ずつ外して補正を作り、外した店を予測したときのずれ(中央値)を、補正なしのずれと比べる
// 入れた売上は、この端末のこのブラウザの案件の中だけに保存し、外には送らない。
import { esc } from "./charts.js";

export const CALIB = { minLevel: 3, minSlope: 6, shrink: 2, slopeRange: [0, 1.5], minSpread: 0.1, range: [0.6, 1.5] };
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN; };
// rows:[{ actual(円), base(全国の1店あたり), idx(場所の有利さ。上限・下限をかけた値) }]
export function fitCalibration(rows, damp) {
  const ok = rows.filter((r) => r.actual > 0 && r.base > 0 && r.idx > 0), n = ok.length;
  if (n < CALIB.minLevel) return { n, fitted: false, k: 1, d: damp, slopeFitted: false };
  const y = ok.map((r) => Math.log(r.actual / r.base)), x = ok.map((r) => Math.log(r.idx));
  let d = damp, slopeFitted = false;
  if (n >= CALIB.minSlope) {
    const mx = mean(x), vx = mean(x.map((v) => (v - mx) ** 2));
    if (Math.sqrt(vx) >= CALIB.minSpread) { const my = mean(y), cov = mean(x.map((v, i) => (v - mx) * (y[i] - my))); d = Math.min(CALIB.slopeRange[1], Math.max(CALIB.slopeRange[0], cov / vx)); slopeFitted = true; }
  }
  const w = n / (n + CALIB.shrink), logk = mean(y.map((v, i) => v - d * x[i]));
  return { n, fitted: true, k: Math.exp(w * logk), kRaw: Math.exp(logk), d, slopeFitted, w };
}
export const predictWith = (r, c, damp) => (c?.fitted ? c.k * r.base * r.idx ** c.d : r.base * r.idx ** damp);
// 答え合わせ:予測と実績の比のずれ(|log 比|)の中央値を%に直す。補正後は「1店ずつ外して作った補正」での値
export function checkCalibration(rows, damp) {
  const ok = rows.filter((r) => r.actual > 0 && r.base > 0 && r.idx > 0), err = (r, c) => Math.abs(Math.log(r.actual / predictWith(r, c, damp))), pct = (v) => Math.exp(v) - 1;
  const fit = fitCalibration(ok, damp), inRange = (r, c) => { const p = predictWith(r, c, damp); return r.actual >= p * CALIB.range[0] && r.actual <= p * CALIB.range[1]; };
  const before = pct(median(ok.map((r) => err(r, null))));
  const after = ok.length >= CALIB.minLevel + 1 ? pct(median(ok.map((r, i) => err(r, fitCalibration(ok.filter((_, j) => j !== i), damp))))) : null;
  return { n: ok.length, before, after, inBefore: ok.filter((r) => inRange(r, null)).length, inAfter: fit.fitted ? ok.filter((r) => inRange(r, fit)).length : null, fit };
}
// 予測に補正をかける(売上の幅と月ごとの値もいっしょに)
export function applyCalibration(fc, fit, damp, clip) {
  if (!fit?.fitted) return fc;
  const idx = Math.min(clip[1], Math.max(clip[0], fc.index)), m = fit.k * idx ** (fit.d - damp);
  // adj(場所の有利さの売上への反映)は場所の効き目だけ(補正した傾き d)。会社ごとの水準 k は calib に分けて持つ
  return { ...fc, calib: { m, k: fit.k, d: fit.d, n: fit.n, raw: fc.annualMid }, adj: idx ** fit.d, annualMid: fc.annualMid * m, annualLow: fc.annualLow * m, annualHigh: fc.annualHigh * m, monthly: fc.monthly.map((v) => v * m) };
}
// 表計算ソフトから貼り付けた行を読む:店名・住所(または郵便番号)・年間売上(万円)・業種(省略可)。タブかカンマで区切る
const half = (s) => String(s ?? "").replace(/[０-９．，]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const splitCSV = (line) => { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map((s) => s.trim()); };
// 金額:基本は万円。「円」とだけ書いてある、または100万以上の数は円として読む。「億」は億円
export function parseYen(cell) {
  const s = half(cell).replace(/[\s¥￥]/g, ""); if (!s) return null;
  const m = s.match(/^([0-9][0-9,]*(?:\.[0-9]+)?)(億円?|万円?|円)?$/); if (!m) return null;
  const v = Number(m[1].replace(/,/g, "")); if (!Number.isFinite(v) || v <= 0) return null;
  const u = m[2] ?? ""; if (u.startsWith("億")) return v * 1e8; if (u.startsWith("万")) return v * 1e4; if (u === "円" || v >= 1e6) return v; return v * 1e4;
}
export function matchType(cell, TYPES, fallback) {
  const s = String(cell ?? "").trim(); if (!s) return fallback;
  if (TYPES[s]) return s;
  const hit = Object.entries(TYPES).find(([, t]) => t.name.includes(s) || s.includes(t.name) || t.name.split("・").some((p) => p && (s.includes(p) || p.includes(s))));
  return hit ? hit[0] : fallback;
}
export function parseStoreRows(text, TYPES, defaultType) {
  const rows = [], skipped = [];
  String(text ?? "").split(/\r?\n/).forEach((line0, i) => {
    const line = line0.trim(); if (!line) return;
    const c = line.includes("\t") ? line.split("\t").map((s) => s.trim()) : splitCSV(line);
    const actual = parseYen(c[2]);
    if (c.length < 3 || !c[1] || actual == null) { skipped.push(i + 1); return; }
    rows.push({ name: (c[0] || `店${rows.length + 1}`).slice(0, 40), address: c[1].slice(0, 120), actual, type: matchType(c[3], TYPES, defaultType) });
  });
  return { rows, skipped };
}

const man = (v) => (Math.abs(v) >= 1e8 ? `${(v / 1e8).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}億円` : `${Math.round(v / 1e4).toLocaleString("ja-JP")}万円`);
const pctTxt = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v * 100))}%`;
// 画面:店の登録(1店ずつ・まとめて貼り付け)、答え合わせの表、補正の結果と「補正を使う」
export function mountCalibration(root, { TYPES, typeOptions, computeAt, getDamp, getType, getCase, saveCase, geocode, attachSuggest, onChange }) {
  root.innerHTML = `<h2>実績で精度を上げる</h2>
    <p class="note">すでにある店の住所と、実際の年間売上を入れると、この画面の予測と比べて「ずれの傾向」を求め、この案件の予測を補正します。3店以上で補正でき、店が多いほど確かになります。入れた売上は、この端末のこのブラウザ(案件の中)だけに保存し、外には送りません。</p>
    <div class="form-grid">
      <label>店名 <input id="cb-name" type="text" placeholder="例:本店"></label>
      <label class="span2">住所または郵便番号 <input id="cb-addr" type="text" placeholder="例:東京都渋谷区神宮前4丁目、150-0001"></label>
      <label>業種 <select id="cb-type">${typeOptions}</select></label>
      <label><span class="lbl">年間売上(実績)<b id="cb-fmt"></b></span><span class="unit-in"><input id="cb-sales" type="number" inputmode="decimal" min="0" step="any"><i>万円</i></span></label></div>
    <div class="form-row"><button type="button" id="cb-add">追加して答え合わせ</button><button type="button" id="cb-pastebtn" class="secondary" aria-expanded="false">表からまとめて貼り付け</button><span id="cb-msg" class="note" role="status"></span></div>
    <div id="cb-paste" hidden><label class="wide">1行に1店。店名・住所(または郵便番号)・年間売上(万円)・業種(省略可)を、タブかカンマで区切って貼り付けてください(表計算ソフトの表をそのままコピーできます)
      <textarea id="cb-text" rows="5" placeholder="本店	東京都渋谷区神宮前4丁目	4200	カフェ&#10;新宿店	160-0022	3800"></textarea></label>
      <div class="form-row"><button type="button" id="cb-pasteadd">読み込んで答え合わせ</button></div></div>
    <div id="cb-out"></div>`;
  const $ = (id) => root.querySelector(`#${id}`);
  let stores = [], use = false, seq = 0;
  const cache = new Map();
  attachSuggest?.($("cb-addr"));
  $("cb-sales").addEventListener("input", () => { const v = Number($("cb-sales").value); $("cb-fmt").textContent = v > 0 ? man(v * 1e4) : ""; });
  const valid = (s) => s && typeof s.name === "string" && Number.isFinite(s.lat) && Number.isFinite(s.lon) && s.actual > 0 && TYPES[s.type];
  const persist = (fit) => { const c = getCase().calib ?? {}; saveCase({ calib: { ...c, stores, use, fit: fit ?? null } }, { quiet: true }); };
  const load = () => { const c = getCase().calib ?? {}; stores = Array.isArray(c.stores) ? c.stores.filter(valid) : []; use = !!c.use; };
  async function render() {
    const my = ++seq;
    if (!stores.length) { $("cb-out").innerHTML = `<p class="note">まだ登録されていません。</p>`; persist(null); onChange?.(); return; }
    $("cb-msg").textContent = "答え合わせを計算しています…";
    const damp = getDamp(), rows = [];
    for (const s of stores) { const key = `${s.lat.toFixed(5)},${s.lon.toFixed(5)},${s.type},${s.form ?? "avg"},${damp}`; let r = cache.get(key); if (!r) { r = await computeAt(s, damp); cache.set(key, r); } rows.push({ ...r, actual: s.actual, s }); }
    if (my !== seq) return;
    const chk = checkCalibration(rows, damp), fit = chk.fit, better = chk.after != null && chk.after < chk.before - 0.02;
    const verdict = !fit.fitted ? `あと${3 - chk.n}店以上入れると、補正を作れます。`
      : `この会社の店は、全国の平均的な店をもとにした予測より、全体として約${fit.k.toFixed(2)}倍の水準です(${chk.n}店の実績から。店が少ないうちは控えめに補正しています)。${fit.slopeFitted ? `場所の差の反映は、店のデータから${fit.d.toFixed(2)}乗としました。` : ""}`
        + (chk.after == null ? "1店ずつ外して確かめるには、4店以上が必要です。" : better ? "補正すると、予測のずれが小さくなりました。" : "補正しても、予測のずれは小さくなりませんでした。補正は使わないほうがよいかもしれません。");
    $("cb-out").innerHTML = `<div class="sf-city-grid cb-cards">
        <div><small>登録した店</small><b>${chk.n}店</b><i>3店以上で補正できます</i></div>
        <div><small>予測と実績の差(中央値)</small><b>±${Math.round(chk.before * 100)}%</b><i>補正なしの予測</i></div>
        <div><small>補正したときの差(中央値)</small><b>${chk.after == null ? "―" : `±${Math.round(chk.after * 100)}%`}</b><i>1店ずつ外して作った補正で確かめた値</i></div>
        <div><small>幅(0.6〜1.5倍)に入った店</small><b>${chk.inBefore}/${chk.n}店</b><i>${chk.inAfter == null ? "補正なし" : `補正後は ${chk.inAfter}/${chk.n}店`}</i></div></div>
      <p class="sf-summary cb-verdict">${esc(verdict)}</p>
      <label class="chip cb-use"><input type="checkbox" id="cb-use"${use ? " checked" : ""}${fit.fitted ? "" : " disabled"}> この案件の売上予測に補正を使う</label>
      <div class="table-scroll"><table class="verify"><tr><th>店</th><th>業種</th><th class="num">予測(補正なし)</th><th class="num">実績</th><th class="num">差</th><th class="num">補正後の予測</th><th></th></tr>
        ${rows.map((r, i) => { const p = r.base * r.idx ** damp, q = fit.fitted ? predictWith(r, fit, damp) : null; return `<tr><td>${esc(r.s.name)}<small>(${esc(r.s.label ?? r.s.address ?? "")})</small></td><td>${esc(TYPES[r.s.type].name)}</td><td class="num">${man(p)}</td><td class="num">${man(r.actual)}</td><td class="num">${pctTxt(r.actual / p - 1)}</td><td class="num">${q == null ? "―" : man(q)}</td><td><button type="button" class="chip" data-del="${i}">消す</button></td></tr>`; }).join("")}</table></div>
      <p class="note">差は「実績÷予測−1」。補正は「売上 = k × 全国の1店あたり × 場所の有利さ^d」の k(と、6店以上なら d)を、登録した店に合わせて求めます。予測は各店の業種の初期の半径で計算しています。</p>`;
    $("cb-msg").textContent = "";
    persist(fit.fitted ? { k: fit.k, d: fit.d, n: fit.n, slopeFitted: fit.slopeFitted, damp, before: chk.before, after: chk.after } : null);
    onChange?.();
  }
  const addRows = async (list) => {
    let ok = 0; const bad = [];
    for (const o of list) { const g = await geocode(o.address).catch(() => null); if (!g) { bad.push(o.name); continue; } stores.push({ name: o.name, address: o.address, label: g.label, lat: g.lat, lon: g.lon, type: o.type, form: o.form ?? "avg", actual: o.actual }); ok++; }
    await render();
    $("cb-msg").textContent = `${ok}店を追加しました。${bad.length ? `住所が見つからなかった店:${bad.slice(0, 5).join("、")}${bad.length > 5 ? " ほか" : ""}` : ""}`;
  };
  $("cb-add").onclick = () => { const name = $("cb-name").value.trim() || `店${stores.length + 1}`, address = $("cb-addr").value.trim(), v = Number($("cb-sales").value);
    if (!address) { $("cb-msg").textContent = "住所か郵便番号を入れてください。"; return; } if (!(v > 0)) { $("cb-msg").textContent = "年間売上(万円)を入れてください。"; return; }
    addRows([{ name, address, actual: v * 1e4, type: $("cb-type").value }]).then(() => { $("cb-name").value = ""; $("cb-addr").value = ""; $("cb-sales").value = ""; $("cb-fmt").textContent = ""; }).catch((e) => ($("cb-msg").textContent = `追加できませんでした:${e.message}`)); };
  $("cb-pastebtn").onclick = () => { const p = $("cb-paste"); p.hidden = !p.hidden; $("cb-pastebtn").setAttribute("aria-expanded", String(!p.hidden)); if (!p.hidden) $("cb-text").focus(); };
  $("cb-pasteadd").onclick = () => { const { rows, skipped } = parseStoreRows($("cb-text").value, TYPES, getType());
    if (!rows.length) { $("cb-msg").textContent = "読み込める行がありませんでした。店名・住所・年間売上(万円)の順に、タブかカンマで区切ってください。"; return; }
    addRows(rows).then(() => { if (skipped.length) $("cb-msg").textContent += `(読み飛ばした行:${skipped.slice(0, 8).join("、")}行目)`; $("cb-text").value = ""; }).catch((e) => ($("cb-msg").textContent = `読み込めませんでした:${e.message}`)); };
  root.addEventListener("click", (e) => { const i = e.target.closest("button[data-del]")?.dataset.del; if (i == null) return; stores = stores.filter((_, k) => k !== Number(i)); render(); });
  root.addEventListener("change", (e) => { if (e.target.id === "cb-use") { use = e.target.checked; const c = getCase().calib ?? {}; saveCase({ calib: { ...c, use } }, { quiet: true }); onChange?.(); } });
  return { reload: () => { load(); $("cb-type").value = getType(); return render(); }, refresh: () => render(), add: (s) => { stores.push(s); return render(); } };
}
