# scripts/build_towns.py で使う。シェープファイル(.shp のポリゴン)と dBase(.dbf の属性)を読む最小限のコード
import struct
def read_dbf(b, enc="cp932"):
    n, hlen, rlen = struct.unpack("<IHH", b[4:12]); fields = []; i = 32
    while b[i] != 0x0D:
        name = b[i:i + 11].split(b"\0")[0].decode("ascii"); typ = chr(b[i + 11]); ln = b[i + 16]; fields.append((name, typ, ln)); i += 32
    out = []; p = hlen
    for _ in range(n):
        rec = b[p:p + rlen]; p += rlen; o = 1; row = {}
        for name, typ, ln in fields:
            v = rec[o:o + ln].decode(enc, "replace").strip(); o += ln
            if typ in "NF": v = float(v) if v not in ("", "*" * ln) and v.replace(".", "", 1).replace("-", "", 1).isdigit() else None
            row[name] = v
        out.append(row)
    return fields, out
def read_shp(b):
    p = 100; out = []
    while p < len(b):
        rn, cl = struct.unpack(">II", b[p:p + 8]); p += 8; st = p; typ = struct.unpack("<i", b[p:p + 4])[0]
        if typ == 0: out.append(None); p = st + cl * 2; continue
        nparts, npts = struct.unpack("<ii", b[p + 36:p + 44]); parts = struct.unpack(f"<{nparts}i", b[p + 44:p + 44 + 4 * nparts]); q = p + 44 + 4 * nparts
        pts = struct.unpack(f"<{2 * npts}d", b[q:q + 16 * npts]); rings = []
        for k in range(nparts):
            a, z = parts[k], parts[k + 1] if k + 1 < nparts else npts
            rings.append([(pts[2 * j], pts[2 * j + 1]) for j in range(a, z)])
        out.append(rings); p = st + cl * 2
    return out
