# neemt een scène op zodra al haar zinnen goed ingesproken zijn
import json,os,subprocess,sys,time
HIER=os.path.dirname(os.path.abspath(__file__)); D=os.environ['FILM_DIR']; os.chdir(D+'/film'); wk=sys.argv[1]; d=json.load(open(HIER+'/script.json')); order=[]; L={}
for x in d:
    if x['sc'] not in L: order.append(x['sc']); L[x['sc']]=[]
    L[x['sc']].append(x['id'])
while True:
    try: log=json.load(open('../tts/out/log.json'))
    except Exception: log={}
    todo=[s for s in order if not os.path.exists(f'clips/{s}.mp4')]
    if not todo: break
    ready=[s for s in todo if not os.path.exists(f'clips/{s}.lock') and all(i in log and log[i]['score']>=0.95 for i in L[s])]
    if not ready: time.sleep(4); continue
    subprocess.run(['python3',HIER+'/timeline.py'],stdout=subprocess.DEVNULL); print(time.strftime('%H:%M:%S'),wk,'begint',ready[0],flush=True)
    subprocess.run(['nice','-n','5','node',HIER+'/render.mjs',wk,ready[0]])
print(wk,'klaar')
