import {attribution} from './core/credits.js'
import {setLiveHistory} from './agent.js'
import {register, answer} from './webmcp.js'
import {preview} from './ui/proposal.js'
export {ghosts} from './ui/proposal.js'

const edits = ['set','room','opening','stairs','add','move','remove','finish','light','switch','render','roof','run','around','split','join','loft','do','undo','redo']
const chinese = () => (document.documentElement.lang || navigator.language).startsWith('zh')
const say = (zh,en) => chinese() ? zh : en
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
const fail = error => ({ok:false,error:error.message || String(error)})

async function request(path,body) {
  const r = await fetch(path,body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})
  const data = r.status === 204 ? {} : await r.json()
  if (!r.ok) throw Object.assign(Error(data.error),{status:r.status})
  return data
}

function panel() {
  const box = document.createElement('aside')
  box.id = 'house-live'
  box.setAttribute('aria-label',say('一起编辑','Live editing'))
  box.style.cssText = 'position:fixed;z-index:300;right:12px;top:calc(144px + env(safe-area-inset-top));display:flex;flex-wrap:wrap;align-items:center;max-width:calc(100vw - 24px);max-height:75dvh;overflow:auto;background:#fffaf1;color:#312e29;border:1px solid #d5ccbe;border-radius:16px;box-shadow:0 3px 16px #33271524;padding:6px;font:14px/1.45 system-ui;box-sizing:border-box'
  const compact = box.style.cssText
  function expand(active) {
    box.style.cssText = compact + (active ?
      ';top:auto;bottom:calc(12px + env(safe-area-inset-bottom));width:368px;max-height:calc(100dvh - 24px - env(safe-area-inset-bottom) - env(safe-area-inset-top));align-content:flex-start' : '')
  }
  document.body.append(box)
  const label = document.createElement('div')
  label.setAttribute('role','status')
  label.style.cssText = 'max-width:320px;padding:4px 8px;overflow-wrap:anywhere'
  function button(title,fn,primary=false) {
    const b = document.createElement('button')
    b.type = 'button'
    b.style.cssText = 'border:none;border-radius:12px;min-width:44px;min-height:44px;margin:2px;padding:0 12px;font:inherit;cursor:pointer;'+
      (primary?'background:#07685d;color:white':'background:#ebe4d9;color:#312e29')
    b.textContent = title
    b.onclick = fn
    box.append(b)
    return b
  }
  return {box,label,button,expand}
}

