// The sample layouts are authored in metres. Rebuild only from measured catalogue records.
import {readFileSync,writeFileSync} from 'node:fs'
import {normalize,check,place,run,around} from '../../../web/core/index.js'

const url=name=>new URL('../../../web/'+name,import.meta.url)
const read=name=>JSON.parse(readFileSync(url(name)))
const cat=read('public/catalogue.json')
const products=new Map(cat.items.map(a=>[a.id,a]))
const finishes=new Set(read('public/finishes.json').finishes.map(f=>f.id))
if(products.size<230) throw Error('Wait for the measured catalogue.')
const rect=(x,z,u,v)=>[[x,z],[u,z],[u,v],[x,v]]
const room=(id,name,use,bounds,extra={})=>({id,name,use,poly:rect(...bounds),floor:'laminate-light',wall:'paint-cream',ceiling:'paint-white',...extra})
const door=(room,edge,at,to,open=.32,width=.91,kind='door')=>({room,edge,at,to,width,kind,open})
const win=(room,edge,at,width,sill=.94,height=1.42)=>({room,edge,at,width,kind:'window',sill,height})
let p,r,l,file
function begin(key,name,rooms,openings,trim,wall,ground,hour,turn,roof,levels,stairs){
  file=key
  p=normalize({name,rooms,openings,trim,outside:{wall,ground},light:{hour,turn},roof,
    levels:levels??[{id:'g',y:0,height:2.82}],stairs:stairs??[]})
  use(rooms[0].id)
}
function use(id){
  r=p.rooms.find(r=>r.id===id)
  l=p.levels.find(l=>l.id===r.level)
}
function put(id,asset,x,z,yaw=0,height){
  const a=products.get(asset)
  if(!a) throw Error('Missing '+asset)
  const on=['wall','ceiling'].includes(a.mount)?a.mount:'floor'
  let pose
  if(typeof x==='object'){
    pose=place(p,cat,{asset,room:r.id,...x})
    if(!pose.at) throw Error(id+' · '+pose.reason)
  }else pose={at:[x,+(l.y+(height??(on==='ceiling'?l.height:a.height??0))).toFixed(5),z],yaw,on}
  p.items.push({id,asset,room:r.id,...pose,on_state:true})
}
const wall=(id,asset,against,along,height)=>put(id,asset,{against,along,height})
const top=(id,asset,on,u=.5,v=.5)=>put(id,asset,{on,u,v})
const lamp=(x,z,asset='mk-flush-light',yaw=0)=>put(r.id+'-light',asset,x,z,yaw)
function fit(against,assets,options={}){
  const result=run(p,cat,{room:r.id,against,assets,...options})
  if(!result.items) throw Error(file+' run · '+result.reason)
  p.items.push(...result.items)
}
function seats(aroundId,count,asset='mk-dining-chair'){
  const result=around(p,cat,{around:aroundId,count,asset})
  if(!result.items) throw Error(file+' chairs · '+result.reason)
  p.items.push(...result.items)
}
function finish(){
  const plan=normalize(p)
  for(const k of [plan.trim,plan.outside.wall,plan.outside.ground,plan.roof.finish,...plan.rooms.flatMap(r=>[r.floor,r.wall,r.ceiling,...Object.values(r.walls)])])
    if(!finishes.has(k)) throw Error('Missing finish '+k)
  const issues=check(plan,cat)
  console.log(file,plan.items.length,issues.map(q=>q.level+' '+q.message.en))
  if(process.argv.includes('--details')) console.table(plan.items.map(t=>({id:t.id,asset:t.asset,x:t.at[0],z:t.at[2],yaw:t.yaw})))
  for(const room of plan.rooms) if(!plan.items.some(i=>i.room===room.id&&products.get(i.asset).lamp)) throw Error('No light in '+room.id)
  if(issues.some(q=>q.level==='error')){process.exitCode=1;return}
  const json=JSON.stringify(plan,null,2).replace(/\[\s+([-\d.]+),\s+([-\d.]+)(?:,\s+([-\d.]+))?\s+\]/g,(_,x,y,z)=>'['+[x,y,z].filter(x=>x!==undefined).join(', ')+']')
  if(!process.argv.includes('--dry-run')) writeFileSync(url('plans/'+file+'.json'),json+'\n')
}
function studio(){
  begin('studio','窗边的早晨',[
    room('studio','起居室','studio',[0,0,6.2,4.5],{floor:'oak-herringbone',walls:{3:'paint-sage'}})
  ],[door('studio',2,1.27,undefined,.53,.98),win('studio',0,3.26,2.22,.94,1.51),win('studio',3,1.18,1.34,1.15,1.28)],
  'trim-oak','plaster-warm','gravel',10.35,-27,{kind:'flat',finish:'plaster-grey',overhang:.17})
  wall('bed','mk-double-bed','west',.756)
  put('night','mk-nightstand',.34,2.35,90)
  top('opal','dc-mushroom-lamp','night')
  wall('print','mk-estuary-print','west',.756,1.43)
  wall('desk','mk-writing-desk','north',.585)
  top('laptop','mk-slim-laptop','desk',.52,.49)
  top('cup','dc-enamel-mug','desk',.79,.74)
  top('green','ph-potted-plant-04','desk',.13,.21)
  put('chair','mk-fork-chair',3.63,.92,180)
  wall('closet','dh-wardrobe','east',.17)
  fit('east',['mk-mini-fridge','mk-sink-80','mk-drawers-60','mk-hob-60'],
    {start:1.29,upper:[null,'mk-wall-80','mk-wall-60','mk-cooker-hood']})
  put('runner','mk-berber-rug',2.12,3.43,90)
  put('reading','dc-rattan-chair',.84,3.817,119)
  put('footstool','mk-boucle-pouf',3.25,3.86,180)
  put('books','ph-small-wooden-table-01',2.32,3.39)
  top('paperback','dc-open-book','books',.36)
  top('teacup','dc-teacup','books',.84)
  put('brass','mk-reading-floor',.593,2.934,92)
  wall('hooks','mk-coat-hooks','south',.404)
  lamp(3.08,2.34,'mk-spot-track')
  finish()
}
function family(){
  begin('family','一家的星期天',[
    room('living','客厅','living',[0,0,4.8,6],{floor:'laminate-warm',walls:{0:'paint-sage'}}),
    room('kitchen','餐厨','kitchen',[4.8,0,7.6,3.9],{floor:'terrazzo',wall:'paint-white',walls:{0:'white-tiles'}}),
    room('bath','浴室','bathroom',[4.8,3.9,7.6,6],{floor:'floor-tiles',wall:'white-tiles'}),
    room('landing','楼梯厅','hall',[0,0,2.65,6],{level:'u',floor:'laminate-warm'}),
    room('main','主卧','bedroom',[2.65,0,7.6,3],{level:'u',walls:{0:'plaster-blue'}}),
    room('child','儿童房','bedroom',[2.65,3,7.6,6],{level:'u',walls:{1:'paint-blush'}})
  ],[door('living',2,2.6,undefined,.38,1),door('living',1,2.15,'kitchen',0,1.65,'arch'),
    door('bath',3,.99,'living',.13),door('main',3,1.32,'landing'),door('child',3,1.75,'landing'),
    win('living',2,1.05,1.55),win('living',3,3.4,2.35,1.2,1.28),win('kitchen',0,1.18,1.55,1.33,1.08),
    win('bath',1,1.16,1,1.62,.72),win('landing',0,1.27,1.6),win('main',1,1.5,1.85),win('child',2,1.88,2.2)],
    'trim-white','brick-white','grass',15.3,28,{kind:'gable',pitch:26,finish:'paint-ink',overhang:.32},
    [{id:'g',y:0,height:2.7},{id:'u',y:2.86,height:2.7}],[{id:'flight',from:'g',to:'u',at:[.82,5.08],yaw:180,width:.96}])
  put('sofa','mk-three-sofa',3.39,3.86,180)
  wall('screen','mk-wall-tv-65','north',.692,.86)
  wall('media','mk-tv-unit','north',.692)
  top('sound','mk-soundbar','media',.48)
  top('records','mk-art-books','media',.875)
  put('linen','mk-wool-rug',3.1,2.72,90)
  put('low','mk-marble-table',3.3,2.25)
  top('book','dc-open-book','low',.32);top('tea','dc-teacup','low',.83)
  put('green','dh-snake-plant',3.74,5.45)
  put('reading','mk-reading-floor',1.872,.56,55)
  wall('clock','mk-modern-clock','south',.77,1.5)
  lamp(3.21,2.87,'mk-spot-track')
  use('kitchen')
  fit('north',[{id:'drawers',asset:'mk-drawers-60'},'mk-sink-80','mk-corner-base','mk-hob-60','mk-tall-fridge'],
    {upper:[null,null,null,'mk-cooker-hood']})
  top('jars','mk-kitchen-jars','drawers',.5,.24)
  put('dining','ph-round-wooden-table-02',6.44,2.94)
  top('bowl','mk-fruit-bowl','dining',.47,.55)
  seats('dining',3,'ph-dining-chair-02')
  lamp(6.44,2.94,'mk-opal-pendant')
  use('bath')
  wall('basin','mk-wall-basin','north',.47)
  wall('mirror','dh-round-mirror','north',.47)
  wall('wc','mk-modern-toilet','south',.49)
  put('tub','dh-bathtub',7.165,4.96)
  wall('roll','mk-toilet-roll','south',.64)
  put('bathmat','mk-bath-mat',6.52,4.92,90)
  lamp(6.2,4.93,'dc-ceiling-bowl')
  use('landing')
  wall('print','mk-clay-print','south',.31)
  lamp(1.97,2.85,'dc-ceiling-bowl')
  use('main')
  wall('double','mk-platform-bed','north',.57)
  put('leftTable','mk-nightstand',4.125,.342)
  put('rightTable','mk-nightstand',6.793,.342)
  top('leftLight','mk-ceramic-lamp','leftTable')
  top('rightLight','mk-portable-lamp','rightTable')
  wall('picture','mk-tide-print','north',.57,1.37)
  wall('closet','dh-wardrobe','north',.137)
  put('carpet','mk-berber-rug',5.48,1.82,90)
  lamp(5.22,1.84,'mk-flush-light')
  use('child')
  wall('single','mk-single-bed','east',.235)
  wall('writing','mk-writing-desk','south',.58)
  top('notebook','dc-open-book','writing',.33)
  top('studyLamp','dc-work-lamp-nickel','writing',.85)
  put('deskChair','mk-shell-chair',4.703,5.12)
  wall('storage','dh-wardrobe','south',.82)
  wall('poster','mk-estuary-print','north',.39,1.29)
  wall('bedLight','mk-wall-reader','east',.27,1.11)
  put('play','mk-play-rug',4.68,4.085)
  put('basket','mk-blanket-basket',7.05,5.48)
  lamp(4.94,4.55,'dc-ceiling-bowl')
  finish()
}
function garden(){
  begin('garden','花园茶屋',[
    room('cottage','茶室','living',[0,0,5.8,4.4],{floor:'wood-planks',wall:'plaster-warm',walls:{0:'paint-sage'}}),
    room('terrace','南露台','outdoor',[0,4.4,5.8,6.9],{floor:'deck',open:true})
  ],[door('cottage',3,1.18,undefined,.38,.96),{...door('cottage',2,2.7,'terrace',.66,1.74,'french'),trim:'trim-sage',height:2.4},
    {kind:'glass',room:'cottage',edge:2,at:1.04,width:1.4,height:2.4},{kind:'glass',room:'cottage',edge:2,at:4.57,width:1.79,height:2.4},
    win('cottage',0,3.95,2.2,1.34,1.11),win('cottage',1,1.6,1.85,1.32,1.14)],
    'trim-oak','plaster-white','grass',16.5,-21,{kind:'shed',pitch:12,finish:'trim-walnut',overhang:.37})
  wall('couch','ph-sofa-02','north',.28)
  wall('print','mk-estuary-print','north',.28)
  put('carpet','mk-jute-rug',1.83,1.7)
  put('teaTable','ph-small-wooden-table-01',1.63,2.03)
  top('novel','dc-open-book','teaTable',.25)
  top('tea','dc-teacup','teaTable',.78)
  put('armchair','dc-rattan-chair',2.99,1.2,-65)
  put('green','dh-snake-plant',.399,.48)
  wall('sink','mk-sink-80','north',.715)
  put('tray','mk-entry-console',5.472,1.03,-90)
  top('pot','dc-kettle','tray',.47);top('pastry','ph-croissant','tray',.18)
  put('dining','ph-round-wooden-table-02',4.78,2.56)
  seats('dining',2,'dc-cane-chair')
  top('flowers','dc-desk-vase','dining')
  lamp(2.43,2.03,'mk-spot-track')
  use('terrace')
  put('morning','dc-rattan-chair',.9,5.27,64)
  put('evening','dc-rattan-chair',2.26,6.11,-113)
  put('low','ph-side-table-01',1.31,6.43)
  top('cup','dc-teacup','low')
  put('tree','ph-potted-plant-01',.45,6.38)
  put('palm','dh-olive-tree',5.245,5.16)
  put('bench','dh-garden-bench',4.6,6.37,180)
  put('pathLight','mk-bollard',3.44,6.55)
  put('porchLight','mk-bollard',.22,4.91)
  finish()
}
function build(list){
  for(const fn of list) if(!process.argv[2]||process.argv[2].startsWith('--')||process.argv.slice(2).includes(fn.name)){
    try{fn()}catch(e){console.error(fn.name,e.message);process.exitCode=1}
  }
}
function modern(){
  begin('modern-apartment','城市的傍晚',[
    room('lounge','客厅','living',[0,3.15,4.5,7],{floor:'oak-herringbone',wall:'plaster-white',walls:{3:'plaster-grey'}}),
    room('main','主卧','bedroom',[0,0,4.5,3.15],{walls:{0:'paint-sage'}}),
    room('second','次卧','bedroom',[4.5,0,7.6,3.15],{walls:{0:'paint-sky'}}),
    room('bath','浴室','bathroom',[7.6,0,10,3.15],{floor:'terrazzo',wall:'square-tiles'}),
    room('hall','玄关','hall',[4.5,3.15,10,4.45],{floor:'terrazzo',wall:'plaster-white'}),
    room('kitchen','餐厨','kitchen',[4.5,4.45,7.6,7],{floor:'terrazzo',wall:'plaster-white',walls:{2:'white-tiles'}}),
    room('office','书房','study',[7.6,4.45,10,7],{floor:'oak-herringbone',walls:{3:'paint-ink'}})
  ],[door('hall',1,.65,undefined,.43,.96),door('lounge',1,.65,'hall',0,1.06,'arch'),
    door('main',2,.79,'lounge'),door('second',2,2.4,'hall'),door('bath',2,1.45,'hall',.19,.86),
    door('office',0,1.32,'hall'),
    door('kitchen',3,1.58,'lounge',0,1.59,'arch'),win('lounge',2,2.54,2.7,.49,1.94),
    win('main',3,1.64,1.84),win('second',0,1.48,1.66),win('bath',1,.84,.97,1.59,.74),
    win('office',2,1.14,1.7,1,1.33)],'trim-black','concrete','patio',17.2,38,{kind:'none'})
  use('kitchen')
  fit('south',['mk-tall-fridge','mk-sink-80',{id:'prep',asset:'mk-drawers-60'},'mk-hob-60'],
    {from:'centre',upper:[null,'mk-wall-80','mk-wall-60','mk-cooker-hood']})
  top('block','mk-knife-block','prep',.21,.17)
  put('breakfast','ph-round-wooden-table-02',6.173,5.018)
  seats('breakfast',2,'mk-shell-chair')
  top('lemons','mk-fruit-bowl','breakfast')
  lamp(6.173,5.018,'mk-opal-pendant')
  use('lounge')
  wall('tv','mk-wall-tv-65','west',.413)
  wall('unit','mk-tv-unit','west',.413)
  top('bar','mk-soundbar','unit')
  top('books','mk-art-books','unit',.84)
  put('sofa','mk-three-sofa',3.144,5.49,-90)
  put('wool','mk-berber-rug',1.86,5.43)
  put('coffee','mk-marble-table',1.481,5.43,90)
  top('ceramic','mk-candle-tray','coffee')
  put('fig','dh-snake-plant',.48,3.745)
  wall('landscape','mk-estuary-print','north',.43)
  lamp(2.08,5.07,'mk-spot-track',90)
  use('main')
  wall('double','mk-double-bed','north',.389)
  put('sideA','mk-nightstand',.506,.353)
  put('sideB','mk-nightstand',2.992,.353)
  top('lampA','mk-ceramic-lamp','sideA')
  top('phone','mk-phone-charger','sideB')
  wall('lampB','mk-wall-reader','north',.67,1.22)
  wall('painting','mk-clay-print','north',.39,1.44)
  wall('closet','dh-wardrobe','east',.27)
  put('rug','mk-berber-rug',1.77,1.941,90)
  lamp(2.43,1.73)
  use('second')
  wall('bed','mk-single-bed','east',.222)
  wall('clothes','dh-wardrobe','south',.236)
  wall('reader','mk-wall-reader','east',.22)
  wall('waves','mk-tide-print','west',.66)
  put('basket','mk-blanket-basket',4.971,1.702)
  lamp(6.12,1.71,'dc-ceiling-bowl')
  use('bath')
  put('shower','mk-corner-shower',8.126,.562)
  wall('sink','mk-basin-vanity','east',.564)
  wall('mirrors','mk-mirror-cabinet','east',.564)
  wall('loo','mk-modern-toilet','north',.729)
  wall('roll','mk-toilet-roll','north',.58)
  put('mat','mk-bath-mat',8.85,1.646,90)
  lamp(8.8,1.45)
  use('office')
  wall('desk','mk-writing-desk','south',.451)
  top('monitor','mk-all-in-one','desk',.47,.19)
  top('keys','mk-mechanical-keyboard','desk',.47,.742)
  top('mouse','mk-mouse-mat','desk',.735,.70)
  top('task','mk-portable-lamp','desk',.12,.26)
  put('swivel','mk-task-chair',8.905,5.86)
  wall('library','mk-tall-bookcase','west',.69)
  wall('art','mk-estuary-print','east',.43)
  lamp(8.82,5.65,'mk-led-panel')
  use('hall')
  wall('shoes','mk-shoe-cabinet','south',.563)
  wall('keyshelf','mk-coat-hooks','south',.563)
  put('matAtEntry','mk-door-mat',9.404,3.81,90)
  lamp(7.21,3.8,'mk-spot-track')
  finish()
}
function dog(){
  begin('one-person-one-dog','一个人，一只狗',[
    room('read','阅读角','living',[0,3,4.25,6],{floor:'laminate-warm',wall:'plaster-warm',walls:{3:'paint-terracotta'}}),
    room('sleep','卧室','bedroom',[0,0,3.65,3],{floor:'laminate-warm',walls:{0:'paint-blush'}}),
    room('wash','洗浴','bathroom',[3.65,0,5.45,3],{floor:'checker',wall:'white-tiles'}),
    room('work','工作间','study',[5.45,0,7.5,3],{floor:'laminate-warm',walls:{1:'paint-sage'}}),
    room('eat','餐厨','kitchen',[4.25,3,7.5,6],{floor:'terrazzo',walls:{1:'square-tiles'}})
  ],[door('read',2,.791,undefined,.4,.95),door('read',1,1.43,'eat',0,1.19,'arch'),
    door('sleep',2,.731,'read'),door('wash',2,.61,'eat',.18,.836),door('work',2,1.39,'eat',.38,.85),
    win('work',0,1.02,1.43),win('wash',0,1.351,.581,1.63,.73),win('sleep',3,1.48,1.87,1.2,1.19),
    win('read',2,2.764,2.11,.52,1.84),win('eat',2,1.78,1.78),win('eat',1,1.68,1.46,1.34,1.01)],
    'trim-walnut','plaster-warm','grass',11.67,16,{kind:'flat',finish:'plaster-grey',overhang:.21})
  use('eat')
  fit('east',['mk-tall-fridge',{id:'chop',asset:'mk-drawers-60'},'mk-sink-80','mk-hob-60'],{from:'centre'})
  top('jars','mk-kitchen-jars','chop',.5,.24)
  put('table','ph-round-wooden-table-02',5.595,5.417)
  put('seat','mk-fork-chair',5.064,5.417,90)
  top('cup','dc-enamel-mug','table',.32,.26)
  top('pastry','ph-croissant','table',.647,.52)
  put('bowls','mk-pet-bowls',4.534,5.504,90)
  lamp(5.595,5.417,'mk-opal-pendant')
  use('read')
  wall('sofa','mk-loveseat','west',.58)
  put('mat','mk-jute-rug',1.626,4.5)
  put('dogBed','mk-dog-bed',1.86,5.411)
  put('tableLow','ph-side-table-01',1.873,3.79)
  top('tea','dc-teacup','tableLow')
  put('light','mk-reading-floor',.619,5.406,24)
  wall('print','mk-estuary-print','west',.58)
  wall('lead','mk-coat-hooks','north',.413)
  lamp(2.299,4.56,'dc-ceiling-bowl')
  use('work')
  wall('desk','mk-writing-desk','north',.482)
  top('laptop','mk-slim-laptop','desk')
  top('novel','dc-open-book','desk',.806,.64)
  top('penlight','mk-portable-lamp','desk',.16,.25)
  put('chair','mk-shell-chair',6.425,.926,180)
  put('rest','mk-dog-bed',6.98,2.121,90)
  wall('diary','mk-desk-pegboard','west',.68)
  lamp(6.502,1.59)
  use('sleep')
  wall('bed','mk-double-bed','north',.314)
  put('side','mk-nightstand',2.418,.368)
  top('lamp','mk-portable-lamp','side')
  wall('wardrobe','dh-wardrobe','east',.316)
  wall('coast','mk-tide-print','north',.314,1.38)
  lamp(1.85,1.77,'dc-ceiling-bowl')
  use('wash')
  put('shower','mk-corner-shower',4.179,.566)
  wall('wc','mk-modern-toilet','west',.302)
  wall('sink','mk-wall-basin','east',.502)
  wall('mirror','dh-round-mirror','east',.5)
  wall('roll','mk-toilet-roll','west',.44)
  lamp(4.557,1.5)
  finish()
}
build([studio,family,garden,modern,dog])
