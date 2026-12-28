import test from 'node:test'
import assert from 'node:assert/strict'
import {shell} from '../../web/core/shell.js'
import {overlap} from '../../web/core/math.js'

const rect=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]
const room={id:'a',poly:rect(0,0,5,6)}
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const sub=(a,b)=>a.map((x,i)=>x-b[i])
function verify(parts){
  assert.equal(new Set(parts.map(p=>p.name)).size,parts.length)
  let volume=0
  for(const p of parts){
    const {positions:v,normals:n,indices:ix,uvs}=p
    assert.ok(v instanceof Float32Array&&ix instanceof Uint32Array)
    assert.equal(v.length,n.length)
    assert.equal(v.length*2,uvs.length*3)
    assert.ok(uvs.every(Number.isFinite))
    const edges=new Set()
    const center=[0,1,2].map(j=>v.reduce((a,x,i)=>i%3===j?a+3*x/v.length:a,0))
    let vol=0
    for(let i=0;i<ix.length;i+=3){
      const pts=[...ix.slice(i,i+3)].map(j=>[...v.slice(3*j,3*j+3)])
      const [a,b,c]=pts, normal=cross(sub(b,a),sub(c,a))
      const d=dot(normal,sub(a,center))
      assert.ok(d>0,p.name+' inverted or degenerate '+d)
      assert.ok(dot(normal,n.slice(3*ix[i],3*ix[i]+3))>0)
      vol+=d/6
      for(let j=0;j<3;j++){
        const u=pts[j],w=pts[(j+1)%3]
        if(!edges.delete(w+'>'+u)){
          assert.ok(!edges.has(u+'>'+w),p.name)
          edges.add(u+'>'+w)
        }
      }
    }
    assert.equal(edges.size,0,p.name+' open edge')
    assert.ok(vol>0)
    volume+=vol
  }
  return volume
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)
test('exterior and interior mitres, both windings, area and volume',()=>{
  for(const poly of [room.poly,[...room.poly].reverse(),[[0,0],[5,0],[5,3],[3,3],[3,6],[0,6]]]){
    const parts=shell({rooms:[{...room,poly}]})
    verify(parts)
    const walls=parts.filter(p=>p.kind==='wall')
    near(verify(walls),22*.2*2.7)
    const bases=walls.filter(p=>p.finish!=='cut').map(p=>[0,3,6,9].map(i=>[p.positions[i],p.positions[i+2]]))
    for(const [i,b] of bases.entries()) for(const a of bases.slice(0,i)) assert.ok(overlap(a,b)<1e-5)
    for(const [x,z] of [[-.099,-.099],[5.099,-.099],[-.099,6.099],[5.099,poly.length===4?6.099:3.099]]){
      assert.ok(bases.some(base=>overlap(rect(x-.001,z-.001,.002,.002),base)>0),'outside corner slit')
    }
  }
})
test('party walls at T junctions, reveals and joinery',()=>{
  const p={rooms:[room,{id:'b',poly:rect(5,0,3,3)},{id:'c',poly:rect(5,3,3,3)}],
    openings:[{room:'a',edge:1,at:1.5},{room:'a',kind:'window',at:2}]}
  const parts=shell(p)
  verify(parts)
  const walls=parts.filter(p=>p.kind==='wall')
  assert.ok(walls.every(p=>p.side?.room))
  near(verify(walls),(28*.2+5.8*.12+2.84*.12)*2.7-.9*2.1*.12-1.5*1.3*.2)
  for(const part of ['leaf','lever','mullion','pane','sill']) assert.ok(parts.some(p=>p.name.includes(part)))
})
test('open terrace, upstairs guard and stair hole',()=>{
  const p={levels:[{id:'g'},{id:'u',y:2.86}],rooms:[room,{id:'terrace',poly:rect(5,0,2,6),open:true},
    {id:'upper',poly:room.poly,level:'u'}],stairs:[{at:[1,.8]}]}
  const parts=shell(p)
  verify(parts)
  const upper=parts.filter(p=>p.level==='u')
  assert.ok(upper.some(p=>p.kind==='rail'))
  assert.ok(parts.some(p=>p.name.includes('stringer')))
  assert.ok(parts.filter(p=>p.room==='terrace').every(p=>['rail','slab','floor'].includes(p.kind)))
  near(verify(upper.filter(p=>p.kind==='floor')),(5.2*6.2-1.02*(15*.2725+.04))*.018)
})

