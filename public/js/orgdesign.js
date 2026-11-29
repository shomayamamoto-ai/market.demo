// 組織配置・異動:社員の一覧(部署・役職・上司・年齢・労働時間など)から、組織の状態を見て、異動を試し、改善案を出す。
// 1年間にやめる見込みは「年齢ごとの離職率(厚生労働省 雇用動向調査 2025年)× 上司の関わり方の効果 × 在宅勤務の効果」で計算する。
// 研究で確率に直せない要素(長時間労働・熱意・ハラスメント)は、確率には入れず「注意」として示す。
import { separationAt } from "./org.js";
import { esc } from "./charts.js";
import { getCase, saveCase } from "./consult-case.js";

export const ORGD_ASSUMPTIONS = {
  base: { value: "年齢別の離職率", note: "厚生労働省「令和7年 雇用動向調査」の年齢階級別の離職率(常用労働者)。会社の実際の離職率が分かれば、全体をその水準にそろえられる" },
  manager: { value: -0.36, note: "上司の部下への関わり方(1〜5)の効果。関わり方が下位10%の上司から上位90%の上司に代わると、部下の離職が約60%減る(Hoffman & Tadelis、NBER。米国の大企業のデータ)。1→上位90%、3→中央、5→上位10%とみなし、標準偏差あたり約−36%で計算" },
  hybrid: { value: 0.67, note: "週の一部を在宅にした人の離職は、約33%少ない(Bloom, Han & Liang、無作為化比較試験。中国の企業。成果は変わらず)" },
  hours: { value: [50, 55, 60], note: "週の労働時間が50時間までは心の健康の悪化がはっきりせず、50〜55時間・55〜60時間・60時間超で段階的に悪化(日本のデータ。GHQ-12で+1.10・+1.65・+2.29点)" },
  span: { value: [3, 10], note: "1人の上司が直接見る部下の人数の目安(3人未満・10人超を注意。仮定)。参考:日本では課長級以上1人あたりの社員は平均9.1人(役職のない人は6.8人。厚生労働省 賃金構造基本統計調査2025から計算)。管理職の部下の数(非正規を含む)は中央値が10〜14人の帯(労働政策研究・研修機構 2020年調査)。部下を見きれない上司ほど、評価が数字や過去の評価に頼りやすいという研究もある(中嶋 2004)。部下の数が上司の負担や働きがいに与える影響を直接測った研究は、今回の調査では見つからなかった" },
};
const ROLES = ["一般", "主任", "係長", "課長", "部長", "役員"];
export const COLS = ["名前", "部署", "役職", "上司", "年齢", "勤続", "週の労働時間", "評価", "熱意", "上司の関わり", "在宅"];
export function parseCSV(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean); if (!lines.length) return [];
  const head = lines[0].split(/[,\t]/).map((s) => s.trim()), idx = (k) => head.indexOf(k), hasHead = idx("名前") >= 0, rows = hasHead ? lines.slice(1) : lines;
  const col = (cells, k, i) => cells[hasHead ? idx(k) : i] ?? "";
  return rows.map((l, n) => { const c = l.split(/[,\t]/).map((s) => s.trim());
    return { id: `p${n}`, name: col(c, "名前", 0) || `社員${n + 1}`, dept: col(c, "部署", 1) || "未設定", role: col(c, "役職", 2) || "一般", boss: col(c, "上司", 3), age: Number(col(c, "年齢", 4)) || 35, tenure: Number(col(c, "勤続", 5)) || 3,
      hours: Number(col(c, "週の労働時間", 6)) || 40, rating: Number(col(c, "評価", 7)) || 3, engage: col(c, "熱意", 8) === "" ? null : Number(col(c, "熱意", 8)), mgr: Number(col(c, "上司の関わり", 9)) || 3, remote: col(c, "在宅", 10) || "なし" }; });
}
// 見本のデータ(架空の会社。名前も架空)
export function sampleOrg(seed = 3) {
  let s = seed; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), pick = (a) => a[Math.floor(r() * a.length)];
  const depts = ["営業", "製造", "開発", "管理"], P = [{ name: "社長", dept: "経営", role: "役員", boss: "", age: 58, tenure: 25, hours: 55, rating: 4, engage: 5, mgr: 3, remote: "なし" }];
  const fam = "佐藤 鈴木 高橋 田中 伊藤 渡辺 山本 中村 小林 加藤 吉田 山田 佐々木 山口 松本 井上 木村 林 清水 山崎 森 池田 橋本 阿部 石川 山下 中島 石井 小川 前田 岡田 長谷川 藤田 後藤 近藤 村上".split(" ");
  let k = 0; const nm = () => `${fam[k++ % fam.length]}${k > fam.length ? k : ""}`;
  depts.forEach((d, i) => { const head = { name: nm(), dept: d, role: "部長", boss: "社長", age: 48 + Math.floor(r() * 8), tenure: 15 + Math.floor(r() * 10), hours: 50 + Math.floor(r() * 12), rating: 4, engage: 4, mgr: [2, 3, 4, 3][i], remote: "なし" }; P.push(head);
    const n = [12, 9, 6, 4][i]; for (let j = 0; j < n; j++) P.push({ name: nm(), dept: d, role: j === 0 && n > 6 ? "課長" : pick(["一般", "一般", "主任"]), boss: head.name, age: 22 + Math.floor(r() * 35), tenure: 1 + Math.floor(r() * 12), hours: Math.round(40 + r() * (i === 0 ? 24 : i === 2 ? 20 : 10)), rating: 2 + Math.floor(r() * 3), engage: Math.round((1.5 + r() * 4) * 10) / 10, mgr: head.mgr, remote: i === 2 && r() < 0.5 ? "一部" : "なし" }); });
  return P.map((p, i) => ({ ...p, id: `p${i}` }));
}
// 1人の、1年間にやめる見込み
export function quitProb(p, A = ORGD_ASSUMPTIONS) {
  const z = ((Math.min(5, Math.max(1, p.mgr ?? 3)) - 3) / 2) * 1.28, m = Math.exp(A.manager.value * z), h = p.remote === "一部" || p.remote === "中心" ? A.hybrid.value : 1;
  return Math.min(0.9, separationAt(p.age) * m * h);
}
export function analyzeOrg(P, A = ORGD_ASSUMPTIONS) {
  const byName = new Map(P.map((p) => [p.name, p])), reports = new Map(); for (const p of P) if (p.boss && byName.has(p.boss)) { if (!reports.has(p.boss)) reports.set(p.boss, []); reports.get(p.boss).push(p); }
  const depth = (p, seen = new Set()) => (!p.boss || !byName.has(p.boss) || seen.has(p.name) ? 1 : 1 + depth(byName.get(p.boss), new Set([...seen, p.name])));
  const spans = [...reports.entries()].map(([boss, rs]) => ({ boss, n: rs.length })), [lo, hi] = A.span.value, [h1, h2, h3] = A.hours.value;
  const people = P.map((p) => ({ ...p, q: quitProb(p, A), base: separationAt(p.age), level: p.hours > h3 ? 3 : p.hours > h2 ? 2 : p.hours > h1 ? 1 : 0 }));
  const depts = [...new Set(P.map((p) => p.dept))].map((d) => { const g = people.filter((p) => p.dept === d); return { dept: d, n: g.length, hours: g.reduce((a, p) => a + p.hours, 0) / g.length, q: g.reduce((a, p) => a + p.q, 0), over: g.filter((p) => p.level >= 1).length, engage: g.filter((p) => p.engage != null).reduce((a, p, _, arr) => a + p.engage / arr.length, 0) }; });
  return { people, spans, wide: spans.filter((s) => s.n > hi), narrow: spans.filter((s) => s.n < lo), layers: Math.max(...P.map((p) => depth(p))), leavers: people.reduce((a, p) => a + p.q, 0), baseLeavers: people.reduce((a, p) => a + p.base, 0),
    over50: people.filter((p) => p.level >= 1).length, over60: people.filter((p) => p.level >= 3).length, lowEngage: people.filter((p) => p.engage != null && p.engage <= 2).length, depts };
}
// 改善案:試しにやってみて、やめる見込みの人数が減るものを上から並べる
export function suggest(P, A = ORGD_ASSUMPTIONS) {
  const before = analyzeOrg(P, A).leavers, out = [], managers = P.filter((p) => P.some((x) => x.boss === p.name));
  // 1) 関わり方の弱い上司の部下を、同じ部署か近い部署の関わり方の強い上司に付け替える(上司の育成・交代の効果の目安)
  for (const m of managers.filter((x) => P.filter((y) => y.boss === x.name).some((y) => (y.mgr ?? 3) <= 2))) {
    const better = managers.filter((x) => x.name !== m.name && P.filter((y) => y.boss === x.name).every((y) => (y.mgr ?? 3) >= 4)).sort((a, b) => (a.dept === m.dept ? -1 : 1))[0];
    const Q = P.map((p) => (p.boss === m.name ? { ...p, mgr: 3 } : p)); out.push({ text: `${m.name}さん(${m.dept})の部下への関わり方を、研修や1on1で「ふつう(3)」まで上げる`, delta: analyzeOrg(Q, A).leavers - before, kind: "上司" });
    if (better) { const Q2 = P.map((p) => (p.boss === m.name && p.role === "一般" ? { ...p, boss: better.name, mgr: P.find((y) => y.boss === better.name)?.mgr ?? 4 } : p)); out.push({ text: `${m.name}さんの部下(一般)を、関わり方の強い${better.name}さん(${better.dept})の下に移す`, delta: analyzeOrg(Q2, A).leavers - before, kind: "異動" }); }
  }
  // 2) 在宅勤務ができる部署で、週の一部を在宅にする
  for (const d of [...new Set(P.map((p) => p.dept))]) { const Q = P.map((p) => (p.dept === d && p.remote === "なし" && !/製造|店舗|現場/.test(d) ? { ...p, remote: "一部" } : p)); const dd = analyzeOrg(Q, A).leavers - before; if (dd < -0.05) out.push({ text: `${d}で、週の一部を在宅勤務にする(仕事の性質上できる場合)`, delta: dd, kind: "働き方" }); }
  // 3) 上司1人が見る人数が多すぎるところに、まとめ役を置く(やめる見込みは変えず、注意として出す)
  for (const s of analyzeOrg(P, A).wide) out.push({ text: `${s.boss}さんが直接見る部下が${s.n}人います。まとめ役(主任・係長)を置き、1人が見る人数を${A.span.value[1]}人以下にする`, delta: 0, kind: "体制" });
  return out.filter((o) => o.kind === "体制" || o.delta < -0.005).sort((a, b) => a.delta - b.delta).slice(0, 8); // 効果が計算上ほぼ0の案は出さない
}

