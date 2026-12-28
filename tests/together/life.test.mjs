import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {alone} from '../../web/core/alone.js'
import {thought} from '../../web/core/thoughts.js'
import {CHOICES,seen} from '../../web/core/people.js'
const read=p=>JSON.parse(readFileSync(new URL('../../web/'+p,import.meta.url)))
const plan=read('plans/loft.json'),items=read('public/catalogue.json')
const home=saved=>{
  const o={t:1e12,kept:null,last:null}
  o.house=alone({plan,items,saved,now:()=>o.t,tell:s=>o.last=s,keep:k=>o.kept=k})
  return o
}
test('a house without a server: they move in, do things, and are still there next time',()=>{
  const o=home([{name:'A',kind:'orangecat'},{name:'B',kind:'golden',status:'hm'}])
  assert.equal(o.last.people.length,2)
  assert.equal(o.last.all,true)
  o.house.do('do',{what:'read'})
  assert.equal(o.last.people[0].doing.what,'read')
  const b=o.last.people[1].id
  o.house.be(b)
  assert.equal(o.last.me,b)
  assert.ok(o.last.log.some(e=>e.kind==='activity' && e.name==='A'))
  // One person looks after all of them, so nobody is asked to slow down
  for (let i=0;i<40;i++) o.house.do('say',{text:'x'+i})
  assert.deepEqual(home(o.kept).last.people.map(p=>p.name),['A','B'])
  o.house.remove(b)
  assert.deepEqual(o.kept.map(p=>p.name),['A'])
})
test('they stand on the floor of the new plan when the house was rebuilt',()=>{
  const o=home([{name:'A',kind:'orangecat'}])
  o.house.do('do',{what:'read'})
  o.house.plan(read('plans/barn.json'))
  const p=o.last.people[0]
  assert.equal(p.doing,undefined)
  assert.ok(o.house.ways().node(p.level,[p.at[0],p.at[2]])>=0)
})
test('everything they can do has a thought, now and then, the same on every screen',()=>{
  const o=home([{name:'A',kind:'orangecat'},{name:'B',kind:'golden'}]),[p,q]=Object.values(o.house.room.people)
  for (const what of [...CHOICES,'rest','eat','cook','water','dance','stars','window','fridge','mirror','stretch']) {
    if (what==='auto' || what==='out') continue
    for (const x of [p,q]) {delete x.way;x.doing={what,thing:'t',kind:'x'}}
    let some=0,none=0
    for (let t=0;t<200000;t+=1000) {
      const m=thought(p,o.t+t,[p,q])
      assert.deepEqual(m,thought(p,o.t+t,[p,q]))
      if (m) {some++;assert.ok(m.zh && m.en,what);if (m.zh.includes('{n}')) assert.equal(m.name,'B')} else none++
    }
    assert.ok(some>20 && none>20,what)
  }
  p.thought={text:'mine',at:o.t,by:'agent',what:p.doing.what}
  assert.equal(thought(p,o.t+100,[p,q]).own,'mine')
  p.doing.what='read'
  assert.notEqual(thought(p,o.t+100,[p,q])?.own,'mine')
})
test('an errand is seen by the one who gave it and by nobody else',()=>{
  const o=home([{name:'A',kind:'orangecat'},{name:'B',kind:'golden'}]),room=o.house.room,[p,q]=Object.values(room.people)
  assert.throws(()=>o.house.do('errand',{to:q.id,text:'hi'},p.id),/not connected/)
  p.agent={hash:'x'}
  o.house.do('errand',{to:q.id,text:'curry?'},p.id)
  assert.equal(seen(room,p.id,o.t).errands[0].text,'curry?')
  assert.equal(seen(room,q.id,o.t).errands.length,0)
  assert.ok(!seen(room,q.id,o.t).log.some(e=>e.kind==='errand'))
  o.house.do('errand_done',{id:seen(room,p.id,o.t).errands[0].id,note:'yes'},p.id)
  assert.equal(seen(room,p.id,o.t).errands[0].note,'yes')
})
test('building is open to whom the host or the host\'s agent says, and to one pair of hands at a time',async()=>{
  const {act,mayBuild}=await import('../../web/core/people.js')
  const o=home([{name:'A',kind:'orangecat'},{name:'B',kind:'golden'}]),room=o.house.room,[a,b]=Object.values(room.people),ways=o.house.ways()
  const go=(p,what,args,by='person',at=o.t)=>act(room,ways,p.id,what,args,at,by)
  assert.deepEqual([a,b].map(p=>mayBuild(room,p)),[true,false])
  assert.throws(()=>go(b,'house',{plan}),/closed to you/)
  assert.throws(()=>go(b,'building',{who:'everyone'},'agent'),/Only the person whose house/)
  assert.deepEqual(go(a,'building',{person:'B'},'agent').can_build,['A','B'])
  go(b,'house',{plan})
  assert.throws(()=>go(a,'house',{plan},'person',o.t+5000),/B is changing/)
  go(a,'house',{plan},'person',o.t+21000)
  assert.throws(()=>go(a,'house',{plan},'agent',o.t+60000),/Only the person/)
  go(a,'building',{who:'everyone'},'agent')
  assert.deepEqual(go(a,'building',{person:'B',allow:false},'agent').can_build,['A'])
  assert.deepEqual(go(a,'building',{who:'nobody'},'agent',o.t+90000).can_build,[])
  assert.throws(()=>go(a,'house',{plan},'person',o.t+90000),/closed/)
})
