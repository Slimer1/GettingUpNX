"""Bakes every texture of the game from noise. Usage: python3 bake_textures.py <outdir>"""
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

# --- ground: packed sand with stones
f1,f2,i=cells(38,4); stone=(1-ss(.2,.33,f1))*(np.random.default_rng(1).random(38*38)[i]>.72)
f1b,_,ib=cells(90,41); peb=(1-ss(.2,.34,f1b))*(np.random.default_rng(2).random(8100)[ib]>.6)
h=fbm(6,31)*.5+fine*.25+stone*.4+peb*.16
a=mix(col(172,142,106),col(138,110,80),ss(.35,.65,fbm(5,55))); a=a*(.8+.42*fine[...,None])
a=mix(a,col(128,116,101)*(.7+.6*np.random.default_rng(3).random(1444)[i])[...,None],stone); a=mix(a,col(158,142,120)*(.6+.6*np.random.default_rng(4).random(8100)[ib])[...,None],peb*.8)
save('sand',a,h,.93-.15*stone,5)
# --- asphalt
f1,_,i=cells(120,14); ag=(1-ss(.25,.6,f1))*np.random.default_rng(3).random(14400)[i]; cr=np.maximum(cracks(5,15,.03),cracks(9,18,.02)*(mid>.55))
h=ag*.35+fine*.25-cr*.8+big*.3; a=col(92,89,86)*(.72+.5*ag+.25*fine)[...,None]; dust=ss(.42,.72,fbm(4,77)); a=mix(a,col(140,117,90)*(.8+.4*fine)[...,None],dust*.6)
a=a*(1-.65*cr)[...,None]; oil=ss(.68,.8,fbm(4,60)); a=a*(1-.45*oil)[...,None]; save('asphalt',a,h,.9-.35*oil,4)
# --- concrete
pit=1-ss(.05,.16,cells(44,24)[0]); pit*=(fbm(7,29)>.52); cr=cracks(3,25,.012)
h=fbm(8,22)*.35+fine*.18-pit*.5-cr*.6; st=streaks(9); a=mix(col(151,146,137),col(118,113,105),ss(.35,.7,fbm(5,23))); a=a*(.82+.3*fine)[...,None]
a=mix(a,col(78,70,60),ss(.52,.8,st)*.55); a=a*(1-.55*cr-.3*pit)[...,None]; save('concrete',a,h,.86+.1*fine,4)
# --- brick, then plaster falling off it
def bricks(cols,rows):
    Y,X=np.mgrid[0:N,0:N]; Xw=X+(fbm(10,2)-.5)*9; Yw=Y+(fbm(10,7)-.5)*9
    r=np.floor(Yw*rows/N).astype(int); u=Xw*cols/N+(r%2)*.5; c=np.floor(u).astype(int); fu=u-c; fv=Yw*rows/N-r
    asp=(N/cols)/(N/rows); ex=np.minimum(fu,1-fu)*asp; ey=np.minimum(fv,1-fv); e=np.minimum(ex,ey); return ss(.05,.14,e),(r%rows)*cols+c%cols
