// Loads an animal without a browser and measures its skin in any pose. Shared by the motion test and by measure.mjs.
import {readFile} from 'node:fs/promises'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {Body,ORDER,UP,unpack} from '../../web/view/motion.js'
import {fitted} from '../../web/view/acts.js'

const people=new URL('../../web/public/people/',import.meta.url)
export const clips=await unpack(await readFile(new URL('moves.bin',people)))
function glb(file) {
  const b=readFileSync(new URL(file,people)),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n)
  const read=i=>{
    const a=g.accessors[i],view=g.bufferViews[a.bufferView],wide={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],K={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType]
    const at=(view.byteOffset??0)+(a.byteOffset??0)
    return new K(bin.buffer.slice(bin.byteOffset+at,bin.byteOffset+at+a.count*wide*K.BYTES_PER_ELEMENT))
  }
  const p=g.meshes[0].primitives[0],s=g.skins[0]
  return {nodes:g.nodes,joints:s.joints,p:read(p.attributes.POSITION),normal:read(p.attributes.NORMAL),uv:read(p.attributes.TEXCOORD_0),j:read(p.attributes.JOINTS_0),w:read(p.attributes.WEIGHTS_0),index:read(p.indices),unit:g.accessors[p.attributes.WEIGHTS_0].componentType===5121?1/255:1}
}
const SIDES=[['Left',1],['Right',-1]],RINGS=[.2,.22,.24,.26,.28,.3,.32,.34,.36,.38,.4,.42,.44,.46,.48]
export function animal(file) {
  const m=glb(file),count=m.p.length/3,bones=ORDER.map(name=>Object.assign(new T.Bone(),{name})),root=new T.Group()
  for (const [i,b] of bones.entries()) {
    const node=m.nodes.find(n=>n.name===ORDER[i])
    b.position.fromArray(node.translation??[0,0,0])
    ;(UP[i]<0?root:bones[UP[i]]).add(b)
  }
  const place=ORDER.map((_,i)=>{const o=[0,0,0];for (let b=i;b>=0;b=UP[b]) bones[b].position.toArray().forEach((n,e)=>o[e]+=n);return o})
  const slot=m.joints.map(j=>ORDER.indexOf(m.nodes[j].name)),W=new Float32Array(count*21)
  for (let i=0;i<count;i++) for (let e=0;e<4;e++) W[i*21+slot[m.j[i*4+e]]]+=m.w[i*4+e]*m.unit
  const sum=(i,list)=>list.reduce((s,b)=>s+W[i*21+b],0),P=i=>[m.p[i*3],m.p[i*3+1],m.p[i*3+2]]
  // Rings round each arm, where its skin crosses a plane at rest
  const rings=[]
  for (const [side,s] of SIDES) for (const x of RINGS) {
    const cut=new Map()
    for (let t=0;t<m.index.length;t+=3) for (let e=0;e<3;e++) {
      const a=m.index[t+e],b=m.index[t+(e+1)%3],u=m.p[a*3]*s-x,v=m.p[b*3]*s-x
      if (u*v>=0 || m.p[a*3+1]<.42 || m.p[a*3+1]>.66 || sum(a,[5,4,20,0,1])>.3) continue
      const k=u/(u-v),q=P(a).map((n,i)=>n+(P(b)[i]-n)*k)
      cut.set(q.map(n=>Math.round(n*2000)).join(),{a,b,k,q})
    }
    const list=[...cut.values()],my=list.reduce((n,c)=>n+c.q[1],0)/list.length,mz=list.reduce((n,c)=>n+c.q[2],0)/list.length
    list.sort((c,d)=>Math.atan2(c.q[1]-my,c.q[2]-mz)-Math.atan2(d.q[1]-my,d.q[2]-mz))
    if (list.length>5) rings.push({side,x,list})
  }
  const limb={Left:[7,8,9],Right:[11,12,13]},paws=[],head=[],trunk=[]
  for (let i=0;i<count;i++) {
    for (const [side] of SIDES) if (sum(i,limb[side].slice(1))>.75) paws.push([i,side])
    if (sum(i,[5])>.8) head.push(i)
    if (sum(i,[0,1,2,3])>.85) trunk.push(i)
  }
  const skin=new Float32Array(count*3),turned=new Float32Array(count*3)
  const areaOf=(ring,data)=>{
    const o=[0,0,0],q=ring.list.map(({a,b,k})=>[0,1,2].map(e=>data[a*3+e]+(data[b*3+e]-data[a*3+e])*k))
    for (let i=0;i<q.length;i++) {const c=q[i],d=q[(i+1)%q.length];o[0]+=c[1]*d[2]-c[2]*d[1];o[1]+=c[2]*d[0]-c[0]*d[2];o[2]+=c[0]*d[1]-c[1]*d[0]}
    return Math.hypot(...o)/2
  }
  for (const r of rings) r.area=areaOf(r,m.p)
  const arms=[];for (let t=0;t<m.index.length;t+=3) {const [a,b,c]=m.index.subarray(t,t+3);if ([a,b,c].every(i=>sum(i,[7,8,9,11,12,13])>.6)) arms.push([a,b,c])}
  const k=Object.assign(new Body(root,clips),{fit:fitted({position:m.p,uv:m.uv,index:m.index},76/512)}),mat=ORDER.map(()=>new T.Matrix4())
  return {k,root,bones,count,
    pose() {
      root.updateMatrixWorld(true)
      bones.forEach((b,i)=>mat[i].copy(b.matrixWorld).multiply(new T.Matrix4().makeTranslation(...place[i].map(n=>-n))))
      for (let i=0;i<count;i++) {
        const x=m.p[i*3],y=m.p[i*3+1],z=m.p[i*3+2],a=m.normal[i*3],b=m.normal[i*3+1],c=m.normal[i*3+2];let X=0,Y=0,Z=0,A=0,B=0,C=0
        for (let e=0;e<4;e++) {
          const w=m.w[i*4+e]*m.unit
          if (!w) continue
          const n=mat[slot[m.j[i*4+e]]].elements
          X+=w*(n[0]*x+n[4]*y+n[8]*z+n[12]);Y+=w*(n[1]*x+n[5]*y+n[9]*z+n[13]);Z+=w*(n[2]*x+n[6]*y+n[10]*z+n[14])
          A+=w*(n[0]*a+n[4]*b+n[8]*c);B+=w*(n[1]*a+n[5]*b+n[9]*c);C+=w*(n[2]*a+n[6]*b+n[10]*c)
        }
        skin[i*3]=X;skin[i*3+1]=Y;skin[i*3+2]=Z;turned[i*3]=A;turned[i*3+1]=B;turned[i*3+2]=C
      }
      return skin
    },
    // How thick the thinnest place of an arm still is, of what it was: 1 is untouched
    thin() {
      let least=1,at=''
      for (const r of rings) {const n=Math.sqrt(areaOf(r,skin)/r.area);if (n<least) {least=n;at=r.side+' '+r.x}}
      return {least,at}
    },
    // Triangles of the arms that look inwards
    flipped() {
      let n=0
      for (const [a,b,c] of arms) {
        const u=[0,1,2].map(e=>skin[b*3+e]-skin[a*3+e]),v=[0,1,2].map(e=>skin[c*3+e]-skin[a*3+e]),q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
        if ([0,1,2].reduce((s,e)=>s+q[e]*(turned[a*3+e]+turned[b*3+e]+turned[c*3+e]),0)<0) n++
      }
      return n/arms.length
    },
    // How deep paws and forearms are in head and trunk, in metres. every: only some of the points, for speed
    deep(every=3,points) {
      const out={head:0,trunk:0}
      for (const [name,body] of [['head',head],['trunk',trunk]]) for (let i=0;i<(points??paws).length;i+=points?1:every) {
        const q=points?points[i]:[0,1,2].map(e=>skin[paws[i][0]*3+e]);let best=1,near=-1
        for (const b of body) {const d=(skin[b*3]-q[0])**2+(skin[b*3+1]-q[1])**2+(skin[b*3+2]-q[2])**2;if (d<best) {best=d;near=b}}
        const l=Math.hypot(turned[near*3],turned[near*3+1],turned[near*3+2]),d=[0,1,2].reduce((s,e)=>s+(skin[near*3+e]-q[e])*turned[near*3+e],0)/l
        if (d>out[name] && d>Math.sqrt(best)*.6 && best<.01) out[name]=d
      }
      return out
    },
    // Lowest point of each foot in the body's space
    feet() {return ['Left','Right'].map(s=>{const b=bones[ORDER.indexOf(s+'Foot')];return new T.Vector3().setFromMatrixPosition(b.matrixWorld)})},
    wrist() {return Math.max(...[9,13].map(i=>2*Math.acos(Math.min(1,Math.abs(bones[i].quaternion.w)))*180/Math.PI))}
  }
}
