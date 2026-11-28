// ステルス値上げ(シュリンクフレーション)の村:住民1000人と屋台8軒。材料費が上がる中で、
// 正直に値段を上げる店と、値段はそのまま中身を減らす店が競う。住民は中身の減り方に気づきにくく(研究では、値段の変化より中身の変化への反応がずっと小さい)、
// 気づいた人はその店を信用しなくなり、疑いがほかの店にも広がる(レモン市場)。「100gあたりの単価表示」と「物価に見合った賃上げ」の2つのルールで、何が変わるかを試す。
import { makeRng, clamp } from "./rng.js";
import { thin } from "./stage3d.js";

export const SHRINK_ASSUMPTIONS = {
  people: { value: 1000, note: "住民の数。参考にした実験と同じ" },
  stalls: { value: 8, note: "屋台の数。参考にした実験と同じ" },
  start: { value: { content: 100, price: 130, cost: 1.0 }, note: "最初の中身(g)、値段(円)、1gあたりの材料費(円)。利益は1個30円。仮定" },
  inflation: { value: 1.5, note: "材料費が上がる割合(%/月)。最初の24か月だけ上がり、合計で約43%上がる。2022〜24年の日本の食料品の値上がり(消費者物価の食料は約+15〜20%)より強めの仮定" },
  need: { value: 3000, note: "住民1人が1か月に必要な量(g)。仮定" },
  budget: { value: 3900, note: "住民1人が1か月にこの食べ物に使える額(円)。最初の値段で必要量をちょうど買える額。仮定" },
  sizeSense: { value: 0.25, note: "気づいていない住民の、中身の変化に対する反応の大きさ(値段の変化への反応を1としたとき)。消費者は値段の変化に、中身の変化の約4倍反応するという米国の研究(Çakır & Balagtas 2014)の値として知られているが、原文は確認できていない(接続できないサイトにあるため)。仮定に近い値として扱う" },
  priceSense: { value: 6, note: "値段への反応の強さ(店の選び方のロジットモデルの係数)。仮定" },
  notice: { value: 0.38, note: "中身が減った店で買った住民が、その月に減ったことに気づく確率 = この値 × 減った割合 × 3。物価の上昇を感じた理由に「価格は同じでも内容量が減った商品が増えた」を挙げた人が52.4%(ニッセイ基礎研究所の調査、2022年9月、2,215人。久我 2023 流通情報 No.560)に合わせ、第1実験の12か月目に気づいている住民が約5割になる値にした" },
  distrust: { value: 0.35, note: "気づいた住民の、その店への信用(1が満点)。仮定" },
  spill: { value: 0.03, note: "1軒で気づいたとき、ほかの店すべてへの信用が下がる割合(疑いの広がり)。第3実験では0.25。仮定" },
  shrinkFloor: { value: 0.35, note: "中身はここまでしか減らせない(最初の35%)。仮定" },
  fixed: { value: 100000, note: "屋台1軒の1か月の固定費(円、場所代・人件費など)。8軒で客を均等に分けると、少しだけ利益が出る水準。仮定" },
  bust: { value: -150000, note: "手元のお金がこれを下回ると店をたたむ。仮定" },
  calibration: { value: "参考にした実験の結果の傾向(正直な店が先につぶれる、チキンレースで中身が限界まで減る、ルールで正直な店が残る)に合うよう、仮定の値を決めた", note: "数値の一致ではなく、傾向の再現です" },
};