bm,bi=bricks(8,24); rb=np.random.default_rng(6).random(8*24)[bi]
bh=bm*(.75+.15*rb)+fine*.18; ba=mix(col(150,140,125)*(.7+.4*fine)[...,None],mix(col(146,82,58),col(108,58,43),rb)*(.75+.45*fine)[...,None],bm)
save('brick',ba,bh,.9*np.ones((N,N)),4)
m=fbm(4,33,8,.55); peel=ss(.555,.575,m); rim=np.exp(-((m-.55)/.012)**2)
ph=.95+fbm(9,37)*.18+fine*.07-cracks(4,39,.01)*.25; h=ph*(1-peel)+peel*(bh*.55)
st=streaks(43); pa=mix(col(196,170,132),col(168,140,104),ss(.35,.7,fbm(4,38))); pa=pa*(.86+.24*fine)[...,None]; pa=mix(pa,col(108,86,64),ss(.5,.78,st)*.5)
pa=pa*(1-.4*cracks(4,39,.01))[...,None]; pa=mix(pa,col(204,192,172),rim*.7); a=mix(pa,ba*.85,peel); save('plaster',a,h,.92-.05*fine,6)
# --- sound plaster for the big walls, and a storey of distant windows
m2=fbm(3,233,8,.55); pl2=ss(.655,.67,m2); pb=mix(col(196,172,138),col(160,136,104),ss(.3,.75,fbm(3,238)))*(.88+.2*fine)[...,None]; pb=mix(pb,col(112,92,70),ss(.5,.8,streaks(243))*.42); pb=pb*(1-.3*cracks(3,239,.007))[...,None]
save('render',mix(pb,ba*.8,pl2),(.95+fbm(9,237)*.15+fine*.07-cracks(3,239,.007)*.2)*(1-pl2)+pl2*bh*.55,.92-.05*fine,5)
Y,X=np.mgrid[0:N,0:N]; u4=(X*4/N)%1; v4=(Y*4/N)%1; wi=((abs(u4-.5)<.19)&(abs(v4-.45)<.24)); fr=((abs(u4-.5)<.225)&(abs(v4-.45)<.275))&~wi; wr=np.random.default_rng(12).random((4,4))[(Y*4//N),(X*4//N)]
fa=mix(pb,col(26,26,30)*(.6+.9*wr)[...,None],wi*1.); fa=mix(fa,col(150,136,112),fr*.8); fa=mix(fa,fa*.6,((v4>.95)|(v4<.01))*1.); save('far',fa,wi*-.6+fr*.2+fine*.05,.9-.5*wi,3,size=512)
# --- painted steel, neutral, tinted per object; alpha idea: rust in colour
r=fbm(5,51,8,.6); rust=ss(.57,.63,r+.12*(streaks(52)-.5)); scr=ss(.78,.9,noise(300,53,fy=8))*.4+ss(.8,.9,noise(9,54,fy=400))*.4
h=.6+fine*.05-rust*.12*(.5+fine)-scr*.05; a=col(205,205,205)*(.86+.18*fbm(6,56))[...,None]; a=mix(a,mix(col(128,66,32),col(66,38,26),ss(.35,.65,fine)),rust); a=a*(1-.25*scr)[...,None]
a=mix(a,col(120,98,74),ss(.55,.85,streaks(57))*.35); save('metal',a,h,.5+.4*rust+.1*fine,4)
# --- wood planks (grain runs along v)
Y,X=np.mgrid[0:N,0:N]; pl=X*8//N; fx=(X*8/N)%1; gap=1-ss(.0,.035,np.minimum(fx,1-fx)); off=np.random.default_rng(8).random(8)[pl]
g=map_coordinates(noise(256,61,fy=4),[(Y+off*700)%N,(X+22*fbm(3,62,3,fy=4)*3)%N],order=1,mode='wrap'); g2=noise(64,63,fy=2)
h=g*.35+g2*.2-gap*1.2+fine*.08; a=mix(col(150,116,78),col(92,66,42),g*.7+g2*.3)*(.72+.45*off)[...,None]; a=a*(1-.75*gap)[...,None]; a=mix(a,col(128,120,108),ss(.4,.7,big)*.35); save('wood',a,h,.82+.1*fine,5)
# --- cloth: sandbags, uniforms (neutral)
wv=(np.sin(X*2*np.pi*128/N)*np.sign(np.sin(Y*2*np.pi*64/N))+np.sin(Y*2*np.pi*128/N))*.25+.5
h=wv*.4+fbm(5,71,5)*1.1; a=col(214,214,214)*(.74+.2*wv+.18*fbm(9,72))[...,None]; save('cloth',a,h,.94*np.ones((N,N)),2.4,size=512)
# --- gun finish: fine grain + scratches + smudges, near white so the part colour shows
sc=np.zeros((N,N)); im=Image.new('L',(N,N)); d=ImageDraw.Draw(im); R=np.random.default_rng(80)
for _ in range(420):
    x,y=R.random(2)*N; an=R.normal(.2,.7); l=R.exponential(38); d.line([x,y,x+np.cos(an)*l,y+np.sin(an)*l],fill=int(R.integers(40,190)),width=1)
sc=np.asarray(im)/255.; sm=ss(.45,.75,fbm(5,83)); gr=noise(512,84)
h=gr*.22-sc*.15; a=col(224,224,226)*(.86+.1*gr+.1*sm)[...,None]; a=np.clip(a+sc[...,None]*.35,0,1); save('gun',a,h,.62+.22*sm+.12*gr-.22*sc,1.3,cav=.3)
# --- walnut for the rifle furniture (grain along u)
g=map_coordinates(noise(6,91,fy=200),[(Y+90*fbm(3,92,3))%N,X],order=1,mode='wrap'); g3=noise(12,93,fy=512)
a=mix(col(132,76,38),col(70,36,18),g*.75+g3*.25); a=a*(.85+.25*fbm(7,94))[...,None]; a=np.clip(a+sc[...,None]*.1,0,1); save('walnut',a,g*.2+g3*.2-sc*.2,.42+.25*g3+.1*sm,1.5,size=512)

# --- sky, equirectangular upper half; sun at u=.5
W,H=4096,1024
def big_fbm(fx,fy,seed,o=8,g=.52): return fbm(fx,seed,o,g,W,H,fy)
v=(1-(np.arange(H)+.5)/H)[:,None]; u=((np.arange(W)+.5)/W)[None]; el=v*np.pi/2; az=(u-.5)*2*np.pi; SE=np.radians(17)
cosd=np.sin(el)*np.sin(SE)+np.cos(el)*np.cos(SE)*np.cos(az); C=lambda *c:np.array(c)/255.
up=v[...,None]**.55; sky=(C(232,176,122)*(1-up)+C(74,104,142)*up)*np.ones((H,W,3))
g1=np.clip(cosd,0,1); sky=sky+C(255,170,90)*(g1**7*.38)[...,None]+C(255,215,160)*(g1**60*.5)[...,None]
# clouds: project onto a plane so they flatten toward the horizon
def cloud(seed,scale,ofs):
    r=1/np.maximum(np.sin(el)+.12,.05); px=(np.sin(az)*np.cos(el)*r*scale+ofs)%1; py=(np.cos(az)*np.cos(el)*r*scale+ofs)%1
    base=fbm(5,seed,9,.55); return map_coordinates(base,[(py*N),(px*N)],order=1,mode='wrap')
c=cloud(101,.16,.3); c2=cloud(131,.33,.7); d=ss(.47,.68,c*.7+c2*.3); s2=np.roll(np.roll(c,int(0)),0)
lit=ss(.72,.45,c)  # thin edges glow, cores shade
cl=C(118,104,108)*(1-lit[...,None])+C(255,214,170)*lit[...,None]; cl=cl+C(255,150,70)*(g1**5*.55*lit)[...,None]
fade=ss(.0,.16,v*np.ones_like(d)); sky=sky*(1-(d*fade*.86)[...,None])+cl*(d*fade*.86)[...,None]
haze=np.exp(-v/.05)[...,None]*.75; sky=sky*(1-haze)+(C(226,172,124)+C(60,30,5)*(g1**4)[...,None])*haze
sky=np.clip(sky+(np.random.default_rng(1).random((H,W,1))-.5)/160,0,1); Image.fromarray((sky*255).astype('uint8')).save(f'{out}/sky.jpg',quality=88); print('sky')

# --- sprites (RGBA webp)
def sprite(name,rgb,al,s=256): Image.fromarray((np.clip(np.dstack([rgb*np.ones(al.shape+(3,)) if np.ndim(rgb)==1 else rgb,al]),0,1)*255).astype('uint8')).resize((s,s),Image.LANCZOS).save(f'{out}/{name}.webp',quality=88)
Y,X=(np.mgrid[0:N,0:N]/N-.5)*2; R_=np.hypot(X,Y); A_=np.arctan2(Y,X); f=fbm(4,201,8,.58)
body=np.clip(1-R_-(f-.5)*1.7,0,1); al=ss(.05,.6,body)*ss(1,.8,R_); sh=np.clip(.62+.5*(fbm(6,211)-.5)*2-.25*Y,0,1); sprite('smoke',np.dstack([sh]*3),al)
fl=np.clip(1-R_*1.05-(f-.5)*1.5,0,1); sprite('fire',np.dstack([np.clip(fl*4,0,1),np.clip(fl*2.1-.1,0,1),np.clip(fl*1.3-.35,0,1)]),ss(.02,.4,fl)*ss(1,.85,R_))
star=np.zeros((N,N))
for k,(an,l) in enumerate([(0.2,1),(1.3,.75),(2.35,.95),(3.4,.8),(4.35,1),(5.35,.7)]):
    dd=np.abs((A_-an+np.pi)%(2*np.pi)-np.pi); star=np.maximum(star,np.exp(-(dd/(.10+.12*(1-np.clip(R_/l,0,1))))**2)*np.clip(1-R_/l,0,1)**.8)
fl=np.clip(star*1.25+np.exp(-(R_/.26)**2)*1.3+(f-.5)*.35*(R_<.7),0,1)*ss(1,.7,R_); sprite('flash',np.dstack([np.clip(fl*3,0,1),np.clip(fl*2-.12,0,1),np.clip(fl*1.7-.5,0,1)]),fl)
hole=ss(.17,.09,R_+(f-.5)*.1); ring=ss(.85,.15,R_+(f-.5)*1.1); sprite('hole',np.dstack([(1-hole)*c for c in(.62,.57,.5)]),np.maximum(hole,ring*.55),128)
sprite('scorch',np.array([.04,.035,.03]),ss(1,.1,R_+(f-.5)*.9)*.9); sprite('glow',np.array([1.,1,1]),np.exp(-(R_*2.6)**2)*ss(1,.7,R_),128)
