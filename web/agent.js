import {attribution,creditText,cc0} from './core/credits.js'
import {creditPNG} from './png.js'
import {readBytes,readJSON} from './data.js'
import * as core from './core/index.js'
import {roomsToPhotograph} from './core/describe.js'
import {lampsAt} from './core/design/daylight.js'

const copy=structuredClone
const edits=['set','room','opening','stairs','add','move','remove','finish','light','switch','render','roof','run','around','split','join','loft']
const methods=['help','catalogue','finishes','get','describe','check','suggest','photos','houses',...edits,'do','preview','undo','redo','look','screenshot','save','export','bake','bakes','bake_status','show_bake']
const fold=s=>String(s??'').trim().toLowerCase()
const same=(a,b)=>fold(a)===fold(b)
const fail=(message,hint)=>{throw Object.assign(Error(message),{hint})}
const error=e=>({ok:false,error:(e?.path?e.path+' · ':'')+(e?.message??String(e)),hint:e?.hint??'See llms.txt or call help(). Call get() for current ids and positions.'})
const encoder=new TextEncoder()
function base64(bytes){
  let s=''
  for(let i=0;i<bytes.length;i+=16384) s+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(s)
}
const planLimit=4*1024**2
function transform(bytes,stream){
  return readBytes(new Blob([bytes]).stream().pipeThrough(stream),planLimit)
}
async function pack(p){
  const bytes=encoder.encode(JSON.stringify(p))
  if(bytes.length>planLimit) fail('Plan too large.','Export a JSON file.')
  const data=typeof CompressionStream==='undefined'?bytes:await transform(bytes,new CompressionStream('gzip'))
  return base64(data).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
async function unpack(s){
  if(s.length>Math.ceil(planLimit*4/3)) fail('Plan too large.')
  const bytes=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
  const data=bytes[0]===31?await transform(bytes,new DecompressionStream('gzip')):bytes
  return JSON.parse(new TextDecoder().decode(data))
}
function download(data,file,type){
  const blob=new Blob([data],{type}),url=URL.createObjectURL(blob)
  const link=globalThis.document?.createElement?.('a')
  if(link){
    link.href=url; link.download=file; link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000).unref?.()
  }
  return {file,url,bytes:blob.size}
}

