// steden laten groeien volgens de echte spelregels (botbrein), momentopnames bewaren
import fs from 'node:fs';
const R=new URL('../../',import.meta.url).pathname; const OUT=process.env.FILM_DIR+'/film/data/'; fs.mkdirSync(OUT,{recursive:true});
const S=await import(R+'public/shared/sim.js'); const B=await import(R+'functions/lib/botbrain.js'); const RU=await import(R+'public/shared/rules.js');
const [civ,seed,days,every]=[process.argv[2],Number(process.argv[3]),Number(process.argv[4]||16),Number(process.argv[5]||0)];
const T0=1.7e12; const s=S.newTownState(T0,civ); S.ensureTerritory(s,seed); s.bot={v:2};
const H=3600e3; const snaps=[]; let last=0; const ages={};
for(let t=T0;t<=T0+days*24*H;t+=H/2){ S.advance(s,t,1); B.botEconomy(s,1,{lvl:3,nobles:true,peace:false});
  // geen overvallen in deze film-stad
  if(s.terr&&s.terr.camp){ s.terr.camp.next=t+1e12; s.terr.camp.raid=null; }
  const a=S.age(s); if(!ages[a]) ages[a]=(t-T0)/24/H;
  if(every && (t-T0)>=last){ last+=every*H; snaps.push(structuredClone(s)); } }
fs.writeFileSync(`${OUT}${civ}-${seed}.json`,JSON.stringify({final:s,snaps}));
const n={}; for(const b of s.buildings) n[b.type]=(n[b.type]||'')+b.level;
console.log(civ,seed,'tijdperken',JSON.stringify(ages),'gebouwen',JSON.stringify(n),'leger',JSON.stringify(s.units),'poorten',(s.gates||[]).length,'muren',(s.walls||[]).length);
