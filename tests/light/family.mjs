// Compare indirect light alone. Direct emitters are live and the artistic fill is off.
import {readFileSync} from 'node:fs'
import {shell,resolve} from '../../web/core/index.js'
import {sun,lampsAt} from '../../web/core/design/daylight.js'
import {prepare,relight} from '../../web/core/light/index.js'
import {reference} from './truth.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../../web/'+name+'.json',import.meta.url)))
const plan=read('plans/family'), catalogue=read('public/catalogue'), finishes=read('public/finishes')
plan.light.lamps='auto'
const resolved=resolve(plan,catalogue), parts=shell(plan,finishes)
const t=prepare(plan,parts,resolved,{catalogue,finishes,samples:+process.argv[3]||undefined})
const spp=+process.argv[2]||2048
const points=[]
for(const {id} of plan.rooms) {
  const floor=[]
  for(const f of t.faces) if(f.room===id && f.kind==='floor' && f.n[1]>.99 && f.area>1) {
    for(let i=f.start;i<f.end;i++) {
      const xyz=t.centres.subarray(i*3,i*3+3)
      if(!t.items.some(({box})=>xyz.every((x,k)=>box.min[k]<=x && x<=box.max[k]))) floor.push({i,xyz,n:f.n})
    }
  }
  const count=Math.min(12,floor.length)
  for(let j=0;j<count;j++) points.push(floor[Math.floor((j+.5)*floor.length/count)])
}
console.log('Family | floor points',points.length,'| spp',spp,'| rays',t.samples)
for(const hour of [7,12,18,22]) {
  const levels=lampsAt(plan,hour)
  const light={sun:sun(plan,hour),fill:0,lamps:t.lamps.map(l=>({level:levels[l.item],live:true}))}
  const {patches}=relight(t,light)
  const lamps=t.lamps.map(l=>({...l,lumens:l.lumens*levels[l.item]})).filter(l=>l.lumens)
  const scene={light,t:{...t,lamps}}
  let diff=0,energy=0,estimate=0
  for(const {i,xyz,n} of points) {
    const {truth}=reference(scene,...xyz,n,spp)
    for(let k=0;k<3;k++) {
      diff+=Math.abs(patches[i*3+k]-truth[k])
      energy+=truth[k]
      estimate+=patches[i*3+k]
    }
  }
  const mean=sum=>(sum/(points.length*3)).toFixed(5)
  console.log(hour,'h | mean RGB truth',mean(energy),'solve',mean(estimate),'relative L1 %',(100*diff/energy).toFixed(2))
}
