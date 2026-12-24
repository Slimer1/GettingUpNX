"""Bakes the open world's extra textures. Usage: python3 bake_rpg.py <outdir>"""
from bakelib import *
# rock: ridged noise with strata
r=1-abs(fbm(5,301,8,.55)*2-1); st=fbm(3,305,6,.5,fy=24); h=r*.8+st*.5+fine*.2; a=mix(col(132,120,104),col(86,78,70),ss(.3,.75,st)); a=a*(.7+.45*nz(h))[...,None]; a=mix(a,col(120,112,72),ss(.6,.75,fbm(6,311))*.35); save('rock',a,h,.9*np.ones((N,N)),7)
# cloud cover, equirectangular upper half: r cover, g how thin (lit), b wisps
W,H=2048,512; v=(1-(np.arange(H)+.5)/H)[:,None]; u=((np.arange(W)+.5)/W)[None]; el=v*np.pi/2; az=(u-.5)*2*np.pi
def cloud(seed,scale,ofs):
    r=1/np.maximum(np.sin(el)+.12,.05); px=(np.sin(az)*np.cos(el)*r*scale+ofs)%1; py=(np.cos(az)*np.cos(el)*r*scale+ofs)%1; return map_coordinates(fbm(5,seed,9,.55),[(py*N),(px*N)],order=1,mode='wrap')
c=cloud(401,.15,.3); c2=cloud(431,.31,.7); d=ss(.47,.68,c*.7+c2*.3)*ss(0,.14,v*np.ones((H,W))); Image.fromarray((np.dstack([d,ss(.74,.45,c),ss(.45,.8,c2)])*255).astype('uint8')).save(f'{out}/clouds.jpg',quality=88); print('clouds')
def rgba(name,draw,S=512,q=85):
    im=Image.new('RGBA',(S*2,S*2),(0,0,0,0)); draw(ImageDraw.Draw(im),S*2,np.random.default_rng(7)); A=np.asarray(im.resize((S,S),Image.LANCZOS)).astype(float); al=A[...,3:]/255
    # spread colour under the transparent edge so it does not darken
    b=np.dstack([gaussian_filter(A[...,k]*al[...,0],6) for k in range(3)])/(gaussian_filter(al[...,0],6)[...,None]+1e-3); A[...,:3]=np.where(al>.5,A[...,:3],b); Image.fromarray(np.clip(A,0,255).astype('uint8')).save(f'{out}/{name}.webp',quality=q,exact=True); print(name)
def tuft(d,S,R):
    for _ in range(150):
        x=S*(.5+R.normal(0,.15)); h=S*R.uniform(.35,.95); b=R.normal(0,.2)*S*.6+(x-S/2)*.7; w=R.uniform(3,7); t=R.random(); c=tuple(int(v) for v in (np.array([176,150,92])*(1-t)+np.array([104,98,52])*t)*R.uniform(.7,1.1)); L=[];Q=[]
        for i in range(9):
            k=i/8; X=x+b*k*k; Y=S-h*k; ww=w*(1-k)**.8; L.append((X-ww,Y)); Q.append((X+ww,Y))
        d.polygon(L+Q[::-1],fill=c+(255,))
rgba('grass',tuft)
def branch(d,S,R):
    d.line([(S*.02,S/2),(S*.95,S*.5)],fill=(74,56,40,255),width=9)
    for s in(-1,1):
        for i in range(17):
            x=S*(.06+i*.053); L=S*.40*(1-(i/17)**1.6)*R.uniform(.7,1.1)+S*.03; ex,ey=x+L*.62,S/2+s*L; d.line([(x,S/2),(ex,ey)],fill=(80,62,44,255),width=5)
            for k in range(24):
                t=k/24; px,py=x+(ex-x)*t,S/2+(ey-S/2)*t
                for q in(-1,1):
                    an=np.arctan2(ey-S/2,ex-x)+q*R.uniform(.5,1.0); l=S*.05*R.uniform(.7,1.2); g=R.uniform(.65,1.15); d.line([(px,py),(px+np.cos(an)*l,py+np.sin(an)*l)],fill=(int(70*g),int(84*g),int(50*g),255),width=4)
rgba('branch',branch)
