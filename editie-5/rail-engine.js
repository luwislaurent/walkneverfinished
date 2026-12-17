// OSM track geometry, not road directions. Reconstructed journeys, not live timetables.
const TRACKS={
 'gentstop-gentstation':{kind:'tram',master:4307991,box:[51.025,3.69,51.064,3.745],via:[[51.05071,3.71360],[51.05043,3.70996]]},
 'coaststation-coaststop':{kind:'tram',master:3348003,box:[51.275,3.035,51.335,3.155],via:[[51.310278,3.108333],[51.303333,3.085278],[51.300833,3.078611],[51.296667,3.076111]]},
 'gentstation-coaststation':{kind:'rail',box:[50.99,3.08,51.34,3.74],via:[[51.197,3.217]]}
};
function trackPath(elements,anchors,strict=false){
 const nodes=new Map(),edges=new Map();
 function add(a,b,w){if(!edges.has(a))edges.set(a,[]);edges.get(a).push([b,w]);}
 for(const way of elements){if(way.type!=='way'||!way.nodes||!way.geometry)continue;for(let i=0;i<way.nodes.length;i++){const p=way.geometry[i];if(p)nodes.set(way.nodes[i],[p.lat,p.lon]);}for(let i=1;i<way.nodes.length;i++){const a=way.nodes[i-1],b=way.nodes[i];if(!nodes.has(a)||!nodes.has(b))continue;const w=metres(nodes.get(a),nodes.get(b));add(a,b,w);add(b,a,w);}}
 function nearby(p){return [...nodes].filter(([id])=>edges.has(id)).map(([id,q])=>[id,metres(p,q)]).sort((a,b)=>a[1]-b[1]).slice(0,strict?6:12).filter(x=>x[1]<(strict?120:650));}
 function segment(a,b){const starts=nearby(a),ends=nearby(b);if(!starts.length||!ends.length)throw Error('No track close to stop');const targets=new Map(ends),dist=new Map(),prev=new Map(),heap=[];function push(x){let i=heap.length;heap.push(x);while(i){let p=(i-1)>>1;if(heap[p][0]<=x[0])break;heap[i]=heap[p];i=p;}heap[i]=x;}function pop(){const a=heap[0],x=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=x[0])break;heap[i]=heap[j];i=j;}heap[i]=x;}return a;}for(const [id,d] of starts){dist.set(id,d*5);push([d*5,id]);}let best=Infinity,finish=null;while(heap.length){const [d,id]=pop();if(d!==dist.get(id))continue;if(d>=best)break;if(targets.has(id)&&d+targets.get(id)*5<best){best=d+targets.get(id)*5;finish=id;}for(const [n,w] of edges.get(id)||[]){const nd=d+w;if(nd<(dist.get(n)??Infinity)){dist.set(n,nd);prev.set(n,id);push([nd,n]);}}}if(finish===null)throw Error('Disconnected tracks');const path=[];for(let id=finish;id!==undefined;id=prev.get(id))path.push(nodes.get(id));return path.reverse();}
 const out=[];if(strict){ // One connected path, not separately snapped segments that can jump between parallel tracks.
 const path=segment(anchors[0],anchors.at(-1));let last=-1;for(const a of anchors.slice(1,-1)){let best=Infinity,index=-1;for(let i=Math.max(0,last);i<path.length;i++){const d=metres(a,path[i]);if(d<best){best=d;index=i;}}if(best>150||index<last)throw Error('Track misses required stop');last=index;}out.push(...path);
 }else for(let i=1;i<anchors.length;i++)out.push(...segment(anchors[i-1],anchors[i]));if(out.length<2)throw Error('Empty track');return out;
}
async function calculateLegacyTrack(spec,a,b){const q=`[out:json][timeout:35];way[railway=${spec.kind}][!disused][!abandoned](${spec.box.join(',')});out geom;`;let error;for(const endpoint of ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']){try{const res=await fetch(endpoint+'?data='+encodeURIComponent(q),{signal:AbortSignal.timeout(45000)});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();return trackPath(data.elements,[a,...(spec.via||[]),b]);}catch(e){error=e;}}throw error;}

// Query the mapped public transport line first, then physical tram rails in the area.
// Railway mode intentionally uses the unchanged V11 implementation.
async function calculateTrack(spec,a,b){
 if(spec.kind==='rail')return calculateLegacyTrack(spec,a,b);
 const bbox=spec.box.join(','),anchors=[a,...(spec.via||[]),b];
 const queries=[`[out:json][timeout:25];rel(${spec.master});rel(r);way(r)[railway~"^(tram|light_rail|rail)$"](${bbox});out geom;`, `[out:json][timeout:25];way[railway~"^(tram|light_rail)$"][!disused][!abandoned](${bbox});out geom;`];
 const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter'];
 let err;for(const q of queries){const attempts=endpoints.map(async endpoint=>{const res=await fetch(endpoint+'?data='+encodeURIComponent(q),{signal:AbortSignal.timeout(32000)});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();return trackPath(data.elements,anchors,true);});try{return await Promise.any(attempts)}catch(e){err=e;}}
 throw Error('Mapped tram tracks unavailable');
}
