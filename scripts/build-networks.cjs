const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),{extract}=require('./extract-rail.cjs');

const root=path.resolve(__dirname,'..'),input=path.resolve(process.argv[2]||path.join(root,'.network-downloads')),out=path.join(root,'dist/data/rail-networks');fs.mkdirSync(input,{recursive:true});fs.mkdirSync(out,{recursive:true});const regions=[],japanStations=new Map();const {extractStations}=require('./extract-stations.cjs');

const sources=require('./network-sources.json'),sourceUrl=s=>s.url||`https://download.geofabrik.de/asia/${s.country||'china'}/${s.name}/${s.name}-${s.date}.osm.pbf`;
const reuseJapan=sources.filter(s=>s.country==='japan').every(s=>fs.existsSync(path.join(out,s.name+'-'+s.date+'.json.gz')))&&Array.from({length:16},(_,i)=>path.join(root,'dist/data/stations-japan',i+'.json')).every(f=>fs.existsSync(f));
const historyDir=path.join(root,'dist/data/station-history/regions');fs.mkdirSync(historyDir,{recursive:true});
const reusable=s=>process.env.REUSE_LOCAL_NETWORKS==='1'&&fs.existsSync(path.join(historyDir,s.name+'.json'))&&(s.country!=='japan'||reuseJapan)&&fs.existsSync(path.join(out,s.name+'-'+s.date+'.json.gz'));
const missing=sources.filter(s=>!reusable(s)&&!fs.existsSync(path.join(input,s.name+'.osm.pbf')));
console.log('Reusing '+sources.filter(reusable).length+' regional extracts; downloading '+missing.length+' source files');
if(missing.length)execFileSync('curl',['--parallel','--parallel-max','2','--fail','--location','--silent','--show-error','--retry','2','--max-time','900',...missing.flatMap(s=>['--output',path.join(input,s.name+'.osm.pbf'),sourceUrl(s)])],{stdio:'inherit'});
for(const s of sources){

 const pbf=path.join(input,s.name+'.osm.pbf'),url=s.url||`https://download.geofabrik.de/asia/${s.country||'china'}/${s.name}/${s.name}-${s.date}.osm.pbf`;

 const file=s.name+'-'+s.date+'.json.gz';

 if(reusable(s)){regions.push({file,bounds:s.bounds});continue}

 if(!fs.existsSync(pbf))execFileSync('curl',['--fail','--location','--retry','2','--max-time','900','--output',pbf,url],{stdio:'inherit'});

 if(crypto.createHash('sha256').update(fs.readFileSync(pbf)).digest('hex')!==s.sha256)throw Error('OSM source checksum mismatch: '+s.name);

 const stationRecords=extractStations(pbf);fs.writeFileSync(path.join(historyDir,s.name+'.json'),JSON.stringify({country:s.country==='japan'?'JP':'CN',records:stationRecords}));
 if(s.country==='japan')for(const station of stationRecords)japanStations.set(station.osm_id,station);

 const temporary=path.join(input,s.name+'-rail.json'),data=extract(pbf,temporary);data.elements=data.elements.filter(w=>s.country==='japan'||w.tags.railway==='rail');data.sourceUrl=url;

 fs.writeFileSync(path.join(out,file),zlib.gzipSync(JSON.stringify(data),{level:9}));regions.push({file,bounds:s.bounds});

 console.log(s.name+': '+fs.statSync(path.join(out,file)).size+' compressed bytes');

}

fs.writeFileSync(path.join(out,'index.json'),JSON.stringify({schema:1,source:'OpenStreetMap contributors, ODbL',regions}));



if(japanStations.size){const stationOut=path.join(root,'dist/data/stations-japan');fs.mkdirSync(stationOut,{recursive:true});const shards=Array.from({length:16},()=>({schema:1,source:'OpenStreetMap contributors, ODbL',stations:{}}));for(const station of japanStations.values()){const names=[...new Set(Object.entries(station).filter(([k])=>/^(?:(?:old_|alt_|official_|short_|former_)?name)(?::|$)/.test(k)).flatMap(([,v])=>String(v).split(';')).map(n=>n.trim().replace(/駅$/,'')))];for(const name of names){if(!name)continue;const group=shards[name.codePointAt(0)%16].stations;if(!group[name])group[name]=[];group[name].push(station)}}shards.forEach((data,i)=>fs.writeFileSync(path.join(stationOut,i+'.json'),JSON.stringify(data)));console.log('Japanese station identities: '+japanStations.size)}


require('./build-station-history.cjs').build();
