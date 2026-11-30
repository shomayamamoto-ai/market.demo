// もしもの収支:月ごとの売上・費用・借入から、36か月の損益と資金繰りを計算し、
// 「価格を上げたら」「客が減ったら」「人を増やしたら」「賃上げしたら」などの変更を、基準と並べて比べる。
import { esc, multiLine } from "./charts.js";
import { monthlyPayment } from "./report.js";
import { MARKET_ASSUMPTIONS } from "./market.js";
import { getCase, saveCase } from "./consult-case.js";

export const WHATIF_ASSUMPTIONS = {
  welfare: { value: 0.15, note: "人件費にかかる会社負担の社会保険料など(法定福利費)の割合。健康保険・厚生年金・雇用保険・労災保険などの会社負担の合計はおよそ15〜16%(2025年度の料率から計算した目安)" },
  elasticity: { value: MARKET_ASSUMPTIONS.brandElasticity.value, note: "価格を1%上げたとき、客が何%減るか。商品ブランドの価格弾力性のメタ分析の平均 2.62(Bijmolt ほか 2005)。業種や、競合の値段の動きで大きく変わる" },
};
// 36か月の計算。p = 入力、w = もしもの変更
export function simulatePL(p, w = {}) {
  const months = 36, e = w.elasticity ?? WHATIF_ASSUMPTIONS.elasticity.value, price = (w.price ?? 0) / 100, cust = (w.customers ?? 0) / 100;
  const volume = (1 + price) ** -e * (1 + cust), revenueF = (1 + price) * volume; // 価格を上げると1人あたりは増え、客は減る
  const cogsRate = Math.min(0.95, Math.max(0, (p.cogs ?? 35) / 100 + (w.cogsPt ?? 0) / 100) / (1 + price)); // 値上げした分、売上に対する原価の割合は下がる
  const staff = Math.max(0, (p.staff ?? 0) + (w.staff ?? 0)), wage = (p.wage ?? 0) * (1 + (w.wageUp ?? 0) / 100), labor = staff * wage * (1 + WHATIF_ASSUMPTIONS.welfare.value);
  const rent = (p.rent ?? 0) * (1 + (w.rentChange ?? 0) / 100), other = p.other ?? 0, season = p.season ?? Array(12).fill(1), sAvg = season.reduce((a, b) => a + b, 0) / 12;
  const loanPay = p.loan > 0 ? monthlyPayment(p.loan, p.rate ?? 0, p.years ?? 5) : 0;
  let cash = (p.cash ?? 0) + (p.loan ?? 0) - (p.invest ?? 0), debt = p.loan ?? 0, minCash = cash, minAt = 0, payback = null, cum = -(p.invest ?? 0);
  const rows = [];
  for (let t = 0; t < months; t++) {
    const sales = (p.sales ?? 0) * (season[t % 12] / sAvg) * (1 + (p.growth ?? 0) / 100) ** (t / 12) * revenueF;
    const interest = debt * (p.rate ?? 0) / 100 / 12, principal = debt > 0 ? Math.min(debt, loanPay - interest) : 0; debt -= principal;
    const profit = sales * (1 - cogsRate) - labor - rent - other - interest; // 営業外の利息まで引いた、毎月のもうけ(減価償却は入れていない)
    cash += profit - principal; cum += profit;
    if (cash < minCash) { minCash = cash; minAt = t + 1; }
    if (payback == null && cum >= 0) payback = t + 1;
    rows.push({ t: t + 1, sales, profit, cash });
  }
  const fixed = labor + rent + other, breakEven = fixed / Math.max(0.05, 1 - cogsRate);
  const year = (k, y) => rows.slice(12 * y, 12 * y + 12).reduce((a, r) => a + r[k], 0);
  return { rows, breakEven, minCash, minAt, payback, fixed, cogsRate, volume, revenueF, year1: { sales: year("sales", 0), profit: year("profit", 0) }, year3: { sales: year("sales", 2), profit: year("profit", 2) }, labor, loanPay };
}

