# tijdlijn: duur per zin (echte stem als ze er is, anders geschat), scènes, ondertitels
import json,os,re,subprocess
HIER=os.path.dirname(os.path.abspath(__file__)); D_=os.environ['FILM_DIR']; EN='_en' if os.environ.get('TAAL')=='en' else ''; F=D_+'/film'+EN; os.makedirs(F,exist_ok=True)
d=json.load(open(f'{HIER}/script{EN}.json')); V=f'{D_}/tts/out{EN}'
LEAD={'punt':0.45,'bouwwerk':0.5,'heuvel':1.2,'proloog':1.5,'titel':0.75,'monument':1.4,'clans':1.3,'overzicht':0.3,'slot':0.7}
CH={}
TAIL={'monument':1.3,'titel':1.5,'punt':1.1,'heuvel':0.9,'relikwie':0.7,'slag':1.0,'bouwwerk':0.7,'slagvallei':0.7,'karavaan':0.9,'clans':0.7,'paden':0.8,'priester':1.0,'edelman':0.8,'uitdaging':0.9,'avondklok':0.5,'overzicht':6.4,'slot':6.6}
def dur(x):
    f=f"{V}/{x['id']}.wav"
    if os.path.exists(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
    return len(x['t'].split())/2.25+0.5
def words(x,D):
    f=f"{V}/{x['id']}.words.json"
    if os.path.exists(f): return json.load(open(f))
    w=x['t'].split(); n=sum(len(a)+2 for a in w); c=0; o=[]
    for a in w: o.append([a,c/n*(D-0.3),(c+len(a))/n*(D-0.3)]); c+=len(a)+2
    return o
sc=[]
for x in d:
    if not sc or sc[-1]['id']!=x['sc']: sc.append({'id':x['sc'],'lines':[]})
    sc[-1]['lines'].append(x)
T=0; out=[]
for s in sc:
    t=LEAD.get(s['id'],CH.get(s['id'],0.35)); L=[]; subs=[]
    for i,x in enumerate(s['lines']):
        D=dur(x); W=[[a,round(b+t,2),round(c+t,2)] for a,b,c in words(x,D)]
        L.append({'id':x['id'],'a':round(t,3),'b':round(t+D,3),'w':W})
        # ondertitels: stukken van hooguit 90 tekens, op leestekens
        sent=[]; cur=[]
        for w in W:
            cur.append(w)
            if re.search(r'[.?!]$',w[0]): sent.append(cur); cur=[]
        if cur: sent.append(cur)
        ln=lambda p:len(' '.join(q[0] for q in p)); parts=[]
        for p in sent:
            if ln(p)>92: # lange zin: op een komma, zo dicht mogelijk bij het midden
                ks=[k for k in range(2,len(p)-2) if p[k][0].endswith(',')] or [len(p)//2]
                k=min(ks,key=lambda k:abs(ln(p[:k+1])-ln(p)/2)); sp=[p[:k+1],p[k+1:]]
            else: sp=[p]
            for q in sp:
                if parts and ln(parts[-1])+ln(q)<62 and q is not sp[-1] or (parts and ln(parts[-1])+ln(q)<62 and len(sp)==1): parts[-1]=parts[-1]+q
                else: parts.append(q)
        for k,p in enumerate(parts): subs.append({'a':round(p[0][1]-0.08,2),'b':round((parts[k+1][0][1]-0.1) if k+1<len(parts) else t+D+0.35,2),'s':' '.join(q[0] for q in p)})
        t+=D+(0.4 if i+1<len(s['lines']) else 0)
    for x,y in zip(subs,subs[1:]): x['b']=round(min(x['b'],y['a']-0.02),2) # nooit twee ondertitels door elkaar
    dur_=t+TAIL.get(s['id'],0.4); n=round(dur_*24); out.append({'id':s['id'],'t0':T/24,'dur':n/24,'frames':n,'lines':L,'subs':subs}); T+=n
json.dump({'lang':os.environ.get('TAAL','nl'),'scenes':out,'frames':T},open(F+'/timeline.tmp','w'),ensure_ascii=False); os.replace(F+'/timeline.tmp',F+'/timeline.json')
print('duur',round(T/24/60,2),'min',T,'beelden'); print(' '.join(f"{s['id']}:{s['dur']:.1f}" for s in out))
