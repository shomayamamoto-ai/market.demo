// 商品ページの閲覧(GV)と回遊:売れ筋(目玉商品)の閲覧を広告で増やし、育成中の商品へ流れた分まで含めて、
// 広告の成果(ROAS=広告のあとの売上÷広告費)を「その商品だけ」と「カテゴリ全体」で比べる。売り場はトグルで切り替える。
import { esc } from "./charts.js";
import { field, manShort } from "./whatif.js";
import { getCase, saveCase } from "./consult-case.js";

// 売り場ごとの言葉と、広告の成果に数える期間。数字は公式資料で確かめられたものだけ入れる
export const PLATFORMS = {
  amazon: { label: "Amazon", short: "詳細ページの閲覧", gv: "商品詳細ページの閲覧数(Detail page views)", other: "広告を押した人が買った、ほかの商品の売上(Sales (halo))", window: 7,
    rule: "スポンサープロダクト広告は、出品者(セラー)は広告を押してから7日以内の購入を数え、自分が売るほかの商品の購入も含める。ベンダーは14日以内で、同じブランドのほかの商品(ブランドハロー)を含める。スポンサーブランド広告・ディスプレイ広告も14日以内で、ブランドハローを含める",
    note: "Amazon広告は「詳細ページの閲覧は、買い物客が検討しているサイン」と説明している。過去365日にそのブランドで買っていない人の購入は、新規顧客の購入(new-to-brand)として別に数える",
    src: "Amazon広告ヘルプ「Ad campaign attribution」「Purchased product report for Sponsored Products」(2026年11月に確認)" },
  rakuten: { label: "楽天市場", short: "商品ページの閲覧", gv: "商品ページの閲覧数・アクセス人数(店舗の管理画面のアクセス分析)", other: "広告を経由した、ほかの商品の売上", window: null,
    rule: "楽天市場の広告(RPPなど)が、何時間・何日以内の購入を成果に数えるかは、店舗の管理画面(RMS)の説明で確かめてください。公開されている公式資料では確認できませんでした",
    note: "期間は管理画面の表示に合わせて、下の「成果に数える期間」に入れてください", src: "" },
  own: { label: "自社サイト", short: "商品ページの表示", gv: "商品ページの表示回数(アクセス解析の「商品の表示」)", other: "同じ人があとから買った、ほかの商品の売上", window: null,
    rule: "何日以内の購入を広告の成果に数えるかは、使っている広告やアクセス解析の設定で決まります(自分で決められることが多い)", note: "", src: "" },
  general: { label: "一般論", short: "商品ページの閲覧", gv: "商品ページの閲覧数(GV)", other: "ほかの商品の売上", window: null,
    rule: "売り場ごとに、何日以内の購入を広告の成果に数えるかが違います。期間が短いほど、あとから買う商品の売上は成果に入りません", note: "", src: "" },
};
export const GV_ASSUMPTIONS = {
  delay: { value: "指数分布", note: "あとから買う人が、平均の日数で散らばって買うと仮定(はじめの数日に多く、だんだん減る)。実際の分布は売り場のレポートで確かめる" },
  defaults: { value: "仮の値", note: "最初に入っている数字は説明用の仮の値。自社の数字に置き換えて使う" },
};
const IN = [["ad", "広告費(月)", 100000, "円"], ["cpc", "1クリックの費用", 50, "円"], ["starPrice", "売れ筋の価格", 3000, "円"], ["starCvr", "売れ筋の購入率", 10, "%"], ["starMargin", "売れ筋の粗利率", 40, "%"],
  ["hop", "回遊率(育成中の商品も見る割合)", 30, "%"], ["nurPrice", "育成中の商品の価格", 8000, "円"], ["nurCvr", "その場で買う率", 2, "%"], ["later", "あとから買う率", 6, "%"], ["laterDays", "買うまでの平均日数", 14, "日"],
  ["nurMargin", "育成中の商品の粗利率", 45, "%"], ["window", "成果に数える期間", 7, "日"]];
const PCT = new Set(["starCvr", "starMargin", "hop", "nurCvr", "later", "nurMargin"]);

