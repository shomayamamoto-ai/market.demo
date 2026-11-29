#!/usr/bin/env python3
"""市区町村の人口(令和7年国勢調査 人口等基本集計 第1-1表)を、画面で使う形にまとめる。出力:public/js/citypop.js
入力:data/raw/census2025/table1_1.xlsx
  出典:総務省統計局「令和7年国勢調査 人口等基本集計」第1-1表(男女別人口、世帯の種類別世帯数…人口密度-全国、都道府県、市区町村)
  e-Stat https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040506651&fileKind=0(2026年9月29日公開)。不詳補完値
・地域識別コード:a=全国・都道府県、0=区(特別区・政令市の区)、1=政令指定都市、2=市、3=町村、9=2000年の旧市町村(使わない)"""
import json, pathlib, sys, openpyxl
root = pathlib.Path(__file__).resolve().parent.parent
wb = openpyxl.load_workbook(root / "data/raw/census2025/table1_1.xlsx", read_only=True); ws = wb.worksheets[0]
out, pref = {}, {}
num = lambda v: None if v in (None, "", "-", "…", "x", "X") else float(v)
for r in ws.iter_rows(min_row=15, values_only=True):
    kind, code, name = r[0], r[5], str(r[6] or "")
    if kind not in ("a", "0", "1", "2", "3") or not code: continue
    nm = name.split("_", 1)[1] if "_" in name else name
    if nm.startswith("（旧"): continue
    pop, pop20, d, rate, area, dens, hh = num(r[7]), num(r[10]), num(r[11]), num(r[12]), num(r[14]), num(r[15]), num(r[16])
    rec = [nm, int(pop) if pop is not None else None, int(pop20) if pop20 is not None else None, round(rate, 2) if rate is not None else None, int(hh) if hh is not None else None, area, dens, kind]
    if kind == "a" and code.endswith("000"): pref[code[:2]] = rec
    else: out[code] = rec
# 町丁のデータの名前(都道府県名+市区町村名)から引けるように、県ごとに「名前→コード」の表も作る
by_name = {}
for code, rec in out.items(): by_name.setdefault(code[:2], {})[rec[0]] = code
body = {"year": 2025, "fields": ["name", "pop", "pop2020", "change5y_pct", "households", "area_km2", "density", "kind"], "cities": out, "prefs": pref, "byName": by_name,
        "source": "総務省統計局「令和7年国勢調査 人口等基本集計」第1-1表(2026年9月29日公開、不詳補完値)。面積は国土交通省国土地理院「全国都道府県市区町村別面積調」による参考値"}
(root / "public/js/citypop.js").write_text("// scripts/build_citypop.py が作るファイル。手で書き換えない。\nexport default " + json.dumps(body, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(out), "municipalities;", "全国", pref.get("00"), "; 渋谷区", out.get("13113"), "; 札幌市", out.get("01100"), "; 阿智村", out.get("20407"))
