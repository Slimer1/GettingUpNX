"""Bake a country overview for Ashland's country map (web/maps/country_<id>.js).

The country is split into 2 km cells; 4 x 4 cells make one 8 km region, the size of a playable map. For each cell
this keeps the mean elevation and how much of it is built up, water, woodland, farmland, wetland and bare ground.
The game builds a detailed region map from these when a region is first entered (or uses a baked city preset).

Sources, all open data:
  - Elevation: Mapzen/AWS Terrain Tiles (terrarium PNG), s3.amazonaws.com/elevation-tiles-prod
  - Land cover: ESA WorldCover 10 m 2021 (CC BY 4.0), read from its overviews at about 200 m

Usage:  python3 bake_country.py gb
"""
import base64, io, json, math, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling

CELL_KM = 2.0
SUB = 10  # land cover samples per cell side (200 m)
OUT = os.path.join(os.path.dirname(__file__), "..", "web", "maps")

COUNTRIES = {
    "gb": {
        "name": "Great Britain", "box": (-8.3, 49.85, 2.0, 58.75),  # W S E N
        "blurb": "From the drowned south coast to the empty Highlands, an island of ruins.",
        # name, lat, lon, size (1 village .. 5 capital)
        "cities": [
            ("London", 51.5072, -0.1276, 5), ("Birmingham", 52.4862, -1.8904, 4), ("Manchester", 53.4808, -2.2426, 4),
            ("Glasgow", 55.8642, -4.2518, 4), ("Liverpool", 53.4084, -2.9916, 4), ("Leeds", 53.8008, -1.5491, 4),
            ("Edinburgh", 55.9533, -3.1883, 4), ("Bristol", 51.4545, -2.5879, 3), ("Sheffield", 53.3811, -1.4701, 3),
            ("Newcastle", 54.9783, -1.6178, 3), ("Cardiff", 51.4816, -3.1791, 3), ("Nottingham", 52.9548, -1.1581, 3),
            ("Leicester", 52.6369, -1.1398, 3), ("Southampton", 50.9097, -1.4044, 3), ("Portsmouth", 50.8198, -1.0880, 3),
            ("Plymouth", 50.3755, -4.1427, 3), ("Hull", 53.7676, -0.3274, 3), ("Aberdeen", 57.1497, -2.0943, 3),
            ("Coventry", 52.4068, -1.5197, 3), ("Stoke", 53.0027, -2.1794, 2), ("Swansea", 51.6214, -3.9436, 2),
            ("Dundee", 56.4620, -2.9707, 2), ("Norwich", 52.6309, 1.2974, 2), ("Oxford", 51.7520, -1.2577, 2),
            ("Cambridge", 52.2053, 0.1218, 2), ("York", 53.9600, -1.0873, 2), ("Exeter", 50.7184, -3.5339, 2),
            ("Brighton", 50.8225, -0.1372, 2), ("Inverness", 57.4778, -4.2247, 2), ("Carlisle", 54.8925, -2.9329, 2),
            ("Ipswich", 52.0567, 1.1482, 2), ("Gloucester", 51.8642, -2.2382, 2), ("Lincoln", 53.2307, -0.5406, 2),
            ("Middlesbrough", 54.5742, -1.2350, 2), ("Bournemouth", 50.7192, -1.8808, 2), ("Reading", 51.4543, -0.9781, 2),
            ("Perth", 56.3950, -3.4308, 1), ("Stirling", 56.1165, -3.9369, 1), ("Aberystwyth", 52.4153, -4.0829, 1),
            ("Fort William", 56.8198, -5.1052, 1), ("Penzance", 50.1188, -5.5376, 1), ("Dover", 51.1279, 1.3134, 1),
            ("Kendal", 54.3280, -2.7463, 1), ("Lancaster", 54.0466, -2.8007, 1), ("Shrewsbury", 52.7073, -2.7553, 1),
            ("Bangor", 53.2274, -4.1293, 1), ("Wick", 58.4389, -3.0937, 1), ("Ullapool", 57.8953, -5.1605, 1),
        ],
    },
}


def b64(a):
    return base64.b64encode(np.asarray(a, dtype=np.uint8).tobytes()).decode()


def rle(a):
    a = np.asarray(a, dtype=np.uint8).ravel()
    out = bytearray(); i = 0; n = len(a)
    while i < n:
        v = a[i]; k = 1
        while k < 255 and i + k < n and a[i + k] == v:
            k += 1
        out += bytes((k, v)); i += k
    return base64.b64encode(bytes(out)).decode()


