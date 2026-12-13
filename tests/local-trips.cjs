const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const read=n=>fs.readFileSync(path.join(__dirname,'../dist',n),'utf8');
const bundle=read(read('index.html').match(/app\.\w+\.bundle\.js/)[0]);
let data=null;
function boot(){
 const elements={},el=id=>elements[id]??={value:'',close(){}};
 const ctx=vm.createContext({document:{getElementById:el},maplibregl:{Map:class{on(){}addControl(){}},NavigationControl:class{}},setTimeout,clearTimeout,AbortController,URL,URLSearchParams,confirm:()=>true,alert:()=>{},localStorage:{getItem:()=>data,setItem:(_,v)=>data=v}});
 const exec=s=>vm.runInContext(s,ctx);
 exec(bundle);
 exec('render=modal=tell=fit=()=>{};displayPaths=()=>new Map();TripStore.restore()');
 return exec;
}
let run=boot();
run(`ManualEntry.open();$('manualKind').value='air';$('manualFrom').value='SHA';$('manualTo').value='HND';$('manualNumber').value='FM815';$('manualForm').onsubmit({preventDefault(){},submitter:{value:'save'}})`);
assert.equal(JSON.parse(data)[0].from,'SHA');
run=boot();
run(`book={SheetNames:['2025'],Sheets:{'2025':{'!ref':'A1:D2'}}};XLSX={utils:{decode_range:()=>({s:{r:0,c:0}}),encode_cell:()=>'',sheet_to_json:()=>[['日期','出发地','到达地','班次'],['5.7','嘉兴','上海南','K288']]}};$('sheet').value='0';parseSheets()`);
assert.equal(run('trips.length'),2);
run(`showTrip(trips[0]);$('editFrom').value='PVG';$('editTo').value='HND';$('editNumber').value='FM815';$('saveEdit').onclick({currentTarget:{id:'saveEdit'}})`);
assert.equal(run("$('editError').textContent"),undefined);
run=boot();
assert.equal(run('trips[0].from'),'PVG');
run("showTrip(trips[0]);$('deleteTrip').onclick()");
run=boot();
assert.equal(run('trips.length'),1);
assert.equal(run('trips[0].from'),'嘉兴');
run("localStorage.setItem=()=>{throw Error()};$('clear').onclick()");
assert.equal(run('trips.length'),1);
console.log('PASS local create, append, edit, delete, reload and storage failure');
