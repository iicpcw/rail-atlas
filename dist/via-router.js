// Joint station-track selection: carry all reachable platform candidates to the next leg.
const ViaRouter=(()=>{
 class Heap{constructor(){this.h=[]}push(v){let h=this.h,i=h.length;h.push(v);while(i){const p=(i-1)>>1;if(h[p][0]<=v[0])break;h[i]=h[p];i=p}h[i]=v}pop(){const h=this.h,r=h[0],v=h.pop();if(h.length){let i=0;while(i*2+1<h.length){let j=i*2+1;if(j+1<h.length&&h[j+1][0]<h[j][0])j++;if(h[j][0]>=v[0])break;h[i]=h[j];i=j}h[i]=v}return r}}
 const prepare=elements=>Core.prepare(elements);
 function route(elements,stops,options={}){
  const {xy,graph,operators,component,cells}=prepare(elements);
  const groups=stops.map((p,stationIndex)=>{const near=Core.nearby(elements,p);if(!near.length)throw Error('车站附近未找到本地轨道');const candidates=near.filter(x=>x[1]<=near[0][1]+Math.min(1.25,options.snapSlack??.75)),operator=options.operators?.[stationIndex],matches=id=>operator&&[...(operators.get(id)||[])].some(op=>op.split(';').some(v=>v.includes(operator)||operator.includes(v)));const matched=candidates.filter(([id])=>matches(id));return new Map(matched.length?matched:candidates)});
  let starts=new Map([...groups[0]].map(([id,d])=>[id,d*4]));const traces=[];
  for(let stage=1;stage<groups.length;stage++){
   // Distance to the station's 1.5 km candidate disk is a consistent lower bound.
   // It is zero for every destination candidate, preserving joint platform optimality.
   const estimates=new Map();const estimate=id=>{if(!estimates.has(id))estimates.set(id,Math.max(0,Core.km(xy.get(id),stops[stage])-1.5));return estimates.get(id)};
   const targets=groups[stage],reachable=new Set([...starts.keys()].map(id=>component.get(id))),remaining=new Set([...targets.keys()].filter(id=>reachable.has(component.get(id)))),cost=new Map(starts),prev=new Map(),heap=new Heap(),ends=new Map();for(const[id,d]of starts)heap.push([d+estimate(id),id,d]);
   while(remaining.size&&heap.h.length){const[,u,d]=heap.pop();if(d!==cost.get(u))continue;if(remaining.delete(u)){ends.set(u,d+targets.get(u)*4);if(!remaining.size)break}for(const[v,w]of graph.get(u)||[]){const nd=d+w;if(nd<(cost.get(v)??Infinity)){cost.set(v,nd);prev.set(v,u);heap.push([nd+estimate(v),v,nd])}}}
   if(!ends.size)throw Error('本地轨道在相邻停站之间不连通');const trace=new Map();for(const target of ends.keys()){let node=target;while(prev.has(node)&&!trace.has(node)){const parent=prev.get(node);trace.set(node,parent);node=parent}}traces.push(trace);starts=ends;
  }
  let end=[...starts].sort((a,b)=>a[1]-b[1])[0][0];const segments=[];
  for(let stage=traces.length-1;stage>=0;stage--){const ids=[end],prev=traces[stage];while(prev.has(end)){end=prev.get(end);ids.push(end)}segments.unshift(ids.reverse().map(id=>xy.get(id)))}
  return segments;
 }
 return{route};
})();
if(typeof module!=='undefined')module.exports=ViaRouter;
