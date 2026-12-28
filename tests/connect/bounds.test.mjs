import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {start} from '../../web/agent.js'
import {connection} from '../../web/view/ask.js'

const reply=text=>({ok:true,body:new Blob([text]).stream(),json:async()=>JSON.parse(text)})

test('packed plans are bounded after decompression and share no query credentials',async t=>{
  const data=gzipSync(JSON.stringify({rooms:[],name:'a'.repeat(4*1024*1024)}))
  globalThis.window={location:{href:'http://localhost/?house=other&key=private#p='+data.toString('base64url')}}
  t.after(()=>delete globalThis.window)
  const h=await start({apply(){}},{catalogue:[]})
  assert.match((await h.help()).loadError?.error??'',/large/i)
  const url=new URL((await h.save()).url)
  assert.equal(url.search,'')
  assert.ok(url.hash.startsWith('#p='))
})

test('endpoint replies are bounded before parsing even without a declared size',async t=>{
  const endpoint=connection('http://localhost:5190/',()=>null)
  endpoint.save({address:'https://example.test/reply',model:'test',key:'fake-test-string'})
  const content='a'.repeat(2*1024*1024)
  t.mock.method(globalThis,'fetch',async()=>reply(JSON.stringify({choices:[{message:{content}}]})))
  await assert.rejects(endpoint.send({text:'Hello'}))
})

test('a malformed tool reply cannot echo a saved key through an exception',async t=>{
  const endpoint=connection('http://localhost:5190/',()=>null)
  const key='fake-test-string'
  endpoint.save({address:'https://example.test/reply',model:'test',key})
  const message={tool_calls:[{function:{name:'move',arguments:key}}]}
  t.mock.method(globalThis,'fetch',async()=>reply(JSON.stringify({choices:[{message}]})))
  await assert.rejects(endpoint.send({text:'Hello'}),e=>!e.message.includes(key))
})
