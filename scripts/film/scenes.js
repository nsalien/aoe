import { L,V,S3,FX,A,FIG,SIM,FB,WG,TR,R,toW,town,world,Battle,cam,kf,show,fig,load,T } from './main.js';
const { g,W,H,TOP,VH,BOT,cl,lerp,ease,eo,back,vis,txt,ic,seal,card,nieuw,chapter,vignette,shade,panel,bar,gold,measure }=L;
const MX=W/2, MY=TOP+VH/2; const C0='#2e6fb5', C1='#c0392b'; // de twee clans
const norm=(s)=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
// tijdstip van een woord in een zin (n-de keer)
let CU=null; export const setCues=(q)=>{ CU=q; }; // Engelse versie: welk woord hoort bij dit tijdstip (taal_en.json)
export function cue(tl,id,word,n=1){ const l=tl.lines.find((x)=>x.id===id); if(!l) return 0; if(!word) return l.a; if(CU){ const q=CU[`${id}|${word}${n>1?'|'+n:''}`]; if(q==null) console.warn('geen vertaalde cue',id,word); else { const [w,k]=q.split('|'); word=w; n=Number(k)||1; } } const w0=norm(word); for(const w of l.w) if(norm(w[0]).startsWith(w0)&&--n===0) return w[1]; console.warn('geen cue',id,word); return l.a; }
const end=(tl,id)=>tl.lines.find((x)=>x.id===id).b;
const CIVS=['greek','egypt','yamato','babylon','persia','chinese','turks','vikings'];
const SEED={greek:107,egypt:114,yamato:121,babylon:128,persia:135,chinese:142,turks:149,vikings:156};
const NAAM={greek:'Grieken',egypt:'Egyptenaren',yamato:'Yamato',babylon:'Babyloniërs',persia:'Perzen',chinese:'Chinezen',turks:'Turken',vikings:'Vikingen'};
const HEER={greek:'Leonidas',egypt:'Nefertari',yamato:'Himiko',babylon:'Hammurabi',persia:'Kyros',chinese:'Wu Zetian',turks:'Süleyman',vikings:'Ragnhild'};
const STAD={greek:'Olympia',egypt:'Zonnestad',yamato:'Kersenburcht',babylon:'Tuinstad',persia:'Rozenpoort',chinese:'Drakenstad',turks:'Halvemaan',vikings:'Noordfjord'};
// ---------- stad ----------
const setHour=(h)=>{ V.hour=h; for(const v of [T.town,T.world,T.siege]) if(v) v.lightSecond=-1; };
async function openTown(civ,{snap=null,age=null,mod=null,color=C1,name=null}={}){ const d=await load(name||`${civ}-${SEED[civ]}`); let s=snap!=null?d.snaps[snap]:d.final; if(age){ s=d.snaps.find((x)=>SIM.age(x)===age)||s; } if(mod) mod(s,d); s.field=s.field||[]; const v=town(); v.sel=null; v.squads.clear(); v.prevLevels=null; v.fireworks=[]; v.calm=false; v.setTown(SEED[civ],color); v.prevHarvests=null; v.walkers=[]; v.setState(s); v.prevLevels=null; V.now=s.t; return {v,s,d,t0:s.t}; }
function drawTown(o,t,dt){ V.now=o.t0+t*1000; o.v.draw(V.vt,dt,V.now); show(o.v); }
const reveal=(s)=>{ s.terr.ex=TR.exEncode(new Uint8Array(Math.ceil(TR.T_W*TR.T_W/8)).fill(255)); };
const put=(s,type,level,rm=[])=>{ s.buildings=s.buildings.filter((b)=>!rm.includes(b.type)); const z=R.BUILDINGS[type].size; const id=Math.max(...s.buildings.map((b)=>b.id))+1; const c=[]; for(let i=-3;i<15;i++)for(let j=-3;j<15;j++) if(SIM.canPlaceAt(s,type,i,j)) c.push([i,j]); if(!c.length){console.warn('geen plek',type);return null;} c.sort((a,b)=>Math.hypot(a[0]+z/2-6,a[1]+z/2-8)-Math.hypot(b[0]+z/2-6,b[1]+z/2-8)); const b={id,type,x:c[0][0],y:c[0][1],level}; s.buildings.push(b); return b; };
const bld=(s,type,n=0)=>s.buildings.filter((b)=>b.type===type)[n]; const ctr=(b)=>{ const z=R.BUILDINGS[b.type].size; return [b.x+z/2,b.y+z/2]; };
// ---------- wereld ----------
const WS=303, SZ=56; let seats=null;
function seatList(){ if(seats) return seats; const ter=WG.generateTerrain(WS,SZ); const tk=[]; seats=[]; for(const sd of [0,1]) for(const p of WG.clanSeats(WS,SZ,sd)){ const q=WG.findSpot(ter,p.x,p.y,tk,4); tk.push(q); seats.push({...q,side:sd}); } return seats; }
const ORDER=['greek','persia','chinese','vikings','egypt','babylon','turks','yamato'];
const DAY=86400000;
const CAMPS=(now)=>{ const ter=WG.generateTerrain(WS,SZ); const tk=seatList().map((q)=>({x:q.x,y:q.y})); const out=[]; const pts=[[28,20],[36,30],[20,34],[30,38],[14,24],[40,16],[24,12],[44,38],[10,40],[33,47]]; pts.forEach(([x,y],i)=>{ const q=WG.findSpot(ter,x,y,tk,4); if(q){tk.push(q); out.push({id:i+1,x:q.x,y:q.y,level:[3,4,3,5,2,2,1,1,2,1][i],born:now-[5,8,2,7,1.5,.4,3,1,.3,2][i]*DAY,extra:null});} }); return out; };
function towns(){ return seatList().map((q,i)=>{ const c=ORDER[i]; return { id:i+1,x:q.x,y:q.y,name:STAD[c],player:HEER[c],playerId:i+1,teamId:q.side+1,civ:c,age:5,wall:5,buildings:40,monument:i%3===0?3:0,score:9800-i*437,online:false,peaceEnd:0,side:q.side}; }); }
const TEAMS=[{id:1,name:'De Gouden Leeuwen',color:C0},{id:2,name:'De Rode Adelaars',color:C1}];
function openWorld({camps=null,empty=false,hill=null,relics=[],moves=[],quests=null,marches=[],me=1}={}){ const w=world(); const now=V.now; const tw=empty?[]:towns(); w.setWorld(WS,SZ); w.speed=1; w.stil=false; w.bakedKey=null; w.bakeInfo=null; w.job=null; w.quests=[]; w.questMarches=[]; if(quests) w.setQuests(quests); w.setData({towns:tw,camps:camps===null?(empty?[]:CAMPS(now)):camps,teams:TEAMS,hill:{hill,relicTowns:relics,moves,seen:{}}},me,1); w.cam.bounds=null; w.selected=null; w.focusA=0; w.lines=null; w.marches=[]; w.setMarches(marches); return {w,t0:now,tw,all:tw}; }
async function trees(w){ for(let i=0;i<40&&w.treeCheck;i++){ V.vt+=3000; w.draw(V.vt,16,V.now); for(let k=0;k<60&&S3.stats().pending;k++) await new Promise((r)=>setTimeout(r,50)); await new Promise((r)=>setTimeout(r,30)); } }
function drawWorld(o,t,dt,sp=1){ V.now=o.t0+t*1000*sp; o.w.draw(V.vt,dt,V.now); show(o.w); }
const mar=(o,id,kind,from,to,p0,secs,extra={})=>{ const a=typeof from==='number'?o.tw[from-1]:from; const b=typeof to==='number'?o.tw[to-1]:to; const dur=secs*1000; const own=a.id===1&&!extra.ghost; return { id,kind,status:'out',own,ally:a.teamId===1,player:a.player||'',teamId:a.teamId,from:{id:a.id,name:a.name,x:a.x,y:a.y,kind:'town'},to:{id:b.id,name:b.name,x:b.x,y:b.y,kind:b.kind||'town'},units:{spear:40,sword:30,archer:30,...(extra.units||{})},res:extra.res||null,departAt:o.t0-p0*dur,arriveAt:o.t0+(1-p0)*dur,...extra.m }; };
// ---------- slagen ----------
const TK={ironbound:0};
async function siege({civD,civA,att,def,wall=4,skip=0,color=[C0,C1],towers=true,dir={x:-1,y:0.15},prep=null,seedT=null,kind='town',even=0,aiA=true,aiD=true}){ const b=T.battle||(T.battle=new Battle()); const now=V.now; let o; const lab={att:{name:'A',color:color[0]},def:{name:'B',color:color[1]}};
  if(kind==='town'){ const d=await load(`${civD}-${SEED[civD]}`); const s=d.final; const w=s.buildings.find((q)=>q.type==='wall'); w.level=wall; s.wallHp=100; if(!towers) s.buildings=s.buildings.filter((q)=>q.type!=='tower'); if(prep) prep(s); o={kind:'town',town:s,townId:SEED[civD],view:{seed:s.terr.seed,buildings:s.buildings,walls:s.walls,gates:s.gates,cl:s.terr.cl,lots:s.terr.lots,civ:civD}}; }
  else o={kind,campSeed:seedT||81234,view:{camp:true,field:kind==='field',seed:seedT||81234}};
  const st=FB.createBattle({now,kind:o.kind,town:o.town,townId:o.townId,campSeed:o.campSeed,att,defGroups:[{key:'home',units:def}],dir,smithyA:4,smithyD:4,techA:{},techD:{},civA,civD,aiAtt:aiA,aiDef:aiD,even}); st.meta={view:o.view,att:lab.att,def:lab.def}; b.side=0; b.set(st); if(skip) b.skip(skip); b.t0=st.t; V.now=st.t; return b; }
