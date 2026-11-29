#!/usr/bin/env python3
"""店舗の商圏分析用の1kmメッシュ(国勢調査2020の人口・世帯・年齢、経済センサス2021の小売・飲食の事業所と従業者、駅の乗降客数)を、
1次メッシュ(約80km四方、4桁のコード)ごとのファイルに分ける。画面では、店の場所の周りのファイルだけを読む。
出力: public/js/smesh/XXXX.js(XXXX=1次メッシュのコード)と public/js/smesh/index.js"""
import json, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
pop = json.loads((root / "data/raw/mesh/mesh_pop.json").read_text())["cells"]
eco = json.loads((root / "data/raw/mesh/econ_mesh.json").read_text())["cells"]
mesh_js = (root / "public/js/mesh-data.js").read_text()
stations = json.loads(re.search(r'"stations":(\[\[.*?\]\])', mesh_js).group(1))
out = {}
for code in set(pop) | set(eco):
    p = pop.get(code, [0, 0, 0, 0, 0]); e = eco.get(code, [0, 0, 0, 0, 0, 0])
    v = [p[0] or 0, p[1] or 0, p[2] or 0, p[4] or 0, e[1] or 0, e[2] or 0, e[3] or 0, e[4] or 0, e[5] or 0]
    if not any(v): continue
    out.setdefault(str(code)[:4], []).append([int(str(code)[4:]), *[int(x) for x in v]])
def first_mesh(lat, lon): return f"{int(lat * 1.5):02d}{int(lon - 100):02d}"
st = {}
for lon, lat, riders, name in stations: st.setdefault(first_mesh(lat, lon), []).append([round(lon, 5), round(lat, 5), riders, name])
d = root / "public/js/smesh"; d.mkdir(exist_ok=True)
total = 0
for k, rows in out.items():
    rows.sort()
    body = {"f": ["pop", "hh", "kids", "old", "emp", "retailEst", "retailEmp", "foodEst", "foodEmp"], "c": rows, "st": st.get(k, [])}
    (d / f"{k}.js").write_text("export default " + json.dumps(body, ensure_ascii=False, separators=(",", ":")) + ";\n"); total += (d / f"{k}.js").stat().st_size
tot = [0] * 9
for rows in out.values():
    for r in rows:
        for j in range(9): tot[j] += r[j + 1]
(d / "index.js").write_text("// scripts/build_storemesh.py が作るファイル。総務省 国勢調査2020・経済センサス2021 の地域メッシュ統計、国土数値情報 駅別乗降客数を加工。\nexport default " + json.dumps({"files": sorted(out), "fields": ["pop", "hh", "kids", "old", "emp", "retailEst", "retailEmp", "foodEst", "foodEmp"], "total": tot}, separators=(",", ":")) + ";\n")
print(len(out), "files", total, "bytes total", max((d / f"{k}.js").stat().st_size for k in out), "max")
