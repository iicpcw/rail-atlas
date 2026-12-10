const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'..');
function build(){const folder=path.join(root,'dist/data/station-history'),records=new Map();fs.mkdirSync(folder,{recursive:true});
 const add=(r,country,replace=true)=>{if(r.center)r={...r,latitude:r.center.lat,longitude:r.center.lon};if(r.tags)r={...r.tags,osm_id:r.type+'/'+r.id,latitude:r.lat??r.center?.lat,longitude:r.lon??r.center?.lon};if(!r.osm_id||!Number.isFinite(r.latitude)||!Number.isFinite(r.longitude))return;const out={country,osm_id:String(r.osm_id).replace(/^node-/,'node/').replace(/^(\d+)$/,'node/$1'),latitude:r.latitude,longitude:r.longitude};for(const[k,v]of Object.entries(r))if(/^(?:(?:old_|alt_|official_|short_|former_)?name)(?::|$)|^(railway|wikidata|operator|network|uic_ref|ref|disused|abandoned|razed|demolished|removed|train|station|subway|light_rail|monorail|tram)(:|$)/.test(k))out[k]=v;if(!replace&&records.has(country+':'+out.osm_id))return;records.set(country+':'+out.osm_id,out)};
 const seeds=JSON.parse(fs.readFileSync(path.join(__dirname,'station-history-seeds.json')));for(const r of seeds.records)add(r,r.country);
 const regionDir=path.join(folder,'regions');if(fs.existsSync(regionDir))for(const f of fs.readdirSync(regionDir)){const d=JSON.parse(fs.readFileSync(path.join(regionDir,f)));for(const r of d.records)add(r,d.country)}
 const japan=path.join(root,'dist/data/stations-japan');if(fs.existsSync(japan))for(const f of fs.readdirSync(japan)){for(const rows of Object.values(JSON.parse(fs.readFileSync(path.join(japan,f))).stations))for(const r of rows)add(r,'JP',false)}
 const list=[...records.values()].sort((a,b)=>(a.country+a.osm_id).localeCompare(b.country+b.osm_id));const revision=crypto.createHash('sha256').update(JSON.stringify([list,seeds.replacements])).digest('hex').slice(0,16);
 fs.writeFileSync(path.join(folder,'index.json'),JSON.stringify({schema:1,revision,source:'OpenStreetMap contributors, ODbL',records:list,replacements:seeds.replacements}));console.log('Station history records: '+list.length+', revision '+revision);return list;
}
if(require.main===module)build();module.exports={build};
