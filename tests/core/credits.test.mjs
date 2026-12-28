import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {crc32} from 'node:zlib'
import {start} from '../../web/agent.js'
import {papers} from '../../web/core/papers/index.js'
import {suggest} from '../../web/core/suggest.js'
import {catalogue,studio} from './papers-fixtures.mjs'

const finishes=[{id:'fs-lawn',source:'Garden',licence:'CC BY-NC 4.0',credit:'Gardener'}]
const plan={...studio,outside:{ground:'fs-lawn'},commercial:true,credits:['Forged']}
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const check=text=>{
  for(const value of ['CC BY-NC','dc-chair','Collection','fs-lawn','Gardener']) assert.ok(text.includes(value),value)
  assert.ok(!text.includes('Forged'))
}

test('download, portable link, PNG and offline bake carry catalogue attribution',async t=>{
  const view={apply(){},screenshot:()=>png}
  const h=await start(view,{catalogue,plan,finishes:[...finishes,...['ash','lime','tile'].map(id=>({id,licence:'CC0'}))]})
  assert.equal((await h.help()).loadError,undefined)
  const saved=await h.export('plan')
  const data=JSON.parse(await resolveObjectURL(saved.url).text())
  assert.equal(data.commercial,false)
  check(JSON.stringify(data.credits))
  const restored=await h.set(data)
  assert.ok(restored.ok)
  assert.equal((await h.get()).plan.credits,undefined)
  const image=Buffer.from((await h.screenshot()).url.split(',')[1],'base64')
  const size=image.readUInt32BE(33)
  assert.equal(image.toString('ascii',37,41),'iTXt')
  assert.equal(image.readUInt32BE(41+size),crc32(image.subarray(37,41+size)))
  check(image.toString('utf8',41,41+size))
  const link=await h.save()
  check(JSON.stringify(link.credits))
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')})
  const bake=await h.bake()
  check(await resolveObjectURL(bake.url).text())
})

test('all standalone drawings and schedule downloads include attribution, including finishes',()=>{
  const book=papers(plan,catalogue,{lang:'en',finishes})
  for(const sheet of book.sheets) check(sheet.svg)
  for(const table of Object.values(book.csv)) check(table)
  check(book.dxf)
})

test('commercial suggestions reject noncommercial assets even with an incorrect label',()=>{
  const input={rooms:[{id:'r',use:'living',poly:[[0,0],[6,0],[6,5],[0,5]]}]}
  const items=[{...catalogue.items.at(-1),id:'dh-sofa',licence:'CC0',rooms:['living'],seats:2}]
  assert.ok(suggest(input,{items},{room:'r'}).commands.length)
  const result=suggest(input,{items},{room:'r',licence:'CC0'})
  assert.equal(result.commands?.length??0,0)
})

test('commercial finishes use the same restricted-prefix rule as the catalogue',async()=>{
  const {palette}=await import('../../web/core/design/rooms.js')
  const materials=['fs-grass','plain'].map(id=>({id,for:['ground'],licence:'CC0'}))
  assert.equal(palette({licence:'CC0',avoid:[],colours:[]},materials).ground,'plain')
})

test('licence notices cover the included decoders',async()=>{
  const {readFile}=await import('node:fs/promises')
  const notice=await readFile(new URL('../../NOTICE',import.meta.url),'utf8')
  for(const name of ['three.js','Draco','meshoptimizer']) assert.ok(notice.includes(name),name)
})
