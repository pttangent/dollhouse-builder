// People who share one house. Pure rules: the page, the local server and the cloud run this same file.
import {footways} from './walk.js'
import {assetsOf,bed,labels,seat} from './resolve.js'
import {add,inside,right} from './math.js'

// Short legs. Faster than this and the feet would slide or whirr.
export const SPEED=.8
export const KINDS=['golden','collie','shiba','husky','sake','blackcat','orangecat','greycat','peachcat','mainecoon']
// What a person can choose. With auto the animal finds something by itself, and may also do the small things.
export const CHOICES=['auto','read','work','play','bath','exercise','sleep','out']
export const SMALL=['rest','eat','cook','coffee','music','water','dance','stars','window','fridge','mirror','stretch']
// Whoever does the same thing as somebody else ends up beside them.
export const ACTIVITIES=[...CHOICES.slice(1),...SMALL]
// How often one would think of it, and for how many seconds
const HABITS={read:[3,140],work:[1.5,120],play:[3,140],bath:[.7,90],exercise:[1.2,60],sleep:[.5,150],rest:[2.5,80],eat:[3,70],cook:[2,60],coffee:[2.2,48],music:[1.8,75],
  water:[2.5,30],dance:[1,45],stars:[1.5,50],window:[3,40],fridge:[1.5,12],mirror:[1.5,16],stretch:[2,16]}
const RISE=750, FETCH=1500
// What one can show with paws and face, and for how many seconds: whole rounds of the gesture. Alone, or to somebody.
export const EMOTES={greet:3.4,me:4.8,yay:4,banzai:4,excited:3.7,clap:4.2,pump:3.4,highfive:4,hug:3.4,hum:6.4,hum_smile:6.4,hum_wink:4,wink:3.4,laugh:4.3,proud:4,confused:2.6,think:6,oops:4.5,shy:4,please:3.4,
  come:3.9,look:4.8,bow:2.8,eat:6,full:4.8,sleepy:5.4,asleep:6,shocked:3.2,blank:4,sad:4,angry:3.7,frustrated:3.7,scared:3.4,dizzy:4.5}
// What an animal left to itself may show while it does something, and what it shows when it has company
const MOODS={read:['think','hum'],work:['think','confused','sleepy'],play:['yay','frustrated','excited'],rest:['hum_smile','sleepy'],eat:['full','hum'],cook:['proud'],music:['hum_smile','hum'],window:['look'],stars:['shocked'],mirror:['wink'],dance:['hum_wink']}
const COMPANY=['greet','laugh','clap','wink','highfive']
export const PARTS=['coat','pale','marks','eyes']
export const LIMITS={people:24,name:24,status:60,say:140,message:500,mail:60,said:20,errand:300,errands:12,invites:40,knocks:20,perMinute:20}
const DAY=86400000, COLOUR=/^#[0-9a-f]{6}$/i

export class Refused extends Error {
  constructor(code,message,status=400) {super(message);this.code=code;this.status=status}
}
const no=(code,message,status)=>{throw new Refused(code,message,status)}

// Written by strangers and shown to people and to their agents: no control or direction marks, no tags
export function words(value,max,what='text') {
  if (typeof value!=='string') no('text','Send '+what+' as text.')
  const s=value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff<>]/g,' ').replace(/\s+/g,' ').trim()
  if ([...s].length>max) no('too_long',`Keep ${what} within ${max} characters.`)
  return s
}
function colours(value,old={}) {
  if (value==null) return old
  if (typeof value!=='object' || Array.isArray(value)) no('colours','Send colours as {coat,pale,marks,eyes}.')
  const next={...old}
  for (const [part,c] of Object.entries(value)) {
    if (!PARTS.includes(part)) no('colours','Colour one of: '+PARTS.join(', ')+'.')
    if (c===null) delete next[part]
    else if (typeof c==='string' && COLOUR.test(c)) next[part]=c.toLowerCase()
    else no('colours','Use a colour such as #d9a05b, or null for the natural one.')
  }
  return next
}
const kind=k=>KINDS.includes(k)?k:no('kind','Choose one of: '+KINDS.join(', ')+'.')

// ---- where someone is, at any moment, the same on every screen
export function place(p,now) {
  const way=p.way
  if (!way || way.length<2) return {at:p.at,moving:false,there:true,face:p.look??p.face??0}
  // Still getting up
  if (now<p.since) return {at:way[0],moving:false,there:false,face:p.face??0}
  let left=(now-p.since)/1000*SPEED,fetched
  for (let i=1;i<way.length;i++) {
    const [a,b]=[way[i-1],way[i]],v=b.map((n,k)=>n-a[k]),d=Math.hypot(...v)
    const face=Math.hypot(v[0],v[2])>.001?Math.atan2(v[0],v[2]):p.face??0
    if (left<d && d>0) return {at:a.map((n,k)=>n+v[k]*left/d),moving:true,there:false,fetched,face}
    left-=d
    if (p.fetch?.i===i) {
      const wait=FETCH/1000*SPEED
      if (left<wait) return {at:b,moving:false,there:false,fetching:left/wait,face:p.fetch.face}
      left-=wait
      fetched=true
    }
    if (i===way.length-1) return {at:b,moving:false,there:true,fetched,face:p.look??face}
  }
}
function straighten(points) {
  const out=[]
  for (const q of points) {
    const [a,b]=out.slice(-2)
    if (b) {
      const u=b.map((n,k)=>n-a[k]),v=q.map((n,k)=>n-b[k]),c=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
      if (c<1e-6) out.pop()
    }
    out.push(q.map(n=>Math.round(n*1000)/1000))
  }
  return out
}

