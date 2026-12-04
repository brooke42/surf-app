// Paddle — NorCal surf picker. Live data: Open-Meteo (waves, wind), NOAA CO-OPS (tides).
(function(){
'use strict';
const SPOTS=window.SPOTS, TRIPS=window.TRIPS;

// ---------- constants ----------
const L={beg:'Beginner',int:'Intermediate',adv:'Advanced',long:'Longboard',mid:'Mid-length',short:'Shortboard',mellow:'Mellow',fun:'Fun',punchy:'Punchy',30:'30 min',60:'1 hr',120:'2 hr',240:'3–4 hr'};
const SZ={knee:[1,2],waist:[2,3],chest:[3,5],over:[5,9]}, SZS={knee:'1–2 ft',waist:'2–3 ft',chest:'3–5 ft',over:'5 ft+'};
const SLOT={dawn:[6,8],morning:[8,11],midday:[11,14],afternoon:[14,19],any:[6,19]}, TL={dawn:'Dawn',morning:'Morning',midday:'Midday',afternoon:'Afternoon',any:'Anytime'};
const HOURS=[6,7,8,9,10,11,12,13,14,15,16,17,18];
const RW=['Poor','Fair','Good','Great'];
const COMPASS=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const DEFAULT_BOARDS=[
  {name:'Longboard',v:{skill:'int',board:'long',drive:120,time:'morning',size:'waist',wave:'mellow'}},
  {name:'Mid-length',v:{skill:'int',board:'mid',drive:120,time:'dawn',size:'chest',wave:'fun'}},
  {name:'Shortboard',v:{skill:'adv',board:'short',drive:60,time:'dawn',size:'chest',wave:'punchy'}}];
const TSZ={small:[1,3],medium:[3,6],big:[6,30]};
const CACHE_MIN=30;

// ---------- storage ----------
const store={get(k,d){try{const v=JSON.parse(localStorage.getItem('paddle-'+k));return v==null?d:v;}catch(e){return d;}},
  set(k,v){try{localStorage.setItem('paddle-'+k,JSON.stringify(v));}catch(e){}}};

// ---------- state ----------
const S=Object.assign({screen:'home',day:0,spot:'linda',skill:'int',board:'long',drive:120,time:'morning',size:'waist',wave:'mellow',
  water:'warm',tsize:'any',brk:'any',region:'any',theme:'dark',saved:false,logSize:null,logZone:0,copied:false}, store.get('prefs',{}));
S.screen='home';S.day=0;S.saved=false;S.copied=false;S.logSize=null;
let BOARDS=store.get('boards',DEFAULT_BOARDS), REPORTS=store.get('reports',[]);
let DATA={}, LOADED=false, UPDATED=null, ERRORS=[];
function savePrefs(){const {skill,board,drive,time,size,wave,water,tsize,brk,region,theme}=S;store.set('prefs',{skill,board,drive,time,size,wave,water,tsize,brk,region,theme});}

// ---------- helpers ----------
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
const parseLocal=s=>{const m=String(s).match(/(\d+)-(\d+)-(\d+)[T ](\d+):(\d+)/);return new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5]);};
const angDiff=(a,b)=>{const d=Math.abs(((a-b)%360+360)%360);return d>180?360-d:d;};
const compass=d=>COMPASS[Math.round((((d%360)+360)%360)/22.5)%16];
const hr=h=>h===0||h===24?'midnight':h<12?h+' am':h===12?'noon':(h-12)+' pm';
const hs=h=>h<12?h+'a':h===12?'12p':(h-12)+'p';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtRange=x=>{if(x==null)return'–';const lo=Math.max(0.5,x*0.85),hi=x*1.15,r=v=>v<1?'<1':String(Math.round(v));return r(lo)===r(hi)?r(hi)+' ft':r(lo)+'–'+r(hi)+' ft';};
const dayStart=i=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+i);return d;};
const dayShort=i=>i===0?'Today':dayStart(i).toLocaleDateString('en-US',{weekday:'short'});
const dayLong=i=>i===0?'Today':dayStart(i).toLocaleDateString('en-US',{weekday:'long'});
const spotById=id=>SPOTS.find(s=>s.id===id);

