#!/usr/bin/env python3
"""郵便番号 → 住所(都道府県・市区町村・町域)の表を、画面で使う形にまとめる。出力:public/js/zip/0.js〜9.js(郵便番号の1けた目ごと)
入力:data/raw/zip/utf_ken_all.zip(日本郵便「郵便番号データ」UTF-8・1レコード1行の形式)
  https://www.post.japanpost.jp/service/search/zipcode/download/utf-zip.html
  利用条件:「郵便番号データに限っては日本郵便株式会社は著作権を主張しません。自由に配布していただいて結構です。」(同サイトの説明)
町域名の整え方:
・「以下に掲載がない場合」「○○の次に番地がくる場合」「○○一円」は、町域なし(市区町村まで)
・「(1〜19丁目)」「(次のビルを除く)」「(地階・階層不明)」など、かっこから後ろは省く
・1つの郵便番号に町域が複数あるときは、最初の町域を使い、件数を持つ(候補の表示で「ほか」と出す)"""
import csv, io, json, pathlib, re, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
z = zipfile.ZipFile(root / "data/raw/zip/utf_ken_all.zip"); text = z.read(z.namelist()[0]).decode("utf-8")
rows = list(csv.reader(io.StringIO(text)))
def clean(town):
    if town in ("以下に掲載がない場合",) or town.endswith("の次に番地がくる場合") or town.endswith("一円"): return ""
    return re.split(r"[（(]", town)[0].strip()
cities, out = {}, {d: {} for d in "0123456789"}
for r in rows:
    jis, zip7, pref, city, town = r[0], r[2], r[6], r[7], r[8]
    cities[jis] = [pref, city]; t = clean(town); o = out[zip7[0]].get(zip7)
    if o is None: out[zip7[0]][zip7] = [jis, t, 1]
    elif o[1] != t: o[2] += 1  # 同じ番号で別の町域
d = root / "public/js/zip"; d.mkdir(exist_ok=True); total = 0
for k, m in out.items():
    used = sorted({v[0] for v in m.values()})
    body = {"c": {j: cities[j] for j in used}, "z": {z7: (v[:2] if v[2] == 1 else v) for z7, v in sorted(m.items())}}
    t = "// scripts/build_zip.py が作るファイル。出典:日本郵便「郵便番号データ」(著作権を主張しない・自由に配布できるデータ)を加工\nexport default " + json.dumps(body, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (d / f"{k}.js").write_text(t); total += len(t.encode())
print(len(rows), "rows;", sum(len(m) for m in out.values()), "zip codes;", total, "bytes")
print("1500001 ->", out["1"]["1500001"], cities[out["1"]["1500001"][0]]); print("1000001 ->", out["1"].get("1000001"))
