# Turns free 3D models (see props/LICENSES.txt) into the house's own kind of building block: corners with a colour, and pen lines along the hard edges.
#   python3 -I tools/props.py <folder holding the downloaded packs>      writes js/props.data.js
import sys, json, struct, base64, colorsys, glob, os, re
import numpy as np
from PIL import Image
src, here = os.path.abspath(sys.argv[1]), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = open(here + '/props/list.txt').read().splitlines()
ROLE = {'raw': 0, 'W': 1, 'I': 2, 'B': 3, 'L': 4, 'a': 5, 'b': 6, 'glow': 7, 'S': 8}  # wood, iron, brass, leaf, first cloth, second cloth, lamplight, stone
def cls(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r, g, b); h *= 360
    if v < .2: return 'black'
    if s < .17: return 'white' if v > .72 else 'grey'
    if s < .3 and 180 < h < 280: return 'grey' if v < .8 else 'white'
    if h < 14 or h > 335: return 'pink' if s < .5 and v > .7 else 'brown' if v < .6 else 'red'
    if h < 38: return 'tan' if s < .42 and v > .6 else 'orange' if s > .68 and v > .78 else 'brown'
    if h < 65: return 'tan' if s < .35 else 'yellow'
    return 'green' if h < 160 else 'teal' if h < 185 else 'blue' if h < 260 else 'purple'
T = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; pics = {}
def load(f):
    d = open(f, 'rb').read(); base = os.path.dirname(f)
    if d[:4] == b'glTF': n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); blob = d[28 + n:]
    else: g = json.loads(d); blob = None
    bufs = [blob if 'uri' not in b else base64.b64decode(b['uri'].split(',')[1]) if b['uri'].startswith('data:') else open(os.path.join(base, os.path.basename(b['uri'])), 'rb').read() for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t, z = T[a['componentType']]; k = N[a['type']]; st = v.get('byteStride') or z * k; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); b = bufs[v['buffer']]
        return np.array([struct.unpack_from('<' + t * k, b, o + j * st) for j in range(a['count'])], float)
    def pic(m):
        t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if not t: return None
        im = g['images'][g['textures'][t['index']]['source']]; key = f + str(t['index']) if 'uri' not in im else os.path.join(base, os.path.basename(im['uri']))
        if key not in pics:
            if 'uri' in im: q = Image.open(key)
            else: import io; v = g['bufferViews'][im['bufferView']]; q = Image.open(io.BytesIO(bufs[0][v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))
            pics[key] = np.asarray(q.convert('RGB')).astype(float) / 255
        return pics[key]
    out = [[], [], [], []]; count = 0
    def walk(i, M):
        nonlocal count
        n = g['nodes'][i]; L = np.eye(4)
        if 'matrix' in n: L = np.array(n['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = n.get('rotation', [0, 0, 0, 1]); R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            L[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); L[:3, 3] = n.get('translation', [0, 0, 0])
        M = M @ L
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']:
                A = p['attributes']; V = acc(A['POSITION']); Nn = acc(A['NORMAL']); ix = acc(p['indices']).astype(int).ravel() if 'indices' in p else np.arange(len(V)); m = g.get('materials', [{}])[p.get('material', 0)]; c = np.ones((len(V), 3)) * (np.array(m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3]) ** (1 / 2.2)); im = pic(m)
                if im is not None: uv = acc(A['TEXCOORD_0']); h, w = im.shape[:2]; c = im[np.clip(((uv[:, 1] % 1.00001) * h).astype(int), 0, h - 1), np.clip(((uv[:, 0] % 1.00001) * w).astype(int), 0, w - 1)] * c
                out[0].append((M @ np.c_[V, np.ones(len(V))].T).T[:, :3]); q = (np.linalg.inv(M[:3, :3]).T @ Nn.T).T; out[1].append(q / np.maximum(1e-9, np.linalg.norm(q, axis=1))[:, None]); out[2].append(c); out[3].append(ix.reshape(-1, 3) + count); count += len(V)
        for k in n.get('children', []): walk(k, M)
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    return [np.concatenate(x) for x in out]
lib = {}; total = 0
for line in LIST:
    if not line.strip() or line[0] == '#': continue
    name, path, *opts = line.split(); o = dict(x.split('=') for x in opts); f = glob.glob(os.path.join(src, path), recursive=True)
    if not f: print('missing', name, path); continue
    V, Nn, C, F = load(sorted(f)[0]); mp = dict(x.split(':') for x in o.get('as', '').split(',') if x)
    if 'turn' in o: a = float(o['turn']) * np.pi / 2; R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); V = V @ R.T; Nn = Nn @ R.T
    if 'drop' in o: # leave out faces of these colours
        kl = [cls(*C[t].mean(0)) for t in F]; F = F[[k not in o['drop'].split(',') for k in kl]]
    used = np.unique(F); re_ = np.zeros(len(V), int); re_[used] = np.arange(len(used)); V, Nn, C, F = V[used], Nn[used], C[used], re_[F]
    lo, hi = V.min(0), V.max(0); size = hi - lo; Q = np.round((V - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) / np.maximum(size, 1e-6) * 30000).astype(int)
    fc = np.zeros(len(V), int); pal = {}; pl = []; lum = {}; face = {}
    kinds = [cls(*c) for c in C]; dfl = {'brown': 'W', 'blue': 'a', 'orange': 'W' if o.get('ow') else 'raw'}
    roles = [mp.get(k, mp.get('*', dfl.get(k, 'raw'))) for k in kinds]
    for r in set(roles): lum[r] = np.median([C[i].max() for i in range(len(C)) if roles[i] == r])
    for i in range(len(V)):
        r = roles[i]
        if r in ('raw',): key = (0, *[int(round(x * 31)) for x in C[i]]); val = [0] + [round(float(x), 3) for x in C[i]]
        else: s = round(float(np.clip(C[i].max() / lum[r], .55, 1.4)) * 12) / 12; key = (ROLE[r], s); val = [ROLE[r], round(s, 3)]
        if key not in pal: pal[key] = len(pl); pl.append(val)
        fc[i] = pal[key]
    assert len(pl) < 256, name
    # hard edges: where two faces meet at more than the given angle, or one stands alone
    key = [tuple(q) for q in np.round(V / size.max() * 2000).astype(int)]; E = {}
    for t in F:
        n = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]]); l = np.linalg.norm(n)
        if l < 1e-10: continue
        for a, b in ((0, 1), (1, 2), (2, 0)):
            ka, kb = key[t[a]], key[t[b]]
            if ka != kb: E.setdefault((min(ka, kb), max(ka, kb)), []).append((n / l, t[a], t[b]))
    cut = np.cos(np.radians(float(o.get('edge', 38)))); ed = [(x[0][1], x[0][2]) for x in E.values() if len(x) == 1 or min(abs(np.dot(x[0][0], y[0])) for y in x[1:]) < cut]
    if o.get('edge') == '0': ed = []
    raw = struct.pack('<HHHB', len(V), len(F), len(ed), len(pl)) + Q.astype('<i2').tobytes() + np.round(Nn * 127).astype('i1').tobytes() + fc.astype('u1').tobytes() + F.astype('<u2').tobytes() + np.array(ed, '<u2').tobytes()
    lib[name] = [[round(float(x), 3) for x in size], pl, base64.b64encode(raw).decode()]; total += len(raw); print(f'{name:14} {len(F):5} faces {len(ed):4} lines {size.round(2)} ' + ' '.join(sorted({k + ':' + r for k, r in zip(kinds, roles)})))
open(here + '/js/props.data.js', 'w').write('// made by tools/props.py from the models listed in props/LICENSES.txt\nexport default ' + json.dumps(lib, separators=(',', ':')) + ';\n'); print(len(lib), 'models', total // 1024, 'KB')
