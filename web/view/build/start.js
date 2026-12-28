import {ask} from '../ask.js'
import {empty,normalize,suggest} from '../../core/index.js'
import {home,own} from '../../data.js'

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

// A house without a picture shows its floors from above
const size=p=>p.rooms.filter(r=>!r.void&&!r.open).reduce((s,r)=>s+Math.abs(r.poly.reduce((a,[x,z],i)=>{const [u,v]=r.poly[(i+1)%r.poly.length];return a+x*v-u*z},0))/2,0)
const PAINT={living:'#f3d9a4',bedroom:'#cfdcf0',bathroom:'#bfe0dd',kitchen:'#f0c9a8',outdoor:'#bcd99a',study:'#d9cdea'}
function drawing(plan){
  const make=(tag,set)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(set)) e.setAttribute(k,v);return e}
  const all=plan.rooms.flatMap(r=>r.poly),x0=Math.min(...all.map(q=>q[0])),x1=Math.max(...all.map(q=>q[0])),z0=Math.min(...all.map(q=>q[1])),z1=Math.max(...all.map(q=>q[1])),w=x1-x0,h=z1-z0,n=plan.levels.length
  const svg=make('svg',{viewBox:`${-.6} ${-.6} ${n*(w+1)+.2} ${h+1.2}`,class:'floors','aria-hidden':'true'})
  plan.levels.forEach((l,k)=>{for(const r of plan.rooms) if(r.level===l.id&&!r.void) svg.append(make('polygon',{points:r.poly.map(([x,z])=>(x-x0+k*(w+1))+','+(z-z0)).join(' '),style:`fill:${PAINT[r.use]??'#efe6d2'};stroke:#4a371a;stroke-width:.12`}))})
  return svg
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
  const offered=[]
  let listed
  function card(h){
    const b=Object.assign(document.createElement('button'),{type:'button',className:'show-house'}),make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
    b.dataset.house=h.id
    const said=x=>typeof x==='string'?x:x?t(x.zh??x.en,x.en??x.zh):'',floors=h.floors??h.data?.levels.length,area=h.area??Math.round(size(h.data))
    const title=make('strong',said(h.name)||t(h.zh,h.en)),words=make('small',said(h.words))
    // What an agent wrote for its person stays as written
    if(h.name){title.dataset.raw='';words.dataset.raw=''}
    b.append(h.picture?Object.assign(new Image(480,320),{src:new URL(h.picture,home).href,alt:'',loading:'lazy'}):drawing(h.data),title,
      make('span',area+' m² · '+t(floors+' 层',floors+(floors>1?' floors':' floor'))),words)
    b.onclick=async()=>{
      b.disabled=true
      const had=ui.plan.rooms.length
      try{
        const plan=h.data??await own(h.plan)
        if((await run('set',{...plan,name:said(h.name)||t(h.zh,h.en)})).ok){
          dialog.close()
          if(had) notice('换好了。按复原可以回到原来的房子','Changed. Undo brings the old house back')
        }
      }catch{notice('这间没有打开，请再试一次','This house did not open. Try again')}
      b.disabled=false
    }
    return b
  }
  async function showHouses(){
    const box=$('#start-houses')
    for(const e of ui.all('.from-one')) e.hidden=ui.plan.rooms.length>0
    if(!listed) try{listed=(await own('plans/houses.json')).houses;for(const h of listed) if(!h.picture||h.area==null) h.data=normalize(await own(h.plan))}catch{listed=null}
    box.replaceChildren(...[...offered,...listed??[]].map(card))
  }
  // Layouts an agent made for its person: [{name,words,plan}]. They come before the show houses. open: show them now.
  ui.offer=(list,{open=true}={})=>{
    const made=list.map((h,i)=>({id:h.id??'offer-'+(i+1),name:h.name??h.plan.name,words:h.words,picture:h.picture,data:normalize(h.plan)}))
    offered.splice(0,offered.length,...made)
    if(open) $('#start-ready').onclick()
    return {ok:true,offered:made.map(h=>h.id)}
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
  $('#swap-layout').onclick=()=>{editor.cancel();$('#start-ready').onclick()}
  ask(ui,editor)
}
