// モデルの検算テスト:生成したペルソナが元の統計と大きくずれていないかを確かめる
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { generatePersonas, assignAdopterTypes } from "../public/js/personas.js";
import { marketSize, totalSpendingCheck, stratifiedSample, aggregateReactions, reweightForYear } from "../public/js/market.js";
import { createSim, runMany, DEFAULT_PLAN } from "../public/js/diffusion.js";

const D = JSON.parse(fs.readFileSync(new URL("../data/japan.json", import.meta.url), "utf8"));
const P = assignAdopterTypes(generatePersonas(D, { n: 10000, seed: 1 }));
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const product = { category: "food", price: 9800, perYear: 12, target: { ageMin: 25, ageMax: 59, sex: "all" }, appeal: { health: 0.5 } };

test("総人口と男女比が統計と合う", () => {
  const total = sum(P, (p) => p.weight);
  assert.ok(Math.abs(total / 1000 - D.population.total) / D.population.total < 0.001);
  const male = sum(D.population.ageGroups, (g) => g.male) * 1000;
  assert.ok(Math.abs(sum(P.filter((p) => p.sex === "male"), (p) => p.weight) - male) / male < 0.01);
});

test("同じシード値なら同じ結果になる", () => {
  const again = generatePersonas(D, { n: 500, seed: 3 });
  assert.deepEqual(again, generatePersonas(D, { n: 500, seed: 3 }));
});

test("就業者数が労働力調査(約6,828万人)と1割以内で合う", () => {
  const workers = sum(P.filter((p) => p.working), (p) => p.weight);
  assert.ok(Math.abs(workers - 68.28e6) / 68.28e6 < 0.1, `就業者 ${workers}`);
});

test("家計支出の合計が現実的な範囲(150〜350兆円)に収まる", () => {
  const { total } = totalSpendingCheck(P);
  assert.ok(total > 150e12 && total < 350e12, `合計 ${total}`);
});

test("値上げすると購入見込みが減る", () => {
  const a = marketSize(P, product).potentialBuyers;
  const b = marketSize(P, { ...product, price: 30000 }).potentialBuyers;
  assert.ok(a > b && b >= 0);
});

test("層別抽出の重みの合計が対象人口と一致する", () => {
  const s = stratifiedSample(P, product.target, 40, 1);
  assert.equal(s.length, 40);
  const target = marketSize(P, product).targetPeople;
  assert.ok(Math.abs(sum(s, (p) => p.sampleWeight) - target) / target < 1e-9);
  const agg = aggregateReactions(s, s.map((p, i) => ({ id: p.id, intent: (i % 5) + 1, max_price_yen: 5000 + i * 100, reason: "", concern: "", voice: "" })),
    { price_yen: 9800, purchases_per_year: 12 });
  assert.ok(agg.buyers > 0 && agg.buyers < target);
});

test("普及シミュレーション:広告を増やすと利用者が増える", () => {
  // 買う人が少なすぎる商品だと、数人分の差しか出ず偶然に左右されるので、月980円の商品で確かめる
  const cheap = { ...product, price: 980 };
  const run = (net) => runMany(D, P, cheap, { ...DEFAULT_PLAN, ad: { tv: 0, net, store: 0 } }, { months: 24, runs: 5 }).series.at(-1).users.mid;
  const low = run(1_000_000), high = run(30_000_000);
  assert.ok(high > low, `${low} → ${high}`);
});

test("普及シミュレーション:利用者は対象人口を超えない", () => {
  const sim = createSim(D, P, product, { seed: 2 });
  for (let m = 0; m < 36; m++) sim.step({ ...DEFAULT_PLAN, ad: { tv: 5e8, net: 5e8, store: 0 } }, { randomEvents: true });
  assert.ok(sim.history.every((r) => r.users <= sim.targetPeople && r.awareRate <= 1));
});

test("将来人口:2050年は総人口が減り、推計値と合う", () => {
  const F = reweightForYear(P, D, "2050");
  const total = sum(F, (p) => p.weight) / 1000;
  const expect = sum(D.projection.years["2050"], (g) => g.male + g.female);
  assert.ok(Math.abs(total - expect) / expect < 0.01, `${total} vs ${expect}`);
});

// ---- 組織シミュレーター ----
import { PRESETS, trialOrg } from "../public/js/org.js";
const ORG = { n: 300, ages: [{ min: 22, max: 34, share: 35 }, { min: 35, max: 49, share: 40 }, { min: 50, max: 64, share: 25 }], mix: { ace: 0.2, std: 0.5, low: 0.3 }, seed: 1 };

test("組織:定額給で仕事を回しすぎるとエースがいなくなり、回さなければ残る", () => {
  const heavy = trialOrg(ORG, { ...PRESETS.fixedPush.rules, push: 0.8 }, 30, 10);
  const none = trialOrg(ORG, { ...PRESETS.fixedPush.rules, push: 0 }, 30, 10);
  assert.equal(heavy.wiped, 10);
  assert.equal(none.wiped, 0);
  assert.ok(none.productivity > heavy.productivity);
});

test("組織:歩合制ではエースが減らず、生産力が100%を下回らない", () => {
  const t = trialOrg(ORG, PRESETS.piece.rules, 30, 10);
  assert.ok(t.ace >= 0.19 && t.productivity >= 1);
});

// ---- 税率と助け合い ----
import { trialSociety } from "../public/js/society.js";
test("社会:助け合いのある税率20%は、税率0%より生産力が高く、税率80%では崩れる", () => {
  const cfg = { n: 300, ages: ORG.ages, seed: 1 };
  const p = (tax) => trialSociety(cfg, { tax }, 30, 10).last;
  assert.ok(p(0.2).productivity > p(0).productivity * 1.5);
  assert.ok(p(0.8).productivity < p(0).productivity);
  assert.ok(p(0.8).revenue < p(0.4).revenue); // 税率を上げすぎると税収が減る
});

// ---- 検算(公表値とのずれ) ----
import { validate } from "../public/js/personas.js";
test("検算:主な合計値が公表値の15%以内に収まる", () => {
  for (const t of validate(D, P)) assert.ok(Math.abs(t.error) < 0.15, `${t.label}: モデル ${t.model} / 公表 ${t.value}`);
});

// ---- 多重下請け ----
import { trialChain, relay } from "../public/js/chain.js";
import { sweepLayers, CHAIN_REFERENCE } from "../public/js/chain.js";
test("下請け:3段階で30%ずつ抜くと現場に届くのは34%で、働ける人もその水準まで減る", () => {
  const cfg = { n: 100, ages: ORG.ages, seed: 1 };
  assert.ok(Math.abs(relay(100, { layers: 3, rate: 0.3 }).delivered - 34.3) < 0.01);
  const direct = trialChain(cfg, { layers: 0, rate: 0.3 }, 30, 20), layered = trialChain(cfg, { layers: 3, rate: 0.3 }, 30, 20);
  assert.ok(direct.survivors > 0.999 && direct.collapsed === 0);
  assert.ok(Math.abs(layered.survivors - 0.34) < 0.05, `生存 ${layered.survivors}`);
  assert.ok(layered.strength < 0.6);
});

test("下請け:段数別の結果が、参考にした実験の値から大きく外れない", () => {
  const sw = sweepLayers({ n: 100, ages: ORG.ages, seed: 1 }, { rate: 0.3, shortcut: true }, CHAIN_REFERENCE.layers, 30, 100);
  sw.forEach((s, i) => {
    assert.ok(Math.abs(s.survivors * 100 - CHAIN_REFERENCE.survivors[i]) <= 6, `生存 ${i}段: ${s.survivors}`);
    assert.ok(Math.abs(s.strength * 100 - CHAIN_REFERENCE.strength[i]) <= 6, `強度 ${i}段: ${s.strength}`);
    assert.ok(Math.abs(s.collapsed - CHAIN_REFERENCE.collapsed[i]) <= 15, `崩落 ${i}段: ${s.collapsed}`);
  });
});

// ---- 経済と行動(共通の実験室) ----
import { trial } from "../public/js/lab.js";
import { economy } from "../public/js/economy.js";
import { town } from "../public/js/town.js";
import { island } from "../public/js/island.js";
import { council } from "../public/js/council.js";
import { climb } from "../public/js/climb.js";
const lab = (def, key, runs = 20) => trial(def, def.presets[key].rules, runs, 1, def.presets[key].years ?? def.years).summary;

