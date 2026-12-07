function chooseMultipleSheets(){
 if(!book)return;
 modal('<h2>选择工作表</h2><p>可合并不同年份的工作表。日期使用各行日期或对应 Sheet 年份。</p><div class="sheet-options">'+book.SheetNames.map((n,i)=>'<label><input type="checkbox" data-sheet-index="'+i+'" checked> '+esc(n)+'</label>').join('')+'</div><p id="choiceError"></p><button id="readSheets" class="primary">读取勾选工作表</button>');
 $('readSheets').onclick=()=>{const names=[...$('detail').querySelectorAll('[data-sheet-index]:checked')].map(e=>book.SheetNames[Number(e.dataset.sheetIndex)]);if(!names.length){$('choiceError').textContent='请至少选择一个工作表';return}book._selectedSheets=names;$('sheet').value='+';$('dialog').close();parseSheets()};
}
$('routeRules').onclick=()=>{
 modal('<h2>列车经由规则</h2><p>补充营业时刻表未列出的经由站。按车次、方向和日期匹配，保存在本机；不改变营业停站或行程段数。请按顺序填写完整区间内的营业停站及经由站。</p><label>车次<input id="ruleTrain" placeholder="D932"></label><label>出发站<input id="ruleFrom"></label><label>到达站<input id="ruleTo"></label><label>生效日期<input id="ruleStart" type="date"></label><label>截止日期<input id="ruleEnd" type="date"></label><label>中间经由站（按顺序，以分号分隔）<input id="ruleVia" placeholder="宁波;余姚北;绍兴北"></label><p id="ruleError"></p><button id="saveRouteRule" class="primary">保存规则</button><h3>已配置规则</h3>'+TrainRoutes.list().map(r=>'<p>'+esc(r.train+' · '+r.from+' → '+r.to+' · '+r.start+' 至 '+(r.end||'后续沿用，调图时更新'))+'<br>'+esc(r.via.join(' → '))+'<br>'+esc(r.source)+'</p>').join(''));
 $('saveRouteRule').onclick=()=>{try{if(busy)throw Error('请等待当前生成结束');const r=TrainRoutes.save({train:$('ruleTrain').value,from:$('ruleFrom').value,to:$('ruleTo').value,start:$('ruleStart').value,end:$('ruleEnd').value,via:$('ruleVia').value.split(/[;；]/).map(s=>s.trim()).filter(Boolean)});for(const t of trips)if(t.mode==='rail'&&String(t.raw['班次']).trim().toUpperCase()===r.train&&t.from===r.from&&t.to===r.to&&t.time?.label>=r.start&&t.time?.label<=r.end){delete t.path;t.error='';t.status='经由规则已更新，待重新生成'}$('dialog').close();render();tell('经由规则已保存；点击生成全部或生成勾选重新生成匹配行程')}catch(e){$('ruleError').textContent=e.message}};
};
$('toggleSidebar').onclick=()=>{const collapsed=document.body.classList.toggle('sidebar-collapsed');$('toggleSidebar').setAttribute('aria-expanded',String(!collapsed));setTimeout(()=>map.resize(),220)};
let shareURL=null;
$('share').onclick=async()=>{
 if(busy)return tell('请等待生成完成再分享');
 $('share').disabled=true;
 try{const blob=await ShareImage.create(collection(),MapPresentation.stops(visible()),{onProgress:tell,rows:visible()});if(shareURL)URL.revokeObjectURL(shareURL);shareURL=URL.createObjectURL(blob);modal('<h2>分享行程图片</h2><p>图片仅统计当前显示且已生成的行程；里程优先采用表格数据，缺失时按铁路轨迹或机场间距离估算。</p><img class="share-preview" src="'+shareURL+'" alt="行程地图分享大图"><p><a class="primary share-download" download="行程地图.png" href="'+shareURL+'">下载 PNG 大图</a></p><button id="nativeShare">系统分享</button>');$('nativeShare').onclick=async()=>{const file=new File([blob],'行程地图.png',{type:'image/png'});if(!navigator.canShare?.({files:[file]}))return tell('此浏览器不支持系统分享，请下载 PNG 后分享');try{await navigator.share({files:[file],title:'行程地图'})}catch(e){if(e.name!=='AbortError')tell('分享失败：'+e.message)}};tell('分享图片已生成')}
 catch(e){tell(e.message)}finally{$('share').disabled=false}
};
// Do not count localhost development or send itinerary data to analytics.
if(typeof location!=='undefined'&&location.hostname==='iicpcw.github.io'){
 const counter=document.createElement('script');counter.async=true;counter.src='https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js';counter.onerror=()=>{const el=document.querySelector('.site-footer small');if(el)el.textContent='访客统计暂不可用'};document.head.appendChild(counter);
}
