// 松竹梅の価格設計:3つのプランそれぞれに「誰向けか・何が変わるか」を一行で書き、
// お客さんの求める支援の割合から、どのプランが選ばれそうかと、提供して利益が残るかを確かめる。
import { esc } from "./charts.js";
import { field, manShort } from "./whatif.js";
import { getCase, saveCase } from "./consult-case.js";

export const TIER_ASSUMPTIONS = {
  clarity: { value: { clear: 1, some: 0.6, none: 0.2 }, note: "上のプランで何が増えるかの伝わり方。伝わらない分の人は、ひとつ下のプランを選ぶと仮定(伝わっている=全員、少し=6割、伝わっていない=2割がそのプランを選ぶ)。割合は仮定" },
  compromise: { value: { none: 0, weak: 0.05, mid: 0.1 }, note: "妥協効果(真ん中が選ばれやすくなる傾向)を入れるときの強さ。両端を選んだ人のうち、弱い=5%、中くらい=10%が真ん中へ移ると仮定。研究によって大きさがばらつくため、初めは「なし」" },
};
const NAMES = ["梅", "竹", "松"];
// 架空の動画編集講座(同じ教材・3か月・税込一括)。スライドの例をもとに作成
const DEFAULT = { plans: [
  { price: 30000, adds: "動画教材(自分で学ぶ)", who: "自分で進めたい", change: "好きな時間に、自分のペースで学べる", cost: 2000, hours: 0 },
  { price: 50000, adds: "梅の内容 + 添削3回", who: "添削してほしい", change: "自分の修正点が分かる", cost: 2000, hours: 1.5 },
  { price: 100000, adds: "竹の内容 + 個別相談2回", who: "個別に相談したい", change: "自分の目的に合わせた進め方が決まる", cost: 2000, hours: 3.5 }],
  mix: [50, 35, 15], wage: 4000, clarity: ["clear", "clear", "clear"], compromise: "none" };

// 求める支援ごとの人の割合 mix(合計1)と、各プランの伝わり方 c(0〜1)から、選ばれる割合を出す
export function tierShares(mix, c, compromise = 0) {
  const [m1, m2, m3] = mix, s = [m1, 0, 0];
  s[2] = m3 * c[2]; const toMid = m2 + m3 * (1 - c[2]); // 松の価値が伝わらない分は竹へ
  s[1] = toMid * c[1]; s[0] += toMid * (1 - c[1]);   // 竹の価値も伝わらない分は梅へ
  const k = compromise * c[1], low = s[0] * k, high = s[2] * k; // 妥協効果(仮定):両端の一部が真ん中へ
  const out = [s[0] - low, s[1] + low + high, s[2] - high], tot = out.reduce((a, b) => a + b, 0) || 1;
  return out.map((v) => v / tot);
}
// 1人あたりの利益 = 価格 − 原価 − 手間(時間×時給)
export const unitProfit = (p, wage) => p.price - p.cost - p.hours * wage;
export function tierCheck(plans, shares, wage) {
  const out = [], u = plans.map((p) => unitProfit(p, wage));
  plans.forEach((p, i) => { if (!p.who.trim() || !p.change.trim()) out.push(`${NAMES[i]}:「誰向けか」「何が変わるか」が曖昧です。ここが曖昧なら、先に内容を見直してください。`);
    if (u[i] <= 0) out.push(`${NAMES[i]}:提供すると1人あたり${manShort(-u[i])}の赤字です。`); });
  for (let i = 1; i < 3; i++) { const dp = plans[i].price - plans[i - 1].price, dc = u[i - 1] - u[i] + dp; if (dp <= 0) out.push(`${NAMES[i]}の価格が${NAMES[i - 1]}以下です。上のプランほど高くしてください。`); else if (u[i] < u[i - 1]) out.push(`${NAMES[i]}は${NAMES[i - 1]}より値段が${manShort(dp)}高いのに、増える手間と原価(${manShort(dc)})の方が大きく、1人あたりの利益が少なくなります。`); }
  if (shares[0] >= 0.6) out.push("梅ばかり選ばれる見込みです。上のプランで何が増えるのか(誰向けか・何が変わるか)が、伝わっていないのかもしれません。");
  return out;
}

