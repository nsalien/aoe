# De verteller: elke zin inspreken met VoxCPM2 en meteen nakijken met Whisper (tekst, toonhoogte, tempo). r1.wav = voorbeeld van de ontworpen
# stem: maak er een met een omschrijving vooraan in de tekst ('(very deep, resonant, epic narrator)…') en kies op toonhoogte (80-100 Hz).
import time,torch,soundfile as sf,numpy as np,sys,json,re,os,librosa,difflib
HIER=os.path.dirname(os.path.abspath(__file__)); os.chdir(os.environ['FILM_DIR']+'/tts'); EN='_en' if os.environ.get('TAAL')=='en' else ''; OUT='out'+EN; os.makedirs(OUT,exist_ok=True)
torch.set_num_threads(4)
from voxcpm import VoxCPM
from faster_whisper import WhisperModel
m=VoxCPM.from_pretrained('model',load_denoiser=False,optimize=False,device='cpu'); sr=m.tts_model.sample_rate
for _n in ('base_lm','residual_lm'): getattr(m.tts_model,_n).setup_cache(1,640,'cpu',torch.bfloat16)
wh=WhisperModel('whisper',device='cpu',compute_type='int8',cpu_threads=4)
STYLE={'proloog':'low, mysterious, epic storyteller','monument':'powerful, epic narrator, brisk pace','heuvel':'grand, powerful, epic narrator, brisk pace','relikwie':'intense, epic narrator, steady pace','slag':'intense, commanding, fiery battle narrator, brisk pace','priester':'warm, solemn, reverent storyteller, steady pace','edelman':'dark, menacing storyteller, steady pace','buffs':'grand, exciting, epic herald, brisk pace','punt':'low, deep, solemn, powerful epic narrator, steady pace','bouwwerk':'grand, exciting, epic herald, brisk pace','slagvallei':'intense, commanding, epic herald, brisk pace','karavaan':'grand, exciting, epic herald, brisk pace','uitdaging':'grand, exciting, epic herald, brisk pace','avondklok':'calm, soothing storyteller, steady pace','slot':'inspiring, powerful epic narrator'}
if EN: # (Whisper schrijft cijfers, de tekst woorden)
    NUM={'2':'two','4':'four','5':'five','6':'six','8':'eight','24':'twenty four','20':'twenty','3':'three','1':'one','9':'nine'}
    def norm(s):
        s=s.lower().replace('%',' percent').replace('-',' ').replace("'",''); s=re.sub(r'\bclones?\b',lambda q:'clans' if q[0].endswith('s') else 'clan',s); o=[]
        for w in re.sub(r"[^\w ]",' ',s).split(): o+=NUM.get(w,w).split()
        return o
else:
    NUM={'2':'twee','4':'vier','5':'vijf','6':'zes','8':'acht','10':'tien','15':'vijftien','20':'twintig','24':'vierentwintig','30':'dertig','50':'vijftig','70':'zeventig','0':'nul','3':'drie'}
    def norm(s):
        s=s.lower().replace('%',' procent').replace('é','e').replace('ë','e').replace('-',' '); s=re.sub(r'\bkl[aeè]+n(ts?|s)?\b',lambda q:'clans' if q[0].endswith('s') else 'clan',s); o=[]
        for w in re.sub(r"[^\w ]",' ',s).split(): o.append(NUM.get(w,w))
        return o
def krap(w,mx=0.46): # stiltes langer dan mx inkorten (met een zachte overgang)
    iv=librosa.effects.split(w,top_db=36,frame_length=2048,hop_length=512); o=[]; m2=int(mx*sr)
    for k,(a,b) in enumerate(iv):
        if k:
            p=iv[k-1][1]; gap=a-p
            if gap>m2: h=m2//2; g=w[p:p+h].copy(); q=w[a-h:a].copy(); n=min(960,h); g[-n:]*=np.linspace(1,0,n); q[:n]*=np.linspace(0,1,n); o+=[g,q]
            else: o.append(w[p:a])
        o.append(w[a:b])
    return np.concatenate([w[:iv[0][0]]]+o+[w[iv[-1][1]:]]) if len(iv) else w
import subprocess
def vlot(w,k=1.07): # iets vlotter, zelfde toonhoogte
    r=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af',f'atempo={k}','-f','f32le','-'],input=w.astype(np.float32).tobytes(),capture_output=True).stdout
    return np.frombuffer(r,np.float32).copy()
