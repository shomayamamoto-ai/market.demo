#!/usr/bin/env python3
"""業種ごとの「全国の1店あたりの年間売上」と月ごとの波(data/raw/store_bench.json)を、店舗の売上予測の画面で使う形にまとめる。出力: public/js/store-bench.js
・飲食店:2021年経済センサスの売上は2020年(コロナの年)のため、2015年(平成28年経済センサス)の1店あたり売上を、家計調査の外食支出の伸び(2015→2025年)で2025年の水準に直す
・サービス:2015年の値(直す材料がないため、そのまま)。歯科は2020年の値
・小売:できるだけ新しい値(2024〜2025年。分類が同じものがなければ2020年の法人の店)
・個人の店/会社の店:飲食とサービスは2015年の個人経営の1店あたり売上と、そこから計算した法人の1店あたり売上。
  小売は細かい業種ごとの個人経営の売上が統計にないため、2020年の中分類(織物・衣服/飲食料品/その他の小売)の「個人経営の1店あたり売上」をそのまま使う。
  (会社の店との比を掛ける方法は、その他の小売にドラッグストアなどの大きなチェーンが含まれ、個人の店を小さく見すぎるため使わない)
  コンビニ・ドラッグストア・食品スーパー・ホームセンター・100円ショップは、ほぼチェーンのため個人の店は出さない"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((root / "data/raw/store_bench.json").read_text()); P = d["per_store"]; SE = d["seasonality"]; A = d["adjustment_factors"]["gaishoku_household_spending"]
g = A["general_eating_out_yen"]; dr = A["drinking_yen"]
gen = g["2025"] / g["2015"]; drink = dr["2025"] / dr["2015"]
def pre(k):
    x = P[k]["pre_covid_2015"][0]; ind = x.get("individual") or {}
    N, tot = x["establishments"], x["sales_per_store_million_yen"]; Ni, si = ind.get("establishments"), ind.get("sales_per_store_million_yen")
    corp = ((tot * N - si * Ni) / (N - Ni)) if Ni and si is not None and N > Ni else None
    return tot, si, corp
# 小売の個人の店:2021年経済センサスの経営組織別(中分類)の「個人の1店あたり÷会社の1店あたり」(2020年)
BL = d["size_dist"]["by_legal_form_2020"]["by_industry"]
ind_avg = {k: BL[k]["個人"]["sales_per_store_million_yen"] for k in ("57", "58", "60")}
def season(key): s = SE.get(key); return [round(s[str(m)], 4) for m in range(1, 13)] if s else [1] * 12
T = {}
def food(key, src, name, alpha, radius, skey, k=gen, note=""):
    tot, si, corp = pre(src)
    T[key] = {"name": name, "group": "food", "perStore": tot * k * 1e6, "personal": si * k * 1e6 if si else None, "chain": corp * k * 1e6 if corp else None, "est": P[src]["establishments"], "alpha": alpha, "radius": radius, "season": season(skey),
              "basis": f"2015年の1店あたり{tot:.1f}百万円 × 家計調査の外食支出の伸び{k:.3f}倍(2015→2025年){note}"}
food("cafe", "cafe", "喫茶店・カフェ", 0.6, 0.5, "gaishoku_cafe")
food("restaurant", "shokudo_restaurant", "食堂・レストラン", 0.5, 1.0, "gaishoku_meals")
food("japanese", "japanese_restaurant", "日本料理店", 0.4, 1.5, "gaishoku_washoku")
food("chinese", "chinese_incl_ramen", "中華料理店・ラーメン店", 0.5, 1.0, "gaishoku_ramen")
food("yakiniku", "yakiniku", "焼肉店", 0.3, 2.0, "gaishoku_yakiniku")
food("western", "other_specialty_incl_western", "西洋料理・カレー・エスニック等", 0.5, 1.0, "gaishoku_western")
food("soba", "soba_udon", "そば・うどん店", 0.5, 1.0, "gaishoku_soba_udon")
food("sushi", "sushi", "すし店", 0.3, 2.0, "gaishoku_sushi")
food("izakaya", "izakaya_beerhall", "居酒屋・ビヤホール", 0.7, 0.8, "gaishoku_drinking", k=drink, note="(飲酒代の伸び)")
food("bar", "bar_cabaret", "バー・スナック", 0.6, 0.8, "gaishoku_drinking", k=drink, note="(飲酒代の伸び)")
food("okonomiyaki", "okonomiyaki", "お好み焼・たこ焼店", 0.3, 1.0, "gaishoku_other_staple")
food("takeout", "takeout", "持ち帰り(弁当・惣菜)", 0.5, 0.8, "gaishoku_meals")
def svc(key, src, name, alpha, radius, demand="pop"):
    tot, si, corp = pre(src)
    T[key] = {"name": name, "group": "service", "perStore": tot * 1e6, "personal": si * 1e6 if si else None, "chain": corp * 1e6 if corp else None, "est": P[src]["establishments"], "alpha": alpha, "radius": radius, "demand": demand, "season": [1] * 12,
              "basis": f"2015年の1店あたり{tot:.1f}百万円(2015年の経済センサス。物価などの補正はしていない)。月ごとの波のデータはないため均等"}
svc("beauty", "beauty_salon", "美容室", 0.15, 1.5); svc("barber", "barber", "理容室", 0.1, 1.0); svc("esthe", "esthe_relax_nail_etc", "エステ・リラクゼーション・ネイル", 0.3, 1.5)
svc("cleaning", "cleaning_shop", "クリーニング店", 0.2, 1.0); svc("juku", "juku", "学習塾", 0.0, 2.0, demand="kids"); svc("fitness", "fitness_club", "フィットネスクラブ", 0.2, 3.0)
T["dental"] = {"name": "歯科診療所", "group": "service", "perStore": P["dental_clinic"]["sales_per_store_million_yen"] * 1e6, "personal": None, "chain": None, "est": P["dental_clinic"]["establishments"], "alpha": 0.2, "radius": 1.0, "season": [1] * 12, "basis": "2020年の1施設あたり(2021年経済センサス)。医療はコロナの影響が比較的小さいため、そのまま"}
def esa(src, code):
    for e in P[src].get("latest_2024_ESA", []):
        if e["label"].startswith(code): return e
    raise KeyError(src + code)
def retail(key, name, alpha, radius, skey, v, est, basis, mid=None):
    T[key] = {"name": name, "group": "retail", "perStore": v * 1e6, "personal": min(v, ind_avg[mid]) * 1e6 if mid else None, "chain": v * 1e6, "est": est, "alpha": alpha, "radius": radius, "season": season(skey), "basis": basis}
def r3(src): x = P[src]; return x["sales_per_store_million_yen"], x["establishments"]
def e24(src, code): e = esa(src, code); return e["sales_per_store_million_yen"], e["establishments"]
def cd(src): x = P[src]; return x["sales_per_store_million_yen"], x["establishments"]
retail("cvs", "コンビニ", 0.5, 0.5, "convenience_store", *cd("cvs_chain_2025"), "2025年のチェーン全店(加盟店を含む)の1店あたり(商業動態統計)")
retail("drug", "ドラッグストア", 0.2, 1.0, "drugstore", *cd("drugstore_chain_2025"), "2025年の1店あたり(商業動態統計。調剤を含む)")
retail("super", "食品スーパー", 0.05, 1.2, "supermarket_food", *e24("grocery_supermarket", "581"), "2024年の各種食料品小売業の1店あたり(2025年経済構造実態調査。販売額÷事業所数のため目安)")
retail("home", "ホームセンター", 0.02, 5.0, "home_center", *cd("home_center_chain_2025"), "2025年の1店あたり(商業動態統計)")
retail("variety", "100円ショップ", 0.2, 1.5, "retail_general_merchandise", *cd("variety_100yen_shop"), "2024年の均一価格店の1店あたり(2025年経済構造実態調査。販売額÷事業所数のため目安)")
retail("liquor", "酒屋", 0.1, 1.0, "retail_food_beverage", *e24("liquor", "585"), "2024年の酒小売業の会社の店の1店あたり(2025年経済構造実態調査。目安)", mid="58")
retail("bakery", "パン屋(店で焼く)", 0.3, 1.0, "retail_food_beverage", *r3("bakery_mfg_retail"), "2020年のパン小売業(製造小売)の法人の店の1店あたり(2021年経済センサス)", mid="58")
retail("apparel", "婦人・子供服の店", 0.3, 2.0, "retail_apparel", *e24("womens_apparel", "573"), "2024年の婦人・子供服小売業の会社の店の1店あたり(2025年経済構造実態調査。目安)", mid="57")
retail("books", "書店", 0.3, 2.0, "retail_other", *r3("books_magazines"), "2020年の書籍・雑誌小売業の法人の店の1店あたり(2021年経済センサス)", mid="60")
retail("florist", "花屋", 0.2, 1.5, "retail_other", *e24("florist", "60D"), "2024年の花・植木小売業の会社の店の1店あたり(2025年経済構造実態調査。目安)", mid="60")
retail("optical", "眼鏡・時計店", 0.2, 2.0, "retail_other", *r3("watch_optical"), "2020年の時計・眼鏡・光学機械小売業の法人の店の1店あたり(2021年経済センサス。コロナの年で低めの可能性)", mid="60")
retail("pet", "ペット用品店", 0.05, 3.0, "retail_other", *e24("pet_supplies", "60E"), "2024年のペット・ペット用品小売業の会社の店の1店あたり(2025年経済構造実態調査。目安)", mid="60")

# ── 場所の有利・不利の物差し:全国の1kmメッシュで「住民と働く人の数から見て、店が何軒あるのが普通か」を求める ──
# 店の数(3×3メッシュ=約3km四方の合計)を、住民と働く人の数で説明する(切片なしの最小二乗法)。
# 店の数が「普通」より少ない場所は有利、多い場所は不利と見る。駅の乗降客数も試したが、働く人の数と重なり、あてはまりはほぼ変わらなかった
import re, numpy as np
from collections import Counter, defaultdict
pop = json.loads((root / "data/raw/mesh/mesh_pop.json").read_text())["cells"]
eco = json.loads((root / "data/raw/mesh/econ_mesh.json").read_text())["cells"]
stl = json.loads(re.search(r'"stations":(\[\[.*?\]\])', (root / "public/js/mesh-data.js").read_text()).group(1))
def rc(code): s_ = str(code); return int(s_[0:2]) * 80 + int(s_[4]) * 10 + int(s_[6]), int(s_[2:4]) * 80 + int(s_[5]) * 10 + int(s_[7])
def code3(lat, lon):
    a_ = lat * 1.5; p_ = int(a_); q = int((a_ - p_) * 8); r_ = int(((a_ - p_) * 8 - q) * 10)
    b_ = lon - 100; u = int(b_); v = int((b_ - u) * 8); w = int(((b_ - u) * 8 - v) * 10)
    return f"{p_:02d}{u:02d}{q}{v}{r_}{w}"
cell = {}
for k, v in pop.items(): c = cell.setdefault(k, [0.0] * 5); c[0] = v[0] or 0
for k, v in eco.items(): c = cell.setdefault(k, [0.0] * 5); c[1] = v[1] or 0; c[2] = v[2] or 0; c[3] = v[4] or 0
for lon, lat, riders, name in stl:
    if riders and riders > 0: cell.setdefault(code3(lat, lon), [0.0] * 5)[4] += riders
keys = list(cell); M = np.array([cell[k] for k in keys]); pos = {rc(k): i for i, k in enumerate(keys)}; RC = [rc(k) for k in keys]
S3 = np.zeros_like(M)
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        j = np.array([pos.get((r_ + dy, c_ + dx), -1) for r_, c_ in RC]); ok = j >= 0; S3[ok] += M[j[ok]]
fit = {}
for g, col in (("food", 3), ("retail", 2)):
    y = S3[:, col]; X = S3[:, [0, 1]]; b, *_ = np.linalg.lstsq(X, y, rcond=None); pred = X @ b
    r2 = 1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    Xr = S3[:, [0, 1, 4]]; br, *_ = np.linalg.lstsq(Xr, y, rcond=None); pr = Xr @ br; r2r = 1 - ((y - pr) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    k_ = M[:, col].sum() / (M[:, [0, 1]] @ b).sum()  # 全国で「予測の合計=実際の合計」になるようにそろえる
    fit[g] = {"pop": float(b[0] * k_), "emp": float(b[1] * k_), "r2": round(float(r2), 3), "r2WithRiders": round(float(r2r), 3), "cells": len(keys)}
# 検証:県ごとに同じ物差しで「有利さ」を出し、実際の1店あたり売上(2021年経済センサス、2020年の売上)と比べる
PREFS = ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"]
m3, m2 = defaultdict(Counter), defaultdict(Counter)
for i in range(1, 48):
    s_ = (root / f"public/js/addr/{i:02d}.js").read_text(); jj = json.loads(s_[s_.index("{"):s_.rindex("}") + 1])
    for c in jj["cities"].values():
        for t in c["towns"]: k = code3(t[1], t[2]); m3[k][i] += 1; m2[k[:6]][i] += 1
agg = defaultdict(lambda: np.zeros(4))
for k, v in cell.items():
    pi = m3[k].most_common(1)[0][0] if k in m3 else m2[k[:6]].most_common(1)[0][0] if k[:6] in m2 else None
    if pi: agg[pi] += v[:4]
BP = d["per_store_by_pref"]; validation = []
for key, g, col, label in (("restaurant_all", "food", 3, "飲食店"), ("retail_all", "retail", 2, "小売業")):
    xs, ys, xr = [], [], []
    for i, name in enumerate(PREFS, 1):
        v = BP[key]["by_pref"].get(name); a_ = agg[i]
        if not v or not a_[col]: continue
        xs.append((fit[g]["pop"] * a_[0] + fit[g]["emp"] * a_[1]) / a_[col]); xr.append(a_[0] / a_[col]); ys.append(v["all"]["sales_per_store_million_yen"])
    xs, ys, xr = np.array(xs), np.array(ys), np.array(xr)
    validation.append({"label": label, "n": len(xs), "corr": round(float(np.corrcoef(xs, ys)[0, 1]), 2), "corrResidentsOnly": round(float(np.corrcoef(xr, ys)[0, 1]), 2), "slope": round(float(np.polyfit(np.log(xs), np.log(ys), 1)[0]), 2), "source": BP[key]["source"].split(" [")[0]})
out = {"fit": fit, "validation": validation, "types": T, "retailIndividualAvg": ind_avg, "eatingOutGrowth": {"general": gen, "drinking": drink},
       "source": "総務省・経済産業省「経済センサス‐活動調査」(2016年・2021年)、経済産業省「商業動態統計」(2025年)、総務省「経済構造実態調査」(2025年調査)。飲食店は2015年の値を家計調査の外食支出の伸びで2025年の水準に直した値(名目)",
       "seasonSource": "経済産業省「商業動態統計」(小売、2015〜2025年。2020〜21年を除く)、総務省「家計調査」(外食、2019・2024・2025年の平均)。サービス業は月ごとの波のデータがないため均等",
       "trade": [x for x in d.get("trade_area", [])][:10]}
(root / "public/js/store-bench.js").write_text("// scripts/build_storebench.py が作るファイル。手で書き換えない。\nexport default " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print("fit", fit); print("validation", validation)
print(len(T), "types; general growth", round(gen, 3), "drinking", round(drink, 3), "retail individual avg", ind_avg)
for k, t in T.items(): print(f"  {k:10s} {t['name'][:14]:16s} avg {t['perStore']/1e6:8.1f}M  personal {(t['personal'] or 0)/1e6:7.1f}M  chain {(t['chain'] or 0)/1e6:8.1f}M  est {t['est']}")
