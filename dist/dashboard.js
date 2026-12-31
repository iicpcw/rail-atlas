const Dashboard=(()=>{
 if(typeof window==='undefined'||!document.querySelectorAll)return {update(){}};
 const body=document.body,narrow=matchMedia('(max-width: 900px)');
 const buttons=q=>Array.from(document.querySelectorAll(q));
 const views=buttons('.viewbar [data-view]'),filters=buttons('[data-filter]');
 const labels={overview:'行程概览',list:'行程列表',dates:'行程日历'};
 const drawer=$('sidebar'),main=document.querySelector('main'),canvas=document.querySelector('.canvas');
 const phone=matchMedia('(max-width:680px)');
 let previousFocus;
 function syncMap(){
  canvas.inert=body.dataset.view==='list'||(body.dataset.view==='dates'&&phone.matches);
  requestAnimationFrame(()=>map.resize());
 }
 function sidebar(open,focus=false){
  const mobile=open&&narrow.matches;
  if(mobile&&focus)previousFocus=document.activeElement;
  body.classList.toggle('sidebar-collapsed',!open);
  $('toggleSidebar').setAttribute('aria-expanded',String(open));
  main.inert=mobile;
  drawer.inert=!open;
  if(mobile){
   drawer.setAttribute('role','dialog');drawer.setAttribute('aria-modal','true');
  }else{
   drawer.removeAttribute('aria-modal');drawer.removeAttribute('role');
  }
  if(focus){
   const back=previousFocus?.getClientRects().length&&!previousFocus.disabled?previousFocus:$('toggleSidebar');
   (open?$('fold'):back).focus();
   if(!open)previousFocus=null;
  }
  syncMap();
 }
 let lastNotice=0;
 function notify(message){
  const text=String(message);
  if(busy&&Date.now()-lastNotice<1200&&!/失败|停止|错误/.test(text))return;
  lastNotice=Date.now();
  $('status').textContent=text;
  if(drawer.inert||body.classList.contains('wide'))$('announcer').textContent=text;
 }
 function progress(done,total){
  const bar=$('progress');
  bar.hidden=!total;
  if(!total){lastNotice=0;return}
  bar.max=total;bar.value=done;
  if(!done)lastNotice=0;
  notify('生成进度 '+done+' / '+total);
 }
 function view(name){
  body.dataset.view=name;
  $('current').textContent=$('heading').textContent=labels[name];
  views.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===name)));
  $('overview').classList.toggle('active',name==='overview');
  $('dates').classList.toggle('active',name==='dates');
  if(name==='dates')$('calendarPanel').open=true;
  if(name!=='overview')body.classList.remove('wide');
  filters.forEach(b=>b.classList.toggle('active',name==='list'&&$('filter').value===b.dataset.filter));
  $('wide').title=body.classList.contains('wide')?'退出全屏地图':'全屏地图';
  $('wide').setAttribute('aria-label',$('wide').title);
  $('wide').setAttribute('aria-pressed',String(body.classList.contains('wide')));
  if(narrow.matches&&!drawer.inert){sidebar(false);views.find(b=>b.dataset.view===name).focus()}
  syncMap();
 }
 // Plot up to 20 actual travel days in date order, with the exact values available on demand.
 function plot(id,days,daily,k){
  const button=$(id),label=['行程记录','已生成轨迹','表内累计里程'][k],unit=k===2?' km':' 段';
  const dates=days.slice(-20);
  const values=dates.map(day=>daily.get(day)[k]);
  const peak=Math.max(0,...values);
  button.hidden=dates.length<2||peak<=0;
  if(button.hidden)return;
  const summary=label+' · 最近 '+dates.length+' 个出行日，按出发日期从左到右排列。最高 '+Math.round(peak).toLocaleString('zh-CN')+unit;
  button.title=summary+'。查看每日明细';
  button.setAttribute('aria-haspopup','dialog');
  button.dataset.caption='出行日';
  const svg=button.querySelector('svg');
  svg.setAttribute('viewBox','0 0 '+dates.length*6+' 28');
  svg.setAttribute('preserveAspectRatio','xMaxYMid meet');
  button.setAttribute('aria-label',button.title);
  let dots='';
  values.forEach((value,x)=>{
   const n=Math.ceil(value*5/peak);
   const cx=3+x*6;
   for(let y=0;y<Math.max(1,n);y++)dots+='<circle cx="'+cx+'" cy="'+(25-5*y)+'" r="1.6" fill="'+(n?'currentColor':'#babac2')+'"/>';
  });
  svg.innerHTML=dots;
  button.onclick=()=>modal('<h2>'+label+'</h2><p>'+summary+'。每列代表一个出行日，按当前筛选统计，不含日期未填的记录。</p><table class="daily"><thead><tr><th>出发日期</th><th>'+label+'</th></tr></thead><tbody>'+dates.map((day,i)=>'<tr><td>'+esc(day)+'</td><td>'+Math.round(values[i]).toLocaleString('zh-CN')+unit+'</td></tr>').join('')+'</tbody></table>');
 }
 function update(rows){
  const counts={all:trips.length,rail:0,air:0,error:0};
  for(const t of trips){counts[t.mode]++;if(t.error)counts.error++}
  for(const b of filters){
   $('num-'+b.dataset.filter).textContent=counts[b.dataset.filter];
   b.classList.toggle('active',b.dataset.filter===$('filter').value&&body.dataset.view==='list');
  }
  const daily=new Map();
  for(const t of rows){
   if(t.time?.day==null)continue;
   const day=t.time.label,a=daily.get(day)||[0,0,0];
   a[0]++;if(t.path&&t.selected!==false)a[1]++;a[2]+=Math.max(0,Number(t.raw['里程'])||0);
   daily.set(day,a);
  }
  const days=[...daily.keys()].sort();
  $('range').textContent=selectedDay==='unknown'?'无日期行程':selectedDay||(days.length>1?days[0]+' — '+days.at(-1):days[0]||'全部日期');
  $('range').hidden=!!selectedDay;
  $('dateFilter').hidden=!selectedDay;
  $('dateFilter').textContent=selectedDay==='unknown'?'无日期行程':selectedDay;
  $('dateFilter').title='清除日期筛选';
  $('dateFilter').setAttribute('aria-label','清除日期筛选 '+$('dateFilter').textContent);
  ['total','done','distance'].forEach((id,i)=>plot('plot-'+id,days,daily,i));
  $('quick').disabled=busy||!trips.length;
 }
 $('dateFilter').onclick=()=>{selectedDay='';render();fit();views.find(b=>b.dataset.view===body.dataset.view).focus()};
 $('toggleSidebar').onclick=()=>sidebar(true,true);
 $('fold').onclick=$('shade').onclick=()=>sidebar(false,true);
 $('quick').onclick=()=>{sidebar(true,true);$('run').click()};
 $('overview').onclick=()=>{view('overview');$('filter').value='all';$('search').value='';selectedDay='';render()};
 $('dates').onclick=()=>view('dates');
 filters.forEach(b=>b.onclick=()=>{view('list');$('filter').value=b.dataset.filter;$('search').value='';selectedDay='';render()});
 views.forEach(b=>b.onclick=()=>{view(b.dataset.view);update(visible())});
 $('panel').onclick=()=>{
  const active=body.classList.toggle('split');
  $('panel').setAttribute('aria-expanded',String(active));
  if(active)body.classList.remove('wide');
  view('overview');
 };
 $('wide').onclick=()=>{body.classList.toggle('wide');view('overview')};
 const fitAll=$('fit').onclick;
 $('fit').onclick=()=>{view('overview');requestAnimationFrame(()=>{map.resize();fitAll()})};
 $('emptyImport').onclick=()=>$('file').click();
 $('drop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
 document.addEventListener('keydown',e=>{
  if($('dialog').open)return;
  if(main.inert&&e.key==='Tab'){
   const items=[...drawer.querySelectorAll('button:not(:disabled),summary,select:not(:disabled),a[href]')].filter(node=>node.getClientRects().length);
   const first=items[0],last=items.at(-1);
   if(!drawer.contains(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){
    e.preventDefault();(e.shiftKey?last:first).focus();
   }
  }
  if(e.key!=='Escape')return;
  if(main.inert)sidebar(false,true);
  else if(body.classList.contains('wide'))$('wide').click();
 });
 narrow.addEventListener('change',()=>sidebar(!narrow.matches));
 phone.addEventListener('change',syncMap);
 if(typeof ResizeObserver!=='undefined'){
  let resizeTimer;
  new ResizeObserver(()=>{
   map.resize();
   clearTimeout(resizeTimer);
   resizeTimer=setTimeout(()=>{if(!canvas.inert&&fittedBounds)fitToViewport(fittedBounds,0)},120);
  }).observe($('map'));
 }
 map.on('movestart',event=>{if(event.originalEvent)fittedBounds=null});
 sidebar(!narrow.matches);
 view('overview');
 update([]);
 return {update,notify,progress};
})();