export function map(plan,catalogue) {
  const net=footways(plan,catalogue,'dog'),assets=assetsOf(catalogue)
  if (!net) no('no_floor','This house has no floor to stand on yet.')
  const {p,grids,path,xyzOf}=net,main=net.mainland(),home=p.rooms.filter(r=>!r.void)
  const bodies=net.ctx.bodies.filter(b=>home.some(r=>r.id===b.item.room))
  const label=(x,fallback)=>x?.name||fallback
  function free(level,at,reach,room,taken) {
    const g=grids.get(level)
    if (!g) return -1
    let best=Infinity,node=-1
    g.bounds(at,reach,reach,(k,x,z)=>{
      if (!g.cells[k] || !main(k+g.offset) || room && g.rooms[g.ids[k]-1]?.id!==room) return
      const q=g.pos(k),d=x*x+z*z+(g.tight[k]?.36:0)
      if (d<best && !taken.some(t=>t.level===level && Math.hypot(t.at[0]-q[0],t.at[2]-q[1])<.62)) {best=d;node=k+g.offset}
    })
    return node
  }
  const middle=r=>[0,1].map(i=>(Math.min(...r.poly.map(q=>q[i]))+Math.max(...r.poly.map(q=>q[i])))/2)
  const size=r=>Math.max(...r.poly.map(q=>Math.hypot(q[0]-middle(r)[0],q[1]-middle(r)[1])))
  const words=a=>labels(a),tall=b=>b.top-(p.levels.find(l=>l.id===home.find(r=>r.id===b.item.room).level).y)
  const tables=bodies.filter(b=>(b.asset.category==='table' || /desk|table|counter/.test(words(b.asset))) && b.asset.mount==='floor' && tall(b)>.55)
  const near2=(q,b,pad)=>{
    const v=[q[0]-b.center[0],q[1]-b.center[1]],r=right(b.f)
    return Math.abs(v[0]*r[0]+v[1]*r[1])<b.w/2+pad && Math.abs(v[0]*b.f[0]+v[1]*b.f[1])<b.d/2+pad
  }
  const idOf=b=>b.id??b.item.id
  const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]),levelOf=b=>home.find(r=>r.id===b.item.room).level
  const floorOf=level=>p.levels.find(l=>l.id===level).y
  const mm=q=>q.map(n=>Math.round(n*1000)/1000)
  // Places on a chair, a sofa or a bed. How high the cushion is, only the picture knows.
  // Short legs hang over the front edge. At a table the chair moves until the edge is just before the belly.
  function onto(b,kind) {
    const n=kind==='bed'?(b.w>1.25?2:1):Math.max(1,Math.min(b.asset.seats??1,Math.floor(b.w/.52))),r=right(b.f),level=levelOf(b),out=[]
    for (let i=0;i<n;i++) {
      const side=(i-(n-1)/2)*(kind==='bed'?b.w/2:Math.min(b.w/n,.66)),ahead=kind==='bed'?1.32-b.d/2:b.d/2-.17
      const q=add(add(b.center,r,side),b.f,ahead)
      let pull=0,table
      if (kind==='seat') for (let k=0;k<=.6 && !table;k+=.02) {
        table=tables.find(t=>t!==b && levelOf(t)===level && near2(add(q,b.f,k),t,0))
        if (table) pull=.3-k
      }
      const door=free(level,add(add(b.center,r,kind==='bed'?Math.sign(side||1)*(b.w/2+.3):side+(table?b.w/2+.2:0)),b.f,kind==='bed' || table?0:b.d/2+.35),1.5,undefined,[])
      if (door>=0) out.push({at:mm([q[0]-b.f[0]*pull,floorOf(level),q[1]-b.f[1]*pull]),level,face:Math.atan2(b.f[0],b.f[1]),kind,on:idOf(b),node:door,
        ...(table?{table:idOf(table),pull:Math.round(pull*1000)/1000}:{})})
    }
    return out
  }
  // Places on the floor round a thing, the best first
  function round(b,wish,kind,reach=.7) {
    const out=[],level=levelOf(b)
    for (const [side,ahead] of wish) {
      const node=free(level,add(add(b.center,right(b.f),side),b.f,b.d/2+ahead),reach,b.item.room,out)
      if (node<0) continue
      const s=xyzOf(node)
      out.push({at:mm(s.at),level,face:angle([s.at[0],s.at[2]],b.center),kind,node})
    }
    return out
  }
  const chairs=bodies.filter(b=>seat(b.asset) && b.asset.mount==='floor' && !/pet|dog|bath|shower|step|toilet/.test(words(b.asset)) && tall(b)<1.7)
  const sits=new Map(chairs.map(b=>[b,onto(b,'seat')]).filter(([,s])=>s.length))
  const find=(what,test,slots)=>bodies.filter(b=>test(b.asset,words(b.asset))).map(b=>({what,thing:b.id??b.item.id,centre:b.center,slots:slots(b)})).filter(x=>x.slots.length)
  const close=(b,s,gap)=>{const q=add(b.center,b.f,b.d/2+gap);return {...s,at:mm([q[0],s.at[1],q[1]]),face:Math.atan2(-b.f[0],-b.f[1])}}
  // Right before a small thing, as close as what it stands on allows. reach: how far ahead its front is then.
  function before(b) {
    let h=b
    while (h.item.on) {const next=bodies.find(o=>idOf(o)===h.item.on);if (!next || next===h) break;h=next}
    const level=levelOf(b),along=(o,n)=>Math.abs(o.f[0]*n[0]+o.f[1]*n[1])*o.d/2+Math.abs(right(o.f)[0]*n[0]+right(o.f)[1]*n[1])*o.w/2
    for (const n of [b.f,h.f,b.f.map(v=>-v),right(b.f),right(b.f).map(v=>-v)]) {
      const edge=(h.center[0]-b.center[0])*n[0]+(h.center[1]-b.center[1])*n[1]+along(h,n),q=add(b.center,n,edge+.34),node=free(level,q,.42,undefined,[])
      if (node<0) continue
      return [{at:mm([q[0],floorOf(level),q[1]]),level,face:Math.atan2(-n[0],-n[1]),kind:'stand',node,host:idOf(h),reach:Math.round((edge+.34-along(b,n))*1000)/1000}]
    }
    return []
  }
  // Whoever comes second stands beside the first
  const beside=(b,wish,kind,more)=>{
    const [one]=before(b)
    return one?[one,...round(b,wish,kind,.7).filter(s=>Math.hypot(s.at[0]-one.at[0],s.at[2]-one.at[2])>.6).map(s=>({...s,...more}))]:[]
  }
  const player=w=>/boombox|radio|turntable|record player|cassette|tape-recorder|smart-speaker/.test(w)
  // An open patch of floor with room for swinging arms
  function patch(r,taken=[]) {
    const [x,z]=middle(r),reach=size(r),spots=[]
    for (let i=-reach;i<=reach;i+=.35) for (let j=-reach;j<=reach;j+=.35) spots.push([x+i,z+j])
    spots.sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z))
    for (const at of spots) {
      const node=free(r.level,at,.2,r.id,taken)
      if (node<0) continue
      const q=xyzOf(node).at
      if ([0,1,2,3,4,5,6,7].every(k=>free(r.level,[q[0]+.55*Math.cos(k*Math.PI/4),q[2]+.55*Math.sin(k*Math.PI/4)],.12,r.id,[])>=0)) return {at:mm(q),level:r.level,face:0,node}
    }
  }
  // The way out: a door with nothing behind it, else one to a terrace, else a glass one
  function exit() {
    const low=Math.min(...home.map(r=>floorOf(r.level))),outside=id=>!home.some(r=>r.id===id)
    const doors=p.openings.filter(o=>/door|sliding|french/.test(o.kind) && home.some(r=>r.id===o.room && floorOf(r.level)===low) && (!o.to || outside(o.to)) && home.find(r=>r.id===o.room).use!=='outdoor')
      .sort((a,b)=>!!a.to-!!b.to || /sliding|french/.test(a.kind)-/sliding|french/.test(b.kind))
    for (const o of doors) {
      const r=home.find(r=>r.id===o.room),a=r.poly[o.edge],b=r.poly[(o.edge+1)%r.poly.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l]
      const mid=[a[0]+u[0]*o.at,a[1]+u[1]*o.at],m=middle(r)
      let n=[u[1],-u[0]]
      if ((m[0]-mid[0])*n[0]+(m[1]-mid[1])*n[1]>0) n=n.map(v=>-v)
      const node=free(r.level,add(mid,n,-.55),.7,r.id,[])
      if (node<0) continue
      // A shut door opens for them
      const y=floorOf(r.level),out=.75,at=mm([mid[0]+n[0]*out,y,mid[1]+n[1]*out])
      return {thing:o.id,centre:mid,slots:[{at,level:r.level,face:Math.atan2(...n),kind:'out',node,tail:[mm([mid[0]-n[0]*.4,y,mid[1]-n[1]*.4]),at]}]}
    }
    // Over the terrace and off into the garden, at the edge farthest from the house
    const indoors=home.filter(r=>r.use!=='outdoor'),core=indoors.length?indoors.map(middle).reduce((s,q)=>add(s,q,1/indoors.length),[0,0]):[0,0],edges=[]
    for (const r of home.filter(r=>r.use==='outdoor' && !/pool|water|pond/.test(r.id+' '+r.floor))) r.poly.forEach((a,i)=>{
      const b=r.poly[(i+1)%r.poly.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]
      for (const n of [[u[1],-u[0]],[-u[1],u[0]]]) if (!home.some(q=>inside(add(mid,n,.5),q.poly))) edges.push({r,mid,n,y:floorOf(r.level),far:Math.hypot(mid[0]-core[0],mid[1]-core[1])})
    })
    for (const {r,mid,n,y} of edges.sort((a,b)=>a.y-b.y || b.far-a.far)) {
      const node=free(r.level,add(mid,n,-.4),1.2,r.id,[])
      if (node<0) continue
      const at=mm([mid[0]+n[0]*1.3,y,mid[1]+n[1]*1.3])
      return {thing:'edge:'+r.id,centre:mid,slots:[{at,level:r.level,face:Math.atan2(...n),kind:'out',node,tail:[mm([mid[0]-n[0]*.1,y,mid[1]-n[1]*.1]),at]}]}
    }
  }
  // Along the tub, one at each end when it is long enough
  function tub(b) {
    const long=Math.max(b.w,b.d),u=b.w>b.d?right(b.f):b.f,level=levelOf(b),ends=long>1.5?[-1,1]:[-1]
    const node=[[0,b.d/2+.3],[0,-b.d/2-.3],[b.w/2+.3,0],[-b.w/2-.3,0]].map(([x,z])=>free(level,add(add(b.center,right(b.f),x),b.f,z),.5,b.item.room,[])).find(k=>k>=0)
    if (node===undefined) return []
    return ends.map(e=>{
      const q=add(b.center,u,e*(ends.length>1?Math.min(.34,long*.19):.06))
      return {at:mm([q[0],floorOf(level),q[1]]),level,face:Math.atan2(-e*u[0],-e*u[1]),kind:'tub',on:idOf(b),node}
    })
  }
  const two=[[-.34,1.15],[.34,1.15],[-1,1.35],[1,1.35]]
  const spotsFor=[
    ...find('play',(a,w)=>/\btv\b|television|arcade|-tv\b/.test(w) && !/cabinet|unit|stand|bench/.test(a.id),b=>/arcade/.test(b.asset.id)?round(b,[[-.3,.32],[.34,.36]],'stand',.6):round(b,two,'floor',.9)),
    ...[...sits].filter(([,s])=>!s[0].table).flatMap(([b,slots])=>['rest','read'].map(what=>({what,thing:b.id??b.item.id,centre:b.center,slots}))),
    ...tables.map(t=>({what:'eat',thing:t.id??t.item.id,centre:t.center,slots:[...sits].flatMap(([,s])=>s.filter(q=>q.table===idOf(t)))}))
      .map((x,i)=>x.slots.length>1?x:{...x,slots:[...x.slots,...round(tables[i],[[tables[i].w/2+.3,-tables[i].d/2],[-tables[i].w/2-.3,-tables[i].d/2],[0,.3]],'stand',.55)]}).filter(x=>x.slots.length),
    ...find('cook',(a,w)=>/stove|cooker|\bhob\b/.test(w) && a.mount==='floor' && !/barrel/.test(a.id),b=>round(b,[[0,.34],[-.62,.36],[.62,.36]],'stand',.6).map((s,i)=>i?{...s,help:true}:close(b,s,.34))),
    ...find('coffee',(a,w)=>/coffee-machine|espresso|pour-over|coffee maker/.test(w),b=>beside(b,[[-.64,.5],[.64,.5]],'stand',{help:true})).map(x=>({...x,machine:!/pour-over/.test(labels(bodies.find(b=>idOf(b)===x.thing).asset))}))
      .map(({machine,...x})=>({...x,slots:x.slots.map(s=>({...s,...(machine?{machine}:{})}))})),
    ...find('music',(a,w)=>player(w),b=>beside(b,[[-.66,.7],[.66,.7],[-.5,1.4],[.5,1.4]],'stand',{help:true})),
    ...find('sleep',(a,w)=>bed(a) && a.mount==='floor' && a.size[1]<1.7 && !/bunk|raised|garden|planter/.test(w),b=>onto(b,'bed')),
    ...find('water',a=>a.category==='plant' && a.mount==='floor' && a.size[1]<2.4,b=>round(b,[[0,.4],[.5,.2],[-.5,.2]],'stand',.8)),
    ...find('fridge',(a,w)=>/fridge|refrigerator/.test(w) && a.mount==='floor',b=>round(b,[[0,.32]],'stand',.6).map(s=>close(b,s,.4))),
    ...find('mirror',(a,w)=>/mirror/.test(w) && a.mount==='floor',b=>round(b,[[0,.55]],'stand',.6)),
    ...find('bath',(a,w)=>/bathtub|\bbath\b|\btub\b/.test(w) && a.mount==='floor' && a.size[1]>.4 && a.size[1]<1.1 && Math.max(a.size[0],a.size[2])>1.1,b=>tub(b)),
    ...find('bath',(a,w)=>/shower/.test(w) && a.size[1]>1.6,b=>round(b,[[0,.3]],'stand',.9).map(s=>({...s,at:mm([b.center[0],s.at[1],b.center[1]]),kind:'shower',face:Math.atan2(b.f[0],b.f[1]),on:idOf(b)}))),
    ...find('dance',(a,w)=>/boombox|radio|turntable|piano|hifi|record player|cassette/.test(w),b=>round(b,[[-.4,.95],[.4,.95],[-.4,1.6],[.4,1.6],[0,2.2]],'dance',1.1)),
    ...find('stars',(a,w)=>/telescope/.test(w),b=>round(b,[[.2,.1],[-.5,.2]],'stand',.8))
  ]
  // A shelf behind the sofa is no dining table while there is one with chairs
  const isDesk=x=>/desk/.test(words(tables.find(t=>idOf(t)===x.thing).asset)),sat=spotsFor.filter(x=>x.what==='eat' && x.slots.some(q=>q.kind==='seat'))
  const laid=new Set(sat.some(x=>!isDesk(x))?sat.filter(x=>!isDesk(x)):sat)
  if (laid.size) for (let i=spotsFor.length;i--;) if (spotsFor[i].what==='eat' && !laid.has(spotsFor[i])) spotsFor.splice(i,1)
  // Work where a computer stands, else at a desk, else at any table, else with a laptop on the knees
  const computer=/laptop|computer|\bpc\b|monitor/,busy=new Set(bodies.filter(b=>computer.test(words(b.asset))).map(b=>b.item.on))
  const desks=tables.map(t=>{
    const slots=[...sits].flatMap(([,s])=>s.filter(q=>q.table===idOf(t))),desk=/desk/.test(words(t.asset)),own=!busy.has(idOf(t))
    if (!slots.length && desk) slots.push(...round(t,[[0,.24]],'stand',.6).map(s=>({...s,table:idOf(t)})))
    return {what:'work',thing:idOf(t),centre:t.center,best:(busy.has(idOf(t))?2:0)+(desk?1:0),slots:slots.map(s=>({...s,...(own?{laptop:true}:{})}))}
  }).filter(x=>x.slots.length)
  const most=Math.max(0,...desks.map(x=>x.best))
  spotsFor.push(...desks.filter(x=>x.best===most || x.best>1))
  if (!desks.length) spotsFor.push(...spotsFor.filter(x=>x.what==='rest').map(x=>({...x,what:'work',loose:true,slots:x.slots.map(s=>({...s,laptop:true}))})))
  // No television: small consoles on the sofa. No music: somebody hums.
  const living=[...home].sort((a,b)=>(b.use==='living')-(a.use==='living') || size(b)-size(a))[0]
  if (!spotsFor.some(x=>x.what==='play')) spotsFor.push(...spotsFor.filter(x=>x.what==='rest' && x.slots.length>1).map(x=>({...x,what:'play',loose:true})))
  if (!spotsFor.some(x=>x.what==='dance')) {
    const room={id:'room:'+living.id,center:middle(living),f:[0,1],w:0,d:0,item:{room:living.id}}
    const slots=round(room,[[-.45,0],[.45,0],[0,.75],[0,-.75]],'dance',1.2)
    if (slots.length) spotsFor.push({what:'dance',thing:room.id,centre:room.center,slots})
  }
  if (!spotsFor.some(x=>x.what==='sleep')) spotsFor.push(...spotsFor.filter(x=>x.what==='rest').map(x=>({...x,what:'sleep',loose:true})))
  for (const r of [...home].sort((a,b)=>(b.use==='living')-(a.use==='living') || size(b)-size(a))) {
    const one=patch(r),other=one && (free(r.level,[one.at[0]+1.25,one.at[2]],.3,r.id,[])>=0?1:free(r.level,[one.at[0]-1.25,one.at[2]],.3,r.id,[])>=0?-1:0)
    if (!one) continue
    const slots=[one]
    if (other) {const node=free(r.level,[one.at[0]+1.25*other,one.at[2]],.3,r.id,[]);slots.push({...one,at:mm(xyzOf(node).at),node})}
    for (const what of ['exercise','stretch']) spotsFor.push({what,thing:'floor:'+r.id,centre:[one.at[0],one.at[2]],slots:slots.map(s=>({...s,kind:'mat'}))})
    break
  }
  for (const o of p.openings.filter(o=>/window/.test(o.kind) && (o.sill??0)<1.05)) {
    const r=home.find(r=>r.id===o.room)
    if (!r || r.use==='bath') continue
    const a=r.poly[o.edge],b=r.poly[(o.edge+1)%r.poly.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),mid=add(a,[(b[0]-a[0])/l,(b[1]-a[1])/l],o.at),node=free(r.level,mid,.75,r.id,[])
    if (node<0) continue
    const s=xyzOf(node)
    spotsFor.push({what:'window',thing:o.id,centre:mid,slots:[{at:mm(s.at),level:r.level,face:angle([s.at[0],s.at[2]],mid),kind:'stand',node}]})
  }
  const way_=exit()
  if (way_) spotsFor.push({what:'out',...way_})
  const shelves=bodies.filter(b=>/book/.test(words(b.asset)) && b.item && tall(b)>.5 && b.asset.mount==='floor').map(b=>({id:idOf(b),centre:b.center,level:levelOf(b),slots:round(b,[[0,.3],[-.4,.3],[.4,.3]],'stand',.6)})).filter(x=>x.slots.length)
  const FIRST=['sleep','bath','play','work','eat','cook','coffee','music','water','dance','stars','fridge','mirror','rest','read']
  return {
    activities:spotsFor,shelves,
    // The window or the way out at a point on a wall
    opening(at) {
      for (const x of spotsFor) {
        const o=(x.what==='window' || x.what==='out') && p.openings.find(o=>o.id===x.thing)
        if (!o) continue
        const y=at[1]-floorOf(home.find(r=>r.id===o.room).level),low=o.sill??0
        if (Math.hypot(at[0]-x.centre[0],at[2]-x.centre[1])<o.width/2+.08 && y>low-.1 && y<low+(o.height??2.1)+.15) return x.thing
      }
    },
    // What one can do with a thing somebody points at: the thing, or whatever it stands on
    uses(id) {
      for (let k=0;k<4 && id && id!=='floor';k++) {
        if (shelves.some(s=>s.id===id)) return {what:'read',shelf:id}
        const x=spotsFor.filter(x=>!x.loose && (x.thing===id || x.slots.some(s=>s.on===id))).sort((a,b)=>FIRST.indexOf(a.what)-FIRST.indexOf(b.what))[0]
        if (x) return {what:x.what,thing:x.thing,on:x.thing===id?undefined:id}
        id=p.items.find(i=>i.id===id)?.on
      }
    },
    stroll(level,at,turn) {
      for (let k=0;k<8;k++) {
        const a=(turn+k*.31)*Math.PI*2,node=free(level,[at[0]+1.5*Math.cos(a),at[2]+1.5*Math.sin(a)],.35,undefined,[])
        if (node>=0) return node
      }
      return -1
    },
    rooms:home.map(r=>({id:r.id,name:label(r,r.id),use:r.use,level:r.level})),
    things:bodies.map(b=>({id:b.id??b.item.id,name:label(assets.get(b.item.asset),b.item.asset),en:assets.get(b.item.asset)?.en,room:b.item.room})),
    node(level,at,taken=[]) {return free(level,at,1.2,undefined,taken)},
    room(id,taken=[]) {
      const r=home.find(r=>r.id===id || r.name===id)
      return r?free(r.level,middle(r),size(r)+.1,r.id,taken):-1
    },
    thing(id,taken=[]) {
      const b=bodies.find(b=>(b.id??b.item.id)===id)
      if (!b) return null
      const at=[0,1].map(i=>b.center[i]+b.f[i]*(b.d/2+.45)),{level}=home.find(r=>r.id===b.item.room),reach=Math.hypot(b.w,b.d)/2+1.2
      const node=free(level,at,reach,b.item.room,taken)
      return {node:node<0?free(level,at,reach,undefined,taken):node,centre:b.center}
    },
    beside(who,taken=[]) {return free(who.level,[who.at[0],who.at[2]],1.6,undefined,taken)},
    spot:xyzOf,
    way(from,to) {
      const list=path(from,to)
      return list && straighten([xyzOf(from).at,...list.flatMap((k,i)=>{
        const link=net.links.get(i?list[i-1]:from)
        return [...(link?.to===k?link.via:[]),xyzOf(k).at]
      })])
    },
    start(taken=[]) {
      for (const r of [...home].sort((a,b)=>(b.use==='living')-(a.use==='living') || size(b)-size(a))) {
        const k=free(r.level,middle(r),size(r)+.1,r.id,taken)
        if (k>=0) return k
      }
      return -1
    }
  }
}