// 3D:部署ごとの島に社員を並べ、やめる見込みで色分けする。上司は大きく、上司と部下を線で結ぶ。異動した人は島から島へ移る
export function createOrg3D(root, P) {
  const THREE = window.THREE; root._stop3d?.(); root.innerHTML = ""; root.classList.add("visual", "stage3d", "japan3d", "org3d");
  if (!THREE) { root.innerHTML = `<p class="note" style="padding:16px">3D表示の部品を読み込めませんでした。</p>`; return null; }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); root.appendChild(renderer.domElement);
  const legend = document.createElement("div"); legend.className = "j-legend"; root.appendChild(legend);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 600);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.95)); const sun = new THREE.DirectionalLight(0xffffff, 0.5); sun.position.set(20, 40, 20); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0xcfe3ee })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const group = new THREE.Group(); scene.add(group); let figures = new Map(), lines = null, labels = [];
  const colorOf = (q) => (q >= 0.2 ? 0xc0392b : q >= 0.1 ? 0xe0a030 : 0x2f8f6b);
  const layout = (P) => { const depts = [...new Set(P.map((p) => p.dept))], R = Math.max(12, depts.length * 4.5), pos = new Map(), isl = [];
    depts.forEach((d, i) => { const a = (i / depts.length) * Math.PI * 2, cx = Math.cos(a) * R, cz = Math.sin(a) * R, g = P.filter((p) => p.dept === d), r = 2 + Math.sqrt(g.length) * 1.2; isl.push({ d, cx, cz, r });
      g.forEach((p, j) => { const isBoss = P.some((x) => x.boss === p.name); if (isBoss && j === g.findIndex((x) => P.some((y) => y.boss === x.name))) pos.set(p.id, [cx, cz]); else { const k = j + 1, ang = k * 2.39996, rr = Math.min(r - 0.6, 0.9 * Math.sqrt(k)); pos.set(p.id, [cx + Math.cos(ang) * rr, cz + Math.sin(ang) * rr]); } }); });
    return { pos, isl }; };
  let state = null;
  const build = (A) => { group.clear(); figures = new Map(); const { pos, isl } = layout(A.people);
    for (const s of isl) { const m = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, 0.6, 32), new THREE.MeshLambertMaterial({ color: 0xe8dcc2 })); m.position.set(s.cx, 0.3, s.cz); group.add(m);
      // 部署名の札(文字を絵にして、島の上に浮かべる)
      const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const g2 = cv.getContext("2d"); g2.fillStyle = "rgba(255,255,255,0.9)"; g2.fillRect(0, 0, 256, 64); g2.fillStyle = "#3b2f27"; g2.font = "bold 36px sans-serif"; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillText(s.d.slice(0, 7), 128, 34);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false })); sp.scale.set(6, 1.5, 1); sp.position.set(s.cx, 5.5, s.cz); group.add(sp); }
    for (const p of A.people) { const isBoss = A.people.some((x) => x.boss === p.name), h = isBoss ? 2.2 : 1.4, m = new THREE.Mesh(new THREE.CylinderGeometry(isBoss ? 0.5 : 0.35, isBoss ? 0.5 : 0.35, h, 10), new THREE.MeshLambertMaterial({ color: colorOf(p.q) }));
      const [x, z] = pos.get(p.id); m.position.set(x, 0.6 + h / 2, z); group.add(m); const head = new THREE.Mesh(new THREE.SphereGeometry(isBoss ? 0.45 : 0.32, 10, 8), new THREE.MeshLambertMaterial({ color: p.level >= 3 ? 0x7a2fb0 : 0xf3d9b1 })); head.position.set(x, 0.6 + h + 0.35, z); group.add(head);
      const prev = state?.figures.get(p.id); figures.set(p.id, { m, head, x, z, h, from: prev ? [prev.x, prev.z] : [x, z], t: prev && (prev.x !== x || prev.z !== z) ? 0 : 1 }); }
    const seg = []; for (const p of A.people) { const b = A.people.find((x) => x.name === p.boss); if (!b) continue; const a = pos.get(p.id), c = pos.get(b.id); seg.push(new THREE.Vector3(a[0], 1.0, a[1]), new THREE.Vector3(c[0], 1.0, c[1])); }
    lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: 0x7a6a55, transparent: true, opacity: 0.5 })); group.add(lines);
    legend.innerHTML = `<h4>組織の3D</h4><div class="j-row"><span style="color:#2f8f6b">●</span> やめる見込み 10%未満</div><div class="j-row"><span style="color:#e0a030">●</span> 10〜20%</div><div class="j-row"><span style="color:#c0392b">●</span> 20%以上</div><p class="j-note">紫の頭:週60時間を超えて働く人。太い人:上司。島は部署、線は上司と部下。</p>`;
    state = { figures }; };
  const cam = { yaw: 0.5, pitch: 0.9, dist: 70 }, setCam = () => { camera.position.set(cam.dist * Math.sin(cam.yaw) * Math.cos(cam.pitch), cam.dist * Math.sin(cam.pitch), cam.dist * Math.cos(cam.yaw) * Math.cos(cam.pitch)); camera.lookAt(0, 0, 0); };
  const resize = () => { const w = root.clientWidth || 600, h = root.clientHeight || 360; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(root); resize(); setCam();
  const dom = renderer.domElement; dom.style.touchAction = "none"; let drag = null;
  dom.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; dom.setPointerCapture(e.pointerId); });
  dom.addEventListener("pointermove", (e) => { if (!drag) return; cam.yaw -= (e.clientX - drag[0]) * 0.006; cam.pitch = Math.min(1.45, Math.max(0.25, cam.pitch + (e.clientY - drag[1]) * 0.004)); drag = [e.clientX, e.clientY]; setCam(); });
  dom.addEventListener("pointerup", () => (drag = null)); dom.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.min(200, Math.max(20, cam.dist * (1 + e.deltaY * 0.001))); setCam(); }, { passive: false });
  let running = false, visible = false, last = performance.now(), spin = 0;
  const frame = (now) => { if (!running || !root.isConnected) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; spin += dt;
    for (const f of figures.values()) if (f.t < 1) { f.t = Math.min(1, f.t + dt * 0.6); const u = f.t, x = f.from[0] + (f.x - f.from[0]) * u, z = f.from[1] + (f.z - f.from[1]) * u, y = 4 * u * (1 - u) * 6; f.m.position.set(x, 0.6 + f.h / 2 + y, z); f.head.position.set(x, 0.6 + f.h + 0.35 + y, z); }
    cam.yaw += dt * 0.05; setCam(); renderer.render(scene, camera); requestAnimationFrame(frame); };
  const start = () => { if (running || !visible) return; running = true; last = performance.now(); requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else running = false; }).observe(root);
  build(analyzeOrg(P)); renderer.render(scene, camera);
  root._stop3d = () => { running = false; visible = false; };
  return { update: (P2) => build(analyzeOrg(P2)), stop: root._stop3d };
}

