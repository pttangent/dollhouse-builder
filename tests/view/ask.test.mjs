import {test} from 'node:test'
import assert from 'node:assert/strict'
import {connection,endpointAddress,ask} from '../../web/view/ask.js'

const page='http://127.0.0.1:5190/?house=abc'
const address='https://chat.example.test/v1/chat/completions'
const key='temporary-test-credential',model='my-model'
const request={text:'  我的家\n想要下午的光  ',id:'abc',revision:3,selected:{item:'chair',room:'den'}}
const reply=(content,tool_calls)=>({ok:true,json:async()=>({choices:[{message:{content,tool_calls}}]})})
const call=(name,args)=>({type:'function',function:{name,arguments:JSON.stringify(args)}})

function memory(){
  const data=new Map()
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data}
}

test('the key is sent once, only in the chosen endpoint header, without redirects or a referrer',async t=>{
  const storage=memory(),endpoint=connection(page,()=>storage)
  endpoint.save({address,key,model})
  assert.equal(storage.data.size,0)
  assert.equal(connection(page,()=>storage).info,undefined)
  assert.equal(JSON.stringify(endpoint.info).includes(key),false)
  const signal=new AbortController().signal
  const fetch=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,address)
    assert.equal(options.signal,signal)
    assert.equal(options.redirect,'error')
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    assert.equal(options.headers.Authorization,'Bearer '+key)
    assert.ok(!options.body.includes(key))
    const body=JSON.parse(options.body)
    assert.equal(body.model,model)
    assert.deepEqual(JSON.parse(body.messages.at(-1).content),request)
    assert.ok(body.tools.find(x=>x.function.name==='move'))
    return reply('看看这里',[call('move',{id:'chair',at:[1,0,2]}),call('light',{hour:14})])
  })
  assert.deepEqual(await endpoint.send(request,signal),{text:'看看这里',commands:[
    {cmd:'move',id:'chair',at:[1,0,2]},{cmd:'light',hour:14}
  ]})
  assert.equal(fetch.mock.callCount(),1)
})

test('only explicit remembering survives another tab and switching addresses clears the credential',async t=>{
  const storage=memory(),make=()=>connection(page,()=>storage)
  make().save({address,key,model},true)
  const loaded=make()
  assert.equal(loaded.info.address,address)
  const sent=[]
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    sent.push([url,opts.headers.Authorization])
    return reply('Ready')
  })
  await loaded.send(request)
  const other='http://localhost:1234/v1/chat/completions'
  loaded.save({address:other,model})
  await loaded.send(request)
  assert.deepEqual(sent,[[address,'Bearer '+key],[other,undefined]])
  assert.equal(make().info,undefined)
  loaded.save({address,key,model},true)
  loaded.forget()
  assert.equal(storage.data.size,0)
  assert.equal(loaded.info,undefined)
  const blocked=connection(page,()=>{throw Error()})
  blocked.save({address,key,model})
  assert.equal(blocked.info.remember,false)
})

test('reject builder routes, insecure remote hosts, credentials in URLs and echoed keys',async t=>{
  for(const url of ['/api/houses','http://localhost:5190/v1','http://127.1:5190/','http://chat.example.test/',
    'https://user:secret@chat.example.test',address+'?key=secret',address+'#secret','data:text/plain,test'])
    assert.throws(()=>endpointAddress(url,page))
  const endpoint=connection(page,memory)
  endpoint.save({address,key,model})
  const responses=[reply(key),reply(null,[call('set',{plan:{name:key}})]),reply('No',[call('export',{})]),
    {ok:false,json:async()=>{throw Error(key)}}]
  t.mock.method(globalThis,'fetch',async()=>responses.shift())
  while(responses.length) await assert.rejects(endpoint.send(request),err=>!err.message.includes(key))
})

test('host and legacy listeners receive the original selection and text, can cancel, and cannot reply late',async()=>{
  const target=new EventTarget(),nodes={},$=id=>nodes[id]??={}
  const api={revision:3}
  target.house=api
  const original={window:globalThis.window,location:globalThis.location}
  Object.assign(globalThis,{window:target,location:new URL(page)})
  try{
    ask({$,t:(_,en)=>en},{selected:{id:'chair',room:'den'}})
    const send=()=>$('#start-ask-form').onsubmit({preventDefault(){}})
    $('#ask-text').value=request.text
    let signal,late
    const disconnect=api.onAsk((data,options)=>{
      assert.deepEqual(data,{...request,id:null})
      signal=options.signal
      late=options.reply
      return 'Answer'
    })
    send()
    await Promise.resolve()
    assert.equal($('#ask-reply').textContent,'Answer')
    assert.equal(signal.aborted,true)
    disconnect()
    send()
    await late('Ignored')
    assert.match($('#ask-reply').textContent,/No agent/)
    target.addEventListener('house:ask',e=>{
      e.preventDefault()
      assert.equal(e.detail.text,request.text)
      e.detail.reply('From extension')
    },{once:true})
    send()
    assert.equal($('#ask-reply').textContent,'From extension')
  }finally{Object.assign(globalThis,original)}
})