test("物価と賃金:給料が据え置きだと縮み、物価と一緒に上がれば伸びる", () => {
  const frozen = lab(economy, "frozen", 3), both = lab(economy, "both", 3);
  assert.ok(Math.abs(frozen.unemployment - 0.621) < 0.03 && Math.abs(frozen.productivity - 0.379) < 0.03);
  assert.ok(both.unemployment < 0.01 && both.productivity > 1.15);
  assert.ok(lab(economy, "handout", 3).productivity < 0.42 && lab(economy, "reform", 3).productivity > 2);
});

test("貯金と町:一斉に貯めると一度縮み、銀行に回る町が最も大きい", () => {
  const ant = lab(town, "ant"), grass = lab(town, "grass"), bank = lab(town, "bank"), half = lab(town, "half");
  assert.ok(ant.low < 140 && ant.houses > ant.low + 30);
  assert.ok(bank.houses > grass.houses && grass.houses > ant.houses);
  assert.ok(half.ants > half.grass);
});

test("交換と略奪:交換は自給自足の倍、略奪が広がると激減、仕返しがあると持ち直す", () => {
  const self = lab(island, "self"), trade = lab(island, "trade"), spread = lab(island, "spread"), tft = lab(island, "tft");
  assert.ok(trade.pop > self.pop * 1.9);
  assert.ok(spread.pop < self.pop * 0.5);
  assert.ok(tft.tft > 7 && tft.pop > spread.pop * 3);
});

test("村の決め方:平和なら寄り合いが豊か、戦いがあると王の村が増える", () => {
  const peace = lab(council, "peace"), war = lab(council, "war"), ally = lab(council, "ally");
  assert.ok(peace.hitCouncil > peace.hitKing + 0.04 && peace.popCouncil > peace.popKing * 1.5);
  assert.ok(war.nKing > war.nCouncil && ally.nCouncil > war.nCouncil);
  assert.equal(lab(council, "hard").nKing, 0);
});

test("学び方:なだらかな山ではふり返る人、でこぼこの山では数をこなす人が上へ行く", () => {
  assert.ok(lab(climb, "smooth_reflect", 40).day90 < lab(climb, "smooth_volume", 40).day90);
  assert.ok(lab(climb, "rugged_volume", 40).score > lab(climb, "rugged_reflect", 40).score * 1.8);
});

// ---- 理論で確かめる:シミュレーションが、数式の理論値と合うこと ----
import { queue, spreadModel, schelling, newsvendor, erlangC, finalSize } from "../public/js/theory.js";
const near = (model, theory, tol, what) => assert.ok(Math.abs(model - theory) <= tol, `${what}: ${model} / 理論 ${theory}`);

test("理論:待ち行列がアーランC式と合う", () => {
  near(erlangC(1, 0.5), 0.5, 1e-9, "M/M/1 の待たされる確率 = 混み具合");
  for (const key of ["two", "three", "four"]) {
    const r = queue.presets[key].rules, m = trial(queue, r, 20, 1, 480).summary, rows = queue.verify(m, r);
    for (const row of rows) near(row.model, row.theory, Math.max(0.01, Math.abs(row.theory) * 0.06), `${key} ${row.label}`);
  }
});

test("理論:感染の最終規模が、最終規模方程式と合う", () => {
  near(finalSize(2), 0.7968, 1e-3, "R0=2 の最終規模");
  for (const key of ["r15", "r25", "r40", "cut"]) {
    const r = spreadModel.presets[key].rules, m = trial(spreadModel, r, 60, 1, 120).summary, row = spreadModel.verify(m, r)[0];
    near(row.model, row.theory, 0.03, key);
  }
  assert.ok(trial(spreadModel, spreadModel.presets.r08.rules, 60, 1, 120).summary.took < 0.05);
});

test("理論:仕入れ量の利益が理論式と合い、臨界比の量で最大になる", () => {
  const p = (key) => { const r = newsvendor.presets[key].rules, m = trial(newsvendor, r, 30, 1, 60).summary; return { m, rows: newsvendor.verify(m, r) }; };
  for (const key of ["mean", "best", "more", "less"]) { const { rows } = p(key); near(rows[0].model, rows[0].theory, rows[0].theory * 0.005, `${key} 利益`); }
  assert.ok(p("best").m.profit > p("mean").m.profit && p("best").m.profit > p("more").m.profit);
});

test("理論:住み分けは、弱い好みでも希望を大きく超えて分かれる", () => {
  const m = trial(schelling, schelling.presets.t30.rules, 10, 1, 40).summary;
  assert.ok(m.similar > 0.65 && m.unhappy < 0.02, `仲間の割合 ${m.similar}`);
});

test("理論:寄り合いの的中率が、多数決の理論値と合う", () => {
  const m = trial(council, council.presets.peace.rules, 30, 1, 300).summary;
  near(m.hitCouncil, m.theoryCouncil, 0.01, "寄り合い");
  near(m.hitKing, 0.9, 0.02, "王");
});

// ---- 実験と比べる・将来人口 ----
import { threshold, tournament, commons, split } from "../public/js/experiments.js";
import { future } from "../public/js/future.js";

test("実験:閾値モデルが原論文の結果を再現する", () => {
  const f = (k) => trial(threshold, threshold.presets[k].rules, 5, 1, 100).summary;
  assert.equal(f("uniform").final, 100); assert.equal(f("shifted").final, 1);
  assert.ok(f("narrow").expected < 7 && f("wide").expected > 99);
});

test("実験:総当たり戦の点数が、点数表からの手計算と合う", () => {
  const r = tournament.presets.standard.rules, m = trial(tournament, r, 5, 1, 200).summary;
  for (const row of tournament.verify(m, r)) assert.equal(row.model, row.theory, row.label);
  assert.ok(m.tft > m.alld, "しっぺ返しは、いつも裏切りより得点が高い");
});

test("実験:公共財ゲームが、罰なしで崩れ、罰ありで保たれる(文献値の範囲)", () => {
  const none = trial(commons, commons.presets.none.rules, 20, 1, 10).summary, pun = trial(commons, commons.presets.punish.rules, 20, 1, 10).summary;
  assert.ok(none.last < 4 && none.zero > 0.53 && none.zero < 0.75, `罰なし ${none.last} ${none.zero}`);
  assert.ok(pun.last >= 17.5 && pun.rate > 0.5 && pun.rate < 0.95, `罰あり ${pun.last} ${pun.rate}`);
});

test("実験:最後通牒ゲームが、実験の平均(提案40%・拒否16%)に近い", () => {
  const m = trial(split, split.presets.standard.rules, 10, 1, 1).summary;
  near(m.offer, 0.40, 0.02, "提案"); near(m.reject, 0.16, 0.02, "拒否");
});

test("将来人口:自前の推計が、公式推計と総人口で1%以内に合う", () => {
  const r = future.presets.medium.rules, m = future.run(r).summary;
  for (const row of future.verify(m, r).filter((x) => x.label.endsWith("総人口"))) near(row.model / row.theory, 1, 0.01, row.label);
  assert.ok(future.run(future.presets.high.rules).summary.p2070 > m.p2070 && future.run(future.presets.closed.rules).summary.p2070 < m.p2070);
});

import { laffer } from "../public/js/theory.js";
import { nationalSeparation } from "../public/js/org.js";
test("理論:税収が最大になる税率が 1÷(1+弾力性) と合う", () => {
  for (const key of ["t30", "t80", "react", "high"]) {
    const r = laffer.presets[key].rules, m = trial(laffer, r, 3, 1, 100).summary;
    for (const row of laffer.verify(m, r)) near(row.model, row.theory, 0.015, `${key} ${row.label}`);
  }
});
test("実データ:給付金の消費割合と離職率", () => {
  const p = (k) => trial(economy, economy.presets[k].rules, 10, 1, 30).summary.topProductivity;
  assert.ok(p("handout09") > p("handout20"), "消費に回る割合が高いほど、生産力が戻る");
  near(nationalSeparation([{ min: 22, max: 64, share: 1 }]), 0.12, 0.03, "22〜64歳の離職率");
  assert.ok(nationalSeparation([{ min: 22, max: 29, share: 1 }]) > nationalSeparation([{ min: 40, max: 49, share: 1 }]));
});

