#!/usr/bin/env python3
"""住所 → 緯度経度の表(国土交通省「位置参照情報」大字・町丁目レベル 令和7年・19.0b版を、県ごとに加工したもの)を、画面で読み込める形にする。
入力: 調査担当が作った県ごとのJSON(引数で場所を渡す)。出力: public/js/addr/XX.js(県ごと)と public/js/addr/cities.js(市区町村名 → 県の番号)"""
import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent; src = pathlib.Path(sys.argv[1])
out = root / "public/js/addr"; out.mkdir(exist_ok=True)
cities = []
credit = "「位置参照情報ダウンロードサービス」(国土交通省)(https://nlftp.mlit.go.jp/isj/)の大字・町丁目レベル位置参照情報(令和7年整備・19.0b版)をもとに、このツールで加工して作成(緯度経度を小数点以下5桁に丸め、市区町村の座標は町丁目の代表点の平均)"
for i in range(1, 48):
    d = json.loads((src / f"addr_{i:02d}.json").read_text())
    (out / f"{i:02d}.js").write_text(f"// {credit}\nexport default " + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n")
    for name in d["cities"]: cities.append([name, i])
(out / "cities.js").write_text(f"// {credit}\nexport default " + json.dumps({"credit": credit, "cities": cities}, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(cities), "cities", sum((out / f"{i:02d}.js").stat().st_size for i in range(1, 48)), "bytes")