D=json.load(open(f'{HIER}/script{EN}.json')); only=set(sys.argv[1:]); log=json.load(open(OUT+'/log.json')) if os.path.exists(OUT+'/log.json') else {}
for x in D:
    if only and x['id'] not in only: continue
    if not only and x['id'] in log and log[x['id']]['score']>=0.95: continue
    st=STYLE.get(x['sc'],'confident, epic storyteller, expressive, brisk steady pace'); t=(x.get('say') or x['t']).replace('...',' …'); best=None; nw=len(x['t'].split())
    base=int(os.environ.get('SEED','1'))
    for k in range(base,base+4):
        torch.manual_seed(k*101+len(t)); t0=time.time()
        w=np.asarray(m.generate(text=f"({st}, deep voice){t}",reference_wav_path='r1.wav',cfg_value=2.0,inference_timesteps=10,retry_badcase=False,max_len=int(nw/1.25*6.25)+30)).reshape(-1)
        w,_=librosa.effects.trim(w,top_db=42,frame_length=2048,hop_length=256); w=krap(w); rt=nw/(len(w)/sr); w=vlot(w) if rt<2.35 else vlot(w,max(0.82,2.62/rt)) if rt>2.75 else w; y=librosa.resample(w,orig_sr=sr,target_sr=16000)
        seg,_i=wh.transcribe(y,language='en' if EN else 'nl',beam_size=3,word_timestamps=True); W=[(q.word.strip(),q.start,q.end) for s in seg for q in s.words]; h=' '.join(q[0] for q in W)
        a,b=norm(x['t']),norm(h); r=difflib.SequenceMatcher(None,a,b).ratio(); cr=difflib.SequenceMatcher(None,''.join(a),''.join(b),autojunk=False).ratio(); r=max(r,1.0 if cr>=0.985 else 0.96 if cr>=0.97 else 0); f0,_v,_p=librosa.pyin(y,fmin=50,fmax=320,sr=16000,frame_length=2048); v=f0[~np.isnan(f0)]; md=float(np.median(v)) if len(v) else 0; rate=nw/(len(w)/sr)
        sc=r-(0.25 if not 66<=md<=118 else 0)-(0.12 if rate>2.9 else 0)-(0.12 if rate<1.5 and nw>9 else 0)
        print('ZIN',x['id'],k,'match %.2f F0 %.0f tempo %.2f duur %.1f score %.2f (%.0fs)'%(r,md,rate,len(w)/sr,sc,time.time()-t0),'' if r>0.96 else '| '+h,flush=True)
        if best is None or sc>best[0]:
            best=(sc,w,W,dict(score=sc,match=r,f0=md,rate=rate,seed=k,dur=len(w)/sr,heard=h))
        if sc>=0.95: break
    if x['id'] in log and log[x['id']]['score']>=best[0]: print('  vorige was beter'); continue
    sf.write(f"{OUT}/{x['id']}.wav",best[1],sr)
    # woordtijden: gehoorde woorden op de echte tekst leggen
    T=x['t'].split(); A=[' '.join(norm(q)) for q in T]; B=[' '.join(norm(q[0])) for q in best[2]]; tm=[None]*len(T)
    for op in difflib.SequenceMatcher(None,A,B,autojunk=False).get_opcodes():
        if op[0]=='equal':
            for i,j in zip(range(op[1],op[2]),range(op[3],op[4])): tm[i]=(best[2][j][1],best[2][j][2])
    dur=len(best[1])/sr; i=0
    while i<len(T):
        if tm[i] is None:
            j=i
            while j<len(T) and tm[j] is None: j+=1
            a=tm[i-1][1] if i else 0; b=tm[j][0] if j<len(T) else dur; n=j-i
            for q in range(i,j): tm[q]=(a+(b-a)*(q-i)/n,a+(b-a)*(q-i+1)/n)
            i=j
        else: i+=1
    json.dump([[q,float(a),float(b)] for q,(a,b) in zip(T,tm)],open(f"{OUT}/{x['id']}.words.json",'w'),ensure_ascii=False); log[x['id']]=best[3]; json.dump(log,open(OUT+'/log.json','w'),ensure_ascii=False,indent=1)
print('ALLES KLAAR',flush=True)