import { CATALOG, findScreens, scoreboard } from "../public/js/guide.js";
test("お題から探す:言葉から合う画面が見つかる", () => {
  const top = (q) => findScreens(q)[0]?.tab;
  assert.equal(top("優秀な人が辞めていく"), "org"); assert.equal(top("レジの待ち時間"), "queue");
  assert.equal(top("2050年の人手不足"), "future"); assert.equal(top("在庫の廃棄を減らしたい"), "stock");
  assert.equal(new Set(CATALOG.map((c) => c.tab)).size, CATALOG.length);
});
test("精度の成績表:理論・公式推計との照合は、ほぼすべて5%以内", () => {
  const rows = scoreboard(D, P, [{ basis: "理論", defs: [queue, spreadModel, newsvendor, laffer] }, { basis: "公式推計", defs: [future] }]);
  const strict = rows.filter((r) => r.basis === "理論" || r.basis === "公式推計"), bad = strict.filter((r) => !(Math.abs(r.diff) <= 0.05 || Math.abs(r.points ?? 9) <= 0.5));
  assert.ok(strict.length > 40 && bad.length <= 1, bad.map((r) => `${r.model} ${r.label} ${r.diff}`).join("; "));
});

import { labor } from "../public/js/labor.js";
import { decide } from "../public/js/visual.js";
test("人手不足:報酬と体力の引き算で、人が集まるかどうかが決まる", () => {
  const f = (k) => trial(labor, labor.presets[k].rules, 20, 1, 40).summary;
  const market = f("market"), fixed = f("fixed"), helper = f("helper"), auto = f("auto");
  assert.ok(market.shortage < 0.05 && Math.abs(market.productivity - 1.84) < 0.12, `自由競争 ${market.productivity}`);
  assert.ok(fixed.shortage > 0.95 && Math.abs(fixed.productivity - 0.215) < 0.04, `固定 ${fixed.productivity}`);
  assert.ok(helper.alive < 4 && helper.uturn > 100, `助っ人 残った工場 ${helper.alive}`);
  assert.ok(auto.shortage < 0.05 && auto.workers < market.workers / 3 && auto.productivity > market.productivity, `自動 ${auto.productivity}`);
});
test("3D:選択肢が1つなら買う/買わない、4つならどれか1つか、どれも買わない", () => {
  const sample = P.slice(0, 600), base = { category: "food", price: 3000, perYear: 12, target: {}, appeal: {}, baseInterest: 0.12 };
  const one = decide(sample, [base], 1);
  assert.ok(one.every((d) => d.choice === 0 || d.choice === 1) && one.filter((d) => d.bought).every((d) => d.choice === 0));
  const four = decide(sample, [3000, 2000, 1000, 500].map((price) => ({ ...base, price })), 1);
  assert.ok(four.every((d) => d.choice === "none" || (d.choice >= 0 && d.choice <= 3)));
  const n = (k) => four.filter((d) => d.choice === k).length;
  assert.ok(n(3) > n(0), "安い案を選ぶ人のほうが多い");
});

import { TEMPLATES, runCustom, trialCustom, sensitivity } from "../public/js/custom.js";
test("オリジナルの実験:条件を変えると結果が動き、割合の合計は100%になる", () => {
  const cfg = { ...TEMPLATES.fourday, n: 600 }, t = trialCustom(P, cfg, 4, 1);
  near(t.mean.reduce((a, b) => a + b, 0), 1, 1e-6, "割合の合計");
  assert.ok(t.mean[0] < 0.99 && t.mean[0] > 0.3, `今のままが${t.mean[0]}`);
  const richer = JSON.parse(JSON.stringify(cfg)); richer.options[1].money = 20000;
  assert.ok(trialCustom(P, richer, 4, 1).mean[1] > t.mean[1] + 0.05, "給与が増える案にすると、選ぶ人が増える");
  const young = t.byAge[0].shares[0], old = t.byAge[t.byAge.length - 1].shares[0];
  assert.ok(young < old, "若い人ほど、今のままから動く");
  assert.deepEqual(runCustom(P, cfg, 3).final, runCustom(P, cfg, 3).final); // 同じシードなら同じ結果
  assert.equal(runCustom(P, { ...cfg, target: { ageMin: 150, ageMax: 160, sex: "all" } }, 1), null);
  assert.ok(sensitivity(P, cfg, 1, 2, 1).rows.length >= 5);
});

import { regime } from "../public/js/regime.js";
import { elders } from "../public/js/elders.js";
import { maker } from "../public/js/maker.js";
import { persist } from "../public/js/persist.js";
import { customChecks, CUSTOM_ASSUMPTIONS } from "../public/js/custom.js";
test("国の仕組み:最初は社会主義が先行し、あとで民主主義が追い抜く", () => {
  const f = (k) => trial(regime, regime.presets[k].rules, 20, 1, 300).summary, base = f("base"), both = f("both");
  assert.ok(base.soc100 > base.dem100 && base.dem300 > base.soc300 && base.crossed > 0.7, `${base.dem100} ${base.soc100} ${base.dem300} ${base.soc300}`);
  assert.ok(f("noCoup").cross < base.cross - 50 && both.soc300 > both.dem300 && f("noError").soc300 < base.dem300);
});
test("長寿の村:飢饉を覚えている村は被害が小さい", () => {
  const f = (k) => trial(elders, elders.presets[k].rules, 20, 1, 200).summary, long = f("long"), uba = f("ubasute");
  assert.ok(long.avg > uba.avg + 10 && long.lost < uba.lost && f("hidden").lost < uba.lost, `${long.avg} ${uba.avg}`);
  near(f("calmLong").pop100 / f("calmUbasute").pop100, 1, 0.1, "飢饉がなければ互角");
});
test("工場と工房:品質をかけない工場は負け、ちょうどよくかけた工場は勝つ", () => {
  const f = (k) => trial(maker, maker.presets[k].rules, 15, 1, 60).summary, none = f("none"), good = f("good");
  assert.ok(none.factory < none.workshop && none.bustFactory > 9 && none.bustWorkshop < 1);
  assert.ok(good.factory > good.workshop && f("over").factory < good.factory && f("grow").factory > good.factory && f("shrink").factory < f("shrink").workshop);
});
test("続けるか見極めるか:理由なく動く人は実らず、向き不向きが小さいと愚直が勝つ", () => {
  const base = trial(persist, persist.presets.base.rules, 3, 1, 40).summary, flat = trial(persist, persist.presets.flat.rules, 3, 1, 40).summary;
  assert.ok(base.lost < base.stay && base.trend < base.stay && base.bestJudge > base.bestStay);
  assert.ok(flat.stay >= flat.judge - 0.5 && flat.stay > flat.three);
});
test("オリジナルの実験:損は得より重く、調査との照合が計算できる", () => {
  near(CUSTOM_ASSUMPTIONS.loss.value, 1.955, 1e-9, "損失回避");
  const rows = customChecks(P, 1);
  assert.ok(rows.length >= 5 && rows.every((r) => Number.isFinite(r.points)));
});

import { robustness } from "../public/js/custom.js";
test("オリジナルの実験:点数をゆらしたときの幅が出る", () => {
  const r = robustness(P, { ...TEMPLATES.benefit, n: 600 }, 6, 1);
  assert.ok(r.lo.every((v, k) => v <= r.hi[k]) && r.stable >= 0 && r.stable <= 1 && r.hi[r.top] > 0);
});

import { anchor } from "../public/js/custom.js";
test("オリジナルの実験:実際の割合に合わせると、その割合を再現する", () => {
  const cfg = { ...TEMPLATES.cashless, n: 800, months: 12, social: 0, inertia: 0, aware: 100, spread: 100 };
  cfg.options = cfg.options.map((o, k) => (k === 1 ? { ...o, known: 40 } : { ...o }));
  const a = anchor(P, cfg, 1);
  assert.ok(a.anchored && Math.abs(a.config.options[1].asc) > 0);
  near(trialCustom(P, a.config, 4, 1).mean[1], 0.40, 0.03, "合わせた割合");
  assert.equal(anchor(P, { ...TEMPLATES.cashless, n: 300 }, 1).anchored, false);
});

import { marketingChecks } from "../public/js/guide.js";
import { buyProbability as buyProb } from "../public/js/market.js";
test("マーケティングの文献値:値上げと広告への反応が、メタ分析の値に近い", () => {
  const rows = marketingChecks(D, P, 1);
  assert.ok(Math.abs(rows[0].diff) < 0.1 && Math.abs(rows[1].diff) < 0.1, `価格 ${rows[0].a} ${rows[1].a}`);
  assert.ok(Number(rows[2].a) > 0 && Number(rows[2].a) < 0.45, `広告 ${rows[2].a}`);
  const p0 = P.find((p) => p.age === 40), base = { category: "food", price: 3000, perYear: 12, target: {}, appeal: {}, baseInterest: 0.12 };
  assert.equal(buyProb(p0, base), buyProb(p0, { ...base, refPrice: 3000 })); // 相場と同じ価格なら、相場を入れても結果は変わらない
});

