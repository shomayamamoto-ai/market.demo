// ファイルを保存する。Claudeの画面の中では downloads の機能を使う(保存の前に確認の画面が出る)。
// Claudeの画面の外(手元のブラウザなど)では、ふつうのダウンロードにする。
// 返り値:{ ok: true } または { ok: false, code }(code は declined・rate_limited・host_unavailable・unavailable など)
export async function saveFile(filename, data, type = "application/octet-stream") {
  let dl = null; try { dl = (await window.claude?.use?.("downloads")) ?? null; } catch { dl = null; }
  if (dl) { try { await dl.save({ filename, data }); return { ok: true }; } catch (e) { return { ok: false, code: e?.code ?? "unavailable" }; } }
  if (window.claude) return { ok: false, code: "unavailable" };
  try { const url = URL.createObjectURL(new Blob([data], { type })), a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return { ok: true, direct: true }; }
  catch { return { ok: false, code: "unavailable" }; }
}