export async function follow(api,id) {
  if (!/^[0-9a-f]{20}$/.test(id)) throw Error('Invalid house id')
  const path = '/api/houses/'+id, raw = {...api}, ui = panel()
  let row, stream, stopped=false, redo=[], pending=Promise.resolve(), library, backup, status
  const serial = fn => {
    const result = pending.then(fn).catch(e=>{
      ui.label.textContent = say('未储存。','Not saved. ')+e.message
      return fail(e)
    })
    pending = result.then(()=>{})
    return result
  }
  function stop() {
    if (stopped) return
    stopped = true
    stream?.close()
    if (backup) URL.revokeObjectURL(backup.href)
    for (const name of edits) api[name] = raw[name]
    ui.box.remove()
    if (row) setLiveHistory(api,false)
    delete api.live
    const url = new URL(location.href)
    url.searchParams.delete('house')
    history.replaceState(null,'',url)
  }
  function show() {
    ui.box.replaceChildren(ui.label)
    ui.label.textContent = say('一起编辑','Live')
    ui.expand(!!row.proposal)
    if (row.proposal) {
      library ??= raw.catalogue().then(r=>r.items??[]).catch(()=>[])
      preview(ui,row,library,say,(action,revision)=>serial(()=>{
        if (!row.proposal || revision!==row.revision) return fail('This proposal has changed.')
        return send('/'+action,{},revision)
      }))
    }
    if (backup) ui.box.append(backup)
    ui.button(say('停止连线','Disconnect'),stop)
    status = ui.label.textContent
  }
  async function receive(next,local=false) {
    if (stopped || row && next.revision<=row.revision) return
    if (!row || !same(row.plan,next.plan) || local) {
      if (!same((await raw.get()).plan,next.plan)) {
        const result = await raw.set(next.plan)
        if (!result.ok) throw Error(result.error)
      }
      if (!local) redo=[]
    }
    if (stopped) return
    if (!row) setLiveHistory(api,true)
    row = next
    api.live = {id,revision:row.revision,pending:!!row.proposal,stop}
    show()
  }
  async function send(action,data,revision=row.revision) {
    if (stopped) return fail('Disconnected')
    try {
      await receive(await request(path+action,{...data,revision,by:'human'}),true)
      if (action==='/accept') redo=[]
      return {ok:true,revision:row.revision}
    } catch(e) {
      const copy = data.plan
      if (stopped) return fail(e)
      // A competing proposal can leave the saved plan unchanged while the local draft differs.
      if (copy) await raw.set(row.plan)
      if (e.status===409) {
        const latest = await request(path).catch(()=>null)
        if (latest) await receive(latest)
      }
      ui.label.textContent = e.status===409 ? say('房子已变动。请先看新版。','Someone edited first. Review the new plan.') :
        say('未储存，请检查连线。','Not saved. Check the connection.')
      if (copy) {
        if (backup) {
          URL.revokeObjectURL(backup.href)
          backup.remove()
        }
        const [catalogue,finishes] = await Promise.all([raw.catalogue(),raw.finishes()])
        if (stopped) return fail(e)
        const draft = {...copy,...attribution(copy,catalogue.items??[],finishes.finishes??[])}
        const a = backup = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(draft)],{type:'application/json'}))
        a.download = 'my-edits.json'
        a.textContent = say('下载我的修改','Save my edits')
        a.style.cssText = 'display:inline-block;line-height:44px;padding:0 8px'
        ui.box.append(a)
      }
      return fail(e)
    }
  }
  for (const name of edits) {
    api[name] = (...args)=>serial(async()=>{
      if (!row || stopped) return fail('Wait for the live house to load.')
      if (name==='do' && ['stats','quality'].includes(args[0])) return raw.do(...args)
      if (name==='undo') {
        const last = row.plan, result = await send('/undo',{})
        if (result.ok) redo.push(last)
        return result
      }
      if (name==='redo') {
        if (!redo.length) return fail('Nothing to redo.')
        const result = await send('',{plan:redo.at(-1)})
        if (result.ok) redo.pop()
        return result
      }
      const result = await raw[name](...args)
      if (!result.ok) return result
      const plan = (await raw.get()).plan
      if (same(plan,row.plan)) return {...result,revision:row.revision}
      const saved = await send('',{plan})
      if (saved.ok) redo=[]
      return {...result,...saved}
    })
  }
  await serial(async()=>{
    await receive(await request(path))
    stream = new EventSource(path+'/events')
    stream.addEventListener('house',e=>serial(()=>receive(JSON.parse(e.data))))
    stream.addEventListener('reply',e=>{
      if (!stopped) window.dispatchEvent(new CustomEvent('house:reply',{detail:JSON.parse(e.data)}))
    })
    stream.addEventListener('screenshot',e=>serial(async()=>{
      const shot = JSON.parse(e.data)
      if (stopped || shot.revision!==row.revision) return
      const looked = await raw.look({view:shot.view})
      if (!looked.ok) return
      const picture = await raw.screenshot({width:960,height:640})
      if (picture.ok) await request(path+'/screenshot',{token:shot.token,revision:shot.revision,url:picture.url}).catch(()=>{})
    }))
    stream.onerror = ()=>{ui.label.textContent=say('重新连线中','Reconnecting')}
    stream.onopen = ()=>{ui.label.textContent=status}
  })
  if (!row) {
    ui.box.append(ui.label)
    ui.button(say('停止连线','Disconnect'),stop)
  }
  return api.live
}

const installed = new WeakSet()
export async function connect(api) {
  if (installed.has(api)) return
  installed.add(api)
  api.answer = answer
  const url = new URL(location.href), id = url.searchParams.get('house')
  if (id && !url.hash.startsWith('#p=')) await follow(api,id)
  await register(api,follow)
}

if (typeof document!=='undefined') {
  const ready = () => {
    if (!window.house || document.documentElement.dataset.ready!=='true') return false
    connect(window.house).catch(console.error)
    return true
  }
  if (!ready()) {
    const observer = new MutationObserver(()=>{if (ready()) observer.disconnect()})
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ready']})
  }
}
