"""Synthesises every sound and all music. No samples are used."""
import numpy as np, subprocess, os, sys, wave
from concurrent.futures import ThreadPoolExecutor
R=32000; out=sys.argv[1]; r=np.random.default_rng(7)
def t(d): return np.arange(int(R*d))/R
def env(x,a=.002,p=5): n=len(x); e=np.exp(-p*np.arange(n)/n); k=max(1,int(a*R)); e[:k]*=np.linspace(0,1,k); return x*e
def lp(x,f):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/R); return np.fft.irfft(X/(1+(q/f)**4)**.5,len(x))
def hp(x,f):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/R); return np.fft.irfft(X*((q/f)**2/(1+(q/f)**4)**.5),len(x))
def nz(d): return r.standard_normal(int(R*d))
def ring(fs,d,p): return sum(a*np.sin(2*np.pi*f*t(d)+r.random()*6)*np.exp(-p*(1+i*.4)*t(d)) for i,(f,a) in enumerate(fs))
def mix(*a):
    n=max(len(x) for x in a); o=np.zeros(n)
    for x in a:o[:len(x)]+=x
    return o
def save(n,x,v=.8,st=False):
    x=x/np.max(np.abs(x))*v; w=f'/tmp/{n}.wav'
    with wave.open(w,'wb') as f:
        f.setnchannels(2 if st else 1); f.setsampwidth(2); f.setframerate(R); f.writeframes((x*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-c:a','libvorbis','-q:a','3',f'{out}/{n}.ogg'],check=True); os.remove(w)
def fx():
    for i in range(3):
        b=1+.12*i; save(f'clang{i}',mix(env(hp(nz(.05),3000),.001,9)*.5,ring([(1870*b,1),(2790*b,.7),(4310*b,.5),(6120*b,.35),(7900*b,.2)],.45,13)),.6)
        save(f'thud{i}',mix(env(lp(nz(.16),500+90*i),.001,8)*1.4,env(np.sin(2*np.pi*(110-15*i)*t(.18)*np.exp(-3*t(.18))),.001,7)),.8)
        save(f'swish{i}',lp(hp(nz(.2),700+200*i),3800)*np.sin(np.pi*np.linspace(0,1,int(R*.2)))**2,.35)
    save('block',mix(env(lp(nz(.12),1100),.001,8),ring([(320,1),(610,.6),(980,.4)],.3,17)),.75)
    save('twang',mix(env(np.sin(2*np.pi*190*t(.25)+3*np.sin(2*np.pi*95*t(.25))),.001,9),env(hp(nz(.03),2000),.001,6)*.5),.5)
    f=t(.9); save('fire',env(lp(nz(.9),900)*(1+.6*np.sin(2*np.pi*13*f)),.02,5),.8)
    save('boom',mix(env(lp(nz(1.1),260),.002,6)*2.2,env(np.sin(2*np.pi*60*t(1.0)*np.exp(-1.6*t(1.0))),.002,5),env(lp(nz(.5),1800),.002,8)*.5),.9)
    save('frost',mix(ring([(2100,1),(3170,.7),(4230,.6),(5580,.4)],.8,7),env(hp(nz(.4),4000),.005,7)*.4),.45)
    z=nz(.5)*(r.random(int(R*.5))>.93); save('storm',mix(env(hp(z,900),.001,6)*2,env(lp(nz(.5),500),.001,6)*.9),.75)
    save('heal',sum(np.pad(ring([(f0,1),(f0*2,.3)],.9,4),(int(R*.07*i),int(R*.07*(3-i)))) for i,f0 in enumerate([523,659,784,1047])),.4)
    save('cast',env(np.sin(2*np.pi*(300+500*t(.4))*t(.4))+.4*lp(nz(.4),2000),.08,4),.35)
    save('die',mix(env(lp(nz(.3),380),.003,7)*1.3,env(np.sin(2*np.pi*70*t(.3)),.002,7)),.7)
    save('tap',env(lp(nz(.05),2400),.001,8),.35); save('open',env(lp(hp(nz(.22),500),2600),.03,5),.32)
    save('coin',mix(*[np.pad(ring([(f0,1),(f0*1.51,.6),(f0*2.3,.3)],.35,14),(int(R*d),0)) for f0,d in((2900,0),(3400,.06),(3100,.13))]),.4)
    save('equip',mix(env(lp(nz(.12),1500),.002,7),np.pad(ring([(1500,.5),(2400,.4)],.25,18),(int(R*.05),0))),.45)
    save('level',sum(np.pad(ring([(f0,1),(f0*2,.4),(f0*3,.15)],1.2,3.5),(int(R*.1*i),int(R*.1*(3-i)))) for i,f0 in enumerate([392,494,587,784])),.45)
    def horn(fs,ds):
        o=[]
        for f0,d in zip(fs,ds):
            x=t(d); h=sum(np.sin(2*np.pi*f0*k*x+.02*np.sin(2*np.pi*5*x)*k)/k**1.2 for k in range(1,9)); e=np.minimum(1,np.minimum(x/.06,(d-x)/.12)); o.append(h*e)
        return lp(np.concatenate(o),1700)
    save('horn',horn([196,196,294],[.28,.18,1.1]),.6); save('win',horn([262,262,330,392,392,523],[.2,.12,.3,.3,.15,1.3]),.6); save('lose',horn([220,208,165],[.5,.5,1.5]),.55)
    # crowd: many voices as filtered noise with vowel formants
    n=int(R*2.2); c=np.zeros(n)
    for i in range(26):
        f0=r.uniform(95,210); x=np.arange(n)/R; s=np.sign(np.sin(2*np.pi*f0*x*(1+.05*np.sin(2*np.pi*r.uniform(2,5)*x+r.random()*6)))); a=r.uniform(0,.35); e=np.clip((x-a)/.15,0,1)*np.clip((2.2-x)/1.1,0,1); c+=s*e
    save('shout',lp(hp(c+lp(nz(2.2),1500)*3*np.linspace(1,0,n),380),1300),.55)
    n=R*6; w=lp(nz(6),420)*(1+.5*np.sin(2*np.pi*np.arange(n)/n*2)); k=R//2; w[:k]=w[:k]*np.linspace(0,1,k)+w[-k:]*np.linspace(1,0,k); save('wind',w[:-k],.3)
def pluck(f,d,b=.5):
    n=int(R*d); p=max(2,int(R/f)); buf=lp(r.uniform(-1,1,p*4),R*b*.3)[:p]; o=np.zeros(n)
    dec=.5**(1/(max(1,.55*R/p)))   # block Karplus-Strong
    for i in range(0,n,p):
        m=min(p,n-i); o[i:i+m]=buf[:m]; buf=(buf*.5+np.roll(buf,1)*.5)*dec**.35
    e=np.ones(n); k=min(n,int(R*.05)); e[-k:]=np.linspace(1,0,k); return o*e
def pad(f,d,k=5):
    x=t(d); s=sum(np.sin(2*np.pi*f*h*(1+dt)*x+r.random()*6)/h**1.7 for h in range(1,k+1) for dt in(-.0025,0,.003)); return s*np.minimum(1,np.minimum(x/(.35*d),(d-x)/(.35*d)))
def flute(f,d):
    x=t(d); v=.012*np.sin(2*np.pi*5.2*x)*np.minimum(1,x/.3); s=np.sin(2*np.pi*f*x+v*8)+.25*np.sin(4*np.pi*f*x)+.08*np.sin(6*np.pi*f*x)+.03*r.standard_normal(len(x)); return s*np.minimum(1,np.minimum(x/.07,(d-x)/.1))
def drum(f=62,d=.5): return env(np.sin(2*np.pi*f*t(d)*np.exp(-1.2*t(d))),.002,6)+.25*env(lp(nz(d),600),.001,14)
def hz(n): return 440*2**((n-69)/12)
def song(name,bpm,chords,mel,style,vol):
    b=60/bpm; L=int(R*b*4*len(chords)); o=np.zeros((L,2))
    def put(x,at,g,pan=.5):
        i=int(at*R); idx=(i+np.arange(len(x)))%L
        o[idx,0]+=x*g*(1-pan)*1.4; o[idx,1]+=x*g*pan*1.4      # wraps, so the loop is seamless
    for bar,ch in enumerate(chords):
        at=bar*4*b
        for i,n in enumerate(ch): put(pad(hz(n),4*b*1.25),at,style['pad'],.35+.1*i)
        put(pad(hz(ch[0]-12),4*b*1.2,3),at,style['bass'])
        if style['arp']:
            pat=[0,1,2,3,2,1,2,1] if style['arp']==1 else [0,2,1,2]
            for i in range(8 if style['arp']==1 else 4):
                n=(ch+[ch[0]+12])[pat[i]]+12; put(pluck(hz(n),1.6),at+i*b*(4/len(pat)),.32*(1 if i%2==0 else .75),.62)
        if style['drum']:
            for i,g in enumerate(style['drum']): 
                if g: put(drum(58 if g>.6 else 92),at+i*b*4/len(style['drum']),g*.8,.5)
        if style.get('stac'):
            for i in range(8): put(pad(hz(ch[i%2*2]-0),b*.42,7),at+i*b*.5,.16,.3)
    for at,n,d in mel: put((flute if style['lead']=='flute' else pluck)(hz(n),d*b*(1 if style['lead']=='flute' else 2)),at*b,style['mel'],.42)
    e=np.zeros_like(o)                         # simple hall
    for dl,g in((.043,.35),(.071,.3),(.113,.26),(.171,.2),(.257,.15),(.391,.1)): e+=np.roll(o[:,::-1],int(dl*R),0)*g
    o+=e; save(name,o,vol,True)
def m(*bars):
    q=[]
    for i,bar in enumerate(bars):
        at=i*4
        for n,d in bar:
            if n: q.append((at,n,d))
            at+=d
    return q
D,F,G,A,Bb,C5,D5,E5,F5,G5,A5=62,65,67,69,70,72,74,76,77,79,81
def s1(): song('map',76,[[50,57,62,65],[48,55,60,64],[46,53,58,62],[45,52,57,60],[50,57,62,65],[53,60,65,69],[48,55,60,64],[50,57,62,65],[46,53,58,62],[48,55,60,64],[50,57,62,65],[45,52,57,61]],
  m([(D5,1.5),(E5,.5),(F5,2)],[(E5,1),(C5,1),(G,2)],[(Bb,1.5),(C5,.5),(D5,2)],[(C5,1),(A,3)],[(D5,1.5),(F5,.5),(A5,2)],[(G5,1),(F5,1),(C5,2)],[(E5,1.5),(D5,.5),(C5,2)],[(D5,3),(0,1)],[(F5,2),(D5,2)],[(E5,1),(G5,1),(E5,2)],[(F5,1),(E5,1),(D5,2)],[(E5,3),(0,1)]),dict(pad=.10,bass=.16,arp=1,drum=None,lead='flute',mel=.13),.55)
def s2(): song('battle',132,[[50,57,62,65],[50,57,62,65],[46,53,58,62],[48,55,60,64],[50,57,62,65],[53,60,65,69],[55,62,67,70],[57,61,64,69]]*2,
  m(*([[(D5,2),(F5,2)],[(E5,1),(D5,1),(A,2)],[(D5,2),(Bb,2)],[(C5,1),(D5,1),(E5,2)],[(F5,2),(A5,2)],[(G5,1),(F5,1),(C5,2)],[(D5,1),(Bb,1),(G,2)],[(A,2),(73,2)]]*2)),dict(pad=.09,bass=.24,arp=0,drum=[1,0,.5,.5,.9,0,.5,.4],lead='flute',mel=.10,stac=1),.62)
def s3(): song('town',98,[[55,62,67,71],[52,59,64,67],[48,55,60,64],[50,57,62,66],[55,62,67,71],[48,55,60,64],[50,57,62,66],[55,62,67,71]],
  m([(D5,1),(71,1),(G,1),(71,1)],[(E5,1.5),(D5,.5),(71,2)],[(C5,1),(E5,1),(G5,2)],[(78,1),(E5,1),(D5,2)],[(D5,1),(G5,1),(71,1),(D5,1)],[(E5,1),(C5,1),(G,2)],[(A,1),(D5,1),(78,2)],[(G5,3),(0,1)]),dict(pad=.07,bass=.13,arp=1,drum=[.5,0,.3,0,.45,0,.3,.2],lead='pluck',mel=.55),.5)
def s4(): song('title',60,[[50,57,62,65],[46,53,58,62],[53,60,65,69],[48,55,60,64],[50,57,62,65],[55,62,67,70],[45,52,57,61],[50,57,62,65]],
  m([(0,2),(A,2)],[(Bb,1),(D5,3)],[(C5,1.5),(A,.5),(F,2)],[(G,3),(E5,1)],[(F5,2),(E5,1),(D5,1)],[(G5,2),(F5,1),(D5,1)],[(E5,2),(73,2)],[(D5,4)]),dict(pad=.15,bass=.2,arp=2,drum=None,lead='flute',mel=.12),.55)
def s5(): song('dark',66,[[50,56,62,65],[51,58,63,66],[50,56,62,65],[49,56,61,64]]*2,m([(D5,4)],[(75,3),(D5,1)],[(68,4)],[(A,2),(73,2)],[(D5,2),(F5,2)],[(78,4)],[(F5,2),(D5,2)],[(73,4)]),dict(pad=.15,bass=.26,arp=0,drum=[.8,0,0,0,.5,0,0,0],lead='flute',mel=.09),.55)
for f in (fx,s1,s2,s3,s4,s5): f()
