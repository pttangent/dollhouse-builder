import {area,inside,range,add,sub,dot,len,xz,xyz,round} from './math.js'
import {normalize} from './plan.js'
import {assetsOf,body} from './resolve.js'
import {layout} from './layout.js'
import {passage} from './walk.js'

const symbols='abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const mark=i=>symbols[i]??'*'
const arrow=f=>Math.abs(f[0])>Math.abs(f[1])?(f[0]>0?'>':'<'):(f[1]>0?'v':'^')
export function describe(input,catalogue){
  const p=normalize(input),assets=assetsOf(catalogue),{cuts,stairs}=layout(p)
  const out=[p.name+' · '+p.rooms.length+' rooms · '+p.items.length+' items · north up',
    '# wall   + passage   = glass   % stair   [A] room   ^ > v < front']
  for(const l of p.levels){
    const rooms=p.rooms.filter(r=>r.level===l.id)
    out.push(l.id+' · floor '+l.y+' m · ceiling '+l.height+' m')
    if(!rooms.length) continue
    const pts=rooms.flatMap(r=>r.poly),[x,u]=range(pts,[1,0]),[z,v]=range(pts,[0,1])
    const step=Math.max(.115,(u-x)/66,(v-z)/34)
    const width=Math.ceil((u-x)/step),height=Math.ceil((v-z)/step)
    const point=(i,j)=>[x+i*step,z+j*step]
    const roomId=i=>String.fromCharCode(65+i)
    const items=p.items.filter(t=>rooms.some(r=>r.id===t.room))
    const drawn=items.filter(it=>assets.has(it.asset)&&['floor','rug'].includes(assets.get(it.asset).mount))
      .map(it=>body(it,assets.get(it.asset))).sort((a,b)=>a.bottom-b.bottom||a.top-b.top)
    const keys=new Map(drawn.map((b,i)=>[b.id,mark(i)]))
    const grid=Array.from({length:height+1},()=>Array(width+1).fill(' '))
    const put=([a,b],c)=>{const row=grid[Math.round((b-z)/step)];if(row) row[Math.round((a-x)/step)]=c}
    const flights=stairs.filter(t=>t.from===l||t.to===l)
    for(let j=0;j<=height;j++) for(let i=0;i<=width;i++){
      const q=point(i,j)
      if(!rooms.some(r=>inside(q,r.poly))) continue
      if(flights.some(t=>inside(q,t.foot))) grid[j][i]='%'
      for(const b of drawn) if(inside(q,b.foot)) grid[j][i]=keys.get(b.id)
    }
    for(const b of drawn){
      put(b.center,keys.get(b.id))
      if(b.asset.mount!=='rug'&&b.d>step*2) put(add(b.center,b.f,(b.d-step)/2),arrow(b.f))
    }
    for(const [idx,r] of rooms.entries()){
      for(const [i,a] of r.poly.entries()){
        const delta=sub(r.poly[(i+1)%r.poly.length],a),n=Math.ceil(len(delta)/step*2)
        for(let k=0;k<=n;k++) put(add(a,delta,k/n),'#')
      }
      const available=[]
      for(let j=1;j<height;j++) for(let i=1;i<width-1;i++){
        if(grid[j].slice(i-1,i+2).join('')==='   '&&inside(point(i,j),r.poly)) available.push([i,j])
      }
      const spot=available[Math.floor(available.length/2)]
      if(spot) grid[spot[1]].splice(spot[0]-1,3,'[',roomId(idx),']')
    }
    for(const {o,w,center} of cuts) if(w.level===l)
      for(let t=-o.width/2;t<=o.width/2;t+=step/2) put(add(center,w.v,t),passage(o)?'+':'=')
    out.push(...grid.map(row=>row.join('').trimEnd()))
    for(const [i,r] of rooms.entries()){
      out.push(`[${roomId(i)}] ${r.id} · ${r.name} · ${r.void?'void':r.open?'open':r.use} · ${Math.abs(area(r.poly)).toFixed(1)} m²`)
      for(const it of items.filter(t=>t.room===r.id)){
        const key=keys.get(it.id)
        out.push((key?' '+key+'  ':'    ')+it.id+' · '+(assets.get(it.asset)?.en??it.asset)+
          ' ('+it.at.map(x=>+x.toFixed(2)).join(',')+') '+it.yaw+'°'+(it.on!=='floor'?' on '+it.on:''))
      }
    }
  }
  const garden=p.items.filter(t=>t.room==='outside')
  if(garden.length) out.push('[outside] on the ground around the house')
  for(const it of garden) out.push('    '+it.id+' · '+(assets.get(it.asset)?.en??it.asset)+' ('+it.at.map(x=>+x.toFixed(2)).join(',')+') '+it.yaw+'°')
  for(const t of p.stairs) out.push(t.id+' · '+t.from+' to '+t.to+' at '+t.at.join(','))
  return out.join('\n')
}

// Prefer a long diagonal with clear sight lines, including in a non-convex room.
export function roomsToPhotograph(plan,catalogue){
  const assets=assetsOf(catalogue)
  return plan.rooms.filter(r=>!r.void).map(r=>{
    const l=plan.levels.find(l=>l.id===r.level)
    const bodies=plan.items.filter(i=>i.room===r.id&&assets.has(i.asset)).map(i=>body(i,assets.get(i.asset)))
    const tall=bodies.filter(b=>b.bottom<l.y+1.6&&b.top>l.y+1.35)
    const choices=[]
    for(const p of r.poly) for(const dx of [-1,1]) for(const dz of [-1,1]) for(const d of [.32,.61,1.02]){
      const q=add(p,[dx,dz],d)
      if(inside(q,r.poly)) choices.push(q)
    }
    const points=choices.concat(bodies.filter(b=>b.asset.mount==='floor').map(b=>b.center))
    const blocked=q=>!inside(q,r.poly)||tall.some(b=>inside(q,b.foot))
    let score=-Infinity,eye,at
    for(const q of choices){
      if(blocked(q)) continue
      const visible=points.filter(t=>{
        const delta=sub(t,q)
        for(let i=.08;i<.93;i+=.08) if(blocked(add(q,delta,i))) return false
        return true
      })
      const value=visible.reduce((n,v)=>n+len(sub(v,q)),0)
      if(value<=score||!visible.length) continue
      score=value;eye=q
      at=visible.reduce((a,b)=>add(a,b,1/visible.length),[0,0])
    }
    eye??=choices[0]??r.poly[0];at??=choices.at(-1)??r.poly[2]
    return {name:r.id,level:l.id,view:{eye:xyz(eye,l.y+1.55).map(round),at:xyz(at,l.y+.99).map(round),fov:68}}
  })
}
