#!/usr/bin/env python3
"""Records every spoken line in the game with Kokoro (Apache 2.0) and packs the result into assets/voice.
Lines come from assets/story/*.txt and TALK in src/story.gd. Each is keyed by speaker and exact words, so only new or changed lines are recorded.
  voice.py render [workers]     needs: pip install kokoro-onnx soundfile numpy, ffmpeg, and the model files in $TTS
  voice.py pack                 writes assets/voice/<n>.pck.bin and index.json
  voice.py check [n] [of]       listens to the recordings with speech recognition (sherpa-onnx) and lists the ones that do not match their words
  voice.py list                 counts lines, words and speakers"""
import sys,os,re,json,hashlib,glob,subprocess
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TTS=os.environ.get('TTS','/opt/tts'); CACHE=TTS+'/cache'
# voice or blend, speed, pitch in semitones, effect
V={'':('af_heart',.95,0,''),'king':('bm_george',.92,-1,''),'maren':('bf_emma',.98,-1.6,''),'dace':('bf_lily',1.04,0,''),'ilario':('bm_fable',1.02,0,''),'ysolde':('bf_alice',.88,-.5,''),
'vashka':('af_kore',.94,-2.4,''),'sorrel':('bf_isabella',1.03,0,''),'hadrak':('am_onyx',.95,-2,''),'sigrun':('af_sarah',.9,-1.4,''),'neris':('af_nova',1.06,0,''),'corvin':('bm_lewis',.88,1,'grave'),'wounded':('am_liam',.95,0,''),
'fenn':('bm_daniel',.95,.4,''),'pell':('bm_fable+am_puck',1.0,-1,''),'hob':('am_santa',.93,-.6,''),'tobias':('bm_lewis+am_santa',.94,-1,''),'linnet':('af_sky+bf_lily',1.08,1.2,''),'eamon':('am_echo',.97,.4,''),
'nilo':('bm_george+am_puck',1.0,1.8,''),'brisa':('af_bella',.95,-.6,''),'hesk':('af_alloy',1.02,-1.8,''),'jory':('bm_lewis+bm_daniel',1.0,0,''),'pim':('am_puck',1.1,2.2,''),'odo':('bm_fable+am_eric',1.0,-1.6,''),
'berit':('af_jessica',1.02,-.8,''),'hald':('am_fenrir',.93,-.6,''),'garrow':('am_michael',.95,0,''),'lowell':('am_liam+am_echo',.97,1.4,''),'maelis':('bf_emma+bf_isabella',.94,.4,''),'amory':('am_eric',1.0,0,''),
'tam':('bm_lewis+am_michael',.86,-1,'grave'),'door':('af_nicole',.86,-1,'hall'),'amity':('af_aoede',1.03,0,''),'bjarke':('am_fenrir+am_onyx',1.08,-1.6,''),'sefa':('af_river',1.05,0,''),'ilse':('bf_isabella+af_kore',1.06,1,''),'dregan':('am_onyx+am_michael',.88,-.4,''),
'sergeant':('am_adam',1.0,0,''),'widow':('bf_alice+af_aoede',.96,.4,''),'merchant':('am_eric+bm_fable',1.04,.6,''),'priest':('bm_lewis+bm_fable',.93,.4,''),'scholar':('am_echo+bm_daniel',1.08,1,''),'reeve':('af_sarah+bf_alice',1.02,0,''),
'knight':('am_fenrir+am_adam',1.05,.4,''),'prisoner':('am_liam+am_puck',.96,.4,''),'barkeep':('am_michael+am_onyx',1.0,-.8,''),'patrol':('am_adam+am_eric',1.0,-.6,''),'bandit':('am_puck+am_onyx',1.0,-1,'')}
SAY={'Ysolde':'Izolda','Maelis':'Maylis','Highcrown':'High Crown','Crossmere':'Cross-mere','Ilse':'Ilsa','Isenmark':'Eyesenmark','Isenhall':'Eyesenhall','Drakmoor':'Drackmoor'}
TOK=[{'child':'son','title':'prince','sib':'brother','lord':'lord'},{'child':'daughter','title':'princess','sib':'sister','lord':'lady'}]
def key(w,t): return hashlib.md5((w+'|'+t).encode()).hexdigest()[:12]
def lines():
    out=[]
    def add(grp,w,t):
        vs=[t] if '{' not in t else [t.format(**k) for k in TOK]
        for x in vs: out.append((grp,w,x))
    s=open(ROOT+'/src/story.gd').read(); a=s.index('const CORE_TALK'); b=s.index('static func idx')
    for m in re.finditer(r'\{"w":"(\w*)",(?:"if":"[^"]*",)?"t":"((?:[^"\\]|\\.)*)"',s[a:b]): add('00',m[1],m[2].replace('\\"','"'))
    for f in sorted(glob.glob(ROOT+'/assets/story/*.txt')):
        g=os.path.basename(f)[:2]
        for l in open(f):
            l=re.sub(r'^\{[!=\w]+\} ','',l.rstrip('\n'))
            if l.startswith('* '): add(g,'',l[2:])
            else:
                m=re.match(r'^([a-z]+): (.+)$',l)
                if m: add(g,m[1],m[2])
    return out
