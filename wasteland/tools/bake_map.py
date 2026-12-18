"""Bake a real-world place into an Ashland map file (web/maps/<id>.js).

Sources, all open data:
  - Elevation: Mapzen/AWS Terrain Tiles (terrarium PNG), s3.amazonaws.com/elevation-tiles-prod
  - Land cover: ESA WorldCover 10 m 2021 (CC BY 4.0), esa-worldcover.s3.eu-central-1.amazonaws.com
  - Roads and district names: Overture Maps (ODbL / CDLA), overturemaps-us-west-2

Usage:  python3 bake_map.py            (bakes every preset in PRESETS)
        python3 bake_map.py london     (bakes one)
"""
import base64, io, json, math, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from shapely import wkb

from overture_roads import _overlap, roads as overture_roads

N = 160          # tiles per side
TILE_M = 50      # metres per tile
OUT = os.path.join(os.path.dirname(__file__), "..", "web", "maps")

PRESETS = {
    "london":     ("London",          51.5072, -0.1150, "The Thames runs through the ruins of the old capital."),
    "manchester": ("Manchester",      53.4794, -2.2453, "Red-brick mills and canals, now rubble and rust."),
    "newyork":    ("New York",        40.7550, -73.9800, "Island towers stand hollow over a poisoned harbour."),
    "washington": ("Washington, D.C.", 38.8920, -77.0300, "Marble halls of a fallen government beside the Potomac."),
    "boston":     ("Boston",          42.3550, -71.0650, "A harbour city of old streets, dead parks and salt marsh."),
    "lasvegas":   ("Las Vegas",       36.1500, -115.1600, "A neon desert town, dark now, ringed by bare hills."),
}

# Game terrain codes (must match web/js/data.js TERRAIN)
DIRT, SCRUB, FOREST, FARM, WATER, MARSH, RUIN_L, RUIN_D, ROCK, SNOW = range(10)


def box_for(lat, lon):
    half = N * TILE_M / 2
    dlat = half / 111320
    dlon = half / (111320 * math.cos(math.radians(lat)))
    return (lon - dlon, lat - dlat, lon + dlon, lat + dlat)  # W S E N


# ---------- elevation ----------
def _tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def elevation(box, z=13):
    W, S, E, Nn = box
    x0, y0 = _tile_xy(Nn, W, z)
    x1, y1 = _tile_xy(S, E, z)
    tiles = {}
    def get(t):
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{t[0]}/{t[1]}.png"
        for attempt in range(5):
            try:
                with urllib.request.urlopen(url, timeout=60) as r:
                    raw = r.read()
                break
            except OSError:
                if attempt == 4:
                    raise
                time.sleep(2 ** attempt)
        a = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.float64)
        return t, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    want = [(x, y) for x in range(int(x0), int(x1) + 1) for y in range(int(y0), int(y1) + 1)]
    with ThreadPoolExecutor(8) as ex:
        for t, a in ex.map(get, want):
            tiles[t] = a
    out = np.zeros((N, N))
    for j in range(N):
        lat = Nn - (j + 0.5) / N * (Nn - S)
        for i in range(N):
            lon = W + (i + 0.5) / N * (E - W)
            fx, fy = _tile_xy(lat, lon, z)
            t = tiles[(int(fx), int(fy))]
            px = min(255, int((fx % 1) * 256)); py = min(255, int((fy % 1) * 256))
            out[j, i] = t[py, px]
    return out


# ---------- land cover ----------
def worldcover(box):
    W, S, E, Nn = box
    sub = 5  # 10 m pixels per 50 m tile
    big = np.zeros((N * sub, N * sub), dtype=np.uint8)
    # WorldCover files are 3x3 degree tiles named by their SW corner
    lats = range(int(math.floor(S / 3) * 3), int(math.floor(Nn / 3) * 3) + 1, 3)
    lons = range(int(math.floor(W / 3) * 3), int(math.floor(E / 3) * 3) + 1, 3)
    for la in lats:
        for lo in lons:
            name = f"{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}"
            url = f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{name}_Map.tif"
            with rasterio.open(url) as ds:
                win = from_bounds(W, S, E, Nn, ds.transform)
                a = ds.read(1, window=win, out_shape=big.shape, boundless=True, fill_value=0,
                            resampling=Resampling.nearest)
                big = np.where(big == 0, a, big)
    return big.reshape(N, sub, N, sub).transpose(0, 2, 1, 3).reshape(N, N, sub * sub)