// あとから買う人が平均 meanDays 日で買うとき(指数分布と仮定)、window 日以内に入る割合
export const inWindow = (window, meanDays) => (meanDays > 0 ? 1 - Math.exp(-Math.max(0, window) / meanDays) : 1);
// p は割合を 0〜1 で受け取る
export function gvFlow(p) {
  const views = p.cpc > 0 ? p.ad / p.cpc : 0, starBuy = views * p.starCvr, hop = views * p.hop, nowBuy = hop * p.nurCvr, laterBuy = hop * p.later, share = inWindow(p.window, p.laterDays);
  const starSales = starBuy * p.starPrice, nurNow = nowBuy * p.nurPrice, nurLater = laterBuy * p.nurPrice;
  const view = (nur) => { const sales = starSales + nur, gross = starSales * p.starMargin + nur * p.nurMargin;
    return { sales, roas: p.ad > 0 ? sales / p.ad : 0, profit: gross - p.ad, breakeven: gross > 0 ? sales / gross : null }; };
  return { views, starBuy, hop, nowBuy, laterBuy, share, starSales, nurNow, nurLater, product: view(0), counted: view(nurNow + nurLater * share), all: view(nurNow + nurLater) };
}

const pct = (v) => `${Math.round(v * 100).toLocaleString("ja-JP")}%`, n0 = (v) => Math.round(v).toLocaleString("ja-JP");
// 図:目玉商品 → 回遊 → 育成(スライドの3つの箱を、入れた数字で描き直す)
function flowSvg(r, P) {
  const box = (x, head, title, l1, l2, col) => `<g transform="translate(${x} 0)"><rect x="0" y="0" width="250" height="150" rx="14" style="fill:var(--surface);stroke:${col};stroke-width:2"/><rect x="0" y="0" width="250" height="34" rx="14" fill="${col}"/><rect x="0" y="20" width="250" height="14" fill="${col}"/>
    <text x="125" y="23" text-anchor="middle" style="fill:#fff;font-size:15px;font-weight:800">${esc(head)}</text><text x="125" y="66" text-anchor="middle" style="fill:var(--ink);font-size:17px;font-weight:800">${esc(title)}</text>
    <text x="125" y="98" text-anchor="middle" style="fill:var(--ink);font-size:14px">${esc(l1)}</text><text x="125" y="124" text-anchor="middle" style="fill:var(--sub);font-size:13px">${esc(l2)}</text></g>`;
  const arrow = (x) => `<path d="M${x} 60 l14 15 l-14 15" style="fill:none;stroke:var(--sub);stroke-width:4;stroke-linecap:round;stroke-linejoin:round"/>`;
  return `<svg class="pm-fig" viewBox="0 0 830 150" role="img" aria-label="目玉商品から回遊、育成への流れ">
    ${box(0, "目玉商品", "売れ筋商品", `閲覧 ${n0(r.views)}回 → 購入 ${n0(r.starBuy)}件`, `${P.short}を広告で増やす`, "#d26a2c")}${arrow(266)}
    ${box(290, "回遊", "お客様の回遊", `育成中の商品へ ${n0(r.hop)}回`, `回遊率 ${pct(r.views ? r.hop / r.views : 0)}`, "#c27a2c")}${arrow(556)}
    ${box(580, "育成", "育成中の商品", `その場で ${n0(r.nowBuy)}件・あとから ${n0(r.laterBuy)}件`, `あとからのうち期間内 ${pct(r.share)}`, "#a86a1c")}</svg>`;
}
// ROASの棒:商品だけ/カテゴリ全体(期間内)/期間外も含む。黒字に必要なROASの線を引く
function roasBars(r) {
  const rows = [["売れ筋だけ", r.product], ["カテゴリ全体(成果に数える期間内)", r.counted], ["カテゴリ全体(期間外の購入も含む)", r.all]], max = Math.max(...rows.map(([, v]) => Math.max(v.roas, v.breakeven ?? 0)), 1e-9) * 1.1;
  return `<div class="pm-bars">${rows.map(([k, v]) => `<div class="pm-bar"><span class="pm-k">${esc(k)}</span><span class="pm-track"><i style="width:${(v.roas / max) * 100}%" class="${v.breakeven != null && v.roas >= v.breakeven ? "ok" : "ng"}"></i>${v.breakeven != null ? `<b style="left:${(v.breakeven / max) * 100}%" title="黒字に必要なROAS"></b>` : ""}</span><span class="pm-v">${pct(v.roas)}<small>${Math.abs(v.profit) < 1 ? "収支0円" : `${v.profit > 0 ? "黒字" : "赤字"} ${manShort(Math.abs(v.profit))}`}</small></span></div>`).join("")}
    <p class="a-note">縦の線は、粗利から広告費を引いて0円になるROAS(黒字に必要なROAS)。棒が線を越えれば黒字です。</p></div>`;
}

