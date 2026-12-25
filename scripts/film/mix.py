# stem + muziek per scène + zware klappen, met de muziek zachter onder de stem
import json,subprocess,numpy as np,soundfile as sf,os
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
HIER=os.path.dirname(os.path.abspath(__file__)); D_=os.environ['FILM_DIR']; EN_='_en' if os.environ.get('TAAL')=='en' else ''; os.chdir(D_+'/film'+EN_); SR=48000; TL=json.load(open('timeline.json')); N=int(TL['frames']/24*SR)+SR
S={s['id']:s for s in TL['scenes']}; at=lambda i:S[i]['t0']; en=lambda i:S[i]['t0']+S[i]['dur']
EN=json.load(open(HIER+'/taal_en.json'))['cues'] if TL.get('lang')=='en' else None
def cue(l,w=None,n=1):
    if EN and w: w,n=(EN[f"{l}|{w}"+(f"|{n}" if n>1 else '')].split('|')+[1])[:2]; n=int(n)
    for s in TL['scenes']:
        for x in s['lines']:
            if x['id']==l:
                if not w: return s['t0']+x['a']
                for q in x['w']:
                    if q[0].lower().startswith(w):
                        n-=1
                        if n==0: return s['t0']+q[1]
def dec(f,ss,d):
    r=subprocess.run(['ffmpeg','-v','error','-ss',str(max(0,ss)),'-t',str(d),'-i',f'../music/src/{f}.mp3','-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(r,np.float32).reshape(-1,2).astype(np.float64)
def rms(x): return np.sqrt((x**2).mean()+1e-12)
hall=cue('p3'); 
# (track, begin, einde, waar in de track, extra dB)
P=[('uprising',0,at('monument')+0.4,127-hall+0.1,0),
   ('age-of-wonder',at('monument')-0.3,en('punt')+0.7,205-(cue('h5','wint')-at('monument')),0),
   ('song-of-the-forge',at('clans')-0.2,en('slag')+0.6,62,0),
   ('light-in-dark-places-2019-remaster',at('priester')-0.4,en('priester')+0.7,max(0,52-(cue('n8','laat')-at('priester'))),0),
   ('the-illusionist',at('edelman')-0.3,en('edelman')+0.6,132-(cue('n5','vazal')-at('edelman')),0),
   ('fate-and-fortune',at('buffs')-0.1,en('karavaan')+0.7,8,-1),
   ('a-dragons-lullaby-2023',at('avondklok')-0.4,en('avondklok')+0.7,4,0),
   ('victor-lux',at('overzicht')-0.4,en('slot')+0.9,202.3-(en('slot')+0.4-at('overzicht')),0)]
M=np.zeros((N,2))
for f,a,b,ss,db in P:
    a=max(0,a); x=dec(f,ss,b-a); fi=int(SR*(0.9 if a>0 else 1.6)); fo=int(SR*1.1); k=len(x)
    if k<int((b-a)*SR)-SR: print('! te kort',f,k/SR,b-a)
    x=x*(10**((-17.5+db)/20)/rms(x)); w=np.ones(k); w[:fi]=np.sin(np.linspace(0,np.pi/2,fi))**1.2; w[-fo:]*=np.cos(np.linspace(0,np.pi/2,fo)); i=int(a*SR); x=x[:N-i]; M[i:i+len(x)]+=x*w[:len(x),None]; print(f'{f:36s} {a:6.1f}-{b:6.1f}  vanaf {ss:5.1f}')
# stem: harde medeklinkers (k, t) dempen, en elke zin even luid
from scipy.ndimage import minimum_filter1d as mnf,uniform_filter1d as unf
def zacht(x):
    x=sosfilt(butter(2,55,'hp',fs=SR,output='sos'),x-x.mean()); a=np.abs(x); e=np.sqrt(unf(x*x,int(.03*SR))); on=e>e.max()*0.06
    c=1.35*np.percentile(a[on],99.3); g=np.minimum(1,c/np.maximum(a,1e-9)); w=int(.0025*SR); g=unf(mnf(g,2*w+1),w); x=x*g
    e=np.sqrt(unf(x*x,int(.03*SR))); on=e>e.max()*0.08; x=x*(0.1/np.sqrt((x[on]**2).mean())); n=int(.012*SR); x[:n]*=np.linspace(0,1,n); x[-n:]*=np.linspace(1,0,n); return x
# stem in de tijd
V=np.zeros(N)
for s in TL['scenes']:
    for l in s['lines']:
        f=f"../tts/out{EN_}/{l['id']}.wav"
        if not os.path.exists(f): continue
        x,sr=sf.read(f); x=x if sr==SR else resample_poly(x,SR,sr); x=zacht(x); i=int((s['t0']+l['a'])*SR); V[i:i+len(x)]+=x[:N-i]
hp=butter(2,55,'hp',fs=SR,output='sos'); V=sosfilt(hp,V)
lo=sosfilt(butter(2,160,'lp',fs=SR,output='sos'),V); hi=sosfilt(butter(2,[2600,6500],'bp',fs=SR,output='sos'),V); V=V+0.22*lo+0.28*hi
# zachte compressie
env=np.sqrt(np.maximum(1e-9,sosfilt(butter(1,12,'lp',fs=SR,output='sos'),V**2))); thr=10**(-24/20); g=np.where(env>thr,(env/thr)**(-0.4),1.0); V=V*g
act=V[np.abs(V)>1e-3]; V*=10**(-15.5/20)/ (rms(V[env>10**(-38/20)]) if (env>10**(-38/20)).any() else 1)
# zaalgalm
rng=np.random.default_rng(5); n=int(2.0*SR); t=np.arange(n)/SR; ir=np.stack([rng.standard_normal(n),rng.standard_normal(n)],1)*np.exp(-t/0.42)[:,None]; ir[:int(0.022*SR)]=0; ir=sosfilt(butter(2,3400,'lp',fs=SR,output='sos'),ir,axis=0); ir/=np.sqrt((ir**2).sum(0)); wet=np.stack([fftconvolve(V,ir[:,c])[:N] for c in (0,1)],1)
VO=V[:,None]*np.ones((1,2))+0.17*wet
# muziek zakt onder de stem
e=(np.abs(V)>10**(-40/20)).astype(float); k=int(0.35*SR); from scipy.ndimage import maximum_filter1d,uniform_filter1d
e=maximum_filter1d(e[::48],size=700); e=uniform_filter1d(uniform_filter1d(e,420),260); duck=np.interp(np.arange(N),np.arange(len(e))*48,e); M*= (10**(-(duck*10.0)/20))[:,None]
# klappen
def boom(d=2.6,f0=62,f1=30,nz=0.35,seed=1):
    t=np.arange(int(d*SR))/SR; ph=2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t*5))/SR; r=np.random.default_rng(seed); n=sosfilt(butter(2,900,'lp',fs=SR,output='sos'),r.standard_normal(len(t))); return np.sin(ph)*np.exp(-t*1.9)+nz*n*np.exp(-t*7)
