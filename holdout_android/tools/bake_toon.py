"""Bakes every texture in the painted, inked style. Usage: python3 bake_toon.py <outdir>"""
from bakelib import *
RG=np.random.default_rng
def post(x,n,s=.16):
    """flat steps of tone with soft brush edges"""
    y=np.clip(x,0,.9999)*n; f=np.floor(y); return np.clip((f+ss(.5-s,.5+s,y-f))/n,0,1)
def tones(x,*cs,s=.10):
    """blend a list of colours over 0..1 in steps"""
    n=len(cs)-1; t=np.clip(x,0,.9999)*n; i=np.floor(t).astype(int); f=ss(.5-s,.5+s,t-i)[...,None]; C=np.array(cs)/255.; return C[i]*(1-f)+C[np.minimum(i+1,n)]*f
def strokes(n,ang,spread,ln,w,seed,mask=None,group=1,gap=9):
    """tapered pen strokes that wrap round the tile, in little groups like hatching"""
    S=2; im=Image.new('L',(N*S,N*S)); d=ImageDraw.Draw(im); R=RG(seed)
    for _ in range(n):
        x,y=R.random(2)*N
        if mask is not None and mask[int(y)%N,int(x)%N]<.5: continue
        a=R.normal(ang,spread); l0=R.uniform(.5,1.4)*ln; b=R.normal(0,.10)
        for g in range(group if group==1 else int(R.integers(2,group+1))):
            l=l0*(1-g*.14)*R.uniform(.8,1.1); ox=x-np.sin(a)*gap*g; oy=y+np.cos(a)*gap*g; P=[];Q=[]
            for i in range(9):
                t=i/8; q=np.sin(np.pi*min(1,t*1.0+.04))**.7*w*R.uniform(.9,1.1); cx=ox+np.cos(a)*l*(t-.5)-np.sin(a)*b*l*(t-.5)**2*2; cy=oy+np.sin(a)*l*(t-.5)+np.cos(a)*b*l*(t-.5)**2*2; P.append((cx-np.sin(a)*q,cy+np.cos(a)*q)); Q.append((cx+np.sin(a)*q,cy-np.cos(a)*q))
            for dx in(-N,0,N):
                for dy in(-N,0,N): d.polygon([((px+dx)*S,(py+dy)*S) for px,py in P+Q[::-1]],fill=255)
    return np.asarray(im.resize((N,N),Image.LANCZOS))/255.
def ink(a,m,c=(34,24,30),k=.88): return mix(a,col(*c),np.clip(m,0,1)*k)
def lite(a,m,k=.5): return a+(1-a)*(np.clip(m,0,1)*k)[...,None]
def shift(m,dx,dy): return np.roll(np.roll(m,dx,1),dy,0)
def rim(m,d=3): return np.clip(m-shift(m,d,d),0,1)   # the lit upper-left edge of a shape
wob=.35+1.3*fbm(9,5,3); one=np.ones((N,N)); soft=lambda x,s: gaussian_filter(x,s,mode='wrap')
def out(name,a,h,r,st,**k): save(name,a,soft(h,1.2),r*one,st,cav=0,q=88,**k)
def edge(f1,f2,w): return 1-ss(w*.35,w,(f2-f1)/np.clip(wob,.4,1.7))
def crack(k,seed,w,keep=.5):
    f1,f2,_=cells(k,seed); e=warp(f2-f1,70,seed+5); return (1-ss(w*.3,w,e/np.clip(wob,.4,1.6)))*(ss(keep-.04,keep+.04,fbm(5,seed+9,3)))