export function mountOrgDesign({ before }) {
  const el = document.createElement("section"); el.id = "tab-orgdesign"; el.className = "tab";
  el.innerHTML = `<div class="page-head"><h1>組織配置と異動</h1><p>社員の一覧から組織の状態を見て、異動を試し、改善案を出します。1年間にやめる見込みは、年齢ごとの離職率(国の統計)に、上司の関わり方と在宅勤務の研究の効果を掛けて計算します。</p></div>
    <div class="card"><h2>社員の一覧</h2>
      <p class="note">1行目に見出し(${COLS.join("、")})を入れ、カンマかタブで区切って貼り付けてください(表計算ソフトからコピーできます)。上司は名前で書きます。熱意は0〜6(ワーク・エンゲイジメント)、上司の関わりは1〜5、在宅は「なし・一部・中心」。データはこのブラウザの中だけで扱います。</p>
      <label class="wide">一覧 <textarea id="od-csv" rows="6"></textarea></label>
      <div class="form-row"><button id="od-load">読み込む</button><button id="od-sample" class="secondary">見本の会社で試す</button><span id="od-msg" class="note"></span></div></div>
    <div class="card"><h2>組織の状態</h2><div id="od-kpi"></div><div id="od-3d" class="ls-map"></div><div id="od-depts" class="table-scroll"></div></div>
    <div class="card"><h2>異動を試す</h2><div class="form-grid"><label>社員 <select id="od-who"></select></label><label>新しい部署 <select id="od-dept"></select></label><label>新しい上司 <select id="od-boss"></select></label></div>
      <div class="form-row"><button id="od-move">異動してみる</button><button id="od-undo" class="secondary">元に戻す</button></div><div id="od-diff"></div></div>
    <div class="card"><h2>改善案(試算で効果の大きい順)</h2><div id="od-sug"></div></div>
    <div class="card"><h2>研究でわかっていること(組織心理学)</h2><ul class="facts">
      <li>強い不安・悩み・ストレスを感じている労働者は67.5%(2025年)。原因の1位は仕事の量(39.5%、20代は51.6%)。心の不調で1か月以上休んだ人は年0.6%、やめた人は年0.2%(厚生労働省 労働安全衛生調査)。</li>
      <li>週50時間までは心の健康の悪化がはっきりせず、50時間を超えると段階的に悪化する(日本のデータ)。残業の割合が1ポイント上がると、チームの生産性は約1.4%下がった(日本の設計チームのデータ)。</li>
      <li>上司の部下への関わり方が下位10%から上位90%に変わると、部下の離職は約60%減る(Hoffman & Tadelis、NBER)。パワハラを受けた人は19.3%(過去3年)。受けた人の61.1%がやる気をなくし、少なくとも14.9%がやめた(厚生労働省 2023年度)。</li>
      <li>転職した人が前の職場をやめた理由:男性は給料(9.9%)・人間関係(8.9%)・労働時間(8.5%)、女性は労働時間(12.9%)・人間関係(11.5%)・給料(8.6%)(雇用動向調査 2025年)。お金だけが理由ではない。</li>
      <li>歩合給:同じ人の生産性が約20%、会社全体では人の入れ替わりも含めて約36%上がった(Lazear、米国の自動車ガラス会社)。成績上位者を予告なく表彰すると、全体で+7.2%。伸びたのは表彰されなかった人(+11.2%)だった。</li>
      <li>仕事への熱意(0〜6点)は日本の正社員で平均3.42点。1点高い会社は、労働生産性が約1.4%高い。成果主義の評価が「うまくいっている」と答えた会社は15.9%、「やる気を下げた」は23.8%(2004年の調査)。</li>
      <li>週の一部を在宅にすると、離職が約33%減り、成果は変わらなかった(無作為化比較試験)。日本で直近1年にテレワークをした人は16.8%(2025年)。</li></ul>
      <p class="note">出典の詳細は「出典と仮定」。研究の多くは海外の会社のデータで、日本の会社にそのまま当てはまるとは限りません。</p></div>`;
  before.parentNode.insertBefore(el, before);
  const $ = (id) => el.querySelector(`#${id}`);
  let P = [], hist = [], scene = null;
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  const draw = () => {
    const A = analyzeOrg(P); if (!P.length) return;
    saveCase({ org: { people: P, leavers: A.leavers, health: null } }, { quiet: true });
    $("od-kpi").innerHTML = `<div class="kpis"><div class="kpi"><small>社員</small><b>${P.length}人</b><span>階層 ${A.layers}段</span></div>
      <div class="kpi"><small>1年間にやめる見込み</small><b>${A.leavers.toFixed(1)}人</b><span>同じ年齢構成の全国平均なら ${A.baseLeavers.toFixed(1)}人</span></div>
      <div class="kpi"><small>週50時間を超えて働く人</small><b>${A.over50}人</b><span>うち60時間超 ${A.over60}人</span></div>
      <div class="kpi"><small>部下の人数が目安を外れる上司</small><b>${A.wide.length + A.narrow.length}人</b><span>多すぎ ${A.wide.length}・少なすぎ ${A.narrow.length}</span></div>
      <div class="kpi"><small>熱意が低い人(2点以下)</small><b>${A.lowEngage}人</b><span>0〜6点の尺度</span></div></div>`;
    $("od-depts").innerHTML = `<table class="verify"><tr><th>部署</th><th class="num">人数</th><th class="num">平均の労働時間</th><th class="num">50時間超</th><th class="num">やめる見込み</th></tr>${A.depts.map((d) => `<tr><td>${esc(d.dept)}</td><td class="num">${d.n}</td><td class="num">${d.hours.toFixed(1)}時間</td><td class="num">${d.over}人</td><td class="num">${d.q.toFixed(1)}人(${pct(d.q / d.n)})</td></tr>`).join("")}</table>`;
    const sug = suggest(P); $("od-sug").innerHTML = sug.length ? `<ol class="facts">${sug.map((s) => `<li><b>[${esc(s.kind)}]</b> ${esc(s.text)}${s.delta < -0.005 ? `:やめる見込みが年 ${(-s.delta).toFixed(2)}人減る` : ""}</li>`).join("")}</ol><p class="note">効果は、上司の関わり方(Hoffman & Tadelis)と在宅勤務(Bloom ほか)の研究の値で計算した目安です。長時間労働の改善は、心の健康と生産性の研究から重要ですが、離職の確率に直す研究が見つからないため、人数には入れていません。</p>` : `<p class="note">大きな改善案はありません。</p>`;
    $("od-who").innerHTML = P.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}(${esc(p.dept)}・${esc(p.role)})</option>`).join("");
    const depts = [...new Set(P.map((p) => p.dept))]; $("od-dept").innerHTML = depts.map((d) => `<option>${esc(d)}</option>`).join("");
    const bosses = P.filter((p) => ROLES.indexOf(p.role) >= 3 || P.some((x) => x.boss === p.name)); $("od-boss").innerHTML = bosses.map((p) => `<option value="${esc(p.name)}">${esc(p.name)}(${esc(p.dept)})</option>`).join("");
    if (!scene) scene = createOrg3D($("od-3d"), P); else scene?.update(P);
  };
  const load = (rows) => { P = rows; hist = []; scene = null; $("od-diff").innerHTML = ""; draw(); };
  $("od-load").onclick = () => { const rows = parseCSV($("od-csv").value); if (!rows.length) { $("od-msg").textContent = "読み込める行がありません。"; return; } load(rows); $("od-msg").textContent = `${rows.length}人を読み込みました。`; };
  $("od-sample").onclick = () => { const rows = sampleOrg(); $("od-csv").value = [COLS.join(","), ...rows.map((p) => [p.name, p.dept, p.role, p.boss, p.age, p.tenure, p.hours, p.rating, p.engage ?? "", p.mgr, p.remote].join(","))].join("\n"); load(rows); $("od-msg").textContent = "見本の会社(架空)を読み込みました。"; };
  $("od-move").onclick = () => { const id = $("od-who").value, p = P.find((x) => x.id === id); if (!p) return; const before = analyzeOrg(P), boss = P.find((x) => x.name === $("od-boss").value);
    hist.push(P); P = P.map((x) => (x.id === id ? { ...x, dept: $("od-dept").value, boss: boss?.name ?? x.boss, mgr: boss ? (P.find((y) => y.boss === boss.name)?.mgr ?? x.mgr) : x.mgr } : x)); const after = analyzeOrg(P);
    $("od-diff").innerHTML = `<p class="a-headline">${esc(p.name)}さんを${esc($("od-dept").value)}(上司 ${esc(boss?.name ?? "変更なし")})へ:やめる見込み ${before.leavers.toFixed(2)}人 → ${after.leavers.toFixed(2)}人。部下の人数が目安を外れる上司 ${before.wide.length + before.narrow.length}人 → ${after.wide.length + after.narrow.length}人。</p>`; draw(); };
  $("od-undo").onclick = () => { if (hist.length) { P = hist.pop(); draw(); $("od-diff").innerHTML = "<p class=\"note\">元に戻しました。</p>"; } };
  el.addEventListener("lab:open", () => { const c = getCase().org; if (c?.people?.length) load(c.people); else $("od-sample").click(); });
  return { tabs: [["orgdesign", "組織配置と異動"]] };
}
