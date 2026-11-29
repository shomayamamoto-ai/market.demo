// 案件(クライアント)の管理:作る・切り替える・消す・ファイルに書き出す・読み込む。各画面の入力と結果のまとめを一覧で見る。
import { esc } from "./charts.js";
import { getCase, saveCase, listCases, newCase, switchCase, deleteCase, exportCases, importCases } from "./consult-case.js";
import { saveFile } from "./savefile.js";

const man = (v) => (v == null ? "―" : `${(v / 1e4).toLocaleString("ja-JP", { maximumFractionDigits: 0 })}万円`);
export function caseSummary(c) {
  const rows = [];
  if (c.store?.forecast) rows.push(["店舗の売上予測", `${esc(c.store.forecast.label ?? "")}:年 ${man(c.store.forecast.annualMid)}(${man(c.store.forecast.annualLow)}〜${man(c.store.forecast.annualHigh)})`]);
  if (c.company) rows.push(["会社情報", `${esc(c.company.name || "(会社名なし)")}・${esc(c.company.industry || "")}・価格 ${Number(c.company.price || 0).toLocaleString("ja-JP")}円・客数 ${Number(c.company.customers || 0).toLocaleString("ja-JP")}人/月`]);
  if (c.ab) rows.push(["ABテスト", `A ${Number(c.ab.A.price).toLocaleString("ja-JP")}円 vs B ${Number(c.ab.B.price).toLocaleString("ja-JP")}円:粗利でBが勝つ確率 ${Math.round(c.ab.winB * 100)}%`]);
  if (c.pl) rows.push(["もしもの収支", `月の売上 ${man(c.pl.sales)}・人数 ${c.pl.staff}人・家賃 ${man(c.pl.rent)}`]);
  if (c.org) rows.push(["組織配置", `${c.org.people?.length ?? 0}人・1年間にやめる見込み ${c.org.leavers == null ? "―" : `${c.org.leavers.toFixed(1)}人`}`]);
  if (c.interview) rows.push(["面談の評価", `合致度 ${c.interview.fit == null ? "判断できない" : `${Math.round(c.interview.fit * 100)}%`}(判断できた範囲 ${Math.round((c.interview.coverage ?? 0) * 100)}%)`]);
  return rows;
}
export function mountCases({ before }) {
  const el = document.createElement("section"); el.id = "tab-cases"; el.className = "tab";
  el.innerHTML = `<div class="page-head"><h1>案件の管理</h1><p>クライアントごとに、入力と結果をまとめて保存します。保存先は、この端末のこのブラウザだけです(ほかの人や別の端末とは共有されません)。</p></div>
    <div class="card"><div class="form-grid"><label>いまの案件 <select id="cs-list"></select></label><label>案件名 <input id="cs-name" type="text"></label><label>クライアント名 <input id="cs-client" type="text"></label><label>業種 <input id="cs-ind" type="text"></label>
      <label class="wide">メモ <textarea id="cs-memo" rows="2"></textarea></label></div>
      <div class="form-row"><button id="cs-new" class="secondary">新しい案件</button><button id="cs-del" class="secondary">この案件を消す</button><button id="cs-exp" class="secondary">ファイルに書き出す</button><button type="button" id="cs-impbtn" class="secondary">読み込む</button><input id="cs-imp" type="file" accept="application/json" hidden><span id="cs-msg" class="note"></span></div></div>
    <div class="card"><h2>この案件のまとめ</h2><div id="cs-sum"></div><div class="form-row"><button id="cs-copy" class="secondary">まとめをコピー</button></div></div>`;
  before.parentNode.insertBefore(el, before);
  const $ = (id) => el.querySelector(`#${id}`);
  const draw = () => { const c = getCase();
    $("cs-list").innerHTML = listCases().map((x) => `<option value="${esc(x.id)}"${x.id === c.id ? " selected" : ""}>${esc(x.name)}(${esc(String(x.updated ?? "").slice(0, 10))})</option>`).join("");
    $("cs-name").value = c.name ?? ""; $("cs-client").value = c.client?.name ?? ""; $("cs-ind").value = c.client?.industry ?? ""; $("cs-memo").value = c.client?.memo ?? "";
    const rows = caseSummary(c); $("cs-sum").innerHTML = rows.length ? `<table class="verify">${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</table>` : `<p class="note">まだ結果がありません。各画面で試算すると、ここにまとめが出ます。</p>`; };
  const saveMeta = () => saveCase({ name: $("cs-name").value.slice(0, 80) || "案件", client: { name: $("cs-client").value, industry: $("cs-ind").value, memo: $("cs-memo").value } }, { quiet: true });
  for (const id of ["cs-name", "cs-client", "cs-ind", "cs-memo"]) $(id).onchange = () => { saveMeta(); draw(); };
  $("cs-list").onchange = () => switchCase($("cs-list").value);
  $("cs-new").onclick = () => newCase(`案件 ${listCases().length + 1}`);
  $("cs-del").onclick = () => { if (confirm("この案件を消します。元に戻せません。よろしいですか?")) deleteCase(getCase().id); };
  // 書き出し:案件の入力と結果(売上予測の実績・補正も含む)を1つのファイルに。別の端末では「読み込む」で戻せる
  $("cs-exp").onclick = async () => { $("cs-msg").textContent = "書き出しの準備をしています…"; const r = await saveFile("consult-cases.json", exportCases(), "application/json");
    $("cs-msg").textContent = r.ok ? (r.direct ? "書き出しを始めました。保存されない場合は、ブラウザのダウンロードの設定をご確認ください。" : "書き出しました。") : r.code === "declined" ? "書き出しをやめました。" : r.code === "rate_limited" ? "ほかの保存の確認が開いています。少し待ってから、もう一度押してください。" : r.code === "host_unavailable" ? "このアプリでは保存できません。ブラウザかパソコンで開いて書き出してください。" : "この画面では書き出せませんでした。"; };
  $("cs-impbtn").onclick = () => $("cs-imp").click();
  $("cs-imp").onchange = async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const n = importCases(await f.text()); $("cs-msg").textContent = `読み込みました(案件 ${n}件)。`; } catch (err) { $("cs-msg").textContent = `読み込めませんでした:${err.message}`; } finally { e.target.value = ""; } };
  $("cs-copy").onclick = async () => { const c = getCase(), text = [`案件:${c.name}`, `クライアント:${c.client?.name ?? ""}(${c.client?.industry ?? ""})`, ...caseSummary(c).map(([a, b]) => `・${a}:${b.replace(/<[^>]+>/g, "")}`), "※ 統計と研究にもとづく試算です。"].join("\n"); try { await navigator.clipboard.writeText(text); $("cs-msg").textContent = "コピーしました。"; } catch { $("cs-msg").textContent = "コピーできませんでした。"; } };
  document.addEventListener("case:change", draw);
  el.addEventListener("lab:open", draw);
  return { tabs: [["cases", "案件の管理"]] };
}
