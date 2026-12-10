// Public OSM station nodes, with exact names and operator tags retained.
const {blocks,fields,packed,signed}=require('./extract-rail.cjs');
const get=(f,k,d)=>f.find(x=>x[0]===k)?.[1]??d;
function extractStations(input){const stations=[];
 for(const b of blocks(input)){const f=fields(b),strings=fields(get(f,1)).map(x=>x[1].toString()),gran=get(f,17,100),latOffset=get(f,19,0),lonOffset=get(f,20,0);
  const save=(id,lat,lon,tags)=>{if(!/^(station|halt|tram_stop)$/.test(tags.railway||tags['disused:railway']||tags['abandoned:railway']||tags['razed:railway']||tags['demolished:railway']||tags['removed:railway']||'')||!tags.name)return;stations.push({...tags,osm_id:'node/'+id,latitude:(latOffset+gran*lat)*1e-9,longitude:(lonOffset+gran*lon)*1e-9})};
  for(const[,group]of f.filter(x=>x[0]===2))for(const[type,raw]of fields(group)){
   if(type===2){const d=fields(raw),ids=packed(get(d,1)),lats=packed(get(d,8)),lons=packed(get(d,9)),kv=packed(get(d,10,Buffer.alloc(0)));let id=0,lat=0,lon=0,pos=0;ids.forEach((v,i)=>{id+=signed(v);lat+=signed(lats[i]);lon+=signed(lons[i]);const tags={};while(pos<kv.length&&kv[pos]!==0){const k=strings[kv[pos++]],value=strings[kv[pos++]];if(/name|operator|network|railway|station|train|subway|light_rail|tram|monorail|wikidata|uic_ref|ref|disused|abandoned|razed|demolished|removed/.test(k))tags[k]=value}pos++;save(id,lat,lon,tags)})}
   else if(type===1){const n=fields(raw),keys=packed(get(n,2,Buffer.alloc(0))),values=packed(get(n,3,Buffer.alloc(0))),tags={};keys.forEach((k,i)=>tags[strings[k]]=strings[values[i]]);save(signed(get(n,1)),signed(get(n,8)),signed(get(n,9)),tags)}
  }
 }return stations;
}
module.exports={extractStations};