export const shrink = {
  key: "shrink", title: "ステルス値上げの村", years: 36, xLabel: "月", runs: 30, initial: "honest",
  lead: "材料費が上がるとき、正直に値段を上げる店と、こっそり中身を減らす店のどちらが残るか。住民の満足と、市場の信用がどうなるかを試します。",
  note: "住民1000人、屋台8軒。材料費は最初の24か月で約43%上がります。住民は値段には敏感ですが、中身の減り方には気づきにくい(値段の約4分の1しか反応しない)設定です。",
  assumptions: SHRINK_ASSUMPTIONS,
  presets: {
    honest: { label: "A 正直な値上げ4軒 vs こっそり縮小4軒", rules: { honest: 4, race: 0, spill: 0.03, unit: 0, wage: 0 } },
    race: { label: "B 全店がこっそり縮小(上げ底チキンレース)", rules: { honest: 0, race: 1, spill: 0.03, unit: 0, wage: 0 } },
    lemon: { label: "C 気づいた疑いが全店に広がる(レモン市場)", rules: { honest: 2, race: 1, spill: 0.25, unit: 0, wage: 0 } },
    rules: { label: "D 2つのルール:100gあたりの単価表示 + 物価に見合った賃上げ", rules: { honest: 4, race: 0, spill: 0.03, unit: 0.8, wage: 1 } },
    unitOnly: { label: "E 単価表示だけ(賃上げなし)", rules: { honest: 4, race: 0, spill: 0.03, unit: 0.8, wage: 0 } },
    wageOnly: { label: "F 賃上げだけ(単価表示なし)", rules: { honest: 4, race: 0, spill: 0.03, unit: 0, wage: 1 } },
    japan: { label: "G 日本の実態に近い単価表示(約5割が見る)+ 賃上げ", rules: { honest: 4, race: 0, spill: 0.03, unit: 0.5, wage: 1 } },
  },
  params: [{ key: "unit", label: "単価表示を見て選ぶ住民の割合(%)", value: 0, min: 0, max: 100, step: 10, scale: 100 }, { key: "wage", label: "賃金が物価に追いつく割合(%)", value: 0, min: 0, max: 100, step: 10, scale: 100 },
    { key: "honest", label: "正直に値上げする店の数", value: 4, min: 0, max: 8, step: 1 }, { key: "spill", label: "疑いがほかの店に広がる割合(%)", value: 3, min: 0, max: 50, step: 1, scale: 100 }],
  charts: [{ title: "値段と中身(最初=100%)", fmt: "pct", lines: [{ key: "priceHonest", name: "正直な店の値段", color: "#2f8f6b" }, { key: "priceShrink", name: "縮小の店の値段", color: "#c9a45c" }, { key: "contentShrink", name: "縮小の店の中身", color: "#b4473b" }] },
    { title: "住民の満足(必要な量のうち食べられた割合)", fmt: "pct", lines: [{ key: "satisfaction", name: "住民", color: "#2f6fd0" }] },
    { title: "残っている店", fmt: "num0", lines: [{ key: "nShrink", name: "こっそり縮小", color: "#b4473b" }, { key: "nHonest", name: "正直", color: "#2f8f6b" }] }],
  metrics: [{ key: "honestFirst", label: "正直な店が先につぶれた回", fmt: "pct", sub: "試した回のうち。どちらもつぶれない回は0" }, { key: "shareHonest", label: "正直な店の売上の割合", fmt: "pct", sub: "最後の月" }, { key: "bustHonest", label: "つぶれた正直な店", fmt: "num1", sub: "軒" }, { key: "bustShrink", label: "つぶれた縮小の店", fmt: "num1", sub: "軒" },
    { key: "content", label: "最後の中身", fmt: "pct", sub: "残っている店の平均。最初=100%" }, { key: "satisfaction", label: "住民の満足", fmt: "pct", sub: "最後の月。必要量のうち食べられた割合" },
    { key: "peakProfit", label: "店の利益の最高月", fmt: "num0", sub: "1軒あたり・円/月" }, { key: "trust", label: "店への信用", fmt: "pct", sub: "最後の月の住民の平均" }, { key: "volume", label: "市場の大きさ", fmt: "pct", sub: "最後の月に売れた中身の量。最初=100%" }, { key: "noticed12", label: "12か月目に気づいている住民", fmt: "pct", sub: "単価表示を見る人を含む。調査では52.4%" }],
  reference: { honest: { honestFirst: 1 } },
  // 結果の下に出す、日本の統計と研究(どれも村の設定とは別に確かめられる値)
  extra() {
    const P = [["2001〜12年", "25.8%", "1.24"], ["2013〜20年", "27.9%", "1.51"], ["2021〜26年", "40.2%", "2.56"]];
    return `<h3>日本の統計と研究でわかっていること</h3><p class="note">消費者物価の調査で、調べる商品(銘柄)を入れ替えたときに、容量が減ったものの割合です。</p>
      <div class="table-scroll"><table class="verify"><tr><th>期間</th><th class="num">容量が減った割合</th><th class="num">減った÷増えた</th></tr>${P.map((r) => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td></tr>`).join("")}</table></div>
      <p class="note">出典:総務省「小売物価統計調査」調査品目及び基本銘柄の新旧対照表(2001〜2026年、2,184件)を、このツールで集計。容量の表記がある591件だけを比べています。減った幅の真ん中の値は約10%(同じ商品の減量に限ると、2021〜26年は約6%)。銘柄の改正にはブランドの変更も含むため、目安の値です。消費者物価指数では、中身が減った分は値上がりとして計算されます(例:165gから150gになったジャムは、値段を165÷150倍して比べる。総務省 消費者物価指数のQ&A)。</p>
      <ul class="facts">
        <li>物価の上昇を感じた理由として「価格は同じでも内容量が減った商品が増えた」を選んだ人は52.4%。女性59.7%、男性44.5%、20代36.3%、70〜74歳62.8%(ニッセイ基礎研究所の調査 2022年9月、2,215人)。この村の「気づく確率」は、この値に合わせています。</li>
        <li>買うときに「グラム・個数あたりの価格の安さ」を重視する生協の組合員は49.5%(節約を強く意識する人61.6%、意識しない人14.3%。日本生協連の調査 2024年5月)。条件Gは、この約5割を使っています。</li>
        <li>物価の上昇を「困ったこと」と感じる人は84.9%、「望ましい」は3.1%。感じている物価の上昇率は平均16.2%で、実際の消費者物価(2025年 +3.2%)の約5倍(日本銀行 生活意識に関するアンケート 2026年9月)。正直な値上げが嫌われやすい背景です。</li>
        <li>2025年は、食料の値上がり +6.8%に対し、名目賃金 +2.3%、実質賃金 −1.3%(総務省 消費者物価指数、厚生労働省 毎月勤労統計)。賃金が物価に追いついていない状態は、この村の条件A(賃上げなし)に近いと言えます(推測です)。</li>
        <li>消費者庁は、コストが上がっても企業が客離れを恐れて値上げできない状況が約30年続いた、として、適正な価格転嫁への理解を呼びかけています(消費者庁 2026年4月のチラシ)。</li>
        <li>価格の一部を見えにくくすると、支出が21%増えた(チケット販売サイトでの実験。Blake ほか、NBER w25186)。税込みの価格を表示すると、需要が約8%減った(Chetty ほか、NBER w13330)。見えにくい値上げは、見える値上げより客が離れにくい、という村の仕組みと同じ方向です。</li>
        <li>確認できなかったこと:日本の企業の「実質値上げ」の品目数(民間の調査会社の集計)、POSデータで測った日本の減量の大きさ(Imai & Watanabe 2014)、単価表示による節約の効果(Russo 1977)、海外の表示ルール(フランス2024年・韓国2024年など)。いずれも、まだ接続を許可していないサイトにあります。</li></ul>`;
  },
  advise(m, r) {
    const out = [];
    if (r.honest > 0 && r.honest < 8) out.push(m.honestFirst >= 0.5 ? `正直に値上げした店が先につぶれたのは、${Math.round(m.honestFirst * 100)}%の回でした。住民は値段の上がり方にはすぐ反応しますが、中身の減り方には気づきにくいためです。` : `正直な店が先につぶれたのは${Math.round(m.honestFirst * 100)}%の回だけでした。中身の減り方が見える仕組み、または値上げを受け止められる収入があると、正直な店が不利になりにくくなります。`);
    if (m.content < 0.6) out.push(`中身は最初の${Math.round(m.content * 100)}%まで減りました。値段だけを見て選ぶ住民が多いと、中身を削って値段を据え置く競争になります。`);
    if (m.satisfaction < 0.8) out.push(`住民が食べられたのは、必要な量の${Math.round(m.satisfaction * 100)}%です。店の利益が上がっても、住民の暮らしは苦しくなる、というずれが起きています。`);
    if (r.spill >= 0.15) out.push(`1軒で気づいた疑いがほかの店にも広がると、正直な店まで信用を失い、市場の大きさは最初の${Math.round(m.volume * 100)}%になりました(レモン市場)。`);
    if (r.unit >= 0.5) out.push("100gあたりの単価が見えると、中身を減らした店は「実は高い」と分かり、正直な店が選ばれやすくなります。");
    if (r.wage >= 0.5) out.push("賃金が物価に追いつくと、住民は正直な値上げを受け止められ、必要な量を買い続けられます。");
    out.push("この村は仮定にもとづく試算です。研究の値(中身の変化への反応は値段の約4分の1)を使っていますが、気づく確率や疑いの広がり方は仮定です。");
    return out;
  },
  run(r, seed, months) {
    const A = SHRINK_ASSUMPTIONS, S = A.start.value, rng = makeRng(seed), N = A.people.value, K = A.stalls.value, nHonest = clamp(Math.round(r.honest ?? 4), 0, K);
    const unit = clamp(r.unit ?? 0, 0, 1), wage = clamp(r.wage ?? 0, 0, 1), spill = r.spill ?? A.spill.value;
    const stalls = Array.from({ length: K }, (_, i) => ({ honest: i < nHonest, content: S.content, price: S.price * (1 + (rng.next() - 0.5) * 0.04), cash: 0, alive: true, profit: 0, sold: 0, bustAt: null }));
    const people = Array.from({ length: N }, () => ({ trust: new Float64Array(K).fill(1), unit: rng.next() < unit, seen: new Float64Array(K).fill(S.content), noticed: false }));
    const series = []; let firstBust = null, peak = -Infinity, vol0 = null, lastC = 1, lastP = 1;
    for (let t = 0; t <= months; t++) {
      const costIdx = (1 + A.inflation.value / 100) ** Math.min(t, 24), cost = S.cost * costIdx, budget = A.budget.value * (1 + wage * (costIdx - 1));
      // 店の値付け:正直な店は中身を保ち、利益を保つ値段にする。縮小の店は値段を据え置き、利益を保つよう中身を減らす。
      // チキンレース(全店が縮小):さらに、売れ行きで負けている店は値段を少し下げ、その分も中身を削る
      const margin = S.price - S.cost * S.content;
      for (const s of stalls) { if (!s.alive) continue;
        if (s.honest) { s.content = S.content; s.price = cost * s.content + margin; }
        else { if (r.race && t > 0 && s.sold < (stalls.reduce((a, x) => a + (x.alive ? x.sold : 0), 0) / Math.max(1, stalls.filter((x) => x.alive).length))) s.price = Math.max(S.price * 0.85, s.price * 0.985);
          s.content = Math.max(S.content * A.shrinkFloor.value, (s.price - margin * (r.race ? 1.15 : 1)) / cost); } }
      const open = stalls.map((s, i) => i).filter((i) => stalls[i].alive);
      for (const s of stalls) { s.sold = 0; s.grams = 0; }
      let eaten = 0, trustSum = 0, units = 0, grams = 0;
      for (const p of people) {
        // 店の選び方:値段への反応 + 中身(単価表示を見る人は実際の中身、見ない人は「見た目の中身」=反応が4分の1)+ 信用
        const u = open.map((i) => { const s = stalls[i], seen = p.unit ? s.content : S.content * (s.content / S.content) ** A.sizeSense.value * (p.seen[i] < S.content ? p.seen[i] / S.content : 1);
          return -A.priceSense.value * Math.log(s.price / S.price) + A.priceSense.value * Math.log(seen / S.content) + 2.5 * Math.log(p.trust[i]); });
        const mx = Math.max(...u), w = u.map((x) => Math.exp(x - mx)), sw = w.reduce((a, b) => a + b, 0); let rr = rng.next() * sw, k = 0; for (; k < w.length - 1; k++) { rr -= w[k]; if (rr <= 0) break; }
        const i = open[k], s = stalls[i];
        // 買う数:必要な量を満たすだけ(思っている中身で計算)。ただし予算の範囲で。信用が低いと買う量を減らす(ほかで済ませる)
        const believed = p.unit ? s.content : Math.min(S.content, p.seen[i]), avgTrust = open.reduce((a, j) => a + p.trust[j], 0) / open.length;
        const want = (A.need.value / believed) * (0.55 + 0.45 * avgTrust), q = Math.min(want, budget / s.price);
        s.sold += q; s.grams += q * s.content; eaten += Math.min(1, (q * s.content) / A.need.value); units += q; grams += q * s.content;
        // 気づく:中身が減った店で買うと、減った割合に比例して気づく
        if (!p.unit && s.content < p.seen[i] - 1 && rng.next() < A.notice.value * (1 - s.content / S.content) * 3) { p.seen[i] = s.content; p.noticed = true; p.trust[i] = Math.min(p.trust[i], A.distrust.value); for (let j = 0; j < K; j++) if (j !== i) p.trust[j] = Math.max(0.2, p.trust[j] * (1 - spill)); }
        trustSum += avgTrust;
      }
      for (const s of stalls) { if (!s.alive) continue; s.profit = s.sold * (s.price - cost * s.content) - A.fixed.value; s.cash += s.profit; peak = Math.max(peak, s.profit);
        if (s.cash < A.bust.value) { s.alive = false; s.bustAt = t; if (!firstBust) firstBust = s.honest ? "honest" : "shrink"; } }
      vol0 ??= grams;
      const alive = stalls.filter((s) => s.alive), avg = (f, l) => (l.length ? l.reduce((a, s) => a + f(s), 0) / l.length : null);
      // 店がなくなった後も線が0に落ちないよう、縮小の店は最後の値を、正直な店は「正直に値上げした場合の値段」(材料費から決まる)を使う
      const sh = alive.filter((s) => !s.honest); lastC = avg((s) => s.content / S.content, sh) ?? lastC; lastP = avg((s) => s.price / S.price, sh) ?? lastP;
      series.push({ x: t, contentShrink: lastC, priceShrink: lastP, priceHonest: (cost * S.content + margin) / S.price,
        satisfaction: eaten / N, noticed: people.reduce((x, q) => x + (q.noticed || q.unit ? 1 : 0), 0) / N, nShrink: alive.filter((s) => !s.honest).length, nHonest: alive.filter((s) => s.honest).length, trust: trustSum / N, volume: grams / vol0, profit: avg((s) => s.profit, alive) ?? 0 });
    }
    const z = series[months], alive = stalls.filter((s) => s.alive);
    return { series, summary: { honestFirst: firstBust === "honest" && nHonest < K ? 1 : 0, shareHonest: (() => { const tot = stalls.reduce((x, st) => x + (st.alive ? st.sold * st.price : 0), 0); return tot ? stalls.reduce((x, st) => x + (st.alive && st.honest ? st.sold * st.price : 0), 0) / tot : 0; })(), bustHonest: stalls.filter((s) => s.honest && !s.alive).length, bustShrink: stalls.filter((s) => !s.honest && !s.alive).length,
      content: alive.length ? alive.reduce((a, s) => a + s.content, 0) / alive.length / S.content : 0, noticed12: series[Math.min(12, months)].noticed, satisfaction: z.satisfaction, peakProfit: peak, trust: z.trust, volume: z.volume } };
  },
  frames(r, seed, months) {
    const frames = thin(this.run(r, seed, months).series).map((s) => ({ label: `${s.x}か月目`, caption: `${s.x}か月目:正直な店 ${s.nHonest}軒、縮小の店 ${s.nShrink}軒。縮小の店の中身 ${s.contentShrink == null ? "―" : `${Math.round(s.contentShrink * 100)}%`}、住民の満足 ${Math.round(s.satisfaction * 100)}%`,
      gauges: [{ label: "住民の満足", text: `${Math.round(s.satisfaction * 100)}%`, value: s.satisfaction, color: "#2f6fd0" }, { label: "店への信用", text: `${Math.round(s.trust * 100)}%`, value: s.trust, color: "#c9a45c" }],
      zones: [{ name: "正直な店", color: "#2f8f6b", count: s.nHonest, build: "market" }, { name: "こっそり縮小の店", color: "#b4473b", count: s.nShrink, build: "factory" }, { name: "たたんだ店", color: "#8b93a7", count: 8 - s.nHonest - s.nShrink, build: "house" }] }));
    return { frames, opts: { unit: "軒", figure: "house", sub: "家1軒が、屋台1軒を表します。" } };
  },
};
