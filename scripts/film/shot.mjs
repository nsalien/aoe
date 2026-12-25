// proefbeelden: node shot.mjs scene t1,t2,... [voorloop in beelden]
import { createRequire } from 'node:module'; import fs from 'node:fs'; const { chromium }=createRequire(import.meta.url)('playwright');
const [id,ts,lead='1']=process.argv.slice(2); const b=await chromium.launch({args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']}); 
const c=await b.newContext({viewport:{width:1280,height:720}}); const p=await c.newPage(); p.on('console',(m)=>{ if(['error','warning'].includes(m.type())) console.log('[pagina]',m.text().slice(0,300)); }); p.on('pageerror',(e)=>console.log('[fout]',String(e.stack||e).slice(0,700)));
await p.goto('http://localhost:'+(process.env.PORT||8123)+'/film/page.html'); await p.waitForFunction(()=>window.__ready,null,{timeout:30000}).catch(async()=>console.log('niet klaar')); 
await p.evaluate(()=>film.init()); let t0=Date.now(); await p.evaluate((i)=>film.open(i),id); console.log('open',Date.now()-t0,'ms');
for(const t of ts.split(',')){ const f=Math.round(Number(t)*24); let d; t0=Date.now(); const L=Number(lead); for(let k=Math.max(0,f-L);k<=f;k++) d=await p.evaluate((q)=>film.frame(q),k); fs.writeFileSync(`${process.env.FILM_DIR||'.'}/${id}_${t}.jpg`,Buffer.from(d,'base64')); console.log(t,Math.round((Date.now()-t0)/(L+1)),'ms/beeld',JSON.stringify(await p.evaluate(()=>{const s=film.stats();return {p:s.pending,c:s.cached,full:s.full,ff:s.figFull,w:s.workers};}))); }
await b.close();