function drawBattle(b,t,dt,sp=1){ V.now=b.t0+t*1000*sp; b.draw(V.now,dt); show(b.view); }
const mid=(b,s)=>{ const u=b.state.units.filter((q)=>q.s===s&&q.hp>0&&q.k!=='tower'); if(!u.length) return b._m&&b._m[s]||[b.state.plaza.x,b.state.plaza.y]; let x=0,y=0; for(const q of u){const p=b.pos(q);x+=p.x;y+=p.y;} const r=[x/u.length,y/u.length]; (b._m=b._m||{})[s]=r; return r; };
// camera die zacht het strijdgewoel volgt
function follow(b,z,k=0.5,dy=0){ const a=mid(b,0),d=mid(b,1); const x=lerp(a[0],d[0],k),y=lerp(a[1],d[1],k); if(!b._c) b._c=[x,y]; b._c[0]+=(x-b._c[0])*0.04; b._c[1]+=(y-b._c[1])*0.04; cam(b.view,b._c[0],b._c[1],z,dy); }
// ---------- toneel (donkere achtergrond met licht) ----------
function stage(t,c1='#3a2615',c2='#0c0703'){ const q=g.createRadialGradient(MX,MY+60,60,MX,MY,1150); q.addColorStop(0,c1); q.addColorStop(1,c2); g.fillStyle=q; g.fillRect(0,TOP,W,VH); g.save(); g.globalCompositeOperation='lighter'; for(let i=0;i<70;i++){ const h=(n)=>{const s=Math.sin(i*127.1+n*311.7)*43758.5;return s-Math.floor(s);}; const y=BOT-((h(1)*VH+t*(14+h(2)*30))%VH); const x=h(3)*W+Math.sin(t*0.5+i)*30; g.fillStyle=`rgba(255,${170+h(4)*60|0},90,${0.12+0.35*h(5)*(0.5+0.5*Math.sin(t*2+i))})`; g.beginPath(); g.arc(x,y,1.2+h(6)*2.2,0,7); g.fill(); } g.restore(); }
const spot=(x,y,rx,a=0.5)=>{ const q=g.createRadialGradient(0,0,0,0,0,1); q.addColorStop(0,`rgba(255,214,130,${a})`); q.addColorStop(1,'rgba(255,214,130,0)'); g.save(); g.translate(x,y); g.scale(rx,rx*0.38); g.fillStyle=q; g.beginPath(); g.arc(0,0,1,0,7); g.fill(); g.restore(); };
const arrow=(x0,y0,x1,y1,col,w=8,f=1)=>{ if(f<=0)return; const a=Math.atan2(y1-y0,x1-x0); const l=Math.hypot(x1-x0,y1-y0)*f; g.save(); g.translate(x0,y0); g.rotate(a); g.strokeStyle='rgba(0,0,0,0.5)'; g.lineWidth=w+6; g.lineCap='round'; g.beginPath(); g.moveTo(0,0); g.lineTo(l-w*2,0); g.stroke(); g.strokeStyle=col; g.lineWidth=w; g.stroke(); g.fillStyle=col; g.beginPath(); g.moveTo(l,0); g.lineTo(l-w*3.4,-w*2); g.lineTo(l-w*3.4,w*2); g.closePath(); g.fill(); g.restore(); };
const flash=(t,a,k=0.8,d=0.6)=>{ const f=t-a; if(f<0||f>d) return; g.save(); g.globalCompositeOperation='lighter'; g.fillStyle=`rgba(255,214,140,${k*0.5*(1-f/d)*(1-f/d)})`; g.fillRect(0,TOP,W,VH); g.restore(); };
const clock=(x,y,r,f,label,a=1)=>{ if(a<=0)return; g.save(); g.globalAlpha=a; g.shadowColor='rgba(0,0,0,.6)'; g.shadowBlur=30; g.fillStyle='rgba(30,19,9,0.92)'; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); g.shadowColor='transparent'; g.lineWidth=r*0.13; g.strokeStyle='rgba(120,85,35,0.6)'; g.beginPath(); g.arc(x,y,r*0.86,0,7); g.stroke(); g.strokeStyle='#f3c554'; g.beginPath(); g.arc(x,y,r*0.86,-Math.PI/2,-Math.PI/2+Math.PI*2*cl(f)); g.stroke(); const uu=/u$/.test(label); txt(uu?label.slice(0,-1):label,x,y+r*(uu?0.12:0.17),r*(uu?0.72:0.5),{fill:'gold'}); if(uu) txt('uur',x,y+r*0.46,r*0.24,{font:'Inter',w:700,fill:'#f4dfae',sh:0.3}); g.restore(); };

const Q={setHour,openTown,drawTown,reveal,put,bld,ctr,openWorld,trees,drawWorld,mar,siege,drawBattle,mid,follow,stage,spot,arrow,flash,clock,cue,end,seatList,towns,CAMPS,TEAMS,NAAM,HEER,STAD,ORDER,SEED,MX,MY,C0,C1,DAY,WS,SZ};
// welke film? page.html?film=kerst = het kerstverhaal (kerst.js), anders de film van seizoen 2
export const scenes=(await import(new URLSearchParams(location.search).get('film')==='kerst'?'./kerst.js':'./kort.js')).make(Q);
