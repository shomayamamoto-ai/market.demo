// 店舗の売上予測の「前回の設定」「最近の検索」「よく使う設定」を、このブラウザに覚えておく。
// その人だけの便利機能なので、保存できない環境(プライベートモードなど)では、何も覚えずにふつうに動く。
const KEY = "market-demo-store-prefs-v1";
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 保存できない環境 */ } };
export const prefs = {
  last: () => read().last ?? null,
  setLast: (last) => { const v = read(); v.last = last; write(v); },
  recent: () => (Array.isArray(read().recent) ? read().recent.filter((o) => o && typeof o.addr === "string") : []),
  addRecent: (addr, type) => { const v = read(), list = (Array.isArray(v.recent) ? v.recent : []).filter((o) => !(o.addr === addr && o.type === type)); list.unshift({ addr, type }); v.recent = list.slice(0, 8); write(v); },
  presets: () => (Array.isArray(read().presets) ? read().presets.filter((o) => o && typeof o.name === "string") : []),
  savePreset: (p) => { const v = read(), list = (Array.isArray(v.presets) ? v.presets : []).filter((o) => o.name !== p.name); list.unshift(p); v.presets = list.slice(0, 12); write(v); },
  deletePreset: (name) => { const v = read(); v.presets = (Array.isArray(v.presets) ? v.presets : []).filter((o) => o.name !== name); write(v); },
};
