import * as L from './lib.js';
const V=window.__V; const {g,W,H,TOP,VH,BOT}=L;
import * as S3 from '/js/sprite3d.js'; import * as FX from '/js/fx.js'; import * as A from '/js/art.js'; import * as FIG from '/js/figures.js';
import { TownView } from '/js/town.js'; import { WorldView, WTW, WTH } from '/js/world.js'; import { bakeWorldGen } from '/js/worldmap.js'; import * as GH from '/js/groundhd.js'; import { SiegeView } from '/js/siegeview.js';
import * as SIM from '/shared/sim.js'; import * as FB from '/shared/fieldbattle.js'; import * as WG from '/shared/worldgen.js'; import * as TR from '/shared/territory.js'; import * as R from '/shared/rules.js';
import { soldierOpts, lookOf } from '/js/troops.js';
S3.setCivLook(true);
const toW=(x,y)=>({x:(x-y)*32,y:(x+y)*16});
const cache=new Map(); export const load=async(n)=>{ if(!cache.has(n)) cache.set(n,await (await fetch(`/film/data/${n}.json`)).json()); return structuredClone(cache.get(n)); };

// ---------- weergaven ----------
export const T={}; // gedeelde weergaven
function quiet(v){ v.adaptQuality=()=>{}; v.cam.quality=1; v.cam.qStill=1; v.cam.maxZoom=9; v.cam.minZoom=0.1; v.cam.bounds=null; v.cam.resize(); return v; }
function clean(v){ v.hdg=new GH.HDGround(); const d=v.hdg.draw.bind(v.hdg); v.hdg.draw=(a,b,c,e,f,h)=>d(a,b,c,e,f,h,1e9,999,false); v.drawBuildArea=()=>{}; v.drawDepositLabels=()=>{}; v.drawHover=()=>{}; const dn=v.drawNode.bind(v); v.drawNode=(...q)=>{ if(v.nodesOn) dn(...q); }; return v; }
const party=(v)=>{ v.detectUpgrades=function(){ const now=new Map(this.state.buildings.map((b)=>[b.id,b.level])); if(this.prevLevels) for(const b of this.state.buildings){ const q=this.prevLevels.get(b.id)??0; if(b.level<=q||!SIM.isPlaced(b)) continue; const z=R.BUILDINGS[b.type].size||1; const c=toW(b.x+z/2,b.y+z/2); if(b.type==='tc') this.particles.confetti(c.x,c.y-70,90); else if(q===0) this.particles.sparkle(c.x,c.y-26,14); } this.prevLevels=now; }; return v; };
export function town(){ return T.town||(T.town=party(clean(quiet(new TownView(document.getElementById('town')))))); }
export function world(){ if(T.world) return T.world; const w=T.world=quiet(new WorldView(document.getElementById('world'))); w.bakeGen=function(){ return bakeWorldGen({seed:this.seed,size:this.size,tiles:this.terrain.tiles,towns:this.towns,camps:this.places(),hill:this.hill,scale:2.7,R:9}); }; for(const k of ['drawTownLabel','drawCampLabel']){ const f=w[k].bind(w); w[k]=(...a)=>{ if(!w.stil) f(...a); }; } return w; }
// een slag die zichzelf uitvecht (of met bevelen), op de klok van de film
export class Battle{ constructor(){ this.sel=new Set(); this.targets=new Set(); this.side=0; this.manual=false; this.prev=new Map(); this.alpha=1; this.state=null; this.view=T.siege||(T.siege=clean(quiet(new SiegeView(document.getElementById('siege'),this)))); this.view.bv=this; this.view.fitLimits=()=>{}; this.view.focus=()=>{}; }
  set(st){ this.state=st; this.prev.clear(); this.view.key=null; this.view.setBattle(st); this.view.cam.bounds=null; }
  clock(){ return this.now; } isSel(u){ return this.sel.has(u.sq); } unit(id){ return this.state.units.find((u)=>u.id===id)||null; }
  pos(u){ const p=this.prev.get(u.id); return p&&this.state.over==null?{x:p.x+(u.x-p.x)*this.alpha,y:p.y+(u.y-p.y)*this.alpha}:{x:u.x,y:u.y}; }
  skip(ms){ const st=this.state; FB.stepTo(st,st.t+ms); this.prev.clear(); }
  tick(now){ const st=this.state; this.now=now; let k=0; while(st.over==null&&st.t+FB.FB.tick<=now&&k<60){ for(const u of st.units)this.prev.set(u.id,{x:u.x,y:u.y}); FB.stepTo(st,st.t+FB.FB.tick,1); k++; } this.alpha=Math.max(0,Math.min(1,(now-st.t)/FB.FB.tick)); }
  draw(now,dt){ this.tick(now); this.view.setBattle(this.state); this.view.cam.bounds=null; this.view.draw(V.vt,dt,now); } }
