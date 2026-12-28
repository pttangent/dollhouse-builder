import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {check,normalize} from '../../web/core/index.js'
import {rules,measure} from '../../web/core/rules.js'
const read=p=>JSON.parse(readFileSync(new URL('../../web/'+p,import.meta.url)))
const catalogue=read('public/catalogue.json')
const room=items=>normalize({rooms:[{id:'d',use:'living',poly:[[0,0],[5,0],[5,4],[0,4]]}],levels:[{id:'g'}],
  openings:[{room:'d',kind:'door',edge:1,at:3.2,width:.9}],items})
const place=(s,push={})=>s.items.map(i=>({id:i.id,asset:i.asset,room:'d',yaw:i.yaw,on:i.on==='rug'?'floor':i.on,
  at:[i.at[0]+.8,i.at[1],i.at[2]+.1+(push[i.role]??0)]}))
const sitting=read('public/sets.json').sets.filter(s=>s.room==='living')

test('a measure is said in plain words, and only where it bothers someone',()=>{
  for(const [key,r] of Object.entries(rules)){
    const [lo,hi]=[r.value].flat(),[from,to]=[r.say].flat()
    assert.ok(r.zh&&r.en&&r.reason,key)
    assert.ok(from<=lo&&(hi===undefined||to>=hi),key+' speaks up inside its own comfortable range')
  }
  const heard=[],say=(...a)=>heard.push(a)
  measure(say,'picture',['a'],1.6)
  assert.equal(heard.length,0)
  measure(say,'picture',['a'],2.1)
  assert.match(heard[0][3],/60 厘米/)
})

test('a coffee table within reach is right, in every sitting room set',()=>{
  for(const s of sitting) assert.deepEqual(check(room(place(s)),catalogue).map(x=>x.message),[],s.id)
})

test('the offered fix really fixes it',()=>{
  const s=sitting.find(s=>s.id==='living-nordic'),p=room(place(s,{'coffee-table':.9}))
  const [said]=check(p,catalogue).filter(x=>x.code==='sofaTable')
  if(!said?.fix) return assert.fail('a table out of reach should be noticed, with a fix')
  const i=p.items.find(i=>i.id===said.fix.id)
  Object.assign(i,{at:said.fix.at})
  assert.deepEqual(check(normalize(p),catalogue).filter(x=>x.code==='sofaTable'),[])
})
