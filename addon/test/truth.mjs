import {Vector3} from 'three'
import {reference} from '../../tests/light/truth.mjs'
import {build} from '../../web/core/light/bvh.js'
import {hours,study} from '../study.js'
import {points} from './compare.mjs'

// The path tracer gets original triangles, its own intersection code and no atlas data.
export function truth(spp=2048) {
  const {group,point,setHour}=study(),faces=[],albedo=[]
  for(const mesh of group.children) {
    const {index,attributes}=mesh.geometry
    for(let i=0;i<index.count;i+=3) {
      const vertices=[0,1,2].map(k=>new Vector3().fromBufferAttribute(attributes.position,index.getX(i+k)).applyMatrix4(mesh.matrixWorld))
      const [a,b,c]=vertices
      const u=b.clone().sub(a).normalize(),n=u.clone().cross(c.clone().sub(a)).normalize(),v=n.clone().cross(u)
      const poly=vertices.map(p=>[u.dot(p),v.dot(p)])
      const x=Math.min(...poly.map(p=>p[0])),y=Math.min(...poly.map(p=>p[1]))
      for(const p of poly) {p[0]-=x;p[1]-=y}
      const o=u.clone().multiplyScalar(x).addScaledVector(v,y).addScaledVector(n,n.dot(a))
      faces.push({points:vertices.map(p=>p.toArray()),n:n.toArray(),u:u.toArray(),v:v.toArray(),o:o.toArray(),
        d:n.dot(a),poly,w:Math.max(...poly.map(p=>p[0])),h:Math.max(...poly.map(p=>p[1])),nx:1,ny:1,start:faces.length})
      albedo.push(...mesh.material.color.toArray().map(v=>Math.min(.95,v)))
    }
  }
  const t={tree:build(faces),faces,albedo}
  return hours.map(hour=>{
    const {sun,sky}=setHour(hour)
    const light={sun:{dir:sun.position.clone().normalize().toArray(),colour:sun.color.toArray(),strength:sun.intensity,
      sky:{strength:sky.strength,zenith:sky.zenith.toArray(),horizon:sky.horizon.toArray()}}}
    t.lamps=point.intensity?[{item:1,owner:-1,at:point.position.toArray(),color:point.color.toArray(),lumens:point.intensity*135}]:[]
    return points.map(([x,,z])=>reference({t,light},x,.0003,z,[0,1,0],spp).truth)
  })
}