import { takeHome, burdenTable, consumptionTaxTable, voteTable, TAX_RULES } from "../public/js/politics.js";
import POLICY from "../public/js/policy-data.js";
test("政治と経済:手取り、消費税、投票の計算", () => {
  const t = takeHome({ income: 500, age: 40, status: "regular", marital: "未婚", working: true });
  near(t.net / t.income, 0.78, 0.02, "年収500万円の手取りの割合");
  near(t.social / t.income, 0.0915 + 0.0495 + 0.0081 + 0.00115 + 0.005, 1e-6, "社会保険料率(40〜64歳)");
  const rows = burdenTable(P); assert.ok(rows.every((r, i) => i === 0 || r.total >= rows[i - 1].total - 0.01), "年収が高いほど負担率が高い");
  const same = consumptionTaxTable(P, { standard: 0.1, reduced: 0.08 }), zero = consumptionTaxTable(P, { standard: 0.1, reduced: 0 });
  near(same.total1 / same.total0, 1, 1e-9, "いまの税率なら変化なし"); assert.ok(zero.total1 < zero.total0 && zero.real > 0);
  const e = POLICY.turnout["衆院選"].at(-1), v = voteTable(P, e.pct);
  near(v.turnout * 100, e.pct["全体"], 2, "全体の投票率"); assert.ok(v.old.votes > v.old.voters && v.young.votes < v.young.voters);
});

test("所得税:年ごとの控除のルールで計算できる(国税庁 タックスアンサー No.1199・No.1410)", () => {
  // 年収300万円の会社員(30歳・控除は基礎控除と社会保険料だけ):給与所得202万円、社会保険料44.145万円。
  // 基礎控除は令和4年分48万円・令和7年分88万円・令和8年分104万円 → 課税所得 109.855万・69.855万・53.855万円 × 5% × 1.021
  const p = { income: 300, age: 30, status: "regular", marital: "未婚", working: true, plain: true };
  assert.equal(Math.round(takeHome(p, TAX_RULES[2022]).tax), 56081);
  assert.equal(Math.round(takeHome(p, TAX_RULES[2025]).tax), 35661);
  assert.equal(Math.round(takeHome(p).tax), 27493); // 省略すると令和8年分
  // 令和6年分までは、収入162.5万円超180万円以下の給与所得控除が「収入×40%−10万円」(170万円 → 58万円)
  assert.equal(Math.round(takeHome({ ...p, income: 170 }, TAX_RULES[2022]).tax), 19902);
});

import { employeeRates } from "../public/js/politics.js";
test("国税庁の統計との照合:年金を受け取りながら働く人は、年金を除いた給与の額で階級を分ける", () => {
  // 年収300万円(給与100万円+年金200万円)の68歳は、「300万円以下」(平均253万円)の階級に入らない。給与253万円の人は入る
  const old = { income: 300, pension: 200, age: 68, status: "nonRegular", marital: "既婚", working: true, weight: 1 };
  const young = { income: 253, age: 30, status: "regular", marital: "未婚", working: true, weight: 1 };
  const row = (ps) => employeeRates(ps).find((r) => r.label === "300万円以下");
  assert.equal(row([old]).n, 0);
  assert.equal(row([old, young]).n, 1);
  near(row([young]).social, takeHome(young, TAX_RULES[2025]).social / 2530000, 1e-9, "割合は給与で割る");
});

import { dhondt, prSeats, simulate, fitK, electionChecks } from "../public/js/elections.js";
import ELECTIONS from "../public/js/election-data.js";
test("得票と議席:ドント式と、過去の選挙の再現", () => {
  assert.deepEqual(dhondt([100, 80, 30, 20], 8), [4, 3, 1, 0]); // 100/1,80/1,100/2,80/2,100/3,30/1,80/3,100/4
  for (const e of ELECTIONS.elections) { assert.equal(Object.values(prSeats(e)).reduce((a, b) => a + b, 0), e.pr.seats); const r = simulate(e); assert.equal(r.rows.reduce((a, x) => a + x.total, 0), r.seats); }
  const e46 = ELECTIONS.elections.find((e) => e.name.includes("46")), pr = prSeats(e46);
  for (const [name, , seats] of e46.pr.parties) assert.equal(pr[name] ?? 0, seats, name); // 第46回は全ブロックで公式の配分と一致
  const rows = electionChecks(); assert.ok(rows[0].a.startsWith("76 / 88"));
  assert.ok(fitK(ELECTIONS.elections.at(-1)).k > 1);
  for (const e of ELECTIONS.elections) { const r = simulate(e); for (const x of r.rows) assert.equal(x.pr, x.pr0, `${e.name} ${x.party} 比例`); } // 名簿不足の上限を入れると、比例代表は8回とも公式の配分どおり
});

import { discount, weightOf, psychologyChecks } from "../public/js/custom.js";
test("オリジナルの実験: あとのお金は小さく、まれな確率は大きく感じる", () => {
  assert.equal(discount(0), 1);
  assert.ok(Math.abs(discount(12) - 0.95 / 1.06) < 1e-9);
  assert.ok(discount(6) > discount(24));
  assert.equal(weightOf(1), 1);
  assert.equal(weightOf(0), 0);
  assert.ok(Math.abs(weightOf(0.01) - 0.055) < 0.002); // Tversky & Kahneman (1992) の値
  assert.ok(weightOf(0.9) < 0.9);
  assert.ok(psychologyChecks().every((r) => Math.abs(r.diff) * 100 <= r.tol));
  const t = trialCustom(P, { ...TEMPLATES.reward, n: 800 }, 3, 1);
  assert.ok(t.mean[3] > t.mean[1], "期待値が同じなら、まれに大きく当たる形のほうが選ばれる");
  const flat = trialCustom(P, { ...TEMPLATES.fourday, n: 800 }, 2, 1), same = trialCustom(P, { ...TEMPLATES.fourday, n: 800, options: TEMPLATES.fourday.options.map((o) => ({ ...o, delay: undefined, chance: undefined })) }, 2, 1);
  assert.deepEqual(flat.mean, same.mean); // 何も入れなければ、これまでと同じ結果
});

import { TRAIT_COEF } from "../public/js/personas.js";
test("価値観:若い人ほど価格を重視し、女性のほうが周りに合わせやすい(消費者意識基本調査の向き)", () => {
  const share = (f, k) => { const g = P.filter(f), w = g.reduce((a, p) => a + p.weight, 0); return g.reduce((a, p) => a + p.weight * p.traits[k], 0) / w; };
  assert.ok(share((p) => p.age >= 15 && p.age < 30, "price") > share((p) => p.age >= 70, "price"));
  assert.ok(share((p) => p.sex === "female" && p.age >= 15, "social") > share((p) => p.sex === "male" && p.age >= 15, "social"));
  assert.ok(TRAIT_COEF.price.age < 0);
});

import { swingSeats, swingBacktest } from "../public/js/elections.js";
test("得票と議席:選挙区別の結果で、得票率を変えなければ実際の小選挙区の議席がそのまま出る", () => {
  for (const e of ELECTIONS.elections) { const s = swingSeats(e); assert.ok(s, e.name); for (const [n, , seats] of e.smd.parties) if (!/無所属|諸派/.test(n)) assert.equal(s.seats[n] ?? 0, seats, `${e.name} ${n}`); }
  const B = swingBacktest(), mae = (f) => B.reduce((a, r) => a + Math.abs(f(r) - r.real), 0) / B.length;
  assert.ok(mae((r) => r.swing) < mae((r) => r.k), "前回の選挙区別の結果からの試算は、k の式より当たる");
});

import { jointChecks } from "../public/js/personas.js";
test("合成人口:年齢×性別の組み合わせが統計と偶然の範囲で合い、ありえない組み合わせがない", () => {
  const J = jointChecks(D, P);
  assert.equal(J.at(-1).count, 0);
  for (const j of J.slice(0, 2)) assert.ok(j.rmse <= j.chance * 1.5, `${j.label} ${j.rmse} ${j.chance}`);
  assert.ok(P.some((p) => p.householdType === "institution" && p.age >= 85), "施設で暮らす高齢者がいる");
});

