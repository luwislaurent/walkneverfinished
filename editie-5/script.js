const $=id=>document.getElementById(id);let dayIndex=0,activeDay=WEEK[0],t=480,locked=true,map,marker,trail,freeze=0,previousPhoto=false,ac;const routes={},routeErrors=[];const fmt=v=>{v=Math.max(0,Math.min(1439,Math.floor(v+1e-7)));return `${String(Math.floor(v/60)).padStart(2,'0')}:${String(v%60).padStart(2,'0')}`};
function metres(a,b){const r=Math.PI/180,dy=(b[0]-a[0])*r,dx=(b[1]-a[1])*r;return 6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(dy/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dx/2)**2)))}
const geometryCache=new WeakMap();
function geometry(points){let g=geometryCache.get(points);if(!g){const lengths=points.slice(1).map((p,i)=>metres(points[i],p));g={lengths,total:lengths.reduce((a,b)=>a+b,0)};geometryCache.set(points,g)}return g}
function part(points,f){const {lengths,total}=geometry(points);let rem=total*f,out=[points[0]];for(let i=0;i<lengths.length;i++){if(rem>=lengths[i]){rem-=lengths[i];out.push(points[i+1])}else{const k=rem/(lengths[i]||1),a=points[i],b=points[i+1];out.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]);break}}return{out,dist:total*f}}
function decode(s){let i=0,lat=0,lon=0,out=[];function read(){let v=0,shift=0,b;do{if(i>=s.length)throw Error('Invalid route');b=s.charCodeAt(i++)-63;v|=(b&31)<<shift;shift+=5}while(b>=32);return v&1?~(v>>1):v>>1}while(i<s.length){lat+=read();lon+=read();out.push([lat/1e6,lon/1e6])}return out}
async function request(url){const res=await fetch(url,{signal:AbortSignal.timeout(18000)});if(!res.ok)throw Error('HTTP '+res.status);return res.json()}
async function geocode(q){const data=await request('https://photon.komoot.io/api/?limit=5&lang=en&q='+encodeURIComponent(q));const f=data.features[0];if(!f)throw Error('No result: '+q);const [x,y]=f.geometry.coordinates;if(x<2.9||x>3.85||y<50.95||y>51.4)throw Error('Outside Ghent: '+q);return[y,x]}
async function calculate(points){const query={locations:points.map(p=>({lat:p[0],lon:p[1],type:'break'})),costing:'pedestrian',costing_options:{pedestrian:{walking_speed:5}},units:'kilometers'};const data=await request('https://valhalla1.openstreetmap.de/route?json='+encodeURIComponent(JSON.stringify(query)));const result=data.trip.legs.flatMap(l=>decode(l.shape));if(result.length<2)throw Error('Empty route');return result}
const transitFallback={
 'gentstop-gentstation':[[51.05034,3.71773],[51.05071,3.71360],[51.05043,3.70996],[51.04797,3.70972],[51.04279,3.71108],[51.03857,3.71064],[51.03696,3.70944]],
 'coaststation-coaststop':[[51.31339,3.13269],[51.31285,3.12298],[51.30891,3.11686],[51.310278,3.108333],[51.303333,3.085278],[51.300833,3.078611],[51.296667,3.076111],[51.291389,3.066111]],
 'gentstation-coaststation':[[51.03696,3.70944],[51.0355,3.695],[51.039,3.659],[51.051,3.573],[51.067,3.535],[51.083,3.487],[51.092,3.448],[51.102,3.393],[51.127,3.329],[51.1484,3.273],[51.16856,3.24107],[51.197,3.217],[51.211,3.203],[51.228,3.201],[51.255,3.186],[51.283,3.159],[51.306,3.137],[51.31339,3.13269]]
};
const fixedStops={gentstop:transitFallback['gentstop-gentstation'][0],gentstation:transitFallback['gentstop-gentstation'].at(-1),coaststation:transitFallback['coaststation-coaststop'][0],coaststop:transitFallback['coaststation-coaststop'].at(-1)};
const approximate=new Set(Object.keys(transitFallback));
// Nominal commercial speeds in km/h; the authored timetable remains authoritative.
function movementSpeed(s){if(s.mode==='train')return s.loc==='gentstation'?61:68;if(s.mode==='tram')return ['coaststation','coaststop'].includes(s.loc)?29:15;if(s.to)return s.reason==='I WAS IN A RUSH'?6:5;if(s.loc==='work'&&s.reason==='WORKING')return 2;return 0;}
function workPosition(origin,elapsed){const a=elapsed*0.17,b=elapsed*0.113;const north=3.5*Math.sin(a)+2.5*Math.sin(b),east=4*Math.sin(a*0.73)+2*Math.cos(b*1.3);return [origin[0]+north/111320,origin[1]+east/(111320*Math.cos(origin[0]*Math.PI/180))];}
const trackCacheKey='ed5-v11-track-geometry';
function restoreTracks(){try{const data=JSON.parse(localStorage.getItem(trackCacheKey)||'{}');for(const [k,points] of Object.entries(data)){if(k!=='gentstation-coaststation'||!TRACKS[k]||!Array.isArray(points)||points.length<2||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))continue;routes[k]=points;approximate.delete(k)}}catch(e){}}
function saveTracks(){try{const old=JSON.parse(localStorage.getItem(trackCacheKey)||'{}');if(!approximate.has('gentstation-coaststation'))old['gentstation-coaststation']=routes['gentstation-coaststation'];localStorage.setItem(trackCacheKey,JSON.stringify(old));localStorage.setItem('ed5-v12-tram-tracks',JSON.stringify(Object.fromEntries(Object.keys(TRACKS).filter(k=>TRACKS[k].kind==='tram'&&!approximate.has(k)).map(k=>[k,routes[k]]))))}catch(e){}}
function restoreTrams(){try{const data=JSON.parse(localStorage.getItem('ed5-v12-tram-tracks')||'{}');for(const [k,p] of Object.entries(data)){if(TRACKS[k]?.kind==='tram'&&Array.isArray(p)&&p.length>2&&p.every(q=>Array.isArray(q)&&q.length===2&&q.every(Number.isFinite))){routes[k]=p;approximate.delete(k)}}}catch(e){}}
async function refineRoute(key,spec){if(!approximate.has(key))return;const [a,b]=key.split('-');try{const exact=await calculateTrack(spec,P[a],P[b]);routes[key]=[P[a],...exact,P[b]];approximate.delete(key);saveTracks();render()}catch(e){routeErrors.push(key+' (APPROXIMATE: '+e.message+')')}}

