import assert from 'node:assert/strict'
import {test,before,after} from 'node:test'
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {request as raw} from 'node:http'
import {serve} from '../../together/local.mjs'
import {place,words} from '../../web/core/people.js'

const plan=JSON.parse(await readFile(new URL('../../web/plans/loft.json',import.meta.url)))
let server,base,folder,clock=Date.now()
before(async()=>{
  folder=await mkdtemp(join(tmpdir(),'together-'))
  server=await serve({port:0,folder,now:()=>clock})
  base='http://127.0.0.1:'+server.address().port
})
after(async()=>{server.closeAllConnections();server.close();await rm(folder,{recursive:true})})
const ask=async(path,{key,body,method=body?'POST':'GET',headers={}}={})=>{
  const r=await fetch(base+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(key?{authorization:'Bearer '+key}:{}),...headers},body:body && JSON.stringify(body)})
  return {status:r.status,data:await r.json().catch(()=>null),headers:r.headers}
}
const open=async(name='Ann')=>(await ask('/api/rooms',{body:{plan,person:{name,kind:'greycat'}}})).data
const act=(house,key,action,args)=>ask(`/api/rooms/${house}/do`,{key,body:{action,args}})
async function state(house,key,want='house') {
  const stop=new AbortController(),r=await fetch(`${base}/api/rooms/${house}/events`,{headers:{authorization:'Bearer '+key},signal:stop.signal})
  if (!r.ok) return {status:r.status}
  const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
  let text=''
  for (;;) {
    const {value,done}=await reader.read()
    if (done) return null
    text+=value
    const m=new RegExp('event: '+want+'\\ndata: (.*)\\n\\n').exec(text)
    if (m) {stop.abort();return JSON.parse(m[1])}
  }
}
async function guest(h,name,kind='golden') {
  const {invite}=(await act(h.room,h.key,'invite',{name})).data
  return (await ask(`/api/rooms/${h.room}/join`,{body:{invite,person:{name,kind}}})).data
}
const rpc=(key,method,params,id=1)=>ask('/mcp',{key,body:{jsonrpc:'2.0',id,method,params}})
const tool=async(key,name,args={})=>(await rpc(key,'tools/call',{name,arguments:args})).data.result