// A single stored entry keeps the static-host path independent of vendor modules.
function zip(name,data){
  const path=encoder.encode(name),body=encoder.encode(data)
  let crc=-1
  for(const b of body){
    crc^=b
    for(let j=0;j<8;j++) crc=crc>>>1^(crc&1?0xedb88320:0)
  }
  const bytes=new Uint8Array(98+path.length*2+body.length),v=new DataView(bytes.buffer)
  let i=0
  function word(x){v.setUint16(i,x,true);i+=2}
  function long(x){v.setUint32(i,x,true);i+=4}
  function emit(a){bytes.set(a,i);i+=a.length}
  function header(){
    word(20);word(0);word(0);word(0);word(33);long(~crc);long(body.length);long(body.length);word(path.length);word(0)
  }
  long(0x04034b50); header();emit(path);emit(body)
  const offset=i
  long(0x02014b50);word(20);header();word(0);word(0);word(0);long(0);long(0);emit(path)
  const size=i-offset
  long(0x06054b50);word(0);word(0);word(1);word(1);long(size);long(offset);word(0)
  return bytes
}
async function request(path,body){
  const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const data=await readJSON(r,planLimit)
  if(!r.ok) throw Object.assign(Error(data.error??r.statusText),{status:r.status})
  return data
}
function command(c){
  if(Array.isArray(c)) return c
  if(typeof c!=='object'||!c) fail('Expected a command object.','Example: {"cmd":"check"}')
  const {cmd,op,method,action,args,...params}=c
  const name=cmd??op??method??action??Object.keys(c).find(k=>methods.includes(k))
  if(!methods.includes(name)) fail('Unknown command '+(name??JSON.stringify(c)),methods.join(', '))
  if(Array.isArray(args)) return [name,...args]
  const v=args??(cmd||op||method||action?params:c[name])
  if(['move','finish'].includes(name)){
    const {id,...rest}=v
    return [name,id??v.room,v.changes??v.patch??rest]
  }
  if(name==='switch') return [name,v.id,v.on??v.on_state]
  if(['remove','bake_status','show_bake'].includes(name)) return [name,v?.id??v]
  if(name==='export') return [name,v.format??v.type??v]
  if(name==='do') return [name,v.commands??v]
  if(name==='set') return [name,v.plan??v]
  return [name,v]
}
function lines(api,doc){
  const input=doc?.getElementById?.('agent-in'),out=doc?.getElementById?.('agent-out')
  if(!input||!out) return
  let last='',pending=Promise.resolve()
  function submit(){
    const text=input.value.trim()
    if(!text||last===text) return
    last=text
    pending=pending.then(async()=>{
      const answers=[]
      for(const line of text.split(/\r?\n/).filter(s=>s.trim())){
        try{
          const json=JSON.parse(line)
          const [name,...args]=Array.isArray(json)&&typeof json[0]!=='string'?['do',json]:command(json)
          if(!methods.includes(name)) fail('Unknown command '+name,methods.join(', '))
          answers.push(await api[name](...args))
        }catch(e){answers.push(error(e))}
      }
      out.value=out.textContent=answers.map(a=>JSON.stringify(a)).join('\n')
      if(input.value.trim()===text){input.value='';last=''}
    })
  }
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit()}})
  input.addEventListener('change',submit)
  input.addEventListener('input',()=>{if(input.value.endsWith('\n')) submit()})
}

function lookup(list,value,label){
  const exact=list.find(x=>x.id===value)
  if(exact) return exact
  const matches=list.filter(x=>[x.id,x.en,x.zh,x.name].some(s=>s&&same(s,value)))
  if(matches.length===1) return matches[0]
  const near=(matches.length?matches:list.filter(x=>[x.id,x.en,x.zh,x.name].some(s=>s&&fold(s).includes(fold(value))))).slice(0,6)
  fail((matches.length?'Ambiguous ':'Unknown ')+label+' "'+value+'".',
    (near.length?'Try '+near.map(x=>x.id).join(', ')+'. ':'')+'Use '+({asset:'catalogue({q:"..."})',finish:'finishes()',category:'catalogue()'}[label]??'get().plan')+' for ids.')
}
function numberFields(o){
  const r={...o}
  for(const k of ['yaw','width','height','sill','edge','at','gap','distance','u','v','dim','warm','hour','turn','fov','open','count','pitch','start','overhang','budget','people']){
    if(typeof r[k]==='string'&&r[k].trim()&&Number.isFinite(+r[k])) r[k]=+r[k]
  }
  if(Array.isArray(r.at)) r.at=r.at.map(Number)
  return r
}
const direction=x=>({left:'west',right:'east',back:'north',front:'south','左':'west','右':'east','北':'north','南':'south','东':'east','西':'west'}[fold(x)]??fold(x))
const boolean=v=>!['false','off','0','关','关闭','否'].includes(fold(v))
function follow(plan,old,next){
  const a=(next.yaw-old.yaw)*Math.PI/180
  for(const it of plan.items.filter(i=>i.on===old.id)){
    const prev=copy(it),dx=it.at[0]-old.at[0],dz=it.at[2]-old.at[2]
    it.at=[next.at[0]+dx*Math.cos(a)+dz*Math.sin(a),next.at[1]+it.at[1]-old.at[1],next.at[2]+dz*Math.cos(a)-dx*Math.sin(a)]
    it.yaw+=next.yaw-old.yaw;it.room=next.room
    follow(plan,prev,it)
  }
}