// A convex contact has a separating plane. Test both face normals and edge crosses.
function disjoint(parts){
  const cache=parts.map(p=>{
    const vertices=[],faces=[],edges=new Map()
    for(let i=0;i<p.positions.length;i+=3){
      const v=[...p.positions.slice(i,i+3)]
      vertices.push(v)
      if(i===0||p.normals.slice(i,i+3).some((x,j)=>x!==p.normals[i+j-3]))
        faces.push([[...p.normals.slice(i,i+3)],v])
    }
    const bounds=[0,1,2].map(i=>[Math.min(...vertices.map(v=>v[i])),Math.max(...vertices.map(v=>v[i]))])
    const directions=()=>{
      if(!edges.size) for(let i=0;i<p.indices.length;i++){
        const d=sub(vertices[p.indices[i]],vertices[p.indices[i%3===2?i-2:i+1]])
        const u=d.map(x=>x/Math.hypot(...d))
        edges.set(u.map(v=>v.toFixed(4)).join(),u)
      }
      return [...edges.values()]
    }
    return {vertices,faces,bounds,name:p.name,directions}
  })
  const separated=(a,b)=>a.faces.some(([n,v])=>b.vertices.every(q=>dot(n,sub(q,v))>=-1e-5))
  const failures=[]
  for(const [i,a] of cache.entries()) for(const b of cache.slice(i+1)){
    if(a.bounds.some(([l,h],i)=>l>=b.bounds[i][1]-1e-5||h<=b.bounds[i][0]+1e-5)) continue
    if(separated(a,b)||separated(b,a)) continue
    if(a.directions().some(e=>b.directions().some(f=>{
      const n=cross(e,f)
      if(Math.hypot(...n)<.0001) return false
      const x=a.vertices.map(q=>dot(q,n)),z=b.vertices.map(q=>dot(q,n))
      const eps=1e-5*Math.hypot(...n)
      return Math.max(...x)<=Math.min(...z)+eps||Math.max(...z)<=Math.min(...x)+eps
    }))) continue
    failures.push(a.name+' × '+b.name)
  }
  assert.deepEqual(failures.slice(0,12),[])
}
test('solids only touch at real contacts, including stair joinery',()=>{
  const p={levels:[{id:'g'},{id:'u',y:2.86}],rooms:[room,{id:'b',poly:rect(5,0,3,3)},
    {id:'c',poly:rect(5,3,3,3)},{id:'upper',poly:room.poly,level:'u'}],
    openings:[{room:'a',edge:1,at:1.5},{room:'a',kind:'window',at:2}],stairs:[{at:[1,.8]}]}
  disjoint(shell(p))
})
test('each example shell is watertight and free of solid intersections',async()=>{
  const {readFileSync}=await import('node:fs')
  for(const file of ['family','garden','studio','modern-apartment','one-person-one-dog']){
    const parts=shell(JSON.parse(readFileSync(new URL('../../web/plans/'+file+'.json',import.meta.url))))
    verify(parts)
    disjoint(parts)
  }
})
test('a double-height bay has no intermediate floor, with continuous outer walls',()=>{
  const p={levels:[{id:'g'},{id:'u'}],rooms:[room,{id:'bay',poly:rect(0,0,3,6),level:'u',void:true},
    {id:'bridge',poly:rect(3,0,2,6),level:'u'}]}
  const parts=shell(p)
  verify(parts)
  disjoint(parts)
  assert.ok(parts.some(q=>q.kind==='rail'&&q.level==='u'))
  assert.ok(!parts.some(q=>q.kind==='floor'&&q.room==='bay'))
  assert.ok(parts.filter(q=>q.kind==='wall'&&q.finish!=='cut'&&q.room==='bay').every(q=>Math.abs(Math.min(...q.positions.filter((_,i)=>i%3===1))-2.7)<1e-5))
  assert.ok(parts.filter(q=>q.level==='g'&&q.kind==='ceiling').every(q=>q.positions.every((x,i)=>i%3||x>=3)))
})
test('a partial party wall closes a stepped exterior even with unequal skins',()=>{
  const parts=shell({wall:{inner:.12,outer:.22},rooms:[room,{id:'bay',poly:rect(5,1,2,4)}]})
  verify(parts)
  disjoint(parts)
  const wall=parts.filter(q=>q.kind==='wall')
  near(verify(wall),(38+26*.11+4*.11**2-4.78*5.78-.05*4-1.83*3.78)*2.7)
})
test('a rotated flight cuts a rotated hole without carving the whole bounding rectangle',()=>{
  const poly=rect(0,0,8,8)
  const parts=shell({levels:[{id:'g'},{id:'u',y:2.86}],rooms:[{id:'r',poly},{id:'u1',level:'u',poly}],stairs:[{at:[2,2],yaw:37}]})
  verify(parts)
  disjoint(parts)
  near(verify(parts.filter(p=>p.kind==='floor'&&p.level==='u')),(8.2*8.2-1.02*(15*.2725+.04))*.018)
})
test('a jamb can terminate exactly at the end of a mitre',()=>{
  const parts=shell({rooms:[room],openings:[{room:'a',edge:0,at:.55,width:.9,kind:'door'}]})
  verify(parts)
  disjoint(parts)
})
test('a three metre storey with 2.7 m clear height has a continuous slab and soffit',()=>{
  const parts=shell({levels:[{id:'g'},{id:'u',y:3}],rooms:[room,{id:'up',level:'u',poly:room.poly}]})
  verify(parts)
  disjoint(parts)
  near(verify(parts.filter(p=>p.level==='u'&&p.kind==='slab')),(.3-.018-.012)*5.2*6.2)
  near(verify(parts.filter(p=>p.level==='g'&&p.kind==='ceiling')),.012*5.2*6.2)
})
test('new doors remain articulated, sealed and disjoint at all opening fractions',()=>{
  for(const kind of ['door','double-door','french','sliding']) for(const open of [0,.35,1]){
    const parts=shell({rooms:[room],openings:[{room:'a',kind,open,at:2.5,trim:'trim-walnut'}]})
    verify(parts);disjoint(parts)
    assert.ok(parts.some(p=>p.kind==='door'&&p.finish==='trim-walnut'))
    assert.equal(parts.some(p=>p.kind==='glass'),['sliding','french'].includes(kind))
  }
})
test('pitched roof panels and gable closures on a stepped plan',()=>{
  for(const kind of ['gable','shed','flat']){
    const parts=shell({roof:{kind},rooms:[room,{id:'b',poly:rect(5,1,2,4)}]})
    verify(parts);disjoint(parts)
    assert.ok(parts.some(p=>p.kind==='roof'))
    assert.equal(parts.some(p=>p.name.includes('gable')),kind!=='flat')
  }
})
test('plaster, room colours and the neutral cut surface stay on the correct side',()=>{
  const parts=shell({rooms:[{...room,wall:'sage',walls:{0:'ochre'}},{id:'b',poly:rect(5,0,4,6),wall:'blush'}],
    outside:{wall:'render'}})
  const walls=parts.filter(p=>p.kind==='wall')
  const at=(p,i)=>Array.from(p.positions).filter((_,n)=>n%3===i)
  assert.ok(walls.filter(w=>w.finish==='cut').length>8)
  for(const w of walls){
    if(w.finish==='cut'){near(Math.max(...at(w,1)),2.7);continue}
    near(Math.max(...at(w,1)),2.697)
    const [x,z]=[0,2].map(i=>at(w,i))
    if(Math.min(...x)<-.01||Math.max(...x)>9.01||Math.min(...z)<-.01||Math.max(...z)>6.01)
      assert.equal(w.finish,'render')
    else assert.equal(w.finish,w.room==='b'?'blush':Math.max(...z)<.11?'ochre':'sage')
  }
})
test('trim V follows each jamb, head and skirting, with plain fallback for missing wood',()=>{
  const options={rooms:[{...room,floor:'parquet'}],trim:'oak',openings:[{room:'a',kind:'window',at:2.1,trim:'walnut'}]}
  const finishes=[{id:'parquet',for:['floor'],map:'herringbone'},{id:'paint',for:['wall']},
    ...['oak','walnut'].map(id=>({id,for:['trim'],map:'grain',size:[.25,1]}))]
  const parts=shell(options,finishes)
  for(const [label,axis,finish] of [['jamb',1,'walnut'],['head',0,'walnut'],['skirting',0,'oak']]){
    const m=parts.find(p=>p.name.includes(label))
    assert.equal(m.finish,finish)
    const span=a=>Math.max(...a)-Math.min(...a)
    const face=Array.from(m.normals.keys()).filter(i=>i%3===2&&m.normals[i]>.9999).map(i=>(i-2)/3)
    const along=span(face.map(i=>m.positions[3*i+axis]))
    assert.ok(along>1)
    near(span(face.map(i=>m.uvs[2*i+1])),along)
  }
  const plain=shell({...options,trim:'parquet'},finishes.slice(0,2))
  assert.ok(plain.filter(p=>['window','trim'].includes(p.kind)).every(p=>p.finish==='paint'))
})