// ---------- model ----------
function openCoast(swH,per,dir,spot){ // estimated open-coast face height before zone multiplier
  if(swH==null)return null;
  const pf=Math.min(1.6,Math.max(0.9,0.6+0.05*(per||10)));
  const diff=dir==null?30:angDiff(dir,spot.facing);
  const df=diff>100?spot.minDir:Math.max(spot.minDir,Math.cos(diff*Math.PI/180));
  return swH*pf*df;
}
function windOf(speed,dir,spot){
  if(speed==null)return{kind:'–',score:1};
  const off=angDiff(dir,(spot.facing+180)%360)<=55;
  const kind=speed<5?'Calm':off?'Offshore':angDiff(dir,spot.facing)<=60?'Onshore':'Cross-shore';
  const score=(speed<6||(off&&speed<20))?2:speed<=12?1:0;
  return{kind,score};
}
function tideAt(t,hilo){for(let i=0;i<hilo.length-1;i++){const a=hilo[i],b=hilo[i+1];if(t>=a.t&&t<=b.t){const f=(t-a.t)/(b.t-a.t);return{v:a.v+(b.v-a.v)*(1-Math.cos(Math.PI*f))/2,rising:b.v>a.v};}}return null;}
function zoneSizes(row,spot){return spot.zones.map(z=>row.base==null?null:row.base*z.k);}
function sizeFit(x,want){if(x==null)return 0;const lo=x*0.85,hi=x*1.15;return(lo<=want[1]&&hi>=want[0])?2:(lo<=want[1]+1&&hi>=want[0]-1)?1:0;}
function rateRow(row,spot){
  const want=SZ[S.size];
  const fit=Math.max(...zoneSizes(row,spot).map(x=>sizeFit(x,want)));
  if(fit===0)return 0;                       // wrong size: poor, whatever the wind
  let pts=fit+row.wind.score;
  if(row.tide&&row.tide.v>=spot.tideBest[0]&&row.tide.v<=spot.tideBest[1])pts+=1;
  const r=pts>=5?3:pts>=4?2:pts>=2?1:0;
  return fit===1?Math.min(r,1):r;            // close-but-off size: fair at best
}
function bestWindow(rows){
  if(!rows.length)return{max:0,text:'–',a:null};
  const max=Math.max(...rows.map(r=>r.r));let best=null,cur=null;
  for(const r of rows){if(r.r===max){if(cur&&r.h===cur.b+1)cur.b=r.h;else{if(cur&&(!best||cur.b-cur.a>best.b-best.a))best=cur;cur={a:r.h,b:r.h};}}else{if(cur&&(!best||cur.b-cur.a>best.b-best.a))best=cur;cur=null;}}
  if(cur&&(!best||cur.b-cur.a>best.b-best.a))best=cur;
  const a=best.a,b=best.b+1;const same=(a<12)===(b<12);
  return{max,a,text:(same&&a!==12&&b!==12?String(a>12?a-12:a):hr(a))+'–'+hr(b)};
}
function dayRows(spot,i){
  const d=DATA[spot.id];if(!d)return[];
  const s=dayStart(i).getTime(),e=s+864e5;
  const ds=dayStart(i),key=ds.getFullYear()+'-'+pad(ds.getMonth()+1)+'-'+pad(ds.getDate()),sn=(d.sun&&d.sun[key])||[6,18];
  return d.rows.filter(r=>r.t>=s&&r.t<e&&r.h>=Math.max(6,sn[0])&&r.h<=Math.min(18,sn[1])).map(r=>Object.assign({},r,{r:rateRow(r,spot)}));
}
function evaluate(spot,i){
  const rows=dayRows(spot,i);if(!rows.length)return null;
  const win=SLOT[S.time],mine=rows.filter(r=>r.h>=win[0]&&r.h<win[1]);
  const pool=mine.length?mine:rows;
  const top=pool.reduce((a,b)=>b.r>a.r||(b.r===a.r&&(b.base||0)>(a.base||0))?b:a);
  const bw=bestWindow(rows);
  let sc=2*top.r;                           // conditions: 0–6
  if(spot.boards.includes(S.board))sc+=2;
  if(spot.skills.includes(S.skill))sc+=2;
  const big=Math.max(...zoneSizes(top,spot).map(x=>x||0));
  if(!((S.wave==='mellow'&&big<=3.5)||(S.wave==='fun'&&big>=2.5&&big<=5)||(S.wave==='punchy'&&big>=4)))sc-=1;
  sc=Math.max(1,Math.min(10,sc));
  const now=new Date(),nowRow=i===0?(rows.find(r=>r.h===Math.min(18,Math.max(6,now.getHours())))||rows[0]):top;
  return{spot,i,rows,top,bw,score:sc,myR:top.r,nowRow,
    match:sc>=9?'Great match':sc>=7?'Good match':sc>=5?'Fair match':'Poor match',
    sizes:zoneSizes(top,spot)};
}
function eligible(){return SPOTS.filter(s=>s.drive<=S.drive&&(S.skill!=='beg'||s.skills.includes('beg')));}
function ranked(i){return eligible().map(s=>evaluate(s,i)).filter(Boolean).sort((a,b)=>b.score-a.score||a.spot.drive-b.spot.drive);}

// ---------- data loading ----------
const getJSON=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u);return r.json();};
const marineUrl=(s,m)=>'https://marine-api.open-meteo.com/v1/marine?latitude='+s.lat+'&longitude='+s.lon+'&hourly=wave_height,swell_wave_height,swell_wave_period,swell_wave_direction&length_unit=imperial&timezone=America%2FLos_Angeles&forecast_days=8'+(m?'&models='+m:'');
const windUrl=s=>'https://api.open-meteo.com/v1/forecast?latitude='+s.beach[0]+'&longitude='+s.beach[1]+'&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&daily=sunrise,sunset&wind_speed_unit=mph&timezone=America%2FLos_Angeles&forecast_days=8';
const tideUrl=st=>'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=PaddleSurfApp&begin_date='+ymd(dayStart(-1))+'&range=240&datum=MLLW&station='+st+'&time_zone=lst_ldt&units=english&interval=hilo&format=json';
async function marine(s){const j=await getJSON(marineUrl(s));return j.hourly&&j.hourly.swell_wave_height.some(v=>v!=null)?j:getJSON(marineUrl(s,'ncep_gfswave025'));}
async function tides(st){const j=await getJSON(tideUrl(st));if(j.predictions)return j;const k=await getJSON(tideUrl('9414290'));if(k.predictions)return k;throw new Error('tide');}

