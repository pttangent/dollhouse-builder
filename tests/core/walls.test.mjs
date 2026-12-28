import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {shell} from '../../web/core/index.js'
import {normalize} from '../../web/core/plan.js'
import {layout,ceilingY} from '../../web/core/layout.js'
import {dot,sub} from '../../web/core/math.js'

const web=new URL('../../web/',import.meta.url),json=p=>JSON.parse(readFileSync(new URL(p,web)))
const finishes=json('public/finishes.json')

// Stand in front of every wall of every room and look at it: wherever there is no opening, there must be wall.
for(const file of readdirSync(new URL('plans/',web)).filter(f=>f.endsWith('.json')&&f!=='houses.json')) test('every wall of '+file+' stands',()=>{
  const plan=normalize(json('plans/'+file)),missing=[]
  const faces=[]
  for(const p of shell(plan,finishes)) if(p.kind==='wall') for(let i=0;i<p.indices.length;i+=3){
    const t=[0,1,2].map(k=>{const j=p.indices[i+k]*3;return [p.positions[j],p.positions[j+1],p.positions[j+2]]}),n=p.normals.slice(p.indices[i]*3,p.indices[i]*3+3)
    if(Math.abs(n[1])<.1) faces.push({t,n,level:p.level})
  }
  for(const w of layout(plan).walls) if(!w.hidden&&!w.rail) for(const s of w.sides){
    const top=Math.min(ceilingY(plan,w.level),typeof w.solid[0].room.enclosed==='number'?w.level.y+w.solid[0].room.enclosed:Infinity)
    const near=faces.filter(f=>f.level===w.level.id&&f.n[0]*s.normal[0]+f.n[2]*s.normal[1]>.99&&Math.abs(dot(sub([f.t[0][0],f.t[0][2]],w.a),s.normal)-w.half)<.002)
      .map(f=>f.t.map(q=>[dot(sub([q[0],q[2]],w.a),w.v),q[1]]))
    const lo=.12,hi=w.length-.12
    for(let i=0;i<=20;i++) for(const h of [.15,.5,.93]){
      const x=lo+(hi-lo)*i/20,y=w.level.y+.02+(top-w.level.y-.04)*h
      if(hi<lo||w.cuts.some(c=>x>c.lo-.004&&x<c.hi+.004&&y>w.level.y+c.o.sill-.004&&y<w.level.y+c.o.sill+c.o.height+.004)) continue
      const hit=near.some(([a,b,c])=>{
        const side=(p,q)=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]),d=[side(a,b),side(b,c),side(c,a)]
        return d.every(v=>v>-1e-6)||d.every(v=>v<1e-6)
      })
      if(!hit) missing.push(`${s.room.id} ${w.a}-${w.b} at ${x.toFixed(2)}, ${y.toFixed(2)}`)
    }
  }
  assert.deepEqual(missing,[])
})
