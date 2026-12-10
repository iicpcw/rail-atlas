const fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process'),{extractStations}=require('./extract-stations.cjs');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'dist/data/station-history/regions'),download=path.join(root,'.network-downloads/station-history');fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(download,{recursive:true});
for(const s of require('./network-sources.json')){
 const out=path.join(dir,s.name+'.json');if(fs.existsSync(out)&&process.env.REFRESH_STATION_HISTORY!=='1'){console.log('Reusing station metadata: '+s.name);continue}
 const url=`https://download.geofabrik.de/asia/${s.country||'china'}/${s.name}/${s.name}-latest.osm.pbf`,pbf=path.join(download,s.name+'.osm.pbf'),sum=pbf+'.md5';
 execFileSync('curl',['--fail','--location','--silent','--show-error','--retry','2','--max-time','900','--output',pbf,url,'--output',sum,url+'.md5'],{stdio:'inherit'});
 const expected=fs.readFileSync(sum,'utf8').trim().split(/\s+/)[0],bytes=fs.readFileSync(pbf);if(!/^[a-f0-9]{32}$/i.test(expected)||crypto.createHash('md5').update(bytes).digest('hex')!==expected)throw Error('Station source checksum mismatch: '+s.name);
 const sha256=crypto.createHash('sha256').update(bytes).digest('hex'),records=extractStations(pbf);if(!records.length)throw Error('No station metadata: '+s.name);
 const data={country:s.country==='japan'?'JP':'CN',sourceUrl:url,sha256,fetchedAt:new Date().toISOString(),records};fs.writeFileSync(out+'.tmp',JSON.stringify(data));fs.renameSync(out+'.tmp',out);console.log(s.name+': '+records.length+' station records, SHA256 '+sha256);fs.unlinkSync(pbf);fs.unlinkSync(sum);
}
require('./build-station-history.cjs').build();
