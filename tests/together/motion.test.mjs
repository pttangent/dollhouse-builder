import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EMOTES,showing} from '../../web/core/people.js'
import {COMBOS,perform,poses} from '../../web/view/acts.js'
import {animal,clips} from './body.mjs'
import {film,plan} from './measure.mjs'

const a=animal('orangecat.full.glb')
// One body for all: what the last film left in its springs goes
const fresh=()=>{Object.assign(a.k,{soft:{},on:0,name:'',t:0,near:null});return a}
// Handbook: 65 percent of the thickness does not show. Deep folds at the armpit, seen from all sides and found whole, may go lower.
const LEAST={sleepy:.5,full:.5,shy:.58,frustrated:.6}

test('every combination has its clips, its seconds and a place in the list',()=>{
  assert.deepEqual(Object.keys(COMBOS).sort(),Object.keys(EMOTES).sort())
  for (const [name,[hand,head]] of Object.entries(COMBOS)) {
    assert.ok(clips['h.'+hand],name+' '+hand)
    if (head) assert.ok(clips['n.'+head] && clips['n.'+head+'+'],name+' '+head)
    assert.ok(EMOTES[name]>=clips['h.'+hand].T-.1,name+' is cut short')
  }
})
for (const group of ['acts','combos','seated','walk']) test(`arms stay whole and out of the head: ${group}`,()=>{
  for (const [name,seconds,state] of plan(group)) {
    const r=film(fresh(),seconds,state,{every:6}),key=name.split(' ')[0]
    assert.ok(r.thin>(LEAST[key]??.64),`${name}: ${r.thin.toFixed(2)} at ${r.at.thin}`)
    assert.ok(r.head<.04,`${name}: ${r.head.toFixed(3)} m in the head at ${r.at.head}`)
    // A jolt: more than any clip has in one picture
    assert.ok(r.jump<21,`${name}: ${r.jump.toFixed(0)} degrees in one picture at ${r.at.jump}`)
  }
})
test('an arm never gets longer, whatever it reaches for',()=>{
  const {k}=fresh(),long=(i,j)=>k.world(i).p.distanceTo(k.world(j).p),rest=k.rest[8].length()+k.rest[9].length()
  for (const what of Object.keys(poses).filter(p=>!['fetch','carry','five'].includes(p))) for (let t=0;t<3;t+=.25) {
    perform(k,{time:t+20,dt:.05,act:{what,kind:'seat',top:.4},w:1})
    assert.ok(long(7,8)+long(8,9)<rest*1.03,what)
  }
})
test('the paw with the book stays on it while the other waves',()=>{
  const {k}=fresh(),act={what:'read',kind:'seat'},at=[]
  for (let t=0;t<2.5;t+=1/60) {
    const x=perform(k,{time:t+2,dt:1/60,act,w:1,gesture:t>.8?{hand:'wave_up_bent',head:'tilt'}:null,gt:t-.8})
    assert.equal(x.away,0)
    if (t>.5) at.push(k.pad3('Left'))
  }
  assert.ok(Math.max(...at.map(p=>p.distanceTo(at[0])))<.03)
})
test('feet stay where they stand: while one carries the body it goes back as fast as the body goes on',()=>{
  const {k}=fresh(),slips=[]
  let last
  for (let f=0;f<240;f++) {
    const gone=f/60*.8
    perform(k,{time:f/60,dt:1/60,walk:1,gone})
    const feet=[16,19].map(i=>k.world(i).p.clone())
    if (last) feet.forEach((p,i)=>{if (p.y<=Math.min(feet[0].y,feet[1].y)+.002) slips.push(Math.abs(p.z-last[i].z+.8/60))})
    last=feet
  }
  slips.sort((x,y)=>x-y)
  // half a centimetre a picture is what one sees
  assert.ok(slips[slips.length>>1]<.005,'half of the steps slip more than '+slips[slips.length>>1])
})
test('what an animal shows by itself is the same on every screen, only when left alone, and together with company',()=>{
  const someone=(id,more={})=>({id,at:[0,0,0],mode:'auto',doing:{what:'rest',thing:'sofa',at:[0,0,0]},...more}),ann=someone('p1'),bo=someone('p2'),seen=new Set()
  let shown=0,both=0
  for (let t=1e12;t<1e12+3.6e6;t+=1000) {
    const x=showing(ann,t,[ann,bo]),y=showing(structuredClone(ann),t,[bo,ann])
    assert.deepEqual(x,y)
    if (x) {shown++;seen.add(x.what);assert.ok(EMOTES[x.what]);if (showing(bo,t,[ann,bo])?.what===x.what) both++}
    assert.equal(showing({...ann,mode:'read'},t,[ann,bo]),undefined)
  }
  assert.ok(shown>60 && shown<900,shown+' seconds of an hour')
  assert.ok(both/shown>.7,'together '+both/shown)
  assert.ok(seen.size>3)
  // What was asked for comes first
  assert.equal(showing({...ann,mode:'read',gesture:{name:'emote',what:'bow',at:1e12}},1e12+500,[]).what,'bow')
})
