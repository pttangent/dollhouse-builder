import {add,front,right,xz,xyz,rect,world,range} from './math.js'

export const assetsOf=catalogue=>new Map((catalogue?.items??catalogue??[]).map(a=>[a.id,a]))
export function body(item,asset){
  // A tree stands on its trunk. Its crown may reach over a bench, not through a wall (check.js).
  const h=asset.size[1], [w,d]=asset.foot??[asset.size[0],asset.size[2]], [x,y,z]=item.at
  const f=front(item.yaw),r=right(f)
  const center=add(xz(item.at),f,asset.mount==='wall'?d/2:0)
  const bottom=asset.mount==='ceiling'?y-h:y, top=bottom+h
  const foot=rect(center,f,w,d)
  const [a,b]=range(foot,[1,0]), [c,e]=range(foot,[0,1])
  const box={min:[a,bottom,c],max:[b,top,e]}
  const matrix=[r[0],0,r[1]||0,0,0,1,0,0,f[0],0,f[1],0,x,y,z,1]
  return {item,asset,id:item.id,f,r,center,bottom,top,foot,box,matrix,w,h,d}
}

export function resolve(plan,catalogue){
  const assets=assetsOf(catalogue),items=[],lamps=[]
  for(const it of plan.items??[]){
    const asset=assets.get(it.asset)
    if(!asset) continue
    const {id,matrix,box,foot,f}=body({...it,yaw:it.yaw??0},asset)
    items.push({id,asset:it.asset,matrix,box,foot})
    const lamp=asset.lamp
    if(lamp) for(const [x,y,z] of lamp.at){
      lamps.push({item:id,at:xyz(world(xz(it.at),f,x,z),it.at[1]+y),color:lamp.color,
        lumens:lamp.lumens/lamp.at.length,on:it.on_state!==false})
    }
  }
  return {items,lamps}
}

export const labels=a=>[a.id,a.category,a.en,...(a.tags??[])].join(' ').toLowerCase()
export const chair=a=>/chair|stool/.test(labels(a))&&!/armchair/.test(labels(a))
export const bed=a=>!['pet','seating'].includes(a.category)&&/\b(bed|bunk|futon)\b/.test(labels(a))&&!/side|table|lamp/.test(labels(a))
export const table=a=>a.tops?.length&&(a.category==='table'||/desk|table|counter/.test(labels(a)))
export const seat=a=>a.seats||chair(a)||/sofa|armchair|bench/.test(labels(a))
export const appliance=a=>/fridge|refrigerator|washer|dryer|washing machine|oven|dishwasher|stove|cooker|microwave|appliances|sink|hob/.test(labels(a))
