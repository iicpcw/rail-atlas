const TrainRoutes=(()=>{
const storage='rail-atlas-route-rules:v1';
// The December 28 renumbering ends built-in rules from the previous diagram.
const builtins=[{id:'d932-coastal-2026',train:'D932',from:'深圳北',to:'杭州东',start:'2026-06-02',end:'2026-12-27',via:['潮汕','温州南','台州西','宁海','宁波','余姚北','绍兴北'],source:'用户确认的近半年经由',confirmed:'2026-12-06'},
{id:'d932-chaoshan-2026',train:'D932',from:'潮汕',to:'杭州东',start:'2026-06-02',end:'2026-12-27',via:['温州南','台州西','宁海','宁波','余姚北','绍兴北'],source:'用户确认的近半年经由',confirmed:'2026-12-06'}];
const norm=s=>String(s||'').trim().replace(/站$/,'');
const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function valid(r){if(!r||!/^([A-Z]?\d+)(\/[A-Z]?\d+)*$/.test(r.train)||!r.from||!r.to||r.from===r.to||!Array.isArray(r.via)||!r.via.length||r.via.some(n=>typeof n!=='string'||!n.trim())||!date(r.start)||!date(r.end)||r.start>r.end)throw Error('请填写车次、起终站、有效日期范围及按顺序排列的经由站');return r}
function custom(){try{return JSON.parse(localStorage.getItem(storage)||'[]').filter(r=>{try{return !!valid(r)}catch{return false}})}catch{return[]}}
function list(){return [...custom(),...builtins]}
function save(rule){const r=valid({...rule,train:String(rule.train||'').trim().toUpperCase(),from:norm(rule.from),to:norm(rule.to),via:rule.via.map(norm),source:'本机经由规则'});const rows=custom().filter(x=>!(x.train===r.train&&x.from===r.from&&x.to===r.to&&x.start===r.start&&x.end===r.end));rows.push(r);localStorage.setItem(storage,JSON.stringify(rows));return r}
function clearCustom(){localStorage.removeItem(storage)}
function apply(t,names){delete t._routingStops;delete t._requiredRouteStops;delete t._routeRule;
 if(t.mode!=='rail'||t.via?.trim())return names;
 const train=String(t.raw?.['班次']||'').trim().toUpperCase(),day=t.time?.label;
 const rules=list().filter(r=>r.train.split('/').some(code=>train.split('/').includes(code))&&norm(t.from)===norm(r.from)&&norm(t.to)===norm(r.to)&&day>=r.start&&(!r.end||day<=r.end));
 if(!rules.length)return names;
 const own=rules.filter(r=>r.source==='本机经由规则'),chosen=own.length?own:rules;
 if(new Set(chosen.map(r=>JSON.stringify(r.via))).size>1)throw Error('该日期存在冲突的列车经由规则，请核对有效范围');
 const rule=chosen[0],chain=[norm(t.from),...rule.via.map(norm),norm(t.to)];
 if(new Set(chain).size!==chain.length)throw Error('经由规则包含重复站名，请拆分换向区间');
 // Keep every commercial stop; merge only when its position is anchored by the
 // rule. Unknown ordering is not guessed because it can create backtracking.
 let cursor=0;for(const name of names){const index=chain.indexOf(norm(name),cursor);if(index<0)throw Error('经由规则缺少营业停站或顺序冲突：'+name+'；请补全规则');cursor=index+1}
 const stops=t.timetable?.stops||[],byName=new Map(stops.map(s=>[norm(s.station_name),s]));
 t._routingStops=chain.map(name=>byName.get(name)||{station_name:name,routeOnly:true});
 t._requiredRouteStops=new Set(chain);t._routeRule={...rule,via:[...rule.via]};
 return chain;
}
function fingerprint(t){return t._routeRule?JSON.stringify([t._routeRule.train,t._routeRule.start,t._routeRule.end,t._routeRule.via]):''}
return{list,save,clearCustom,apply,fingerprint};})();
if(typeof module!=='undefined')module.exports=TrainRoutes;
