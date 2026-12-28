import {resolveObjectURL} from 'node:buffer'
import test from 'node:test'
import assert from 'node:assert/strict'
import {follow} from '../../web/live.js'
import {answer, register} from '../../web/webmcp.js'
import {start} from '../../web/agent.js'
import {readFileSync} from 'node:fs'

const load = file => JSON.parse(readFileSync(new URL('../../web/public/'+file+'.json',import.meta.url)))
const id = '0123456789abcdef0123'
const tick = () => new Promise(resolve=>setImmediate(resolve))
const ok = data => ({ok:true,json:async()=>structuredClone(data)})

test('WebMCP registers the service schemas, opens the chosen house and returns pictures',async t=>{
  const registrations = []
  Object.defineProperty(globalThis.navigator,'modelContext',{value:{registerTool:x=>registrations.push(x)},configurable:true})
  t.after(()=>delete navigator.modelContext)
  const inputSchema = {type:'object',properties:{}}
  t.mock.method(globalThis,'fetch',async (url,{body})=>{
    const {method,params} = JSON.parse(body)
    assert.equal(url,'/mcp')
    if (method==='tools/list') return ok({result:{tools:[{name:'start_house',inputSchema,annotations:{},description:'Start with a person'}]}})
    if (params.name==='answer_person') return ok({result:{structuredContent:{matched:true},content:[{type:'image',data:'pic'}]}})
    return ok({result:{structuredContent:{id}}})
  })
  globalThis.history = {replaceState(){}}
  await register({get:async()=>({plan:{rooms:[]}})},async (_,key)=>assert.equal(key,id))
  assert.deepEqual(registrations[0].inputSchema,inputSchema)
  assert.equal((await registrations[0].execute({})).structuredContent.id,id)
  assert.equal((await answer('why bake')).images[0].data,'pic')
})

test('Live edits, proposed ghosts, undo, stale SSE and conflict recovery on the real agent',async t=>{
  const catalogue=load('catalogue'), finishes=load('finishes')
  const view = {apply(){},stats:()=>({calls:8}),quality:level=>({level})}
  const api = await start(view,{catalogue,finishes,plan:{rooms:[{id:'den',use:'living',poly:[[0,0],[5,0],[5,4],[0,4]]}]}})
  const nodes = [], draw = []
  const make = tag=>{
    const el = {tag,children:[],style:{},isConnected:true,setAttribute(k,v){this[k]=v},remove(){},append(...list){this.children.push(...list)},
      replaceChildren(...list){this.children=list},getContext:()=>new Proxy({}, {get:(_,key)=>(...args)=>draw.push([key,...args])})}
    nodes.push(el)
    return el
  }
  globalThis.document = {documentElement:{lang:'en'},body:make('body'),createElement:make}
  globalThis.location = {href:'http://localhost/?house='+id}
  globalThis.history = {replaceState(){}}
  let events,closed=false
  globalThis.EventSource = class {
    constructor(path) {assert.equal(path,'/api/houses/'+id+'/events'); events=this}
    addEventListener(name,fn){this[name]=fn}
    close(){closed=true}
  }
  t.after(()=>{for (const k of ['document','location','history','EventSource']) delete globalThis[k]})
  let row={id,revision:1,plan:(await api.get()).plan}, conflict=false
  const sent=[]
  t.mock.method(globalThis,'fetch',async (path,opts)=>{
    if (!opts?.body) return ok(row)
    const data=JSON.parse(opts.body)
    sent.push(data)
    assert.equal(data.by,'human')
    if (conflict) {
      row={id,revision:row.revision+1,plan:row.plan,proposal:{plan:{...row.plan,name:'Updated elsewhere'}}}
      return {ok:false,status:409,json:async()=>({error:'changed'})}
    }
    assert.equal(data.revision,row.revision)
    const plan=path.endsWith('/accept')?row.proposal.plan:path.endsWith('/discard')?row.plan:
      path.endsWith('/undo')?{...row.plan,items:[]}:data.plan
    row={id,revision:row.revision+1,plan}
    return ok(row)
  })
  await follow(api,id)
  assert.equal(api.live.revision,1)
  assert.ok((await api.add({room:'den',asset:'ph-sofa-02',against:'north'})).ok)
  assert.equal(sent[0].revision,1)
  const previous=structuredClone(row)
  row={...row,revision:3,proposal:{plan:{...row.plan,items:[]},protected:[row.plan.items[0].id]}}
  await events.house({data:JSON.stringify(row)})
  await tick()
  assert.equal((await api.get()).plan.items.length,1)
  assert.ok(draw.some(([op])=>op==='strokeRect'))
  assert.ok(draw.some(([op,a,,w])=>op==='strokeRect' && a===-1.807/2 && w===1.807))
  assert.ok(nodes.some(el=>el.textContent==='Change what you placed?'))
  const status=nodes.find(el=>el.role==='status')
  events.onerror()
  assert.equal(status.textContent,'Reconnecting')
  events.onopen()
  assert.equal(status.textContent,'Change what you placed?')
  assert.equal((await api.do('stats')).calls,8)
  assert.equal((await api.do('quality','light')).level,'light')
  assert.equal(sent.length,1)
  assert.equal(api.live.pending,true)
  const buttons = action=>nodes.filter(el=>el['data-action']===action).at(-1)
  const firstAccept=buttons('accept')
  await Promise.all([buttons('discard').onclick(),firstAccept.onclick()])
  assert.equal(sent.length,2)
  assert.equal((await api.get()).plan.items.length,1)
  assert.equal(api.live.pending,false)
  row={...row,revision:5,proposal:{plan:{...row.plan,items:[]}}}
  await events.house({data:JSON.stringify(row)})
  await firstAccept.onclick()
  assert.equal(sent.length,2)
  await buttons('accept').onclick()
  assert.equal((await api.get()).plan.items.length,0)
  await events.house({data:JSON.stringify(previous)})
  assert.equal(api.live.revision,6)
  await api.undo()
  assert.equal(api.live.revision,7)
  conflict=true
  const before=(await api.get()).plan
  assert.equal((await api.do([{cmd:'light',hour:17},{cmd:'add',room:'den',asset:'ph-sofa-02',against:'north'}])).ok,false)
  assert.deepEqual((await api.get()).plan,before)
  assert.equal(api.live.revision,8)
  assert.equal(api.live.pending,true)
  const backup=nodes.find(el=>el.download==='my-edits.json')
  assert.ok(backup)
  const recovery=JSON.parse(await resolveObjectURL(backup.href).text())
  assert.equal(recovery.light.hour,17)
  assert.ok(recovery.credits.some(a=>a.ids.includes('ph-sofa-02')))
  conflict=false
  await buttons('accept').onclick()
  assert.equal((await api.get()).plan.name,'Updated elsewhere')
  assert.equal((await api.redo()).ok,false)
  assert.equal(api.live.revision,9)
  api.live.stop()
  assert.ok(closed)
  assert.equal(api.live,undefined)
  assert.equal((await api.undo()).ok,false,'Disconnected history contains transport snapshots')
  await events.house({data:JSON.stringify({...previous,revision:100})})
  assert.equal((await api.get()).plan.name,'Updated elsewhere')
})
