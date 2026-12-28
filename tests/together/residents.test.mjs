import assert from 'node:assert/strict'
import {test} from 'node:test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {STATUS,household} from '../../web/core/residents.js'
import {normalize} from '../../web/core/plan.js'
import {identity} from '../../kit/space/identity.ts'
const root=new URL('../../',import.meta.url),json=p=>JSON.parse(readFileSync(new URL(p,root)))
const plan=normalize(json('web/plans/pocket-court.json')),{items}=json('web/public/catalogue.json')
// A database without transactions, slow enough for two to meet in it
function open(now=()=>1e12) {
  const box={row:undefined,late:0},pause=()=>new Promise(r=>setTimeout(r,Math.random()*4))
  const store={async read() {await pause();return box.row && {...box.row}},async write(rev,data) {await pause();if ((box.row?.rev??0)!==rev) {box.late++;return false}box.row={rev:rev+1,data};return true}}
  return Object.assign(household({plan,items,now,store}),{box,again:()=>Object.assign(household({plan,items,now,store}),{box})})
}
const refused=(a,code)=>{assert.equal(a.ok,false);assert.equal(a.code,code)}

test('the house starts empty, and a guest can look but not write',async()=>{
  const h=open(),v=await h.getResidents(null)
  assert.deepEqual(v.residents,[])
  assert.deepEqual(v.viewer,{guest:true,can_move_in:false,resident:null})
  refused(await h.addMyResident(null,{name:'Eve',animal:'husky'}),'guest')
  refused(await h.updateMyResident(null,{status:'eat'}),'guest')
  assert.equal(h.box.row,undefined)
})
test('one person, one resident, and nobody writes somebody else\'s',async()=>{
  const h=open()
  const a=await h.addMyResident('A',{name:'多多',animal:'golden',coat:{coat:'#f0dcb8'},position:{thing:'sofa'}})
  assert.ok(a.ok && a.residents[0].mine)
  refused(await h.addMyResident('A',{name:'Second',animal:'husky'}),'one_each')
  for (const name of ['多多',' 多 多','多多!']) refused(await h.addMyResident('B',{name,animal:'golden'}),'name_taken')
  refused(await h.updateMyResident('B',{status:'sleep'}),'no_resident')
  refused(await h.updateMyResident('B',{resident:'多多',status:'sleep'}),'not_yours')
  assert.ok((await h.addMyResident('B',{name:'Sake',animal:'husky'})).ok)
  const before=h.box.row.data
  for (const resident of ['多多',a.viewer.resident.id]) for (const change of [{status:'sleep'},{leave:true},{name:'x'},{say:'hi'}]) refused(await h.updateMyResident('B',{resident,...change}),'not_yours')
  refused(await h.updateMyResident('B',{name:'多多'}),'name_taken')
  assert.equal(h.box.row.data,before)
  // A gesture towards somebody moves only the one who makes it
  const was=(await h.getResidents('A')).residents.find(p=>p.mine)
  assert.ok((await h.updateMyResident('B',{gesture:{name:'hug',to:'多多'}})).ok)
  assert.deepEqual((await h.getResidents('A')).residents.find(p=>p.mine),was)
  assert.ok((await h.updateMyResident('B',{leave:true})).ok)
  assert.deepEqual((await h.getResidents('A')).residents.map(p=>p.name),['多多'])
})
test('every status the house has a place for can be set, and no key ever leaves',async()=>{
  let t=1e12
  const h=open(()=>t)
  await h.addMyResident('secret-key-A',{name:'Geralt',animal:'blackcat'})
  for (const status of Object.keys(STATUS)) {
    t+=65000
    const v=await h.updateMyResident('secret-key-A',{status})
    assert.ok(v.ok,status+' '+v.message)
    if (status!=='auto') assert.equal(v.residents[0].status,status)
    assert.ok(!JSON.stringify(v).includes('secret-key'))
  }
  refused(await h.updateMyResident('secret-key-A',{status:'fly'}),'status')
  refused(await h.updateMyResident('secret-key-A',{}),'nothing')
})
test('the residents are there for the next session, and people at the same moment do not lose each other',async()=>{
  const h=open()
  const all=await Promise.all(['A','B','C','D'].map((k,i)=>h.again().addMyResident(k,{name:'N'+i,animal:'shiba'})))
  assert.ok(all.every(x=>x.ok))
  assert.ok(h.box.late>0)
  const twice=await Promise.all([1,2,3].map(i=>h.again().addMyResident('E',{name:'E'+i,animal:'collie'})))
  assert.equal(twice.filter(x=>x.ok).length,1)
  const seen=await h.again().getResidents('F')
  assert.equal(seen.residents.length,5)
  assert.ok(seen.residents.every(p=>!p.mine) && seen.viewer.can_move_in)
})
test('time passes only for those left to themselves',async()=>{
  let t=1e12
  const h=open(()=>t)
  await h.addMyResident('A',{name:'A',animal:'shiba',status:'sleep'})
  await h.addMyResident('B',{name:'B',animal:'shiba'})
  t+=3600000
  const v=await h.getResidents(null)
  assert.equal(v.residents[0].activity,'sleep')
  assert.ok(v.residents[1].activity)
})
test('who is asking comes from the host, and without a sure answer it is a guest',()=>{
  const owner={authenticated:true,source:'local',userId:'1',isOwner:true}
  assert.equal(identity(owner),identity({...owner,delegate:true}))
  assert.equal(identity(owner),identity({authenticated:true,source:'cloudflare',viewerFbid:'99',isOwner:true}))
  // The owner's machine, at work for somebody else
  assert.notEqual(identity({...owner,delegate:true,onBehalfOf:{id:'7'}}),identity(owner))
  assert.equal(identity({...owner,onBehalfOf:{}}),null)
  const peer=n=>({authenticated:true,source:'cloudflare',viewerFbid:n})
  assert.notEqual(identity(peer('5')),identity(peer('6')))
  for (const v of [null,undefined,{},{authenticated:false,viewerFbid:'5'},{authenticated:true,source:'cloudflare'},{...peer('5'),role:'view'}]) assert.equal(identity(v),null)
})
test('the kit gives a page and a server that belong together',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'space-')),to=join(dir,'home'),py=(...a)=>execFileSync('python3',['-B',new URL('kit/pull.py',root).pathname,...a],{encoding:'utf8',stdio:'pipe'})
  try {
    py('space','pocket-court',to,'--backend')
    const rules=await import(to+'/server/src/dollhouse/residents.js'),house=await import(to+'/server/src/dollhouse/house.js')
    assert.deepEqual(house.plan,JSON.parse(readFileSync(to+'/page/plans/studio.json')))
    let row
    const h=rules.household({...house,store:{read:async()=>row,write:async(rev,data)=>(row={rev:rev+1,data},true)}})
    assert.ok((await h.addMyResident('A',{name:'A',animal:'golden',status:'eat'})).ok)
    assert.match(readFileSync(to+'/page/index.html','utf8'),/<html data-space /)
    // Whatever animal somebody chooses, it is in the folder
    assert.doesNotMatch(readFileSync(to+'/page/public/people/kinds.json','utf8'),/https:/)
    assert.throws(()=>py('space','pocket-court',join(dir,'b'),'--backend','--resident','A:golden'))
  } finally {rmSync(dir,{recursive:true})}
})