export function cam(v,gx,gy,z,dy=0){ const p=v===T.world?{x:(gx-gy)*WTW/2,y:(gx+gy)*WTH/2}:toW(gx,gy); v.cam.x=p.x; v.cam.y=p.y+dy; v.cam.zoom=z; }
export const kf=(t,list,e=L.ease)=>{ if(t<=list[0][0]) return list[0].slice(1); for(let i=1;i<list.length;i++) if(t<=list[i][0]){ const a=list[i-1],b=list[i]; const f=e((t-a[0])/(b[0]-a[0])); return a.slice(1).map((v,k)=>k===2?Math.exp(L.lerp(Math.log(v),Math.log(b[k+1]),f)):L.lerp(v,b[k+1],f)); } return list[list.length-1].slice(1); };
export const show=(v,a=1)=>{ g.save(); g.globalAlpha=a; g.drawImage(v.canvas,0,0,v.canvas.width,v.canvas.height,0,TOP,W,VH); g.restore(); };
// een soldaat (of dorpeling) groot in beeld
export function fig(k,x,y,s,civ,team,o={}){ g.save(); const oo={s,team,face:0,...o}; if(k==='villager') A.person(g,x,y,{...oo,s:s*0.95,body:'#8b6a43',hat:'#d8ae52',weapon:'tool',tool:'axe',civ}); else if(k==='barbarian') A.person(g,x,y,{...oo,body:'#5b4636',weapon:'sword',barb:true,skin:2,team:null}); else if(k==='catapult') A.catapult(g,x,y,s*1.25,{...oo}); else if(k==='bombard') A.bombard(g,x,y,s*1.25,{...oo}); else if(k==='ram') A.ram(g,x,y,s*1.25,{...oo}); else if(k==='stonethrower') A.stoneThrower(g,x,y,s*0.8,V.vt); else if(!FIG.uniqueUnit(g,k,x,y,oo)){ const lk=soldierOpts(k,lookOf(4,{}),civ); if(lk&&lk.fig==='h') A.horseman(g,x,y,{...lk,...oo}); else A.person(g,x,y,{...oo,...lk}); } g.restore(); }
export { L,V,S3,FX,A,FIG,SIM,FB,WG,TR,R,toW };

// ---------- de film afspelen, beeld per beeld ----------
let SC=null,cur=null,TL=null;
window.__credits=['Uprising · Age of Wonder · Song of the Forge · Light in Dark Places','The Illusionist · Fate and Fortune · A Dragon’s Lullaby · Victor Lux'];
window.film={
  async init(){ await document.fonts.load('700 40px Cinzel'); await document.fonts.load('800 40px Cinzel'); await document.fonts.load('600 40px "EB Garamond"'); await document.fonts.load('italic 500 40px "EB Garamond"'); await document.fonts.load('500 40px Inter'); await document.fonts.load('600 40px Inter'); await document.fonts.load('700 40px Inter'); await document.fonts.ready;
    const {ICON_NAMES}=await import('/js/icons.js'); await L.loadIcons(ICON_NAMES); SC=(await import('./scenes.js')).scenes; TL=await (await fetch('/film/'+(['kerst','bevrijd'].find((k)=>k===new URLSearchParams(location.search).get('film'))||'timeline')+'.json')).json(); if(TL.lang==='en'){ const q=await (await fetch('/film/taal_en.json')).json(); L.setTaal(q); (await import('./scenes.js')).setCues(q.cues); } return TL.scenes.map((s)=>({id:s.id,n:s.frames})); },
  async open(id){ cur={id,def:SC[id],tl:TL.scenes.find((s)=>s.id===id),f:-1}; V.vt+=60000; cur.t0=V.vt; cur.st=await cur.def.setup(cur.tl)||{}; return true; },
  // wacht tot alle 3D-beelden klaar zijn
  async settle(max=25000){ const t0=Date.now; let k=0; const s0=Number(new Date(0))||0; for(;;){ if(!S3.stats().pending) return k; await new Promise((r)=>setTimeout(r,25)); if((k+=25)>max) return -1; } },
  draw(f,dt){ const c=cur; const t=f/24; c.t=t; g.setTransform(1,0,0,1,0,0); g.globalAlpha=1; g.globalCompositeOperation='source-over'; g.fillStyle='#070402'; g.fillRect(0,0,W,H); c.def.frame(t,c.tl,c.st,dt,f); if(!c.def.nobars) L.bars();
    const fi=c.def.fade||[0.35,0.35]; const a=1-Math.min(fi[0]?L.cl(t/fi[0]):1,fi[1]?L.cl((c.tl.dur-t)/fi[1]):1); if(a>0){ g.fillStyle=`rgba(5,3,1,${a})`; g.fillRect(0,0,W,H); }
    if(!c.def.nosub) for(const s of c.tl.subs) if(t>=s.a&&t<s.b) L.sub(s.s); },
  async frame(f){ const first=f!==cur.f+1; if(first){ // springen: eerst de tussenliggende tijd goedkoop overslaan
      }
    V.vt=cur.t0+(cur.sh||0)+f*1000/24; if(cur.def.pre){ const v0=V.vt; await cur.def.pre(f/24,cur.tl,cur.st); if(V.vt!==v0) cur.sh=(cur.sh||0)+V.vt-v0; } this.draw(f,1000/24); cur.f=f; let tries=0; while(S3.stats().pending&&tries<(f<3?40:10)){ const w=await this.settle(); this.draw(f,0); tries++; if(w<0)break; }
    const b=await new Promise((r)=>L.out.toBlob(r,'image/jpeg',0.94)); const u=new Uint8Array(await b.arrayBuffer()); let s=''; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); },
  stats:()=>S3.stats(),
};
window.__ready=true;