// Exercise the same form and ghost buttons without requiring a display or a socket.
test('a live house with a private endpoint only saves the approved draft and never the key',async t=>{
  const {start}=await import('../../web/agent.js')
  const saved={window:globalThis.window,document:globalThis.document,location:globalThis.location}
  t.after(()=>Object.assign(globalThis,saved))
  const localStorage=memory(),target=Object.assign(new EventTarget(),{localStorage})
  Object.assign(globalThis,{window:target,location:new URL(page)})
  const nodes=[],actions={},draws=[]
  function el(tag,textContent=''){
    const node=Object.assign(new EventTarget(),{tag,textContent,dataset:{},style:{},children:[],
      append(...items){this.children.push(...items)},prepend(){},before(){},after(){},focus(){},close(){},click(){return this.onclick?.()},
      replaceChildren(){this.children=[]},setAttribute(k,v){if(k==='data-action') actions[v]=this},
      querySelector(q){return q==='button'?this.children[0]:actions.accept},
      getContext(){return new Proxy({},{get:()=>()=>draws.push(tag)})}
    })
    nodes.push(node)
    return node
  }
  const $=id=>nodes.find(n=>n.id===id.slice(1))??Object.assign(el('div'),{id:id.slice(1)})
  const ui={$,el,t:(zh,en)=>en,assets:new Map()}
  const backing=await start({apply(p){ui.plan=p}},{catalogue:[],finishes:[],plan:{
    rooms:[{id:'den',by:'human',poly:[[0,0],[5,0],[5,4],[0,4]]}]
  }})
  // The simulated transport owns history. Only the client sees live metadata.
  const api=target.house={...backing,live:{id:'abc',revision:3}}
  const original=await api.get(),commit=api.do
  const outgoing=[]
  api.do=(commands,guard)=>{outgoing.push(JSON.stringify(commands));return commit(commands,guard)}
  api.preview??=async commands=>{
    assert.deepEqual(commands,[{cmd:'remove',id:'den'}])
    return {ok:true,plan:{...structuredClone(ui.plan),rooms:[]}}
  }
  globalThis.document={head:el('head'),createElement:el}
  const form=$('#start-ask-form')
  form.ownerDocument=document
  form.append(el('button'))
  ask(ui,{currentRoom:'den'})
  const press=text=>nodes.find(e=>e.textContent===text).click()
  const send=async()=>{
    $('#ask-text').value='One change'
    form.onsubmit({preventDefault(){}})
    await new Promise(resolve=>setImmediate(resolve))
  }
  const replies=[reply('Try this',[call('remove',{id:'den'})]),reply(key),reply('Try again',[call('remove',{id:'den'})])]
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    requests.push([url,opts])
    if(url===address) return replies.shift()
    return {ok:true}
  })
  $('#ask-address').value=address
  $('#ask-model').value=model
  $('#ask-key').value=key
  press('Connect')
  assert.equal($('#ask-key').value,'')
  await send()
  assert.match($('#ask-preview').children[0].textContent,/what you placed/)
  assert.ok(draws.length)
  assert.deepEqual(await api.get(),original)
  assert.equal(outgoing.length,0)
  await actions.discard.click()
  assert.deepEqual(await api.get(),original)
  await send()
  assert.ok(!$('#ask-reply').textContent.includes(key))
  await send()
  await actions.accept.click()
  assert.equal((await api.get()).plan.rooms.length,0)
  assert.equal(outgoing.length,1)
  assert.equal((await api.undo()).ok,true)
  assert.deepEqual(await api.get(),original)
  press('Forget address and key')
  await send()
  $('#ask-stop').click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.filter(([url])=>url!==address).length,2)
  const publicData=[outgoing,requests.filter(([url])=>url!==address),await api.get(),await api.save(),await api.export('plan')]
  assert.equal(JSON.stringify(publicData).includes(key),false)
  assert.equal(localStorage.data.size,0)
})
