#!/usr/bin/env python3
"""店舗の売上予測の地図に使う、町丁・字ごとの境界と鉄道の線を、県ごとのファイルにまとめる。
入力(コマンドの引数):
  1. 町丁・字等の境界のフォルダ。その中に p01〜p47 のフォルダがあり、それぞれに b.zip(e-Stat の境界データ)が入っていること
     出典:政府統計の総合窓口(e-Stat)境界データ 令和2年国勢調査 小地域(町丁・字等別)世界測地系緯度経度・Shapefile
     https://www.e-stat.go.jp/gis/statmap-search/data?dlserveyId=A002005212020&code=<県コード>&coordSys=1&format=shape&downloadType=5&datum=2000
  2. 鉄道データの zip(国土数値情報 鉄道データ N02-25)https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-25/N02-25_GML.zip
出力:public/js/town/NN.js(県ごと)と public/js/town/index.js(県ごとに、町がある0.1度四方のます目の一覧)
・県の範囲を四角で持つと、離島のある県(東京都の小笠原など)の範囲が大きくなりすぎるため、0.1度(約10km)のます目で持つ
・町の形は、画面の地図(数百m〜10km四方)で見て分からない細かさを省く(ダグラス・ポーカー法。許す誤差は町の大きさに応じて6〜60m)
・座標は10万分の1度(約1m)にそろえ、Google の Polyline の方式で文字列にする(緯度・経度の順)
・水面の調査区(HCODE 8154:大きな川・湖など)は、町とは別に「水」として入れる(地図で青く塗る)。人口と世帯数は令和2年国勢調査の値"""
import io, json, math, pathlib, sys, zipfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from shapefile_min import read_dbf, read_shp