async function loadAll(force){
  const cached=store.get('cache',null);
  if(!force&&cached&&Date.now()-cached.at<CACHE_MIN*60e3&&cached.ver===3){DATA=revive(cached.data);UPDATED=new Date(cached.at);LOADED=true;render();return;}
  const mCache={},tCache={};ERRORS=[];
  const jobs=SPOTS.map(async s=>{
    const mk=s.lat+','+s.lon;mCache[mk]=mCache[mk]||marine(s);
    tCache[s.tide]=tCache[s.tide]||tides(s.tide);
    const [m,w,t]=await Promise.allSettled([mCache[mk],getJSON(windUrl(s)),tCache[s.tide]]);
    if(m.status!=='fulfilled'){ERRORS.push(s.name+' waves');return;}
    if(w.status!=='fulfilled')ERRORS.push(s.name+' wind');
    if(t.status!=='fulfilled')ERRORS.push(s.name+' tide');
    DATA[s.id]=build(s,m.value.hourly,w.status==='fulfilled'?w.value.hourly:null,t.status==='fulfilled'?t.value.predictions:[],w.status==='fulfilled'?w.value.daily:null);
  });
  await Promise.all(jobs);
  UPDATED=new Date();LOADED=true;
  if(Object.keys(DATA).length)store.set('cache',{at:UPDATED.getTime(),ver:3,data:DATA});
  render();
}
function revive(data){return data;}
function build(spot,H,W,preds,D){
  const sun={};if(D&&D.time)D.time.forEach((day,i)=>{const r=parseLocal(D.sunrise[i]),s=parseLocal(D.sunset[i]);sun[day]=[r.getHours(),s.getHours()];});
  const hilo=(preds||[]).map(p=>({t:parseLocal(p.t).getTime(),v:+p.v,type:p.type}));
  const rows=H.time.map((ts,i)=>{
    const d=parseLocal(ts),wi=W?W.time.indexOf(ts):-1;
    const ws=wi>=0?W.wind_speed_10m[wi]:null,wd=wi>=0?W.wind_direction_10m[wi]:null;
    const sw=H.swell_wave_height[i]!=null?H.swell_wave_height[i]:H.wave_height[i];
    return{t:d.getTime(),h:d.getHours(),swell:sw,per:H.swell_wave_period[i],dir:H.swell_wave_direction[i],
      base:openCoast(sw,H.swell_wave_period[i],H.swell_wave_direction[i],spot),ws,wd,gust:wi>=0?W.wind_gusts_10m[wi]:null,
      wind:windOf(ws,wd,spot),tide:hilo.length?tideAt(d.getTime(),hilo):null};
  });
  return{rows,hilo,sun};
}

// ---------- UI pieces ----------
function chipGroup(title,key,opts,cls){
  return '<div style="display:flex;flex-direction:column;gap:10px"><h2 style="margin:0;font-size:16px;font-weight:600;font-family:Inter,sans-serif">'+esc(title)+'</h2><div class="chips">'+
    opts.map(o=>'<button class="chip'+(cls||'')+'" data-act="set" data-k="'+key+'" data-v="'+esc(o[0])+'" aria-pressed="'+(String(S[key])===String(o[0]))+'">'+esc(o[1])+'</button>').join('')+'</div></div>';
}
function badge(sc){const hi=sc>=8;return '<span class="badge" style="background:'+(hi?'var(--ac)':'var(--lobg)')+';color:'+(hi?'var(--acfg)':'var(--lofg)')+'">'+sc+'/10</span>';}
function sizeLine(ev){return ev.spot.zones.length>1?ev.spot.zones.map((z,k)=>(z.short||z.name)+' '+fmtRange(ev.sizes[k])).join(' · '):fmtRange(ev.sizes[0]);}
function bestTxt(ev,lower){const t=ev.bw.max===0?'No good window':'Best '+ev.bw.text;return lower?t.charAt(0).toLowerCase()+t.slice(1):t;}
function myLine(ev){return S.time==='any'?'':TL[S.time]+' looks '+RW[ev.myR].toLowerCase();}
const summary=()=>L[S.board]+' · '+SZS[S.size]+' · '+TL[S.time]+' · up to '+L[S.drive];
const greet=()=>{const h=new Date().getHours();return h<12?'Good morning.':h<17?'Good afternoon.':'Good evening.';};

// ---------- screens ----------
function ptsRow(row,spot){const fit=Math.max(...zoneSizes(row,spot).map(x=>sizeFit(x,SZ[S.size])));if(fit===0)return 0;
  let pts=fit+row.wind.score;if(row.tide&&row.tide.v>=spot.tideBest[0]&&row.tide.v<=spot.tideBest[1])pts+=1;return pts;}
