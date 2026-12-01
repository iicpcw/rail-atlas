const MapPresentation=(()=>{
function stops(rows){const result=new Map();for(const t of rows)if(t.path&&t.selected!==false)for(const [p,label] of [[t.path[0],t.from],[t.path.at(-1),t.to]]){const key=t.mode+':'+p.join(',');result.set(key,{type:'Feature',properties:{mode:t.mode,label},geometry:{type:'Point',coordinates:[p[1],p[0]]}})}return{type:'FeatureCollection',features:[...result.values()]}}
function add(map,data,stopData){
 map.addSource('journeys',{type:'geojson',data});map.addSource('stops',{type:'geojson',data:stopData});
 map.addLayer({id:'flight-outline',type:'line',source:'journeys',filter:['==',['get','mode'],'air'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#16485c','line-width':2.6,'line-opacity':.3}});
 map.addLayer({id:'flight-lines',type:'line',source:'journeys',filter:['==',['get','mode'],'air'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#00bce8','line-width':1.6,'line-opacity':.82}});
 map.addLayer({id:'journey-lines',type:'line',source:'journeys',filter:['!=',['get','mode'],'air'],paint:{'line-color':'#dc3038','line-width':3.5,'line-opacity':.58}});
 map.addLayer({id:'stop-points',type:'circle',source:'stops',paint:{'circle-radius':4,'circle-color':['match',['get','mode'],'air','#f7fdff','#33755b'],'circle-stroke-color':'#007caa','circle-stroke-width':['match',['get','mode'],'air',1.5,0]}});

}
return{stops,add};})();
if(typeof module!=='undefined')module.exports=MapPresentation;
