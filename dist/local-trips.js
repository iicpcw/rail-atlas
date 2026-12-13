const TripStore=(()=>{
 const key='rail-atlas:trips:v1';
 let previous=null,blocked=false;
 function record({id,raw,from,to,sheet,row,time,mode,via,overrides,arrivalCell,date1904,selected}){
  return {id,raw,from,to,sheet,row,time,mode,via,overrides,arrivalCell,date1904,selected,error:''};
 }
 function label(count){$('localInfo').textContent='本机保存 '+count+' 条 · 安装说明'}
 function save(rows){
  try{
   if(blocked||localStorage.getItem(key)!==previous){alert('本机记录无法读取或已在其他窗口修改，请刷新后再操作。');return false}
   const value=JSON.stringify(rows.map(record));
   localStorage.setItem(key,value);previous=value;label(rows.length);return true;
  }catch{alert('无法保存，请检查浏览器存储权限或剩余空间。原记录未更改。');return false}
 }
 function restore(){
  try{
   previous=localStorage.getItem(key);
   const rows=JSON.parse(previous??'[]').map(record);
   for(const t of rows)t.error=TripCalendar.validate(t).join('；');
   trips=rows;label(rows.length);
  }catch{blocked=true;$('localInfo').textContent='本机存储不可用，无法保存行程';return}
  if(trips.length){render();tell('已恢复 '+trips.length+' 条本机行程，可勾选生成轨迹')}
 }
 return {record,save,restore};
})();
if(typeof window!=='undefined'&&document.getElementById('localInfo')){
 TripStore.restore();
 if(navigator.serviceWorker)navigator.serviceWorker.register('./sw.js').catch(console.warn);
}