function fitRow(row,spot){return Math.max(...zoneSizes(row,spot).map(x=>sizeFit(x,SZ[S.size])));}
function homePicks(drive,di){ // drive range + wave size only. A spot counts only if some daylight hour has the size asked for.
  const nowH=new Date().getHours();
  if(di==null)di=nowH>=18?1:0;if(drive==null)drive=S.drive;
  return SPOTS.filter(s=>s.drive<=drive).map(spot=>{
    let rows=dayRows(spot,di);if(di===0)rows=rows.filter(r=>r.h>=nowH);
    const good=rows.filter(r=>fitRow(r,spot)===2);
    if(!good.length)return null;
    good.forEach(r=>{r.pts=ptsRow(r,spot);});
    const top=good.reduce((a,b)=>b.pts>a.pts?b:a);
    return{spot,di,rows,top,score:top.pts*2,bw:bestWindow(rows),sizes:zoneSizes(top,spot)};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.spot.drive-b.spot.drive).slice(0,3);
}
function noMatchHelp(di){ // what would work instead, without suggesting a spot outside the asked range
  const tips=[];
  const drives=[30,60,120,240].filter(d=>d>S.drive);
  for(const d of drives){const p=homePicks(d,di);if(p.length){tips.push('With a '+L[d]+' drive, '+p[0].spot.name+' has '+SZS[S.size]+' waves.');break;}}
  for(let i=di+1;i<7;i++){const p=homePicks(S.drive,i);if(p.length){tips.push('Within '+L[S.drive]+', the next day with '+SZS[S.size]+' waves is '+dayLong(i)+' at '+p[0].spot.name+(i>=4?' (less certain)':'')+'.');break;}}
  const sizes=Object.keys(SZ).filter(k=>k!==S.size);
  const save=S.size,alt=[];for(const k of sizes){S.size=k;if(homePicks(S.drive,di).length)alt.push(SZS[k]);}S.size=save;
  if(alt.length)tips.push('Within '+L[S.drive]+' there are '+alt.join(' or ')+' waves '+(di?'tomorrow':'today')+'.');
  return tips;
}
function home(){
  const picks=LOADED?homePicks():[],first=picks[0],di=first?first.di:(new Date().getHours()>=18?1:0);
  const tops=[0,1,2,3,4,5,6].map(i=>({i,ev:ranked(i)[0]})).filter(o=>o.ev);
  const bestDays=tops.filter(o=>o.ev.score>=6).sort((a,b)=>b.ev.score-a.ev.score).slice(0,3).sort((a,b)=>a.i-b.i);
  const mini=(key,opts)=>'<div class="chips" style="gap:6px">'+opts.map(o=>'<button class="chip" style="padding:7px 12px;font-size:13px" data-act="set" data-k="'+key+'" data-v="'+o[0]+'" aria-pressed="'+(String(S[key])===String(o[0]))+'">'+o[1]+'</button>').join('')+'</div>';
  let h='<div style="display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
    '<p class="lbl">'+esc(new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}))+' · NORCAL</p>'+
    '<button class="chip" data-act="theme" aria-label="Switch to '+(S.theme==='dark'?'light':'dark')+' mode">'+(S.theme==='dark'?'Light':'Dark')+'</button></div>'+
    '<h1 style="margin:0;font-size:32px;line-height:1.1;font-weight:700">'+greet()+'<br><span style="color:var(--actx)">Where to surf '+(di?'tomorrow':'today')+'.</span></h1></div>';
  h+='<div style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;flex-direction:column;gap:6px"><p class="lbl">HOW FAR WILL YOU DRIVE?</p>'+mini('drive',[[30,'30 min'],[60,'1 hr'],[120,'2 hr'],[240,'3–4 hr']])+'</div>'+
    '<div style="display:flex;flex-direction:column;gap:6px"><p class="lbl">WAVE SIZE YOU WANT</p>'+mini('size',[['knee','1–2 ft'],['waist','2–3 ft'],['chest','3–5 ft'],['over','5 ft+']])+'</div></div>';
  if(!LOADED)h+='<p class="skel">Loading live forecasts for '+SPOTS.length+' spots…</p>';
  else if(!picks.length){const tips=noMatchHelp(di);h+='<div class="card" style="display:flex;flex-direction:column;gap:8px"><p class="gr" style="margin:0;font-size:20px;font-weight:700">No good match '+(di?'tomorrow':'today')+'</p><p style="margin:0;font-size:15px">Nothing within '+esc(L[S.drive])+' has '+esc(SZS[S.size])+' waves '+(di?'tomorrow':'for the rest of today')+'.</p>'+(tips.length?'<ul style="margin:0;padding-left:18px;font-size:14px;color:var(--soft);display:flex;flex-direction:column;gap:4px">'+tips.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')+'</div>';}
  else{
    const line=p=>esc(sizeLine(p))+' · '+esc(p.top.wind.kind.toLowerCase())+' wind · '+p.spot.drive+' min';
    const when=p=>p.score===0?'No good window '+(p.di?'tomorrow':'today'):'Best '+(p.di?'tomorrow ':'')+p.bw.text;
    h+='<button data-act="spot" data-id="'+first.spot.id+'" data-day="'+first.di+'" style="border:0;background:#C2E57A;color:#1A1420;border-radius:24px;padding:20px;text-align:left;display:flex;flex-direction:column;gap:10px">'+
      '<span style="display:flex;justify-content:space-between;width:100%;font-size:13px;font-weight:700"><span>TOP PICK FOR '+esc(SZS[S.size].toUpperCase())+'</span><span>'+first.score+'/10</span></span>'+
      '<span class="gr" style="font-size:30px;font-weight:700;line-height:1">'+esc(first.spot.name)+'</span>'+
      '<span style="font-size:14px">'+line(first)+'</span><span style="font-size:15px;font-weight:700">'+esc(when(first))+'</span></button>';
    if(picks.length>1)h+='<div class="card" style="padding:4px 20px">'+picks.slice(1).map((p,k)=>'<button class="row" data-act="spot" data-id="'+p.spot.id+'" data-day="'+p.di+'"'+(k===0?' style="border-top:0"':'')+'><span style="display:flex;flex-direction:column;gap:2px"><span style="font-size:16px;font-weight:600">'+esc(p.spot.name)+'</span><span class="mu" style="font-size:13px">'+line(p)+'</span><span style="font-size:13px;font-weight:600;color:var(--actx)">'+esc(when(p))+'</span></span>'+badge(p.score)+'</button>').join('')+'</div>';
  }
  h+='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">'+
    '<button data-act="go" data-to="today" style="border:0;border-radius:20px;background:var(--sf);border:1px solid var(--bd);color:var(--tx);padding:18px;text-align:left;display:flex;flex-direction:column;gap:6px;min-height:104px;justify-content:flex-end"><span class="gr" style="font-size:18px;font-weight:700">Fine-tune</span><span class="mu" style="font-size:13px">Board, level, timing</span></button>'+
    '<button data-act="go" data-to="trip" style="border:0;border-radius:20px;background:var(--pu);color:#F1E9DD;padding:18px;text-align:left;display:flex;flex-direction:column;gap:6px;min-height:104px;justify-content:flex-end"><span class="gr" style="font-size:18px;font-weight:700">Plan a trip</span><span style="font-size:13px;color:#DCD0EE">Seasons around the world</span></button></div>';
  if(LOADED&&bestDays.length){
    h+='<div class="card" style="padding:14px 20px 4px"><div style="display:flex;justify-content:space-between;align-items:center"><h2 class="lbl">BEST DAYS THIS WEEK</h2><button class="back" data-act="week" style="font-size:13px">See all 7 days</button></div>'+
      bestDays.map(o=>'<button class="row" data-act="day" data-day="'+o.i+'"><span style="display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:600">'+esc(dayShort(o.i)+(o.i?' '+dayStart(o.i).getDate():''))+' · '+esc(o.ev.spot.name)+'</span><span class="mu" style="font-size:13px">'+esc(sizeLine(o.ev))+' · '+esc(bestTxt(o.ev,true))+(o.i>=4?' · less certain':'')+'</span></span>'+badge(o.ev.score)+'</button>').join('')+'</div>';
  }
  h+='<div style="display:flex;flex-direction:column"><h2 class="lbl" style="margin-bottom:4px">YOUR BOARDS</h2>'+
    BOARDS.map((b,k)=>'<button class="row" data-act="board" data-k="'+k+'"><span style="display:flex;flex-direction:column;gap:2px"><span style="font-size:16px;font-weight:600">'+esc(b.name)+'</span><span class="mu" style="font-size:13px">'+esc(L[b.v.skill]+' · '+SZS[b.v.size]+' · '+TL[b.v.time]+' · '+L[b.v.drive])+'</span></span><span style="color:var(--actx);font-size:20px" aria-hidden="true">→</span></button>').join('')+'</div>';
  h+=footer();
  return h;
}
function footer(){
  return '<div style="display:flex;flex-direction:column;gap:8px;font-size:12px" class="mu">'+
    '<p style="margin:0">'+(UPDATED?'Updated '+esc(UPDATED.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})):'Not loaded yet')+(ERRORS.length?' · missing: '+esc(ERRORS.join(', ')):'')+' · <button class="back" data-act="refresh" style="font-size:12px;min-height:32px;display:inline">Refresh</button></p>'+
    '<p style="margin:0">Your surf reports: '+REPORTS.length+(REPORTS.length?' · <button class="back" data-act="copy" style="font-size:12px;min-height:32px;display:inline">'+(S.copied?'Copied ✓':'Copy them to share')+'</button>':'')+'</p>'+
    '<p style="margin:0">Data: <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0) and <a href="https://tidesandcurrents.noaa.gov/">NOAA Tides &amp; Currents</a>. Sizes are estimates; only Linda Mar is tuned so far.</p></div>';
}
function today(){
  return '<div style="display:flex;flex-direction:column;gap:6px"><button class="back" data-act="go" data-to="home">← Home</button><h1 class="h1">Where to surf</h1></div>'+
    '<div style="display:flex;flex-direction:column;gap:8px"><p class="lbl">START FROM A BOARD</p><div class="chips">'+BOARDS.map((b,k)=>'<button class="chip" style="background:var(--chbg);border-color:var(--chbd);color:var(--chtx)" data-act="useboard" data-k="'+k+'">'+esc(b.name)+'</button>').join('')+'</div></div>'+
    chipGroup('Your level','skill',[['beg','Beginner'],['int','Intermediate'],['adv','Advanced']])+
    chipGroup('Board','board',[['long','Longboard'],['mid','Mid-length'],['short','Shortboard']])+
    chipGroup('How far will you drive?','drive',[[30,'30 min'],[60,'1 hr'],[120,'2 hr'],[240,'3–4 hr']])+
    chipGroup('When can you go?','time',[['dawn','Dawn · 6–8 am'],['morning','Morning · 8–11'],['midday','Midday · 11–2'],['afternoon','Afternoon · 2–7'],['any','Anytime']])+
    chipGroup('Wave size','size',[['knee','Knee–waist · 1–2 ft'],['waist','Waist–chest · 2–3 ft'],['chest','Chest–head · 3–5 ft'],['over','Overhead · 5 ft+']])+
    chipGroup('Wave feel','wave',[['mellow','Mellow'],['fun','Fun'],['punchy','Punchy']])+
    '<button class="btn" data-act="go" data-to="results">Show my spots</button>'+
    '<button class="back" style="align-self:center" data-act="saveboard">'+(S.saved?'Saved to your boards ✓':'Save these answers as a board')+'</button>';
}
function results(){
  const list=ranked(S.day),hero=list[0],rest=list.slice(1);
  let h='<div style="display:flex;flex-direction:column;gap:6px"><button class="back" data-act="go" data-to="today">← Edit answers</button><h1 class="h1">'+esc(S.day===0?"Today's picks":dayLong(S.day)+"'s picks")+'</h1><p class="mu" style="margin:0;font-size:14px">'+esc(summary())+'</p></div>';
  h+='<div class="days">'+[0,1,2,3,4,5,6].map(i=>{const t=ranked(i)[0],sc=t?t.score:0,on=i===S.day;
    return '<button class="day" data-act="pickday" data-day="'+i+'" aria-pressed="'+on+'" aria-label="'+esc(dayLong(i))+(t?', best '+sc+' out of 10 at '+esc(t.spot.name):'')+'"><span style="font-size:10px;font-weight:600">'+esc(dayShort(i))+'</span><span style="font-size:15px;font-weight:700">'+dayStart(i).getDate()+'</span><span class="dot" style="background:'+(on?'var(--acfg)':sc>=8?'var(--r3)':sc>=6?'var(--r2)':'var(--r1)')+'"></span></button>';}).join('')+'</div>';
  if(S.day>=4)h+='<p class="mu" style="margin:0;font-size:13px">Forecasts 4 or more days out are less certain. Check back closer to the day.</p>';
  if(!LOADED)return h+'<p class="skel">Loading live forecasts…</p>';
  if(!hero)return h+'<p class="card">No spots fit within that drive and level. Try a longer drive.</p>';
  h+='<button data-act="spot" data-id="'+hero.spot.id+'" data-day="'+S.day+'" style="border:0;background:#C2E57A;color:#1A1420;border-radius:24px;padding:20px;text-align:left;display:flex;flex-direction:column;gap:10px">'+
    '<span style="display:flex;justify-content:space-between;width:100%;font-size:13px;font-weight:700"><span>TOP PICK · '+esc(hero.match.toUpperCase())+'</span><span>'+hero.score+'/10</span></span>'+
    '<span class="gr" style="font-size:30px;font-weight:700;line-height:1">'+esc(hero.spot.name)+'</span>'+
    '<span style="font-size:14px">'+esc(hero.spot.area)+' · '+hero.spot.drive+' min drive'+(myLine(hero)?' · '+esc(myLine(hero)):'')+'</span>'+
    '<span style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%;border-top:1px solid #8FB352;padding-top:12px">'+
    '<span><span style="display:block;font-size:11px;font-weight:700">WAVES</span><span style="font-size:15px;font-weight:700">'+esc(sizeLine(hero))+'</span></span>'+
    '<span><span style="display:block;font-size:11px;font-weight:700">WIND</span><span style="font-size:15px;font-weight:700">'+esc(hero.top.wind.kind)+'</span></span>'+
    '<span><span style="display:block;font-size:11px;font-weight:700">BEST</span><span style="font-size:15px;font-weight:700">'+(hero.bw.max===0?'–':esc(hero.bw.text))+'</span></span></span></button>';
  h+=rest.map(ev=>'<button class="card" data-act="spot" data-id="'+ev.spot.id+'" data-day="'+S.day+'" style="display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:left;padding:14px 16px;color:var(--tx)"><span style="display:flex;flex-direction:column;gap:3px">'+
    '<span style="font-size:17px;font-weight:600">'+esc(ev.spot.name)+'</span><span class="mu" style="font-size:13px">'+esc(sizeLine(ev))+' · '+esc(ev.top.wind.kind.toLowerCase())+' · '+ev.spot.drive+' min</span>'+
    '<span style="font-size:13px;font-weight:600;color:var(--actx)">'+esc(bestTxt(ev))+'</span>'+(myLine(ev)?'<span style="font-size:13px;color:var(--chtx)">'+esc(myLine(ev))+'</span>':'')+'</span>'+badge(ev.score)+'</button>').join('');
  return h+'<p class="mu" style="margin:0;font-size:12px">Showing spots within '+esc(L[S.drive])+' of San Francisco.</p>';
}
function spotScreen(){
  const spot=spotById(S.spot),ev=evaluate(spot,S.day);
  let h='<div style="display:flex;flex-direction:column;gap:4px"><button class="back" data-act="go" data-to="results">← All picks</button>'+
    '<p class="mu" style="margin:0;font-size:13px">'+esc(dayLong(S.day))+' · '+esc(spot.area)+' · '+esc(spot.brk)+' break · '+spot.drive+' min</p><h1 style="margin:0;font-size:34px;font-weight:700">'+esc(spot.name)+'</h1></div>';
  if(!ev)return h+'<p class="skel">'+(LOADED?'No forecast for this spot right now.':'Loading…')+'</p>';
  const row=S.day===0?ev.nowRow:ev.top,sizes=zoneSizes(row,spot);
  h+='<div style="display:flex;flex-direction:column;gap:6px">'+spot.zones.map((z,k)=>'<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="gr" style="font-size:'+(k===0?52:30)+'px;font-weight:700;line-height:1;color:var(--actx)">'+esc(fmtRange(sizes[k]))+'</span>'+(spot.zones.length>1?'<span class="mu" style="font-size:14px">'+esc(z.name)+'</span>':'')+'</div>').join('')+
    '<span class="mu" style="font-size:14px">'+(S.day===0?'Right now':'At '+esc(hr(row.h)))+' · '+esc(ev.match)+' · '+ev.score+'/10'+(spot.tuned?'':' · not tuned yet')+'</span></div>';
  const kv=(k,v,c)=>'<div style="display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--bd);font-size:15px"><span class="mu">'+k+'</span><span style="font-weight:600;text-align:right'+(c?';color:var(--actx)':'')+'">'+v+'</span></div>';
  h+='<div style="border-top:1px solid var(--bd)">'+
    kv('Swell',row.swell==null?'–':esc(row.swell.toFixed(1)+' ft · '+Math.round(row.per||0)+' s · '+(row.dir==null?'':compass(row.dir))))+
    kv('Wind',row.ws==null?'–':esc(Math.round(row.ws)+' mph '+(row.wd==null?'':compass(row.wd))+' · '+row.wind.kind.toLowerCase()))+
    kv('Tide',row.tide?esc(row.tide.v.toFixed(1)+' ft, '+(row.tide.rising?'rising':'falling')):'–')+
    kv('Best window',ev.bw.max===0?'No good window':esc(ev.bw.text),true)+'</div>';
  const win=SLOT[S.time];
  h+='<div class="card" style="display:flex;flex-direction:column;gap:10px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 class="lbl">BEST TIME TO SURF</h2><span style="font-size:17px;font-weight:700;color:var(--actx)">'+(ev.bw.max===0?'No good window':esc(ev.bw.text))+'</span></div>'+
    '<div class="bars" role="img" aria-label="'+esc('Hourly rating: '+HOURS.map(x=>{const r=ev.rows.find(q=>q.h===x);return hr(x)+' '+RW[r?r.r:0];}).join(', '))+'">'+
    HOURS.map(x=>{const r=ev.rows.find(q=>q.h===x),v=r?r.r:0,mine=S.time!=='any'&&x>=win[0]&&x<win[1];return '<span style="height:'+(14+v*19)+'px;background:var(--r'+v+')'+(mine?';outline:2px solid var(--ring);outline-offset:1px':'')+'"></span>';}).join('')+'</div>'+
    '<div class="ticks">'+HOURS.map(x=>'<span>'+(x%2===0?hs(x):'')+'</span>').join('')+'</div>'+
    (myLine(ev)?'<p style="margin:0;font-size:14px;font-weight:700;color:var(--actx)">'+esc(myLine(ev))+'</p>':'')+
    '<p class="mu" style="margin:0;font-size:12px">Taller is better. Outlined hours are when you can go.</p></div>';
  const d=DATA[spot.id],s0=dayStart(S.day).getTime();
  const tl=d.hilo.filter(p=>p.t>=s0&&p.t<s0+864e5).map(p=>(p.type==='H'?'High ':'Low ')+p.v.toFixed(1)+' ft at '+new Date(p.t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}));
  h+='<div class="card"><h2 class="lbl">TIDES</h2><p style="margin:8px 0 0;font-size:15px">'+(tl.length?esc(tl.join(' · ')):'Tide predictions did not load.')+'</p></div>';
  if(Math.max(...sizes.map(x=>x||0))*1.15>=8)h+='<p class="card" style="margin:0;font-size:15px;border-color:#C9732E"><strong>Big surf.</strong> Waves this size bring strong currents and long hold-downs. Experienced surfers only.</p>';
  h+='<p style="margin:0;font-size:15px;line-height:1.55;color:var(--soft)">'+esc(spot.note)+'</p>';
  h+='<a class="btn" style="display:block;text-align:center;text-decoration:none;line-height:24px" href="https://maps.apple.com/?daddr='+spot.beach[0]+','+spot.beach[1]+'">Get directions</a>';
  // report logging
  const mineReps=REPORTS.filter(r=>r.spot===spot.id).slice(-3).reverse();
  h+='<div class="card" style="display:flex;flex-direction:column;gap:12px"><h2 class="lbl">HOW WAS IT? LOG WHAT YOU SAW</h2>'+
    (spot.zones.length>1?'<div class="chips">'+spot.zones.map((z,k)=>'<button class="chip" data-act="logzone" data-k="'+k+'" aria-pressed="'+(S.logZone===k)+'">'+esc(z.name)+'</button>').join('')+'</div>':'')+
    '<div class="chips">'+['1–2','2–3','3–4','4–6','6–8','8–10','10–12','12–15','15+'].map(v=>'<button class="chip" data-act="logsize" data-v="'+v+'" aria-pressed="'+(S.logSize===v)+'">'+v+' ft</button>').join('')+'</div>'+
    '<button class="btn" data-act="logsave" '+(S.logSize?'':'disabled style="opacity:.5"')+'>Save report</button>'+
    (mineReps.length?'<div class="mu" style="font-size:13px">'+mineReps.map(r=>esc(new Date(r.at).toLocaleDateString('en-US',{month:'short',day:'numeric'})+' '+new Date(r.at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+' · '+r.zone+': saw '+r.saw+' ft, app said '+r.said)).join('<br>')+'</div>':'')+
    '<p class="mu" style="margin:0;font-size:12px">Reports stay on this phone. Copy them from the home screen to share, and they will be used to tune this spot.</p></div>';
  return h;
}
function trip(){
  const list=TRIPS.filter(t=>(S.water==='any'||t.water===S.water)&&(S.brk==='any'||t.brk.includes(S.brk))&&(S.region==='any'||t.region===S.region)&&
    (S.tsize==='any'||(()=>{const p=t.size.match(/\d+/g).map(Number),w=TSZ[S.tsize];return p[0]<w[1]&&p[1]>w[0];})()));
  return '<div style="display:flex;flex-direction:column;gap:6px"><button class="back" data-act="go" data-to="home">← Home</button><h1 class="h1">Plan a trip</h1><p class="mu" style="margin:0;font-size:14px">A seasonal guide for now. Live 10-day forecasts and seasonal odds for trips come next.</p></div>'+
    chipGroup('Water','water',[['warm','Warm'],['cold','Cold'],['any','Either']])+
    chipGroup('Wave size','tsize',[['small','Small · 1–3 ft'],['medium','Medium · 3–6 ft'],['big','Big · 6 ft+'],['any','Any size']])+
    chipGroup('Break','brk',[['Beach','Beach'],['Reef','Reef'],['Point','Point'],['any','Any']])+
    chipGroup('Region','region',[['any','Anywhere'],['americas','Americas'],['europe','Europe'],['asia','Asia-Pacific']])+
    '<h2 style="margin:6px 0 0;font-size:20px;font-weight:700">'+list.length+(list.length===1?' place fits':' places fit')+'</h2>'+
    (list.length?list.map(t=>'<div class="card" style="display:flex;flex-direction:column;gap:8px"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div><div class="gr" style="font-size:19px;font-weight:700">'+esc(t.name)+'</div><div class="mu" style="font-size:13px">'+esc(t.where)+'</div></div><span class="badge" style="border:1px solid var(--chbd);color:var(--chtx);font-weight:600;font-size:11px">Seasonal guide</span></div>'+
      '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;font-weight:600;color:var(--actx)"><span>'+esc(t.season)+'</span><span>'+esc(t.size)+'</span><span>'+esc(t.temp)+'</span></div><p style="margin:0;font-size:14px;color:var(--soft)">'+esc(t.note)+'</p></div>').join('')
    :'<p class="card">Nothing matches every answer. Loosen one choice.</p>');
}

