import {check,resolve} from '../index.js'
import {normalizeBrief,round,limit,tags} from './brief.js'
import {area,bounds,nearby,programme} from './rooms.js'
import {features,priorities,satisfaction,conflicts} from './preferences.js'
import {daylight} from './daylight.js'
import {pattern} from './named.js'

const percent=v=>Math.round(100*limit(v,0,1))
const mean=a=>a.reduce((s,n)=>s+n,0)/(a.length||1)
const layers=['ambient','task','mood']

// Sample a clear turning circle with the door shut. Passage width is checked separately.
export function turns(plan,b,catalogue){
  if(!b.has.wheel||!(catalogue.items??catalogue).length) return []
  const radius=(+b.access?.turn||1.5)/2,margin=radius+plan.wall.outer/2
  const feet=new Map(resolve(plan,catalogue).items.map(i=>[i.id,bounds({poly:i.foot})]))
  const gap=(x,z,t)=>Math.hypot(Math.max(0,t.x-x,x-t.u),Math.max(0,t.z-z,z-t.v))
  function clear(r){
    const {x,z,u,v}=bounds(r)
    const furniture=plan.items.filter(i=>i.room===r.id&&(i.on==='floor'||i.role==='basin')&&i.role!=='rug').map(i=>feet.get(i.id))
    const edges=r.poly.map((a,j)=>bounds({poly:[a,r.poly.at(j-1)]}))
    for(let i=x+margin;i<=u-margin;i+=.075) for(let j=z+margin;j<=v-margin;j+=.075){
      if(edges.some(t=>gap(i,j,t)<margin-.001)) continue
      if(edges.filter(t=>t.x===t.u&&t.x>i&&j>=t.z&&j<t.v).length%2&&!furniture.some(t=>gap(i,j,t)<radius)) return true
    }
    return false
  }
  return plan.rooms.filter(r=>!r.void&&!clear(r)).map(r=>r.id)
}

// A sound shell alone says nothing about having somewhere to sleep or prepare dinner.
export function missing(plan,b){
  const absent=[],has=(role,r)=>plan.items.some(i=>i.role===role&&(!r||r.id===i.room))
  for(const role of ['sink','hob','prep','fridge','bed','wardrobe','table','sofa'])
    if(!has(role)) absent.push(role)
  for(const r of plan.rooms){
    if(r.void) continue
    for(const layer of layers) if(!plan.items.some(i=>i.room===r.id&&i.layer===layer)) absent.push(r.id+'/'+layer)
    const study=has('artTable',r)?(b.has.wheel?[]:['workseat']):['desk','workseat']
    const need={bedroom:['bed'],bathroom:['shower','toilet','basin'],study,dining:['table']}
    for(const role of need[r.use]??[]) if(!has(role,r)) absent.push(r.id+'/'+role)
  }
  for(const [role,n] of [['diner',b.people],['workseat',b.computers],['cot',b.counts.baby],['artTable',b.has.paint?1:0]])
    if(plan.items.filter(i=>i.role===role).length<n) absent.push(role)
  return absent
}

