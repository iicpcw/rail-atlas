const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let selectedDay='',calendarMonth='';
let failedFirst=false;
let trips=[],book=null,busy=false,cancel=false,controller=null,cache=new Map(),mapReady=false;
const map=new maplibregl.Map({container:'map',style:'map-style.json',center:[120.5,32],zoom:4.5,attributionControl:{customAttribution:['站点服务 <a href="https://www.openrailwaymap.org/">OpenRailwayMap</a>','铁路寻路 <a href="https://brouter.de/">BRouter</a>']}});map.addControl(new maplibregl.NavigationControl(),'top-right');
map.on('load',()=>{mapReady=true;MapPresentation.add(map,collection(),MapPresentation.stops(visible()));map.addLayer({id:'journey-hit',type:'line',source:'journeys',filter:['==',['get','clickable'],true],paint:{'line-width':16,'line-opacity':0}});map.on('click','journey-hit',showMapCards);map.on('mouseenter','journey-hit',()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave','journey-hit',()=>map.getCanvas().style.cursor='');draw()});
map.on('error',()=>{if(!mapReady)$('status').textContent='地图资源加载中；若持续空白，请检查网络后刷新。'});
function visible(){const f=$('filter').value,q=$('search').value.toLowerCase();return trips.filter(t=>TripCalendar.includes(t,selectedDay)&&(f==='all'||f===t.mode||f==='error'&&t.error)&&[t.from,t.to,t.raw['班次'],t.sheet].join(' ').toLowerCase().includes(q)).sort((a,b)=>(failedFirst?Number(!!b.error&&!b.path)-Number(!!a.error&&!a.path):0)||TripData.newest(a,b))}
function collection(){const counts=TripData.counts(trips),paths=displayPaths();return {type:'FeatureCollection',features:visible().filter(t=>t.path&&t.selected!==false).map(t=>({type:'Feature',properties:{id:t.id,clickable:TripData.clickable(t,counts),count:counts.get(TripData.key(t))||1,date:t.time?.label||'',departure:t.time?.departure||'',mode:t.mode,from:t.from,to:t.to,sheet:t.sheet,row:t.row,routeBasis:t.routeBasis||'',timetableVersion:t.timetable?.version||'',routingNote:t.routingNote||'',status:t.mode==='rail'?(t.routeBasis||'OSM 网络推算'):'机场间椭圆弧线'},geometry:geometryFor(paths.get(t.id))}))}}
function draw(){if(!mapReady)return;map.getSource('journeys').setData(compactDisplay(collection()));map.getSource('stops').setData(MapPresentation.stops(visible()))}
let fittedBounds;
function fitToViewport(bounds,duration){
 const w=$('map')?.clientWidth||900,h=$('map')?.clientHeight||600;
 const horizontal=Math.min(65,Math.max(49,Math.floor(w*.12)));
 const padding={top:Math.min(65,Math.floor(h*.22)),bottom:Math.min(95,Math.floor(h*.28)),left:horizontal,right:horizontal};
 map.fitBounds(bounds,{padding,maxZoom:16,...(duration===undefined?{}:{duration})});
}
function fit(path){
 const paths=displayPaths();
 const points=path||visible().filter(t=>t.selected!==false).flatMap(t=>paths.get(t.id)||[]);
 fittedBounds=null;
 if(!points.length)return;
 const bounds=new maplibregl.LngLatBounds();
 for(const x of points)bounds.extend([x[1],x[0]]);
 fittedBounds=bounds;
 fitToViewport(bounds);
}

function renderCalendar(){document.body?.classList?.toggle('has-trips',!!trips.length);const days=TripCalendar.days(trips),months=[...new Set([...days.keys()].sort().map(d=>d.slice(0,7)))],unknown=trips.filter(t=>t.time?.day==null).length;$('calendarPanel').hidden=!trips.length;if(!months.includes(calendarMonth))calendarMonth=months.at(-1)||'';if(selectedDay&&selectedDay!=='unknown'&&!days.has(selectedDay))selectedDay='';$('calendarSelection').textContent=selectedDay==='unknown'?'无日期行程':selectedDay||'全部日期';$('calendarMonth').innerHTML=months.map(m=>`<option value="${m}" ${m===calendarMonth?'selected':''}>${m.slice(0,4)} 年 ${Number(m.slice(5))} 月</option>`).join('');$('calendarMonth').disabled=!months.length;const index=months.indexOf(calendarMonth);$('calendarPrev').disabled=index<=0;$('calendarNext').disabled=index<0||index===months.length-1;$('calendarUnknown').disabled=!unknown;$('calendarUnknown').textContent='无日期行程 ('+unknown+')';$('run').textContent='生成全部';if(!calendarMonth){$('calendarDays').innerHTML='<p class="calendar-empty">暂无可识别的行程日期</p>';return}const [y,m]=calendarMonth.split('-').map(Number),first=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,last=new Date(Date.UTC(y,m,0)).getUTCDate();let html='<span></span>'.repeat(first);for(let d=1;d<=last;d++){const day=calendarMonth+'-'+String(d).padStart(2,'0'),count=days.get(day)||0;html+=`<button data-day="${day}" ${count?'':'disabled'} aria-label="${day}，${count} 条行程" aria-pressed="${selectedDay===day}" class="${selectedDay===day?'active':''}">${d}${count?'<i></i>':''}</button>`}$('calendarDays').innerHTML=html}
$('calendarDays').onclick=e=>{const day=e.target.closest('[data-day]')?.dataset.day;if(!day||!TripCalendar.days(trips).has(day))return;selectedDay=day;render();fit()};
$('calendarMonth').onchange=()=>{calendarMonth=$('calendarMonth').value;renderCalendar()};
function stepMonth(delta){const months=[...new Set([...TripCalendar.days(trips).keys()].sort().map(d=>d.slice(0,7)))],i=months.indexOf(calendarMonth);if(months[i+delta])calendarMonth=months[i+delta];renderCalendar()}
$('calendarPrev').onclick=()=>stepMonth(-1);$('calendarNext').onclick=()=>stepMonth(1);
$('calendarAll').onclick=()=>{selectedDay='';render();fit()};$('calendarUnknown').onclick=()=>{selectedDay='unknown';render();fit()};

function failedTargets(){return trips.filter(t=>t.generationAttempted&&t.error)}
function renderRetry(){const n=failedTargets().length;$('retryFailed').hidden=!n;$('retryFailed').disabled=busy||!n;$('retryFailed').textContent='重试失败行程（'+n+'）'}
function tripRow(t){
 const from=t.from||'缺少出发地',to=t.to||'缺少到达地',air=t.mode==='air';
 const state=t.error?'error':t.path?'done':'pending';
 const message=t.error||(!t.path&&t.status)||({done:'已生成',pending:'待生成'})[state];
 const date=[t.time?.label||t.raw['日期']||'日期未填',t.time?.departure].filter(Boolean).join(' ');
 const distance=Number(t.raw['里程']);
 const km=Number.isFinite(distance)&&distance>0?Math.round(distance).toLocaleString('zh-CN')+' km':'';
 const notes=[t.time?.note,TripCalendar.span(t).note,t.routingNote].filter(Boolean).join(' · ');
 return `<div role="listitem" class="trip" data-id="${t.id}">
 <input type="checkbox" class="trip-check" data-select="${t.id}" aria-label="显示并选择 ${esc(from)} 到 ${esc(to)}" ${t.selected!==false?'checked':''}>
 <button type="button" class="open-trip" aria-haspopup="dialog">
 <span class="row-info"><span class="kind ${air?'flight':''}">${air?'航空':'铁路'}</span><span>${esc(t.raw['班次']||'未填班次')}</span><time>${esc(date)}</time></span>
 <span class="row-route"><strong>${esc(from)} <span class="direction">→</span> ${esc(to)}</strong><span class="km">${km}</span></span>
 <span class="row-status ${state}"><span aria-hidden="true">${state==='error'?'!':state==='done'?'✓':'○'}</span>${esc(message)}</span>
 ${notes?'<span class="note">'+esc(notes)+'</span>':''}</button></div>`;
}
function render(){
 if(!trips.length)fittedBounds=null;
 const focused=document.activeElement;
 const rowId=focused?.closest?.('.trip')?.dataset.id;
 const day=focused?.dataset?.day;
 renderRetry();renderCalendar();mapPopup?.remove();let list=visible();if(typeof Dashboard!=='undefined')Dashboard.update(list);$('count').textContent=list.length===trips.length?trips.length:list.length+'/'+trips.length;$('total').innerHTML=list.length+'<small> 段</small>';$('done').innerHTML=list.filter(t=>t.path&&t.selected!==false).length+'<small> 段</small>';let ds=list.map(t=>Number(t.raw['里程'])).filter(v=>Number.isFinite(v)&&v>0);$('distance').innerHTML=(ds.length?Math.round(ds.reduce((a,b)=>a+b,0)).toLocaleString():'—')+'<small> km</small>';for(const id of ['run','runSelected','runRail','runAir'])$(id).disabled=!trips.length||busy;
 $('list').innerHTML=list.length?list.map(tripRow).join(''):(trips.length?
 '<div class="empty"><h3>没有符合筛选条件的行程</h3><p>请更换日期、类别或搜索词。</p><button id="resetFilters">清除筛选</button></div>':
 '<div class="empty"><h3>暂无行程</h3><p>导入 Excel 表格或点击上方“添加行程”。</p></div>');
 if(rowId)document.querySelector('[data-id="'+rowId+'"] '+(focused.matches('input')?'.trip-check':'.open-trip'))?.focus({preventScroll:true});
 if(day)document.querySelector('[data-day="'+day+'"]')?.focus({preventScroll:true});
 draw()}
function tell(s){
 if(typeof Dashboard!=='undefined'&&Dashboard.notify)Dashboard.notify(s);
 else $('status').textContent=s;
}
function modal(html){
 $('detail').innerHTML=html;
 const dlg=$('dialog');
 dlg.setAttribute?.('aria-label',$('detail').querySelector?.('h2')?.textContent||'行程操作');
 dlg.showModal();dlg.scrollTop=0;
}
$('close').onclick=()=>$('dialog').close();$('fit').onclick=()=>fit();$('filter').onchange=render;$('search').oninput=render;$('list').onclick=e=>{
 if(e.target.id==='resetFilters'){
  selectedDay='';$('filter').value='all';$('search').value='';render();$('search').focus();fit();return;
 }
 if(e.target.matches?.('[data-select]'))return;let el=e.target.closest('[data-id]');if(el)showTrip(trips.find(t=>t.id===Number(el.dataset.id)))};
$('list').onchange=e=>{const id=e.target.dataset?.select;if(id===undefined)return;const t=trips.find(t=>t.id===Number(id));if(t){t.selected=e.target.checked;render()}};
$('selectAll').onclick=()=>{trips.forEach(t=>t.selected=true);render()};
$('selectNone').onclick=()=>{trips.forEach(t=>t.selected=false);render()};
const headers=['日期','出发地','到达地','班次','承运','席位','出发时间','到达时间','价格','型号','里程','腐败率','到达日期','途经站'];
$('template').onclick=()=>{if(!window.XLSX)return tell('表格组件未加载，请检查网络后刷新');let w=XLSX.utils.book_new();XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet([headers]),'行程');XLSX.writeFile(w,'行迹-空白行程模板.xlsx')};
$('help').onclick=()=>modal('<h2>导入格式说明</h2><p>按列名识别，不依赖列顺序。中国国铁必填：出发日期、车次、出发地、到达地；航空必填：起终机场三字码、航班号；日本铁路必填：日期和精确起终站名，无需车次。支持「出发日期／日期」「车次／航班号／班次」列名。扫描工作表前 100 行寻找表头，读取之后的全部有效记录。</p><pre>'+headers.join(' / ')+'</pre><p>车站使用精确站名；飞行起终点使用 IATA 三字码。三个英文字母的起终点会识别为飞行，也可在行程详情修正。年份从日期单元格或 Sheet 名识别；铁路必须能识别完整出发日期。航空日期可空，归入日历的「无日期行程」。腐败率表示每公里单价。支持中文、日文站名，以及可选「途经站」列（用 ; 分隔）。年度 Sheet（如 2019—2026 各一个 Sheet）中的 5.5 识别为该年 5 月 5 日；完整日期优先使用自身年份。按日期及出发时间倒序，未知日期排最后。若 5.10 在 Excel 中存为数值 5.1，无法还原 10 日，请使用文本或日期单元格。</p><p>日历无行程日期置灰；选择日期同时筛选列表和地图；生成按钮作用于所有已导入年份，全部日期恢复。跨日优先读取可选「到达日期」，其次「到达时间」中的次日/+1/+2 标记，再参考历史停站表。仅有时刻且到达早于出发时推定次日；跨时区航班请填写到达日期。筛选不会删除轨迹或改变勾选状态。</p><p>地图点击显示详情卡片；所有航班可点选，铁路同一对精确站名的去返程合计不超过 6 次可点选（一次往返计 2 次）。次数按当前导入的全部记录统计，不随筛选变化。超过 6 次仍显示轨迹，可从左侧列表查看。多 Sheet 可选择单个或全部；不会自动去重。空白行跳过，缺少起终点的记录保留并提示。公式读取文件中的缓存值，错误单元格视为空；本应用不执行公式。</p><p>中国铁路优先按日期和车次读取 RailLog 历史停站快照，截取起终站区间并约束 OSM 分段寻路；快照并非当日实际开行记录。路路通查询结果可经人工核对后填入途经站。没有可用时刻表时明确标记为 OSM 网络推算；有歧义的同名站结合承运方与起终站自动匹配。网络断开时不绘制直线替代。跨区域长线路可添加途经站分段查询。</p><p>地图：OSM / OpenFreeMap；地形阴影：Mapzen DEM。只显示城市、主要公路、铁路、水系和地形。表格在浏览器内处理；机场坐标从本站坐标库读取；默认将站名发送至 OpenRailwayMap 站点索引、车站坐标发送至 BRouter 的铁路模式；仅选择备用 Overpass 模式时发送铁路查询范围至 Overpass；启用历史时刻表时，车次号和快照版本发送至 RailLog。刷新后数据不保留，可导出 GeoJSON。</p>');
async function openFile(file){if(!file||busy)return;if(!/\.xlsx?$/i.test(file.name))return tell('请选择 .xlsx 或 .xls 文件');try{if(!window.XLSX)throw Error('表格组件未加载，请检查网络');book=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false,cellNF:true});$('sheet').innerHTML='<option value="">请选择工作表…</option>'+(book.SheetNames.length>1?'<option value="*">全部 Sheet</option><option value="+">选择多个 Sheet…</option>':'')+book.SheetNames.map((s,i)=>`<option value="${i}">${esc(s)}</option>`).join('');$('sheetBox').hidden=false;if(book.SheetNames.length===1){$('sheet').value='0';parseSheets()}else{modal('<h2>选择要生成的工作表</h2><p>检测到 '+book.SheetNames.length+' 个 Sheet。可读取其中一个，或合并全部 Sheet 的行程。</p><select id="choose">'+$('sheet').innerHTML+'</select><p id="choiceError" role="alert"></p><button class="primary" id="confirmSheet">读取所选数据</button>');$('confirmSheet').onclick=()=>{if(!$('choose').value){$('choiceError').textContent='请先选择一个 Sheet 或全部 Sheet';return}$('sheet').value=$('choose').value;$('dialog').close();if($('sheet').value==='+')chooseMultipleSheets();else parseSheets()}}}catch(e){tell('读取失败：'+e.message)}}
$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();openFile(e.dataTransfer.files[0])};$('sheet').onchange=()=>{$('sheet').value==='+'?chooseMultipleSheets():parseSheets()};
function parseSheets(){if(busy||!book||!$('sheet').value)return;const names=$('sheet').value==='*'?book.SheetNames:$('sheet').value==='+'?book._selectedSheets:[book.SheetNames[Number($('sheet').value)]],notes=[],added=[];let nextId=trips.reduce((m,t)=>Math.max(m,t.id),-1)+1;failedFirst=false;selectedDay='';calendarMonth='';for(const name of names){let ws=book.Sheets[name],range=ws['!ref']?XLSX.utils.decode_range(ws['!ref']):null;if(!range){notes.push(name+'：空表');continue}let rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:'',blankrows:true}),hi=rows.slice(0,100).findIndex(r=>r.map(x=>String(x).trim()).includes('出发地')&&r.map(x=>String(x).trim()).includes('到达地'));if(hi<0){notes.push(name+'：未找到出发地/到达地表头');continue}let keys=rows[hi].map(x=>String(x).trim());for(let i=hi+1;i<rows.length;i++){let row=rows[i];if(String(row[keys.indexOf('出发地')]||'').trim()==='出发地'&&String(row[keys.indexOf('到达地')]||'').trim()==='到达地')continue;if(!row.some(x=>String(x).trim()))continue;let raw={};keys.forEach((k,j)=>{if(k)raw[k]=String(row[j]??'').trim().replace(/^#(DIV\/0!|VALUE!|N\/A|REF!|NAME\?|NUM!|NULL!)$/,'')});if(keys.every(k=>!raw[k]))continue;TripCalendar.normalize(raw);let from=raw['出发地']||'',to=raw['到达地']||'';const dateCol=keys.includes('出发日期')?keys.indexOf('出发日期'):keys.indexOf('日期');const dc=dateCol<0?null:ws[XLSX.utils.encode_cell({r:range.s.r+i,c:range.s.c+dateCol})];const time=TripData.date(raw,name,dc?{...dc,dateFormatted:XLSX.SSF.is_date(dc.z||'')}:null,!!book.Workbook?.WBProps?.date1904);added.push({id:nextId++,selected:true,time,raw,from,to,sheet:name,row:range.s.r+i+1,mode:TripCalendar.mode(raw,from,to),via:raw['途经站']||'',error:''});const t=added.at(-1),arrivalCol=keys.indexOf('到达日期');if(arrivalCol>=0){const ac=ws[XLSX.utils.encode_cell({r:range.s.r+i,c:range.s.c+arrivalCol})];if(ac)t.arrivalCell={...ac,dateFormatted:XLSX.SSF.is_date(ac.z||'')}}t.date1904=!!book.Workbook?.WBProps?.date1904;t.error=TripCalendar.validate(t).join('；')}}if(added.length){const merged=trips.concat(added);if(!TripStore.save(merged))return;trips=merged;$('filter').value='all';$('search').value=''}render();tell('已读取 '+names.length+' 个 Sheet，新增 '+added.length+' 条记录'+(notes.length?'；'+notes.join('；'):''));if(notes.length)modal('<h2>工作表读取结果</h2><p>已导入 '+added.length+' 条行程。</p><pre>'+esc(notes.join('\n'))+'</pre>')}
async function overpass(q){if(cancel)throw Error('已停止');return Services.overpass(q,controller?.signal,message=>tell(message))}
function normalize(s){return s.trim().replace(/(站|駅)$/,'')}
async function locateManyOverpass(names,trip){
 if(trip.mode==='air')return Promise.all(names.map(n=>trip.overrides?.[n]||Services.airport(n,controller?.signal)));
 const required=[...new Set(names.filter(n=>!trip.overrides?.[n]))],found=new Map();
 const variants=n=>{const v=StationMatch.aliases[n]||n;return [...new Set([v,normalize(v),normalize(v)+'站',normalize(v)+'駅'])]};
 const query=(values,keys)=>'('+[...new Set(values)].flatMap(v=>keys.map(k=>'nwr["railway"~"^(station|halt)$"]["'+k+'"='+JSON.stringify(v)+'];')).join('')+');out center tags;';
 function collect(els,requested){for(const n of requested){const accepted=variants(n);let candidates=[];for(const e of els){const tags=e.tags||{},pos=e.center||e;if(!['name','name:zh','name:ja'].some(k=>accepted.includes(tags[k]))||!Number.isFinite(pos.lat)||!Number.isFinite(pos.lon))continue;const operator=tags.operator||tags.network||'';if(!candidates.some(c=>c.operator===operator&&Core.km(c.xy,[pos.lat,pos.lon])<.12))candidates.push({name:tags.name||n,operator,xy:[pos.lat,pos.lon]})}if(candidates.length)found.set(n,candidates)}}
 if(required.length){tell('批量匹配 '+required.length+' 个铁路车站');collect(await overpass(query(required.map(n=>StationMatch.aliases[n]||n),['name'])),required);const missing=required.filter(n=>!found.has(n));if(missing.length)collect(await overpass(query(missing.flatMap(variants),['name','name:zh','name:ja'])),missing)}
 const points=[];for(const n of names){if(trip.overrides?.[n]){points.push(trip.overrides[n]);trip._lastPoint=trip.overrides[n];continue}const candidates=found.get(n);if(!candidates?.length)throw Error('OSM 未找到车站 '+n+'，请核对站名');const point=StationMatch.rank(candidates,n,trip)[0].xy;trip._lastPoint=point;points.push(point)}return points;
}
async function locateMany(names,trip){if(trip.mode==='air'||$('routing').value==='overpass')return locateManyOverpass(names,trip);return RailService.locate(names,trip,controller?.signal,tell)}
async function locate(name,mode,trip){return (await locateMany([name],trip||{mode,raw:{}}))[0]}

async function railNetwork(points,trip){const lat=points.map(p=>p[0]),lon=points.map(p=>p[1]),d=Math.max(...points.map(p=>Core.km(points[0],p)));if(d>900)throw Error('单段超过 900 km，请添加途经站分段查询');const margin=Math.max(.02,Math.min(1,d/600)),box=[Math.max(-85,Math.min(...lat)-margin),Math.max(-180,Math.min(...lon)-margin),Math.min(85,Math.max(...lat)+margin),Math.min(180,Math.max(...lon)+margin)],kinds=StationMatch.context(trip||{}).operator?'rail':'rail|light_rail|subway|monorail|tram|narrow_gauge';return overpass('way["railway"~"^('+kinds+')$"]["service"!~"^(yard|siding|spur)$"]('+box.join(',')+');out geom;')}
async function railway(a,b,exactStart=false,startNodeId=null,trip=null,network=null){return Core.route(network||await railNetwork([a,b],trip),a,b,{exactStart,startNodeId})}

async function generate(t){delete t.path;const invalid=TripCalendar.validate(t);if(invalid.length)throw Error(invalid.join('；'));delete t._lastPoint;t.error='';t.candidates=null;delete t.path;if(!t.from||!t.to)throw Error('缺少出发地或到达地');if(t.from===t.to&&!t.via.trim())throw Error('起终点相同，请提供环线途经站；航空起终机场不能相同');let names=[t.from,...(t.mode==='rail'?t.via.split(/[;；]/).map(s=>s.trim()).filter(Boolean):[]),t.to];t.routingNote='';if(t.mode==='rail'&&typeof StationHistory!=='undefined'){try{await StationHistory.prime([t.from,t.to],TripCalendar.kind(t)==='china'?'CN':'JP',t.time?.label,controller?.signal)}catch(e){if(controller?.signal.aborted)throw e}}t.timetable=null;t.routeBasis='OSM 网络推算';if(t.mode==='rail'){if(t.via.trim())t.routeBasis='人工途经站约束 + OSM';else if($('routing').value==='timetable'&&TripCalendar.kind(t)==='china'){try{tell('查询历史停站：'+(t.raw['班次']||'未填车次'));t.timetable=await Timetable.lookup(t,{signal:controller?.signal});names=t.timetable.names;t.routeBasis='历史停站约束 + OSM（参考）'}catch(e){t.routingNote='未使用时刻表：'+e.message}finally{}}if(cancel)throw Error('已停止')}if(typeof TrainRoutes!=='undefined'){names=TrainRoutes.apply(t,names);if(t._routeRule)t.routeBasis+=' · 经由 '+t._routeRule.via.join(' → ')}const routeKey=(TripCalendar.kind(t)==='japan'?'route:v13-japan:':'route:v13:')+($('routing').value==='overpass'?'overpass:':'brouter:')+JSON.stringify({names,profile:StationMatch.profile?.(t)||'',history:typeof StationHistory!=='undefined'?StationHistory.revision():'',operator:StationMatch.context(t).label,overrides:t.overrides||{},version:t.timetable?.version||'',train:t.timetable?.train||'',routeRule:typeof TrainRoutes!=='undefined'?TrainRoutes.fingerprint(t):''});if(t.mode==='rail'){const saved=t._forceRegenerate?null:await Services.read(routeKey,30*86400000);if(saved){t.path=saved.path;t.nodeIds=saved.nodeIds;t.routeBasis=saved.routeBasis||t.routeBasis;t.status='已生成 · 复用缓存铁路轨迹';return}}const points=await locateMany(names,t);if(t.mode==='air'){if(Core.km(points[0],points.at(-1))<.001)throw Error('出发与到达机场坐标相同，无法生成航线');t.path=Core.ellipse(points[0],points.at(-1))}else if($('routing').value!=='overpass'||StationMatch.profile?.(t)){t.path=await RailService.route(points,controller?.signal,tell,t);delete t.nodeIds;t.routeBasis+=' · '+(t._routeSource||'铁路分段寻路');await Services.write(routeKey,{path:t.path,routeBasis:t.routeBasis})}else{let full=[],nodeIds=[];const shared=points.length>2&&Math.max(...points.map(p=>Core.km(points[0],p)))<100?await railNetwork(points,t):null;for(let i=1;i<points.length;i++){let leg=await railway(i===1?points[0]:full.at(-1),points[i],i>1,nodeIds.at(-1),t,shared);if(i>1&&leg.nodeIds?.[0]!==nodeIds.at(-1))throw Error('途经站轨道节点不连续，无法生成完整线路');full.push(...(i===1?leg:leg.slice(1)));nodeIds.push(...(i===1?leg.nodeIds:leg.nodeIds.slice(1)))}if(full.length<2)throw Error('无法得到有效轨迹，请核对起终站或途经站');t.path=full;t.nodeIds=nodeIds;await Services.write(routeKey,{path:full,nodeIds})}t.status=t.mode==='air'?'已生成 · 机场间椭圆弧线':'已拟合 · '+t.routeBasis;}
async function run(targets,{retry=false}={}){
 if(busy)return;busy=true;cancel=false;controller=new AbortController();$('stop').hidden=false;for(const id of ['file','sheet','routing'])$(id).disabled=true;
 try{render();let painted=Date.now();const update=()=>{if(Date.now()-painted>(trips.length>100?5000:500)){render();painted=Date.now()}};
 const queue=[...targets].sort((a,b)=>(a.mode==='air'?0:1)-(b.mode==='air'?0:1));let next=0,finished=0;if(typeof Dashboard!=='undefined')Dashboard.progress?.(0,targets.length);
 async function worker(){while(next<queue.length&&!cancel){const t=queue[next++];t.generationAttempted=true;t._forceRegenerate=retry;t.error='';t.status=retry?'正在重新生成…':'正在匹配…';tell('已处理 '+finished+' / '+targets.length+' · '+t.from+' → '+t.to);update();try{await generate(t)}catch(e){t.error=cancel?'已停止':e.message;if(e.candidates)t.candidates={name:e.station,items:e.candidates}}finally{delete t._forceRegenerate}finished++;if(typeof Dashboard!=='undefined')Dashboard.progress?.(finished,targets.length);update();if(!cancel)await new Promise(r=>setTimeout(r,0))}}
 await Promise.all(Array.from({length:Math.min(typeof navigator!=='undefined'&&(navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4)?1:2,queue.length)},()=>worker()));
 }
 finally{if(typeof Services!=='undefined')Services.release?.();if(typeof RailService!=='undefined')RailService.release?.();if(typeof Timetable!=='undefined')Timetable.release?.();if(typeof TimetableCache!=='undefined')TimetableCache.release?.();if(typeof LocalRouter!=='undefined')LocalRouter.release?.();if(typeof RailNetworkCache!=='undefined')RailNetworkCache.release?.();busy=false;failedFirst=true;if(typeof Dashboard!=='undefined')Dashboard.progress?.(0,0);$('stop').hidden=true;for(const id of ['file','sheet','routing'])$(id).disabled=false;render();$('list').scrollTop=0;$('list').scrollIntoView?.({block:'nearest'});fit();tell((cancel?'已停止；':'处理完成；')+trips.filter(t=>t.path).length+' 条已生成，'+trips.filter(t=>t.error).length+' 条待处理。点击记录可修正。')}
}
function runScope(scope){if(busy)return;const targets=trips.filter(t=>scope==='all'||scope==='selected'&&t.selected!==false||t.mode===scope);if(!targets.length)return tell('该范围内没有行程');targets.forEach(t=>t.selected=true);render();const pending=targets.filter(t=>!t.path);if(!pending.length){fit();return tell('所选行程已有轨迹，已显示；取消勾选可隐藏')}return run(pending)}
$('retryFailed').onclick=()=>{if(busy)return;const targets=failedTargets();if(!targets.length)return tell('没有需要重试的失败行程');return run(targets,{retry:true})};
$('run').onclick=()=>runScope('all');$('runSelected').onclick=()=>runScope('selected');$('runRail').onclick=()=>runScope('rail');$('runAir').onclick=()=>runScope('air');$('stop').onclick=()=>{cancel=true;controller?.abort()};
function showTrip(t){if(!t)return;fit(displayPaths().get(t.id)||[]);modal('<div class="trip-meta">'+(t.mode==='air'?'航空':'铁路')+' · '+esc(t.raw['班次']||'未填班次')+'</div><h2>'+esc(t.from)+' → '+esc(t.to)+'</h2><p>'+esc(t.time?.label||'日期未知')+' '+esc(t.time?.departure||'')+'</p><p>'+esc(t.time?.note||'')+'</p><p>'+esc(t.sheet)+' · 第 '+t.row+' 行</p><p class="bad" role="alert">'+esc(t.error)+'</p><details class="source-fields"><summary>原始字段与轨迹依据</summary><pre>'+esc(Object.entries(t.raw).map(([k,v])=>(k==='腐败率'?'每公里单价':k)+'：'+v).join('\n'))+'</pre><p>'+esc(t.routeBasis||'')+'</p><p>'+esc(t.timetable?.source||t.routingNote||'')+'</p><p>'+esc(t.timetable?.names.join(' → ')||'')+'</p></details><label>出发日期<input id="editDate" placeholder="2026-05-07" value="'+esc(t.time?.day!=null?t.time.label:t.raw['日期']||'')+'"></label><label>到达日期（可选）<input id="editArrivalDate" placeholder="跨时区或多日行程建议填写" value="'+esc(t.raw['到达日期']||'')+'"></label><label>车次 / 航班号<input id="editNumber" value="'+esc(t.raw['班次']||'')+'"></label><label>出发地<input id="editFrom" value="'+esc(t.from)+'"></label><label>到达地<input id="editTo" value="'+esc(t.to)+'"></label><label>出发时间<input id="editStart" value="'+esc(t.raw['出发时间']||'')+'"></label><label>到达时间<input id="editEnd" value="'+esc(t.raw['到达时间']||'')+'"></label><label>交通方式<select id="mode"><option value="rail">铁路</option><option value="air">飞行</option></select></label><label>人工途经站（可参考路路通核对，按顺序用 ; 分隔）<input id="via" value="'+esc(t.via)+'"></label>'+(t.candidates?'<label>选择 '+esc(t.candidates.name)+' 的位置<select id="candidate"><option value="">请选择…</option>'+t.candidates.items.map((c,i)=>'<option value="'+i+'">'+esc(c.label)+'</option>').join('')+'</select></label>':'')+'<label>出发地手动坐标（纬度,经度，可留空）<input id="fromXY" placeholder="31.1979,121.3363" value="'+esc(t.overrides?.[t.from]?.join(',')||'')+'"></label><label>到达地手动坐标（纬度,经度，可留空）<input id="toXY" value="'+esc(t.overrides?.[t.to]?.join(',')||'')+'"></label><p class="bad" id="editError" role="alert"></p><button id="saveEdit">仅保存</button> <button class="primary" id="retry" '+(busy?'disabled':'')+'>保存并重新生成</button> <button id="deleteTrip" style="color:#ae3323;margin-top:10px">删除此行程</button>');$('mode').value=t.mode;const original=t;
$('deleteTrip').disabled=$('saveEdit').disabled=busy;
$('deleteTrip').onclick=()=>{
 if(busy||!confirm('删除 '+original.from+' → '+original.to+' 这条行程？'))return;
 const remaining=trips.filter(x=>x!==original);
 if(!TripStore.save(remaining))return;
 trips=remaining;selectedDay='';$('dialog').close();render();tell('已删除行程');
};
$('saveEdit').onclick=$('retry').onclick=e=>{if(busy)return;try{
 const t=TripStore.record(original);
 t.raw={...original.raw,'出发时间':$('editStart').value.trim(),'到达时间':$('editEnd').value.trim()};
 const overrides={...(t.overrides||{})};for(const [id,n] of [['fromXY',$('editFrom').value.trim()],['toXY',$('editTo').value.trim()]]){const v=$(id).value.trim();if(v){let p=v.split(/[,，]/).map(Number);if(p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>85||Math.abs(p[1])>180)throw Error('坐标格式应为 纬度,经度，纬度范围 ±85°');overrides[n]=p}else delete overrides[n]}t.candidates=original.candidates;if(t.candidates&&$('candidate').value!=='')overrides[t.candidates.name]=t.candidates.items[Number($('candidate').value)].xy;t.raw['日期']=$('editDate').value.trim();t.raw['出发日期']=t.raw['日期'];t.raw['到达日期']=$('editArrivalDate').value.trim();delete t.arrivalCell;t.raw['班次']=$('editNumber').value.trim();t.from=t.raw['出发地']=$('editFrom').value.trim();t.to=t.raw['到达地']=$('editTo').value.trim();t.time=TripData.date(t.raw,t.sheet);t.overrides=overrides;t.mode=$('mode').value;t.raw['途经站']=t.via=$('via').value;
 if(t.mode!==original.mode)t.raw['交通方式']=t.mode==='air'?'航空':'铁路';
 delete t.candidates;
 const errors=TripCalendar.validate(t);
 if(t.raw['到达日期']&&/无效|早于/.test(TripCalendar.span(t).note))errors.push('到达日期无效或早于出发日期');
 if(errors.length)throw Error(errors.join('；'));
 const updated=trips.map(x=>x===original?t:x);
 if(!TripStore.save(updated))return;
 trips=updated;selectedDay='';$('dialog').close();render();
 if(e.currentTarget.id==='retry')run([t]);else tell('修改已保存，可重新生成轨迹')}catch(e){$('editError').textContent=e.message}}}
$('export').onclick=()=>{let data=collection();if(!data.features.length)return tell('当前筛选下没有可导出的轨迹');let url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/geo+json'})),a=document.createElement('a');a.href=url;a.download='行迹-轨迹.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('routing').onchange=()=>{if(busy)return;for(const t of trips)if(t.mode==='rail'){delete t.path;delete t.nodeIds;t.status='线路依据已变更，待重新生成';t.error='';t.timetable=null;t.routingNote=''}render();tell('铁路线路依据已变更，请重新生成轨迹')};
$('clear').onclick=()=>{if(busy)return tell('请先停止正在进行的生成任务');if(trips.length&&(!confirm('删除本机全部行程？此操作无法撤销。')||!TripStore.save([])))return;trips=[];selectedDay='';calendarMonth='';book=null;cache.clear();$('sheetBox').hidden=true;render();tell('已清空；可导入新的行程表')};

$('archive').onclick=async()=>{if(busy||!trips.length)return tell('请先导入行程，且等待当前任务完成');busy=true;cancel=false;controller=new AbortController();$('stop').hidden=false;for(const id of ['file','sheet','routing','archive'])$(id).disabled=true;render();try{const r=await Timetable.archive(trips,{signal:controller.signal,onProgress:p=>tell('历史缓存 '+p.done+'/'+p.total+' · '+p.train+' · '+p.version)});tell('历史缓存完成：'+r.ok+' 份有停站表，'+r.missing+' 份无此车次，'+r.errors+' 份查询失败。按年代表快照及行程日期缓存，并非所有日期全量数据。')}catch(e){tell(e.message)}finally{busy=false;$('stop').hidden=true;for(const id of ['file','sheet','routing','archive'])$(id).disabled=false;render()}};

$('cacheInfo').onclick=async()=>{
 try{
  const m=await TimetableCache.index(undefined,true),p=m.progress;
  const years=new Map(),fmt=n=>Number(n).toLocaleString('zh-CN');
  function totals(year){
   if(!years.has(year))years.set(year,{bulk:0,verified:0,target:0,records:0});
   return years.get(year);
  }
  for(const v of p.queued)totals(v.slice(0,4)).target++;
  for(const item of m.snapshots){
   const y=totals(item.date.slice(0,4));
   if(item.base==='data/timetable-history/'){
    y.records+=item.schedules;
    if(item.complete)y.verified++;
   }else y.bulk++;
  }
  const parts=p.inProgress.map(item=>'<p>'+esc(item.date)+'　已收录 '+fmt(item.schedules)+' / '+fmt(item.enumerated)+' 套停站记录</p>').join('');
  const rows=[...years].sort(([a],[b])=>b.localeCompare(a)).map(([year,y])=>'<tr><td>'+esc(year)+'</td><td>'+y.bulk+'</td><td>'+(y.target?y.verified+' / '+y.target:'—')+'</td><td>'+fmt(y.records)+'</td></tr>').join('');
  const progress=p.queued.length?'<p>历史快照已核对 '+p.finished+' / '+p.queued.length+' 版，共 '+fmt(p.records)+' 套停站记录。'+(p.queued[0]<'2019'?'含 2019 年初行程需要的上一版快照。':'')+'</p>':'<p>暂未取得历史补录进度。</p>';
  modal('<h2>时刻表缓存</h2><p>批量快照 '+m.bulkCount+' 份</p>'+progress+parts+
   '<table class="daily"><thead><tr><th>年份</th><th>批量</th><th>历史已核对</th><th>历史记录</th></tr></thead><tbody>'+rows+'</tbody></table>'+
   (p.generatedAt?'<p>上次补录检查　'+esc(new Date(p.generatedAt).toLocaleString('zh-CN',{hour12:false}))+'</p>':'')+
   (p.error?'<p class="bad">上批次未完成，已保存通过校验的记录。</p>':'')+
   '<p>快照按采集日期匹配，不能保证当天实际开行。缺失车次按需查询。2026 年 12 月 28 日起使用调整后的车次号。</p>'+
   '<p><a href="https://github.com/iicpcw/rail-atlas-data/actions/workflows/backfill.yml" target="_blank" rel="noopener">查看补录任务</a></p>'+
   '<p>数据来自 <a href="https://github.com/wj0575/RailRhythm12306">RailRhythm12306</a>、<a href="https://github.com/wensimehrp/chinese-railway-gtfs">Chinese Railway GTFS · CC BY 4.0</a> 和 <a href="https://www.raillog.top/api-docs/timetable.html">RailLog</a>。</p>');
 }catch(e){tell('无法读取本站缓存清单：'+e.message)}
};