// ---------- render & events ----------
const APP=document.getElementById('app'),NAV=document.getElementById('nav');
function render(){
  document.documentElement.setAttribute('data-theme',S.theme);
  const tm=document.querySelector('meta[name=theme-color]');if(tm)tm.setAttribute('content',S.theme==='dark'?'#1A1420':'#F5F1EA');
  const v={home,today,results,spot:spotScreen,trip}[S.screen]||home;
  APP.innerHTML=v();
  const cur=S.screen==='trip'?'trip':S.screen==='home'?'home':'today';
  NAV.innerHTML=[['home','Home'],['today','Surf'],['trip','Trips']].map(t=>'<button data-act="go" data-to="'+t[0]+'"'+(cur===t[0]?' aria-current="page"':'')+'>'+t[1]+'</button>').join('');
}
function go(to){S.screen=to;render();window.scrollTo(0,0);}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='go'){go(b.dataset.to);return;}
  if(a==='set'){const k=b.dataset.k,v=b.dataset.v;S[k]=k==='drive'?+v:v;S.saved=false;savePrefs();render();return;}
  if(a==='theme'){S.theme=S.theme==='dark'?'light':'dark';savePrefs();render();return;}
  if(a==='spot'){S.spot=b.dataset.id;S.day=+b.dataset.day;S.logSize=null;S.logZone=0;go('spot');return;}
  if(a==='day'){S.day=+b.dataset.day;go('results');return;}
  if(a==='week'){go('results');return;}
  if(a==='pickday'){S.day=+b.dataset.day;render();return;}
  if(a==='board'){Object.assign(S,BOARDS[+b.dataset.k].v);S.day=0;savePrefs();go('results');return;}
  if(a==='useboard'){Object.assign(S,BOARDS[+b.dataset.k].v);S.saved=false;savePrefs();render();return;}
  if(a==='saveboard'){const v={skill:S.skill,board:S.board,drive:S.drive,time:S.time,size:S.size,wave:S.wave};
    const name=L[S.board]+' · '+SZS[S.size];BOARDS=BOARDS.filter(x=>x.name!==name).concat([{name,v}]);store.set('boards',BOARDS);S.saved=true;render();return;}
  if(a==='refresh'){LOADED=false;render();loadAll(true);return;}
  if(a==='logzone'){S.logZone=+b.dataset.k;render();return;}
  if(a==='logsize'){S.logSize=b.dataset.v;render();return;}
  if(a==='logsave'){if(!S.logSize)return;const spot=spotById(S.spot),ev=evaluate(spot,0);
    const row=ev?ev.nowRow:null,z=spot.zones[S.logZone]||spot.zones[0];
    REPORTS.push({at:Date.now(),spot:spot.id,zone:z.name,saw:S.logSize,said:row?fmtRange(row.base*z.k):'–',
      model:row?{swell:row.swell,per:row.per,dir:row.dir,ws:row.ws,wd:row.wd,tide:row.tide?+row.tide.v.toFixed(1):null,base:row.base==null?null:+row.base.toFixed(2)}:null});
    store.set('reports',REPORTS);S.logSize=null;render();return;}
  if(a==='copy'){const txt=JSON.stringify(REPORTS);const done=()=>{S.copied=true;render();};
    if(navigator.clipboard)navigator.clipboard.writeText(txt).then(done,()=>{});return;}
});
render();
loadAll(false).catch(()=>{LOADED=true;ERRORS.push('everything');render();});
})();
