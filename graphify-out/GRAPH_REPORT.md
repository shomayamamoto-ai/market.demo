# Graph Report - market.demo  (2026-11-29)

## Corpus Check
- 111 files · ~120,798 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 908 nodes · 2585 edges · 41 communities (36 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 42 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2eefb9aa`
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
- charts.js
- experiments.js
- esc
- multiLine
- ent.js
- labormkt.js
- lab.js
- build_data.py
- cvs.js
- insurance.js
- 日本市場シミュレーター
- crime.js
- build_cohort.py
- education.js
- workfin.js
- persist.js

## God Nodes (most connected - your core abstractions)
1. `esc()` - 112 edges
2. `multiLine()` - 49 edges
3. `clamp()` - 44 edges
4. `makeRng()` - 38 edges
5. `buildNav()` - 35 edges
6. `mountStoreForecast()` - 35 edges
7. `hbar()` - 31 edges
8. `init()` - 29 edges
9. `pct()` - 27 edges
10. `num()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `lab()` --calls--> `trial()`  [EXTRACTED]
  test/model.test.js → public/js/lab.js
- `runReport()` --indirect_call--> `esc()`  [INFERRED]
  public/js/app.js → public/js/charts.js
- `openVisual()` --indirect_call--> `esc()`  [INFERRED]
  public/js/app.js → public/js/charts.js
- `gatherCrowd()` --indirect_call--> `esc()`  [INFERRED]
  public/js/app.js → public/js/charts.js
- `drawRecent()` --calls--> `esc()`  [EXTRACTED]
  public/js/storefc.js → public/js/charts.js

## Import Cycles
- None detected.

## Communities (41 total, 5 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.06
Nodes (106): aCard(), applyYear(), attachCopy(), breakdownTable(), buildHub(), busy(), chain3d(), chainCompare() (+98 more)

### Community 1 - "storefc.js"
Cohesion: 0.05
Nodes (68): attachAddressSuggest(), cache, cities(), geocode(), GEOCODE_CREDIT, half(), KAN, kanjiNum() (+60 more)

### Community 2 - "abtest.js"
Cohesion: 0.06
Nodes (64): APPEALS, askCompany(), CO, compareAB(), createABScene(), man(), mountABTest(), api() (+56 more)

### Community 3 - "leisure.js"
Cohesion: 0.07
Nodes (44): countryDemand(), INBOUND_ASSUMPTIONS, inboundScenario(), COS, createJapan3D(), destinationWeights(), esc(), MODE_COLOR (+36 more)

### Community 4 - "server.js"
Cohesion: 0.07
Nodes (37): dependencies, @anthropic-ai/sdk@^1.12.0, zod@^4.6.7, description, engines, node, name, private (+29 more)

### Community 6 - "model.test.js"
Cohesion: 0.07
Nodes (29): council, DEFAULT_PLAN, economy, elders, BASIS_NOTE, CATALOG, findScreens(), scoreboard() (+21 more)

### Community 7 - "clamp"
Cohesion: 0.13
Nodes (20): climb, CLIMB_ASSUMPTIONS, COLOR, COUNCIL_ASSUMPTIONS, NAME, TYPES, ECONOMY_ASSUMPTIONS, JAPAN_PATH (+12 more)

### Community 8 - "market.js"
Cohesion: 0.15
Nodes (22): AGE_BANDS, ageBandOf(), CATEGORY_KEYS, CATEGORY_LABEL, createSim(), sim, mediaAffinity(), runMany() (+14 more)

### Community 9 - "org.js"
Cohesion: 0.13
Nodes (23): createOrg(), ENTRANT_AGES, MODE_KEYS, MODES, nationalSeparation(), ORG_ASSUMPTIONS, PRESETS, runOrg() (+15 more)

### Community 10 - "composite.js"
Cohesion: 0.18
Nodes (17): lrain(), mountComposite(), rainEffects(), turnoutEffects(), YEARS, twoWay(), corr(), fit() (+9 more)

### Community 11 - "politics.js"
Cohesion: 0.15
Nodes (19): buildGuide(), CATEGORIES, leisureChecks(), mindChecks(), BURDEN_BY_AGE, burdenByAge(), burdenTable(), CLASSES (+11 more)

### Community 12 - "mind.js"
Cohesion: 0.16
Nodes (17): attachMind(), band10(), centerWithin(), CH, empKey(), HH, INC, K (+9 more)

### Community 13 - "custom.js"
Cohesion: 0.24
Nodes (17): anchor(), ANCHORS, COLORS, CUSTOM_ASSUMPTIONS, customChecks(), discount(), mountCustom(), opt() (+9 more)

### Community 14 - "createVisual"
Cohesion: 0.20
Nodes (18): describePersona(), buildProp(), createStage(), apply(), applyTerrain(), frame(), placeDecor(), setFrames() (+10 more)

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

### Community 23 - "charts.js"
Cohesion: 0.27
Nodes (9): hbar(), pyramid(), project(), mountMarriage(), tfrOf(), hokurikuCheck(), MODE_COEF, mountTravel() (+1 more)

### Community 24 - "experiments.js"
Cohesion: 0.15
Nodes (9): commons, COMMONS_ASSUMPTIONS, PAY, phi(), split, SPLIT_ASSUMPTIONS, STRATS, threshold (+1 more)

### Community 25 - "esc"
Cohesion: 0.26
Nodes (9): buildNav(), esc(), mountInbound(), mountMind(), mountOrgEvidence(), handout(), lowTercile(), mountPurchase() (+1 more)

### Community 26 - "multiLine"
Cohesion: 0.23
Nodes (9): multiLine(), AD_SETTING, AGES, mid(), mountInfluence(), DECAY, mountNudge(), ONESHOT (+1 more)

### Community 27 - "ent.js"
Cohesion: 0.24
Nodes (9): vbar(), AGE_COLS, ageIdx(), entMonthly(), headAge(), KEYS, mountEnt(), Q (+1 more)

### Community 28 - "labormkt.js"
Cohesion: 0.33
Nodes (7): beveridge(), last(), mountLaborMarket(), pts(), SC, WALL_BINS, wallCompare()

### Community 29 - "lab.js"
Cohesion: 0.39
Nodes (7): copyButton(), FMT, fmt(), mountLab(), trial(), verifyTable(), lab()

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

### Community 38 - "education.js"
Cohesion: 0.60
Nodes (3): mountEducation(), series(), wageCurves()

### Community 39 - "workfin.js"
Cohesion: 0.60
Nodes (4): flowFrom(), mountWorkFin(), stayShare(), yrs

### Community 40 - "persist.js"
Cohesion: 0.50
Nodes (3): persist, PERSIST_ASSUMPTIONS, TYPES

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `app.js`, `storefc.js`, `abtest.js`, `leisure.js`, `clamp`, `org.js`, `composite.js`, `politics.js`, `mind.js`, `custom.js`, `createVisual`, `elections.js`, `newstation.js`, `storecalib.js`, `charts.js`, `multiLine`, `ent.js`, `labormkt.js`, `lab.js`, `cvs.js`, `insurance.js`, `crime.js`, `education.js`, `workfin.js`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `esc()` (e.g. with `gatherCrowd()` and `openVisual()`) actually correct?**
  _`esc()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05604719764011799 - nodes in this community are weakly interconnected._
- **Are the 2 inferred relationships involving `buildNav()` (e.g. with `pageAIFailed()` and `showTab()`) actually correct?**
  _`buildNav()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `storefc.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05171907140758154 - nodes in this community are weakly interconnected._
- **Should `abtest.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06054054054054054 - nodes in this community are weakly interconnected._
- **Should `leisure.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06623376623376623 - nodes in this community are weakly interconnected._