const yen = (v) => `${Math.round(v).toLocaleString("ja-JP")}円`;
const man = (v) => `${(v / 1e4).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}万円`;
// 入力欄:[キー, 項目名, 初期値, 単位]。単位は入力欄の右に出す(項目ごとの補足は表の下にまとめ、入力欄の高さと位置をそろえる)
const F = [["sales", "月の売上(基準)", 3000000, "円"], ["growth", "売上の伸び(年)", 0, "%"], ["cogs", "売上原価率", 35, "%"], ["staff", "人数(常勤換算)", 4, "人"], ["wage", "1人あたりの月給", 250000, "円"],
  ["rent", "家賃(月)", 300000, "円"], ["other", "その他の固定費(月)", 300000, "円"], ["invest", "初期投資", 10000000, "円"], ["loan", "借入額", 8000000, "円"], ["rate", "金利(年)", 2, "%"], ["years", "返済年数", 7, "年"], ["cash", "手元資金", 3000000, "円"]];
const W = [["price", "価格の変更", 0, "%"], ["customers", "客数の変化", 0, "%"], ["staff", "人数の増減", 0, "人"], ["wageUp", "賃上げ", 0, "%"], ["rentChange", "家賃の変化", 0, "%"], ["cogsPt", "原価率の変化", 0, "ポイント"]];
export const field = (id, label, v, unit) => `<label><span class="lbl">${esc(label)}${unit === "円" ? `<b data-fmt="${id}"></b>` : ""}</span><span class="unit-in"><input id="${id}" type="number" inputmode="decimal" value="${v}" step="any"><i>${esc(unit)}</i></span></label>`;
export const manShort = (v) => (Math.abs(v) >= 1e8 ? `${(v / 1e8).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}億円` : Math.abs(v) >= 1e4 ? `${(v / 1e4).toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万円` : `${Math.round(v).toLocaleString("ja-JP")}円`);
export function mountWhatIf({ before }) {
  const el = document.createElement("section"); el.id = "tab-whatif"; el.className = "tab";
  el.innerHTML = `<div class="page-head"><h1>もしもの収支</h1><p>月ごとの売上・費用・借入から、36か月の損益と資金繰りを計算します。「価格を上げたら」「客が減ったら」「人を増やしたら」などを、基準と並べて比べます。</p></div>
    <div class="card"><h2>基準の数字</h2><div class="form-grid num-grid">${F.map(([k, l, v, u]) => field(`wf-${k}`, l, v, u)).join("")}</div>
      <p class="note">売上原価率は材料・仕入れの割合、人数はパート・アルバイトを常勤に換算した人数、その他の固定費は水道光熱・広告・システムなどです。</p><p class="note" id="wf-from"></p></div>
    <div class="card"><h2>もし〇〇だったら</h2><div class="form-grid num-grid">${W.map(([k, l, v, u]) => field(`wif-${k}`, l, v, u)).join("")}
      <label>価格への客の反応 <select id="wif-e"><option value="${WHATIF_ASSUMPTIONS.elasticity.value}">研究の平均(1%値上げで${WHATIF_ASSUMPTIONS.elasticity.value}%減)</option><option value="1">弱め(1%で1%減)</option><option value="0.5">とても弱い(固定客が多い)</option><option value="0">反応しない</option></select></label></div>
      <div id="wf-out"></div></div>`;
  before.parentNode.insertBefore(el, before);
  const $ = (id) => el.querySelector(`#${id}`);
  const read = () => Object.fromEntries(F.map(([k]) => [k, Number($(`wf-${k}`).value) || 0]));
  const readW = () => ({ ...Object.fromEntries(W.map(([k]) => [k, Number($(`wif-${k}`).value) || 0])), elasticity: Number($("wif-e").value) });
  const fill = () => { const c = getCase(), s = c.store?.forecast;
    if (c.pl) for (const [k] of F) if (c.pl[k] != null) $(`wf-${k}`).value = c.pl[k];
    if (s?.monthlyMid && !(c.pl?.salesFromUser)) $("wf-sales").value = Math.round(s.monthlyMid);
    $("wf-from").textContent = s ? `店舗の売上予測(${s.label ?? ""})の中間の値と月ごとの波を使っています。自分で直すと、その値が優先されます。` : "店舗の売上予測を使うと、売上と月ごとの波が自動で入ります。"; };
  const draw = () => {
    const p = read(), c = getCase(); p.season = c.store?.forecast?.season ?? null;
    const base = simulatePL(p), alt = simulatePL(p, readW());
    saveCase({ pl: { ...p, season: undefined } }, { quiet: true });
    const d = (a, b) => `${b - a >= 0 ? "+" : ""}${man(b - a)}`;
    $("wf-out").innerHTML = `<div class="analysis"><div class="a-cards">
        <div class="a-card"><small>1年目の売上</small><b>${man(alt.year1.sales)}</b> <i>基準 ${man(base.year1.sales)}(${d(base.year1.sales, alt.year1.sales)})</i></div>
        <div class="a-card"><small>1年目のもうけ</small><b>${man(alt.year1.profit)}</b> <i>基準 ${man(base.year1.profit)}(${d(base.year1.profit, alt.year1.profit)})</i></div>
        <div class="a-card"><small>損益分岐点の売上(月)</small><b>${man(alt.breakEven)}</b> <i>固定費 ${man(alt.fixed)}/月</i></div>
        <div class="a-card"><small>手元資金がいちばん少ない月</small><b>${man(alt.minCash)}</b> <i>${alt.minAt ? `${alt.minAt}か月目` : "開業直後(初期投資を払った直後)"}${alt.minCash < 0 ? "。資金が足りなくなります" : ""}</i></div>
        <div class="a-card"><small>初期投資を取り戻す月</small><b>${alt.payback ? `${alt.payback}か月目` : "36か月では戻らない"}</b> <i>基準 ${base.payback ? `${base.payback}か月目` : "戻らない"}</i></div></div>
      <h3>毎月のもうけ</h3>${multiLine([{ name: "基準", color: "#888", points: base.rows.map((r) => ({ x: r.t, y: r.profit / 1e4 })) }, { name: "もしも", color: "#b4473b", points: alt.rows.map((r) => ({ x: r.t, y: r.profit / 1e4 })) }], { xLabel: "月", fmt: (v) => `${v.toFixed(0)}万` })}
      <h3>手元資金</h3>${multiLine([{ name: "基準", color: "#888", points: base.rows.map((r) => ({ x: r.t, y: r.cash / 1e4 })) }, { name: "もしも", color: "#2f6fd0", points: alt.rows.map((r) => ({ x: r.t, y: r.cash / 1e4 })) }], { xLabel: "月", fmt: (v) => `${v.toFixed(0)}万` })}
      <p class="a-note">価格を変えたときの客数は、価格の弾力性で計算しています(${Number(readW().elasticity).toFixed(2)}、客数は ${((alt.volume - 1) * 100).toFixed(1)}%、売上は ${((alt.revenueF - 1) * 100).toFixed(1)}%)。人件費には会社負担の社会保険料など約15%を足しています。税金と減価償却は入れていません。借入の返済は元利均等(毎月 ${yen(alt.loanPay)})です。</p></div>`;
  };
  // 金額の入力欄の横に「300万円」のように読みやすい形で出す
  const fmtAll = () => { for (const b of el.querySelectorAll("[data-fmt]")) { const v = Number($(b.dataset.fmt)?.value); b.textContent = Number.isFinite(v) && v ? manShort(v) : ""; } };
  el.addEventListener("input", (e) => { if (e.target.id === "wf-sales") saveCase({ pl: { ...read(), salesFromUser: true } }, { quiet: true }); fmtAll(); draw(); });
  el.addEventListener("lab:open", () => { fill(); fmtAll(); draw(); });
  document.addEventListener("case:change", () => { if (el.classList.contains("active") || el.offsetParent) { fill(); fmtAll(); draw(); } });
  fmtAll();
  return { tabs: [["whatif", "もしもの収支"]] };
}