def whoosh(d=1.1,seed=2):
    r=np.random.default_rng(seed); t=np.linspace(0,1,int(d*SR)); n=sosfilt(butter(2,[300,2400],'bp',fs=SR,output='sos'),r.standard_normal(len(t))); return n*np.sin(np.pi*t**2.2)**2
def bell(d=5,f=196):
    t=np.arange(int(d*SR))/SR; return sum(a*np.sin(2*np.pi*f*r*t+i)*np.exp(-t*q) for i,(r,a,q) in enumerate([(0.5,.5,.5),(1,.8,.7),(1.19,.5,.9),(1.5,.35,1.1),(2,.6,1.3),(2.52,.3,1.9),(3.01,.25,2.4),(4.1,.15,3.4)]))
X=np.zeros(N)
def add(x,t,g):
    i=int(t*SR); 
    if i<0: x=x[-i:]; i=0
    x=x[:N-i]; X[i:i+len(x)]+=x*g
add(boom(3.4,70,28),cue('p3','rijken')-0.1,0.62); add(boom(3,60,30),cue('p3','seizoen')-0.05,0.35); add(whoosh(),cue('p3','rijken')-1.0,0.3)
for k,c in enumerate(['monument','heuvel','relikwie','clans','paden','slag','priester','edelman','buffs','bouwwerk','slagvallei','karavaan','avondklok','overzicht']): add(whoosh(0.9,k+3),at(c)-0.55,0.16); add(boom(2.2,54,32,0.2),at(c)+0.12,0.32)
for w,g in [(('d2','eerste'),.45),(('d2','dan'),.55),(('d5','raak'),.4),(('d6','wordt'),.45),(('d7','punt'),.5),(('n1','vier'),.4),(('n7','melding'),.3),(('n7','want'),.5),(('n8','vier'),.3),(('n5','breekt'),.4),(('n5','drie'),.42),(('n5','vazal'),.55),(('f3','rijken'),.6)]: add(boom(2.6),cue(*w)-0.25,g)
for i in range(4): add(boom(1.4,70,38,0.25),cue('h5')+0.0+i*0.3,0.3)
for i in range(4): add(boom(1.0,80,44,0.25),cue('d3','vier')-0.25+i*0.16,0.2)
for i in range(2): add(bell(1.6,660),cue('n7','melding')-0.75+i*0.16,0.1)
for i in range(3): add(bell(),at('avondklok')+0.4+i*2.4,0.07)
for nm,q in (('stem',VO),('muziek',M),('klappen',X[:,None]*0.55)): print(f'{nm:8s} piek {np.abs(q).max():.2f} op {np.abs(q).max(1).argmax()/SR if q.ndim>1 else 0:.1f}s, p99.9 {np.percentile(np.abs(q),99.9):.2f}')
def limiter(Y,c=0.86): # begrenzer met vooruitkijken: geen vervorming
    p=np.abs(Y).max(1); g=np.minimum(1,c/np.maximum(p,1e-9)); w=int(0.006*SR); from scipy.ndimage import minimum_filter1d
    g=minimum_filter1d(g,2*w+1); a=np.exp(-1/(0.12*SR)); from scipy.signal import lfilter
    # snel omlaag (door het filter), traag omhoog
    r=g.copy(); d=g[::16]; o=np.empty_like(d); v=1.0; k=np.exp(-16/(0.16*SR))
    for i,x in enumerate(d): v=x if x<v else x+(v-x)*k; o[i]=v
    r=np.minimum(np.interp(np.arange(len(g)),np.arange(len(o))*16,o),g); r=uniform_filter1d(r,w); return Y*r[:,None],r
Y=(VO+M+X[:,None]*0.55)[:int(TL['frames']/24*SR)]*0.8
Y,red=limiter(Y); print('begrenzer: hooguit %.1f dB, %.1f%% van de tijd > 3 dB'%(20*np.log10(red.min()),100*(red<0.707).mean()))
sf.write('mix_raw.wav',Y.astype(np.float32),SR); sf.write('muziek_raw.wav',(M+X[:,None]*0.55)[:len(Y)].astype(np.float32),SR)
print('piek',round(np.abs(Y).max(),2),'stem-rms',round(20*np.log10(rms(V[env>10**(-38/20)])),1))
