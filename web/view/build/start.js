import {ask} from '../ask.js'
import {empty,normalize,suggest} from '../../core/index.js'
import {readJSON} from '../../data.js'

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
  // Pictures are fetched when someone opens the list, not before
  let shown
  async function showHouses(){
    const box=$('#start-houses')
    if(shown) return
    shown=true
    try{
      const {houses}=await readJSON(await fetch('./plans/houses.json'),2**20)

      box.replaceChildren(...houses.map(h=>{
        const b=Object.assign(document.createElement('button'),{type:'button',className:'show-house'})
        b.dataset.house=h.id
        const picture=Object.assign(new Image(480,320),{src:'./'+h.picture,alt:'',loading:'lazy'})
        const name=Object.assign(document.createElement('strong'),{textContent:t(h.zh,h.en)})
        const size=Object.assign(document.createElement('span'),{textContent:h.area+' m² · '+t(h.floors+' 层',h.floors+(h.floors>1?' floors':' floor'))})
        const words=Object.assign(document.createElement('small'),{textContent:t(h.words.zh,h.words.en)})
        b.append(picture,name,size,words)
        b.onclick=async()=>{
          b.disabled=true
          try{
            const plan=await readJSON(await fetch('./'+h.plan),4*2**20)
            if((await run('set',{...plan,name:t(h.zh,h.en)})).ok) dialog.close()
          }catch{notice('这间没有打开，请再试一次','This house did not open. Try again')}
          b.disabled=false
        }
        return b
      }))
    }catch{shown=false;box.replaceChildren()}
  }
  $('#start-draw').onclick=()=>{ui.panel('build');editor.activate('room')}
  for(const mode of ['ask','ready']) $('#start-'+mode).onclick=()=>{
    $('#start-ask-form').hidden=mode!=='ask'
    dialog.setAttribute('aria-labelledby',mode==='ready'?'ready-title':'ask-label')
    $('#start-rooms').hidden=mode!=='ready'
    dialog.showModal()
    if(mode==='ready') showHouses()
    if(mode==='ask') $('#ask-text').focus()
  }
  for(const b of ui.all('[data-ready-room]')) b.onclick=async()=>{
    const p=readyRoom(b.dataset.readyRoom,b.textContent,[...assets.values()])
    if(!p) return notice('还没有可用的家具','Furniture is not available yet')
    if((await run('set',p)).ok) dialog.close()
  }
  ask(ui,editor)
}