def classify(wc, elev):
    cover = np.zeros((N, N), dtype=np.uint8)
    for j in range(N):
        for i in range(N):
            px = wc[j, i]
            cnt = np.bincount(px, minlength=101)
            frac = lambda c: cnt[c] / px.size
            if frac(80) >= 0.5 or (cnt[0] == px.size and elev[j, i] <= 0):
                c = WATER
            elif frac(50) >= 0.96 and frac(10) + frac(30) < 0.04:
                c = RUIN_D
            elif frac(50) >= 0.45:
                c = RUIN_L
            elif frac(90) + frac(95) >= 0.4:
                c = MARSH
            elif frac(10) >= 0.45:
                c = FOREST
            elif frac(40) >= 0.4:
                c = FARM
            elif frac(70) >= 0.5:
                c = SNOW
            elif frac(60) >= 0.5:
                c = ROCK
            elif frac(20) + frac(10) >= 0.3:
                c = SCRUB
            else:
                c = DIRT
            cover[j, i] = c
    return cover


# ---------- roads ----------
def rasterise_roads(box, segs):
    W, S, E, Nn = box
    road = np.zeros((N, N), dtype=np.uint8)
    major = {"motorway", "trunk", "primary", "secondary"}
    def to_px(x, y):
        return (x - W) / (E - W) * N, (Nn - y) / (Nn - S) * N
    for cl, g in segs:
        geom = wkb.loads(g)
        lines = geom.geoms if hasattr(geom, "geoms") else [geom]
        v = 2 if cl in major else 1
        for ln in lines:
            pts = [to_px(x, y) for x, y in ln.coords]
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                steps = int(max(abs(bx - ax), abs(by - ay)) * 2) + 1
                for s in range(steps + 1):
                    t = s / steps
                    x = int(ax + (bx - ax) * t); y = int(ay + (by - ay) * t)
                    if 0 <= x < N and 0 <= y < N and road[y, x] < v:
                        road[y, x] = v
    return road


# ---------- district names ----------
def districts(box):
    W, S, E, Nn = box
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2")
    rel = "overturemaps-us-west-2/release/2026-12-16.0/theme=divisions/type=division/"
    out = []
    for fi in s3.get_file_info(pafs.FileSelector(rel)):
        f = pq.ParquetFile(fi.path, filesystem=s3)
        names = [f.metadata.schema.column(i).path for i in range(f.metadata.num_columns)]
        cols = {k: names.index("bbox." + k) for k in ("xmin", "xmax", "ymin", "ymax")}
        groups = _overlap(f.metadata, cols, box)
        if not groups:
            continue
        t = f.read_row_groups(groups, columns=["geometry", "subtype", "names", "bbox"]).to_pylist()
        for r in t:
            if r["subtype"] not in ("neighborhood", "macrohood", "locality", "borough"):
                continue
            bb = r["bbox"]
            x = (bb["xmin"] + bb["xmax"]) / 2; y = (bb["ymin"] + bb["ymax"]) / 2
            if not (W < x < E and S < y < Nn):
                continue
            nm = (r["names"] or {}).get("primary")
            if nm:
                out.append({"n": nm, "x": round((x - W) / (E - W) * N, 1), "y": round((Nn - y) / (Nn - S) * N, 1),
                            "k": r["subtype"]})
    # thin out: keep macro first, drop labels too close together
    rank = {"locality": 0, "borough": 0, "macrohood": 1, "neighborhood": 2}
    out.sort(key=lambda p: rank[p["k"]])
    kept = []
    for p in out:
        if all((p["x"] - q["x"]) ** 2 + (p["y"] - q["y"]) ** 2 > 14 ** 2 for q in kept):
            kept.append(p)
    return kept[:40]


def b64(a):
    return base64.b64encode(a.astype(np.uint8).tobytes()).decode()


def bake(mid):
    name, lat, lon, blurb = PRESETS[mid]
    box = box_for(lat, lon)
    print(f"[{mid}] box {box}")
    elev = elevation(box)
    wc = worldcover(box)
    cover = classify(wc, elev)
    segs = overture_roads(box)
    road = rasterise_roads(box, segs)
    road[cover == WATER] = np.where(road[cover == WATER] == 2, 3, 0)  # 3 = bridge
    places = districts(box)
    emin, emax = float(elev.min()), float(elev.max())
    e8 = np.clip((elev - emin) / max(1.0, emax - emin) * 255, 0, 255)
    data = {"id": mid, "name": name, "blurb": blurb, "lat": lat, "lon": lon, "tile": TILE_M,
            "w": N, "h": N, "emin": round(emin, 1), "emax": round(emax, 1),
            "elev": b64(e8), "cover": b64(cover), "road": b64(road), "places": places}
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, mid + ".js"), "w") as f:
        f.write("// Baked by tools/bake_map.py from Terrain Tiles, ESA WorldCover 2021 and Overture Maps.\n")
        f.write("ASH.registerMap(" + json.dumps(data, ensure_ascii=False) + ");\n")
    print(f"[{mid}] roads {len(segs)}, places {len(places)}, cover {np.bincount(cover.ravel(), minlength=10)}")


if __name__ == "__main__":
    for mid in (sys.argv[1:] or PRESETS):
        bake(mid)