// ---- the room itself
export function found({id,name,plan,now}) {
  return {v:1,id,name:words(name||'Home',60,'name')||'Home',plan,made:now,used:now,rev:1,door:'invited',next:1,
    people:{},invites:{},knocks:{},said:[],mail:[]}
}
export function looks(input={}) {
  const name=words(input.name??'',LIMITS.name,'your name')
  if (!name) no('name','What should others call you?')
  return {name,kind:kind(input.kind??KINDS[0]),colours:colours(input.colours)}
}
const spots=(room,now,except)=>Object.values(room.people).filter(p=>p.id!==except).map(p=>({at:p.doing?.at??p.way?.at(-1)??p.at,level:p.level}))

export function enter(room,ways,look,key,now,host=false) {
  if (Object.keys(room.people).length>=LIMITS.people) no('full','This house is full.',409)
  const id='p'+room.next++,node=ways.start(spots(room,now))
  if (node<0) no('no_floor','There is nowhere left to stand.',409)
  const at=ways.spot(node)
  room.people[id]={id,...look,status:'',at:at.at,level:at.level,face:0,key,mode:'auto',until:now+2500,joined:now,seen:now,...(host?{host:true}:{})}
  return room.people[id]
}

function rate(person,now) {
  person.acts=(person.acts??[]).filter(t=>now-t<60000)
  if (person.acts.length>=LIMITS.perMinute) no('slow_down','That is a lot at once. Try again in a minute.',429)
  person.acts.push(now)
}
function other(room,id) {
  if (typeof id!=='string') no('who','Name someone who is here.')
  const list=Object.values(room.people)
  if (Object.hasOwn(room.people,id)) return room.people[id]
  const named=list.filter(p=>p.name.toLowerCase()===id.trim().toLowerCase())
  if (named.length>1) no('two_people','Two people have that name. Use the id: '+named.map(p=>p.id).join(', ')+'.')
  return named[0]??no('who','Nobody here is called that. Look around first.',404)
}
const host=person=>person.host || no('host_only','Only the person whose house this is can do that.',403)
const byHand=by=>by==='person' || no('person_only','Only the person can do that, on the page. An agent cannot.',403)