# --- ground
f1,f2,i=cells(17,4); pick=RG(1).random(17*17)[i]>.80; st=(1-ss(.27,.30,f1+(fbm(20,6,3)-.5)*.10))*pick; so=(1-ss(.31,.34,f1+(fbm(20,6,3)-.5)*.10))*pick-st
a=tones(nz(fbm(4,55,4))*.7+.3*nz(fbm(14,56,3)),(158,122,76),(182,143,90),(203,164,106),(216,180,122)); a=ink(a,strokes(260,.2,.5,16,1.3,11,group=3,gap=6),(120,84,54),.55); a=lite(a,strokes(200,.2,.6,14,1.4,12),.3)
sc=tones(RG(3).random(289)[i],(150,140,132),(176,164,150),(196,182,160)); a=mix(a,sc,st); a=lite(a,rim(st,5),.35); a=ink(a,shift(st,0,0)*(1-shift(st,-6,-6)),(70,56,60),.45); a=ink(a,so,k=.7)
out('sand',a,fbm(6,31,4)*.5+st*.5,.95,3)
# --- asphalt
cr=np.maximum(crack(4,15,.030),crack(8,18,.026,.58)); a=tones(nz(fbm(5,77,4)),(84,86,100),(98,100,114),(112,113,124),(124,124,132)); a=lite(a,strokes(420,.1,1.5,6,1.4,21),.28); a=ink(a,strokes(300,.8,1.5,7,1.2,22),(52,50,64),.6); a=lite(a,shift(cr,3,3)*(1-cr),.25); a=ink(a,cr)
out('asphalt',a,.6-cr*.6+fbm(8,3,3)*.2,.92,2.5)
# --- concrete
cr=crack(3,25,.022,.55); st=ss(.5,.62,streaks(9)); a=tones(nz(fbm(4,23,4)),(142,142,146),(162,160,158),(180,176,168),(194,189,178)); a=mix(a,a*np.array([.80,.82,.90]),st*.5); _f,_g,_i=cells(15,24); pit=(1-ss(.12,.15,_f+(fbm(24,2,3)-.5)*.14))*(RG(4).random(225)[_i]>.78)
a=ink(a,strokes(130,.75,.12,42,1.7,31,mask=fbm(5,32,3)>.52,group=5),(92,86,98),.6); a=ink(a,pit,k=.55); a=lite(a,shift(pit,3,3)*(1-pit),.4); a=lite(a,shift(cr,3,3)*(1-cr),.35); a=ink(a,cr); out('concrete',a,.6-cr*.5-pit*.4+fbm(6,3,3)*.2,.94,2.5)
# --- brick, and plaster off it
def bricks(cols,rows):
    Y,X=np.mgrid[0:N,0:N]; Xw=X+(fbm(9,2,3)-.5)*20; Yw=Y+(fbm(9,7,3)-.5)*20; r=np.floor(Yw*rows/N).astype(int); u=Xw*cols/N+(r%2)*.5; c=np.floor(u).astype(int); fu=u-c; fv=Yw*rows/N-r
    A=(N/cols)/(N/rows); return np.minimum(fu,1-fu)*A,fv,1-fv,(r%rows)*cols+c%cols
ex,ev,ew,bi=bricks(6,16); rb=RG(6).random(96)[bi]; e=np.minimum(ex,np.minimum(ev,ew)); bm=ss(.075,.10,e); bo=ss(.03,.055,e)-bm
ba=tones(rb*.8+.2*nz(fbm(12,8,3)),(140,62,50),(172,80,58),(192,98,66),(204,122,84)); ba=lite(ba,(1-ss(.13,.17,ev))*bm,.28); ba=ink(ba,(1-ss(.13,.18,ew))*bm,(70,24,34),.45); ba=ink(ba,strokes(260,.0,.15,18,1.5,41,group=2,gap=6),(80,30,36),.6)
ba=mix(col(186,166,144),ba,bm); ba=ink(ba,bo*np.clip(wob,.5,1),k=.8); bh=soft(bm,2); out('brick',ba,bh,.94,3)
m=fbm(4,33,5,.5)
def plaster(name,cs,thr,seed,h0):
    peel=ss(thr,thr+.006,m if seed==38 else fbm(3,seed,5,.5)); q=m if seed==38 else fbm(3,seed,5,.5); rm=ss(thr-.022,thr-.018,q)-peel; line=ss(thr-.006,thr-.002,q)-ss(thr+.006,thr+.010,q); cr=crack(3,seed+1,.016,.56)
    a=tones(nz(fbm(4,seed+2,4))*.75+.25*np.clip(streaks(seed+3)*1.2-.1,0,1),*cs); a=ink(a,strokes(70,.8,.1,46,1.6,seed+4,mask=fbm(5,seed+5,3)>.54,group=5),tuple(np.array(cs[0])*.68),.55); a=lite(a,strokes(60,.0,.2,40,3,seed+6),.18)
    a=lite(a,rm,.45); a=ink(a,cr,k=.75); a=mix(a,ba*.92,peel); a=ink(a,line); out(name,a,(1-peel)*.9+peel*bh*.4-cr*.2,.95,3.2); return a
