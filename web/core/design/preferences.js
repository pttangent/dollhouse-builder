import {limit,round,tags,normalizeBrief} from './brief.js'
import {area,bounds,nearby} from './rooms.js'

const axes=['openness','privacy','light','storage','guests','work','walking','cosiness','cooking']
const preferences={open:'openness',quiet:'privacy',sleep:'privacy',separate:'privacy',morning:'light',afternoon:'light',plants:'light',host:'guests',work:'work',desk:'work',game:'work',knees:'walking',wheel:'walking',read:'cosiness',tea:'cosiness',cook:'cooking',island:'cooking'}
const aliases={open:'openness',quiet:'privacy',daylight:'light',hosting:'guests',office:'work',distance:'walking',cozy:'cosiness',kitchen:'cooking'}
function interests(s){
  const list=tags(s).map(t=>preferences[t]).filter(Boolean)
  if(/storage|closets|收纳|收納/i.test(s)) list.push('storage')
  if(/sun|bright|daylight|采光|陽光|阳光/i.test(s)) list.push('light')
  if(/cosy|cozy|温馨|溫馨/i.test(s)) list.push('cosiness')
  if(/short walk|少走/i.test(s)) list.push('walking')
  return list
}
export function priorities(b){
  const people=b.who.filter(p=>!['dog','cat','baby','guest'].includes(p.kind))
  return people.map((p,j)=>{
    const who=p.name||p.id||p.kind+(j+1)
    const w=Object.fromEntries(axes.map(k=>[k,.18]))
    for(const s of [...p.notes,...b.wishes.filter(a=>!a.who||[who,p.id,p.name].includes(a.who)).map(a=>a.text)])
      for(const k of interests(s)) w[k]+=2
    for(const obj of [b.weights,p.weights,b.weights?.[who]]) for(const [k,v] of Object.entries(obj??{}))
      if(Number.isFinite(v)&&axes.includes(aliases[k]??k)) w[aliases[k]??k]=limit(v,0,20)
    return {who,weights:w}
  })
}
const clamp=n=>limit(n,0,1)
function envelope(p){
  return bounds({poly:p.rooms.filter(r=>!r.open&&!r.void).flatMap(r=>r.poly)})
}
export function features(p,measuredLight){
  const rooms=p.rooms.filter(r=>!r.open&&!r.void),size=rooms.reduce((a,r)=>a+area(r),0)||1
  const share=use=>rooms.filter(r=>r.use===use).reduce((s,r)=>s+area(r),0)/size
  const living=share('living'), cooking=share('kitchen'), privateArea=share('bedroom')+share('study')
  const doors=p.openings.filter(o=>o.to)
  const passage=doors.find(o=>[o.room,o.to].includes('kitchen')&&[o.room,o.to].includes('living'))
  const open=!cooking?1:!passage?0:passage.kind==='arch'?clamp(passage.width/2.6):passage.kind==='sliding'?.42:.05
  const closed=doors.filter(o=>o.kind!=='arch').length/(doors.length||1)
  const separated=doors.filter(o=>[o.room,o.to].includes('hall')&&o.kind!=='arch').length
  const windowArea=p.openings.filter(o=>!o.to&&['window','sliding','glass','french'].includes(o.kind)).reduce((s,o)=>s+o.width*o.height,0)
  const bed=rooms.find(r=>r.use==='bedroom'),bath=rooms.find(r=>r.use==='bathroom')
  const a=bed&&bounds(bed),t=bath&&bounds(bath)
  const distance=a&&t?Math.hypot(a.cx-t.cx,a.cz-t.cz)+(bed.level!==bath.level?5:0):3
  const wardrobes=p.items.filter(i=>['wardrobe','larder','bookcase','shoes','storage'].includes(i.role)).length
  const wall=rooms.reduce((n,r)=>n+r.poly.reduce((s,q,j)=>s+Math.hypot(q[0]-r.poly.at(j-1)[0],q[1]-r.poly.at(j-1)[1]),0),0)
  return {
    openness:clamp(open*.72+living*.68),
    privacy:clamp(.41*closed+.73*privateArea+.14*separated+.17*(1-open)),
    light:measuredLight??clamp(windowArea/size*3.8),
    storage:clamp(p.items.length?wardrobes/Math.max(3,size/17):wall/size*.64),
    guests:clamp(living*1.85+open*.22+share('dining')),
    work:clamp(share('study')*4+privateArea*.48+.09*closed),
    walking:clamp(1.18-distance/Math.sqrt(size)),cosiness:clamp(1.15-living*1.3-open*.28),
    cooking:clamp(cooking*3.7+.08*open)
  }
}
export function satisfaction(f,people){
  const scores=people.map(({who,weights})=>{
    const total=axes.reduce((n,k)=>n+weights[k],0)||1
    return {who,score:round(100*axes.reduce((n,k)=>n+weights[k]*f[k],0)/total),weights}
  })
  return {people:scores,least:Math.min(...scores.map(p=>p.score)),sum:scores.reduce((n,p)=>n+p.score,0)}
}
function identity(r){return r.id}
const unpack=x=>x?.plan??x
function signature(p){
  const box=envelope(p),rooms=p.rooms.filter(r=>!r.open&&!r.void),size=rooms.reduce((s,r)=>s+area(r),0)
  const edges=new Set(),doors=new Map(),zones=new Map()
  for(const [j,r] of rooms.entries()){
    const a=bounds(r)
    zones.set(identity(r),[(a.cx-box.x)/box.w,(a.cz-box.z)/box.d,area(r)/size,r.level])
    for(const t of rooms.slice(j+1)) if(nearby(r,t)) edges.add([identity(r),identity(t)].sort().join('/'))
  }
  for(const o of p.openings.filter(o=>o.to)) doors.set([o.room,o.to].sort().join('/'),o.kind==='arch'?(o.width>2?'open':'arch'):o.kind)
  return {edges,doors,zones}
}
export function distance(A,B){
  const a=signature(unpack(A)),b=signature(unpack(B))
  const keys=(x,y)=>new Set([...x.keys(),...y.keys()])
  const diff=(x,y,f)=>{const k=keys(x,y);return [...k].filter(f).length/(k.size||1)}
  const adj=diff(a.edges,b.edges,k=>!a.edges.has(k)||!b.edges.has(k))
  const doors=diff(a.doors,b.doors,k=>a.doors.get(k)!==b.doors.get(k))
  const ids=keys(a.zones,b.zones)
  let share=0
  for(const id of ids) share+=Math.abs((a.zones.get(id)?.[2]||0)-(b.zones.get(id)?.[2]||0))
  let pos=1
  // Compare all eight symmetries, so flipping or rotating the sheet earns nothing.
  for(let k=0;k<8;k++){
    let s=0
    for(const id of ids){
      const q=a.zones.get(id),t=b.zones.get(id)
      if(!q||!t||q[3]!==t[3]){s++;continue}
      const [x,z]=k&1?[t[1],t[0]]:t
      s+=clamp(2*Math.hypot((k&2?1-x:x)-q[0],(k&4?1-z:z)-q[1]))
    }
    pos=Math.min(pos,s/ids.size)
  }
  return round(.28*adj+.28*doors+.26*pos+.18*clamp(share*1.8))
}
export const diversity=distance
const labels={openness:['open space','开敞空间'],privacy:['privacy','私密性'],light:['daylight','自然光'],storage:['storage','收纳'],guests:['room for guests','待客空间'],work:['a quiet work area','工作空间'],walking:['a shorter walk to the bathroom','去浴室的近路'],cosiness:['smaller retreats','独处的小空间'],cooking:['kitchen space','厨房面积']}
export function compare(a,b){
  const A=features(unpack(a)),B=features(unpack(b))
  const differences=axes.map(key=>({key,a:round(A[key]),b:round(B[key]),delta:round(A[key]-B[key])})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
  const x=differences.find(v=>v.delta>.01),y=differences.find(v=>v.delta<-.01)
  const question=x&&y?{en:'Would you choose A for '+labels[x.key][0]+' or B for '+labels[y.key][0]+'?',
    zh:'你更喜欢甲的'+labels[x.key][1]+'，还是乙的'+labels[y.key][1]+'？'}:
    {en:'Which floor plan fits your day better, A or B?',zh:'甲和乙，哪个平面更适合你的日常生活？'}
  return {...question,question,differences:differences.filter(v=>Math.abs(v.delta)>.01).slice(0,3),distance:distance(a,b)}
}
export function learn(input,{liked,disliked,because='',who}){
  const b=typeof input==='string'?{needs:[input]}:structuredClone(input),A=features(unpack(liked)),B=features(unpack(disliked))
  if(b.keep?.length) b.base=structuredClone(unpack(liked))
  const reasons=interests(because),base=priorities(normalizeBrief(b))
  const target=who?b.who?.find(p=>p.name===who||p.id===who):b
  if(!target) throw Error('Unknown person '+who)
  target.weights={...target.weights}
  for(const k of axes){
    const w=base.find(p=>p.who===who)?.weights[k]??base[0].weights[k]
    target.weights[k]=round(limit(w+4*(A[k]-B[k])+(reasons.includes(k)?2:0),.03,20))
  }
  return b
}
export function conflicts(b){
  const p=priorities(b)
  const a=p.find(t=>t.weights.openness>t.weights.privacy+1)
  const c=p.find(t=>t.weights.privacy>t.weights.openness+1)
  if(!a||!c) return []
  return [{who:[a.who,c.who],en:a.who+' wants to share the room while '+c.who+' needs a door against noise.',
    zh:a.who+'想在一起活动，'+c.who+'需要关门隔音。',choices:[
      {en:'Give the quietest window to a separate study.',zh:'把最安静的窗边留给独立书房。'},
      {en:'Agree on quiet hours in the shared room.',zh:'约定共用房间的安静时段。'},
      {en:'Use a sliding partition and close it for calls.',zh:'用推拉隔断，通话时合上。'}]}]
}
