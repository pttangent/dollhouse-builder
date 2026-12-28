import assert from 'node:assert/strict'
import {test,before,after} from 'node:test'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../../together/local.mjs'

const plan=JSON.parse(await readFile(new URL('../../web/plans/loft.json',import.meta.url)))
let server,base,folder,clock=Date.now()
before(async()=>{folder=await mkdtemp(join(tmpdir(),'agent-'));server=await serve({port:0,folder,now:()=>clock});base='http://127.0.0.1:'+server.address().port})
after(async()=>{server.closeAllConnections();server.close();await rm(folder,{recursive:true})})
const post=async(path,key,body)=>(await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},body:JSON.stringify(body??{})})).json()
const raw=(key,name,args={})=>post('/mcp',key,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}).then(r=>r.result)
const tool=async(...a)=>(await raw(...a)).structuredContent
async function two() {
  const h=await post('/api/rooms',null,{plan,person:{name:'Ann',kind:'orangecat'}}),R='/api/rooms/'+h.room,act=(k,action,args)=>post(R+'/do',k,{action,args})
  await act(h.key,'door',{mode:'link'})
  const g=await post(R+'/join',null,{person:{name:'Bo',kind:'blackcat'}})
  return {R,act,h,g,a:(await post(R+'/agent',h.key)).key,b:(await post(R+'/agent',g.key)).key}
}
test('an agent that comes by gets only what is new, and nobody else\'s letters',async()=>{
  const {a,b,g,h}=await two(),start=await tool(a,'whats_new'),other=(await tool(b,'whats_new')).cursor
  assert.deepEqual(start.events,[])
  await tool(b,'say',{text:'soup is ready'})
  await tool(b,'send_message',{to:'Ann',text:'a secret'})
  await tool(b,'do_activity',{activity:'read'})
  clock+=1000
  const news=await tool(a,'whats_new',{since:start.cursor}),kinds=news.events.map(e=>e.kind)
  for (const k of ['said','message','activity']) assert.ok(kinds.includes(k),k)
  assert.ok(news.events.every(e=>e.n>start.cursor && e.who!==h.me))
  const letter=news.events.find(e=>e.kind==='message')
  assert.deepEqual([letter.text,letter.who],['a secret',g.me])
  assert.equal((await tool(a,'whats_new',{since:news.cursor})).events.length,0)
  // The writer does not hear about it, and no reader number leaks
  const mine=JSON.stringify(await tool(b,'whats_new',{since:other}))
  assert.equal(mine.includes('secret') || mine.includes('"only"'),false)
  await tool(a,'send_message',{to:'Bo',text:'yes',reply_to:letter.id})
  assert.equal((await tool(b,'read_messages')).messages.at(-1).reply_to,letter.id)
  assert.equal((await tool(a,'send_message',{to:'Bo',text:'x',reply_to:'m99999'})).refused,'reply')
})
test('someone away for very long is told so',async()=>{
  const {a,b,act,g}=await two(),{cursor}=await tool(a,'whats_new')
  for (let i=0;i<420;i++) {if (i%18===0) clock+=61000;await act(g.key,'status',{text:'n'+i})}
  const news=await tool(a,'whats_new',{since:cursor})
  assert.ok(news.missed>0 && news.events.length<=400)
})
test('a preview tells and changes nothing',async()=>{
  const {a,R,h}=await two(),where=async()=>JSON.stringify((await tool(a,'look_around')).you)
  await post(R+'/do',h.key,{action:'do',args:{what:'auto'}})
  const before=await where(),p=await tool(a,'do_activity',{activity:'sleep',preview:true})
  assert.equal(p.preview,true)
  assert.equal(p.would.activity,'sleep')
  assert.ok(p.would.room && p.would.thing && p.would.walk_seconds>=0)
  assert.equal(await where(),before)
  assert.equal((await tool(a,'go_to',{room:'nowhere',preview:true})).refused,'where')
})
test('the floor as a picture, and only the near things on request',async()=>{
  const {a}=await two(),r=await raw(a,'see_floor'),image=r.content.find(c=>c.type==='image')
  assert.equal(image.mimeType,'image/png')
  const bytes=Buffer.from(image.data,'base64')
  assert.equal(bytes.subarray(1,4).toString(),'PNG')
  assert.equal(bytes.readUInt32BE(16),r.structuredContent.width)
  assert.equal(r.structuredContent.png,undefined)
  assert.ok(r.structuredContent.people.some(p=>p.you))
  if (process.env.SHOW) await writeFile(process.env.SHOW,bytes)
  const all=await tool(a,'look_around'),near=await tool(a,'look_around',{near:true})
  assert.ok(near.things.length<all.things.length && near.things.length>0)
  assert.equal(new Set(near.things.map(t=>t.room)).size,1)
  assert.ok(all.things.some(t=>t.does==='sleep'))
})
