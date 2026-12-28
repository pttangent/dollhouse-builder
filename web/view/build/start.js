import {ask} from '../ask.js'
import {empty,normalize,suggest} from '../../core/index.js'

export function readyRoom(use,name,catalogue){
  const room={id:'home',use,name,poly:[[0,0],[5,0],[5,4],[0,4]]}
  const plan=normalize({...empty(),name,rooms:[room],openings:[
    {kind:'door',room:'home',edge:2,at:1},{kind:'window',room:'home',edge:0,at:1.5,width:1.8}
  ]})
  const {commands}=suggest(plan,catalogue,{room:'home'})
  if(!commands?.length) return
  plan.items=commands.filter(c=>c.cmd==='add').map(({cmd,...item})=>item)
  return normalize(plan)
}

export function starters(ui,editor){
  const {$,t,run,notice,assets}=ui
  const dialog=$('#start-dialog')
  $('#new-plot').onclick=()=>{
    editor.cancel()
    $('#new-dialog').showModal()
  }
  $('#new-confirm').onclick=async()=>{
    if((await run('set',empty())).ok&&ui.mobile.matches) ui.panel('build',true)
  }
  $('#start-draw').onclick=()=>{ui.panel('build');editor.activate('room')}
  for(const mode of ['ask','ready']) $('#start-'+mode).onclick=()=>{
    $('#start-ask-form').hidden=mode!=='ask'
    dialog.setAttribute('aria-labelledby',mode==='ready'?'ready-title':'ask-label')
    $('#start-rooms').hidden=mode!=='ready'
    dialog.showModal()
    if(mode==='ask') $('#ask-text').focus()
  }
  for(const b of ui.all('[data-ready-room]')) b.onclick=async()=>{
    const p=readyRoom(b.dataset.readyRoom,b.textContent,[...assets.values()])
    if(!p) return notice('还没有可用的家具','Furniture is not available yet')
    if((await run('set',p)).ok) dialog.close()
  }
  ask(ui,editor)
}
