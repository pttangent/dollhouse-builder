// Runs the motions at 60 pictures a second and says where an arm folds, a paw goes into the body, something jumps or a foot slides.
//   node tests/together/measure.mjs [acts|combos|seated|walk|all] [--file orangecat.glb] [--only read,play]
import {fork} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {COMBOS,perform,poses} from '../../web/view/acts.js'
import {animal} from './body.mjs'

export const KINDS={read:'seat',work:'seat',eat:'seat',rest:'seat',play:'floor',bath:'tub',sleep:'bed',exercise:'mat',stretch:'mat',dance:'dance'}
export const spot=what=>({what,kind:KINDS[what]??'stand',top:{work:.4,cook:.48}[what],laptop:true})
export const ACTS=[...Object.keys(poses).filter(p=>!['fetch','carry'].includes(p))]
const HZ=60
// A little film: state(t) says what the body does at second t
export function film(a,seconds,state,{every=2,from=0}={}) {
  const out={thin:1,flipped:0,head:0,trunk:0,wrist:0,miss:0,jump:0,at:{}},worst=(key,v,t,more='')=>{if (key==='thin'?v<out.thin:v>out[key]) {out[key]=v;out.at[key]=t.toFixed(2)+(more && ' '+more)}}
  let before
  for (let f=0;f<seconds*HZ;f++) {
    const t=f/HZ
    perform(a.k,{dt:1/HZ,time:t+from,...state(t)})
    const now=a.bones.map(b=>b.quaternion.clone())
    if (before) now.forEach((q,i)=>worst('jump',2*Math.acos(Math.min(1,Math.abs(q.dot(before[i]))))*180/Math.PI,t,a.bones[i].name))
    before=now
    if (f%every) continue
    a.pose()
    const {least,at}=a.thin(),d=f%(every*3)?null:a.deep()
    worst('thin',least,t,at)
    worst('flipped',a.flipped(),t)
    worst('wrist',a.wrist(),t)
    if (d) {worst('head',d.head,t);worst('trunk',d.trunk,t)}
    for (const s of ['Left','Right']) worst('miss',a.k['miss'+s],t,s)
  }
  return out
}
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
export function plan(group) {
  const list=[]
  // The activities take longest, so they are two shares
  if (group.startsWith('acts')) for (const [i,what] of ACTS.entries()) {
    if (group==='acts1' && i%2 || group==='acts2' && !(i%2)) continue
    const long={read:10,exercise:24,mirror:15.5,watch:18.5,window:15,bath:16.5,dance:25}[what]??9
    list.push([what,long+1.2,t=>({act:spot(what),w:ease(Math.min(t/.62,(long+1.2-t)/.6))})])
  }
  if (group==='combos') Object.entries(COMBOS).forEach(([name,[hand,head]],i,all)=>{
    // Out of standing, into the next one without a pause, and back to standing
    const next=all[(i+1)%all.length][1]
    list.push([name,6.2,t=>({gesture:t<.2 || t>5.7?null:t<4.4?{hand,head}:{hand:next[0],head:next[1]},gt:t<4.4?t-.2:t-4.4})])
  })
  if (group==='seated') Object.entries(COMBOS).forEach(([name,[hand,head]],i)=>{
    const what=['read','rest','play','work','eat'][i%5]
    list.push([name+' in '+what,5,t=>({act:spot(what),w:1,gesture:t<.6 || t>4.4?null:{hand,head},gt:t-.6})])
  })
  if (group==='walk') {
    list.push(['walk',4,t=>({walk:ease(Math.min(t/.2,(4-t)/.2)),gone:t*.8})],['carry',4,t=>({walk:ease(t/.2),gone:t*.8,carrying:true})],['fetch',1.7,t=>({fetching:t/1.5<1?t/1.5:undefined})])
    for (const clip of ['wave','cheer','happy','nod','sad','shock','win','lose']) list.push(['clip '+clip,3.4,t=>({gesture:t<2.9?{clip}:null,gt:t})])
  }
  return list
}
const mm=n=>(n*1000).toFixed(0).padStart(4)
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [group='all']=process.argv.slice(2).filter(a=>!a.startsWith('--')),arg=n=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:undefined
  if (group==='all') {
    // A process for each group: they do not need each other
    await Promise.all(['acts1','acts2','combos','seated','walk'].map(g=>new Promise(ok=>fork(fileURLToPath(import.meta.url),[g,...process.argv.slice(2).filter(a=>a!=='all')]).on('exit',ok))))
  } else {
    const only=arg('--only')?.split(','),lines=[]
    for (const [name,seconds,state] of plan(group)) {
      if (only && !only.some(o=>name.split(' ')[0]===o)) continue
      const a=animal(arg('--file')??'orangecat.full.glb'),r=film(a,seconds,state)
      lines.push(`${name.padEnd(20)} arm ${(r.thin*100).toFixed(0).padStart(3)}% (${r.at.thin})  flipped ${(r.flipped*100).toFixed(1).padStart(4)}% (${r.at.flipped??''})  in head ${mm(r.head)} mm (${r.at.head??''})  in body ${mm(r.trunk)} mm (${r.at.trunk??''})  wrist ${r.wrist.toFixed(0).padStart(3)}  short by ${mm(r.miss)} mm (${r.at.miss??''})  fastest ${r.jump.toFixed(1).padStart(5)} deg/picture (${r.at.jump})`)
    }
    console.log('== '+group+'\n'+lines.join('\n'))
  }
}
