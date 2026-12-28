import {traditional} from '../core/hant.js'
import * as core from '../core/index.js'
import {start} from '../agent.js'
import {createView} from './scene.js'
import {icons} from './icons.js'
import {base} from './materials.js'
import {editing} from './edit.js'
import {catalogueDrawer} from './catalogue.js'
import {files} from './files.js'
import {starters} from './build/start.js'
import {own} from '../data.js'
import {stock} from '../core/design/stock.js'
import {tryLiving} from './build/round.js'
import {handCommands} from './build/commands.js'

const $=s=>document.querySelector(s), all=s=>document.querySelectorAll(s)
const mobile=matchMedia('(max-width:760px)')
// Traditional, Simplified, English: what the browser speaks, or what was chosen last
let script=(()=>{
  try {const s=localStorage.getItem('dollhouse.language');if (['hant','hans','en'].includes(s)) return s} catch {}
  const l=navigator.language??''
  return /^zh-(tw|hk|mo|hant)/i.test(l)?'hant':/^zh/i.test(l)?'hans':'en'
})(), undoScript
let language=script==='en'?'en':'zh',tab='catalogue',surface='floor',view,plan,editor,desk,timeout,problems=[]
const t=(zh,en)=>language==='zh'?zh:en
const name=a=>a?.[language]||a?.name||a?.id||''
const el=(tag,text,cls)=>{
  const e=document.createElement(tag)
  if (text!=null) e.textContent=text
  if (cls) e.className=cls
  return e
}
const button=(text,action)=>Object.assign(el('button',text),{onclick:action})
const pressed=(e,on)=>e.setAttribute('aria-pressed',!!on)
function options(select,list,value) {
  const old=value??select.value
  select.replaceChildren(...list.map(([k,v])=>new Option(v,k)))
  if (list.some(([k])=>k===old)) select.value=old
}
function notice(zh,en) {
  const note=$('#note')
  note.textContent=t(zh,en)??zh
  note.hidden=false
  clearTimeout(timeout)
  timeout=setTimeout(()=>note.hidden=true,3600)
}
async function run(method,...args) {
  try {
    const result=await view.edit(method,...args)
    if (result?.ok===false) {
      const first=result.problems?.find(p=>p.level==='error')?.message
      notice(first?.zh??result.error,first?.en??result.error)
    }
    return result??{ok:true}
  } catch(e) {
    notice(e.message,e.message)
    return {ok:false}
  }
}
function panel(id,toggle=false) {
  const close=toggle && tab===id && !document.body.classList.contains('closed')
  if (tab!==id) editor?.cancel()
  tab=id
  for (const s of all('section')) s.hidden=s.id!==id
  for (const b of all('[data-tab]')) pressed(b,b.dataset.tab===id && !close)
  pressed($('#review'),id==='issues' && !close)
  pressed($('#bake'),id==='lighting' && !close)
  document.body.classList.toggle('closed',close)
  $('#collapse').setAttribute('aria-expanded',!close)
  if (id==='lighting' && !close) desk?.list()
  view?.request()
}
function translate() {
  document.documentElement.lang={hant:'zh-Hant',hans:'zh-Hans',en:'en'}[script]
  $('#language').textContent={hant:'简',hans:'EN',en:'繁'}[script]
  for (const e of all('[data-t]')) e.textContent=t(...e.dataset.t.split('|'))
  for (const e of all('[data-label]')) {
    const label=t(...e.dataset.label.split('|'))
    e.setAttribute('aria-label',label)
    e.title=label
  }
  for (const e of all('[data-placeholder]')) e.placeholder=t(...e.dataset.placeholder.split('|'))
}
async function read(file,fallback) {
  try {return await own('public/'+file,32*1024**2)} catch(e) {
    if (e.status!==404) throw e
    notice('本地素材还未就绪','Local assets are not ready')
    return fallback
  }
}
async function main() {
  window.dollhouseStarted=true
  icons()
  translate()
  if (script==='hant') undoScript=traditional()
  const [catalogue,finishes]=await Promise.all([
    read('catalogue.json',{categories:[],items:[]}),read('finishes.json',{finishes:[]})
  ])
  Object.assign(stock,{catalogue,finishes})
  const assets=new Map(catalogue.items.map(a=>[a.id,a]))
  const ui={$,all,t,el,button,pressed,name,options,assets,run,notice,panel,mobile,check:p=>core.check(p,catalogue),
    finishes:finishes.finishes,open:(...args)=>desk.open(...args),get plan(){return plan},get view(){return view},get tab(){return tab},
    drawing:()=>!!editor?.tool,addingRoom:()=>editor?.addingRoom,camera,bake:result=>desk?.active(result)}
  function progress(n,total) {
    const line=$('#load-line')
    line.hidden=!n
    line.style.width=(100*(total-n+.25)/total)+'%'
  }
  view=createView($('#view'),core,catalogue,finishes,{plan:planChanged,camera,notice,progress,
    bake:ui.bake,addingRoom:ui.addingRoom,drawing:ui.drawing})
  desk=files(ui)
  editor=editing(ui)
  starters(ui,editor)
  const stopRound=tryLiving(ui,editor)

  const drawer=catalogueDrawer(ui,catalogue,editor)
  ui.recent=drawer.record
  ui.fit=drawer.fit
  function swatches() {
    const global=['outside','trim','roof'].includes(surface)
    $('#finish-room').hidden=global
    $('#roof-options').hidden=surface!=='roof'
    $('#roof-kind').value=plan.roof.kind
    for (const b of all('[data-surface]')) pressed(b,b.dataset.surface===surface)
    const room=plan.rooms.find(r=>r.id===$('#finish-room').value)
    const selected=({trim:plan.trim,outside:plan.outside.wall,roof:plan.roof.finish})[surface]??room?.[surface]
    function choose(id) {
      if (surface==='roof') return run('roof',{finish:id})
      if (surface==='trim') return run('set',{...plan,trim:id})
      if (surface==='outside') return run('set',{...plan,outside:{...plan.outside,wall:id}})
      if (room) run('finish',room.id,{[surface]:id})
    }
    const eligible=f=>f.for?.includes(surface) || (surface==='outside' || surface==='roof') && f.for?.includes('wall')
    $('#swatches').replaceChildren(...finishes.finishes.filter(eligible).map(a=>{
      const cell=el('div',null,'tile'),pick=button('',()=>choose(a.id))
      const preview=el('span',null,'swatch')
      preview.style.backgroundColor=a.color
      if (a.map) preview.style.backgroundImage='url("'+new URL(a.map,base).href+'")'
      pressed(pick,selected===a.id)
      pick.append(preview,el('strong',name(a)))
      pick.title=[a.licence,a.source,a.credit].filter(Boolean).join(' · ')
      const credit=el(/^https?:\/\//i.test(a.url??'')?'a':'div',null,'credit')
      credit.append(el('span',[a.licence,a.source].filter(Boolean).join(' · ')))
      if (credit.tagName==='A') Object.assign(credit,{href:a.url,rel:'noopener noreferrer',target:'_blank'})
      cell.append(pick,credit)
      return cell
    }))
  }
  function camera(shot) {
    for (const b of all('[data-view]')) pressed(b,shot.view===b.dataset.view)
    const walking=shot.view==='walk'
    $('#walking').hidden=!walking
    $('#dock').hidden=walking
    for (const b of all('[data-height]')) pressed(b,+b.dataset.height===(shot.height??1.55))
    if (walking) {
      editor?.cancel()
      $('#view').focus({preventScroll:true})
    }
    $('#level').value=shot.level??''
    const levels=floors(),index=levels.findIndex(l=>l.id===shot.level)
    for(const [id,limit] of [['up',levels.length-1],['down',0]]){
      const b=$('#floor-'+id)
      b.hidden=levels.length<2||walking
      b.disabled=index===limit
    }
    $('#room').value=typeof shot.view==='string' && plan?.rooms.some(r=>r.id===shot.view)?shot.view:''
    if ($('#room').value) {$('#finish-room').value=shot.view;editor?.room(shot.view);swatches();drawer.fit()}
  }
  function clock() {
    const total=Math.round(+$('#hour').value*60)
    $('#clock').value=[Math.floor(total/60),total%60].map(n=>String(n).padStart(2,'0')).join(':')
    $('#degrees').value=$('#turn').value+'°'
  }
  function issues() {
    $('#count').textContent=problems.length||''
    const list=$('#problems')
    list.replaceChildren()
    if (!problems.length) list.append(el('p',t('没有发现问题','No problems found')))
    for (const p of problems) {
      const row=el('div',null,'entry')
      const msg=p.message[language]??p.message.en??p.code
      const ids=p.ids.filter(Boolean)
      row.append(button(ids.join(' · ')+' — '+msg,()=>editor.focus(ids)))
      if (p.fix) row.append(button(t('修复','Fix'),()=>run('do',[p.fix])))
      list.append(row)
    }
  }
  function planChanged(p) {
    const old=plan
    plan=p
    $('#name').value=p.name
    $('#hour').value=p.light.hour
    $('#turn').value=p.light.turn
    clock()
    if (old && old!==p && JSON.stringify([old.rooms,old.openings,old.items,old.stairs,old.levels,old.wall,old.outside,old.roof,old.trim,old.columns])===
        JSON.stringify([p.rooms,p.openings,p.items,p.stairs,p.levels,p.wall,p.outside,p.roof,p.trim,p.columns])) return
    const rooms=p.rooms.filter(r=>!r.void).map(r=>[r.id,r.name||r.id])
    stopRound()
    options($('#level'),[['',t('全部楼层','All levels')],...floors().map((l,i)=>[l.id,t((i+1)+' 层','Level '+(i+1))])])
    options($('#room'),[['',t('全部房间','All rooms')],...rooms])
    options($('#finish-room'),rooms)
    camera(view.shot)
    swatches()
    if (!old?.rooms.length && p.rooms.length && !editor.addingRoom) editor.cancel()
    editor.update()
    problems=core.check(plan,catalogue)
    issues()
  }
  for (const b of all('[data-tab]')) b.onclick=()=>panel(b.dataset.tab,mobile.matches)
  for (const b of all('[data-surface]')) b.onclick=()=>{
    surface=b.dataset.surface
    if (surface==='roof'||surface==='outside') look('exterior')
    else if (view.shot.view==='exterior' && surface!=='trim') look('dollhouse')
    swatches()
  }
  $('#collapse').onclick=()=>panel(tab,true)
  $('#review').onclick=()=>panel('issues',true)
  $('#bake').onclick=()=>panel('lighting',true)
  $('#finish-room').onchange=()=>{swatches();drawer.fit()}
  $('#roof-kind').onchange=e=>run('roof',{kind:e.target.value})
  $('#language').onclick=()=>{
    script={hant:'hans',hans:'en',en:'hant'}[script]
    language=script==='en'?'en':'zh'
    try {localStorage.setItem('dollhouse.language',script)} catch {}
    undoScript?.()
    undoScript=null
    translate()
    drawer.categories()
    if (plan) planChanged(plan)
    if (tab==='lighting') desk.list()
    if (script==='hant') undoScript=traditional()
  }
  $('#name').onchange=e=>run('set',{...plan,name:e.target.value})
  for (const id of ['undo','redo']) $('#'+id).onclick=()=>run(id)
  for (const id of ['hour','turn']) {
    const slider=$('#'+id)
    slider.oninput=()=>{
      clock()
      view.previewLight(id,+slider.value)
    }
    slider.onchange=()=>run('light',{[id]:+slider.value})
  }
  function look(v,level) {
    stopRound()
    editor.cancel()
    const room=v==='walk'?$('#room').value||editor.currentRoom:undefined
    if (v==='walk' && mobile.matches && !document.body.classList.contains('closed')) panel(tab,true)
    run('look',{view:v,room,level:v==='exterior'?undefined:level||undefined})
  }
  for (const b of all('[data-view]')) b.onclick=()=>look(b.dataset.view,$('#level').value)
  $('#leave').onclick=()=>look('dollhouse')
  for (const b of all('[data-height]')) b.onclick=()=>{
    view.walk.height(+b.dataset.height)
    view.shot.height=+b.dataset.height
    camera(view.shot)
  }
  $('#level').onchange=e=>look(view.shot.view==='top'?'top':'dollhouse',e.target.value)
  function floors(){return [...(plan?.levels??[])].sort((a,b)=>a.y-b.y)}
  for(const [id,d] of [['up',1],['down',-1]]) $('#floor-'+id).onclick=()=>{
    const list=floors(),i=list.findIndex(l=>l.id===view.shot.level)
    const level=list[i<0?(d===1?1:0):i+d]
    if(level) look(view.shot.view==='top'?'top':'dollhouse',level.id)
  }
  for(const b of all('[data-walls]')) b.onclick=()=>{
    for(const other of all('[data-walls]')) pressed(other,other===b)
    view.wallMode(b.dataset.walls)
  }
  $('#room').onchange=e=>look(e.target.value||'dollhouse',$('#level').value)
  drawer.categories()
  panel('catalogue',mobile.matches)
  await start(view,{catalogue,finishes})
  handCommands(window.house,catalogue)
  // For an agent on this page: layouts for its person to choose from
  window.house.offer=(list,options)=>ui.offer(list,options)
  const {loadError}=await window.house.help()
  if (loadError) await missing(loadError)
  if (plan && !plan.rooms.length && !mobile.matches) panel('build')
  // Building or living. Where together/ serves the page, several people can share one house.
  await (await import('../together.js')).start(ui,editor)
}
// The house could not be read. Say so: an empty plot looks like a broken page, or like a house that was lost.
function missing({error}) {
  const card=el('div'),words=el('small',error),again=button(t('再试一次','Try again'))
  card.id='missing'
  card.setAttribute('role','alert')
  again.className='primary'
  card.append(el('h2',t('房子没有载入','The house did not load')),words,again)
  document.body.append(card)
  document.documentElement.dataset.house='missing'
  return new Promise(done=>{
    const stop=()=>{card.remove();delete document.documentElement.dataset.house;clearInterval(watch);done()}
    // An agent may bring the house by itself
    const watch=setInterval(()=>{if (plan?.rooms.length) stop()},300)
    again.onclick=async()=>{
      again.disabled=true
      try {await run('set',await own('plans/studio.json'))} catch(e) {words.textContent=e.message}
      again.disabled=false
    }
    // A link that is damaged: this page still has its own house, or an empty plot to begin on
    if (/[#&]p=|[?&]plan=/.test(location.href)) card.append(button(t('从空地开始','Start on an empty plot'),stop))
  })
}
main().catch(e=>{
  // The cover of a Space tells it
  document.documentElement.dataset.failed=e.message
  console.error(e)
  $('#note').hidden=false
  $('#note').textContent=e.message
})