Object.assign(P,fixedStops);Object.assign(routes,transitFallback);
function routeKey(s){return routes[s.loc+'-'+s.to]?s.loc+'-'+s.to:s.to+'-'+s.loc;}
async function loadRoutes(){
try{const cached=JSON.parse(localStorage.getItem('ed5-monday-v2-routes')||'null');if(cached?.routes&&cached?.P){Object.assign(P,cached.P);Object.assign(routes,cached.routes)}}catch(e){}
Object.assign(P,fixedStops);Object.assign(routes,transitFallback);restoreTracks();restoreTrams();
const tramJobs=Object.entries(TRACKS).filter(([,spec])=>spec.kind==='tram').map(([key,spec])=>refineRoute(key,spec));
const keys=Object.keys(queries).filter(k=>!(k in fixedStops));await Promise.all(keys.map(async k=>{try{P[k]=await geocode(queries[k])}catch(e){routeErrors.push(k)}}));P.smoke=P.kot;P.middle=P.school;
let waypoints=[];if(!routes['kot-school'])for(const street of via){try{waypoints.push(await geocode(street+', Gent, Belgium'))}catch(e){routeErrors.push(street)}}
const jobs=new Map();for(const d of WEEK)for(const a of d){if(!a.to||a.mode||route(a))continue;const k=[a.loc,a.to].sort().join('-');if(!jobs.has(k))jobs.set(k,a)}
for(const a of jobs.values()){try{const points=a.loc==='kot'&&a.to==='school'?[P.kot,...waypoints,P.school]:[P[a.loc],P[a.to]];routes[a.loc+'-'+a.to]=[P[a.loc],...await calculate(points),P[a.to]];render()}catch(e){routeErrors.push(a.loc+' → '+a.to)}}
$('routeStatus').textContent='';$('routeStatus').style.display='none';
await Promise.all([...tramJobs,refineRoute('gentstation-coaststation',TRACKS['gentstation-coaststation'])]);
$('routeStatus').textContent='';$('routeStatus').style.display='none';if(routeErrors.length)$('routeStatus').title=routeErrors.join(', ');render()}

