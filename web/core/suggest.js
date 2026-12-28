import {cc0} from './credits.js'
import {normalize} from './plan.js'
import {check} from './check.js'
import {place} from './place.js'
import {labels,seat,table,bed,chair} from './resolve.js'
import {around,run} from './groups.js'
import {layout} from './layout.js'
import {area,dot,front,inside,add as offset,xyz} from './math.js'

const taste={
  modern:/modern|slim|white|steel|black|contemporary|panel|^mk-/,
  vintage:/vintage|antique|classic|carved|painted|victorian|old|retro|^dc-/,
  warm:/wood|oak|walnut|cream|bouclé|linen|rattan|brass|wool|ceramic|paper|cane/,
  any:/$^/
}
const storage=a=>a.category==='storage'&&/shelf|drawer|wardrobe|bookcase|sideboard|cabinet|dresser/.test(labels(a))
export function suggest(input,catalogue,{room,style='any',people=1,budget,licence}={}){
  const p=normalize(input),r=p.rooms.find(r=>r.id===room)
  if(!r||r.void) return {reason:'Choose a furnished level and a room with a floor.'}
  if(!Object.hasOwn(taste,style)) return {reason:'Style must be modern, warm, vintage or any.'}
  const size=Math.abs(area(r.poly))
  const limit=Number(budget??Math.max(4,Math.min(13,Math.ceil(size/2.5)+3)))
  if(!Number.isInteger(limit)||limit<1||!Number.isInteger(+people)||people<1) return {reason:'Use positive whole numbers for people and budget (maximum new items).'}
  const issue=check(p,catalogue,{strict:true}).find(q=>q.level==='error')
  if(issue) return {reason:issue.message.en+' Resolve this before requesting furniture.'}
  const lib=catalogue.items??catalogue,byId=new Map(lib.map(a=>[a.id,a]))
  const allowed=a=>licence!=='CC0'||cc0(a)
  const op=layout(p).walls.filter(w=>!w.rail&&w.sides.some(s=>s.room===r)).sort((a,b)=>{
    const clear=w=>w.length-w.cuts.reduce((n,c)=>n+c.o.width,0)
    return clear(b)-clear(a)
  })
  const edges=[...new Set(op.map(w=>w.sides.find(s=>s.room===r).edge))]
  const use=r.open?'outdoor':r.use
  const commands=[],available=()=>limit-commands.length
  const existing=fn=>p.items.find(it=>it.room===room&&fn(byId.get(it.asset)))
  const order=(test,mount,wanted)=>{
    const score=a=>{
      const text=labels(a)
      return (a.rooms?.includes(use)?2:0)+(taste[style].test(text)?3:0)
        -Math.abs(a.size[0]-wanted)*2-Math.max(0,a.size[2]-1.1)*.5
    }
    return lib.filter(a=>allowed(a)&&a.mount===mount&&test(a)&&a.size[1]<3).sort((a,b)=>score(b)-score(a))
  }
  function accept(items){
    if(!items?.length||items.length>available()||items.some(i=>!allowed(byId.get(i.asset)))) return
    const next={...p,items:p.items.concat(items)}
    if(check(next,catalogue,{strict:true}).some(q=>q.level==='error'||q.code==='front'&&items.some(it=>q.ids.includes(it.id)))) return
    p.items=next.items
    commands.push(...items.map(it=>({cmd:'add',...it})))
    return items[0]
  }
  let serial=1
  function add(test,mount,wanted,requests){
    if(!available()) return
    const candidates=order(test,mount,wanted).slice(0,5)
    for(const a of candidates) for(const req of requests){
      if(req.against!=null&&!op.some(w=>w.sides.some(s=>s.room===r&&s.edge===req.against)&&w.length>a.size[0])) continue
      const pose=req.at?req:place(p,catalogue,{...req,asset:a.id,room})
      if(!pose.at) continue
      let id
      do{id=room+'-'+(a.category??'item')+'-'+serial++}while(p.items.some(t=>t.id===id))
      const item=accept([{id,room,asset:a.id,...pose}])
      if(item) return item
    }
  }
  const against=(along=.5)=>edges.map(against=>({against,along}))
  const wall=(re,along=.5,order=against(along))=>add(a=>!a.lamp&&re.test(labels(a)),'wall',.65,order)
  const surface=(support,re,u=.5,v=.5)=>support&&add(a=>re.test(labels(a)),'surface',.24,[{on:support.id,u,v}])
  const floor=(fn,w,along=.5)=>add(fn,'floor',w,against(along))
  const light=()=>{
    if(existing(a=>a.lamp&&(a.mount==='ceiling'||r.open))) return
    if(r.open){
      const y=p.levels.find(l=>l.id===r.level).y,spots=[]
      for(const q of r.poly) for(const x of [-.34,.34]) for(const z of [-.34,.34]){
        const point=offset(q,[x,z])
        if(inside(point,r.poly)) spots.push({at:xyz(point,y),yaw:0,on:'floor'})
      }
      if(add(a=>a.lamp&&a.rooms?.includes('outdoor'),'floor',.22,spots)) return
    }
    if(!r.open) add(a=>a.lamp&&a.size[1]<=p.levels.find(l=>l.id===r.level).height-2,'ceiling',.48,[{hang:true}])
    if(!existing(a=>a.lamp)) add(a=>a.lamp,'wall',.25,against(.28))
    if(!existing(a=>a.lamp)) floor(a=>a.lamp,.35,.12)
  }
  const store=()=>existing(storage)??floor(a=>storage(a)&&a.rooms?.includes(use==='studio'?'bedroom':use)&&
    (use!=='bedroom'||/drawer|wardrobe|dresser/.test(labels(a))),Math.min(size/15,1.35),.86)??floor(storage,1,.86)
  const desk=()=>{
    const d=existing(a=>table(a)&&/desk/.test(labels(a)))??floor(a=>table(a)&&/desk/.test(labels(a))&&a.size[1]<.85&&a.size[2]<1,1.35)
    if(!d) return
    add(a=>chair(a)&&a.rooms?.includes('study')&&!/school|wing/.test(labels(a)),'floor',.52,[{beside:d.id,side:'front',gap:-.13,yaw:d.yaw+180}])
    if(!existing(a=>/laptop|all.in.one|home computer/.test(labels(a)))) surface(d,/laptop|all.in.one|home computer/)
    surface(d,/desk.lamp|work.lamp|clamp.lamp|banker.lamp/,.82,.32)
    surface(d,/mug|pencil/,.17,.72)
  }
  if(['bedroom','studio'].includes(use)){
    const main=existing(bed)??floor(a=>bed(a)&&a.size[2]>1.72&&!/cot|junior/.test(labels(a))&&(people<2||a.size[0]>1.4),people>1?1.75:1.12)
    light()
    if(main){
      for(const side of people>1?['left','right']:['right']){
        const stand=add(a=>/nightstand|side.table/.test(labels(a)),'floor',.48,[{beside:main.id,side,gap:.06,align:'back'}])
        surface(stand,/lamp/)
      }
    }
    store()
    if(use==='studio') desk()
    wall(/picture|print/)
    if(main&&size>10&&!existing(a=>a.mount==='rug')){
      const at=xyz(offset([main.at[0],main.at[2]],front(main.yaw),.82),main.at[1])
      add(a=>!/(bath|play|door)/.test(labels(a)),'rug',1.55,[{at,yaw:main.yaw+90,on:'floor'}])
    }
  }else if(['study','office'].includes(use)){
    desk();light();store();wall(/print|clock|picture/)
  }else if(use==='dining'){
    const main=existing(table)??add(a=>table(a)&&a.rooms?.includes('dining')&&a.size[1]>.68&&a.size[1]<.9,'floor',people>4?1.85:1.18,[{centre:true}])
    light()
    if(main){
      const options=order(a=>chair(a)&&!/(counter|bar.stool|children)/.test(labels(a))&&a.rooms?.includes('dining'),'floor',.46)
      for(const a of options.slice(0,3)){
        const count=Math.min(+people,available())
        if(!count||accept(around(p,catalogue,{asset:a.id,around:main.id,count}).items)) break
      }
      surface(main,/jug|vase|bowl/)
    }
    store()
  }else if(use==='kitchen'){
    const roles=[/sink/,/hob|cooker|stove|range/,/fridge|refrigerator/]
    if(!existing(a=>roles.some(re=>re.test(labels(a))))){
      for(const edge of edges){
        const row=['mk-tall-fridge','mk-sink-80','mk-drawers-60','mk-hob-60']
        const upper=[null,'mk-wall-80','mk-wall-60','mk-cooker-hood']
        if(available()<5||!row.every(id=>byId.has(id))) break
        for(const top of [upper,[]]){
          if(available()<=row.length+top.filter(Boolean).length) continue
          const fitted=run(p,catalogue,{room,assets:row,from:'centre',against:edge,upper:top})
          if(accept(fitted.items)) break
        }
        if(existing(a=>/sink/.test(labels(a)))) break
      }
    }
    const assets=roles.filter(re=>!existing(a=>re.test(labels(a)))).map(re=>order(a=>re.test(labels(a)),'floor',.6)[0]?.id).filter(Boolean).slice(0,Math.max(1,limit-1))
    if(assets.length) for(const edge of edges) if(accept(run(p,catalogue,{room,assets,from:'centre',against:edge}).items)) break
    light()
    for(const re of roles) if(!existing(a=>re.test(labels(a)))) floor(a=>re.test(labels(a)),.65,.22)
    if(!existing(a=>a.mount==='wall'&&a.category==='kitchen')) wall(/kitchen.shelf|wall.cabinet|cupboard/,.2)
    const counter=existing(a=>a.tops?.length&&!/fridge|cooker|stove|oven|hob/.test(labels(a)))
    surface(counter,/kettle|cutting.board|jars|herbs/)
  }else if(use==='bathroom'){
    floor(a=>/toilet/.test(labels(a)),.55,.24)
    light()
    const basin=wall(/wash.basin|wall.sink|wall.basin/,.76)??floor(a=>/vanity|basin/.test(labels(a)),.7,.76)
    if(basin){
      const edge=op.find(w=>w.sides.some(s=>s.room===r&&dot(s.normal,front(basin.yaw))>.99))
      if(edge) wall(/mirror/,.76,[{against:edge.sides.find(s=>s.room===r).edge,along:.76,height:1.18}])
    }
    floor(a=>/shower|bathtub/.test(labels(a)),.8,.9)
    wall(/towel.rail|bathrobe/)
  }else if(use==='outdoor'){
    add(a=>a.rooms?.includes('outdoor')&&seat(a),'floor',1.3,[{centre:true}])
    light()
    add(a=>a.category==='plant'&&a.rooms?.includes('outdoor'),'floor',.7,[{centre:true}])
  }else if(use==='hall'){
    light();store();wall(/mirror|coat.hooks/)
    floor(a=>/umbrella|shoes/.test(labels(a)),.3,.05)
  }else{
    const main=existing(seat)??floor(a=>seat(a)&&!bed(a)&&a.rooms?.includes('living')&&!/sofa.bed/.test(labels(a))&&(size<10||a.seats>=2),
      Math.min(Math.sqrt(size)*.5,people>2?2.3:1.85))
    light()
    if(main){
      const opposite=op.find(w=>w.sides.some(s=>s.room===r&&dot(s.normal,front(main.yaw))<-.99))
      if(opposite&&!opposite.cuts.length) wall(/wall.tv|wall.television/,.5,[{against:opposite.sides.find(s=>s.room===r).edge}])
      const low=add(a=>table(a)&&a.size[1]<.57&&a.size[2]<.85,'floor',1.05,[{beside:main.id,side:'front',gap:Math.max(.64,byId.get(main.asset).clear?.front??0)}])
      surface(low,/book|mug|teacup|vase/)
    }
    store()
    if(size>13) floor(a=>a.category==='plant'&&a.size[0]<.8,.5,.09)
    wall(/print|picture/)
  }
  if(!commands.length) return {reason:'No clear spot in '+room+' for a suitable product. Check usable wall lengths, doors and the room use.'}
  return {commands,problems:check(p,catalogue),style,people:+people,budget:limit}
}
