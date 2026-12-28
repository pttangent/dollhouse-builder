import {normalize} from './plan.js'
import {layout} from './layout.js'
import {assetsOf,body,labels,chair,table} from './resolve.js'
import {check} from './check.js'
import {add,sub,dot,front,right,yawOf,xyz,round,world,len} from './math.js'

function propose(p,catalogue,items,force){
  const draft=normalize({...p,items:p.items.concat(items)})
  const placed=draft.items.slice(p.items.length)
  const problems=check(draft,catalogue)
  const error=problems.find(q=>q.level==='error')
  if(error&&!force) return {reason:error.message.en,problems}
  return {items:placed,commands:placed.map(it=>({cmd:'add',...it})),problems}
}
function attempt(fn){
  try{return fn()}catch(e){return {reason:e.message}}
}
const cardinal={north:[0,1],south:[0,-1],east:[-1,0],west:[1,0]}
const no=message=>{throw Error(message)}
const negative=v=>v.map(x=>-x)
function spans(p,room,against,reverse){
  const result=[]
  for(const w of layout(p).walls){
    const s=w.sides.find(s=>s.room===room)
    if(!s||w.rail) continue
    const n=s.normal,dir=reverse?negative(right(n)):right(n)
    const flipped=dot(dir,w.v)<0
    const start=add(add(flipped?w.b:w.a,dir,w.inset(flipped,n)),n,w.half)
    const end=add(add(flipped?w.a:w.b,dir,-w.inset(!flipped,n)),n,w.half)
    result.push({start,end,n,dir,edge:s.edge,length:dot(sub(end,start),dir)})
  }
  const match=result.filter(s=>cardinal[against]?dot(cardinal[against],s.n)>.99:s.edge===Number(against))
  return {all:result,first:match.sort((a,b)=>b.length-a.length)[0]}
}
export function run(input,catalogue,request){
  return attempt(()=>{
    const p=normalize(input),assets=assetsOf(catalogue)
    const {room,against,from='left',gap=0,start,upper=[]}=request
    const r=p.rooms.find(r=>r.id===room)
    if(!r||!request.assets?.length) no('Supply room, against and a non-empty assets array.')
    if(!['left','right','centre','center'].includes(from)||!(gap>=0)||start!=null&&!(start>=0)) no('Use left, right or centre and non-negative start and gap in metres.')
    const {all,first}=spans(p,r,against,from==='right')
    if(!first) no('No solid wall found in '+room+'. Use an edge number or north, south, east, west.')
    const y=p.levels.find(l=>l.id===r.level).y
    function entry(v){
      if(!v) return null
      const o=typeof v==='string'?{asset:v}:v,a=assets.get(o.asset)
      if(!a) no('Unknown module '+o.asset+'. Use a catalogue id or {asset,id}.')
      if(!['floor','wall'].includes(a.mount)) no(a.id+' needs a floor or wall mount for a run.')
      return {a,o,width:a.size[0],corner:!!(a.corner||o.corner||/\bcorner\b|转角/.test(labels(a)))}
    }
    const lower=request.assets.map(entry)
    if(lower.some(m=>!m)) no('Only upper may contain empty slots.')
    const turn=lower.findIndex(m=>m.corner)
    const width=lower.slice(0,turn<0?lower.length:turn+1).reduce((sum,m)=>sum+m.width+Number(gap),-Number(gap))
    const origin=turn>=0&&start==null?first.length-width:
      (from.startsWith('cent')?(first.length-width)/2:0)+Number(start??0)
    if(origin< -1e-5||origin+width>first.length+.00001)
      no(`Run needs ${Math.ceil(width*100)} cm. Wall ${against} has ${Math.floor(first.length*100)} cm before the start offset.`)
    const items=[],slots=[]
    function put(m,w,d){
      const {a,o,width}=m,wall=a.mount==='wall'
      if(d+width>w.length+.0001) no(`${a.id} exceeds wall ${w.edge} by ${Math.ceil((d+width-w.length)*100)} cm. Shorten the run.`)
      const point=add(add(w.start,w.dir,d+width/2),w.n,wall?0:a.size[2]/2)
      const at=xyz(point,y+(wall?Number(o.height??a.height??1.45):0)).map(round)
      const {id,tint,on_state}=o
      // The square L unit returns along its local left edge.
      const face=m.corner&&from!=='right'?negative(w.dir):w.n
      items.push({...(id?{id}:{}),asset:a.id,room,at,yaw:round(yawOf(face)),on:wall?'wall':'floor',
        ...(tint?{tint}:{}),on_state:on_state??true})
    }
    let wall=first,cursor=origin
    for(const [i,m] of lower.entries()){
      slots.push({wall,cursor})
      put(m,wall,cursor)
      cursor+=m.width
      if(m.corner&&i+1<lower.length){
        if(Math.abs(cursor-wall.length)>.002) no('The corner must touch both walls. Omit start to align it automatically.')
        const next=all.find(s=>dot(s.n,wall.dir)<-.99&&len(sub(s.start,wall.end))<.002)
        if(!next) no('This is not an inside corner. Try the other end with from:"right".')
        wall=next
        cursor=m.a.size[2]
      }
      cursor+=Number(gap)
    }
    cursor=origin;wall=first
    for(const [i,m] of upper.map(entry).entries()){
      if(slots[i]&&slots[i].wall!==wall){wall=slots[i].wall;cursor=slots[i].cursor}
      if(!m){cursor=(slots[i]?.cursor??cursor)+(lower[i]?.width??0)+Number(gap);continue}
      if(m.a.mount!=='wall') no(m.a.id+' is not wall-mounted. Use a wall cabinet or null in upper.')
      put(m,wall,cursor)
      cursor+=m.width+Number(gap)
    }
    return propose(p,catalogue,items,request.force===true)
  })
}

