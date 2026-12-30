# Turns free 3D models (see props/LICENSES.txt) into the house's own kind of building block: corners with a colour, and pen lines along the hard edges.
#   python3 -I tools/props.py <folder holding the downloaded packs> [folder with fast_simplification] [only,these]     writes js/props.data.js
import sys, json, struct, base64, colorsys, glob, os, re
if len(sys.argv) > 2: sys.path.insert(0, os.path.abspath(sys.argv[2]))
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
def load(f, o={}):
    d = open(f, 'rb').read(); base = os.path.dirname(f)
    if d[:4] == b'glTF': n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); blob = d[28 + n:]
    else: g = json.loads(d); blob = None
    bufs = [blob if 'uri' not in b else base64.b64decode(b['uri'].split(',')[1]) if b['uri'].startswith('data:') else open(os.path.join(base, os.path.basename(b['uri'])), 'rb').read() for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t, z = T[a['componentType']]; k = N[a['type']]; st = v.get('byteStride') or z * k; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); b = bufs[v['buffer']]
        q = np.frombuffer(b, 'u1', (a['count'] - 1) * st + z * k, o); q = np.lib.stride_tricks.as_strided(q, (a['count'], z * k), (st, 1)); r = np.frombuffer(q.tobytes(), '<' + {'b': 'i1', 'B': 'u1', 'h': 'i2', 'H': 'u2', 'I': 'u4', 'f': 'f4'}[t]).reshape(a['count'], k).astype(float)
        return r / {'b': 127, 'B': 255, 'h': 32767, 'H': 65535}[t] if a.get('normalized') else r
    def pic(m):
        t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if not t: return None
        im = g['images'][g['textures'][t['index']]['source']]; key = f + str(t['index']) if 'uri' not in im else os.path.join(base, os.path.basename(im['uri']))
        if key not in pics:
            if 'uri' in im: q = Image.open(key if os.path.exists(key) else os.path.join(base, 'textures', os.path.basename(key)))
            else: import io; v = g['bufferViews'][im['bufferView']]; q = Image.open(io.BytesIO(bufs[0][v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))
            if 'faces' in o: q = q.convert('RGB').resize((int(o.get('soft', 128)),) * 2, Image.BOX)
            pics[key] = np.asarray(q.convert('RGB')).astype(float) / 255
        return pics[key]
    out = [[], [], [], []]; count = 0; keep = re.compile(o.get('keep', '')); skip = re.compile(o['skip'] if 'skip' in o else '$^')
    def quat(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    if 'pose' in o: # hold still at one moment of a movement
        an, at = o['pose'].rsplit(':', 1); an = next(a for a in g['animations'] if a['name'].split('|')[-1] == an)
        for ch in an['channels']:
            sm = an['samplers'][ch['sampler']]; t = acc(sm['input']).ravel(); v = acc(sm['output']); j = min(len(t) - 1, int(np.searchsorted(t, t[-1] * float(at)))); j = j * 3 + 1 if sm.get('interpolation') == 'CUBICSPLINE' else j
            if ch['target']['path'] in ('translation', 'rotation', 'scale'): g['nodes'][ch['target']['node']][ch['target']['path']] = list(v[j])
    for x in [x for x in o.get('bend', '').split(',') if x]: # Bone:x:y:z, more degrees about the model's own axes
        bn, *an = x.split(':'); i = next(i for i, n in enumerate(g['nodes']) if n.get('name') == bn); a = np.radians([float(q) for q in an]); R = np.eye(3)
        for ax, q in enumerate(a): c_, s_ = np.cos(q), np.sin(q); M_ = np.eye(3); u, v = (ax + 1) % 3, (ax + 2) % 3; M_[u, u] = M_[v, v] = c_; M_[u, v] = -s_; M_[v, u] = s_; R = M_ @ R
        g['nodes'][i]['_bend'] = R
    world = {}
    def walk(i, M):
        nonlocal count
        n = g['nodes'][i]; L = np.eye(4)
        if 'matrix' in n: L = np.array(n['matrix']).reshape(4, 4).T
        else:
            R = quat(n.get('rotation', [0, 0, 0, 1]))
            L[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); L[:3, 3] = n.get('translation', [0, 0, 0])
        M = M @ L
        if '_bend' in n: M = M.copy(); M[:3, :3] = n['_bend'] @ M[:3, :3]
        world[i] = M
        for k in n.get('children', []): walk(k, M)
    def solid(i):
        nonlocal count
        n = g['nodes'][i]; M = world[i]
        if 'mesh' in n and keep.search(n.get('name', '')) and not skip.search(n.get('name', '')):
            for p in g['meshes'][n['mesh']]['primitives']:
                A = p['attributes']; V = acc(A['POSITION']); Nn = acc(A['NORMAL']); ix = acc(p['indices']).astype(int).ravel() if 'indices' in p else np.arange(len(V)); m = g.get('materials', [{}])[p.get('material', 0)]; c = np.ones((len(V), 3)) * (np.array(m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3]) ** (1 / 2.2)); im = pic(m)
                if 'JOINTS_0' in A and ('pose' in o or 'bend' in o):
                    sk = g['skins'][n['skin']]; ib = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); J = np.array([world[j] @ ib[q] for q, j in enumerate(sk['joints'])]); w_ = acc(A['WEIGHTS_0']); w_ /= w_.sum(1)[:, None]; B_ = np.einsum('vk,vkij->vij', w_, J[acc(A['JOINTS_0']).astype(int)]); V = np.einsum('vij,vj->vi', B_, np.c_[V, np.ones(len(V))])[:, :3]; Nn = np.einsum('vij,vj->vi', B_[:, :3, :3], Nn); M = np.eye(4)
                if im is not None: uv = acc(A['TEXCOORD_0']); h, w = im.shape[:2]; c = im[np.clip(((uv[:, 1] % 1.00001) * h).astype(int), 0, h - 1), np.clip(((uv[:, 0] % 1.00001) * w).astype(int), 0, w - 1)] * c
                out[0].append((M @ np.c_[V, np.ones(len(V))].T).T[:, :3]); q = (np.linalg.inv(M[:3, :3]).T @ Nn.T).T; out[1].append(q / np.maximum(1e-9, np.linalg.norm(q, axis=1))[:, None]); out[2].append(c); out[3].append(ix.reshape(-1, 3) + count); count += len(V)
    for i in g['scenes'][g.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    for i in world: solid(i)
    return [np.concatenate(x) for x in out]
def carve(V, C, F, o): # a scanned or sculpted thing with far too many faces, cut down to a few flat colours and as many faces as asked
    import fast_simplification as fs
    size = (V.max(0) - V.min(0)).max(); _, first, inv = np.unique(np.round(V / size * 20000).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); W = V[first]; G = inv[F]; ok = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 2] != G[:, 0]); G = G[ok]; fc = C[F[ok]].mean(1); mid = W[G].mean(1)
    k = int(o.get('cols', 4)); rng = np.random.default_rng(3); X = fc * [1, 1.2, .8]; K = [X[0]]
    for _ in range(k - 1): d = np.min([((X - c) ** 2).sum(1) for c in K], 0); K.append(X[rng.choice(len(X), p=d / d.sum())] if d.sum() > 1e-9 else X[0])
    K = np.array(K)
    for _ in range(12): lab = np.argmin(((X[:, None] - K) ** 2).sum(2), 1); K = np.array([X[lab == j].mean(0) if (lab == j).any() else K[j] for j in range(k)])
    n = int(o['faces']); W2, G2 = W.astype('f4'), G.astype('u4')
    for agg in range(int(o.get('agg', 5)), 11): # gently at first, so thin legs and handles last as long as they can
        if len(G2) <= n * 1.1: break
        W2, G2 = fs.simplify(W2, G2, 1 - n / len(G2), agg=agg); W2, G2 = np.ascontiguousarray(W2, 'f4'), np.ascontiguousarray(G2, 'u4')
    W2 = np.asarray(W2, float); G2 = np.asarray(G2, int)
    a, b, c = W2[G2[:, 0]], W2[G2[:, 1]], W2[G2[:, 2]]; fn = np.cross(b - a, c - a); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-12; G2, fn, ar = G2[ok], fn[ok] / ar[ok][:, None], ar[ok]; m2 = W2[G2].mean(1); lab2 = np.zeros(len(G2), int)
    for i in range(0, len(m2), 200): d = ((m2[i:i + 200, None] - mid[None]) ** 2).sum(2); nn = np.argpartition(d, min(6, len(mid) - 1), 1)[:, :6]; lab2[i:i + 200] = [np.bincount(lab[r], minlength=k).argmax() for r in nn]
    adj = {}
    for i, t in enumerate(G2):
        for j in range(3): adj.setdefault((min(t[j], t[j - 1]), max(t[j], t[j - 1])), []).append(i)
    nb = [[] for _ in G2]
    for x in adj.values():
        if len(x) == 2: nb[x[0]].append(x[1]); nb[x[1]].append(x[0])
    for _ in range(int(o.get('even', 2))): lab2 = np.array([np.bincount([lab2[i], *lab2[nb[i]]], [1.1] + [1] * len(nb[i]), minlength=k).argmax() if nb[i] else lab2[i] for i in range(len(G2))])
    K = K / [1, 1.2, .8]; up = float(o.get('bright', 1)); sat = float(o.get('sat', 1.15)); g_ = K.mean(1)[:, None]; K = np.clip((g_ + (K - g_) * sat) * up, 0, 1)
    # corners are shared, and shaded round, only where the faces bend gently and are the same colour
    cr = np.cos(np.radians(float(o.get('crease', 50)))); at = {}; Vo, No, Co, Fo = [], [], [], np.zeros_like(G2)
    for i, t in enumerate(G2):
        for j in range(3): at.setdefault(t[j], []).append((i, j))
    for v, L in at.items():
        done = []
        for i, j in L:
            q = [x for x, _ in L if lab2[x] == lab2[i] and fn[x] @ fn[i] > cr]; n_ = (fn[q] * ar[q][:, None]).sum(0); n_ /= np.linalg.norm(n_) + 1e-12; h = next((h for h, l, m in done if l == lab2[i] and m @ n_ > .9), None)
            if h is None: h = len(Vo); Vo.append(W2[v]); No.append(n_); Co.append(K[lab2[i]]); done.append((h, lab2[i], n_))
            Fo[i, j] = h
    return np.array(Vo), np.array(No), np.array(Co), Fo
