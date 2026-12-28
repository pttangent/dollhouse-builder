import {RelightableLightMap} from '../RelightableLightMap.js'
import {hours,study,bounds,resolution} from '../study.js'
import {readMap,points,error} from './compare.mjs'
import {truth} from './truth.mjs'
import {gridReference} from './grid.mjs'

const {group,base,point,setHour}=study()
const mapper=new RelightableLightMap(64,{resolution})
const start=performance.now()
await mapper.prepare(group,[point],bounds)
const prepareMs=performance.now()-start
const expected=truth(4096)
const table=[]
for(const [i,hour] of hours.entries()) {
  const light=setHour(hour),times=[]
  for(let j=0;j<35;j++) {
    const start=performance.now()
    await mapper.update(light)
    if(j>=5) times.push(performance.now()-start)
  }
  times.sort((a,b)=>a-b)
  const grid=gridReference(hour)
  table.push({hour,medianMs:times[15].toFixed(3),p95Ms:times[28].toFixed(3),
    mapErrorPct:error(readMap(base,mapper.texture),expected[i]).toFixed(2),
    cpuGridErrorPct:error(grid,expected[i]).toFixed(2)})
}
console.log({node:process.version,points:points.length,prepareMs,...mapper.stats,
  textureBytes:mapper.texture.image.data.byteLength,probeBytes:mapper.probes.sh.byteLength})
console.table(table)
mapper.dispose()
