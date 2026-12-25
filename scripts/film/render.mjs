// scènes opnemen: node render.mjs <werker> scene scene ...  (elk beeld -> ffmpeg)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { spawn } from 'node:child_process'; const { chromium }=createRequire(import.meta.url)('playwright');
const [wk,...q]=process.argv.slice(2); const D=process.env.FILM_DIR+'/film'+(process.env.TAAL==='en'?'_en':'')+'/'; for(const d of ['clips','prof']) fs.mkdirSync(D+d,{recursive:true});
const c=await chromium.launchPersistentContext(D+'prof/'+wk,{viewport:{width:1280,height:720},args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
for(const id of q){ const lock=D+`clips/${id}.lock`; try{ fs.writeFileSync(lock,wk,{flag:'wx'}); }catch{ continue; } if(fs.existsSync(D+`clips/${id}.mp4`)) continue;
  const p=await c.newPage(); p.on('pageerror',(e)=>console.log('[fout]',id,String(e.stack||e).slice(0,400))); p.on('console',(m)=>{ if(m.type()==='error'||/geen cue/.test(m.text())) console.log('[pagina]',id,m.text().slice(0,200)); });
  await p.goto('http://localhost:'+(process.env.PORT||8123)+'/film/page.html'); await p.waitForFunction(()=>window.__ready,null,{timeout:60000}); const L=await p.evaluate(()=>film.init()); const n=L.find((x)=>x.id===id).n; await p.evaluate((i)=>film.open(i),id);
  const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','ultrafast','-crf','14','-pix_fmt','yuv420p','-threads','1',D+`clips/${id}.tmp.mp4`],{stdio:['pipe','inherit','inherit']}); const t0=Date.now();
  for(let f=0;f<n;f++){ const b=Buffer.from(await p.evaluate((q)=>film.frame(q),f),'base64'); if(!ff.stdin.write(b)) await new Promise((r)=>ff.stdin.once('drain',r)); if(f%240===239) console.log(id,f+1,'/',n,Math.round((Date.now()-t0)/(f+1)),'ms/beeld'); }
  const alles=fs.readFileSync(D+'timeline.json','utf8'); const mis=(await p.evaluate(async()=>[...(await import('/film/lib.js')).missing])).filter((x)=>!alles.includes(x)); // (ondertitels zijn al Engels) if(mis.length) console.log('ONVERTAALD',id,JSON.stringify(mis));
  ff.stdin.end(); await new Promise((r)=>ff.on('close',r)); fs.renameSync(D+`clips/${id}.tmp.mp4`,D+`clips/${id}.mp4`); fs.unlinkSync(lock); console.log('KLAAR',id,n,'beelden',Math.round((Date.now()-t0)/1000),'s'); await p.close(); }
await c.close();