import PANEL from "../public/js/panel-data.js";
import { regress } from "../public/js/regress.js";
test("複合要因の分析:都道府県の表がそろい、重回帰が計算できる", () => {
  assert.equal(PANEL.prefs.length, 47);
  const r = regress(PANEL, "ldp2024", ["old65", "wage", "logpop"]);
  assert.equal(r.n, 47); assert.ok(r.r2 >= 0 && r.r2 <= 1); assert.ok(r.looR2 <= r.r2 + 1e-9, "当てはめに使っていない県での当たり方は、使った県より良くならない");
});

import { quakeTable } from "../public/js/insurance.js";
test("保険と災害:大きな地震のあと、被災した県の地震保険の加入はほかの県より増える", () => {
  const T = quakeTable(), q = (n) => T.find((x) => x.name === n);
  assert.ok(q("東日本大震災").k[0].diff > 3 && q("熊本地震").k[0].diff > 3);
  assert.ok(q("東日本大震災").k[3].diff > 0, "10年後も上乗せが残る");
});

import { turnoutEffects } from "../public/js/composite.js";
test("複合要因:同じ県の回ごとの比較で、投票率と得票率の関係が計算できる", () => {
  const T = turnoutEffects(); assert.equal(T.length, 3);
  for (const r of T) { assert.equal(r.n, 376); assert.ok(Number.isFinite(r.beta) && r.se > 0); }
});

import { decadeChange } from "../public/js/weather.js";
import { rainEffects } from "../public/js/composite.js";
test("天気:65年で平均気温は上がり、投票日の雨は投票率を下げる", () => {
  const T = decadeChange("temp_mean"); assert.equal(T.length, 47); assert.ok(T.reduce((s, r) => s + r.diff, 0) / T.length > 1);
  const R = rainEffects(); assert.ok(R.first.beta < 0 && R.first.t < -2);
});

import { flowFrom, stayShare } from "../public/js/workfin.js";
import WORK from "../public/js/work-data.js";
test("企業と転職:転職の流れの表から、移った先の割合が出る", () => {
  const f = flowFrom(WORK.work.industry, "製造業"); assert.ok(Math.abs(f.reduce((a, r) => a + r.value, 0) - 100) < 0.5);
  const s = stayShare(WORK.work.industry); assert.ok(s > 0.35 && s < 0.5, String(s)); // 公表:同じ産業へ43.0%
});

import { tfrOf } from "../public/js/marriage.js";
test("結婚と出生:将来推計の式で、中位の仮定の出生率1.29を再現する", () => {
  assert.ok(Math.abs(tfrOf(19.1, 1.71) - 1.29) < 0.01);
  assert.ok(tfrOf(13.4, 1.91) > tfrOf(25.6, 1.54));
});

import { cvsMarket, cvsShareOf } from "../public/js/cvs.js";
test("コンビニ:仮想の日本の支出に占めるコンビニの割合が、家計の統計(約2%)に近い", () => {
  const m = cvsMarket(P); let w = 0, s = 0; for (const p of P) { w += p.weight * p.spendTotal; s += p.weight * p.spendTotal * cvsShareOf(p); }
  assert.ok(s / w > 0.015 && s / w < 0.03, String(s / w)); assert.ok(m.perPerson > 1000);
});

import { wageCurves } from "../public/js/education.js";
test("進学と学歴:学歴ごとの賃金は、大学院 > 大学 > 高校の順", () => {
  const W = Object.fromEntries(wageCurves().map((w) => [w.label, w.all]));
  assert.ok(W["大学院"] > W["大学"] && W["大学"] > W["高校"]);
});

import { railShareAfter, hokurikuCheck } from "../public/js/travel.js";
test("空と陸の移動:鉄道が速くなると鉄道の割合が上がる(北陸新幹線では実際より控えめ)", () => {
  assert.ok(railShareAfter({ shareNow: 0.42, railTime: 228, railTime2: 148 }) > 0.42);
  const H = hokurikuCheck(); assert.ok(H.model < H.real);
});

import { meshCenter, distKm } from "../public/js/newstation.js";
test("新駅の試算:メッシュコードから中心の緯度経度が出る", () => {
  const [la, lo] = meshCenter(53394611); // 東京駅付近の1kmメッシュ
  assert.ok(Math.abs(la - 35.6792) < 0.01 && Math.abs(lo - 139.7688) < 0.01, `${la} ${lo}`);
  assert.ok(Math.abs(distKm(35, 135, 35.009, 135) - 1) < 0.02);
});

import { attachLeisure, leisureChecks, leisureMonthly, prefCheck, LEISURE_ITEMS } from "../public/js/leisure.js";
import LD from "../public/js/leisure-data.js";
test("レジャーと温泉:1人あたりの支出の平均が家計調査に合い、行く割合が社会生活基本調査に近い", () => {
  const Q = attachLeisure(P.map((p) => ({ ...p }))), W = sum(Q, (p) => p.weight);
  for (const it of LEISURE_ITEMS) {
    const mean = sum(Q, (p) => p.weight * p.leisure.yen[it.key]) / W, target = LD.kakei.age[it.item][0] / LD.kakei.age.members[0];
    assert.ok(Math.abs(mean / target - 1) < 0.02, `${it.label} ${mean} ${target}`);
  }
  for (const r of leisureChecks(Q)) assert.ok(Math.abs(r.model - r.value) < 0.04, `${r.label} ${r.model} ${r.value}`);
  // 年収の高い人ほど遊園地に使う額が大きい
  const hi = Q.filter((p) => p.tier === 4 && p.age >= 30 && p.age < 40), lo = Q.filter((p) => p.tier === 0 && p.age >= 30 && p.age < 40);
  assert.ok(sum(hi, (p) => p.leisure.yen.park) / hi.length > 3 * sum(lo, (p) => p.leisure.yen.park) / lo.length);
  // 月ごとの合計は年額に一致する
  const p = Q.find((x) => x.leisure.total > 0); assert.ok(Math.abs(leisureMonthly(p).reduce((a, b) => a + b, 0) - p.leisure.total) < 2);
  const c = prefCheck(Q); assert.ok(c.prefs.length === 47 && Number.isFinite(c.corr));
});

import { attachMind, mindChecks } from "../public/js/mind.js";
test("心の状態:孤独感の全体は調査に合い、一人暮らしは夫婦のみより高い(当てはめに使っていない分け方)", () => {
  const Q = attachMind(P.map((p) => ({ ...p })), 1), rows = mindChecks(Q), get = (l) => rows.find((r) => r.label.includes(l)).model;
  assert.ok(Math.abs(rows[0].model - rows[0].value) < 0.005);
  assert.ok(get("一人暮らし") > get("夫婦のみ"));
  const b = Q.filter((p) => p.mind.big5); assert.ok(Math.abs(b.reduce((a, p) => a + p.mind.big5.C, 0) / b.length - 8.12) < 0.3);
});

import { handout } from "../public/js/purchase.js";
test("買う気持ち:全員に配った給付金のうち使われる割合は、2020年の分析(約22%)に近い", () => {
  const r = handout(P, { yen: 100000, target: "all" }); assert.ok(Math.abs(r.share - 0.22) < 0.01, `${r.share}`);
  assert.ok(handout(P, { target: "low" }).share > r.share);
});

import { attachEnt, entMonthly } from "../public/js/ent.js";
import ED from "../public/js/ent-data.js";
test("エンタメ:1人あたりの平均が家計調査に合い、月ごとの合計が年額になる", () => {
  const Q = attachEnt(P.map((p) => ({ ...p }))), W = sum(Q, (p) => p.weight), m0 = LD.kakei.age.members[0];
  for (const k of Object.keys(ED.items)) { const mean = sum(Q, (p) => p.weight * p.ent.yen[k]) / W; assert.ok(Math.abs(mean / (ED.items[k].age["平均"] / m0) - 1) < 0.02, k); }
  const p = Q.find((x) => x.ent.total > 0); assert.ok(Math.abs(entMonthly(p).reduce((a, b) => a + b, 0) - p.ent.total) < 3);
});

import { remainingAt } from "../public/js/nudge.js";
test("行動を変える工夫:現金のご褒美は、やめて3か月後には効果が残らず、約束つきは残る", () => {
  assert.equal(remainingAt("cash", 3), 0); assert.ok(remainingAt("commit", 3) > 20); assert.equal(remainingAt("cash", 0), 100);
});

import { inboundScenario } from "../public/js/inbound.js";
test("インバウンド:変化なしなら2025年の消費に一致し、円高で減る。県への配分の合計は国の合計に一致", () => {
  const z = inboundScenario({ yen: 0, gdp: 0 }); assert.ok(Math.abs(z.spend - z.base) < 1e-6);
  const r = inboundScenario({ yen: 10 }); assert.ok(r.spend < r.base);
  const ps = Object.values(r.pref).reduce((a, v) => a + v.spend, 0), cs = r.rows.filter((x) => x.name).reduce((a, x) => a + x.spend, 0); assert.ok(ps <= cs + 1e-6 && ps > 0.8 * cs, `${ps} ${cs}`);
});

