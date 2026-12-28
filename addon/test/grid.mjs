// Offline numerical reference only. Ray intersections replace rasterization and shadow maps.
import {Raycaster,SphericalHarmonics3,Vector3} from 'three'
import {LightProbeGridWebGL} from 'three/addons/lighting/LightProbeGridWebGL.js'
import {bounds,resolution,study} from '../study.js'
import {points} from './compare.mjs'

const axes=['x','y','z']
const grid=new LightProbeGridWebGL(...bounds.getSize(new Vector3()).toArray(),...resolution)
bounds.getCenter(grid.position)
const origins=[],directions=[]
for(let z=0;z<resolution[2];z++) for(let y=0;y<resolution[1];y++) for(let x=0;x<resolution[0];x++)
  origins.push(grid.getProbePosition(x,y,z,new Vector3()))
let total=0
for(let face=0;face<6;face++) for(let i=0;i<8;i++) for(let j=0;j<8;j++) {
  const coords=[face%2?1:-1,(i+.5)/4-1,(j+.5)/4-1]
  const d=new Vector3(...coords.slice(face>>1),...coords.slice(0,face>>1))
  const w=d.length()**-3,basis=[]
  total+=w
  SphericalHarmonics3.getBasisAt(d.normalize(),basis)
  directions.push({d,w,basis})
}

function sample(probes,p,n) {
  const out=new Vector3(),temp=new Vector3()
  if(!probes) return out
  // The fixture has one-metre cells. r187 biases the query by half a cell.
  const pos=p.clone().addScaledVector(n,.5).sub(bounds.min)
  const [x,y]=resolution
  const [u,v,w]=axes.map((k,i)=>Math.min(resolution[i]-1,Math.max(0,pos[k]-.5)))
  if(axes.some((k,i)=>pos[k]<-.01||pos[k]>resolution[i]+.01)) return out
  for(let i=Math.floor(u);i<=Math.ceil(u);i++) for(let j=Math.floor(v);j<=Math.ceil(v);j++)
    for(let k=Math.floor(w);k<=Math.ceil(w);k++) {
      const weight=(1-Math.abs(u-i))*(1-Math.abs(v-j))*(1-Math.abs(w-k))
      out.addScaledVector(probes[i+x*(j+y*k)].getIrradianceAt(n,temp),weight)
    }
  return out.max(new Vector3())
}

const {group,point,setHour}=study()
const ray=new Raycaster(),occlusion=new Raycaster()
function radiance(origin,d,{sun,sky},previous) {
  ray.set(origin,d)
  ray.near=.01
  const hit=ray.intersectObjects(group.children,false)[0]
  if(!hit) {
    const c=sky.horizon.clone().lerp(sky.zenith,d.y)
    return new Vector3(c.r,c.g,c.b).multiplyScalar(d.y>0?sky.strength/Math.PI:0)
  }
  const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  const p=hit.point.clone().addScaledVector(n,.0003)
  const value=sample(previous,p,n)
  for(const light of [sun,point]) {
    if(!light.intensity) continue
    const delta=light.position.clone()
    if(light===point) delta.sub(p)
    const length=delta.length(),cos=n.dot(delta.normalize())
    if(cos<=0) continue
    occlusion.set(p,delta)
    occlusion.far=light===point?length:Infinity
    if(occlusion.intersectObjects(group.children,false).length) continue
    const c=light.color
    value.addScaledVector(new Vector3(c.r,c.g,c.b),cos*light.intensity/(light===point?length*length:1))
  }
  const c=hit.object.material.color
  return value.multiply(new Vector3(c.r,c.g,c.b)).multiplyScalar(1/Math.PI)
}

export function gridReference(hour) {
  const light=setHour(hour)
  let previous
  for(let pass=0;pass<5;pass++) {
    previous=origins.map(origin=>{
      const sh=new SphericalHarmonics3()
      for(const {d,w,basis} of directions) {
        const rgb=radiance(origin,d,light,previous)
        for(let i=0;i<9;i++) sh.coefficients[i].addScaledVector(rgb,basis[i]*w)
      }
      return sh.scale(4*Math.PI/total)
    })
  }
  return points.map(p=>sample(previous,new Vector3(...p),new Vector3(0,1,0)).toArray())
}