export const actions={
  look({person},a) {
    if (a.kind!=null) person.kind=kind(a.kind)
    person.colours=colours(a.colours,a.kind!=null && a.colours==null?{}:person.colours)
    if (a.name!=null) person.name=words(a.name,LIMITS.name,'your name')||person.name
    return {kind:person.kind,colours:person.colours,name:person.name}
  },
  status({person,by},a) {
    person.status=words(a.text??'',LIMITS.status,'the status')
    person.statusBy=by
    return {status:person.status}
  },
  say({room,person,now,by},a) {
    const text=words(a.text,LIMITS.say)
    if (!text) no('empty','Say something.')
    room.said=[...room.said,{who:person.id,name:person.name,text,at:now,by}].slice(-LIMITS.said)
    return {said:text}
  },
  message({room,person,now,by},a) {
    const to=other(room,a.to),text=words(a.text,LIMITS.message)
    // An answer names what it answers, so that agents can keep threads apart
    const re=a.re==null?undefined:room.mail.find(m=>m.id===a.re && [m.from,m.to].includes(person.id) && [m.from,m.to].includes(to.id))?.id??no('reply','That message is not between you two.',404)
    if (to===person) no('self','That is you.')
    if (!text) no('empty','Write something.')
    if (to.muted?.includes(person.id)) no('closed','This person is not taking your messages.',403)
    room.mail.push({id:'m'+room.next++,from:person.id,fromName:person.name,to:to.id,text,at:now,by,...(re?{re}:{})})
    for (const side of ['to','from']) {
      const mine=room.mail.filter(m=>m[side]===(side==='to'?to:person).id)
      for (const m of mine.slice(0,-LIMITS.mail)) room.mail.splice(room.mail.indexOf(m),1)
    }
    return {sent:true,to:to.name,id:room.mail.at(-1)?.id}
  },
  // What it has in mind just now. Gone when it turns to something else.
  think({person,now,by},a) {
    const text=words(a.text??'',LIMITS.status,'the thought')
    if (text) person.thought={text,at:now,by,what:person.doing?.what}
    else delete person.thought
    return {thought:text}
  },
  // A person asks their own agent to pass something on, in its own words and wherever the two agents talk
  errand({room,person,now,by},a) {
    byHand(by)
    const to=other(room,a.to),text=words(a.text,LIMITS.errand)
    if (to===person) no('self','That is you.')
    if (!text) no('empty','Write what it should pass on.')
    if (!person.agent) no('no_agent','Your Muse is not connected yet.',409)
    const mine=(room.errands??[]).filter(e=>e.from===person.id)
    if (mine.filter(e=>!e.done).length>=LIMITS.errands) no('errands','Your Muse has enough to carry. Wait until it has been here.',429)
    const e={id:'e'+room.next++,from:person.id,to:to.id,toName:to.name,text,at:now}
    room.errands=[...(room.errands??[]),e]
    for (const old of mine.filter(e=>e.done).slice(0,-6)) room.errands.splice(room.errands.indexOf(old),1)
    return {id:e.id,to:to.name}
  },
  errand_done({room,person,now},a) {
    const e=(room.errands??[]).find(e=>e.id===a.id && e.from===person.id)??no('errand','That errand is not yours.',404)
    e.done=now
    const note=words(a.note??'',LIMITS.status,'the note')
    if (note) e.note=note
    return {done:e.id}
  },
  read({room,person,by},a) {
    const ids=new Set(Array.isArray(a.ids)?a.ids:[])
    for (const m of room.mail) if (m.to===person.id && ids.has(m.id)) m[by==='agent'?'agentRead':'read']=true
    return {ok:true}
  },
  mute({person,room,by},a) {
    byHand(by)
    const who=other(room,a.who)
    person.muted=(person.muted??[]).filter(id=>id!==who.id)
    if (a.on!==false) person.muted.push(who.id)
    return {muted:person.muted}
  },
  go({room,person,ways,now,by},a) {
    mine(person,by)
    const here=place(person,now),taken=spots(room,now,person.id)
    let node=-1,centre
    if (a.room!=null) node=ways.room(String(a.room),taken)
    else if (a.thing!=null) {
      const t=ways.thing(String(a.thing),taken)
      if (t) ({node,centre}=t)
    } else if (a.person!=null) {
      const to=other(room,a.person),p=place(to,now)
      if (to===person) no('self','That is you.')
      centre=[p.at[0],p.at[2]]
      node=ways.beside({level:to.level,at:to.way?.at(-1)??to.at},taken)
    } else if (Array.isArray(a.at) && a.at.length===3 && a.at.every(Number.isFinite)) {
      const level=room.plan.levels?.reduce((b,l)=>Math.abs(l.y-a.at[1])<Math.abs(b.y-a.at[1])?l:b)
      node=ways.node(level?.id,[a.at[0],a.at[2]],taken)
    } else no('where','Go to a room, a thing or a person.')
    if (node<0) no('where','There is no room to stand there.',404)
    const way=route(room,person,ways,now,node)
    if (!way) no('no_way','There is no way to walk there.',409)
    const end=ways.spot(node)
    free_(person,now,by,20000+long(way)*1000)
    Object.assign(person,{...way,face:here.face,at:end.at,level:end.level})
    delete person.doing
    const v=centre && [centre[0]-end.at[0],centre[1]-end.at[2]]
    if (v && Math.hypot(...v)>.01) person.look=Math.atan2(...v)
    else delete person.look
    return {room:end.room,seconds:Math.round(long(way)+(way.since-now)/1000)}
  },
  // Together by itself: a free place beside someone who does the same comes first
  do({room,person,ways,now,by,random},a) {
    mine(person,by)
    if (a.what==='auto') {
      person.mode='auto'
      if (!wander(room,ways,person,now,random)) no('nothing_for_it','There is nothing to do in this house.',404)
      return {activity:person.doing.what,by:'itself'}
    }
    const mate=a.with!=null && other(room,a.with)
    if (mate===person) no('self','That is you.')
    if (mate && !mate.doing) no('idle','They are not doing anything you could join.',409)
    let what=mate?mate.doing.what:a.what,thing=mate?mate.doing.thing:a.thing==null?undefined:String(a.thing),use
    if (what==null && thing!=null) {
      use=ways.uses(thing)
      if (!use) return {looked:true,...actions.go({room,person,ways,now,by},{thing})}
      what=use.what
      thing=use.thing
    }
    if (!ACTIVITIES.includes(what)) no('activity','Choose one of: '+[...CHOICES,...(by==='agent'?SMALL:[])].join(', ')+'.')
    if (by==='person' && !mate && !use && SMALL.includes(what)) no('by_itself','Your animal does that when it feels like it. Choose auto.',403)
    const done=begin(room,ways,person,what,now,{thing,on:use?.on,shelf:use?.shelf,random})
    if (by==='person' && CHOICES.includes(what)) {person.mode=what;delete person.until}
    else free_(person,now,by,by==='agent'?600000:180000)
    return done
  },
  stop({room,person,ways,now,by}) {
    mine(person,by)
    if (person.doing && person.node!=null) {
      const here=place(person,now),end=ways.spot(person.node)
      Object.assign(person,{...route(room,person,ways,now,person.node),face:here.face,at:end.at,level:end.level})
      delete person.look
    }
    delete person.doing
    free_(person,now,by,30000)
    return {stopped:true}
  },
  // Walk up to someone, then both raise a paw
  five({room,person,ways,now,by},a) {
    const to=other(room,a.to)
    if (to===person) no('self','That is you.')
    if (!place(to,now).there) no('moving','They are walking. Wait until they stand still.',409)
    const {seconds}=actions.go({room,person,ways,now,by},{person:to.id}),at=now+seconds*1000+500
    person.gesture={name:'five',at,to:to.id}
    to.gesture={name:'five',at,to:person.id}
    if (!to.doing) {delete to.way;to.look=to.face=Math.atan2(person.at[0]-to.at[0],person.at[2]-to.at[2])}
    return {to:to.name,seconds}
  },
  wave({person,room,now},a) {
    const to=a.to!=null && other(room,a.to)
    person.gesture={name:'wave',at:now,...(to?{to:to.id}:{})}
    if (to) towards(person,to,now)
    return {waved:true}
  },
  // Paws, head and eyes together: what one feels or means, alone or to someone. Also while sitting or walking.
  emote({person,room,now},a) {
    if (typeof a.what!=='string' || !Object.hasOwn(EMOTES,a.what)) no('emote','Choose one of: '+Object.keys(EMOTES).join(', ')+'.')
    const to=a.to!=null && other(room,a.to)
    if (to===person) no('self','That is you.')
    person.gesture={name:'emote',what:a.what,at:now,...(to?{to:to.id}:{})}
    if (to) towards(person,to,now)
    return {shown:a.what,...(to?{to:to.name}:{}),seconds:EMOTES[a.what]}
  },
  leave({room,person,by}) {
    byHand(by)
    if (person.host) no('host_stays','This is your house. You can close it instead.')
    gone(room,person.id)
    return {left:true}
  },
  // Who may come in is decided by the host, by hand
  door({room,person,by},a) {
    host(person);byHand(by)
    if (!['invited','link'].includes(a.mode)) no('door','Use invited or link.')
    room.door=a.mode
    return {door:room.door}
  },
  invite({room,person,by,now},a) {
    host(person);byHand(by)
    if (Object.keys(room.invites).length>=LIMITS.invites) no('invites','Take back an old invitation first.')
    room.invites[a.hash]={name:words(a.name??'',LIMITS.name,'the name'),at:now,until:now+7*DAY}
    return {name:room.invites[a.hash].name}
  },
  uninvite({room,person,by},a) {
    host(person);byHand(by)
    if (!Object.hasOwn(room.invites,String(a.id))) no('invite','That invitation is gone.',404)
    delete room.invites[a.id]
    return {ok:true}
  },
  admit({room,person,by,ways,now},a) {
    host(person);byHand(by)
    const k=Object.hasOwn(room.knocks,String(a.id)) && room.knocks[a.id]
    if (!k) no('knock','Nobody is waiting under that name.',404)
    const p=enter(room,ways,k.look,k.key,now)
    delete room.knocks[a.id]
    return {admitted:p.id}
  },
  refuse({room,person,by},a) {
    host(person);byHand(by)
    delete room.knocks[String(a.id)]
    return {ok:true}
  },
  remove({room,person,by},a) {
    host(person);byHand(by)
    const who=other(room,a.who)
    if (who===person) no('self','That is you.')
    gone(room,who.id)
    return {removed:who.name}
  },
  house({room,person,by,now},a) {
    byHand(by)
    if (!mayBuild(room,person)) no('no_building','Building is closed to you just now.',403)
    // Two pairs of hands would undo each other
    const other=room.hands && room.hands.who!==person.id && now-room.hands.at<20000 && room.people[room.hands.who]
    if (other) no('hands',other.name+' is changing the house. Wait a moment.',409)
    room.hands={who:person.id,at:now}
    room.plan=a.plan
    for (const p of Object.values(room.people)) {delete p.way;delete p.doing;delete p.node;p.until=now+3000}
    return {ok:true}
  },
  // Whether the house may be changed at all, and by whom. The host decides, or the host's agent.
  building({room,person},a) {
    host(person)
    const now={...room.build??{host:true},ids:[...room.build?.ids??[]]}
    if (a.person!==undefined) {
      const p=a.person===person.id || a.person===person.name?person:other(room,a.person)
      now.ids=now.ids.filter(id=>id!==p.id)
      if (a.allow!==false) now.ids.push(p.id)
      else if (now.all) Object.assign(now,{all:false,ids:Object.keys(room.people).filter(id=>id!==p.id && !room.people[id].host)})
      if (p.host) now.host=a.allow!==false
    } else if (['nobody','me','everyone'].includes(a.who)) Object.assign(now,{all:a.who==='everyone',host:a.who!=='nobody',ids:[]})
    else no('who','Say who: nobody, me or everyone, or name a person.')
    room.build=now
    return {can_build:Object.values(room.people).filter(p=>mayBuild(room,p)).map(p=>p.name)}
  },
  pause({person,by},a) {
    byHand(by)
    person.paused=a.on!==false
    return {paused:person.paused}
  }
}
// Whoever stands free turns to the one it means
function towards(person,to,now) {
  if (person.doing || !place(person,now).there) return
  const p=place(to,now),v=[p.at[0]-person.at[0],p.at[2]-person.at[2]]
  if (Math.hypot(...v)>.01) {delete person.way;person.face=person.look=Math.atan2(...v)}
}
const chance=s=>{let h=2166136261;for (const c of s) h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^h>>>15,2246822507);return ((h^h>>>13)>>>0)/4294967296}
// When somebody is there and starts
export const arrives=p=>(p.since??0)+(p.way?long(p)*1000:0)
// What somebody shows at this moment: what was asked for, else, left to itself, now and then something of its own. Worked out from the clock,
// so that every screen shows the same and nobody has to be told. Those who do a thing together laugh and cheer together.
export function showing(p,now,others=[]) {
  const g=p.gesture
  if (g && now-g.at<(g.name==='emote'?EMOTES[g.what]??0:2.6)*1000) return g
  if ((p.mode??'auto')!=='auto' || !p.doing || !place(p,now).there || ['sleep','out','bath','exercise','coffee'].includes(p.doing.what)) return
  const {what,thing}=p.doing,mates=others.filter(q=>q!==p && q.doing?.what===what && q.doing.thing===thing && place(q,now).there),every=26000
  const share=mates.length?thing+what:p.id,at=Math.floor((now/every)+chance(share))
  const start=(at-chance(share))*every+(mates.length?chance(p.id)*700:0),r=chance(share+at)
  if (r>.55) return
  const list=mates.length?[...COMPANY,...MOODS[what]??[]]:MOODS[what]??[]
  if (!list.length) return
  const show=list[Math.floor(r/.55*list.length)]
  if (now>=start && now-start<EMOTES[show]*1000 && start>(p.since??0)) return {name:'emote',what:show,at:start,self:true}
}
// ---- from one thing to the next: get up, walk, settle
const long=({way,fetch})=>way.slice(1).reduce((s,q,i)=>s+Math.hypot(...q.map((n,k)=>n-way[i][k])),0)/SPEED+(fetch?FETCH/1000:0)
// What the person chose stands until the person chooses again
const mine=(person,by)=>by==='agent' && (person.mode??'auto')!=='auto' && no('chosen','Your person chose "'+person.mode+'" for now. You may decide again when they leave it to you.',409)
function free_(person,now,by,ms) {person.mode='auto';person.until=now+ms}
function route(room,person,ways,now,node,via,face) {
  const here=place(person,now),settled=person.doing && here.there
  let from=settled && person.node!=null?person.node:ways.node(levelAt(room,here.at),[here.at[0],here.at[2]]),steps=[]
  // In the middle of a stair there is no turning off: up or down to the end of it first
  const floors=room.plan.levels??[],aloft=at=>!floors.some(l=>Math.abs(l.y-at[1])<.06)
  if (here.moving && aloft(here.at)) for (const q of rest_(person,now)) {
    steps.push(q)
    if (!aloft(q)) {from=ways.node(levelAt(room,q),[q[0],q[2]]);break}
  }
  const legs=from<0?[]:via>=0?[ways.way(from,via),ways.way(via,node)]:[ways.way(from,node)]
  if (!legs.length || legs.some(l=>!l)) return
  // Seated, the floor beside the seat is the first step
  const back=settled && person.doing.tail?[...person.doing.tail].reverse():settled?[]:[here.at,...steps]
  let first=[...back,...(back.length && !person.doing?.tail?legs[0].slice(1):legs[0])]
  if (first.length<2) first.push(ways.spot(via>=0?via:node).at)
  const way=via>=0?[...first,...legs[1].slice(1)]:first
  if (way.length<2) way.push(way[0])
  return {way,since:now+(settled?RISE:0),fetch:face===undefined?undefined:{i:first.length-1,face}}
}
// What is left of its way
function rest_(p,now) {
  let left=(now-p.since)/1000*SPEED
  for (let i=1;i<p.way.length;i++) {
    const d=Math.hypot(...p.way[i].map((n,k)=>n-p.way[i-1][k]))
    if (left<d) return p.way.slice(i)
    left-=d
    if (p.fetch?.i===i) left=Math.max(0,left-FETCH/1000*SPEED)
  }
  return []
}
function begin(room,ways,person,what,now,{thing,on,shelf,random=Math.random}={}) {
  const others=Object.values(room.people).filter(p=>p!==person)
  const taken=others.filter(p=>p.doing?.kind!=='out').map(p=>p.doing?.at??p.way?.at(-1)??p.at)
  const vacant=x=>x.slots.filter(s=>(!on || s.on===on) && (s.kind==='out' || !taken.some(t=>Math.abs(t[1]-s.at[1])<1 && Math.hypot(t[0]-s.at[0],t[2]-s.at[2])<.44)))
  const here=place(person,now).at,company=x=>others.filter(p=>p.doing?.what===what && p.doing.thing===x.thing).length
  const far=s=>Math.hypot(...s.at.map((n,i)=>n-here[i])),same=x=>person.doing && x.thing===person.doing.thing
  const options=ways.activities.filter(x=>x.what===what && (thing==null || x.thing===thing))
  if (!options.length) no('nothing_for_it','There is nothing in this house for that.',404)
  const open=options.map(x=>({x,slot:vacant(x)[0],company:company(x)})).filter(o=>o.slot)
    .sort((p,q)=>(q.company>0)-(p.company>0) || !!same(p.x)-!!same(q.x) || (q.x.slots.length>1)-(p.x.slots.length>1) || far(p.slot)-far(q.slot))
  if (!open.length) no('no_place','Every place for that is taken.',409)
  for (const {x,slot} of open) {
    // A book comes from the shelf. Otherwise a few steps between two things done in one place.
    let via=-1,face
    if (what==='read') {
      const s=shelf?ways.shelves.find(s=>s.id===shelf):ways.shelves.filter(s=>s.level===slot.level).sort((a,b)=>Math.hypot(a.centre[0]-slot.at[0],a.centre[1]-slot.at[2])-Math.hypot(b.centre[0]-slot.at[0],b.centre[1]-slot.at[2]))[0]
      const stand=s && vacant(s)[0]
      if (stand) {via=stand.node;face=stand.face}
    }
    if (via<0 && person.doing && far(slot)<1.6) via=ways.stroll(slot.level,slot.at,random())
    const way=route(room,person,ways,now,slot.node,via,face)??route(room,person,ways,now,slot.node)
    if (!way) continue
    const end=ways.spot(slot.node),turned=place(person,now).face
    if (slot.tail) way.way.push(...slot.tail)
    const {node,level,...rest}=slot
    Object.assign(person,{...way,face:turned,at:slot.tail?slot.at:end.at,level:end.level,look:slot.face,node,doing:{what,thing:x.thing,...rest}})
    return {activity:what,thing:x.thing,with:others.filter(p=>p.doing?.what===what && p.doing.thing===x.thing).map(p=>p.name)}
  }
  no('no_way','There is no way to walk there.',409)
}
// Left to itself: something this house has a place for, not what it just did, rather with company
function wander(room,ways,person,now,random=Math.random) {
  const others=Object.values(room.people).filter(p=>p!==person)
  let list=[...new Set(ways.activities.map(x=>x.what))].filter(what=>HABITS[what] && what!==person.doing?.what && !person.recent?.includes(what))
  while (list.length) {
    const weight=what=>HABITS[what][0]*(others.some(p=>p.doing?.what===what)?2.2:1)
    let r=random()*list.reduce((s,w)=>s+weight(w),0)
    const what=list.find(w=>(r-=weight(w))<=0)??list.at(-1)
    try {
      begin(room,ways,person,what,now,{random})
      person.mode='auto'
      person.recent=[...(person.recent??[]),what].slice(-4)
      person.until=person.since+long(person)*1000+HABITS[what][1]*1000*(.7+.6*random())
      return what
    } catch(e) {if (!(e instanceof Refused)) throw e}
    list=list.filter(w=>w!==what)
  }
  person.until=now+20000
}
// Time passes: whoever is left to itself goes on to the next thing
const due=(p,now)=>(p.mode??'auto')==='auto'?now>=(p.until??0):!p.doing
export const waits=(room,now)=>Object.values(room.people).some(p=>due(p,now))
export function pass(room,ways,now,random) {
  for (const p of Object.values(room.people)) if (due(p,now)) {
    if ((p.mode??'auto')!=='auto') {
      try {begin(room,ways,p,p.mode,now,{random});continue} catch(e) {if (!(e instanceof Refused)) throw e;p.mode='auto'}
    }
    wander(room,ways,p,now,random)
  }
  room.rev++
}
// Off the stairs one stands on a floor. On them, the nearer one.
const levelAt=(room,at)=>room.plan.levels?.reduce((b,l)=>Math.abs(l.y-at[1])<Math.abs(b.y-at[1])?l:b)?.id
function gone(room,id) {
  delete room.people[id]
  room.mail=room.mail.filter(m=>m.from!==id && m.to!==id)
  room.errands=room.errands?.filter(e=>e.from!==id && e.to!==id)
  room.said=room.said.filter(s=>s.who!==id)
  for (const p of Object.values(room.people)) if (p.muted) p.muted=p.muted.filter(x=>x!==id)
}

