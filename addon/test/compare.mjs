import {DataUtils,Raycaster,Vector3} from 'three'

// Fixed world positions, clear of every solid.
export const points=[-1.5,-.5,.5,1.5].flatMap(z=>[-2,-1,0,1,2].map(x=>[x,0,z]))
  .filter(([x,,z])=>!(z<0&&z> -1&&Math.abs(x)===1)&&!(x===0&&z===.5))

export function readMap(base,texture) {
  const {data,width}=texture.image
  return points.map(p=>{
    const ray=new Raycaster(new Vector3(p[0],1,p[2]),new Vector3(0,-1,0))
    const {uv1}=ray.intersectObject(base)[0]
    const x=uv1.x*width-.5,y=uv1.y*width-.5,rgb=[0,0,0]
    for(let i=Math.floor(x);i<=Math.floor(x)+1;i++) for(let j=Math.floor(y);j<=Math.floor(y)+1;j++) {
      const weight=(1-Math.abs(x-i))*(1-Math.abs(y-j))
      for(let k=0;k<3;k++) rgb[k]+=weight*DataUtils.fromHalfFloat(data[4*(i+j*width)+k])
    }
    return rgb
  })
}

export function error(values,truth) {
  const actual=values.flat(),expected=truth.flat()
  return 100*actual.reduce((sum,v,i)=>sum+Math.abs(v-expected[i]),0)/expected.reduce((a,b)=>a+b)
}