const pct = (v) => `${Math.round(v * 100)}%`;
const COL = ["#4f7fd0", "#d67a2c", "#2f9a8f"];
export function mountTiers({ before }) {
  const el = document.createElement("section"); el.id = "tab-tiers"; el.className = "tab";
  const planCard = (i) => `<div class="tr-in" style="--c:${COL[i]}"><h3>${NAMES[i]}</h3><div class="form-grid num-grid">${field(`tr-price${i}`, "価格", 0, "円")}${field(`tr-cost${i}`, "1人あたりの原価", 0, "円")}${field(`tr-hours${i}`, "1人あたりの手間", 0, "時間")}</div>
    <div class="form-grid">${[["adds", "中身(増えるもの)"], ["who", "誰向け?"], ["change", "何が変わる?"]].map(([k, l]) => `<label class="span2">${l}<input id="tr-${k}${i}" type="text" maxlength="60"></label>`).join("")}
    ${i ? `<label class="span2">何が増えるかの伝わり方<select id="tr-clar${i}"><option value="clear">伝わっている</option><option value="some">少し伝わっている</option><option value="none">伝わっていない</option></select></label>` : ""}</div></div>`;
  el.innerHTML = `<div class="page-head"><h1>松竹梅の価格設計</h1><p>価格を3つ並べるだけでは、真ん中が選ばれる保証はありません。プランごとに「誰向けか・何が変わるか」を一行で書き、選ばれ方と、提供して利益が残るかまで確かめます。</p></div>
    <div class="card"><h2>3つのプラン</h2><div class="tr-ins">${[0, 1, 2].map(planCard).join("")}</div>
      <div class="form-grid num-grid">${field("tr-wage", "手間1時間あたりの人件費", 0, "円")}</div>
      <p class="note">最初の数字は、架空の動画編集講座(同じ教材・3か月・税込一括)の例です。手間は、添削や相談に1人あたり何時間かかるかです。</p></div>
    <div class="card"><h2>お客さんが求める支援</h2><div class="form-grid num-grid">${[0, 1, 2].map((i) => field(`tr-mix${i}`, `${["自分で進めたい", "添削してほしい", "個別に相談したい"][i]}人`, 0, "%")).join("")}
      <label>妥協効果(真ん中が選ばれやすくなる傾向)<select id="tr-comp"><option value="none">入れない(初めはこちら)</option><option value="weak">弱い</option><option value="mid">中くらい</option></select></label></div>
      <p class="note">割合は、口コミや問い合わせ、アンケートなど、お客さんの声で確かめた数字を入れてください。合計が100%でなくても、割合として計算します。</p></div>
    <div class="card"><h2>誰に、どのプラン?</h2><div id="tr-fig"></div><div id="tr-out"></div></div>
    <div class="card"><h2>根拠と注意</h2><ul class="facts pm-ev">
      <li><b>妥協効果</b>:2つの選択肢に、もっと極端な(高品質で高価な)3つめを足すと、もとの選択肢が「真ん中」になり選ばれやすくなる。人は両端の極端な選択肢を避けやすい(極端の回避)。ただし、上の選択肢の良さが値段の高さを大きく上回ると、逆に端(松)が選ばれやすくなる「二極化」も起きる。<small>出典:Simonson(1989)Journal of Consumer Research、Simonson & Tversky(1992)。Adler ほか(2024)Journal of Business Economics の総説で確認(一次資料で確認)</small></li>
      <li><b>実験ではよく確かめられている</b>:142件の実験をまとめた分析では、真ん中が選ばれやすい傾向ははっきり出た。比べる点が多い、数字で表せない特徴がある、上位版の質が高い、実用品である、といった場合に起きやすい。<small>出典:Neumann・Böckenholt・Sinha(2016)Journal of Consumer Psychology 26(2)(要旨で確認)</small></li>
      <li><b>ただし、平均の大きさははっきりしない</b>:83研究・約96万回の選択をまとめた新しい分析では、平均してはっきり確かめられたのは「おとり効果」で、妥協効果の平均的な証拠は限られ、実験ごとのばらつきが大きかった。<small>出典:「Where are the context effects?」PsyArXiv の予稿(要旨で確認)</small></li>
      <li><b>「松竹梅は2:5:3で選ばれる」という数字</b>は、解説記事に出てきますが、元の調査が示されておらず、今回は確認できませんでした。</li>
      <li>このため、この画面の計算は「誰向けのプランを、どれだけの人が求めているか」を土台にし、妥協効果は初めは入れていません。</li></ul>
      <p class="note">伝わり方と妥協効果の割合は仮定です。${esc(TIER_ASSUMPTIONS.clarity.note)}。${esc(TIER_ASSUMPTIONS.compromise.note)}。</p></div>`;
  before.parentNode.insertBefore(el, before);
  const $ = (id) => el.querySelector(`#${id}`);
  const read = () => ({ plans: [0, 1, 2].map((i) => ({ price: Number($(`tr-price${i}`).value) || 0, cost: Number($(`tr-cost${i}`).value) || 0, hours: Number($(`tr-hours${i}`).value) || 0, adds: $(`tr-adds${i}`).value, who: $(`tr-who${i}`).value, change: $(`tr-change${i}`).value })),
    mix: [0, 1, 2].map((i) => Math.max(0, Number($(`tr-mix${i}`).value) || 0)), wage: Number($("tr-wage").value) || 0, clarity: ["clear", $("tr-clar1").value, $("tr-clar2").value], compromise: $("tr-comp").value });
  const write = (d) => { d.plans.forEach((p, i) => { for (const k of ["price", "cost", "hours", "adds", "who", "change"]) $(`tr-${k}${i}`).value = p[k] ?? ""; });
    d.mix.forEach((v, i) => ($(`tr-mix${i}`).value = v)); $("tr-wage").value = d.wage; $("tr-clar1").value = d.clarity[1]; $("tr-clar2").value = d.clarity[2]; $("tr-comp").value = d.compromise; };
  const fmtAll = () => { for (const b of el.querySelectorAll("[data-fmt]")) { const v = Number($(b.dataset.fmt)?.value); b.textContent = Number.isFinite(v) && v ? manShort(v) : ""; } };
  const draw = () => { const d = read(), tot = d.mix.reduce((a, b) => a + b, 0) || 1, mix = d.mix.map((v) => v / tot);
    const c = d.clarity.map((k, i) => (d.plans[i].change.trim() ? TIER_ASSUMPTIONS.clarity.value[k] : TIER_ASSUMPTIONS.clarity.value.none));
    const sh = tierShares(mix, c, TIER_ASSUMPTIONS.compromise.value[d.compromise]), u = d.plans.map((p) => unitProfit(p, d.wage));
    const per100 = sh.map((s, i) => s * 100 * u[i]), sum = per100.reduce((a, b) => a + b, 0), avgPrice = sh.reduce((a, s, i) => a + s * d.plans[i].price, 0), warn = tierCheck(d.plans, sh, d.wage);
    // 図:スライドの「誰に、どのプラン?」を、入れた内容で描き直す(求める支援 → プラン → 選ばれる割合と利益)
    $("tr-fig").innerHTML = `<div class="tr-cards">${d.plans.map((p, i) => `<div class="tr-card" style="--c:${COL[i]}"><div class="tr-name">${NAMES[i]}</div><div class="tr-price">${manShort(p.price)}</div>
      <div class="tr-row"><small>中身</small><span>${esc(p.adds || "―")}</span></div><div class="tr-row"><small>誰向け?</small><span>${esc(p.who || "未記入")}</span></div><div class="tr-row"><small>何が変わる?</small><span class="${p.change.trim() ? "" : "tr-empty"}">${esc(p.change || "未記入(曖昧なら内容を見直す)")}</span></div>
      <div class="tr-meter"><i style="width:${sh[i] * 100}%"></i></div><div class="tr-nums"><b>選ばれる ${pct(sh[i])}</b><span>1人あたり利益 ${manShort(u[i])}</span></div></div>`).join("")}</div>`;
    $("tr-out").innerHTML = `<div class="analysis"><p class="a-headline">お客さん100人あたり、梅${pct(sh[0])}・竹${pct(sh[1])}・松${pct(sh[2])}が選ばれる見込みで、平均の客単価は${manShort(avgPrice)}、利益は${manShort(sum)}です。</p>
      ${warn.length ? `<ul class="tr-warn">${warn.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : `<p>3つとも「誰向けか・何が変わるか」が書かれていて、どのプランも提供して利益が残ります。</p>`}
      <p class="a-note">選ばれる割合は「求める支援の割合」と「何が増えるかの伝わり方」からの試算です(妥協効果:${{ none: "入れない", weak: "弱い", mid: "中くらい" }[d.compromise]})。実際の申込みの割合と比べて、ずれたところの内容や伝え方を見直してください。</p></div>`;
    return d; };
  const save = () => saveCase({ tiers: read() }, { quiet: true });
  const fill = () => { const t = getCase().tiers, d = t && Array.isArray(t.plans) && t.plans.length === 3 ? { ...DEFAULT, ...t } : DEFAULT; write(d); fmtAll(); draw(); };
  el.addEventListener("input", () => { fmtAll(); draw(); save(); });
  el.addEventListener("lab:open", fill);
  document.addEventListener("case:change", () => { if (el.classList.contains("active")) fill(); });
  write(DEFAULT); fmtAll();
  return { tabs: [["tiers", "松竹梅の価格設計"]] };
}