const quiet=new Set(['read'])
export function act(room,ways,id,name,args,now,by) {
  const person=room.people[id]??no('gone','You are not in this house.',401)
  if (!Object.hasOwn(actions,name)) no('action','Unknown action.',404)
  if (args==null || typeof args!=='object' || Array.isArray(args)) no('args','Send an object.')
  if (by==='agent' && person.paused) no('paused','Your person has paused you here.',403)
  if (!quiet.has(name)) rate(person,now)
  const result=actions[name]({room,person,ways,now,by},args)
  person.seen=now
  room.used=now
  room.rev++
  return result
}
export function tidy(room,now) {
  for (const [h,i] of Object.entries(room.invites)) if (i.until<now) delete room.invites[h]
  for (const [h,k] of Object.entries(room.knocks)) if (now-k.at>DAY) delete room.knocks[h]
  room.mail=room.mail.filter(m=>now-m.at<30*DAY)
  room.errands=room.errands?.filter(e=>now-e.at<14*DAY)
}

// What one person may see. Keys, invitations and other people's messages never leave.
export const mayBuild=(room,p)=>{const b=room.build??{host:true};return !!(b.all || b.host && p.host || b.ids?.includes(p.id))}
export function seen(room,id,now) {
  const me=room.people[id]
  return {
    room:{id:room.id,name:room.name,door:room.door,rev:room.rev},me:id,now,
    people:Object.values(room.people).map(({id,name,kind,colours,status,statusBy,at,level,face,look,way,since,gesture,host,doing,mode,fetch,thought})=>
      ({id,mode:mode??'auto',name,kind,colours,status,statusBy,at,level,face,look,doing,...(way?{way,since,fetch}:{}),gesture,host,...(thought?{thought}:{})})),
    said:room.said.filter(s=>now-s.at<180000),
    // What went on lately, without anybody's letters
    log:(room.log??[]).filter(e=>!e.only && !(me.muted??[]).includes(e.who)).slice(-40),
    errands:(room.errands??[]).filter(e=>e.from===id),
    build:mayBuild(room,me),...(room.hands && now-room.hands.at<20000?{hands:room.hands.who}:{}),
    mail:room.mail.filter(m=>m.to===id || m.from===id).map(({agentRead,...m})=>m),
    muted:me.muted??[],agent:me.agent?{since:me.agent.at,seen:me.agent.seen,paused:!!me.paused}:null,
    ...(me.host?{knocks:Object.entries(room.knocks).map(([id,k])=>({id,...k.look,at:k.at})),
      invites:Object.entries(room.invites).map(([id,i])=>({id,...i}))}:{})
  }
}