import PG from "../public/js/pop-grid.js";
import IBD from "../public/js/inbound-data.js";
test("3Dの地図:ます目の人口の合計は国勢調査に近く、外国人の泊数の配分は県の値の合計に一致する", () => {
  const pop = PG.cells.reduce((a, c) => a + c[2], 0); assert.ok(pop > 1.24e8 && pop < 1.27e8, `${pop}`);
  const byPref = {}; for (const c of PG.cells) byPref[PG.prefs[c[3]]] = (byPref[PG.prefs[c[3]]] ?? 0) + c[4];
  for (const p of ["東京都", "京都府", "北海道"]) assert.ok(Math.abs(byPref[p] / IBD.prefs[p].nights["2025"] - 1) < 0.01, p);
  assert.ok(PG.check.corr > 0.9);
});

import { shrink } from "../public/js/shrink.js";
test("ステルス値上げの村:正直な店が先につぶれ、2つのルールで残る。チキンレースでは中身と満足が大きく下がる", () => {
  const f = (k) => trial(shrink, shrink.presets[k].rules, 6, 1, 36).summary;
  const a = f("honest"), b = f("race"), d = f("rules");
  assert.ok(a.honestFirst > 0.8, `${a.honestFirst}`);
  assert.ok(b.content < 0.65 && b.satisfaction < 0.66);
  assert.ok(d.bustHonest < 0.5 && d.satisfaction > 0.85 && d.shareHonest > 0.5);
});

import { fitScore, checkAI, avoidFlags } from "../public/js/interview.js";
test("面談の評価:根拠の引用が文字起こしに無い項目は点数を使わず、避けるべき質問を見つける", () => {
  const t = "面接官:前職での成果は? 応募者:売上を前年比120%にしました。チームの仕組みを作り直しました。";
  const r = checkAI({ criteria: [{ key: "execution", score: 4, evidence: ["売上を前年比120%にしました"] }, { key: "values", score: 5, evidence: ["御社の理念に深く共感しています"] }] }, t, ["execution", "values"]);
  assert.equal(r.items.execution.score, 4); assert.equal(r.items.values.score, null); assert.equal(r.items.values.dropped, 1);
  const f = fitScore([{ key: "execution", w: 3, score: 4 }, { key: "values", w: 2, score: null }]); assert.ok(Math.abs(f.fit - 0.75) < 1e-9 && Math.abs(f.coverage - 0.6) < 1e-9);
  assert.ok(avoidFlags("面接官:ご家族のお仕事は?").length >= 1);
});

import { simulatePL } from "../public/js/whatif.js";
test("もしもの収支:何も変えなければ基準と同じで、価格を上げると客数は弾力性どおりに減る", () => {
  const p = { sales: 3e6, cogs: 35, staff: 4, wage: 250000, rent: 3e5, other: 3e5, invest: 1e7, loan: 8e6, rate: 2, years: 7, cash: 3e6 };
  const a = simulatePL(p), b = simulatePL(p, {}); assert.equal(a.year1.sales, b.year1.sales);
  const c = simulatePL(p, { price: 10, elasticity: 2.62 }); assert.ok(Math.abs(c.volume - 1.1 ** -2.62) < 1e-9);
  assert.ok(Math.abs(a.breakEven - a.fixed / 0.65) < 1);
});

import { sampleOrg, analyzeOrg, quitProb, parseCSV, suggest } from "../public/js/orgdesign.js";
test("組織配置:上司の関わり方と在宅勤務で、やめる見込みが研究の方向に動き、CSVを読める", () => {
  const p = { age: 30, mgr: 3, remote: "なし" }, base = quitProb(p);
  assert.ok(quitProb({ ...p, mgr: 5 }) < base && quitProb({ ...p, mgr: 1 }) > base);
  assert.ok(Math.abs(quitProb({ ...p, mgr: 5 }) / quitProb({ ...p, mgr: 1 }) - 0.4) < 0.03); // 下位10%→上位90%で約60%減
  assert.ok(Math.abs(quitProb({ ...p, remote: "一部" }) / base - 0.67) < 1e-9);
  const P = sampleOrg(), A = analyzeOrg(P); assert.ok(A.leavers > 0 && A.layers >= 3);
  assert.equal(parseCSV("名前,部署,役職,上司,年齢\n山田,営業,一般,佐藤,28").length, 1);
  const s = suggest(P); assert.ok(s.length > 0 && s[0].delta <= 0);
});

import { geocode, kanjiNum } from "../public/js/geocode.js";
test("住所 → 緯度経度:番地つき・都道府県なし・全角数字でも町丁目まで見つかる", async () => {
  assert.equal(kanjiNum(4), "四"); assert.equal(kanjiNum(12), "十二"); assert.equal(kanjiNum(20), "二十");
  const a = await geocode("東京都渋谷区神宮前1-2-3"); assert.equal(a.level, "town"); assert.ok(a.label.endsWith("神宮前一丁目"));
  const b = await geocode("渋谷区神宮前４丁目"); assert.equal(b.level, "town"); assert.ok(Math.abs(b.lat - 35.668) < 0.01);
  const c = await geocode("瑞穂町箱根ケ崎"); assert.equal(c.pref, "東京都");
});