export function assess(plan,b,catalogue,problems){
  const light=daylight(plan,catalogue,{hours:[8,12,16,20],step:.5,quick:true})
  const rooms=light.rooms.filter(t=>!plan.rooms.find(r=>r.id===t.room).open)
  const occupied=rooms.filter(t=>!['hall','bathroom'].includes(plan.rooms.find(r=>r.id===t.room).use))
  const sun=mean(occupied.map(t=>mean(t.hours.slice(0,3).map(h=>h.daylight))))
  const evening=mean(rooms.map(t=>t.hours.at(-1).lamps))
  const f=features(plan,sun),fit=satisfaction(f,priorities(b))
  const errors=problems.filter(q=>q.level==='error'),absent=missing(plan,b)
  const warnings=problems.filter(q=>q.level==='warning')
  const fitScore=percent(1-absent.length*.12-errors.length*.25-warnings.length*.008)
  const width=programme(b).door
  const doors=plan.openings.filter(o=>!o.sill&&o.kind!=='window')
  const narrow=doors.filter(o=>o.width<width-.001)
  const tight=turns(plan,b,catalogue)
  const circulation=percent(1-narrow.length/(doors.length||1)-tight.length*.15-warnings.filter(q=>q.code==='front').length*.016-errors.length*.2)
  const report=(key,value,en,zh)=>({key,score:value,en,zh})
  const metrics=[
    report('daylight',percent(sun),'Daylight at 8, 12 and 16','早上八点、中午和下午四点的自然光'),
    report('evening',percent(evening),'Light from lamps at 8 pm','晚上八点的灯光'),
    report('circulation',circulation,narrow.length+' narrow openings, '+warnings.length+' clearance warnings',narrow.length+' 处开口偏窄，'+warnings.length+' 处净空提醒'),
    report('privacy',percent(f.privacy),'Doors and space for quiet activities','有门可关的安静空间'),
    report('storage',percent(f.storage),'Wardrobes, shelves and cabinets','衣柜、书架和储物柜'),
    report('furniture',fitScore,absent.length?'Missing '+absent.join(', '):'Sleeping, cooking, washing and dining are covered',absent.length?'缺少家具或灯具':'有睡觉、做饭、洗漱和用餐的位置')
  ]
  const roles=role=>plan.items.filter(i=>i.role===role).length
  const sunny=(id,j)=>rooms.find(r=>r.room===id)?.hours[j].patch>0
  const values={work:roles('workseat')/Math.max(1,b.computers),desk:+!!roles('desk'),game:+!!roles('computer'),
    open:f.openness,quiet:f.privacy,separate:f.privacy,read:+!!roles('reading'),cook:+!!roles('prep'),
    host:roles('diner')/b.diners,tea:+!!roles('tea'),plants:+!!roles('plant'),island:+!!roles('island'),
    cat:+!!roles('cat'),dog:+!!roles('dog'),baby:+!!roles('cot'),laundry:+!!roles('washer'),music:+!!roles('instrument'),
    wheel:+(!plan.stairs.length&&!narrow.length&&!tight.length),knees:+!plan.stairs.length,loft:+plan.rooms.some(r=>r.void),
    paint:+!!roles('artTable'),
    morning:+sunny(roles('sink')?plan.items.find(i=>i.role==='sink').room:'living',0),
    afternoon:+sunny('living',2),sleep:+!sunny('bedroom',0)}
  for(const k of ['balcony','garden','terrace']) values[k]=+plan.rooms.some(r=>r.use===k)
  const unmet=[],why=[]
  function gap(need,reason,suggestion,zh,who){
    unmet.push({need,reason,suggestion,zh,...(who?{who}:{})})
  }
  const needs=b.wishes.map(({text,who})=>{
    const keys=tags(text).filter(k=>k in values)
    const study=plan.items.find(i=>i.role==='desk'&&plan.rooms.some(r=>r.id===i.room&&r.use==='study'))
    const closed=study&&plan.openings.some(o=>o.room===study.room&&o.to&&o.kind!=='arch')
    const value=k=>k==='quiet'&&closed&&keys.some(k=>k==='desk'||k==='work')?1:values[k]
    const unmetKeys=keys.filter(k=>value(k)<.5)
    const n=keys.length?percent(mean(keys.map(value))):null
    if(unmetKeys.length) gap(text,'Still short on '+unmetKeys.join(', ')+'.','Try another layout or reserve more space for this wish.','这个要求还没有完全满足，可以换个布局或多留一些空间。',who)
    return {need:text,who,score:n,en:n===null?'Needs a personal check':unmetKeys.length?'Partly met':'Fits this layout',
      zh:n===null?'需要本人确认':unmetKeys.length?'部分满足':'布局符合要求'}
  })
  const list=catalogue?.items??catalogue??[],things=new Map(list.map(a=>[a.id,a]))
  for(const {key,said} of b.wanted??[]) if(list.length&&!plan.items.some(i=>pattern(key).test(things.get(i.asset)?.en??'')))
    gap(said,'It did not fit in this layout, so it is not there.','Try a larger room, or drag it in and see what has to move.','这个布局放不下，所以没有放进去。可以换大一点的房间，或自己拖进来看看要挪开什么。')
  if(+b.requestedFloors!==plan.levels.length) gap('floors','The requested storeys do not fit the access or area constraints.','Keep daily rooms on one floor or increase the area.','楼层数和通行或面积要求有冲突，可以改成一层或增加面积。')
  for(const [j,req] of b.rooms.entries()){
    const r=plan.rooms.filter(r=>r.use===req.use)[b.rooms.slice(0,j).filter(t=>t.use===req.use).length]
    if(!r||req.area&&area(r)<req.area*.9) gap(req.use,'The requested room or area did not fit.','Try a smaller neighbouring room.','房间或面积不足，可以缩小相邻房间。')
    for(const other of req.near) if(!r||!plan.rooms.some(t=>t.use===other&&nearby(r,t)))
      gap(req.use+' · '+other,'The rooms do not share a wall.','Try another split.','两个房间不相邻，可以调整分隔。')
    for(const need of req.must) if(!plan.items.some(i=>i.room===(r?.id??req.use)&&(i.role===need||i.asset.includes(need)||tags(need).includes(i.role))))
      gap(need,'This item could not be matched in the room.','Check the catalogue or free more wall space.','房间里没有找到这件物品，可以检查目录或留出更多墙面。')
  }
  const tradeoffs=conflicts(b)
  for(const c of tradeoffs) unmet.push({need:c.who.join(' / '),who:c.who,reason:c.en,zh:c.zh,suggestion:c.choices[0].en,choices:c.choices})
  const kitchen=plan.rooms.find(r=>r.use==='kitchen')
  const living=round(area(plan.rooms.find(r=>r.use==='living')))
  why.push({about:'living',because:living+' m² for daily life'+(kitchen?', with a separate kitchen.':', including the kitchen.'),zh:'起居室有 '+living+' 平方米，'+(kitchen?'厨房独立。':'包含厨房。')})
  for(const r of occupied){
    const best=r.hours.slice(0,3).sort((a,b)=>b.patch-a.patch)[0]
    if(best.patch>0) why.push({about:r.room,because:'At '+best.hour+':00, sun reaches '+best.patch+' m² of floor.',zh:best.hour+' 点有 '+best.patch+' 平方米地面晒到太阳。'})
  }
  const totals=Object.fromEntries(metrics.map(m=>[m.key,m.score]))
  const score={...totals,total:round(mean(metrics.map(m=>m.score))),metrics,needs,...fit,conflicts:tradeoffs,features:f,
    ...(b.has.wheel?{access:{turn:+b.access?.turn||1.5,tight,narrow:narrow.map(o=>o.id)}}:{})}
  return {score,why,unmet}
}

export function score(input,brief={},settings={}){
  const plan=input.plan??input,catalogue=settings.catalogue??(Array.isArray(settings)||settings.items?settings:[])
  const problems=(catalogue.items??catalogue).length?check(plan,catalogue,{strict:true}):[]
  return assess(plan,normalizeBrief(brief),catalogue,problems).score
}
