// 報告書:店舗の売上予測の結果(売上・地図・人口・町・駅・競合店・月ごとの売上・収支の見通し・注意・出典)を、
// 1つのHTMLの文書にまとめる。画面で確かめてから「印刷・PDFで保存」(ブラウザの印刷)か「HTMLファイルで保存」を選ぶ。
import { esc } from "./charts.js";

const man = (v) => (v == null || !Number.isFinite(v) ? "―" : Math.abs(v) >= 1e8 ? `${(v / 1e8).toLocaleString("ja-JP", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}億円` : `${Math.round(v / 1e4).toLocaleString("ja-JP")}万円`);
const num = (v) => (v == null || !Number.isFinite(v) ? "―" : Math.round(v).toLocaleString("ja-JP"));
const table = (head, rows, cls = "") => `<table class="${cls}"><thead><tr>${head.map((h) => `<th${h.num ? ' class="num"' : ""}>${esc(h.t ?? h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${head[i]?.num ? ' class="num"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
// 月ごとの売上の棒グラフ(印刷でも崩れないよう、色と文字を直接指定したSVG)
function monthBars(values, unit, dec) {
  const W = 640, H = 200, L = 6, B = 24, T = 18, max = Math.max(...values, 1e-9), slot = (W - 2 * L) / 12, peak = values.indexOf(max);
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="月ごとの売上">${values.map((v, i) => { const h = ((v / max) * (H - T - B)), x = L + slot * i + slot * 0.15;
    return `<rect x="${x.toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${(slot * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${i === peak ? "#b4473b" : "#d9a79f"}"/><text x="${(x + slot * 0.35).toFixed(1)}" y="${(H - B - h - 5).toFixed(1)}" text-anchor="middle" font-size="11" fill="#3b2a27">${(v / unit).toLocaleString("ja-JP", { minimumFractionDigits: dec, maximumFractionDigits: dec })}</text><text x="${(x + slot * 0.35).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="12" fill="#7d655f">${i + 1}月</text>`; }).join("")}</svg>`;
}
// 地図の画像は、立体の地図から撮ったPNGだけを入れる(それ以外の文字列は入れない)
const isPng = (v) => typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v);
export function buildReportHTML(d) {
  const kpi = d.kpis.map(([k, v, s]) => `<div class="kpi"><small>${esc(k)}</small><b>${esc(v)}</b>${s ? `<i>${esc(s)}</i>` : ""}</div>`).join("");
  const unit = Math.max(...d.monthly) >= 1e8 ? [1e8, "億円", 2] : [1e4, "万円", 0];
  const sec = (title, body) => (body ? `<section><h2>${esc(title)}</h2>${body}</section>` : "");
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)}</title><style>
@page{size:A4;margin:14mm 13mm}
*{box-sizing:border-box}body{margin:0;color:#2b211f;background:#fff;font-family:"Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif;font-size:13px;line-height:1.7;overflow-wrap:anywhere}
.page{max-width:760px;margin:0 auto;padding:24px 20px}
header{border-bottom:3px solid #b4473b;padding-bottom:10px;margin-bottom:14px}header .kicker{color:#b4473b;font-weight:800;font-size:12px;letter-spacing:.08em}
h1{font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif;font-size:24px;margin:2px 0 6px;line-height:1.35}
.meta{display:flex;flex-wrap:wrap;gap:2px 18px;color:#5e4c47;font-size:12px}
h2{font-size:16px;margin:20px 0 8px;padding-left:9px;border-left:4px solid #b4473b;break-after:avoid}
.lead{background:#fbe7e1;border-radius:8px;padding:10px 14px;font-size:14.5px;line-height:1.85;margin:10px 0}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.kpi{border:1px solid #e7d3cc;border-radius:8px;padding:7px 10px;break-inside:avoid}
.kpi small{display:block;color:#7d655f;font-weight:700;font-size:11px}.kpi b{display:block;font-size:18px;line-height:1.35}.kpi i{display:block;font-style:normal;color:#7d655f;font-size:11px;line-height:1.45}
table{width:100%;border-collapse:collapse;margin:6px 0;font-size:12.5px;break-inside:avoid}th,td{border-bottom:1px solid #eadad4;padding:5px 6px;text-align:left;vertical-align:top}th{background:#f8efec;font-size:11.5px;color:#5e4c47}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.two>div{min-width:0}
figure{margin:6px 0}figure img{width:100%;border:1px solid #e7d3cc;border-radius:8px}figcaption{color:#7d655f;font-size:11.5px}
.warn{border-left:3px solid #8a5a10;padding:4px 10px;color:#6b4508;background:#fff8ea;margin:6px 0}
ul{margin:4px 0;padding-left:20px}li{margin:2px 0}.src li{font-size:11.5px;color:#5e4c47}
footer{margin-top:22px;padding-top:8px;border-top:1px solid #e7d3cc;color:#7d655f;font-size:11px}
@media (max-width:600px){.kpis{grid-template-columns:repeat(2,1fr)}.two{grid-template-columns:1fr}}
@media print{.page{padding:0}section{break-inside:auto}h2{break-after:avoid}}
</style></head><body><div class="page">
<header><div class="kicker">出店候補地の売上予測 報告書</div><h1>${esc(d.place)}</h1>
<div class="meta"><span>業種:${esc(d.typeName)}(${esc(d.formName)})</span><span>商圏:半径${esc(String(d.radius))}km</span><span>作成日:${esc(d.date)}</span>${d.client ? `<span>クライアント:${esc(d.client)}</span>` : ""}${d.caseName ? `<span>案件:${esc(d.caseName)}</span>` : ""}</div></header>
<section><h2>まとめ</h2><p class="lead">${esc(d.summary)}</p><div class="kpis">${kpi}</div>${d.calib ? `<p>${esc(d.calib)}</p>` : ""}</section>
${(d.warnings ?? []).length ? `<section><h2>注意</h2>${d.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join("")}</section>` : ""}
${sec("地図", isPng(d.mapImg) ? `<figure><img src="${d.mapImg}" alt="店のまわりの地図"><figcaption>赤いピン=店、青いピン=登録した競合店、赤い円=商圏(半径${esc(String(d.radius))}km)、金色の円=その2倍、濃い赤の枠=店のある町。線は鉄道(色は路線を見分けるための目安)、白い丸は駅(大きさ=1日の乗降客数)、町の色は人口密度。</figcaption></figure>` : `<p>(この画面では地図の画像を作れませんでした。地図は画面でご覧ください)</p>`)}
${sec("市区町村の人口", d.city ? table([{ t: "項目" }, { t: "値", num: true }], d.city.map(([k, v]) => [esc(k), esc(v)])) + `<p class="src">出典:総務省統計局「令和7年国勢調査 人口等基本集計」第1-1表(2026年9月29日公表)</p>` : "")}
<section class="two"><div>${d.towns?.length ? `<h2>商圏にかかる町</h2>${table([{ t: "町" }, { t: "円に入る割合", num: true }, { t: "人口(目安)", num: true }], d.towns.map((t) => [esc(t[0]), `${t[1]}%`, `${num(t[2])}人`]))}<p class="src">町の人口は令和2年国勢調査。町の中で人が均等に住んでいると仮定した目安</p>` : ""}</div>
<div>${d.stations?.length ? `<h2>近くの駅</h2>${table([{ t: "駅" }, { t: "距離", num: true }, { t: "1日の乗降客数", num: true }], d.stations.map((s) => [esc(s[0]), `${s[1]}km`, s[2] > 0 ? `${num(s[2])}人` : "公表なし"]))}` : ""}</div></section>
${sec("競合店(登録した店)", d.comps?.length ? table([{ t: "店" }, { t: "店からの距離", num: true }, { t: "場所" }], d.comps.map((c) => [esc(c[0]), `${c[1]}km`, esc(c[2] ?? "")])) + `<p class="src">登録した店だけを表示しています(すべての競合店ではありません)。</p>` : "")}
${sec("月ごとの売上(中間)", `${monthBars(d.monthly, unit[0], unit[2])}<p class="src">単位:${unit[1]}。月ごとの波:${esc(d.seasonSource)}</p>`)}
${sec("収支の見通し", d.pl ? table([{ t: "項目" }, { t: "値", num: true }], d.pl.map(([k, v]) => [esc(k), esc(v)])) + `<p class="src">「もしもの収支」に入れた費用と借入の値と、この売上予測(中間)・月ごとの波から計算。減価償却と税金は入れていません。</p>` : "")}
<section><h2>計算の方法</h2><ul>${d.method.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></section>
<section><h2>出典</h2><ul class="src">${d.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></section>
<footer>この報告書は、公的統計と研究の値にもとづく推計です。実際の売上を約束するものではありません。店の広さ・価格・ブランドの力・駐車場・人の流れ(動線)は入っていないため、現地の調査と合わせてご判断ください。</footer>
</div></body></html>`;
}
// 報告書を画面に重ねて表示し、印刷・保存できるようにする
export function openReport(html, { filename }) {
  const ov = document.createElement("div"); ov.className = "rp-overlay"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "報告書");
  ov.innerHTML = `<div class="rp-bar"><b>報告書</b><span class="rp-msg" role="status"></span><div class="rp-btns"><button type="button" class="primary" data-a="print">印刷・PDFで保存</button><button type="button" data-a="save">HTMLファイルで保存</button><button type="button" data-a="close" aria-label="閉じる">閉じる</button></div></div><iframe class="rp-frame" title="報告書のプレビュー"></iframe>`;
  document.body.appendChild(ov); const frame = ov.querySelector("iframe"), msg = ov.querySelector(".rp-msg"); frame.srcdoc = html;
  // Claudeの画面の中では、ファイルの保存は downloads の機能を通す(確認の画面が出る)。先に準備しておき、押したらすぐ保存に進む
  const dlReady = (async () => { try { return (await window.claude?.use?.("downloads")) ?? null; } catch { return null; } })();
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", onKey);
  ov.querySelector("[data-a=close]").focus();
  ov.addEventListener("click", async (e) => {
    const a = e.target.closest("button")?.dataset.a; if (!a) return;
    if (a === "close") return close();
    // 印刷:印刷の画面が本当に開いたか(beforeprint が来たか)で、出す案内を変える。開けない画面では保存をすすめる
    if (a === "print") { const failMsg = "この画面では印刷を開けませんでした。「HTMLファイルで保存」で保存し、ブラウザで開いて印刷してください。";
      try { const w = frame.contentWindow; let opened = false; w.addEventListener("beforeprint", () => { opened = true; }, { once: true }); w.focus(); w.print();
        setTimeout(() => { msg.textContent = opened ? "印刷の画面で「PDFに保存」を選ぶと、PDFにできます。" : failMsg; }, 700); } catch { msg.textContent = failMsg; } return; }
    if (a === "save") {
      const btn = e.target.closest("button"), dl = await dlReady;
      if (dl) { msg.textContent = "保存の確認画面を開いています…";
        try { await dl.save({ filename, data: html }); msg.textContent = "保存しました。保存したファイルをブラウザで開いて印刷すると、PDFにもできます。"; }
        catch (err) { const code = err?.code;
          if (code === "declined") msg.textContent = "保存をやめました。";
          else if (code === "rate_limited") msg.textContent = "ほかの保存の確認が開いています。少し待ってから、もう一度押してください。";
          else if (code === "host_unavailable") { msg.textContent = "このアプリでは保存できません。ブラウザかパソコンで開いて保存してください。"; btn.hidden = true; }
          else { msg.textContent = "この画面では保存できませんでした。「印刷・PDFで保存」をお使いください。"; btn.hidden = true; } }
        return; }
      // Claudeの画面の外(手元のブラウザなど)では、ふつうのダウンロードで保存する
      if (window.claude) { msg.textContent = "この画面では保存できませんでした。「印刷・PDFで保存」をお使いください。"; btn.hidden = true; return; }
      try { const url = URL.createObjectURL(new Blob([html], { type: "text/html" })), link = document.createElement("a"); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); msg.textContent = "保存を始めました。保存されない場合は「印刷・PDFで保存」をお使いください。"; }
      catch { msg.textContent = "この画面では保存できませんでした。「印刷・PDFで保存」をお使いください。"; }
    }
  });
  return { close };
}
