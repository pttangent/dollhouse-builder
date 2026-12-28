import {itemMove} from '../../core/build/index.js'
import {rad,snap} from '../geometry.js'

const moduleTypes=new Set(['counter','sink','drawers','corner','range','pantry','pullout','oven','wall-cabinet','fridge','dishwasher'])
const cabinet=a=>moduleTypes.has(a?.function?.[1])&&['cook','machines'].includes(a.function[0])

// Use the back edges, so different depths can share a wall.
export function rowSnap(ui,a,pos,auto,ignore){
  if(!pos||!cabinet(a)) return pos
  let best=pos,gap=.19
  for(const i of ui.plan.items){
    if(i.id===ignore||i.room!==pos.room||i.on!==pos.on||!auto&&i.yaw!==pos.yaw) continue
    const b=ui.assets.get(i.asset)
    if(!cabinet(b)||Math.abs(i.at[1]-pos.at[1])>.08) continue
    const cos=Math.cos(rad*i.yaw),sin=Math.sin(rad*i.yaw),depth=(a.size[2]-b.size[2])/2
    for(const sign of [-1,1]){
      const width=sign*(a.size[0]+b.size[0])/2
      const x=i.at[0]+width*cos+depth*sin,z=i.at[2]-width*sin+depth*cos
      const d=Math.hypot(x-pos.at[0],z-pos.at[2])
      if(d<gap){
        gap=d
        best={...pos,yaw:i.yaw,at:[snap(x,.0001),pos.at[1],snap(z,.0001)]}
      }
    }
  }
  return best
}

export function matching(a,b){
  return a?.function?.length&&b?.mount===a.mount&&a.function.every((v,k)=>v===b.function?.[k])&&a.function.length===b.function.length
}
export function swapTarget(ui,i,pos){
  const a=ui.assets.get(i.asset)
  if(a.mount!=='floor') return
  return ui.plan.items.find(j=>j!==i&&j.room===pos.room&&j.asset!==i.asset&&matching(a,ui.assets.get(j.asset))
    &&Math.hypot(j.at[0]-pos.at[0],j.at[2]-pos.at[2])<.26)
}
export function swap(plan,i,j){
  const place=({room,at,on,yaw})=>({room,at,on,yaw})
  const first=itemMove(plan,i.id,place(j)),second=itemMove(first.plan,j.id,place(i))
  return {plan:second.plan,moved:new Set([...first.moved,...second.moved])}
}

// Expensive advice waits until the pointer rests. Physical collisions stay immediate.
export function clearance(ui){
  const line=ui.$('#drag-readout')
  let timer
  function reset(){
    clearTimeout(timer)
    if(line.classList.contains?.('advice')){
      line.classList.remove('advice')
      line.hidden=true
    }
  }
  function show(text){
    reset()
    line.textContent=text
    line.classList.add('advice')
    line.hidden=false
  }
  function check(plan,id){
    reset()
    if(!ui.check) return
    timer=setTimeout(()=>{
      const issue=ui.check(plan).find(p=>p.ids.includes(id)&&p.level==='warning'&&p.ids.length>1&&/cm|厘米/.test(p.message.en+p.message.zh))
      if(issue) show(ui.t(issue.message.zh,issue.message.en).split(' · ').at(-1))
    },110)
  }
  return {check,show,reset}
}
