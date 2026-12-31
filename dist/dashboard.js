const Dashboard=(()=>{
 if(typeof window==='undefined'||!document.querySelectorAll)return {update(){}};
 const body=document.body,narrow=matchMedia('(max-width: 900px)');
 const buttons=q=>Array.from(document.querySelectorAll(q));
 const views=buttons('.viewbar [data-view]'),filters=buttons('[data-filter]');
 const labels={overview:'行程概览',list:'行程列表',dates:'行程日历'};
 function sidebar(open){
  body.classList.toggle('sidebar-collapsed',!open);
  $('toggleSidebar').setAttribute('aria-expanded',String(open));
  $('sidebar').inert=!open;
  requestAnimationFrame(()=>map.resize());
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
  if(narrow.matches)sidebar(false);
  requestAnimationFrame(()=>map.resize());
 }
 function plot(id,values){
  const peak=Math.max(1,...values);
  let dots='';
  for(let x=0;x<20;x++){
   const v=values[x]||0,n=Math.ceil(v*5/peak);
   for(let y=0;y<Math.max(1,n);y++)dots+='<circle cx="'+(3+x*6)+'" cy="'+(25-5*y)+'" r="1.45" fill="'+(n?'currentColor':'#d9d9df')+'"/>';
  }
  $(id).innerHTML=dots;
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
  $('dateFilter').hidden=!selectedDay;
  $('dateFilter').textContent=selectedDay==='unknown'?'无日期行程':selectedDay;
  const groups=Array.from({length:3},()=>Array(20).fill(0));
  days.forEach((day,i)=>daily.get(day).forEach((v,k)=>groups[k][Math.floor(i*20/days.length)]+=v));
  ['total','done','distance'].forEach((id,i)=>plot('plot-'+id,groups[i]));
  $('quick').disabled=busy||!trips.length;
 }
 $('toggleSidebar').onclick=()=>sidebar(true);
 $('fold').onclick=$('shade').onclick=()=>sidebar(false);
 $('quick').onclick=()=>{$('run').click();sidebar(true)};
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
  if(e.key!=='Escape'||$('dialog').open)return;
  $('wide').title=body.classList.contains('wide')?'退出全屏地图':'全屏地图';
  if(narrow.matches)sidebar(false);
  if(body.classList.contains('wide'))$('wide').click();
 });
 narrow.addEventListener('change',()=>sidebar(!narrow.matches));
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>map.resize()).observe($('map'));
 sidebar(!narrow.matches);
 view('overview');
 update([]);
 return {update};
})();