def todo():
    seen={}
    for g,w,t in lines(): seen.setdefault(key(w,t),(w,t))
    return [(k,)+v for k,v in seen.items() if not os.path.exists(f'{CACHE}/{k}.ogg')]
def work(job,n,of):
    import onnxruntime as ort, numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    o=ort.SessionOptions(); o.intra_op_num_threads=1; o.inter_op_num_threads=1
    k=Kokoro.from_session(ort.InferenceSession(TTS+'/kokoro-v1.0.onnx',o,providers=['CPUExecutionProvider']),TTS+'/voices-v1.0.bin')
    for key_,w,t in job[n::of]:
        v,sp,semi,fx=V[w]; parts=[k.get_voice_style(x) for x in v.split('+')]; st=sum(parts)/len(parts); r=2**(semi/12)
        say=t.replace('"','')
        for a,b in SAY.items(): say=say.replace(a,b)
        au,sr=k.create(say,voice=st,speed=sp/r,lang='en-gb' if v[0]=='b' else 'en-us')   # recorded slower or faster, then played at the new pitch
        wav=f'{CACHE}/{key_}.{n}.wav'; sf.write(wav,au,sr)
        af=[f'asetrate={int(sr*r)}','aresample=24000','silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03','areverse','silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12','areverse']
        if fx=='grave': af.append('aecho=0.8:0.7:45|90:0.28|0.16')
        if fx=='hall': af.append('aecho=0.8:0.75:70|140|230:0.3|0.2|0.12')
        af.append('loudnorm=I=-18:TP=-2:LRA=9'); tmp=f'{CACHE}/{key_}.{n}.ogg'
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',wav,'-af',','.join(af),'-ar','24000','-ac','1','-c:a','libvorbis','-q:a','0',tmp],check=True); os.remove(wav); os.rename(tmp,f'{CACHE}/{key_}.ogg')
def pack():
    d=ROOT+'/assets/voice'; os.makedirs(d,exist_ok=True); idx={}; packs={}; miss=0
    for g,w,t in lines():
        k=key(w,t)
        if k in idx: continue
        p=f'{CACHE}/{k}.ogg'
        if not os.path.exists(p): miss+=1; continue
        b=open(p,'rb').read(); a=packs.setdefault(g,bytearray()); idx[k]=[g,len(a),len(b)]; a+=b
    for f in glob.glob(d+'/*'): os.remove(f)
    for g,a in packs.items(): open(f'{d}/{g}.bin','wb').write(a)
    json.dump(idx,open(d+'/index.json','w'),separators=(',',':')); print('packed',len(idx),'missing',miss,'MB',round(sum(map(len,packs.values()))/1e6,1))
def check(n=0,of=1):
    import sherpa_onnx, soundfile as sf, numpy as np, difflib
    d=glob.glob(TTS+'/sherpa-onnx-moonshine-base-en-int8')[0]
    r=sherpa_onnx.OfflineRecognizer.from_moonshine(preprocessor=d+'/preprocess.onnx',encoder=d+'/encode.int8.onnx',uncached_decoder=d+'/uncached_decode.int8.onnx',cached_decoder=d+'/cached_decode.int8.onnx',tokens=d+'/tokens.txt',num_threads=1)
    norm=lambda x: re.sub(r"[^a-z ]","",x.lower().replace('-',' ')).split(); seen={}; tot=err=0; secs=0
    for g,w,t in lines(): seen.setdefault(key(w,t),(w,t))
    for k,(w,t) in list(seen.items())[n::of]:
        p=f'{CACHE}/{k}.ogg'
        if not os.path.exists(p): print('MISSING',w,t[:60]); continue
        au,sr=sf.read(p,dtype='float32'); secs+=len(au)/sr; a=norm(t); s=r.create_stream(); s.accept_waveform(sr,au); r.decode_stream(s); b=norm(s.result.text)
        same=difflib.SequenceMatcher(None,''.join(a),''.join(b),autojunk=False).ratio(); tot+=len(a); err+=(1-same)*len(a); pace=len(a)/(len(au)/sr); loud=20*np.log10(np.sqrt((au**2).mean())+1e-9)
        if same<.72 or not 1.0<pace<5.5 or loud<-32: print(f'{k} {w or "narrator"} match {same:.2f} pace {pace:.1f}/s loud {loud:.0f} | {t[:70]} | {s.result.text[:70]}')
    print(f'{tot} words, {secs/60:.1f} minutes, {100*(1-err/max(1,tot)):.1f}% of letters match')
if __name__=='__main__':
    c=sys.argv[1]
    if c=='list':
        L=lines(); print(len(L),'lines',sum(len(t.split()) for _,_,t in L),'words; no voice for',{w for _,w,_ in L}-set(V),'; to record',len(todo())); print([t for _,_,t in L if '{' in t])
    if c=='render':
        import multiprocessing as mp
        os.makedirs(CACHE,exist_ok=True); n=int(sys.argv[2]) if len(sys.argv)>2 else 4; j=todo(); ps=[mp.Process(target=work,args=(j,i,n)) for i in range(n)]; [p.start() for p in ps]; [p.join() for p in ps]; print('left',len(todo()))
    if c=='pack': pack()
    if c=='check': check(*map(int,sys.argv[2:4]))
