const StationMatch=(()=>{
const aliases={'四条河原町':'京都河原町','新桥':'新橋','东京':'東京','惠比寿':'恵比寿','成田机场':'成田空港','京成上野':'京成上野'};
const identities=new Map();
const normalize=s=>String(s||'').trim().replace(/(站|駅)$/,'');
function names(tags){return [...new Set(Object.entries(tags).filter(([k])=>/^(?:(?:old_|alt_|official_|short_|former_)?name)(?::|$)|^uic_name$/.test(k)).flatMap(([,v])=>String(v||'').split(';')).map(normalize).filter(Boolean))]}
function learn(tags){const id=tags.osm_id;if(!id)return;for(const n of names(tags)){const set=identities.get(n)||new Set();set.add(id);identities.set(n,set)}}
function same(a,b){a=normalize(a);b=normalize(b);if(a===b||(aliases[a]||a)===(aliases[b]||b))return true;const x=identities.get(a),y=identities.get(b);return !!x&&!!y&&x.size===1&&y.size===1&&[...x][0]===[...y][0]}
function context(t={}){const pair=[t.from,t.to].join('|'),carrier=t.raw?.['承运']||'';
if(/广东城际|廣東城際/.test(carrier)||/琶洲|白云机场东/.test(pair))return{label:'广东城际',operator:/广东城际|廣東城際|Guangdong Intercity|广州地铁集团|Guangzhou Metro Group/i,center:[23.2,113.4]};
if(/京成|Keisei/i.test(pair+' '+carrier))return{label:'京成电铁',operator:/京成|Keisei/i,center:[35.75,140]};
if(/JRE|JR East|東日本旅客|东日本旅客/i.test(carrier)||/^(新桥|新橋|上野)\|(新桥|新橋|上野)$/.test(pair))return{label:'JR 东日本',operator:/JR.?East|東日本旅客|东日本旅客|JRE/i,center:[35.7,139.77]};
if(/国铁|國鐵|铁路局|铁路集团|局集团|China Railway/i.test(carrier)||/嘉兴南|上海南/.test(pair)||/^[GDKTZYCSP]\d/i.test(t.raw?.['班次']||''))return{label:'国铁',operator:/中国铁路|中國鐵路|国铁|國鐵|China Railway|铁路局|局集团|铁路集团/i,center:/嘉兴南|上海南/.test(pair)?[31,121]:null};return{label:carrier,operator:null,center:null}}
function rank(candidates,name,t){const ctx=context(t),anchor=t?._lastPoint||ctx.center;function score(c){return(ctx.operator?.test(c.operator)?1000:0)+(c.name===(aliases[name]||name)?100:0)-(anchor?Core.km(c.xy,anchor):0)}return [...candidates].sort((a,b)=>score(b)-score(a))}
function profile(t={}){const line=String(t.raw?.['线路']||'').trim().normalize('NFKC');if(line&&!/新幹線|新干线|shinkansen/i.test(line))return 'line:'+line;const text=[t.raw?.['班次'],t.raw?.['型号'],t.raw?.['线路']].filter(Boolean).join(' ').normalize('NFKC');return /のぞみ|ひかり|こだま|みずほ|さくら|つばめ|はやぶさ|はやて|やまびこ|なすの|とき|たにがわ|かがやき|はくたか|あさま|つるぎ|新幹線|新干线|\b(?:nozomi|hikari|kodama|shinkansen)\b/i.test(text)?'shinkansen':''}
function joint(groups,trip){
 if(/のぞみ|ひかり|こだま|nozomi|hikari|kodama/i.test(String(trip.raw?.['班次']||'')))groups=groups.map(g=>{const central=g.filter(c=>/東海旅客鉄道|JR Central/.test(c.operator||''));return central.length?central:g});
 if(profile(trip)==='shinkansen')groups=groups.map(g=>{const hs=g.filter(c=>/新幹線|Shinkansen/i.test([c.tags?.network,c.tags?.name,c.tags?.railway].join(' '))||c.tags?.highspeed==='yes');return hs.length?hs:g});

 const ctx=context(trip),op=c=>String(c.tags?.['operator:wikidata']||c.tags?.operator||c.operator||'').split(';')[0].trim();
 const metro=c=>c.tags?.subway==='yes'||c.tags?.station==='subway';
 const family=c=>/旅客鉄道|\bJR\b|Japan Railway/i.test(op(c))?'JR':op(c);
 const families=groups.map(g=>new Set(g.map(family).filter(Boolean)));
 let preferred=[...families[0]].filter(f=>families.every(s=>s.has(f)));
 // Missing OSM operator tags are not evidence for a nearby private railway.
 if(!preferred.length&&families.some(s=>s.has('JR'))&&groups.every(g=>g.some(c=>!family(c)||family(c)==='JR')))preferred=['JR'];
 const highSpeed=c=>/新幹線|Shinkansen/i.test(c.tags?.network||'');const allHighSpeed=groups.every(g=>g.some(highSpeed));
 const nodeCost=(c,i)=>(!allHighSpeed&&highSpeed(c)?20:0)+(metro(c)?4:0)+(preferred.length&&family(c)&&!preferred.includes(family(c))?80:0)+(ctx.operator&&!ctx.operator.test(c.operator)?10000:0)+(ctx.center&&(i===0||i===groups.length-1)?Core.km(c.xy,ctx.center):0);
 // Match every stop together, so a namesake metro station cannot slip into a mainline trip.
 let costs=groups[0].map(c=>nodeCost(c,0));const previous=[];
 for(let i=1;i<groups.length;i++){
  const parents=[],next=groups[i].map((candidate,j)=>{let best=Infinity,parent=0;groups[i-1].forEach((before,k)=>{const a=op(before),b=op(candidate),same=a&&a===b;const score=costs[k]+Core.km(before.xy,candidate.xy)+(same?-40:a&&b?20:0)+nodeCost(candidate,i);if(score<best){best=score;parent=k}});parents[j]=parent;return best});previous.push(parents);costs=next;
 }
 let index=costs.indexOf(Math.min(...costs));const chosen=[groups.at(-1)[index]];for(let i=groups.length-2;i>=0;i--){index=previous[i][index];chosen.unshift(groups[i][index])}return chosen;
}

return{aliases,context,rank,names,learn,same,joint,profile};})();
if(typeof module!=='undefined')module.exports=StationMatch;