import { siteIndex, forecast, TYPES, baseSales } from "../public/js/storefc.js";
import { insideShare, sumWithin } from "../public/js/storearea.js";
import SMI from "../public/js/smesh/index.js";
test("店舗の売上予測:全国平均の場所なら全国の1店あたり売上、人が多いほど高く、同業が多いほど低い", () => {
  const N = Object.fromEntries(SMI.fields.map((f, i) => [{ retailEst: "rEst", retailEmp: "rEmp", foodEst: "fEst", foodEmp: "fEmp" }[f] ?? f, SMI.total[i]]));
  for (const k of ["cafe", "cvs", "beauty", "juku"]) { const s = siteIndex(k, N, N); assert.ok(Math.abs(s.index - 1) < 0.01, k); }
  // 全国の1万分の1の大きさの商圏(人口・店の数とも同じ比率)なら、ほぼ全国平均
  const small = Object.fromEntries(Object.entries(N).map(([k, v]) => [k, v / 1e4]));
  const f0 = forecast("cafe", small, N); assert.ok(f0.index > 0.8 && f0.index < 1.01);
  const more = forecast("cafe", { ...small, pop: small.pop * 2 }, N), comp = forecast("cafe", { ...small, fEst: small.fEst * 2 }, N);
  assert.ok(more.annualMid > f0.annualMid && comp.annualMid < f0.annualMid);
  // 月ごとの合計は年間と同じ。幅は 中間の0.6〜1.5倍
  assert.ok(Math.abs(f0.monthly.reduce((a, b) => a + b, 0) - f0.annualMid) < 1);
  assert.ok(Math.abs(f0.annualLow / f0.annualMid - 0.6) < 1e-9 && Math.abs(f0.annualHigh / f0.annualMid - 1.5) < 1e-9);
  // 上限・下限:場所の調整は全国平均の 0.35〜3倍(の0.6乗)まで
  const huge = forecast("cvs", { ...small, pop: small.pop * 1000, rEst: 0 }, N); assert.ok(Math.abs(huge.adj - 3 ** 0.6) < 1e-9);
  // 店の形:個人の店 < 平均 < 会社の店(データがある業種)。データがない形は平均にもどる
  const T = TYPES.cafe; assert.ok(baseSales(T, "personal") < baseSales(T, "avg") && baseSales(T, "avg") < baseSales(T, "chain"));
  assert.equal(baseSales(TYPES.cvs, "personal"), TYPES.cvs.perStore);
  assert.ok(forecast("cafe", small, N, "personal").annualMid < f0.annualMid);
  // 業種のデータ:全部に売上・店の数・12か月の波がある
  for (const [k, t] of Object.entries(TYPES)) { assert.ok(t.perStore > 1e6 && t.est > 1000 && t.season.length === 12 && t.basis, k); }
});
test("商圏:円に入る面積の割合で数える(半径0.5kmでメッシュをまるごと数えない)", () => {
  const c = { lat: 35.0 + 1 / 240, lon: 135.0 + 1 / 160, d: 0 }, lat = c.lat, lon = c.lon; // メッシュの中心に店
  assert.equal(insideShare({ ...c, d: 5 }, lat, lon, 1), 0); assert.equal(insideShare({ ...c, d: 0 }, lat, lon, 3), 1);
  const s = insideShare(c, lat, lon, 0.5); assert.ok(s > 0.55 && s < 0.85, s); // 円の面積0.785km²÷メッシュ約1.06km²
  const o = sumWithin([{ ...c, pop: 1000, hh: 0, kids: 0, old: 0, emp: 0, rEst: 0, rEmp: 0, fEst: 0, fEmp: 0 }], 0.5, lat, lon); assert.ok(o.pop > 550 && o.pop < 850);
});
import { maskNames, mergeRuns } from "../public/js/interview.js";
test("面談の評価:名前を伏せる・2回の評価をまとめる・聞くべきでない事項(厚労省の14項目)を見つける", () => {
  assert.equal(maskNames("山田太郎です。山田は営業を担当", "山田太郎、山田"), "[氏名]です。[氏名]は営業を担当");
  assert.equal(maskNames("Aさん", "A"), "Aさん"); // 1文字の名前は置き換えない(ほかの語を壊さないため)
  const a = { items: { x: { score: 4, quotes: ["q1"], dropped: 0 }, y: { score: 2, quotes: ["q2"], dropped: 0 }, z: { score: 3, quotes: ["q3"], dropped: 0 } } };
  const b = { items: { x: { score: 5, quotes: ["q1"], dropped: 1 }, y: { score: 4, quotes: ["q4"], dropped: 0 }, z: { score: null, quotes: [], dropped: 0 } } };
  const m = mergeRuns(a, b);
  assert.equal(m.items.x.score, 4.5); assert.equal(m.items.x.unstable, false); assert.equal(m.items.y.unstable, true); assert.equal(m.items.z.score, 3); assert.equal(m.items.z.unstable, true);
  assert.equal(m.unstable, 2); assert.deepEqual(m.items.y.quotes, ["q2", "q4"]);
  const f = avoidFlags("現住所の略図を出してください。健康診断の結果は?"); assert.equal(f.length, 2);
});
import { decodePolyline, inTown, shareInCircle, townsInCircle, densityClass } from "../public/js/storemap.js";
import { storeSummary } from "../public/js/storefc.js";
test("地図:町の形の読み込み(Polyline)・町の中かどうか・円に入る割合", () => {
  const d = decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@"); // Google の説明にある例
  assert.deepEqual(d, [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
  const sq = { name: "テスト町", pop: 1000, area: 4, rings: [[[134.99, 34.99], [134.99, 35.01], [135.01, 35.01], [135.01, 34.99], [134.99, 34.99]]] };
  assert.equal(inTown(sq, 135, 35), true); assert.equal(inTown(sq, 135.02, 35), false);
  assert.equal(shareInCircle(sq, 35, 135, 10), 1); assert.equal(shareInCircle(sq, 36, 135, 1), 0);
  const half = shareInCircle(sq, 35, 135.01, 0.9); assert.ok(half > 0.2 && half < 0.5, half); // 町の東の端に店。円の右半分は町の外
  assert.equal(townsInCircle([sq], 35, 135, 10)[0].pop, 1000); assert.equal(densityClass(sq), 0); assert.equal(densityClass({ pop: 50000, area: 2 }), 4);
});
test("売上予測の一文まとめ:基準との差と、その理由を書く", () => {
  const T = { name: "喫茶店・カフェ" }, base = { base: 2e7, annualLow: 1e7, annualHigh: 2.5e7, expected: 14, localComp: 20, index: 0.66 };
  const s = storeSummary({ label: "東京都渋谷区神宮前一丁目", T, form: "avg", fc: { ...base, annualMid: 1.6e7 }, r: 0.5 });
  assert.ok(s.includes("約20%低め") && s.includes("需要から見た目安より多い") && s.includes("1,600万円"), s);
  const t = storeSummary({ label: "A", T, form: "avg", fc: { ...base, annualMid: 2e7, index: 1, localComp: 10, expected: 10 }, r: 1 }); assert.ok(t.includes("ほぼ同じ") && t.includes("つり合って"), t);
});
import { lineLabel, lineColor, cityPop } from "../public/js/storemap.js";
test("地図:路線の名前と色・市区町村の人口(令和7年国勢調査)", () => {
  assert.equal(lineLabel({ kind: 4, name: "3号線銀座線", comp: "東京地下鉄" }), "銀座線");
  assert.equal(lineLabel({ kind: 4, name: "1号線(御堂筋線)", comp: "大阪市高速電気軌道" }), "御堂筋線");
  assert.equal(lineLabel({ kind: 2, name: "山手線", comp: "東日本旅客鉄道" }), "JR山手線");
  assert.equal(lineLabel({ kind: 4, name: "本線", comp: "京成電鉄" }), "京成本線");
  assert.equal(lineColor({ kind: 4, name: "3号線銀座線", comp: "東京地下鉄" }), "#f39700");
  assert.equal(lineColor({ kind: 1, name: "東海道新幹線", comp: "東海旅客鉄道" }), "#1e50a2");
  assert.equal(lineColor({ kind: 4, name: "小田原線", comp: "小田急電鉄" }), lineColor({ kind: 4, name: "小田原線", comp: "小田急電鉄" })); // 名前から決まる色は毎回同じ
  const s = cityPop("東京都", "渋谷区"); assert.equal(s.pop, 238826); assert.equal(s.pop2020, 243883); // 2020年の値は国勢調査の公表値と一致
  const k = cityPop("大阪府", "大阪市北区"); assert.equal(k.parent.name, "大阪市"); assert.ok(k.parent.pop > 2.7e6);
  assert.equal(cityPop("東京都", "存在しない区"), null);
});
import { zipOf, zipLookup, suggestAddress } from "../public/js/geocode.js";
test("住所:郵便番号でも探せる・入力の途中で候補が出る", async () => {
  for (const z of ["150-0001", "1500001", "〒150-0001", "〒１５０－０００１"]) assert.equal(zipOf(z), "1500001", z);
  assert.equal(zipOf("東京都渋谷区神宮前1-2-3"), null);
  const a = await zipLookup("1500001"); assert.equal(a.pref, "東京都"); assert.equal(a.city, "渋谷区"); assert.equal(a.town, "神宮前");
  const g = await geocode("150-0001"); assert.equal(g.level, "town"); assert.ok(g.label.includes("〒150-0001") && g.label.includes("神宮前")); assert.ok(Math.abs(g.lat - 35.669) < 0.01);
  const u = await geocode("530-0001"); assert.ok(u.label.includes("梅田"));
  assert.ok((await suggestAddress("150")).every((x) => x.label.startsWith("〒150-")));
  assert.ok((await suggestAddress("渋谷区神宮前1"))[0].label.endsWith("神宮前一丁目"));
  assert.ok((await suggestAddress("大阪市北"))[0].label.endsWith("大阪市北区"));
  assert.equal((await geocode("愛知県蒲郡市")).level, "city"); // 郡を外すと「市」だけになる名前も正しく探せる
});
import { fitCalibration, checkCalibration, applyCalibration, parseYen, parseStoreRows, matchType } from "../public/js/storecalib.js";
import { buildReportHTML } from "../public/js/storereport.js";
test("実績で補正:会社の水準 k と場所の差の反映 d を求め、1店ずつ外して確かめる", () => {
  const mk = (idx, k, d) => ({ base: 2e7, idx, actual: k * 2e7 * idx ** d });
  const five = [0.6, 0.8, 1, 1.2, 1.5].map((i) => mk(i, 1.3, 0.6)), f5 = fitCalibration(five, 0.6);
  assert.ok(f5.fitted && !f5.slopeFitted && Math.abs(f5.d - 0.6) < 1e-9); assert.ok(Math.abs(f5.k - 1.3 ** (5 / 7)) < 1e-9); // 5店:控えめ(5/7)
  const eight = [0.5, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5].map((i) => mk(i, 1.3, 0.9)), f8 = fitCalibration(eight, 0.6);
  assert.ok(f8.slopeFitted && Math.abs(f8.d - 0.9) < 1e-9 && Math.abs(f8.k - 1.3 ** 0.8) < 1e-9);
  assert.equal(fitCalibration(five.slice(0, 2), 0.6).fitted, false); // 2店では補正しない
  const chk = checkCalibration(eight, 0.6); assert.ok(chk.after < chk.before, `${chk.after} < ${chk.before}`);
  const fc = { index: 1.5, adj: 1.5 ** 0.6, annualMid: 100, annualLow: 60, annualHigh: 150, monthly: Array(12).fill(100 / 12) };
  const a = applyCalibration(fc, f8, 0.6, [0.35, 3]); assert.ok(Math.abs(a.calib.m - f8.k * 1.5 ** (0.9 - 0.6)) < 1e-9 && Math.abs(a.annualMid - 100 * a.calib.m) < 1e-9);
  assert.ok(Math.abs(a.adj - 1.5 ** f8.d) < 1e-9); // 「売上への反映」は場所の効き目だけ(会社の水準 k は入れない)
});
test("実績の貼り付け:万円・円・億の読み分け、タブとカンマ(引用符つき)、見出しの行は読み飛ばす", () => {
  assert.equal(parseYen("4200"), 4.2e7); assert.equal(parseYen("4,200万円"), 4.2e7); assert.equal(parseYen("42000000"), 4.2e7); assert.equal(parseYen("4.2億"), 4.2e8); assert.equal(parseYen("１２００"), 1.2e7); assert.equal(parseYen("abc"), null);
  const T = { cafe: { name: "喫茶店・カフェ" }, izakaya: { name: "居酒屋・ビヤホール" } };
  assert.equal(matchType("カフェ", T, "x"), "cafe"); assert.equal(matchType("居酒屋", T, "x"), "izakaya"); assert.equal(matchType("", T, "x"), "x");
  const r = parseStoreRows("店名\t住所\t年間売上\n本店\t東京都渋谷区神宮前4丁目\t4200\tカフェ\n\"新宿店\",\"160-0022\",\"3,800\"\n壊れた行", T, "izakaya");
  assert.equal(r.rows.length, 2); assert.deepEqual(r.skipped, [1, 4]);
  assert.equal(r.rows[0].type, "cafe"); assert.equal(r.rows[1].type, "izakaya"); assert.equal(r.rows[1].actual, 3.8e7); assert.equal(r.rows[1].address, "160-0022");
});
test("報告書:結果の数字・出典が入り、文字はエスケープされる", () => {
  const html = buildReportHTML({ title: "t", place: "東京都渋谷区<神宮前>", typeName: "喫茶店・カフェ", formName: "全国の平均的な店", radius: 0.5, date: "2026年11月29日", client: "A社", caseName: "", summary: "まとめ<script>", kpis: [["年間の売上(中間)", "1,684万円", "幅"]], calib: "", warnings: ["注意1"], mapImg: null, city: [["人口", "238,826人"]], towns: [["神宮前一丁目", 100, 1954]], stations: [["原宿", "0.24", 134814]], comps: [["テスト店", "0.53", "x"]], monthly: Array(12).fill(1.4e6), seasonSource: "家計調査", pl: [["1年目の売上", "1,684万円"]], method: ["m1"], sources: ["s1"] });
  assert.ok(html.startsWith("<!doctype html>") && html.includes("1,684万円") && html.includes("238,826人") && html.includes("原宿") && html.includes("テスト店") && html.includes("1年目の売上"));
  assert.ok(!html.includes("<神宮前>") && !html.includes("まとめ<script>") && html.includes("&lt;神宮前&gt;"));

  // 地図の画像はPNGのデータだけを入れる(ほかの文字列は入れずに、画像なしの案内を出す)
  const base = { title: "t", place: "p", typeName: "x", formName: "y", radius: 1, date: "d", summary: "s", kpis: [], warnings: [], monthly: Array(12).fill(1e6), seasonSource: "", method: [], sources: [] };
  assert.ok(buildReportHTML({ ...base, mapImg: "data:image/png;base64,iVBORw0KGgo=" }).includes('<img src="data:image/png;base64,iVBORw0KGgo="'));
  const bad = buildReportHTML({ ...base, mapImg: 'x" onerror="alert(1)' });
  assert.ok(!bad.includes("<img") && !bad.includes("onerror") && bad.includes("地図の画像を作れませんでした"));
});

import { gvFlow, inWindow, PLATFORMS } from "../public/js/gvflow.js";
import { splitReviews, readReview, repeatedWords, targetLine, adLine, PRESETS as VOICE_PRESETS } from "../public/js/voice.js";
import { tierShares, unitProfit, tierCheck } from "../public/js/tiers.js";
test("商品ページの閲覧と回遊:売れ筋だけのROASと、カテゴリ全体のROAS", () => {
  const p = { ad: 100000, cpc: 50, starPrice: 3000, starCvr: 0.1, starMargin: 0.4, hop: 0.3, nurPrice: 8000, nurCvr: 0.02, later: 0.06, laterDays: 14, nurMargin: 0.45, window: 7 };
  const r = gvFlow(p);
  near(r.views, 2000, 1e-9); near(r.product.roas, 6, 1e-9); // 2000回×10%×3,000円÷10万円
  near(r.share, 1 - Math.exp(-0.5), 1e-12); // 平均14日で買う人のうち7日以内
  near(r.all.roas, (600000 + 600 * 0.02 * 8000 + 600 * 0.06 * 8000) / 100000, 1e-9);
  assert.ok(r.product.roas < r.counted.roas && r.counted.roas < r.all.roas);
  near(r.product.breakeven, 1 / 0.4, 1e-9); // 粗利率40%なら、黒字に必要なROASは250%
  assert.equal(inWindow(0, 14), 0); assert.equal(inWindow(7, 0), 1);
  assert.equal(PLATFORMS.amazon.window, 7); assert.equal(PLATFORMS.rakuten.window, null); // 確かめられた数字だけ入れる
});
test("口コミとターゲット:迷いと対応を拾い、一行と広告の一文にする", () => {
  const rs = splitReviews("髪型を決めずに行ったら、写真を見ながら一緒に選んでくれた。\n\n初めてで不安だったけど、丁寧に説明してくれた。\n\n髪型が決まらず迷っていたのに、似合う長さを提案してくれた。").map(readReview);
  assert.equal(rs.length, 3); assert.deepEqual(rs[0].worries, ["髪型を決めずに行ったら"]); assert.deepEqual(rs[0].answers, ["写真を見ながら一緒に選んでくれた"]);
  assert.deepEqual(repeatedWords(rs)[0], { word: "髪型", n: 2 });
  assert.equal(splitReviews("a\nb\n\n").length, 2); assert.equal(splitReviews("").length, 0);
  assert.equal(targetLine(VOICE_PRESETS[1]), "英語を話したい。でも「間違えるのが恥ずかしい」で止まり、今は「単語アプリばかり使っている」人。");
  assert.equal(adLine(VOICE_PRESETS[2]).startsWith("自宅で使えるか不安な人へ。"), true); // 「不安」には「な」をつける
  assert.equal(targetLine({ want: "x", barrier: "", behavior: "y" }), "");
});
test("松竹梅の価格設計:選ばれる割合と、利益が残るかの確認", () => {
  const plans = [{ price: 30000, cost: 2000, hours: 0, who: "自分で進めたい", change: "自分のペースで学べる" }, { price: 50000, cost: 2000, hours: 1.5, who: "添削してほしい", change: "修正点が分かる" }, { price: 100000, cost: 2000, hours: 3.5, who: "個別に相談したい", change: "進め方が決まる" }];
  const all = tierShares([0.5, 0.35, 0.15], [1, 1, 1], 0); near(all[0], 0.5, 1e-12); near(all[1], 0.35, 1e-12); near(all[2], 0.15, 1e-12);
  const vague = tierShares([0.5, 0.35, 0.15], [1, 0.2, 0.2], 0); assert.ok(vague[0] > 0.8, "上のプランの価値が伝わらないと、梅ばかりになる");
  const comp = tierShares([0.5, 0.35, 0.15], [1, 1, 1], 0.1); near(comp.reduce((a, b) => a + b, 0), 1, 1e-12); near(comp[1], 0.35 + 0.05 + 0.015, 1e-12);
  assert.equal(unitProfit(plans[1], 4000), 42000);
  assert.equal(tierCheck(plans, all, 4000).length, 0);
  const heavy = plans.map((p, i) => (i === 2 ? { ...p, hours: 20 } : p)); assert.ok(tierCheck(heavy, all, 4000).some((w) => w.includes("松")));
  assert.ok(tierCheck(plans.map((p, i) => (i === 1 ? { ...p, change: "" } : p)), all, 4000).some((w) => w.includes("曖昧")));
  assert.ok(tierCheck(plans, vague, 4000).some((w) => w.includes("梅ばかり")));
});
