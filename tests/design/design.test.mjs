import test from 'node:test'
import assert from 'node:assert/strict'
import {check,design,options,questions,score,compare,learn,revise,mix} from '../../web/core/index.js'
import {distance,normalizeBrief} from '../../web/core/design/index.js'
import {area,nearby} from '../../web/core/design/rooms.js'
import {aperture} from '../../web/core/design/daylight.js'
import {briefs,catalogue,finishes} from './fixtures.mjs'
import {save} from './draw.mjs'

const settings={catalogue,finishes,count:3}
const results=new Map()
const assets=new Map(catalogue.items.map(a=>[a.id,a]))
const pairs=a=>a.flatMap((v,j)=>a.slice(j+1).map(t=>[v,t]))
const ids=p=>p.items.map(i=>i.id)
const room=(p,id)=>p.rooms.find(r=>r.id===id)
const role=(p,k)=>p.items.filter(i=>i.role===k)

// Ignore orientation, furniture, item ids, and window placement.
function structure(p){
  const rooms=p.rooms.filter(r=>!r.void&&!r.open)
  const edges=pairs(rooms).filter(([a,b])=>nearby(a,b)).map(([a,b])=>[a.id,b.id].sort().join('/'))
  const open=p.openings.filter(o=>o.to).map(o=>[o.room,o.to].sort().join('/')+' '+(o.kind==='arch'?'open':o.kind))
  const total=rooms.reduce((n,r)=>n+area(r),0)
  const shares=Object.fromEntries(rooms.map(r=>[r.id,area(r)/total]))
  return {graph:[...edges,...open].sort().join(','),shares}
}
function distinct(a,b){
  const A=structure(a),B=structure(b)
  const delta=Object.keys({...A.shares,...B.shares}).reduce((n,k)=>n+Math.abs((A.shares[k]??0)-(B.shares[k]??0)),0)
  assert.ok(A.graph!==B.graph||delta>.12,'Same adjacencies, openings and room shares')
  assert.ok(distance(a,b)>=.18)
}
function furnished(p,b){
  assert.deepEqual(check(p,catalogue).filter(q=>q.level==='error'),[])
  const total=p.rooms.filter(r=>!r.open&&!r.void).reduce((n,r)=>n+area(r),0)
  assert.ok(Math.abs(total-b.size)<.025)
  for(const r of p.rooms.filter(r=>!r.void)){
    const items=p.items.filter(i=>i.room===r.id)
    const lamps=items.filter(i=>assets.get(i.asset).lamp)
    assert.deepEqual(new Set(lamps.map(i=>i.layer)),new Set(['ambient','task','mood']),r.id)
    if(r.use==='bathroom') for(const role of ['toilet','basin','shower']) assert.ok(items.some(i=>i.role===role))
    if(r.use==='bedroom') assert.ok(items.some(i=>i.role==='bed'))
    if(r.use==='study') assert.ok(items.some(i=>i.role==='desk'))
    if(r.open) assert.ok(items.some(i=>i.role==='bench'))
  }
  for(const key of ['sink','hob','prep','fridge','sofa','bed','wardrobe','table']) assert.ok(role(p,key).length,key)
  assert.ok(role(p,'diner').length>=b.diners)
  assert.ok(role(p,'workseat').length>=b.computers)
  for(const i of role(p,'bed')){
    const rad=i.yaw*Math.PI/180,d=assets.get(i.asset).size[2]/2
    const head=[i.at[0]-Math.sin(rad)*d,i.at[2]-Math.cos(rad)*d]
    for(const o of p.openings.filter(o=>o.kind==='window'&&o.room===i.room)){
      const {line,c,k}=aperture(room(p,i.room),o)
      assert.ok(Math.abs(head[1-k]-line)>.2||Math.abs(head[k]-c)>o.width/2,'Headboard at a window')
    }
  }
}
for(const {input,id} of briefs) test(id,()=>{
  const start=performance.now(),before=structuredClone(input),out=options(input,settings),b=normalizeBrief(input)
  const elapsed=performance.now()-start
  assert.equal(out.length,3)
  assert.deepEqual(input,before)
  assert.equal(new Set(out.map(v=>v.id)).size,3)
  assert.equal(new Set(out.map(v=>v.name)).size,3)
  assert.equal(new Set(out.map(v=>v.plan.parent)).size,1)
  for(const [i,o] of out.entries()){
    const {plan:p}=o
    assert.equal(o.id,p.option)
    assert.ok(o.gives.length&&o.costs.length&&o.idea&&o.zh.idea&&o.why.length)
    assert.equal(o.score.least,Math.min(...o.score.people.map(v=>v.score)))
    assert.equal(o.advice,check(p,catalogue).length)
    if(i) assert.ok(out[i-1].advice<o.advice||out[i-1].advice===o.advice&&out[i-1].score.least>=o.score.least)
    furnished(p,b)
    if(b.has.loft) assert.ok(p.rooms.some(r=>r.void))
    if(b.floors===2) assert.equal(p.stairs.length,1)
    if(b.has.wheel){
      assert.deepEqual(o.score.access,{turn:1.5,tight:[],narrow:[]})
      assert.equal(p.stairs.length,0)
      assert.ok(p.openings.filter(o=>!o.sill).every(o=>o.width>=1.09))
      assert.ok(role(p,'shower').some(i=>i.asset==='mk-walk-in'))
    }
    if(b.outdoor==='garden') assert.ok(p.items.some(i=>i.room==='garden'&&i.asset.startsWith('fs-')))
    if(b.has.baby) assert.equal(role(p,'cot').length,1)
    save(p,id+'-'+(i+1))
  }
  for(const [a,b] of pairs(out)) distinct(a.plan,b.plan)
  results.set(id,out)
  assert.ok(elapsed<3000,'Three options took '+elapsed+' ms')
})
const choices=i=>results.get(briefs[i].id)