lib = {}; total = 0; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
if only: lib = json.loads(open(here + '/js/props.data.js').read().split('export default ')[1].rstrip(';\n'))
for line in LIST:
    if not line.strip() or line[0] == '#': continue
    name, path, *opts = line.split(); o = dict(x.split('=') for x in opts)
    if only and name not in only: continue
    f = glob.glob(os.path.join(src, path), recursive=True)
    if not f: print('missing', name, path); continue
    V, Nn, C, F = load(sorted(f)[0], o); V, Nn, C, F = carve(V, C, F, o) if 'faces' in o else (V, Nn, C, F); mp = dict(x.split(':') for x in o.get('as', '').split(',') if x)
    if 'cut' in o: # only what's above and in front of here, and everything above there, as parts of the whole
        q = [float(x) for x in o['cut'].split(':')]; m_ = V[F].mean(1); l_, h_ = V.min(0), V.max(0); F = F[(m_[:, 1] > l_[1] + (h_[1] - l_[1]) * q[0]) & (m_[:, 2] > l_[2] + (h_[2] - l_[2]) * q[1]) | (m_[:, 1] > l_[1] + (h_[1] - l_[1]) * q[2])]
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
    raw = struct.pack('<HHHB', len(V), len(F), len(ed), len(pl)) + Q.astype('<i2').tobytes() + np.round(Nn * 127).astype('i1').tobytes() + fc.astype('u1').tobytes() + F.astype('<u2').tobytes() + np.array(ed, '<u2').reshape(-1, 2).tobytes()
    lib[name] = [[round(float(x), 3) for x in size], pl, base64.b64encode(raw).decode()]; total += len(raw); print(f'{name:14} {len(F):5} faces {len(ed):4} lines {size.round(2)} ' + ' '.join(sorted({k + ':' + r for k, r in zip(kinds, roles)})))
open(here + '/js/props.data.js', 'w').write('// made by tools/props.py from the models listed in props/LICENSES.txt\nexport default ' + json.dumps(lib, separators=(',', ':')) + ';\n'); print(len(lib), 'models', total // 1024, 'KB')
