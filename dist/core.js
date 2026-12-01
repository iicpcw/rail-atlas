/* Pure routing helpers: original OSM node IDs preserve topology. */
const Core=(()=>{
function km(a,b){let r=Math.PI/180,p=(b[0]-a[0])*r,q=(b[1]-a[1])*r,s=Math.sin(p/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(q/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,s)))}
function ellipse(a,b,bend=.04){
 const rad=Math.PI/180,project=lat=>Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,lat))*rad/2));
 let end=b[1];while(end-a[1]>180)end-=360;while(end-a[1]<-180)end+=360;
 const ax=a[1]*rad,ay=project(a[0]),bx=end*rad,by=project(b[0]),dx=bx-ax,dy=by-ay;
 // Use a common polar bound for every curve in the group; distinct bends remain distinct.
 const room=Math.max(0,project(85)-Math.max(Math.abs(ay),Math.abs(by))),scale=Math.abs(dx)>.000001?Math.min(1,room/(.55*Math.abs(dx))):1;
 const out=[];for(let i=0;i<=100;i++){const t=Math.PI*i/100,u=(1-Math.cos(t))/2,v=bend*scale*Math.sin(t);out.push([(2*Math.atan(Math.exp(ay+dy*u+dx*v))-Math.PI/2)/rad,(ax+dx*u-dy*v)/rad])}
 out[0]=[...a];out[100]=[b[0],end];return out;
}
function geoJSONPath(path){
 if(path.breaks?.length){const bounds=[0,...path.breaks,path.length],parts=[];for(let i=1;i<bounds.length;i++){const segment=path.slice(bounds[i-1],bounds[i]);if(segment.length<2)continue;const g=geoJSONPath(segment);parts.push(...(g.type==='LineString'?[g.coordinates]:g.coordinates))}return{type:'MultiLineString',coordinates:parts}}
 const wrap=x=>((x+180)%360+360)%360-180,segments=[];let current=[[wrap(path[0][1]),path[0][0]]];
 for(let i=1;i<path.length;i++){let a=current.at(-1),lon=wrap(path[i][1]),lat=path[i][0],delta=lon-a[0];
   if(Math.abs(delta)>180){let adjusted=lon+(delta>180?-360:360),edge=delta>180?-180:180,t=(edge-a[0])/(adjusted-a[0]),cross=a[1]+(lat-a[1])*t;current.push([edge,cross]);segments.push(current);current=[[-edge,cross],[lon,lat]]}else current.push([lon,lat]);
 }segments.push(current);return segments.length===1?{type:'LineString',coordinates:segments[0]}:{type:'MultiLineString',coordinates:segments};
}
class Heap{constructor(){this.h=[]}push(v){let h=this.h;h.push(v);let i=h.length-1;while(i){let p=(i-1)>>1;if(h[p][0]<=v[0])break;h[i]=h[p];i=p}h[i]=v}pop(){let h=this.h,r=h[0],v=h.pop();if(h.length){let i=0;while(i*2+1<h.length){let j=i*2+1;if(j+1<h.length&&h[j+1][0]<h[j][0])j++;if(h[j][0]>=v[0])break;h[i]=h[j];i=j}h[i]=v}return r}}
 const prepared=new WeakMap();
 function prepare(elements){
  if(prepared.has(elements))return prepared.get(elements);
  const xy=new Map(),graph=new Map(),operators=new Map();for(const w of elements){if(w.type!=='way'||!w.nodes||!w.geometry)continue;w.nodes.forEach((id,i)=>{const p=w.geometry[i];if(p){xy.set(id,[p.lat,p.lon]);if(w.tags?.operator){if(!operators.has(id))operators.set(id,new Set());operators.get(id).add(w.tags.operator)}}});for(let i=1;i<w.nodes.length;i++){const a=w.nodes[i-1],b=w.nodes[i];if(!xy.has(a)||!xy.has(b))continue;const d=km(xy.get(a),xy.get(b));if(!graph.has(a))graph.set(a,new Map());if(!graph.has(b))graph.set(b,new Map());graph.get(a).set(b,d);graph.get(b).set(a,d)}}
  const component=new Map();let number=0;for(const id of graph.keys()){if(component.has(id))continue;const stack=[id];component.set(id,++number);while(stack.length){const u=stack.pop();for(const v of graph.get(u).keys())if(!component.has(v)){component.set(v,number);stack.push(v)}}}
  const cells=new Map();for(const[id,p]of xy){const key=Math.floor(p[0]*20)+','+(((Math.floor(p[1]*20)+3600)%7200+7200)%7200-3600);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(id)}
  const value={xy,graph,operators,component,cells,nearCache:new Map()};prepared.set(elements,value);return value;
 }

function nearby(elements,p){const {xy,graph,cells,nearCache}=prepare(elements),key=p.join(',');if(nearCache.has(key))return nearCache.get(key);
 const near=[],dy=1.5/110,dx=Math.min(180,dy/Math.max(.001,Math.cos((Math.abs(p[0])+dy)*Math.PI/180)));
 for(let lat=Math.floor((p[0]-dy)*20);lat<=Math.floor((p[0]+dy)*20);lat++)for(let lon=Math.floor((p[1]-dx)*20);lon<=Math.floor((p[1]+dx)*20);lon++){const wrapped=((lon+3600)%7200+7200)%7200-3600;for(const id of cells.get(lat+','+wrapped)||[]){const d=km(p,xy.get(id));if(d<=1.5&&graph.has(id))near.push([id,d])}}
 near.sort((a,b)=>a[1]-b[1]);nearCache.set(key,near);while(nearCache.size>128)nearCache.delete(nearCache.keys().next().value);return near;
}

function route(elements,a,b,options={}){const {xy:points,graph,component,cells}=prepare(elements);
function candidates(p){const all=nearby(elements,p);return all.filter(x=>x[1]<=all[0][1]+(options.snapSlack??.12))}
const starts=options.startNodeId!=null?(graph.has(options.startNodeId)?[[options.startNodeId,0]]:[]):options.exactStart?candidates(a).filter(x=>x[1]<1e-7):candidates(a),ends=new Map(candidates(b));if(!starts.length||!ends.size)throw Error('站点附近 1.5 km 内未找到轨道，请检查站点坐标');const connected=new Set(starts.map(([id])=>component.get(id)));for(const id of ends.keys())if(!connected.has(component.get(id)))ends.delete(id);if(!ends.size)throw Error('OSM 铁路网络不连通');let heap=new Heap(),cost=new Map(),prev=new Map(),best=Infinity,finish=null;
for(const [id,snap]of starts){cost.set(id,snap*4);heap.push([snap*4,id])}
while(heap.h.length){let [d,u]=heap.pop();if(d!==cost.get(u))continue;if(d>=best)break;if(ends.has(u)){const total=d+ends.get(u)*4;if(total<best){best=total;finish=u}}for(const [v,w]of graph.get(u)||[]){let nd=d+w;if(nd<(cost.get(v)??Infinity)){cost.set(v,nd);prev.set(v,u);heap.push([nd,v])}}}
if(finish!==null){let u=finish,out=[points.get(u)],ids=[u];while(prev.has(u)){u=prev.get(u);out.push(points.get(u));ids.push(u)}out.reverse();out.nodeIds=ids.reverse();return out}throw Error('OSM 铁路网络不连通或超出查询范围；请补充途经站后重试')}

return{km,ellipse,route,geoJSONPath,prepare,nearby};})();
if(typeof module!=='undefined')module.exports=Core;

