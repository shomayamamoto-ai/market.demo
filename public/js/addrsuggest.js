// 住所の入力欄に、候補の一覧(開け閉めできる)をつける。郵便番号・市区町村・町丁目の候補を、打つたびに出す。
// 上下の矢印キーで選び、Enterで決定、Escで閉じる。右端のボタンで一覧を開け閉めできる(何も入っていないときは例を出す)。
import { suggestAddress } from "./geocode.js";
import { esc } from "./charts.js";

let uid = 0;
export function attachAddressSuggest(input, { onPick, empty = () => [] } = {}) {
  const id = `as-${++uid}`, wrap = document.createElement("div"); wrap.className = "as-wrap";
  input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "as-toggle"; btn.setAttribute("aria-label", "住所の候補を開く"); btn.setAttribute("aria-expanded", "false"); btn.innerHTML = `<svg width="14" height="9" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const list = document.createElement("ul"); list.className = "as-list"; list.id = id; list.setAttribute("role", "listbox"); list.hidden = true;
  wrap.append(btn, list);
  Object.entries({ role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id, autocomplete: "off" }).forEach(([k, v]) => input.setAttribute(k, v));
  let items = [], active = -1, seq = 0, timer = 0;
  const render = () => {
    list.innerHTML = items.length ? items.map((it, i) => `<li role="option" id="${id}-${i}" data-i="${i}" aria-selected="${i === active}" class="as-${it.kind}">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</li>`).join("")
      : `<li class="as-empty" aria-disabled="true">候補がありません。郵便番号(例:150-0001)か、市区町村の名前から入れてください。</li>`;
    input.setAttribute("aria-activedescendant", active >= 0 ? `${id}-${active}` : "");
    list.querySelector(`[aria-selected="true"]`)?.scrollIntoView({ block: "nearest" });
  };
  const open = (v) => { list.hidden = !v; input.setAttribute("aria-expanded", String(v)); btn.setAttribute("aria-expanded", String(v)); wrap.classList.toggle("open", v); };
  const update = async (force = false) => { const q = input.value.trim(), my = ++seq; const r = q ? await suggestAddress(q).catch(() => []) : empty(); if (my !== seq) return; items = r; active = -1; render(); open(force || items.length > 0); };
  const pick = (i) => { const it = items[i]; if (!it) return; input.value = it.value; open(false); onPick?.(it); };
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => update(false), 120); });
  // 候補を選んでいる間の Enter は、画面の「計算する」より先に受け取る(capture)
  input.addEventListener("keydown", (e) => {
    if (list.hidden) { if (e.key === "ArrowDown" || (e.key === "ArrowDown" && e.altKey)) { e.preventDefault(); update(true); } return; }
    if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(items.length - 1, active + 1); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(-1, active - 1); render(); }
    else if (e.key === "Enter" && !e.isComposing && active >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pick(active); }
    else if (e.key === "Escape") { e.preventDefault(); open(false); }
    else if (e.key === "Enter") open(false);
  }, true);
  list.addEventListener("mousedown", (e) => e.preventDefault()); // 入力欄からフォーカスを外さない
  list.addEventListener("click", (e) => { const li = e.target.closest("li[data-i]"); if (li) pick(Number(li.dataset.i)); });
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  btn.addEventListener("click", () => { if (!list.hidden) { open(false); return; } input.focus(); update(true); });
  input.addEventListener("blur", () => setTimeout(() => open(false), 120));
  return { close: () => open(false) };
}
