"""Noise and saving helpers shared by the texture scripts."""
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
out=sys.argv[1]; N=1024
def noise(freq,seed,n=N,ny=None,fy=None):
    ny=ny or n; fy=fy or freq
    r=np.random.default_rng(seed); g=r.random((fy,freq))
    y=np.arange(ny)*fy/ny; x=np.arange(n)*freq/n
    yi=y.astype(int); xi=x.astype(int); f=lambda t:t*t*t*(t*(t*6-15)+10)
    ty=f(y-yi)[:,None]; tx=f(x-xi)[None]
    a=g[yi][:,xi]; b=g[yi][:,(xi+1)%freq]; c=g[(yi+1)%fy][:,xi]; d=g[(yi+1)%fy][:,(xi+1)%freq]
    return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty
def fbm(freq,seed,oct=7,gain=.5,n=N,ny=None,fy=None):
    s=0;a=1;t=0
    for o in range(oct):
        fr=freq*2**o
        if fr>n: break
        s=s+a*noise(fr,seed+o*17,n,ny,None if fy is None else fy*2**o); t+=a; a*=gain
    return s/t
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def nz(x): return (x-x.min())/(np.ptp(x)+1e-9)
def warp(img,amt,seed):
    dx=(fbm(6,seed)-.5)*amt; dy=(fbm(6,seed+99)-.5)*amt
    Y,X=np.mgrid[0:N,0:N]; return map_coordinates(img,[Y+dy,X+dx],order=1,mode='wrap')
def cells(k,seed):
    """tiled worley: returns f1, f2, id"""
    r=np.random.default_rng(seed); p=(np.stack(np.meshgrid(np.arange(k),np.arange(k)),-1)+r.random((k,k,2)))*(N/k)
    Y,X=np.mgrid[0:N,0:N]; cx=X*k//N; cy=Y*k//N; f1=np.full((N,N),1e9); f2=f1.copy(); idd=np.zeros((N,N),int)
    for j in(-1,0,1):
        for i in(-1,0,1):
            gx=(cx+i)%k; gy=(cy+j)%k; q=p[gy,gx]
            dx=(X-q[...,0]+N/2)%N-N/2; dy=(Y-q[...,1]+N/2)%N-N/2; d=np.hypot(dx,dy)
            m=d<f1; f2=np.where(m,f1,np.minimum(f2,d)); idd=np.where(m,gy*k+gx,idd); f1=np.where(m,d,f1)
    return f1*k/N,f2*k/N,idd
def mix(a,b,m): return a*(1-m[...,None])+b*m[...,None]
def col(*c): return np.ones((N,N,3))*np.array(c)/255.
def save(name,alb,h,rough,strength,q=86,size=N,cav=1.):
    # cavity shading into the albedo, normal from height
    hh=gaussian_filter(h,.6,mode='wrap'); c=np.clip((h-gaussian_filter(h,9,mode='wrap'))*2.2*cav,-.35,.2)
    alb=np.clip(alb*(1+c[...,None]),0,1)
    dx=(np.roll(hh,-1,1)-np.roll(hh,1,1))*strength; dy=(np.roll(hh,-1,0)-np.roll(hh,1,0))*strength
    n=np.stack([-dx,dy,np.ones_like(dx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    for suf,im in(('',alb),('_n',n*.5+.5),('_r',np.repeat(np.clip(rough,0,1)[...,None],3,-1))):
        i=Image.fromarray((np.clip(im,0,1)*255).astype('uint8'))
        s=size if suf!='_r' else size//2
        if s!=N: i=i.resize((s,s),Image.LANCZOS)
        i.save(f'{out}/{name}{suf}.jpg',quality=q if suf!='_r' else 78)
    print(name)
def cracks(k,seed,w=.02):
    f1,f2,_=cells(k,seed); return 1-ss(0,w,warp(f2-f1,60,seed+5))
def streaks(seed,f=40): return fbm(f,seed,4,fy=2)
fine=fbm(128,3,4,.7); big=fbm(3,8); mid=fbm(12,21)

