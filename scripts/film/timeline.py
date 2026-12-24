# tijdlijn: duur per zin (echte stem als ze er is, anders geschat), scènes, ondertitels
import json,os,re,subprocess
import sys; HIER=os.path.dirname(os.path.abspath(__file__)); D_=os.environ['FILM_DIR']
d=json.load(open(HIER+'/script.json')); V=D_+'/tts/out'
LEAD={'proloog':2.6,'titel':1.2,'overzicht':0.8,'finale':1.0,'slot':1.0}
CH={'stad':2.0,'volk':2.0,'gebied':2.0,'leger':2.0,'wereld':2.0,'slag':2.0,'priester':2.0,'edelman':2.0,'clans':2.0,'buffs':2.0,'monument':2.0,'avondklok':2.0}
TAIL={'proloog':0.6,'titel':3.4,'overzicht':21,'slot':8.5,'relikwie':1.6,'edelman':0.9,'slag':0.9,'priester':0.9,'finale':1.2}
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
    t=LEAD.get(s['id'],CH.get(s['id'],0.45)); L=[]; subs=[]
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
        t+=D+(0.55 if i+1<len(s['lines']) else 0)
    dur_=t+TAIL.get(s['id'],0.45); n=round(dur_*24); out.append({'id':s['id'],'t0':T/24,'dur':n/24,'frames':n,'lines':L,'subs':subs}); T+=n
json.dump({'scenes':out,'frames':T},open(D_+'/film/timeline.tmp','w'),ensure_ascii=False); os.replace(D_+'/film/timeline.tmp',D_+'/film/timeline.json')
print('duur',round(T/24/60,2),'min',T,'beelden'); print(' '.join(f"{s['id']}:{s['dur']:.1f}" for s in out))
