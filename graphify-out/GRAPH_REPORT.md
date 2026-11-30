# Graph Report - market.demo  (2026-11-30)

## Corpus Check
- 118 files · ~125,949 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 961 nodes · 2720 edges · 56 communities (47 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 44 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0569e685`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- storefc.js
- abtest.js
- leisure.js
- server.js
- model.test.js
- clamp
- market.js
- org.js
- composite.js
- politics.js
- mind.js
- custom.js
- createVisual
- elections.js
- newstation.js
- storecalib.js
- build_storebench.py
- personas.js
- build_towns.py
- build_inbound_map.py
- re
- hbar
- experiments.js
- esc
- multiLine
- ent.js
- labormkt.js
- buildNav
- build_data.py
- cvs.js
- insurance.js
- 日本市場シミュレーター
- crime.js
- build_cohort.py
- saveCase
- workfin.js
- persist.js
- guide.js
- ask.js
- gvflow.js
- Documentation Lookup
- voice.js
- marriage.js
- report.js
- createStage
- council.js
- influence.js
- island.js
- CLAUDE.md
- sim
- .claude/CLAUDE.md
- context7.md

## God Nodes (most connected - your core abstractions)
1. `esc()` - 120 edges
2. `multiLine()` - 49 edges
3. `clamp()` - 44 edges
4. `buildNav()` - 38 edges
5. `makeRng()` - 38 edges
6. `mountStoreForecast()` - 35 edges
7. `hbar()` - 31 edges
8. `init()` - 29 edges
9. `pct()` - 27 edges
10. `num()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `lab()` --calls--> `trial()`  [EXTRACTED]
  test/model.test.js → public/js/lab.js
- `drawRecent()` --calls--> `esc()`  [EXTRACTED]
  public/js/storefc.js → public/js/charts.js
- `server` --calls--> `describeError()`  [EXTRACTED]
  server.js → src/llm.js
- `server` --calls--> `llmAvailable()`  [EXTRACTED]
  server.js → src/llm.js
- `buildNav()` --calls--> `mountABTest()`  [EXTRACTED]
  public/js/app.js → public/js/abtest.js

## Import Cycles
- None detected.

## Communities (56 total, 9 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.06
Nodes (112): aCard(), applyYear(), attachCopy(), breakdownTable(), buildHub(), busy(), chain3d(), chainCompare() (+104 more)

### Community 1 - "storefc.js"
Cohesion: 0.05
Nodes (68): attachAddressSuggest(), cache, cities(), geocode(), GEOCODE_CREDIT, half(), KAN, kanjiNum() (+60 more)

### Community 2 - "abtest.js"
Cohesion: 0.16
Nodes (20): APPEALS, askCompany(), CO, compareAB(), createABScene(), man(), mountABTest(), askIsGone() (+12 more)

### Community 3 - "leisure.js"
Cohesion: 0.07
Nodes (45): countryDemand(), INBOUND_ASSUMPTIONS, inboundScenario(), mountInbound(), COS, createJapan3D(), destinationWeights(), esc() (+37 more)

### Community 4 - "server.js"
Cohesion: 0.07
Nodes (37): dependencies, @anthropic-ai/sdk@^1.12.0, zod@^4.6.7, description, engines, node, name, private (+29 more)

### Community 6 - "model.test.js"
Cohesion: 0.08
Nodes (22): climb, CLIMB_ASSUMPTIONS, CUSTOM_ASSUMPTIONS, TEMPLATES, elders, labor, maker, regime (+14 more)

### Community 7 - "clamp"
Cohesion: 0.21
Nodes (11): economy, ECONOMY_ASSUMPTIONS, JAPAN_PATH, ELDERS_ASSUMPTIONS, LABOR_ASSUMPTIONS, MAKER_ASSUMPTIONS, REGIME_ASSUMPTIONS, makeRng() (+3 more)

### Community 8 - "market.js"
Cohesion: 0.21
Nodes (14): AGE_BANDS, ageBandOf(), CATEGORIES, CATEGORY_KEYS, aggregateReactions(), breakdown(), PRICE, segmentProb() (+6 more)

### Community 9 - "org.js"
Cohesion: 0.12
Nodes (25): createOrg(), ENTRANT_AGES, MODE_KEYS, MODES, nationalSeparation(), ORG_ASSUMPTIONS, PRESETS, runOrg() (+17 more)

### Community 10 - "composite.js"
Cohesion: 0.18
Nodes (17): lrain(), mountComposite(), rainEffects(), turnoutEffects(), YEARS, twoWay(), corr(), fit() (+9 more)

### Community 11 - "politics.js"
Cohesion: 0.16
Nodes (18): buildGuide(), findScreens(), leisureChecks(), BURDEN_BY_AGE, burdenByAge(), burdenTable(), CLASSES, consumptionTaxOf() (+10 more)

### Community 12 - "mind.js"
Cohesion: 0.14
Nodes (19): attachMind(), band10(), centerWithin(), CH, empKey(), HH, INC, K (+11 more)

### Community 13 - "custom.js"
Cohesion: 0.30
Nodes (16): anchor(), ANCHORS, COLORS, customChecks(), discount(), mountCustom(), opt(), psychologyChecks() (+8 more)

### Community 14 - "createVisual"
Cohesion: 0.39
Nodes (9): describePersona(), createVisual(), buildCrowd(), finish(), frame(), pick(), say(), setCrowd() (+1 more)

### Community 15 - "elections.js"
Cohesion: 0.29
Nodes (14): CAPS, dhondt(), districtsOf(), ELECTION_ASSUMPTIONS, electionChecks(), fitK(), isOther(), listCaps() (+6 more)

### Community 16 - "newstation.js"
Cohesion: 0.21
Nodes (14): analyzeSite(), distKm(), LINEAR, median(), meshCenter(), mountNewStation(), NS_ASSUMPTIONS, quant() (+6 more)

### Community 17 - "storecalib.js"
Cohesion: 0.22
Nodes (16): applyCalibration(), CALIB, checkCalibration(), fitCalibration(), half(), man(), matchType(), mean() (+8 more)

### Community 18 - "build_storebench.py"
Cohesion: 0.18
Nodes (7): e24(), esa(), food(), pre(), retail(), season(), svc()

### Community 19 - "personas.js"
Cohesion: 0.21
Nodes (14): ADOPTER_TYPES, allocate(), applyIncomeTier(), ASSUMPTIONS, bandOf(), buildPersona(), generatePersonas(), HOUSEHOLD_LABEL (+6 more)

### Community 20 - "build_towns.py"
Cohesion: 0.21
Nodes (5): enc_num(), polyline(), clean(), read_dbf(), read_shp()

### Community 21 - "build_inbound_map.py"
Cohesion: 0.18
Nodes (7): elasticity(), corr(), inside(), near_station(), pref_of(), ring_area_m2(), simplify()

### Community 23 - "hbar"
Cohesion: 0.60
Nodes (5): hbar(), hokurikuCheck(), MODE_COEF, mountTravel(), railShareAfter()

### Community 24 - "experiments.js"
Cohesion: 0.15
Nodes (9): commons, COMMONS_ASSUMPTIONS, PAY, phi(), split, SPLIT_ASSUMPTIONS, STRATS, threshold (+1 more)

### Community 25 - "esc"
Cohesion: 0.38
Nodes (4): handout(), lowTercile(), mountPurchase(), MPC

### Community 26 - "multiLine"
Cohesion: 0.27
Nodes (8): multiLine(), mountEducation(), series(), wageCurves(), DECAY, mountNudge(), ONESHOT, remainingAt()

### Community 27 - "ent.js"
Cohesion: 0.24
Nodes (9): vbar(), AGE_COLS, ageIdx(), entMonthly(), headAge(), KEYS, mountEnt(), Q (+1 more)

### Community 28 - "labormkt.js"
Cohesion: 0.33
Nodes (7): beveridge(), last(), mountLaborMarket(), pts(), SC, WALL_BINS, wallCompare()

### Community 29 - "buildNav"
Cohesion: 0.16
Nodes (18): buildNav(), COL, DEFAULT, mountTiers(), NAMES, pct(), TIER_ASSUMPTIONS, tierCheck() (+10 more)

### Community 31 - "cvs.js"
Cohesion: 0.48
Nodes (5): band(), cvsMarket(), cvsShareOf(), cvsYenOf(), mountCvs()

### Community 32 - "insurance.js"
Cohesion: 0.43
Nodes (5): avg(), mountInsurance(), quakeEffect(), QUAKES, quakeTable()

### Community 33 - "日本市場シミュレーター"
Cohesion: 0.29
Nodes (6): AIモード(お題の読み取り・AIインタビュー)を使う場合, しくみ, できること, 使い方, 日本市場シミュレーター, 結果を読むときの注意

### Community 35 - "crime.js"
Cohesion: 0.53
Nodes (4): fraudOutreach(), lastOf(), mountCrime(), pts()

### Community 36 - "build_cohort.py"
Cohesion: 0.47
Nodes (3): e0(), life(), solve()

### Community 38 - "saveCase"
Cohesion: 0.36
Nodes (16): caseSummary(), man(), mountCases(), blank(), deleteCase(), exportCases(), fire(), getCase() (+8 more)

### Community 39 - "workfin.js"
Cohesion: 0.47
Nodes (4): flowFrom(), mountWorkFin(), stayShare(), yrs

### Community 40 - "persist.js"
Cohesion: 0.50
Nodes (3): persist, PERSIST_ASSUMPTIONS, TYPES

### Community 41 - "guide.js"
Cohesion: 0.23
Nodes (14): createSim(), DEFAULT_PLAN, mediaAffinity(), runMany(), BASIS_NOTE, CATALOG, marketingChecks(), scoreboard() (+6 more)

### Community 42 - "ask.js"
Cohesion: 0.21
Nodes (12): api(), ASK_LIMITS, askBrief(), askReactions(), askReport(), AUDIENCE, checkBrief(), checkReactions() (+4 more)

### Community 43 - "gvflow.js"
Cohesion: 0.29
Nodes (12): flowSvg(), GV_ASSUMPTIONS, gvFlow(), IN, inWindow(), mountGvFlow(), n0(), PCT (+4 more)

### Community 44 - "Documentation Lookup"
Cohesion: 0.17
Nodes (11): Authentication, Common Mistakes, Documentation Lookup, Error Handling, Result fields, Selection process, Step 1: Resolve a Library, Step 2: Query Documentation (+3 more)

### Community 45 - "voice.js"
Cohesion: 0.29
Nodes (11): adLine(), askVoice(), HINTS, mountVoice(), PRESETS, readReview(), repeatedWords(), splitReviews() (+3 more)

### Community 46 - "marriage.js"
Cohesion: 0.27
Nodes (6): BANDS, future, FUTURE_ASSUMPTIONS, project(), mountMarriage(), tfrOf()

### Community 47 - "report.js"
Cohesion: 0.28
Nodes (7): CATEGORY_LABEL, DIFFUSION_ASSUMPTIONS, buildReport(), monthlyPayment(), PURPOSES, reportMetrics(), SCENARIO_LABEL

### Community 48 - "createStage"
Cohesion: 0.42
Nodes (9): buildProp(), createStage(), apply(), applyTerrain(), frame(), placeDecor(), setFrames(), setTerrain() (+1 more)

### Community 49 - "council.js"
Cohesion: 0.33
Nodes (5): COLOR, council, COUNCIL_ASSUMPTIONS, NAME, TYPES

### Community 50 - "influence.js"
Cohesion: 0.40
Nodes (4): AD_SETTING, AGES, mid(), mountInfluence()

### Community 51 - "island.js"
Cohesion: 0.33
Nodes (4): COLOR, island, ISLAND_ASSUMPTIONS, LABEL

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `app.js` to `storefc.js`, `abtest.js`, `leisure.js`, `clamp`, `org.js`, `composite.js`, `politics.js`, `mind.js`, `custom.js`, `elections.js`, `newstation.js`, `storecalib.js`, `hbar`, `esc`, `multiLine`, `ent.js`, `labormkt.js`, `buildNav`, `cvs.js`, `insurance.js`, `crime.js`, `saveCase`, `workfin.js`, `gvflow.js`, `voice.js`, `marriage.js`, `createStage`, `influence.js`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `esc()` (e.g. with `gatherCrowd()` and `openVisual()`) actually correct?**
  _`esc()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.057399230878792194 - nodes in this community are weakly interconnected._
- **Are the 2 inferred relationships involving `buildNav()` (e.g. with `pageAIFailed()` and `showTab()`) actually correct?**
  _`buildNav()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `storefc.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05171907140758154 - nodes in this community are weakly interconnected._
- **Should `leisure.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06641604010025062 - nodes in this community are weakly interconnected._
- **Should `server.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06765327695560254 - nodes in this community are weakly interconnected._