def _tile_xy(lat, lon, z):
    n = 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def elevation(lats, lons, z=8):
    """Elevation in metres at each (lat, lon) point (2-D arrays)."""
    fx, fy = _tile_xy(lats, lons, z) if False else (None, None)
    n = 2 ** z
    fx = (lons + 180) / 360 * n
    fy = (1 - np.arcsinh(np.tan(np.radians(lats))) / np.pi) / 2 * n
    want = sorted({(int(x), int(y)) for x, y in zip(fx.ravel()[::7], fy.ravel()[::7])} | {(int(fx.min()), int(fy.min())), (int(fx.max()), int(fy.max()))})
    want = [(x, y) for x in range(int(fx.min()), int(fx.max()) + 1) for y in range(int(fy.min()), int(fy.max()) + 1)]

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

    tiles = {}
    with ThreadPoolExecutor(8) as ex:
        for t, a in ex.map(get, want):
            tiles[t] = a
    out = np.zeros(lats.shape)
    tx, ty = fx.astype(int), fy.astype(int)
    px = np.clip(((fx % 1) * 256).astype(int), 0, 255); py = np.clip(((fy % 1) * 256).astype(int), 0, 255)
    for (x, y), a in tiles.items():
        m = (tx == x) & (ty == y)
        out[m] = a[py[m], px[m]]
    return out


def landcover(lats, lons):
    """WorldCover class at each point; 0 where there is no tile (open sea)."""
    out = np.zeros(lats.shape, dtype=np.uint8)
    S, N = lats.min(), lats.max(); W, E = lons.min(), lons.max()
    for la in range(int(math.floor(S / 3) * 3), int(math.floor(N / 3) * 3) + 1, 3):
        for lo in range(int(math.floor(W / 3) * 3), int(math.floor(E / 3) * 3) + 1, 3):
            m = (lats >= la) & (lats < la + 3) & (lons >= lo) & (lons < lo + 3)
            if not m.any():
                continue
            name = f"{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}"
            url = f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{name}_Map.tif"
            px = 1800
            try:
                with rasterio.open(url) as ds:
                    a = ds.read(1, out_shape=(px, px), resampling=Resampling.nearest)
            except Exception as e:  # no tile: all sea
                print("  no tile", name, type(e).__name__)
                continue
            r = np.clip(((la + 3 - lats[m]) / 3 * px).astype(int), 0, px - 1)
            c = np.clip(((lons[m] - lo) / 3 * px).astype(int), 0, px - 1)
            out[m] = a[r, c]
            print("  read", name)
    return out


def bake(cid):
    C = COUNTRIES[cid]
    W, S, E, N = C["box"]
    latm = (S + N) / 2
    kx = 111.32 * math.cos(math.radians(latm))  # km per degree of longitude
    w = int((E - W) * kx / CELL_KM) // 4 * 4
    h = int((N - S) * 111.32 / CELL_KM) // 4 * 4
    print(cid, w, "x", h, "cells")
    # sample points: SUB x SUB per cell
    jj, ii = np.mgrid[0:h * SUB, 0:w * SUB]
    lats = N - (jj + 0.5) / SUB * CELL_KM / 111.32
    lons = W + (ii + 0.5) / SUB * CELL_KM / kx
    wc = landcover(lats, lons)
    cj, ci = np.mgrid[0:h, 0:w]
    clat = N - (cj + 0.5) * CELL_KM / 111.32
    clon = W + (ci + 0.5) * CELL_KM / kx
    el = elevation(clat, clon)
    blocks = wc.reshape(h, SUB, w, SUB).transpose(0, 2, 1, 3).reshape(h, w, SUB * SUB)
    frac = lambda *cs: np.isin(blocks, cs).mean(axis=2)
    water = np.maximum(frac(80), frac(0) * (el <= 2))
    land = {
        "built": frac(50), "water": water, "tree": frac(10), "crop": frac(40), "wet": frac(90, 95, 100), "bare": frac(60, 70),
    }
    e = np.clip(el, 0, None)
    emax = float(e.max())
    elev = np.round(np.sqrt(e / emax) * 255)  # square root so lowlands keep their shape
    cities = []
    for name, la, lo, size in C["cities"]:
        x = (lo - W) * kx / CELL_KM; y = (N - la) * 111.32 / CELL_KM
        if 0 <= x < w and 0 <= y < h:
            cities.append({"name": name, "x": round(x, 2), "y": round(y, 2), "size": size, "lat": la, "lon": lo})
    rec = {"id": cid, "name": C["name"], "blurb": C["blurb"], "w": w, "h": h, "cellKm": CELL_KM, "box": C["box"], "kx": kx,
           "emax": round(emax, 1), "elev": rle(elev), "cities": cities}
    for k, a in land.items():
        rec[k] = rle(np.round(a * 255))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"country_{cid}.js")
    with open(path, "w") as f:
        f.write("// Baked by tools/bake_country.py from Terrain Tiles and ESA WorldCover 2021.\n")
        f.write("ASH.registerCountry(" + json.dumps(rec, separators=(",", ":")) + ");\n")
    print("wrote", path, os.path.getsize(path) // 1024, "KB; land cells", int((water < 0.5).sum()))


if __name__ == "__main__":
    for cid in sys.argv[1:] or list(COUNTRIES):
        bake(cid)