export function around(input,catalogue,request){
  return attempt(()=>{
    const p=normalize(input),assets=assetsOf(catalogue),count=Number(request.count??4)
    const t=p.items.find(i=>i.id===request.around),a=assets.get(request.asset),b=assets.get(t?.asset)
    if(!t||!b||!table(b)) no('around needs the id of a placed table with a usable top.')
    if(!a||!chair(a)||a.mount!=='floor') no('Use a floor-mounted dining chair or stool.')
    if(!Number.isInteger(count)||count<1||count>24) no('Choose a whole number of seats from 1 to 24.')
    const {center,f,w,d}=body(t,b),width=a.size[0],depth=a.size[2]
    const circle=/round|circular|oval/.test(labels(b))
    const layouts=[]
    if(circle){
      for(let j=0;j<8;j++){
        const chairs=[]
        for(let i=0;i<count;i++){
          const angle=360*(i+j/8)/count
          const v=front(angle+t.yaw)
          chairs.push({v,point:center,reach:Math.min(w,d)/2})
        }
        layouts.push(chairs)
      }
    }else{
      const sizes=[w,w,d,d],axes=[f,negative(f),right(f),negative(right(f))]
      const options=[]
      for(let x=0;x<=count;x++) for(let y=0;y<=count-x;y++) for(let z=0;z<=count-x-y;z++){
        const counts=[x,y,z,count-x-y-z]
        if(counts.some((n,i)=>n&&(n*width+(n-1)*.035)>sizes[i]+.015)) continue
        const cost=counts.reduce((s,n,i)=>s+n*n/sizes[i],0)+Math.abs(x-y)+Math.abs(z-counts[3])
        options.push({cost,counts})
      }
      for(const {counts} of options.sort((a,b)=>a.cost-b.cost).slice(0,16)){
        const chairs=[]
        for(const [i,n] of counts.entries()) for(let j=0;j<n;j++){
          const v=axes[i],spacing=Math.min(.72,sizes[i]/n)
          chairs.push({v,point:add(center,right(v),(j-(n-1)/2)*spacing),reach:(i<2?d:w)/2})
        }
        layouts.push(chairs)
      }
    }
    let reason
    for(const tuck of [.13,.075,.025,-.04]) for(const row of layouts){
      const items=row.map(({v,point,reach},i)=>({
        ...(request.ids?.[i]?{id:request.ids[i]}:{}),asset:a.id,room:t.room,on:'floor',
        at:xyz(add(point,v,reach+depth/2-tuck),t.at[1]).map(round),yaw:round(yawOf(negative(v)))
      }))
      const result=propose(p,catalogue,items,request.force===true)
      if(!result.reason) return result
      reason??=result.reason
    }
    return {reason:(reason??'Table edges are too short.')+' Try fewer chairs, narrower seats or more space behind the table.'}
  })
}
