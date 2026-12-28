// The solver stores one irradiance per patch. A texel gathers only coplanar neighbours.
// A patch buried behind a sofa says nothing about the open wall above it: `open` (0..1, how free it lies) weighs it down.
export function atlas(charts,patches,pack,open) {
  const {width,height,offsets,weights,indices}=charts
  const data=pack?new Uint16Array(width*height*4):new Float32Array(width*height*4)
  const alpha=pack?pack(1):1
  const say=open && Float32Array.from(open,a=>{const t=Math.max(0,Math.min(1,(a-.35)/.4));return .004+t*t*(3-2*t)})
  for (let i=0;i<width*height;i++) {
    let r=0,g=0,b=0,all=0
    for (let j=offsets[i];j<offsets[i+1];j++) {
      const k=indices[j]*3,w=say?weights[j]*say[indices[j]]:weights[j]
      all+=w
      r+=w*patches[k];g+=w*patches[k+1];b+=w*patches[k+2]
    }
    if (say && all) {r/=all;g/=all;b/=all}
    data[4*i]=pack?pack(r):r
    data[4*i+1]=pack?pack(g):g
    data[4*i+2]=pack?pack(b):b
    data[4*i+3]=alpha
  }
  return data
}

// Sample only probes on the same side of a wall as the item.
export function coefficients(grid,box,room) {
  const {origin,size,step,sh,tags,rooms}=grid
  const tag=rooms.indexOf(room)+1,out=new Float32Array(16)
  const p=origin.map((x,k)=>Math.max(0,Math.min(size[k]-1,((box.min[k]+box.max[k])*.5-x)/step)))
  const [x,y,z]=p.map(Math.floor)
  let weight=0
  for (let a=x;a<=x+1 && a<size[0];a++) for (let b=y;b<=y+1 && b<size[1];b++) for (let c=z;c<=z+1 && c<size[2];c++) {
    const i=a+size[0]*(b+c*size[1])
    if (!tag || tags[i]!==tag) continue
    const w=(1-Math.abs(a-p[0]))*(1-Math.abs(b-p[1]))*(1-Math.abs(c-p[2]))
    weight+=w
    for(let j=0;j<12;j++) out[j+Math.floor(j/3)]+=sh[12*i+j]*w
  }
  if (weight) for (let i=0;i<out.length;i++) out[i]/=weight
  return out
}