root = pathlib.Path(__file__).resolve().parent.parent
town_dir, rail_zip = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
only = [int(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 else list(range(1, 48))  # 確認用:一部の県だけ作る(例 13,14)
out_dir = root / ("public/js/town" if len(only) == 47 else "build/town_check"); out_dir.mkdir(parents=True, exist_ok=True)

def enc_num(v):
    v = ~(v << 1) if v < 0 else (v << 1); s = []
    while v >= 0x20: s.append(chr((0x20 | (v & 0x1f)) + 63)); v >>= 5
    s.append(chr(v + 63)); return "".join(s)
def polyline(pts):  # pts: [(lon, lat)] → 文字列(緯度・経度の順、1e-5度単位の差分)
    out, plat, plon = [], 0, 0
    for lon, lat in pts:
        a, b = round(lat * 1e5), round(lon * 1e5); out.append(enc_num(a - plat) + enc_num(b - plon)); plat, plon = a, b
    return "".join(out)
def simplify(pts, tol_m):  # ダグラス・ポーカー法(メートルに直して計算)
    if len(pts) < 4: return pts
    lat0 = math.radians(sum(p[1] for p in pts) / len(pts)); kx, ky = 111320 * math.cos(lat0), 110940
    P = [(x * kx, y * ky) for x, y in pts]; keep = [False] * len(P); keep[0] = keep[-1] = True; stack = [(0, len(P) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = P[a]; bx, by = P[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy); best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = P[i]; d = abs(dy * px - dx * py + bx * ay - by * ax) / L if L > 0 else math.hypot(px - ax, py - ay)
            if d > best: best, bi = d, i
        if best > tol_m: keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]
def ring_area_m2(pts):
    if len(pts) < 3: return 0
    lat0 = math.radians(sum(p[1] for p in pts) / len(pts)); kx, ky = 111320 * math.cos(lat0), 110940
    return abs(sum((pts[i][0] * kx) * (pts[i + 1][1] * ky) - (pts[i + 1][0] * kx) * (pts[i][1] * ky) for i in range(len(pts) - 1))) / 2

index, total_bytes = {}, 0
pref_boxes, pref_cells = {}, {}
cell = lambda lon, lat: int(math.floor(lat * 10)) * 10000 + int(math.floor(lon * 10))  # 0.1度のます目の番号
towns_by_pref = {}
for i in only:
    z = zipfile.ZipFile(town_dir / f"p{i:02d}" / "b.zip"); names = z.namelist()
    fields, rows = read_dbf(z.read([n for n in names if n.lower().endswith(".dbf")][0])); geoms = read_shp(z.read([n for n in names if n.lower().endswith(".shp")][0]))
    cities, box, pref_name, n_t, n_v, cells, water = {}, [999, 999, -999, -999], None, 0, 0, set(), []
    for r, g in zip(rows, geoms):
        if not g: continue
        if r.get("HCODE") == 8154:  # 水面:形だけを持つ
            for ring in g:
                sw = simplify(ring, 15)
                if len(sw) >= 4 and ring_area_m2(sw) >= 20000: water.append(polyline(sw))
            continue
        pref_name = r["PREF_NAME"]; area = r.get("AREA") or 0; tol = min(60, max(6, math.sqrt(area) / 40)) if area else 10
        rings = []
        for ring in g:
            s = simplify(ring, tol)
            if len(s) < 4: continue
            if ring_area_m2(s) < max(200, 0.002 * area) and rings: continue  # 小さな飛び地・穴は省く(1つ目の輪は残す)
            rings.append(polyline(s)); n_v += len(s)
            for lon, lat in s: box[0], box[1], box[2], box[3] = min(box[0], lon), min(box[1], lat), max(box[2], lon), max(box[3], lat); cells.add(cell(lon, lat))
        if not rings: continue
        n_t += 1
        cities.setdefault(r["CITY_NAME"], []).append([r["S_NAME"] or "", int(r.get("JINKO") or 0), int(r.get("SETAI") or 0), round(area / 1e6, 4), round(r["X_CODE"], 5), round(r["Y_CODE"], 5), rings])
    towns_by_pref[i] = (pref_name, cities, n_t, n_v, water); pref_boxes[i] = box; pref_cells[i] = cells
    print(i, pref_name, "towns", n_t, "vertices", n_v, flush=True)

# 鉄道:N02 の RailroadSection(GeoJSON)を読み、県の範囲(+1km)に入るものを、その県のファイルに入れる
rail_by_pref = {i: [] for i in only}; nr = 0
z = zipfile.ZipFile(rail_zip) if rail_zip.exists() else None
gj = [] if z is None else [n for n in z.namelist() if n.endswith("RailroadSection.geojson") and "UTF-8" in n] or [n for n in z.namelist() if n.endswith("RailroadSection.geojson")]
rail = json.loads(z.read(gj[0]).decode("utf-8")) if gj else {"features": []}
KIND = {"1": 1, "2": 2, "3": 3, "4": 4, "5": 5}  # 事業者種別:1 新幹線、2 JR在来線、3 公営鉄道、4 民営鉄道、5 第三セクター
for f in rail["features"]:
    p = f["properties"]; geom = f["geometry"]; lines = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
    kind = KIND.get(str(p.get("N02_002")), 4); name, comp = p.get("N02_003") or "", p.get("N02_004") or ""
    for ln in lines:
        s = simplify([(x, y) for x, y in ln], 8)
        if len(s) < 2: continue
        code = polyline(s); nr += 1; touched = set()
        for x, y in s:
            c = cell(x, y); touched.update(c + dy * 10000 + dx for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        for i, cs in pref_cells.items():
            if touched & cs: rail_by_pref[i].append([kind, name, comp, code])
print("rail segments", nr, flush=True)

for i, (pref_name, cities, n_t, n_v, water) in towns_by_pref.items():
    body = {"pref": pref_name, "cities": cities, "rail": rail_by_pref[i], "water": water}
    txt = "// scripts/build_towns.py が作るファイル。出典:e-Stat 境界データ(令和2年国勢調査 小地域)、国土数値情報 鉄道データ(N02-25)を加工\nexport default " + json.dumps(body, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (out_dir / f"{i:02d}.js").write_text(txt); total_bytes += len(txt.encode()); index[i] = sorted(pref_cells[i])
(out_dir / "index.js").write_text("// 県ごとに、町がある0.1度四方のます目の番号(緯度×10の整数部×10000+経度×10の整数部)。scripts/build_towns.py が作る\nexport default " + json.dumps({"cells": index}, separators=(",", ":")) + ";\n")
print("total bytes", total_bytes, "max file", max((out_dir / f"{i:02d}.js").stat().st_size for i in only), "->", out_dir)