const reverseCache=new WeakMap();
function route(s){const direct=routes[s.loc+'-'+s.to];if(direct)return direct;const r=routes[s.to+'-'+s.loc];if(!r)return null;if(!reverseCache.has(r))reverseCache.set(r,[...r].reverse());return reverseCache.get(r)}
function state(){const i=activeDay.findLastIndex(s=>s.t<=t),s=activeDay[i],end=activeDay[i+1]?.t??1440;let pos=P[s.loc],passed=[],dist=0,missing=false,tripDist=0,tripElapsed=0,tripMissing=false;for(let j=0;j<=i;j++){const a=activeDay[j];if(!a.to)continue;const r=route(a);if(!r){missing=true;tripMissing=true;tripDist=0;tripElapsed=j===i?t-a.t:activeDay[j+1].t-a.t;continue}const p=part(r,j===i?(t-a.t)/(end-a.t):1);passed.push(p.out);dist+=p.dist;tripDist=p.dist;tripElapsed=(j===i?t-a.t:activeDay[j+1].t-a.t);tripMissing=false;if(j===i)pos=p.out.at(-1)}if(s.loc==='work'&&s.reason==='WORKING'&&!s.to)pos=workPosition(P.work,t-s.t);return{s,pos,passed,dist,missing,tripDist,tripElapsed,tripMissing,elapsed:t-s.t,photo:photoAt(dayIndex,t)}}
function clickSound(){try{ac??=new (window.AudioContext||window.webkitAudioContext)();ac.resume();const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.setValueAtTime(900,ac.currentTime);o.frequency.exponentialRampToValueAtTime(140,ac.currentTime+.045);g.gain.setValueAtTime(.09,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.06);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.065)}catch(e){}}
let lastMapPos=null,lastStats='',lastClock='';
function render(){const q=state(),s=q.s,p=q.photo;const clock=fmt(t);if(clock!==lastClock){$('clock').textContent=clock;if(document.activeElement!==$('time'))$('time').value=clock;$('scrub').value=Math.floor(t);lastClock=clock;}$('moment').classList.toggle('photo-mode',!!p);$('photo').hidden=!p;if(p&&$('image').dataset.path!==p.path){$('image').dataset.path=p.path;$('photoerror').hidden=true;$('image').alt=p.label;$('image').src='https://raw.githubusercontent.com/luwislaurent/walkneverfinished/main/'+p.path.split('/').map(encodeURIComponent).join('/');}$('status').textContent=p?'I STOPPED:':s.to&&!s.mode?'KEPT WALKING:':'NOT WALKING:';$('reason').textContent=p?p.text:s.mode?'I WAS ON THE '+s.mode.toUpperCase():s.reason;const data=[['LOCATION',s.mode?names[s.loc]+' → '+names[s.to]:names[s.loc]],['COORDINATES',s.to&&!route(s)?'PENDING':(s.mode&&approximate.has(routeKey(s))?'≈ ':'')+q.pos.map(x=>x.toFixed(5)).join(', ')],['DISTANCE',q.tripMissing?'PENDING':(q.tripDist/1000).toFixed(2)+' KM'],['DURATION',Math.floor(q.tripElapsed+1e-7)+' MIN'],['SPEED',p?'0 KM/H':(s.mode?'EST. ':'')+movementSpeed(s)+' KM/H'],['REASON',p?'PHOTO STOP':s.purpose||s.reason]];const statsKey=JSON.stringify(data);if(statsKey!==lastStats){$('stats').replaceChildren(...data.map(([k,v])=>{const e=document.createElement('div');e.textContent=k+': '+v;return e}));lastStats=statsKey;}if(map){marker.setLatLng(q.pos);trail.setLatLngs(q.passed);if(locked&&(!lastMapPos||metres(lastMapPos,q.pos)>.25)){const zoom=map.getZoom();const offset=map.project(q.pos,zoom).subtract(map.project(map.getCenter(),zoom));if(Math.abs(offset.x)>map.getSize().x*.7||Math.abs(offset.y)>map.getSize().y*.7){map.setView(q.pos,zoom,{animate:false});}else if(Math.abs(offset.x)>=1||Math.abs(offset.y)>=1){map.panBy(offset,{animate:false});}lastMapPos=[...q.pos]}}if(p&&!previousPhoto){freeze=performance.now()+1000;clickSound()}previousPhoto=p}
function setTime(v,catchPhoto=true){v=Math.max(0,Math.min(1439.9999,v));if(catchPhoto){if(performance.now()<freeze)return;const hit=crossedPhoto(dayIndex,t,v);if(hit)v=hit.t}t=v;render()}
function mode(v){locked=v;lastMapPos=null;$('lock').setAttribute('aria-pressed',v);$('free').setAttribute('aria-pressed',!v);if(map){for(const k of ['dragging','scrollWheelZoom','touchZoom','doubleClickZoom'])map[k][v?'disable':'enable']()}render()}
$('image').onerror=()=>{$('photoerror').hidden=false};if(window.L){map=L.map('map',{zoomControl:false,scrollWheelZoom:false,dragging:false}).setView(P.kot,17);$('map').querySelector('.fallback')?.remove();L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:19,updateWhenIdle:false,updateInterval:100,keepBuffer:4}).addTo(map);L.control.zoom({position:'topright'}).addTo(map);trail=L.polyline([],{color:'#ffdc00',weight:5,opacity:1}).addTo(map);marker=L.marker(P.kot,{icon:L.divIcon({className:'pin',iconSize:[16,16]})}).addTo(map)}else{$('routeStatus').style.display='block';$('routeStatus').textContent='MAP LIBRARY UNAVAILABLE — INTERNET REQUIRED'}
$('time').onchange=e=>{cancelScroll();if(e.target.value)setTime(minute(e.target.value),false)};$('earlier').onclick=()=>{cancelScroll();advanceMinutes(-1)};$('later').onclick=()=>{cancelScroll();advanceMinutes(1)};$('scrub').oninput=e=>{cancelScroll();setTime(+e.target.value,false)};$('lock').onclick=()=>mode(true);$('free').onclick=()=>mode(false);$('choose').onclick=()=>$('chooser').showModal();$('close').onclick=()=>$('chooser').close();for(const p of PHOTOS){const b=document.createElement('button');b.textContent=DAYS[p.day]+' — '+fmt(p.t)+' — '+p.label;b.onclick=()=>{cancelScroll();changeDay(p.day,p.t);$('chooser').close()};$('photochoices').append(b);}// V6: continuous time and travel through the entire week, with activity-aware speed.
let budget=0,frame=0,last=0,velocity=0;
function cancelScroll(){if(frame)cancelAnimationFrame(frame);frame=0;budget=0;last=0;velocity=0;}
function changeDay(i,at=t){cancelScroll();setDay(i,at);render()}
function setDay(i,at){dayIndex=Math.max(0,Math.min(6,i));activeDay=WEEK[dayIndex];t=Math.max(0,Math.min(1439.9999,at));previousPhoto=false;freeze=0;lastMapPos=null;lastClock='';const date=`${14+dayIndex}/12/26`;$('topdate').textContent='DATUM:'+date;$('datebig').textContent='DATUM:'+date;$('dayname').textContent=DAYS[dayIndex];$('dayselect').value=String(dayIndex);$('nextday').disabled=dayIndex===6;$('prevday').disabled=dayIndex===0;}
$('nextday').onclick=()=>changeDay(dayIndex+1,300);$('prevday').onclick=()=>changeDay(dayIndex-1,300);$('dayselect').onchange=e=>changeDay(+e.target.value,300);
// Rate is measured in simulated minutes per unit of scroll effort.
// Equal map-distance per scroll effort, even when authored walking times differ.
// Keep the clock and train behavior of V11; 5/6 km/h are the nominal walk speeds.
function rate(s){if(s.to){if(s.mode==='train')return movementSpeed(s)/5;const r=route(s),idx=activeDay.indexOf(s),duration=(activeDay[idx+1]?.t??1440)-s.t;const actual=r&&duration>0?geometry(r).total/1000*60/duration:0;return actual>0?movementSpeed(s)/actual:movementSpeed(s)/5;}if(s.reason.includes('SMOKING'))return 3;if(s.reason==='SLEEPING')return 60;return 30}
function advanceMinutes(amount){if(performance.now()<freeze)return false;const dir=Math.sign(amount);let dest=t+amount;
  const hit=crossedPhoto(dayIndex,t,dest);if(hit){setTime(hit.t);return false;}
  if(dest>=1440){if(dayIndex===6){setTime(1439.9999);return false;}setDay(dayIndex+1,dest-1440);render();return true;}
  if(dest<0){if(dayIndex===0){setTime(0);return false;}setDay(dayIndex-1,1440+dest);render();return true;}
  setTime(dest);return true;
}
function scrollFrame(now){frame=0;if(now<freeze){budget=0;velocity=0;last=0;return;}if(Math.abs(budget)<.015){budget=0;velocity=0;last=0;return;}
  const dt=last?Math.min(40,now-last):16.7;last=now;
  const dir=Math.sign(budget);const probe=Math.max(0,Math.min(1439.9999,t+(dir<0?-1e-5:0)));const s=activeDay.findLast(x=>x.t<=probe);const speed=rate(s);
  // Ease the input effort, not the clock: the rate switches immediately at activity boundaries.
  const desired=Math.min(1.8,Math.max(.20,Math.abs(budget)/20));velocity+=(desired-velocity)*(1-Math.exp(-dt/72));
  let effort=Math.min(Math.abs(budget),velocity*dt/16.7);const cost=12/speed;let amount=effort/cost;
  const idx=activeDay.indexOf(s);const boundary=dir>0?(activeDay[idx+1]?.t??1440):s.t;
  const room=Math.abs(boundary-t);if(room>1e-6&&amount>room){amount=room;effort=amount*cost;}
  budget-=dir*effort;const oldDay=dayIndex,oldTime=t;
  if(!advanceMinutes(dir*amount)){budget=0;velocity=0;last=0;return;}
  if(oldDay===dayIndex&&Math.abs(t-oldTime)<1e-9){budget=0;last=0;return;}
  frame=requestAnimationFrame(scrollFrame);
}
// A reversal is a brake, not a timed lock. The very next input can move either way.
function queueScroll(delta){
  if(performance.now()<freeze||!delta)return;
  const dir=Math.sign(delta);
  if(frame && Math.abs(budget)>=.015 && dir!==Math.sign(budget)){
    cancelScroll();
    return;
  }
  budget=Math.max(-20,Math.min(20,budget+delta*.22));
  if(!frame){last=0;frame=requestAnimationFrame(scrollFrame)}
}
window.addEventListener('wheel',e=>{if($('chooser').open||(!locked&&e.target.closest('#map')))return;e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?window.innerHeight:1);queueScroll(Math.max(-150,Math.min(150,delta)));},{passive:false});
window.addEventListener('keydown',e=>{if(['INPUT','BUTTON','SELECT'].includes(e.target.tagName)||$('chooser').open)return;if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();queueScroll(e.key==='ArrowDown'?65:-65)}});
let touchY=null;const left=document.querySelector('.left');left.addEventListener('touchstart',e=>{touchY=e.touches[0].clientY},{passive:true});left.addEventListener('touchmove',e=>{if(touchY===null)return;e.preventDefault();const y=e.touches[0].clientY;queueScroll((touchY-y)*1.4);touchY=y},{passive:false});left.addEventListener('touchend',()=>{touchY=null});left.addEventListener('touchcancel',()=>{touchY=null;cancelScroll()});
setDay(0,t);mode(true);if(map)loadRoutes();
