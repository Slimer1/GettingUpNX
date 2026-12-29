"""Tileable noise: R broad patches, G fine grain, B cells, A streaks."""
import numpy as np, sys
from PIL import Image
N = 256; r = np.random.default_rng(4)
def fbm(p, lo=1):
    f = np.fft.fftfreq(N)*N; k = np.hypot(*np.meshgrid(f, f)); k[0,0] = 1e9
    a = np.where(k < lo, 0, k**-p)*np.exp(2j*np.pi*r.random((N,N))); x = np.fft.ifft2(a).real
    x = np.argsort(np.argsort(x.ravel())).reshape(N,N)/(N*N); return x
def cells(n):
    pts = r.random((n,2))*N; y, x = np.mgrid[0:N,0:N]; d = np.full((2,N,N), 1e9)
    for px, py in pts:
        dx = np.abs(x-px); dx = np.minimum(dx, N-dx); dy = np.abs(y-py); dy = np.minimum(dy, N-dy); e = np.hypot(dx,dy)
        d[1] = np.minimum(d[1], np.maximum(d[0], e)); d[0] = np.minimum(d[0], e)
    c = d[1]-d[0]; return np.clip(c/c.max()*1.6, 0, 1)
im = np.stack([fbm(1.9), fbm(1.0, 8), cells(90), fbm(1.4, 3)], -1)
Image.fromarray((im*255).astype('uint8'), 'RGBA').save(sys.argv[1])
