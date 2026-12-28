// node kit/make.mjs [--check]   Writes the lists an agent reads before it fetches anything: items.json, houses.json, animals.json, engine.json
import {readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs'
import {normalize} from '../web/core/plan.js'
import {bed,seat} from '../web/core/resolve.js'
import {map} from '../web/core/people.js'
const root=new URL('../',import.meta.url),path=p=>new URL(p,root),json=p=>JSON.parse(readFileSync(path(p),'utf8')),size=p=>existsSync(path(p))?statSync(path(p)).size:0
const check=process.argv.includes('--check')
const catalogue=json('web/public/catalogue.json'),finishes=json('web/public/finishes.json').finishes,assets=new Map(catalogue.items.map(a=>[a.id,a]))
const free=a=>a.licence==='CC0' && !/^(dc|dh|fs)-/.test(a.id)

// For whom, in one sentence. Everything else is counted.
const FOR={
  loft:['喜歡看書、打電動，常有朋友來的一到兩個人','One or two people who read, play and have friends over'],
  'stone-court':['想要安靜、喜歡石頭和樹的兩個人','A quiet home for two who like stones and trees'],
  'pocket-court':['市區裡的小家庭，想在家裡種一棵樹','A small family in town that wants one tree at home'],
  'white-court':['一個人或一對，喜歡白牆和水','One person or a couple, white walls and water'],
  'three-wings':['三代同堂，或常回來的一大家子','Three generations, or a big family that comes back often'],
  machiya:['喜歡榻榻米和老房子的一到兩個人','One or two people fond of tatami and old houses'],
  townhouse:['一家四口，樓下可以停車或開店','A family of four, with room for a shop below'],
  'glass-pavilion':['想住在草地中間的一對','A couple who want to live in a meadow'],
  barn:['喜歡挑高、聚餐和鄉下的一家人','A family that likes height, long dinners and the country'],
  'stilt-house':['住在樹林或水邊的一到兩個人','One or two people by a wood or the water']}
const FOR_STYLE={loft:'工業、復古',machiya:'日式','stone-court':'日式、現代','pocket-court':'現代','white-court':'極簡','three-wings':'台灣鄉間',townhouse:'台灣街屋','glass-pavilion':'現代',barn:'鄉村','stilt-house':'木屋'}

const plans=new Map(readdirSync(path('web/plans/')).filter(f=>f.endsWith('.json') && f!=='houses.json').map(f=>[f.slice(0,-5),normalize(json('web/plans/'+f))]))
// What one can do with a thing, learned from the houses it stands in
const does=new Map(),offers=new Map()
for (const [id,plan] of plans) {
  const ways=map(plan,catalogue)
  offers.set(id,[...new Set(ways.activities.map(x=>x.what))])
  for (const i of plan.items) {const u=ways.uses(i.id);if (u && i.on==='floor' || u && ways.activities.some(x=>x.thing===i.id)) (does.get(i.asset)??does.set(i.asset,new Set()).get(i.asset)).add(u.what)}
}
const items=catalogue.items.map(a=>({id:a.id,zh:a.zh,en:a.en,category:a.category,rooms:a.rooms,styles:a.styles,size:a.size,mount:a.mount,
  ...(a.height!=null?{height:a.height}:{}),...(a.seats?{seats:a.seats}:{}),...(a.clear?{clear:a.clear}:{}),...(a.tops?{top:true}:{}),...(a.lamp?{lamp:true}:{}),
  ...(does.has(a.id)?{does:[...does.get(a.id)]}:seat(a)?{does:['rest']}:bed(a)?{does:['sleep']}:{}),
  licence:a.licence,...(free(a)?{}:{noncommercial:true}),kb:a.kb,...(a.kb_small?{kb_small:a.kb_small}:{}),glb:a.glb,...(a.glb_small?{glb_small:a.glb_small}:{}),...(a.glb_soft?{glb_soft:a.glb_soft}:{}),thumb:a.thumb,...(a.thumb_soft?{thumb_soft:a.thumb_soft}:{})}))

const surfaces=plan=>[...new Set([plan.trim,plan.outside?.ground,plan.outside?.wall,plan.roof?.finish,...plan.stairs.map(s=>s.finish),
  ...plan.rooms.flatMap(r=>[r.floor,r.wall,r.ceiling,...Object.values(r.walls??{})]),...plan.openings.flatMap(o=>[o.trim,o.panel?.finish]),...(plan.columns??[]).map(c=>c.finish)])].filter(id=>finishes.some(f=>f.id===id)).sort()
const houses=json('web/plans/houses.json').houses.map((h,i)=>{
  const plan=plans.get(h.id),used=[...new Set(plan.items.map(i=>i.asset))].sort(),dim=plan.rooms.flatMap(r=>r.poly),span=i=>Math.max(...dim.map(q=>q[i]))-Math.min(...dim.map(q=>q[i]))
  const pictures=readdirSync(path('kit/')).includes('pictures')?readdirSync(path('kit/pictures/')).filter(f=>f.startsWith(h.id+'-')).sort().map(f=>'kit/pictures/'+f):[]
  const film=['mp4','webm'].map(e=>'kit/films/'+h.id+'.'+e).find(p=>existsSync(path(p)))
  // n: the number in films/all-ten.mp4
  return {n:i+1,id:h.id,zh:h.zh,en:h.en,words:h.words,for:{zh:FOR[h.id][0],en:FOR[h.id][1]},style:FOR_STYLE[h.id],area_m2:h.area,ping:Math.round(h.area/3.3058),floors:h.floors,ground:[span(0),span(1)].map(n=>Math.round(n*10)/10),
    rooms:plan.rooms.filter(r=>!r.void).map(r=>({id:r.id,name:r.name,use:r.use,level:r.level,...(r.open?{open:true}:{})})),
    offers:offers.get(h.id),things:h.things,courtyard:h.courtyard,commercial:h.commercial,
    plan:'web/'+h.plan,draft:h.draft,picture:'web/'+h.picture,pictures,...(film?{film}:{}),
    items:used,finishes:surfaces(plan),kb:Math.round(used.reduce((s,id)=>s+(assets.get(id)?.kb??0),0)),noncommercial:used.filter(id=>assets.has(id) && !free(assets.get(id)))}
})
// The page itself, without any furniture
const engine=[]
const walk=dir=>{for (const e of readdirSync(path(dir),{withFileTypes:true})) {
  const p=dir+e.name
  if (e.isDirectory()) {if (!/^web\/(public|plans)\/$/.test(p+'/')) walk(p+'/')}
  else if (!/\.DS_Store|^web\/(api\.txt|connect\.txt)/.test(p)) engine.push(p)
}}
walk('web/')
engine.push('LICENSE','LICENSE-ASSETS.md','NOTICE')
const NAMES={orangecat:['橘貓','Orange cat'],blackcat:['黑貓','Black cat'],greycat:['灰白貓','Grey cat'],peachcat:['奶桃貓','Peach cat'],mainecoon:['緬因貓','Maine coon'],golden:['黃金獵犬','Golden retriever'],collie:['邊境牧羊犬','Border collie'],shiba:['柴犬','Shiba'],husky:['哈士奇','Husky'],sake:['唐狗','Tugou']}
const looks=json('web/public/people/kinds.json')
// colours: the parts one can dye, with the colour they have by nature
const animals=Object.entries(NAMES).map(([id,[zh,en]])=>({id,zh,en,film:'kit/films/animals/'+id+'.mp4',colours:Object.fromEntries(Object.entries(looks[id].colours).filter(([,c])=>c))}))
const out={
  'kit/animals.json':{version:1,film:'kit/films/eight-animals.mp4',animals},
  'kit/items.json':{version:1,base:'web/public/',count:items.length,items},
  'kit/houses.json':{version:1,houses},
  'kit/engine.json':{version:1,kb:Math.round(engine.reduce((s,p)=>s+size(p),0)/1024),files:engine.sort()}}
let stale=0
for (const [file,data] of Object.entries(out)) {
  const list=Object.keys(data).find(k=>Array.isArray(data[k])),text=JSON.stringify({...data,[list]:0}).slice(0,-3)+':[\n'+data[list].map(x=>JSON.stringify(x)).join(',\n')+'\n]}\n'
  JSON.parse(text)
  if (check) {if (!existsSync(path(file)) || readFileSync(path(file),'utf8')!==text) {console.log(file+' is out of date. Run node kit/make.mjs');stale++}}
  else {writeFileSync(path(file),text);console.log(file,Math.round(text.length/1024)+' KB',data[list].length)}
}
process.exitCode=stale?1:0