export function mountGvFlow({ before }) {
  const el = document.createElement("section"); el.id = "tab-gvflow"; el.className = "tab";
  el.innerHTML = `<div class="page-head"><h1>商品ページの閲覧と回遊</h1><p>比べて選ぶのに時間がかかる商品は、まず見てもらうことが、あとの購入につながります。売れ筋の閲覧(GV)を広告で増やし、育成中の商品へ流れた分まで含めて、広告の成果(ROAS)をカテゴリ全体で見ます。</p></div>
    <div class="card"><h2>売り場</h2><div class="sf-seg pm-seg" role="tablist" aria-label="売り場">${Object.entries(PLATFORMS).map(([k, v]) => `<button type="button" role="tab" data-p="${k}" aria-selected="false">${esc(v.label)}</button>`).join("")}</div>
      <dl class="pm-dl" id="gv-plat"></dl></div>
    <div class="card"><h2>数字を入れる</h2><div class="form-grid num-grid">${IN.map(([k, l, v, u]) => field(`gv-${k}`, l, v, u)).join("")}</div>
      <p class="note">最初の数字は説明用の仮の値です。売り場のレポートの数字に置き換えてください。回遊率は「売れ筋を見た人のうち、育成中の商品のページも見た人の割合」です。</p></div>
    <div class="card"><h2>目玉商品 → 回遊 → 育成</h2><div id="gv-fig" class="pm-figwrap"></div><div id="gv-out"></div></div>
    <div class="card"><h2>根拠と注意</h2><ul class="facts pm-ev">
      <li><b>見てもらうこと=検討のサイン</b>:Amazon広告は、商品詳細ページの閲覧を「買い物客が検討しているサイン」と説明し、広告を押した人がほかの商品を買った分も成果に数えます(出品者は7日以内、ベンダーやブランド広告は14日以内)。<small>出典:Amazon広告ヘルプ「Ad campaign attribution」「Purchased product report for Sponsored Products」(一次資料で確認)</small></li>
      <li><b>広告は、似たほかの商品の売上も動かす</b>:飲食店の検索サイトでの11回の実験(約19万人)では、広告が、載せていない似た店(競合を含む)の売上も増やした。広告を見る回数が少ないときほど、この「こぼれ」が大きかった。<small>出典:Sahni(2016)Journal of Marketing Research。スタンフォード大学の解説で確認(論文本体は未確認)</small></li>
      <li><b>ROASは「広告のあとに起きた売上」で、広告のおかげとは限らない</b>:eBayの検索広告では、ふつうの集計だとROI(投資の回収率)が1,400%を超えて見えたが、広告を止める地域を作った実験ではマイナス63%(95%の幅:マイナス124%〜マイナス3%)だった。広告がなくても買う常連の購入が、広告の成果に数えられていたため。<small>出典:Blake・Nosko・Tadelis(2014)NBER Working Paper 20171/Econometrica 2015(一次資料で確認)</small></li>
      <li><b>このため、カテゴリ全体のROASも「本当の効果」の上限の目安</b>です。本当の効果は、広告を止める週や地域を作って、止めなかった方と比べると分かります。</li></ul>
      <p class="note">あとから買う人の散らばり方は仮定です(${esc(GV_ASSUMPTIONS.delay.note)})。</p></div>`;
  before.parentNode.insertBefore(el, before);
  const $ = (id) => el.querySelector(`#${id}`);
  let plat = "amazon";
  const read = () => Object.fromEntries(IN.map(([k]) => { const v = Number($(`gv-${k}`).value) || 0; return [k, PCT.has(k) ? v / 100 : v]; }));
  const fmtAll = () => { for (const b of el.querySelectorAll("[data-fmt]")) { const v = Number($(b.dataset.fmt)?.value); b.textContent = Number.isFinite(v) && v ? manShort(v) : ""; } };
  const setPlat = (k, { keepWindow = false } = {}) => { plat = k; const P = PLATFORMS[k];
    for (const b of el.querySelectorAll(".pm-seg button")) b.setAttribute("aria-selected", String(b.dataset.p === k));
    if (!keepWindow && P.window != null) $("gv-window").value = P.window;
    $("gv-plat").innerHTML = [["GV(閲覧)にあたる数字", P.gv], ["回遊の成果にあたる数字", P.other], ["成果に数える期間", P.rule], ["メモ", P.note], ["出典", P.src]].filter(([, v]) => v).map(([k2, v]) => `<dt>${esc(k2)}</dt><dd>${esc(v)}</dd>`).join(""); };
  const draw = () => { const p = read(), r = gvFlow(p), P = PLATFORMS[plat];
    $("gv-fig").innerHTML = flowSvg(r, P);
    const lift = r.product.roas > 0 ? r.counted.roas / r.product.roas : 0, turn = r.product.profit <= -1 && r.counted.profit >= 0;
    $("gv-out").innerHTML = `<div class="analysis"><p class="a-headline">広告費${manShort(p.ad)}で、売れ筋だけを見るとROASは${pct(r.product.roas)}。育成中の商品へ流れた分まで含めると、成果に数える期間(${n0(p.window)}日)内で${pct(r.counted.roas)}${lift > 0 ? `(${lift.toFixed(2)}倍)` : ""}、期間外の購入も含めると${pct(r.all.roas)}です。</p>
      ${roasBars(r)}
      <p>${turn ? "売れ筋だけを見ると赤字ですが、育成中の商品の売上まで入れると黒字です。売れ筋の広告を「赤字だから止める」前に、カテゴリ全体で見てください。" : r.counted.profit <= -1 ? "カテゴリ全体で見ても赤字です。1クリックの費用・回遊率・購入率のどれを動かせば黒字になるかを試してください。" : Math.abs(r.product.profit) < 1 ? "売れ筋だけで、ちょうど収支0円です。育成中の商品の売上の分が、上乗せの利益になります。" : "売れ筋だけでも黒字です。"}
      あとから買う人のうち、成果に数える期間に入るのは${pct(r.share)}です(平均${n0(p.laterDays)}日で買うと仮定)。期間が短い売り場ほど、育成中の商品の売上は成果に表れにくくなります。</p></div>`; };
  const save = () => saveCase({ gv: { plat, ...Object.fromEntries(IN.map(([k]) => [k, Number($(`gv-${k}`).value) || 0])) } }, { quiet: true });
  const fill = () => { const g = getCase().gv; if (g) for (const [k] of IN) if (g[k] != null) $(`gv-${k}`).value = g[k]; setPlat(PLATFORMS[g?.plat] ? g.plat : "amazon", { keepWindow: !!g }); };
  el.querySelector(".pm-seg").onclick = (e) => { const k = e.target.closest("button")?.dataset.p; if (k) { setPlat(k); draw(); save(); } };
  el.addEventListener("input", () => { fmtAll(); draw(); save(); });
  el.addEventListener("lab:open", () => { fill(); fmtAll(); draw(); });
  document.addEventListener("case:change", () => { if (el.classList.contains("active")) { fill(); fmtAll(); draw(); } });
  setPlat("amazon"); fmtAll();
  return { tabs: [["gvflow", "商品ページの閲覧と回遊"]] };
}
