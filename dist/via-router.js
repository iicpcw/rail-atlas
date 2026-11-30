// Joint station-track selection: carry all reachable platform candidates to the next leg.
const ViaRouter=(()=>{
 class Heap{constructor(){this.h=[]}push(v){let h=this.h,i=h.length;h.push(v);while(i){const p=(i-1)>>1;if(h[p][0]<=v[0])break;h[i]=h[p];i=p}h[i]=v}pop(){const h=this.h,r=h[0],v=h.pop();if(h.length){let i=0;while(i*2+1<h.length){let j=i*2+1;if(j+1<h.length&&h[j+1][0]<h[j][0])j++;if(h[j][0]>=v[0])break;h[i]=h[j];i=j}h[i]=v}return r}}
 const prepared=new WeakMap();
 function prepare(elements){
  if(prepared.has(elements))return prepared.get(elements);
  const xy=new Map(),graph=new Map(),operators=new Map();for(const w of elements){if(w.type!=='way'||!w.nodes||!w.geometry)continue;w.nodes.forEach((id,i)=>{const p=w.geometry[i];if(p){xy.set(id,[p.lat,p.lon]);if(w.tags?.operator){if(!operators.has(id))operators.set(id,new Set());operators.get(id).add(w.tags.operator)}}});for(let i=1;i<w.nodes.length;i++){const a=w.nodes[i-1],b=w.nodes[i];if(!xy.has(a)||!xy.has(b))continue;const d=Core.km(xy.get(a),xy.get(b));if(!graph.has(a))graph.set(a,new Map());if(!graph.has(b))graph.set(b,new Map());graph.get(a).set(b,d);graph.get(b).set(a,d)}}
  const component=new Map();let number=0;for(const id of graph.keys()){if(component.has(id))continue;const stack=[id];component.set(id,++number);while(stack.length){const u=stack.pop();for(const v of graph.get(u).keys())if(!component.has(v)){component.set(v,number);stack.push(v)}}}
  const value={xy,graph,operators,component};prepared.set(elements,value);return value;
 }
 function route(elements,stops,options={}){
  const {xy,graph,operators,component}=prepare(elements);
  const groups=stops.map((p,stationIndex)=>{const near=[];for(const[id,q]of xy){if(Math.abs(p[0]-q[0])>1.5/110)continue;const d=Core.km(p,q);if(d<1.5&&graph.has(id))near.push([id,d])}near.sort((a,b)=>a[1]-b[1]);if(!near.length)throw Error('车站附近未找到本地轨道');const candidates=near.filter(x=>x[1]<=near[0][1]+Math.min(1.25,options.snapSlack??.75)),operator=options.operators?.[stationIndex],matches=id=>operator&&[...(operators.get(id)||[])].some(op=>op.split(';').some(v=>v.includes(operator)||operator.includes(v)));const matched=candidates.filter(([id])=>matches(id));return new Map(matched.length?matched:candidates)});
  let starts=new Map([...groups[0]].map(([id,d])=>[id,d*4]));const traces=[];
  for(let stage=1;stage<groups.length;stage++){
   const targets=groups[stage],reachable=new Set([...starts.keys()].map(id=>component.get(id))),remaining=new Set([...targets.keys()].filter(id=>reachable.has(component.get(id)))),cost=new Map(starts),prev=new Map(),heap=new Heap(),ends=new Map();for(const[id,d]of starts)heap.push([d,id]);
   while(remaining.size&&heap.h.length){const[d,u]=heap.pop();if(d!==cost.get(u))continue;if(remaining.delete(u)){ends.set(u,d+targets.get(u)*4);if(!remaining.size)break}for(const[v,w]of graph.get(u)||[]){const nd=d+w;if(nd<(cost.get(v)??Infinity)){cost.set(v,nd);prev.set(v,u);heap.push([nd,v])}}}
   if(!ends.size)throw Error('本地轨道在相邻停站之间不连通');const trace=new Map();for(const target of ends.keys()){let node=target;while(prev.has(node)&&!trace.has(node)){const parent=prev.get(node);trace.set(node,parent);node=parent}}traces.push(trace);starts=ends;
  }
  let end=[...starts].sort((a,b)=>a[1]-b[1])[0][0];const segments=[];
  for(let stage=traces.length-1;stage>=0;stage--){const ids=[end],prev=traces[stage];while(prev.has(end)){end=prev.get(end);ids.push(end)}segments.unshift(ids.reverse().map(id=>xy.get(id)))}
  return segments;
 }
 return{route};
})();
if(typeof module!=='undefined')module.exports=ViaRouter;
