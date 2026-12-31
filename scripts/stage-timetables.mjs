import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const root=new URL('../dist/data/',import.meta.url);
const {snapshots}=JSON.parse(await readFile(new URL('q1-2027.json',root)));
const origin='https://raw.githubusercontent.com/iicpcw/rail-atlas-data/1d6852218d5923e7f3d1afa6da53101c44366c0d/data/timetables/';
await mkdir(new URL('timetables/',root),{recursive:true});
for(const item of snapshots){
 const file=new URL('timetables/'+item.file,root);
 const valid=bytes=>{try{return createHash('sha256').update(gunzipSync(bytes)).digest('hex')===item.sha256}catch{return false}};
 if(valid(await readFile(file).catch(()=>null)))continue;
 for(let attempt=1;attempt<=3;attempt++){
  try{
   const res=await fetch(origin+item.file,{signal:AbortSignal.timeout(30000)});
   if(!res.ok)throw Error('timetable HTTP '+res.status);
   const bytes=Buffer.from(await res.arrayBuffer());
   if(!valid(bytes))throw Error('Bad snapshot '+item.date);
   await writeFile(file,bytes);break;
  }catch(error){if(attempt===3)throw error}
 }
}
