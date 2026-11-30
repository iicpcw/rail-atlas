const fs=require('fs'),path=require('path');
const dist=path.join(__dirname,'../dist'),normalize=s=>s.trim().replace(/(站|駅)$/,'');
function names(folder){const result=new Set();for(let i=0;i<16;i++){const book=JSON.parse(fs.readFileSync(path.join(dist,'data',folder,i+'.json'),'utf8'));for(const name of Object.keys(book.stations))result.add(normalize(name))}return result}
const china=names('stations'),japan=names('stations-japan');
// Only unambiguous names trigger automatic country selection. Shared names such as 金山 do not.
const exclusive=[...japan].filter(n=>!china.has(n)&&/^[\u3400-\u9fff\u3040-\u30ff\uff00-\uffef0-9 ・ー]+$/.test(n)).sort();
fs.writeFileSync(path.join(dist,'station-country.js'),'// Generated from the bundled OSM Japan and China station indexes.\nconst StationCountry=(()=>{const japan=new Set('+JSON.stringify(exclusive)+');return{isJapan: name=>japan.has(String(name||\'\').trim().replace(/(站|駅)$/,\'\'))}})();\nif(typeof module!==\'undefined\')module.exports=StationCountry;\n');
console.log('Generated '+exclusive.length+' unambiguous Japanese station names');