test('four households use the same area differently',()=>{
  for(const [a,b] of pairs([0,1,2,3].map(i=>choices(i)[0].plan))) distinct(a,b)
  assert.equal(role(choices(2)[0].plan,'bed').length,3)
  assert.equal(role(choices(0)[0].plan,'dog').length,1)
})
test('studio and upstairs alternatives change the programme',()=>{
  assert.equal(new Set(choices(4).map(o=>o.plan.rooms.map(r=>r.use).sort().join('/'))).size,3)
  for(const i of [5,9]){
    const upper=choices(i).map(({plan:p})=>structure({...p,rooms:p.rooms.filter(r=>r.level==='u'),openings:[]}).graph)
    assert.equal(new Set(upper).size,3)
  }
  const p=choices(0)[0].plan,flip=structuredClone(p)
  for(const r of flip.rooms) r.poly=r.poly.map(([x,z])=>[20-x,z])
  assert.equal(distance(p,flip),0)
})
test('questions, scores and choices keep the original wishes and people',()=>{
  const brief=briefs[8].input,[a,b]=choices(8)
  const q=questions('輪椅使用者')
  assert.ok(q.length<=5&&q.every(t=>t.zh&&t.en&&t.default!=null))
  assert.ok(q.some(t=>t.key==='access'))
  const s=score(a.plan,brief)
  assert.deepEqual(s,a.score)
  assert.deepEqual(s.needs.map(n=>n.who),['甲','乙'])
  assert.equal(s.people.length,2)
  assert.equal(a.unmet.find(t=>t.choices).choices.length,3)
  assert.ok(compare(a,b).question.zh&&compare(a,b).en)
  const learned=learn(brief,{liked:a,disliked:b,because:'quiet',who:'乙'})
  assert.ok(learned.who[1].weights.privacy>0)
  assert.equal(brief.who[1].weights,undefined)
})
test('revisions preserve ids, locked rooms and the source plan',()=>{
  // Whether a wall can move depends on what stands along it, so take an option where it can
  const can=o=>{try{return revise(o.plan,{keep:['kitchen']},{room:'bedroom',by:.35})}catch{}}
  const a=choices(0).find(can),before=structuredClone(a.plan)
  const edited=revise(a.plan,{keep:['kitchen']},{room:'bedroom',by:.35})
  assert.ok(area(room(edited,'bedroom'))>area(room(a.plan,'bedroom')))
  assert.deepEqual(ids(edited),ids(a.plan))
  assert.deepEqual(room(edited,'kitchen'),room(before,'kitchen'))
  assert.deepEqual(check(edited,catalogue).filter(q=>q.level==='error'),[])
  assert.throws(()=>revise(before,{keep:['bedroom']},{room:'bedroom',by:.35}),/keep/)
  const donor=structuredClone(a.plan)
  role(donor,'bed')[0].tint='#334455'
  const combined=mix(a,donor,{a:'living',b:'bedrooms'})
  assert.equal(role(combined.plan,'bed')[0].tint,'#334455')
  assert.deepEqual(a.plan,before)
  assert.ok(mix(a,choices(2)[0],{a:'living',b:'bedrooms'}).reason)
  const locked=options({needs:[briefs[0].input],keep:['kitchen'],base:a.plan},{count:2})
  for(const x of locked) assert.deepEqual(x.plan.items.filter(i=>i.room==='kitchen'),before.items.filter(i=>i.room==='kitchen'))
})
test('the public APIs are deterministic, including the seed override',()=>{
  const input=briefs[4].input
  assert.deepEqual(design(input,{...settings,seed:1}).plan,choices(4)[0].plan)
  assert.notDeepEqual(design(input,{seed:8}).plan.rooms,choices(4)[0].plan.rooms)
  assert.equal(options('一個人住在 28 平方公尺的套房。').length,3)
})
test('small studios and upstairs rooms still offer different arrangements',()=>{
  for(const input of ['One person in a 25 m² studio','A 30 m² studio for a couple',
    {size:100,floors:2,who:['adult','adult','child','child']}]){
    const out=options(input)
    assert.equal(out.length,3)
    for(const [a,b] of pairs(out)) distinct(a.plan,b.plan)
    for(const {plan} of out) furnished(plan,normalizeBrief(input))
  }
})
test('a fixed shell retains the entrance and windows in world coordinates',()=>{
  const shell={width:10,depth:7.5,entrance:{side:'south',at:5},
    windows:[{side:'west',at:4},{side:'north',at:2},{side:'east',at:3}]}
  const out=options({shell})
  assert.equal(out.length,3)
  for(const {plan:p} of out){
    const centres=p.openings.filter(o=>!o.to).map(o=>aperture(room(p,o.room),o).point)
    assert.deepEqual(centres,[[5,7.5],[0,4],[2,0],[10,3]])
  }
})

test('things asked for by name are there, or the answer says they are not',()=>{
  for(const [text,keys] of [['一個人住，日式，想要被爐、地鋪和榻榻米，40 平方米',['kotatsu','futon','tatami']],
    ['A classic home for two with a fireplace and an upright piano, 84 m²',['fireplace','piano']]]){
    const out=options(text)
    for(const {plan,unmet} of out) for(const key of keys) assert.ok(plan.items.some(i=>i.asset.includes(key))||
      normalizeBrief(text).wanted.some(w=>w.key===key&&unmet.some(u=>u.need===w.said)),key)
    assert.ok(keys.every(key=>out[0].plan.items.some(i=>i.asset.includes(key))))
  }
  assert.equal(normalizeBrief('A classic home for two').people,2)
  assert.equal(normalizeBrief('A desk for two').people,1)
  assert.deepEqual(normalizeBrief('要鋼琴，不要浴缸').wanted.map(w=>w.key),['piano'])
})
