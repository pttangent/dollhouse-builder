// node examples/node/houses.mjs [name ...]   Builds the show houses: examples/houses/*.json (what an agent writes) -> web/plans/*.json (checked plans).
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {arrange} from '../../web/core/index.js'
const root=new URL('../../',import.meta.url),json=p=>JSON.parse(readFileSync(new URL(p,root)))
const catalogue=json('web/public/catalogue.json'),sets=json('web/public/sets.json')
const want=process.argv.slice(2).filter(a=>a!=='--check'),check=process.argv.includes('--check')
let bad=0
const order=['loft','stone-court','pocket-court','white-court','three-wings','machiya','townhouse','glass-pavilion','barn','stilt-house'],list=[]
for(const file of readdirSync(new URL('examples/houses/',root)).filter(f=>f.endsWith('.json')&&(!want.length||want.includes(f.slice(0,-5))))){
  const draft=json('examples/houses/'+file),start=performance.now(),r=arrange(draft,{catalogue,sets})
  if(r.error){console.log(file,r.error);bad++;continue}
  const errors=r.problems.filter(p=>p.level==='error')
  console.log(`${file}  ${r.plan.items.length} things  ${errors.length} errors  ${r.problems.length-errors.length} advice  ${Math.round(performance.now()-start)} ms`)
  for(const n of r.notes) console.log('  ·',n)
  for(const u of r.unplaced) console.log('  ✗',u.item,u.why)
  for(const p of r.problems) console.log('  '+(p.level==='error'?'!':'?'),p.code,p.message.en)
  bad+=errors.length+r.unplaced.length
  const area=r.plan.rooms.filter(o=>!o.open&&!o.void).reduce((t,o)=>t+Math.abs(o.poly.reduce((a,[x,z],i)=>a+x*(o.poly[(i+1)%o.poly.length][1]-z),0)),0)
  const floors=new Set(r.plan.rooms.filter(o=>!o.open&&!o.void).map(o=>o.level)).size
  const nc=r.plan.items.some(i=>/^(dc|dh|fs)-/.test(i.asset))||/fs-/.test(JSON.stringify([r.plan.rooms.map(o=>o.floor),r.plan.outside.ground]))
  list.push({id:file.slice(0,-5),...draft.about,area:Math.round(area),floors,things:r.plan.items.length,courtyard:/court|machiya|wings/.test(file),commercial:!nc,plan:'plans/'+file,draft:'examples/houses/'+file,picture:'plans/pictures/'+file.replace('.json','.webp')})
  if(!check) writeFileSync(new URL('web/plans/'+file,root),JSON.stringify(r.plan)+'\n')
}
if(!check&&!want.length) writeFileSync(new URL('web/plans/houses.json',root),JSON.stringify({houses:list.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))},null,1)+'\n')
process.exitCode=bad?1:0
