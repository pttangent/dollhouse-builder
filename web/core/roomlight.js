import {inside,pairs,area,dot,sub,add,len} from './math.js'
import {assetsOf} from './resolve.js'
import {ceilingY} from './layout.js'

const limit=(x,a,b)=>Math.max(a,Math.min(b,x))
// Kelvin as one sees it in a room, not as a camera set for daylight would.
const white=[[2200,255,186,117],[2700,255,209,158],[3000,255,219,178],[4000,255,235,214],[5000,255,246,236],[6500,243,247,255]]
export function warmth(k) {
  k=limit(k,2200,6500)
  const i=Math.max(1,white.findIndex(w=>w[0]>=k)),[a,b]=[white[i-1],white[i]],t=(k-a[0])/(b[0]-a[0])
  return '#'+[1,2,3].map(j=>Math.round(a[j]+t*(b[j]-a[j])).toString(16).padStart(2,'0')).join('')
}

export const windowless=(plan,r)=>!r.open && !plan.openings.some(o=>(o.room===r.id || o.to===r.id) &&
  ['window','glass','sliding','french'].includes(o.kind))

// lux from the ceiling when nothing else is said, and what a fitter would hang there
const use={kitchen:[210,'mk-led-panel'],study:[190,'mk-flush-light'],bathroom:[180,'mk-flush-light'],hall:[90,'mk-flush-light'],stairs:[90,'mk-flush-light']}
export const lampsOf=(plan,room,catalogue)=>{
  const assets=catalogue instanceof Map?catalogue:assetsOf(catalogue)
  return plan.items.filter(i=>i.room===room && assets.get(i.asset)?.lamp)
}
// Lamps for the middle of a room that has none on its ceiling. Even spacing, clear of the walls and of each other.
export function fitLights(plan,catalogue,id) {
  const assets=assetsOf(catalogue), r=plan.rooms.find(r=>r.id===id), level=plan.levels.find(l=>l.id===r?.level)
  if (!r || r.open || r.void || !level) return []
  if (lampsOf(plan,id,assets).some(i=>assets.get(i.asset).mount==='ceiling')) return []
  const [lux,name]=use[r.use]??[120,'mk-flush-light'], lamp=assets.get(name)??[...assets.values()].find(a=>a.mount==='ceiling' && a.lamp)
  if (!lamp) return []
  const m2=Math.abs(area(r.poly)), count=limit(Math.round(m2*lux/(lamp.lamp.lumens*.9)),1,6)
  const xs=r.poly.map(p=>p[0]),zs=r.poly.map(p=>p[1]),step=Math.max(.1,Math.sqrt(m2)/28),points=[]
  const wall=p=>Math.min(...pairs(r.poly).map(([a,b])=>{
    const v=sub(b,a),t=limit(dot(sub(p,a),v)/dot(v,v),0,1)
    return len(sub(p,add(a,v,t)))
  }))
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
  const nx=Math.ceil((x1-x0)/step),nz=Math.ceil((z1-z0)/step)
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) {
    const p=[x0+(i+.5)*(x1-x0)/nx,z0+(j+.5)*(z1-z0)/nz]
    if (inside(p,r.poly)) points.push(p)
  }
  if (!points.length) return []
  // Start along the longer side, then let every lamp move to the middle of the floor nearest to it.
  const axis=x1-x0>=z1-z0?0:1, sorted=[...points].sort((a,b)=>a[axis]-b[axis])
  let spots=Array.from({length:count},(_,k)=>[...sorted[Math.floor((k+.5)*sorted.length/count)]])
  if (count>3) spots=spots.map((s,k)=>s.map((v,a)=>a===axis?v:v+(k%2?.6:-.6)))
  for (let turn=0;turn<12;turn++) {
    const sum=spots.map(()=>[0,0,0])
    for (const p of points) {
      let best=0
      for (let k=1;k<spots.length;k++) if (len(sub(p,spots[k]))<len(sub(p,spots[best]))) best=k
      sum[best][0]+=p[0];sum[best][1]+=p[1];sum[best][2]++
    }
    spots=spots.map((s,k)=>sum[k][2]?[sum[k][0]/sum[k][2],sum[k][1]/sum[k][2]]:s)
  }
  const edge=lamp.size[0]/2+.12, y=ceilingY(plan,level), cm=n=>Math.round(n*100)/100
  return spots.map(s=>{
    if (!inside(s,r.poly) || wall(s)<edge) {
      const clear=points.filter(p=>wall(p)>=edge)
      s=(clear.length?clear:points).reduce((a,b)=>len(sub(a,s))<len(sub(b,s))?a:b)
    }
    return {asset:lamp.id,room:r.id,at:[cm(s[0]),y,cm(s[1])],yaw:0,on:'ceiling',layer:'ambient'}
  })
}