// The server owns live history. Intermediate downloads and rollbacks are never user edits.
const boundaries=new WeakMap()
export function setLiveHistory(api,active){boundaries.get(api)?.(active)}

export async function start(view,{catalogue,finishes,plan:initial}){
  const win=globalThis.window??globalThis,doc=win.document??globalThis.document
  const assets=catalogue.items??catalogue,materials=finishes?.finishes??finishes??[]
  const asset=id=>lookup(assets,id,'asset')
  const material=id=>lookup(materials,id,'finish').id
  let revision=1,plan=core.empty(),undo=[],redo=[],liveHistory=false,queue=Promise.resolve()
  const page=()=>new URL(win.location?.href??'http://localhost/')
  const problems=()=>core.check(plan,catalogue)
  const rights=()=>attribution(plan,assets,materials)
  const picture=async arg=>{
    const shot=await view.screenshot(numberFields(arg))
    const url=creditPNG(typeof shot==='string'?shot:shot.url??shot.dataURL,creditText(rights()))
    return {...(typeof shot==='object'?shot:{}),url,dataURL:url}
  }
  const formatRoom=r=>{
    const result={...r}
    for(const k of ['wall','floor','ceiling']) if(r[k]&&materials.length&&!['wall','floor','ceiling'].includes(r[k])) result[k]=material(r[k])
    if(r.walls&&materials.length) result.walls=Object.fromEntries(Object.entries(r.walls).map(([k,v])=>[k,material(v)]))
    return result
  }
  function read(input){
    const p=copy(typeof input==='string'?JSON.parse(input):input)
    if(!Array.isArray(p?.rooms)) fail('set() expects a plan with rooms.','Use set({rooms:[]}) for an empty plan.')
    delete p.force
    if(Array.isArray(p.rooms)) p.rooms=p.rooms.map(formatRoom)
    if(materials.length){
      for(const [o,key] of [[p,'trim'],[p.outside,'wall'],[p.roof,'finish'],...(p.openings??[]).map(o=>[o,'trim'])])
        if(o?.[key]&&materials.some(f=>same(f.id,o[key])||same(f.zh,o[key])||same(f.en,o[key]))) o[key]=material(o[key])
    }
    for(const i of p.items??[]){
      const a=asset(i.asset)
      i.asset=a.id
      i.on??=['wall','ceiling'].includes(a.mount)?a.mount:'floor'
      if(i.on_state!=null) i.on_state=boolean(i.on_state)
    }
    const result=core.normalize(p)
    for(const o of [...result.items,...result.openings]){
      const r=result.rooms.find(r=>r.id===o.room)??result.rooms.find(r=>same(r.name,o.room))
      if(r) o.room=r.id
    }
    return result
  }
  const lamp=i=>assets.find(a=>a.id===i.asset)?.lamp
  // A hand on a switch takes over from the clock: all lamps stay as they are seen now
  function byHand(p){
    if(p.light.lamps==='manual') return
    const now=lampsAt(p)
    for(const i of p.items) if(lamp(i)) i.on_state=(now[i.id]??1)>.05
    p.light.lamps='manual'
  }
  function edit(p,name,args){
    const [first,second]=args
    const room=id=>lookup(p.rooms,id,'room')
    const item=id=>lookup(p.items.map(t=>({...assets.find(a=>a.id===t.asset),...t})),id,'item')
    let id
    if(name==='set') return {plan:read(first)}
    const changes=numberFields(name==='move'||name==='finish'?second:first)
    const force=changes.force===true
    delete changes.force
    if(['split','join','loft'].includes(name)){
      const result=core[name](p,changes,catalogue)
      if(!result.plan) fail(result.error,result.hint)
      return result
    }
    if(name==='run'||name==='around'){
      const req={...changes,force}
      if(name==='run'){
        req.room=room(req.room??p.rooms[0]?.id).id
        req.against=direction(req.against)
        for(const key of ['assets','upper']) if(req[key]) req[key]=req[key].map(v=>!v?null:
          typeof v==='string'?asset(v).id:{...v,asset:asset(v.asset).id})
      }else{
        req.around=item(req.around).id
        req.asset=asset(req.asset).id
      }
      const result=core[name](p,catalogue,req)
      if(result.reason) fail(result.reason,'No objects added. Inspect the wall or table dimensions in get() and catalogue().')
      p.items.push(...result.items)
      return {plan:core.normalize(p),ids:result.items.map(t=>t.id)}
    }else if(name==='roof'){
      if(changes.finish&&materials.length) changes.finish=material(changes.finish)
      p.roof={...p.roof,...changes}
    }else if(name==='room'||name==='opening'||name==='stairs'){
      const key=name==='room'?'rooms':name==='opening'?'openings':'stairs'
      if(name==='opening'){
        const r=room(changes.room??p.rooms[0]?.id)
        changes.room=r.id
        if(changes.trim&&materials.length) changes.trim=material(changes.trim)
        if(changes.to) changes.to=room(changes.to).id
        if(typeof changes.edge==='string'){
          const directionName=direction(changes.edge)
          const axis=['north','south'].includes(directionName)?1:0
          const group=r.poly.map((q,i)=>({q,i})).filter(({q,i})=>q[axis]===r.poly[(i+1)%r.poly.length][axis])
          if(!['north','south','west','east'].includes(directionName)) fail('Unknown wall '+changes.edge,'Use north, south, east, west or an edge number.')
          group.sort((a,b)=>(a.q[axis]-b.q[axis])*(['north','west'].includes(directionName)?1:-1))
          changes.edge=group[0]?.i
        }
      }
      const bare=changes.lights===false
      if(name==='room') delete changes.lights
      p[key].push(name==='room'?formatRoom(changes):changes)
      p=core.normalize(p);id=p[key].at(-1).id
      // A room comes with its light, as a flat does. Another ceiling lamp takes its place.
      if(name==='room'&&!bare) p.items.push(...core.fitLights(p,catalogue,id).map(i=>({...i,fitted:true})))
    }else if(name==='light'){
      for(const k of ['hour','turn','lat','month','cycle']) if(changes[k]!=null) p.light[k]=changes[k]
      if(changes.lamps!=null){
        if(!['auto','manual'].includes(changes.lamps)) fail('light.lamps is "auto" or "manual"')
        p.light.lamps=changes.lamps
        if(changes.lamps==='auto'){
          for(const i of p.items) if(lamp(i)) i.on_state=true
        }
      }
      // For one lamp or a room of them: {item|room|all, on, dim .05..1, warm 2200..6500, fit}. null gives dim and warm back.
      if(['room','item','on','dim','warm','fit'].some(k=>changes[k]!=null)||changes.dim===null||changes.warm===null){
        const only=changes.item!=null&&item(changes.item).id, rooms=changes.room==null||changes.room==='all'?p.rooms:[room(changes.room)]
        if(changes.fit) for(const r of rooms) p.items.push(...core.fitLights(p,catalogue,r.id))
        const chosen=p.items.filter(i=>lamp(i)&&(only?i.id===only:rooms.some(r=>r.id===i.room)))
        if(!chosen.length) fail('No lamp there.','Add one: light({room:"'+(rooms[0]?.id??'')+'",fit:true})')
        if(changes.on!=null) byHand(p)
        for(const i of chosen){
          if(changes.on!=null) i.on_state=boolean(changes.on)
          for(const k of ['dim','warm']) if(changes[k]===null) delete i[k];else if(changes[k]!=null) i[k]=+changes[k]
        }
        id=only||rooms[0]?.id
      }
    }else if(name==='render'){
      // How it is drawn: the house, a room's things or one thing. null gives a thing back to the house.
      const as=changes.as??null
      if(changes.item!=null){
        id=item(changes.item).id
        const t=p.items.find(i=>i.id===id)
        if(as) t.render=as;else delete t.render
      }else if(changes.room!=null){
        id=room(changes.room).id
        for(const t of p.items) if(t.room===id) if(as) t.render=as;else delete t.render
      }else{
        if(as&&as!=='toon') p.render=as;else delete p.render
        for(const t of p.items) delete t.render
      }
    }else if(name==='finish'){
      const r=room(first);id=r.id
      for(const [k,v] of Object.entries(formatRoom(changes))) if(['floor','wall','ceiling','walls'].includes(k)) r[k]=v
    }else if(name==='switch'){
      id=item(first).id
      const t=p.items.find(i=>i.id===id)
      if(lamp(t)) byHand(p)
      t.on_state=second===undefined?!t.on_state:boolean(second)
    }else if(name==='remove'){
      const all=[...p.items,...p.rooms,...p.stairs,...p.openings]
      id=all.find(t=>t.id===first)?.id??p.rooms.find(t=>same(t.name,first))?.id??item(first).id
      const gone=new Set([id])
      for(const key of gone) for(const t of p.items) if(t.room===key||t.on===key&&!['floor','wall','ceiling'].includes(key)) gone.add(t.id)
      p.items=p.items.filter(t=>!gone.has(t.id))
      p.openings=p.openings.filter(t=>![t.id,t.room,t.to].includes(id))
      p.stairs=p.stairs.filter(t=>t.id!==id)
      p.rooms=p.rooms.filter(t=>t.id!==id)
      if(p.points) p.points=p.points.filter(t=>t.room!==id)
    }else if(name==='add'||name==='move'){
      const current=name==='move'?item(first).id:null
      const old=p.items.find(i=>i.id===current)
      const a=asset(changes.asset??old?.asset)
      const req={...changes,asset:a.id}
      if(req.against!=null) req.against=direction(req.against)
      if(typeof req.along==='string') req.along=fold(req.along)
      for(const k of ['beside','facing','on']) if(req[k]&&!['wall','floor','ceiling'].includes(req[k])) req[k]=item(req[k]).id
      const ref=p.items.find(t=>t.id===(req.beside??req.facing??req.on))
      const outside=(req.room??ref?.room??old?.room)==='outside'
      req.room=outside?'outside':room(req.room??ref?.room??old?.room??p.rooms[0]?.id).id
      if(outside&&!req.at&&!old) fail('Outside needs at:[x,z].','The ground reaches a few metres around the house. Look at describe() for its size.')
      const auto=!outside&&!req.at&&(!old||['against','centre','center','beside','facing','hang','u','v','on'].some(k=>req[k]!=null))
      let pose
      if(auto){
        const omit=new Set(old?[old.id]:[])
        for(const key of omit) for(const t of p.items) if(t.on===key) omit.add(t.id)
        pose=core.place({...p,items:p.items.filter(t=>!omit.has(t.id))},catalogue,req)
        if(!pose.at) fail(pose.reason,'Check size and mount with catalogue(), or supply at:[x,y,z] to inspect exact problems.')
      }else{
        const at=req.at??old?.at
        if(!Array.isArray(at)) fail('Expected at:[x,y,z].')
        const l=outside?null:p.levels.find(l=>l.id===room(req.room).level)
        pose={at:outside?[at[0],core.yard(p),at.at(-1)]:at.length===2?[at[0],l.y+(a.mount==='ceiling'?l.height:0),at[1]]:at,
          yaw:req.yaw??old?.yaw??0,on:req.on??old?.on??(['wall','ceiling'].includes(a.mount)?a.mount:'floor')}
      }
      const next={...old,...pose,asset:a.id,room:req.room}
      if(req.on_state!=null) next.on_state=boolean(req.on_state)
      for(const k of ['tint','render','dim','warm']) if(req[k]!=null) next[k]=req[k]
      if(old){
        if(next.on===old.id) fail('An item cannot support itself.')
        follow(p,old,next);Object.assign(old,next);delete old.fitted;id=old.id
      }else{
        if(req.id) next.id=req.id
        if(a.lamp&&a.mount==='ceiling') p.items=p.items.filter(i=>!(i.fitted&&i.by!=='human'&&i.room===next.room))
        p.items.push(next);p=core.normalize(p);id=p.items.at(-1).id
      }
    }else fail('do() only accepts plan edits.','Use '+edits.join(', ')+'. Run view and export commands separately.')
    return {plan:core.normalize(p),id}
  }
  async function apply(next){
    try{await view.apply(copy(next))}
    catch(e){await view.apply(copy(plan));throw e}
    plan=next
    revision++
  }
  async function run(name,args){
    const [arg={}]=args
    if(name==='do' && arg==='stats') return view.stats()
    if(name==='do' && arg==='quality') return view.quality(args[1])
    if(name==='do' && arg==='walls') return view.wallMode(args[1])
    if(name==='do' && arg==='clock') return view.hour(args[1])
    if(edits.includes(name)||name==='do'||name==='preview'){
      const batch=name==='do'||name==='preview'
      // Compare inside the same queue as the edit, even if another hand acted during review.
      const guard=args[1]
      if((name==='do'||name==='set')&&guard?.revision!=null&&(revision!==guard.revision||api.live!==guard.live))
        fail('House changed.','Ask again on the latest revision.')
      if(batch&&!Array.isArray(arg)) fail('do() expects an array.','Use do([{cmd:"light",hour:10}]).')
      let draft=copy(plan)
      const ids=[],extra={}
      let placement=false,unforced=false
      for(const [i,c] of (batch?arg:[[name,...args]]).entries()){
        try{
          const [op,...values]=command(c)
          if(['add','move','run','around','opening','stairs'].includes(op)){
            placement=true
            if(values[op==='move'?1:0]?.force!==true) unforced=true
          }
          const result=edit(draft,op,values)
          draft=result.plan
          if(op==='loft') Object.assign(extra,{room:result.room,stairs:result.stairs})
          if(result.id) ids.push(result.id)
          if(result.ids) ids.push(...result.ids)
        }catch(e){
          if(batch) e.message='Command '+(i+1)+' · '+e.message
          throw e
        }
      }
      let issues=core.check(draft,catalogue)
      // The light a room came with gives way to stairs, beams and whatever else is built later
      const struck=new Set(issues.filter(p=>p.level==='error').flatMap(p=>p.ids??[]))
      if(draft.items.some(i=>i.fitted&&i.by!=='human'&&struck.has(i.id))){
        draft.items=draft.items.filter(i=>!(i.fitted&&i.by!=='human'&&struck.has(i.id)))
        issues=core.check(draft,catalogue)
      }
      if(unforced||batch&&!placement){
        const problem=issues.find(p=>p.level==='error')
        if(problem){
          const hint=problem.fix?'Try '+JSON.stringify(problem.fix):'Check room connections, mount and clearances.'
          return {ok:false,error:problem.message.en,problems:issues,hint:'Nothing changed. '+hint+' Pass force:true on an explicit placement to keep an invalid draft.'}
        }
      }
      if(name==='preview') return {plan:draft}
      if(JSON.stringify(draft)===JSON.stringify(plan)) return {ids, id:ids.at(-1),problems:issues}
      const previous=plan
      await apply(draft)
      if(!liveHistory) undo.push(previous)
      if(undo.length>100) undo.shift()
      redo=[]
      return {...extra,id:ids.at(-1),ids,problems:issues}
    }
    if(name==='undo'||name==='redo'){
      const [from,to]=name==='undo'?[undo,redo]:[redo,undo]
      if(!from.length) fail('Nothing to '+name+'.','Use get() to inspect the current plan.')
      const previous=plan
      await apply(from.at(-1));from.pop();to.push(previous)
      return {problems:problems()}
    }
    if(name==='help') return {guide:new URL('llms.txt',page()).href,commands:['build','mend',...methods],
      example:{cmd:'room',id:'studio',poly:[[0,0],[6,0],[6,4],[0,4]]},units:'metres · x east, z south, y up · yaw degrees',...(loadError?{loadError}:{})}
    if(name==='get') return {plan}
    if(name==='check') return {problems:problems()}
    if(name==='photos'){
      const photos=[],restore=copy(view.shot??{view:'dollhouse'})
      const shots=[{name:'dollhouse',view:'dollhouse'},{name:'top',view:'top'},...roomsToPhotograph(plan,catalogue)]
      try{
        for(const {name,...camera} of shots){
          await view.look(camera)
          photos.push({name,url:(await picture(arg)).url})
        }
      }finally{await view.look(restore)}
      return {photos}
    }
    if(name==='suggest'){
      const req=numberFields(arg)
      req.room=lookup(plan.rooms,req.room??plan.rooms[0]?.id,'room').id
      const proposal=core.suggest(plan,catalogue,req)
      if(proposal.reason) fail(proposal.reason,'Run check() and give the room a use such as living, bedroom, kitchen or study.')
      return proposal
    }
    if(name==='houses'){
      const {houses}=await request(new URL('plans/houses.json',page()).href)
      return {houses,hint:'Open one with ?plan=plans/<id>.json or set(). Drafts: examples/houses/<id>.json in the repository.'}
    }
    if(name==='describe') return {text:core.describe(plan,catalogue)}
    if(name==='catalogue'){
      const q=typeof arg==='string'?{q:arg}:arg
      const category=catalogue.categories?.find(c=>[c.id,c.zh,c.en].some(s=>s&&same(s,q.category)))?.id??q.category
      const room=plan.rooms.find(r=>same(q.room,r.name)||r.id===q.room)?.use??q.room
      const rows=assets.filter(a=>{
        const text=fold([a.id,a.zh,a.en,a.category,...(a.tags??[])].join(' '))
        return fold(q.q).split(/\s+/).every(s=>text.includes(s))&&(!category||same(a.category,category))&&
          (!room||a.rooms?.some(r=>same(r,room)))&&(!q.mount||same(a.mount,q.mount))&&
          (!q.max||q.max.every((size,i)=>size==null||a.size[i]<=+size))&&
          (!q.source||same(a.source,q.source))&&(!q.licence||(same(q.licence,'CC0')?cc0(a):same(a.licence,q.licence)))
      })
      return {items:rows.slice(0,Math.max(0,Number(q.limit??rows.length))),total:rows.length,categories:catalogue.categories??[]}
    }
    if(name==='finishes') return {finishes:materials.filter(f=>!arg.for||f.for?.includes(arg.for))}
    if(name==='look'){
      const v=typeof arg==='string'?{view:arg}:copy(arg)
      if(v.view==null) v.view='dollhouse'
      if(typeof v.view==='string'&&!['dollhouse','top','front','exterior','walk'].includes(v.view)) v.view=lookup(plan.rooms,v.view,'room').id
      if(v.level) v.level=lookup(plan.levels,v.level,'level').id
      if(typeof v.view==='object') v.view={...numberFields(v.view),eye:v.view.eye.map(Number)}
      await view.look(v)
      return v
    }
    if(name==='screenshot'){
      return picture(arg)
    }
    if(name==='save'){
      const url=page(),info=rights()
      url.search='';url.username=url.password='';url.hash='p='+await pack({...plan,...info})
      return {url:url.href,...info}
    }
    if(name==='export'){
      const info=rights()
      if(arg==='plan') return {...download(JSON.stringify({...plan,...info},null,2),'plan.json','application/json'),plan,...info}
      if(arg==='glb') return {...download(await view.exportGLB(),'house.glb','model/gltf-binary'),...info}
      fail('Unknown export format.','Use export("plan") or export("glb").')
    }
    if(name==='bake'){
      const {quality='draft',target='auto'}=arg
      if(!['draft','good','final'].includes(quality)||!['auto','5090','local'].includes(String(target)))
        fail('Invalid quality or target.','Choose draft, good or final and auto, 5090 or local.')
      const shell=core.shell(plan,finishes).map(part=>Object.fromEntries(Object.entries(part).map(([k,v])=>
        [k,ArrayBuffer.isView(v)?base64(new Uint8Array(v.buffer,v.byteOffset,v.byteLength)):v])))
      if(!shell.length) fail('The plan is empty.','Draw a room before baking.')
      const body={plan,shell,quality,target:String(target)}
      try{return await request('api/bake',body)}
      catch(e){
        if(e.status&&![404,405,501].includes(e.status)) throw e
        return {...download(zip('request.json',JSON.stringify({...body,...rights()})),'bake.zip','application/zip'),command:'python3 dh.py bake bake.zip'}
      }
    }
    if(name==='bakes'){
      const result=await request('api/bakes')
      return Array.isArray(result)?{bakes:result,jobs:result}:result
    }
    if(name==='bake_status') return request('api/bake/'+encodeURIComponent(arg))
    if(name==='show_bake'){
      const result=await view.showBake(arg===false?null:{id:arg})
      if(result===false) fail('Bake does not match this plan.','Restore the saved plan or run bake() again.')
      return {id:arg}
    }
  }
  const api=Object.fromEntries(methods.map(name=>[name,(...args)=>{
    const task=queue.then(async()=>{
      try{return JSON.parse(JSON.stringify({ok:true,...await run(name,args)}))}
      catch(e){return error(e)}
    })
    queue=task.then(()=>{})
    return task
  }]))
  // These go through set(), so that a shared house sees one change
  for(const name of ['build','mend']) api[name]=async(value={})=>{
    try{
      const sets=name==='build'?await request(new URL('public/sets.json',page()).href).catch(()=>[]):[]
      const made=name==='build'?core.arrange(value,{catalogue:assets,sets}):core.mend(plan,{catalogue:assets})
      if(made.error) fail(made.error,'Look at a draft in examples/houses/, or read "Write a draft" in llms.txt.')
      const result=await api.set(made.plan),{plan:_,problems:found,...rest}=made
      return result.ok?{...result,...JSON.parse(JSON.stringify(rest)),problems:found}:result
    }catch(e){return error(e)}
  }
  boundaries.set(api,active=>{liveHistory=active;undo=[];redo=[]})
  let loadError
  const url=page(),source=url.searchParams.get('plan')
  try{
    if(url.hash.startsWith('#p=')) plan=read(await unpack(url.hash.slice(3)))
    else if(source) plan=read(await request(new URL(source,url).href))
    else if(initial) plan=read(initial)
    else if(win.location?.href&&doc?.baseURI&&assets.length&&url.protocol.startsWith('http')&&!url.searchParams.has('empty'))
      plan=read(await request('plans/studio.json'))
  }catch(e){loadError=error(e)}
  Object.defineProperty(api,'revision',{get:()=>revision})
  win.house=api
  view.onEdit?.((value,...args)=>{
    if(typeof value==='string'&&methods.includes(value)) return api[value](...args)
    if(Array.isArray(value)) return api.do(value)
    if(value?.cmd||value?.op) return api.do([value])
    return api.set(value?.plan??value)
  })
  await view.apply(copy(plan))
  if (typeof location!=='undefined' && doc?.documentElement) {
    const {connect}=await import('./live.js')
    await connect(api)
  }
  lines(api,doc)
  if(doc?.documentElement?.dataset) doc.documentElement.dataset.ready='true'
  return api
}
