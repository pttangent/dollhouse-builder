import {dragIssue} from '../../core/build/index.js'
import {clamp,nearest,snap} from '../geometry.js'
import {finishAt} from './draw.js'

export function surfaceTools(ui,{rooms,level,cancel}){
  const {$,view,t,run,assets}=ui,readout=$('#drag-readout'),catalogue=[...assets.values()]
  const outline=$('#outline')
  let cleanup,swatches
  function status(text,bad=false){
    if(readout.classList.contains('painting')){
      readout.classList.remove('painting')
      outline.setAttribute('points','')
      outline.style.stroke=''
    }
    readout.hidden=!text
    readout.textContent=text??''
    readout.classList.toggle('invalid',bad)
  }
  function edgeUnder(e,hit=view.point(e)){
    const p=hit?.meta.side?[hit.at.x,hit.at.z]:view.point(e,level().y)
    if(!p) return
    const candidates=rooms().filter(r=>!r.open),own=candidates.find(r=>r.id===hit?.meta.room)
    return nearest(own?[own]:candidates,p)
  }
  function opening(e,type,drag=false){
    const edge=edgeUnder(e)
    view.ghost()
    status()
    if(!edge||drag&&edge.dist>1.2) return
    const {dir,a,room,length}=edge,kind=type==='door'?$('#door-kind').value:type
    const width=kind==='door'?.9:kind==='window'?1.5:1.8,height=type==='door'?2.1:1.3,sill=type==='door'?0:.9
    const d=ui.free||e.altKey?edge.at:snap(edge.at,ui.grid??.1)
    const at=length<width+.2?length/2:clamp(d,width/2+.1,length-width/2-.1)
    const args={room:room.id,kind,edge:edge.edge,at,width,height,sill}
    const p=ui.plan,id='preview-'+p.openings.length
    const bad=length<width+.2||dragIssue({...p,openings:[...p.openings,{...args,id}]},catalogue,{opening:id})
    view.ghost([a[0]+at*dir[0],level().y+sill,a[1]+at*dir[1]],dir[0]?[width,height,.25]:[.25,height,width],0,'wall',!!bad)
    status(bad?t('墙面空间不足','Not enough clear wall'):width+' m',!!bad)
    if(!bad) return ['opening',args]
  }
  async function colour(button){
    const label=(button.querySelector('strong')??button).textContent.trim()
    const tile=button.querySelector('.swatch')??button
    swatches??=window.house.finishes()
    const {finishes}=await swatches
    return finishes.find(f=>[button.dataset.finish,button.dataset.id,tile.dataset.finish].includes(f.id))
      ??finishes.find(f=>[f.zh,f.en,f.id].some(s=>s&&(s===label||s===button.title)))
      ??finishes.find(f=>f.map&&tile.style.backgroundImage?.includes(f.map))
  }
  function paint(e,finish,fill){
    view.ghost()
    status()
    if(!finish) return
    const hit=view.point(e),surface=$('#surfaces [aria-pressed=true]')?.dataset.surface
    let target=finishAt(ui.plan,hit)
    const all=fill||e.shiftKey
    if(surface==='wall'||target?.key==='wall'){
      const edge=edgeUnder(e,hit)
      if(!edge||edge.dist>1.2&&!(all&&edge.room.id===hit?.meta.room)) return
      target={room:edge.room,key:'wall',edge:edge.edge}
    }
    if(!target||!finish.for.includes(target.key)) return
    const {room,key,edge}=target,id=finish.id
    const change=key==='floor'?{floor:id}:all?{wall:id,walls:{}}:{walls:{...room.walls,[edge]:id}}
    const label=key==='floor'?t('地板','Floor'):all?t('整间','Whole room'):t('墙 ','Wall ')+(edge+1)
    status((room.name||room.id)+' · '+label+' · '+t(finish.zh,finish.en))
    const path=[...room.poly,room.poly[0]],points=key==='wall'&&!all?path.slice(edge,edge+2):path
    outline.setAttribute('points',points.map(([x,z])=>view.project([x,level().y+.035,z])).join(' '))
    outline.style.stroke=finish.color
    readout.style.setProperty('--paint',finish.color)
    readout.classList.add('painting')
    return ['set',{...ui.plan,rooms:ui.plan.rooms.map(r=>r===room?{...r,...change}:r)}]
  }
  function bind(root,type){
    let suppress
    root.addEventListener('click',e=>{
      if(!suppress) return
      suppress=false
      e.preventDefault()
      e.stopImmediatePropagation()
    },true)
    root.addEventListener('pointerdown',e=>{
      const b=type?root:e.target.closest('button')
      if(!b||e.button!==0||e.isPrimary===false||cleanup||view.walk.active) return
      suppress=false
      const id=e.pointerId
      let moved=false,fill=false,timer,last,finish,anchor
      const over=ev=>$('#stage').contains(document.elementFromPoint(ev.clientX,ev.clientY))
      const preview=ev=>{
        if(!over(ev)){view.ghost();status();return}
        return type?opening(ev,type,true):paint(ev,finish,fill)
      }
      const hold=ev=>{
        clearTimeout(timer)
        anchor=last=ev
        timer=setTimeout(()=>{fill=true;if(moved) preview(last)},450)
      }
      if(!type){
        hold(e)
        colour(b).then(f=>{finish=f;if(moved&&cleanup===stop) preview(last)})
      }
      const stop=()=>{
        clearTimeout(timer)
        b.onpointerup=b.onpointermove=b.onpointercancel=b.onlostpointercapture=null
        cleanup=null
        if(!moved) return
        suppress=true
        document.body.classList.remove('carrying')
        view.ghost()
        status()
      }
      b.setPointerCapture(id)
      cleanup=stop
      b.onpointermove=ev=>{
        if(ev.pointerId!==id) return
        if(!moved){
          if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<7) return
          if(!type&&ev.pointerType==='touch'&&getComputedStyle(b).touchAction==='pan-x'&&
            e.clientY-ev.clientY<=Math.abs(ev.clientX-e.clientX)) return
          cleanup=null
          cancel()
          cleanup=stop
          moved=true
          document.body.classList.add('carrying')
        }
        last=ev
        if(!type&&!fill&&Math.hypot(ev.clientX-anchor.clientX,ev.clientY-anchor.clientY)>10) hold(ev)
        preview(ev)
      }
      b.onpointerup=ev=>{
        if(ev.pointerId!==id) return
        const command=moved&&preview(ev)
        stop()
        if(command) return run(...command)
      }
      b.onpointercancel=b.onlostpointercapture=stop
    })
  }
  for(const type of ['door','window']) bind($('[data-tool="'+type+'"]'),type)
  bind($('#swatches'))
  return {opening,stop:()=>cleanup?.()}
}
