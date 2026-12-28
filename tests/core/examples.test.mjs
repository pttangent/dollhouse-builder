import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {check,normalize,resolve,hash} from '../../web/core/index.js'

const path=name=>fileURLToPath(new URL(name,import.meta.url))
const read=file=>JSON.parse(readFileSync(file))
const real=path('../../web/public/catalogue.json')
const file=existsSync(real)?real:path('fixture.json')
const catalogue=read(file)
for(const name of ['studio','family','garden','modern-apartment','one-person-one-dog']){
  test(name+' with '+file.split('/').at(-1),()=>{
    const planPath=path('../../web/plans/'+name+'.json'),p=read(planPath)
    const said=check(p,catalogue)
    assert.deepEqual(said.filter(x=>x.level!=='warning'),[])
    // A lived-in home has a tight corner or two. More would be nagging, or a poor example.
    assert.ok(said.length<=4,said.map(x=>x.message).join('\n'))
    assert.ok(p.items.length>=20)
    assert.ok(p.trim&&p.outside.wall&&p.light)
    const sources=new Set(resolve(p,catalogue).lamps.filter(l=>l.on).map(l=>l.item))
    for(const room of p.rooms) assert.ok(p.items.some(it=>it.room===room.id&&sources.has(it.id)),room.id+' needs a light')
    assert.equal(resolve(p,catalogue).items.length,p.items.length)
    assert.equal(hash(normalize(p)),hash(p))
    if(name==='studio'){
      const cli=path('../../web/core/cli.mjs')
      const run=cmd=>JSON.parse(execFileSync(process.execPath,[cli,cmd,planPath,'--catalogue',file],{maxBuffer:8e6}))
      assert.deepEqual(run('check'),check(p,catalogue))
      assert.deepEqual(run('resolve'),resolve(p,catalogue))
      assert.match(run('describe'),/north up/)
      const part=run('shell')[0]
      assert.ok(Buffer.from(part.positions,'base64').length%12===0)
    }
  })
}