plaster('plaster',[(196,160,116),(214,182,136),(228,200,154),(236,212,170)],.575,38,1); pb=plaster('render',[(190,162,128),(208,182,146),(222,198,162),(230,210,176)],.665,238,1)
Y,X=np.mgrid[0:N,0:N]; u4=(X*4/N)%1; v4=(Y*4/N)%1; wi=((abs(u4-.5)<.19)&(abs(v4-.45)<.24)); fr=((abs(u4-.5)<.235)&(abs(v4-.45)<.285))&~wi; ln=((abs(u4-.5)<.25)&(abs(v4-.45)<.30))&~wi&~fr; wr=RG(12).random((4,4))[(Y*4//N),(X*4//N)]
fa=mix(pb,tones(np.clip((u4-v4)*.9+.5,0,1)*.6+wr*.4,(44,60,86),(62,88,118),(104,140,164)),wi*1.); fa=mix(fa,col(206,188,152),fr*1.); fa=ink(fa,ln*1.); fa=ink(fa,(abs(u4-.5)<.012)*wi*1.); fa=ink(fa,((v4>.975)|(v4<.008))*1.,k=.6); out('far',fa,wi*-.5+fr*.2,.95-.3*wi,2,size=512)
# --- painted steel
q=fbm(4,51,5,.55); ru=ss(.635,.641,q); ro=ss(.627,.632,q)-ru; r2=ss(.675,.68,q); a=tones(nz(fbm(5,56,4)),(196,198,204),(212,213,216),(226,226,226)); a=lite(a,strokes(90,.15,.2,60,2.2,51),.55); a=ink(a,strokes(80,.15,.2,34,1.2,52),(110,112,126),.6)
a=mix(a,tones(nz(fbm(16,58,3)),(156,78,40),(188,102,50),(208,130,66)),ru); a=mix(a,col(112,52,38),r2*.8); a=ink(a,ro); a=ink(a,strokes(60,.75,.1,30,1.4,53,mask=fbm(5,57,3)>.54,group=4),(130,132,146),.55); out('metal',a,.6-ru*.25,.62+.33*ru,2.5)
# --- planks
P=6; pl=X*P//N; fx=(X*P/N)%1; gp=np.minimum(fx,1-fx); gap=1-ss(.018,.034,gp/np.clip(wob,.6,1.4)); of=RG(8).random(P)[pl]; wx=(X+34*(fbm(3,62,3,fy=3)-.5)*2)%N; yo=(Y+of*700)%N; g=map_coordinates(fbm(46,61,3,fy=2),[yo,wx],order=1,mode='wrap')
g=(g-g.min())/np.ptp(g); a=tones(np.clip(g*.65+of*.35,0,1),(132,86,50),(160,108,64),(184,130,80),(200,150,98)); gl=np.abs((g*7)%1-.5)*2; a=ink(a,(1-ss(.05,.16,gl))*(fbm(10,64,3,fy=4)>.46),(86,48,32),.6)
a=lite(a,(1-ss(.05,.08,fx))*(1-gap),.35); a=ink(a,ss(.90,.93,fx),(80,44,34),.4); a=ink(a,gap); _f,_g,_i=cells(5,66); _k=RG(3).random(25)[_i]>.68; _f=_f+(fbm(16,67,3)-.5)*.10; kn=(1-ss(.10,.13,_f))*_k; ko=(1-ss(.14,.17,_f))*_k-kn; a=mix(a,col(112,66,42),kn*.8); a=ink(a,ko,k=.6); out('wood',a,.6-gap*.8+g*.1,.92,3)
# --- cloth
a=tones(nz(fbm(4,72,4)),(196,196,200),(212,212,212),(226,226,224)); a=ink(a,strokes(120,.9,.5,60,2,71,group=3,gap=12),(140,138,152),.5); a=lite(a,strokes(90,.9,.5,60,3,73),.5); out('cloth',a,fbm(5,71,3),.96,2.4,size=512)
# --- gun finish and walnut
a=tones(nz(fbm(4,83,4)),(212,212,216),(228,228,230),(242,242,242)); a=lite(a,strokes(150,.25,.5,46,1.7,81),.9); a=ink(a,shift(strokes(150,.25,.5,46,1.2,81),2,3),(120,120,130),.5); a=ink(a,strokes(56,.8,.08,30,1.7,82,mask=fbm(4,85,3)>.52,group=6,gap=8),(120,116,130),.6); out('gun',a,.5-strokes(150,.25,.5,46,1.7,81)*.2,.66,1)
g=map_coordinates(fbm(3,91,3,fy=30),[(Y+110*fbm(3,92,3))%N,X],order=1,mode='wrap'); g=nz(g); a=tones(g,(104,50,28),(136,70,36),(164,92,48),(184,112,62)); gl=np.abs((g*8)%1-.5)*2; a=ink(a,(1-ss(.04,.14,gl)),(66,26,22),.6); a=lite(a,strokes(60,.0,.1,80,2.4,95),.22); out('walnut',a,g*.2,.62,1.5,size=512)
# --- rock: big planes, each its own tone
f1,f2,i=cells(6,301); f1=warp(f1,40,3); d=warp(f2-f1,46,7); f3,f4,j=cells(15,305); t=RG(9).random(36)[i]*.62+RG(10).random(225)[j]*.38; a=tones(t,(112,104,112),(140,130,130),(166,154,146),(188,176,162)); e2=edge(f3,f4,.05)*(fbm(6,3,3)>.5); a=ink(a,e2*.7,k=.6); a=lite(a,shift(edge(f1,f2,.05),5,5),.4); a=ink(a,strokes(120,.8,.1,40,1.9,306,mask=t<.45,group=5),(70,62,80),.65); a=ink(a,edge(f1,f2,.055)); out('rock',a,t*.6-edge(f1,f2,.06)*.3,.96,4)

# --- skies
def dome(W,H): v=(1-(np.arange(H)+.5)/H)[:,None]*np.ones((1,W)); u=((np.arange(W)+.5)/W)[None]*np.ones((H,1)); return u,v,v*np.pi/2,(u-.5)*2*np.pi
def puffs(W,H,seed,n):
    """heaps of round cloud. returns cover, light"""
    R=RG(seed); u,v,el,az=dome(W,H); cov=np.zeros((H,W)); lit=np.zeros((H,W)); wx=(fbm(24,seed,4,.5,W,H,8)-.5)*.05
    for _ in range(n):
        cx=R.random(); cy=R.uniform(.07,.62)**1.15; big=R.uniform(.35,1)*(.4+cy); k=int(R.integers(6,13)); B=[]
        for b in range(k): t=(b+.5)/k*2-1; B.append((cx+t*.055*big*2.1,cy+R.uniform(0,.6)*.10*big*(1-t*t),(.030+.030*(1-t*t))*big*R.uniform(.8,1.25)))
        D=np.full((H,W),-9.); A=np.zeros((H,W)); T=np.zeros((H,W)); sx=2/np.maximum(np.cos(el),.25)*np.cos(cy*1.57)
        for bx,by,br in B:
            dx=((u-bx+.5)%1-.5)*sx+wx; dy=(v-by)*.55+wx*.5; q=1-np.hypot(dx,dy)/(br*1.7); D=np.maximum(D,q); k_=np.exp(np.clip(q,-3,1)*9); A+=k_*(dy*.8-dx*.3)/br; T+=k_
        base=ss(cy-.022*big,cy-.006*big,v+wx*.25); c=ss(0,.05,D)*base; cov=np.maximum(cov,c); lt=post(np.clip(.50+A/(T+1e-6)*.55+(v-cy-.07*big)*1.2,0,1),3,.10); lit=np.where(c>.5,lt,lit)
    return cov,lit
c,l=puffs(4096,1024,401,34); w=ss(.62,.66,fbm(7,431,4,.5,4096,1024,30)); Image.fromarray((np.dstack([c,l,w])*255).astype('uint8')).save(f'{sys.argv[1]}/clouds.jpg',quality=90); print('clouds')
W,H=2048,512; u,v,el,az=dome(W,H); SE=np.radians(17); cd=np.clip(np.sin(el)*np.sin(SE)+np.cos(el)*np.cos(SE)*np.cos(az),0,1); C=lambda *q:np.array(q)/255.
t=(v**.6)[...,None]; sky=C(255,186,112)*(1-t)+C(66,120,184)*t; mid_=np.exp(-((v-.22)/.16)**2)[...,None]*.5; sky=sky*(1-mid_)+C(244,140,120)*mid_; sky=sky+C(255,190,110)*(cd**9*.40)[...,None]+C(255,235,190)*(post(cd**140,3,.1)*.7)[...,None]; c,l=puffs(W,H,77,30); cc=C(176,112,138)*(1-l[...,None])+C(255,226,180)*l[...,None]; sky=sky*(1-c[...,None]*.92)+cc*c[...,None]*.92
hz=(np.exp(-v/.05)*.6)[...,None]; sky=sky*(1-hz)+C(255,196,132)*hz; Image.fromarray((np.clip(sky,0,1)*255).astype('uint8')).save(f'{sys.argv[1]}/sky.jpg',quality=90); print('sky')

# --- sprites
def sprite(name,rgb,al,s=256): Image.fromarray((np.clip(np.dstack([rgb*np.ones(al.shape+(3,)) if np.ndim(rgb)==1 else rgb,al]),0,1)*255).astype('uint8')).resize((s,s),Image.LANCZOS).save(f'{sys.argv[1]}/{name}.webp',quality=90)
Y,X=(np.mgrid[0:N,0:N]/N-.5)*2; R_=np.hypot(X,Y); A_=np.arctan2(Y,X); f=fbm(4,201,4,.5)
R=RG(5); D=np.full((N,N),-9.); L=np.zeros((N,N))
for k in range(11):
    an=k*2.4; q=0 if k==0 else .42; bx,by=np.cos(an)*q*R.uniform(.8,1.1),np.sin(an)*q*R.uniform(.8,1.1); br=.46 if k==0 else R.uniform(.24,.36); z=1-np.hypot(X-bx,Y-by)/br; m=z>D; D=np.where(m,z,D); L=np.where(m,(-(Y-by)*.9-(X-bx)*.4)/br,L)
al=ss(0,.06,D); s=tones(np.clip(.5+L*.55,0,1),(118,116,130),(170,166,172),(226,222,218)); s=ink(s,ss(.10,.02,D),(60,54,70),.55); sprite('smoke',s,al)
def flame(q): return np.dstack([np.where(q>.02,1,.0),post(np.clip(q*1.9,0,1),3,.08)*.95+.10,np.clip(ss(.55,.6,q)*.8,0,1)])
q=np.clip(1-R_*1.05-(f-.5)*2.0+.12*np.cos(A_*5+f*9),0,1); sprite('fire',flame(q),ss(.03,.07,q)*ss(1,.9,R_))
star=np.zeros((N,N))
for an,l in [(0.2,1),(1.0,.55),(1.55,.8),(2.35,.95),(3.0,.5),(3.6,.85),(4.35,1),(5.0,.5),(5.6,.8)]:
    dd=np.abs((A_-an+np.pi)%(2*np.pi)-np.pi); w=.34*np.clip(1-R_/l,0,1); star=np.maximum(star,np.clip((w-dd)/.34+.02,0,1)*(R_<l))
star=np.maximum(star,np.clip(1.05-R_/.36,0,1)); fl=ss(0,.03,star); sprite('flash',np.dstack([one,np.clip(.42+post(np.clip(star*1.6,0,1),3,.05)*.6,0,1),ss(.42,.48,star)*.9]),fl*(R_<.99))
j=fbm(9,221,3); hole=ss(.20,.17,R_+(j-.5)*.12); ring=ss(.60,.56,R_+.16*np.cos(A_*7+j*8)+(j-.5)*.3); sprite('hole',np.dstack([(1-hole)*.75*c+.05 for c in(.9,.84,.8)]),np.maximum(hole,ring*.8),128); sprite('scorch',np.array([.10,.07,.09]),ss(.82,.74,R_+.12*np.cos(A_*9+j*9)+(j-.5)*.7)*.85); sprite('glow',np.array([1.,1,1]),np.exp(-(R_*2.6)**2)*ss(1,.7,R_),128)
def rgba(name,draw,S=512,q=88):
    im=Image.new('RGBA',(S*2,S*2),(0,0,0,0)); draw(ImageDraw.Draw(im),S*2,RG(7)); A=np.asarray(im.resize((S,S),Image.LANCZOS)).astype(float); al=A[...,3:]/255; b=np.dstack([gaussian_filter(A[...,k]*al[...,0],6) for k in range(3)])/(gaussian_filter(al[...,0],6)[...,None]+1e-3); A[...,:3]=np.where(al>.5,A[...,:3],b); Image.fromarray(np.clip(A,0,255).astype('uint8')).save(f'{sys.argv[1]}/{name}.webp',quality=q,exact=True); print(name)
def tuft(d,S,R):
    B=[]
    for k in range(26): x=S*(.5+R.normal(0,.13)); B.append((R.uniform(.45,.97)*(1-abs(x/S-.5)*.9),x,(x-S/2)*1.1+R.normal(0,.07)*S,R.uniform(20,34)))
    for h,x,b,w in sorted(B,reverse=True):
        t=R.random(); c=np.array([150,176,74])*(1-t)+np.array([196,190,86])*t
        def blade(w,h): 
            L=[];Q=[]
            for i in range(11): k=i/10; Xc=x+b*k*k; Yc=S-S*h*k; ww=w*(1-k)**.75*(.7+.6*min(1,k*3)); L.append((Xc-ww,Yc)); Q.append((Xc+ww,Yc))
            return L,Q
        L,Q=blade(w+5,h+.008); d.polygon(L+Q[::-1],fill=(44,52,34,255)); L,Q=blade(w,h); d.polygon(L+Q[::-1],fill=tuple(int(v) for v in c)+(255,)); M=[((l[0]+q[0])/2,l[1]) for l,q in zip(L,Q)]; d.polygon(M+Q[::-1],fill=tuple(int(v*.72) for v in c)+(255,))
rgba('grass',tuft)
def branch(d,S,R):
    d.line([(S*.0,S/2),(S*.93,S*.5)],fill=(92,62,46,255),width=22)
    for i in range(13):
        t=i/13
        for s in(-1,1):
            x=S*(.10+t*.80); L=S*.44*(1-t**1.5)*R.uniform(.85,1.1)+S*.06; ex,ey=x+L*.55,S/2+s*L; nx,ny=-(ey-S/2),(ex-x); n=np.hypot(nx,ny); nx/=n; ny/=n; w=S*.052; g=R.uniform(.85,1.12)
            def leaf(w,o): return [(x,S/2),(x+(ex-x)*.45+nx*w,S/2+(ey-S/2)*.45+ny*w),(ex+(ex-x)/n*o,ey+(ey-S/2)/n*o),(x+(ex-x)*.45-nx*w,S/2+(ey-S/2)*.45-ny*w)]
            d.polygon(leaf(w+7,14),fill=(30,44,36,255)); d.polygon(leaf(w,0),fill=(int(92*g),int(134*g),int(78*g),255)); d.polygon([(x,S/2),leaf(w,0)[1],(ex,ey)],fill=(int(124*g),int(164*g),int(92*g),255))
rgba('branch',branch)