test('an invitation lets one named person in, once',async()=>{
  const h=await open(),{invite}=(await act(h.room,h.key,'invite',{name:'Bo'})).data
  const b=await ask(`/api/rooms/${h.room}/join`,{body:{invite,person:{name:'Bo'}}})
  assert.equal(b.status,200)
  assert.ok(b.data.me)
  const again=(await ask(`/api/rooms/${h.room}/join`,{body:{invite,person:{name:'Eve'}}})).data
  assert.equal(again.waiting,true)
  assert.equal((await state(h.room,h.key)).people.length,2)
})
test('without one, a person waits outside and sees nothing until let in',async()=>{
  const h=await open(),e=(await ask(`/api/rooms/${h.room}/join`,{body:{person:{name:'Eve'}}})).data
  assert.deepEqual(await state(h.room,e.key,'waiting'),{waiting:true})
  assert.equal((await act(h.room,e.key,'say',{text:'hi'})).status,403)
  const [k]=(await state(h.room,h.key)).knocks
  assert.equal(k.name,'Eve')
  assert.equal((await act(h.room,h.key,'admit',{id:k.id})).status,200)
  const inside=await state(h.room,e.key)
  assert.equal(inside.people.length,2)
  assert.equal(inside.knocks,undefined)
  assert.equal(inside.invites,undefined)
})
test('a refused person and a removed one are out, with their agents',async()=>{
  const h=await open(),e=(await ask(`/api/rooms/${h.room}/join`,{body:{person:{name:'Eve'}}})).data
  await act(h.room,h.key,'refuse',{id:(await state(h.room,h.key)).knocks[0].id})
  assert.equal((await state(h.room,e.key)).status,401)
  const b=await guest(h,'Bo'),{key}=(await ask(`/api/rooms/${h.room}/agent`,{key:b.key,method:'POST'})).data
  assert.ok((await tool(key,'look_around')).structuredContent.you)
  assert.equal((await act(h.room,h.key,'remove',{who:b.me})).status,200)
  assert.equal((await act(h.room,b.key,'say',{text:'hi'})).status,401)
  assert.equal((await rpc(key,'tools/list')).status,401)
})
test('only the host opens the door, and only by hand',async()=>{
  const h=await open(),b=await guest(h,'Bo')
  for (const [a,args] of [['invite',{name:'X'}],['door',{mode:'link'}],['remove',{who:h.me}],['house',{plan}]]) assert.equal((await act(h.room,b.key,a,args)).status,403,a)
  assert.equal((await ask('/api/rooms/'+h.room,{key:b.key,method:'DELETE'})).status,403)
  const {key}=(await ask(`/api/rooms/${h.room}/agent`,{key:h.key,method:'POST'})).data
  for (const name of ['invite','admit','door','remove']) assert.equal((await rpc(key,'tools/call',{name,arguments:{}})).data.error.code,-32602)
  await act(h.room,h.key,'door',{mode:'link'})
  assert.ok((await ask(`/api/rooms/${h.room}/join`,{body:{person:{name:'Cy'}}})).data.me)
})
test('an old invitation no longer opens',async()=>{
  const h=await open(),{invite}=(await act(h.room,h.key,'invite',{name:'Bo'})).data
  clock+=8*86400000
  assert.equal((await ask(`/api/rooms/${h.room}/join`,{body:{invite,person:{name:'Bo'}}})).data.waiting,true)
})
test('one changes one\'s own colours and status, nobody else\'s',async()=>{
  const h=await open(),b=await guest(h,'Bo')
  await act(h.room,b.key,'look',{kind:'collie',colours:{coat:'#AA3355'},who:h.me,id:h.me})
  await act(h.room,b.key,'status',{text:'<b>baking</b> \u202e bread'})
  const [ann,bo]=(await state(h.room,h.key)).people
  assert.deepEqual([ann.kind,ann.colours],['greycat',{}])
  assert.deepEqual([bo.kind,bo.colours.coat,bo.status],['collie','#aa3355','b baking /b bread'])
  assert.equal((await act(h.room,b.key,'look',{colours:{coat:'red;}'}})).status,400)
  assert.equal((await act(h.room,b.key,'look',{colours:{__proto__x:'#aa3355'}})).status,400)
})
test('a message reaches one person and no other',async()=>{
  const h=await open(),b=await guest(h,'Bo'),c=await guest(h,'Cy')
  assert.equal((await act(h.room,h.key,'message',{to:'Bo',text:'soup at six'})).status,200)
  assert.equal((await state(h.room,b.key)).mail[0].text,'soup at six')
  assert.equal(JSON.stringify(await state(h.room,c.key)).includes('soup'),false)
  await act(h.room,b.key,'mute',{who:h.me})
  assert.equal((await act(h.room,h.key,'message',{to:b.me,text:'again'})).status,403)
})
test('nothing secret is ever sent out or kept in the clear',async()=>{
  const h=await open(),b=await guest(h,'Bo'),{key}=(await ask(`/api/rooms/${h.room}/agent`,{key:b.key,method:'POST'})).data
  const files=await Promise.all((await readdir(folder)).map(f=>readFile(join(folder,f),'utf8'))),shown=JSON.stringify(await state(h.room,h.key))
  for (const secret of [h.key,b.key,key]) assert.equal([shown,...files].some(s=>s.includes(secret)),false)
  assert.equal(/"key"/.test(shown),false)
})
test('an agent lives there: looks, walks, writes, reads, changes colour',async()=>{
  const h=await open(),b=await guest(h,'Bo'),{key}=(await ask(`/api/rooms/${h.room}/agent`,{key:b.key,method:'POST'})).data
  const hello=(await rpc(key,'initialize',{protocolVersion:'2025-06-18'})).data.result
  assert.equal(hello.protocolVersion,'2025-06-18')
  assert.equal((await rpc(key,'tools/list')).data.result.tools.length,18)
  await act(h.room,h.key,'message',{to:b.me,text:'come and see the loft'})
  const seen=(await tool(key,'look_around')).structuredContent
  assert.equal(seen.messages_waiting,1)
  assert.equal(seen.others[0].name,'Ann')
  assert.equal((await tool(key,'read_messages')).structuredContent.messages[0].text,'come and see the loft')
  assert.equal((await tool(key,'read_messages')).structuredContent.messages.length,0)
  assert.equal((await state(h.room,b.key)).mail[0].read,undefined)
  assert.equal((await tool(key,'set_look',{kind:'shiba',coat:'#336699'})).isError,undefined)
  assert.equal((await tool(key,'set_status',{text:'watering'})).isError,undefined)
  const room=seen.rooms.at(-1).id,went=(await tool(key,'go_to',{room})).structuredContent
  assert.equal(went.room,room)
  clock+=went.seconds*1000+1500
  assert.equal((await tool(key,'look_around')).structuredContent.you.walking_there,undefined)
  assert.equal((await tool(key,'send_message',{to:'Ann',text:'coming'})).structuredContent.sent,true)
  assert.equal((await state(h.room,h.key)).mail.at(-1).by,'agent')
  await act(h.room,b.key,'pause',{})
  assert.equal((await tool(key,'say',{text:'x'})).structuredContent.refused,'paused')
  await ask(`/api/rooms/${h.room}/agent`,{key:b.key,method:'DELETE'})
  assert.equal((await rpc(key,'ping')).status,401)
})
test('the 2026-07-28 protocol works without a handshake',async()=>{
  const h=await open(),{key}=(await ask(`/api/rooms/${h.room}/agent`,{key:h.key,method:'POST'})).data,v='2026-07-28'
  const _meta={'io.modelcontextprotocol/protocolVersion':v,'io.modelcontextprotocol/clientCapabilities':{}}
  const go=(method,params={},headers={})=>ask('/mcp',{key,headers:{'mcp-protocol-version':v,'mcp-method':method,...headers},body:{jsonrpc:'2.0',id:1,method,params:{...params,_meta}}})
  assert.ok((await go('server/discover')).data.result.supportedVersions.includes(v))
  assert.equal((await go('tools/call',{name:'look_around',arguments:{}},{'mcp-name':'look_around'})).data.result.resultType,'complete')
  assert.equal((await go('tools/call',{name:'say',arguments:{text:'x'}},{'mcp-name':'wave'})).data.error.code,-32020)
  assert.equal((await go('initialize')).status,404)
  assert.equal((await ask('/mcp',{body:{}})).status,401)
  assert.equal((await ask('/mcp',{key,headers:{origin:'https://elsewhere.example'},body:{}})).status,403)
})
test('two walkers never end on one spot, and everyone sees the same way',async()=>{
  const h=await open(),b=await guest(h,'Bo'),c=await guest(h,'Cy')
  const room=(await state(h.room,h.key)).people[0]
  for (const k of [h.key,b.key,c.key]) assert.equal((await act(h.room,k,'go',{at:room.at})).status,200)
  const all=(await state(h.room,h.key)).people
  for (const p of all) for (const q of all) if (p!==q) assert.ok(Math.hypot(...p.at.map((n,i)=>n-q.at[i]))>.55)
  const p=all[1]
  assert.deepEqual(place(p,p.since+1e6).at,p.way.at(-1))
})
test('too much at once is slowed down, and a failed change leaves nothing',async()=>{
  const h=await open()
  const codes=[]
  for (let i=0;i<24;i++) codes.push((await act(h.room,h.key,'say',{text:'n'+i})).status)
  assert.ok(codes.includes(429))
  clock+=61000
  // A choice of one's own, so that nothing moves by itself meanwhile
  await act(h.room,h.key,'do',{what:'sleep'})
  const before=(await state(h.room,h.key)).room.rev
  assert.equal((await act(h.room,h.key,'go',{room:'nowhere'})).status,404)
  assert.equal((await act(h.room,h.key,'constructor',{})).status,404)
  assert.equal((await state(h.room,h.key)).room.rev,before)
})
test('a changed house keeps everyone on a floor, and a closed one is gone',async()=>{
  const h=await open(),b=await guest(h,'Bo'),next=JSON.parse(await readFile(new URL('../../web/plans/studio.json',import.meta.url)))
  assert.equal((await act(h.room,h.key,'house',{plan:next})).status,200)
  assert.equal((await act(h.room,b.key,'go',{person:'Ann'})).status,200)
  assert.equal((await act(h.room,h.key,'house',{plan:{rooms:[]}})).status>=400,true)
  assert.equal((await act(h.room,h.key,'say',{text:'still here'})).status,200)
  assert.equal((await ask('/api/rooms/'+h.room,{key:h.key,method:'DELETE'})).status,200)
  assert.equal((await state(h.room,b.key)).status,404)
})
test('another page cannot reach the local server',async()=>{
  assert.equal((await ask('/api/rooms',{headers:{origin:'https://elsewhere.example'},body:{plan}}).catch(()=>({status:403}))).status,403)
  const code=await new Promise(ok=>raw({port:server.address().port,host:'127.0.0.1',path:'/',headers:{host:'evil.example'}},r=>ok(r.statusCode)).end())
  assert.equal(code,421)
  assert.equal((await fetch(base+'/..%2f..%2fpackage.json')).status,404)
  assert.match(await (await fetch(base+'/')).text(),/<html data-together /)
})
test('written words are cleaned',()=>{
  assert.equal(words(' a\u0000b\n<i>\u202ec ',20),'a b i c')
  assert.throws(()=>words('x'.repeat(9),8))
})
test('whoever does the same ends up side by side, in every show house',async()=>{
  const {readdirSync,readFileSync}=await import('node:fs'),people=await import('../../web/core/people.js'),{normalize}=await import('../../web/core/plan.js')
  const catalogue=JSON.parse(readFileSync(new URL('../../web/public/catalogue.json',import.meta.url))),dir=new URL('../../web/plans/',import.meta.url)
  for (const file of readdirSync(dir).filter(f=>f.endsWith('.json') && f!=='houses.json')) {
    const plan=normalize(JSON.parse(readFileSync(new URL(file,dir)))),ways=people.map(plan,catalogue)
    for (const what of ['play','rest','read','eat','dance','exercise']) {
      const room=people.found({id:'x',name:'h',plan,now:0}),[a,b]=['A','B'].map(name=>people.enter(room,ways,people.looks({name}),name,0))
      if (!ways.activities.some(x=>x.what===what)) continue
      people.act(room,ways,a.id,'do',{what},1e6,'agent')
      assert.deepEqual(people.act(room,ways,b.id,'do',{what},2e6,'agent').with,['A'],file+' '+what)
      assert.equal(a.doing.thing,b.doing.thing)
      assert.ok(Math.hypot(...a.doing.at.map((n,i)=>n-b.doing.at[i]))>=.44,file+' '+what)
    }
  }
})
test('joining, stopping and a high five',async()=>{
  const h=await open(),b=await guest(h,'Bo')
  assert.equal((await act(h.room,b.key,'do',{with:'Ann'})).status,409)
  assert.equal((await act(h.room,h.key,'do',{what:'read'})).status,200)
  assert.deepEqual((await act(h.room,b.key,'do',{with:'Ann'})).data.with,['Ann'])
  let [ann,bo]=(await state(h.room,b.key)).people
  assert.equal(ann.doing.thing,bo.doing.thing)
  await act(h.room,h.key,'go',{room:'kitchen'})
  assert.equal((await act(h.room,b.key,'stop')).status,200)
  ;[ann,bo]=(await state(h.room,b.key)).people
  assert.equal(ann.doing ?? bo.doing,undefined)
  assert.equal((await act(h.room,b.key,'five',{to:'Ann'})).status,409)
  clock+=60000
  assert.equal((await act(h.room,b.key,'five',{to:'Ann'})).status,200)
  ;[ann,bo]=(await state(h.room,b.key)).people
  assert.equal(ann.gesture.at,bo.gesture.at)
  assert.equal((await act(h.room,b.key,'do',{what:'fly'})).status,400)
})
test('a gesture is seen by all at one moment, also while sitting, and turns to whom it is meant for',async()=>{
  const h=await open(),b=await guest(h,'Bo'),both=async()=>[(await state(h.room,h.key)).people,(await state(h.room,b.key)).people]
  assert.equal((await act(h.room,h.key,'do',{what:'read'})).status,200)
  const place=(await state(h.room,h.key)).people[0].doing
  assert.deepEqual((await act(h.room,h.key,'emote',{what:'laugh'})).data.shown,'laugh')
  const [mine,theirs]=await both()
  assert.deepEqual(mine[0].gesture,theirs[0].gesture)
  assert.deepEqual([theirs[0].gesture.name,theirs[0].gesture.what],['emote','laugh'])
  assert.deepEqual(theirs[0].doing,place)
  await act(h.room,b.key,'stop')
  clock+=60000
  const did=(await act(h.room,b.key,'emote',{what:'hug',to:'Ann'})).data
  assert.equal(did.to,'Ann')
  assert.equal((await both())[0].find(p=>p.name==='Bo').gesture.to,h.me)
  for (const args of [{what:'fly'},{what:'constructor'},{},{what:'hug',to:'Bo'}]) assert.ok((await act(h.room,b.key,'emote',args)).status>=400)
  const {key}=(await ask(`/api/rooms/${h.room}/agent`,{key:h.key,method:'POST'})).data
  assert.equal((await tool(key,'emote',{what:'bow',to:'Bo'})).structuredContent.shown,'bow')
  assert.equal((await tool(key,'emote',{what:'fly'})).structuredContent.refused,'arguments')
})
test('a person chooses among eight, the small things come by themselves',async()=>{
  const h=await open(),me=async()=>(await state(h.room,h.key)).people[0]
  assert.equal((await me()).mode,'auto')
  assert.equal((await act(h.room,h.key,'do',{what:'water'})).status,403)
  assert.equal((await act(h.room,h.key,'do',{what:'sleep'})).status,200)
  assert.equal((await me()).mode,'sleep')
  // What the person chose, the agent leaves alone
  const {key}=(await ask(`/api/rooms/${h.room}/agent`,{key:h.key,method:'POST'})).data
  assert.equal((await tool(key,'do_activity',{activity:'dance'})).structuredContent.refused,'chosen')
  assert.equal((await act(h.room,h.key,'do',{what:'auto'})).status,200)
  assert.equal((await tool(key,'do_activity',{activity:'dance'})).structuredContent.activity,'dance')
  assert.equal((await me()).mode,'auto')
})
test('left alone, it finds things to do, and walks from one to the next',async()=>{
  const {readFileSync}=await import('node:fs'),people=await import('../../web/core/people.js'),{normalize}=await import('../../web/core/plan.js')
  const p=normalize(plan),ways=people.map(p,JSON.parse(readFileSync(new URL('../../web/public/catalogue.json',import.meta.url))))
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647,room=people.found({id:'x',name:'h',plan:p,now:0}),a=people.enter(room,ways,people.looks({name:'A'}),'a',0,true)
  let last=a.at,began
  const did=new Set()
  for (let t=0;t<3600000;t+=200) {
    if (people.waits(room,t)) {people.pass(room,ways,t,random);if (began) assert.ok(a.since-t>=700,'gets up first');began=true}
    const w=place(a,t),step=Math.hypot(...w.at.map((n,i)=>n-last[i]))
    assert.ok(step<.5,'no jump: '+step+' '+a.doing?.what)
    last=w.at
    if (w.there && a.doing) did.add(a.doing.what)
  }
  assert.ok(did.size>=10,[...did].join())
  assert.equal(did.has('out'),false)
})
test('a tap on a thing does what one does with it, out goes through the door and back',async()=>{
  const people=await import('../../web/core/people.js'),h=await open(),me=async()=>(await state(h.room,h.key)).people[0]
  const tv=plan.items.find(i=>/tv/.test(i.asset)),bed=plan.items.find(i=>/bed$|bed-/.test(i.asset) && !/bedside/.test(i.asset)),tub=plan.items.find(i=>/bathtub/.test(i.asset))
  for (const [thing,what] of [[tv,'play'],[bed,'sleep'],[tub,'bath']]) {
    const did=(await act(h.room,h.key,'do',{thing:thing.id})).data
    assert.equal(did.activity,what,thing.asset+' '+JSON.stringify(did))
    clock+=60000
  }
  assert.equal((await act(h.room,h.key,'do',{what:'out'})).status,200)
  clock+=60000
  let p=await me()
  assert.equal(p.doing.kind,'out')
  assert.ok(people.place(p,clock).there)
  const outside=people.place(p,clock).at
  await act(h.room,h.key,'do',{what:'read'})
  p=await me()
  assert.deepEqual(p.way[0],outside)
  assert.equal((await act(h.room,h.key,'do',{thing:'nothing'})).status,404)
})
test('a coffee machine and whatever plays music are there to be used, and so are windows and the way out',async()=>{
  const catalogue=JSON.parse(await readFile(new URL('../../web/public/catalogue.json',import.meta.url))),{act,arrives,enter,found,looks,map}=await import('../../web/core/people.js')
  const court=JSON.parse(await readFile(new URL('../../web/plans/pocket-court.json',import.meta.url))),ways=map(court,catalogue),loft=map(plan,catalogue)
  const machine=court.items.find(i=>i.asset==='mk-coffee-machine'),[first,second]=ways.activities.find(x=>x.what==='coffee').slots
  assert.equal(ways.uses(machine.id).what,'coffee')
  assert.ok(first.machine && first.host===machine.on)
  // Right before it, facing it, at arm's length
  assert.ok(Math.abs(first.at[0]-machine.at[0])<.02 && first.reach>.3 && first.reach<.5)
  assert.ok(second.help)
  assert.equal(loft.uses(plan.items.find(i=>i.asset==='dc-boombox').id).what,'music')
  const pane=ways.activities.find(x=>x.what==='window'),out=ways.activities.find(x=>x.what==='out')
  assert.equal(ways.opening([pane.centre[0],court.levels.find(l=>l.id===pane.slots[0].level).y+1.3,pane.centre[1]]),pane.thing)
  assert.equal(ways.uses(pane.thing).what,'window')
  assert.equal(ways.uses(out.thing).what,'out')
  assert.equal(ways.opening([-40,1,-40]),undefined)
  // Asked in the middle of a stair, it goes to the end of it and on from there
  const room=found({name:'Home',plan:court,now:0}),p=enter(room,ways,looks({name:'Ann'}),'k',0,true)
  act(room,ways,p.id,'do',{what:'sleep'},1000,'agent')
  assert.notEqual(p.level,court.rooms.find(r=>r.id===machine.room).level)
  for (let t=1500;t<arrives(p);t+=400) {
    const copy=structuredClone(room)
    assert.equal(act(copy,ways,p.id,'do',{thing:machine.id},t,'person').activity,'coffee')
  }
})
