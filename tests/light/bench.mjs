import {readFileSync} from 'node:fs'
import os from 'node:os'
import {shell,resolve} from '../../web/core/index.js'
import {prepare,relight,update} from '../../web/core/light/index.js'
import {sun,lampsAt} from '../../web/core/design/daylight.js'

const read=name=>JSON.parse(readFileSync(new URL('../../web/'+name+'.json',import.meta.url)))
const plan=read('plans/family'), catalogue=read('public/catalogue'), finishes=read('public/finishes')
const parts=shell(plan,finishes), resolved=resolve(plan,catalogue)
const time=()=>performance.now()
const start=time()
const t=prepare(plan,parts,resolved,{catalogue,finishes,charts:true,samples:+process.argv[2]||undefined,
  progress:n=>{if(process.env.PROGRESS) console.log(n,(time()-start).toFixed(0))}})
console.log(os.cpus()[0].model,process.version, 'prepare ms', (time()-start).toFixed(2))
console.log({items:t.items.length,lamps:t.lamps.length,parts:parts.length,faces:t.faces.length,patches:t.count,
  probes:t.probes.tags.filter(Boolean).length,samples:t.samples,links:t.matrix.offsets[t.count],atlas:[t.charts.width,t.charts.height]})
const daytime=[],night=[]
for(let i=-25;i<120;i++) {
  const hour=7+i*.09, light={sun:sun(plan,hour),lamps:lampsAt(plan,hour)}
  const a=time()
  relight(t,light)
  const b=time()
  if(i>=0) daytime.push(b-a)
  const dark={sun:sun(plan,21),lamps:lampsAt(plan,21)}
  const c=time()
  relight(t,dark)
  if(i>=0) night.push(time()-c)
}
for(const [name,arr] of Object.entries({daytime,night})) {
  arr.sort((a,b)=>a-b)
  console.log(name,'ms', {median:arr[60].toFixed(2),p95:arr[114].toFixed(2),mean:(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(2)})
}
const chair=plan.items.find(i=>i.asset.includes('chair'))??plan.items[0]
chair.at[0]+=.24
const item=resolve(plan,catalogue).items.find(r=>r.id===chair.id)
const u=time()
update(t,{item})
console.log('move',item.id,(time()-u).toFixed(1),'ms',t.renewed,'rows')
