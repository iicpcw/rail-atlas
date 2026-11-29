const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),{extract}=require('./extract-rail.cjs');
const root=path.resolve(__dirname,'..'),input=path.resolve(process.argv[2]||path.join(root,'.network-downloads')),out=path.join(root,'dist/data/rail-networks');fs.mkdirSync(input,{recursive:true});fs.mkdirSync(out,{recursive:true});const regions=[];
for(const s of require('./network-sources.json')){
 const pbf=path.join(input,s.name+'.osm.pbf'),url=`https://download.geofabrik.de/asia/china/${s.name}/${s.name}-${s.date}.osm.pbf`;
 const file=s.name+'-'+s.date+'.json.gz';
 if(process.env.REUSE_LOCAL_NETWORKS==='1'&&fs.existsSync(path.join(out,file))){regions.push({file,bounds:s.bounds});continue}
 if(!fs.existsSync(pbf))execFileSync('curl',['--fail','--location','--retry','2','--max-time','300','--output',pbf,url],{stdio:'inherit'});
 if(crypto.createHash('sha256').update(fs.readFileSync(pbf)).digest('hex')!==s.sha256)throw Error('OSM source checksum mismatch: '+s.name);
 const temporary=path.join(input,s.name+'-rail.json'),data=extract(pbf,temporary);data.elements=data.elements.filter(w=>w.tags.railway==='rail');data.sourceUrl=url;
 fs.writeFileSync(path.join(out,file),zlib.gzipSync(JSON.stringify(data),{level:9}));regions.push({file,bounds:s.bounds});
 console.log(s.name+': '+fs.statSync(path.join(out,file)).size+' compressed bytes');
}
fs.writeFileSync(path.join(out,'index.json'),JSON.stringify({schema:1,source:'OpenStreetMap contributors, ODbL',regions}));
