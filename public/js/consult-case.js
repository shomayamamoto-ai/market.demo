// 経営コンサルの「案件」(クライアントごとの入力と結果)を、見ている人のブラウザに保存する。
// ブラウザの保存領域は、ほかの人や別の端末とは共有されない。使えないとき(プライベートモードなど)は、画面を閉じるまでだけ覚えておく。
const KEY = "market-demo-consult-cases-v1";
let mem = null;
const blank = () => ({ id: `c${Date.now().toString(36)}`, name: "新しい案件", client: { name: "", industry: "", memo: "" }, store: null, company: null, ab: null, pl: null, org: null, interview: null, updated: new Date().toISOString() });
function load() {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { mem = null; }
  if (!mem || !Array.isArray(mem.cases) || !mem.cases.length) { const c = blank(); mem = { current: c.id, cases: [c] }; }
  return mem;
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* 保存できない環境では、画面を閉じるまでだけ覚えておく */ } }
const fire = () => document.dispatchEvent(new CustomEvent("case:change", { detail: getCase() }));
export const listCases = () => load().cases.map((c) => ({ id: c.id, name: c.name, updated: c.updated }));
export function getCase() { const m = load(); return m.cases.find((c) => c.id === m.current) ?? m.cases[0]; }
// 一部を書き換えて保存する(例:saveCase({ store: {...} }))
export function saveCase(patch, { quiet = false } = {}) {
  const m = load(), c = getCase(); Object.assign(c, patch, { updated: new Date().toISOString() }); persist(); if (!quiet) fire(); return c;
}
export function newCase(name = "新しい案件") { const m = load(), c = { ...blank(), name }; m.cases.unshift(c); m.current = c.id; persist(); fire(); return c; }
export function switchCase(id) { const m = load(); if (m.cases.some((c) => c.id === id)) { m.current = id; persist(); fire(); } }
export function deleteCase(id) { const m = load(); m.cases = m.cases.filter((c) => c.id !== id); if (!m.cases.length) m.cases = [blank()]; if (!m.cases.some((c) => c.id === m.current)) m.current = m.cases[0].id; persist(); fire(); }
export function exportCases() { return JSON.stringify(load(), null, 2); }
// 読み込み:形を確かめてから入れる(ほかの人が作ったファイルも、データとしてだけ扱う)
export function importCases(text) {
  const d = JSON.parse(text); if (!d || !Array.isArray(d.cases)) throw new Error("案件のファイルの形ではありません。");
  const m = load(), ids = new Set(m.cases.map((c) => c.id));
  for (const c of d.cases) { if (!c || typeof c !== "object" || typeof c.id !== "string") continue; const x = { ...blank(), ...c, name: String(c.name ?? "読み込んだ案件").slice(0, 80) }; if (ids.has(x.id)) x.id = `${x.id}-${Date.now().toString(36)}`; m.cases.push(x); }
  persist(); fire(); return m.cases.length;
}
