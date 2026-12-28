// node --use-bundled-ca assets/solid.mjs [address]   Measures what of each thing really stops light and writes assets/solid.json.
// A tripod lamp is not a post and a table is not a crate. Twelve slices by height, each kept where it is more filled than open.
// Boxes are [x0,x1,y0,y1,z0,z1] as parts of the thing's size. A thing without an entry is one full box. Needs the page and Chrome.
import {writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const b=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
const address=process.argv[2]??'http://127.0.0.1:5190/', N=4
const measure=async([part,of])=>{
  const {models,base}=await import(new URL('view/materials.js',document.baseURI)), T=await import('three')
  const items=(await (await fetch(new URL('catalogue.json',base))).json()).items.filter((_,i)=>i%of===part), out={}
  const G=24,S=12
  for(const a of items){
    const g=await models.loadAsync(new URL(a.glb_small||a.glb,base).href)
    g.scene.updateMatrixWorld(true)
    const [w,h,d]=a.size, y0=a.mount==='ceiling'?-h:0, z0=a.mount==='wall'?0:-d/2
    const front=new Uint8Array(S*4*G),side=new Uint8Array(S*4*G),top=new Uint8Array(S*G*G)
    const lo=Array.from({length:S},()=>[1,1]),hi=Array.from({length:S},()=>[0,0])
    const bin=(v,n)=>Math.max(0,Math.min(n-1,Math.floor(v*n)))
    g.scene.traverse(o=>{
      if(!o.isMesh || o.material.transmission>.4 || o.material.transparent && o.material.opacity<.5) return
      const p=o.geometry.attributes.position,ix=o.geometry.index,n=ix?ix.count:p.count,v=[0,1,2].map(()=>new T.Vector3())
      for(let i=0;i<n;i+=3){
        for(let k=0;k<3;k++) v[k].fromBufferAttribute(p,ix?ix.getX(i+k):i+k).applyMatrix4(o.matrixWorld)
        const [A,B,C]=v.map(q=>[(q.x+w/2)/w,(q.y-y0)/h,(q.z-z0)/d])
        const len=(P,Q)=>Math.max(...P.map((x,k)=>Math.abs(x-Q[k])))
        const m=Math.min(60,1+Math.ceil(Math.max(len(A,B),len(B,C),len(A,C))*S*4*1.5))
        for(let s=0;s<=m;s++) for(let t=0;t<=m-s;t++){
          const [x,y,z]=A.map((q,k)=>q+(B[k]-q)*s/m+(C[k]-q)*t/m),l=bin(y,S)
          front[bin(y,S*4)*G+bin(x,G)]=1;side[bin(y,S*4)*G+bin(z,G)]=1;top[(l*G+bin(x,G))*G+bin(z,G)]=1
          lo[l]=[Math.min(lo[l][0],x),Math.min(lo[l][1],z)];hi[l]=[Math.max(hi[l][0],x),Math.max(hi[l][1],z)]
        }
      }
    })
    const slabs=[]
    for(let l=0;l<S;l++){
      if(hi[l][0]<=lo[l][0]) continue
      const [x0,z0]=lo[l].map(v=>bin(v,G)),[x1,z1]=hi[l].map(v=>bin(v,G)+1)
      let f=0,s=0,u=0
      for(let y=l*4;y<l*4+4;y++){for(let x=x0;x<x1;x++) f+=front[y*G+x];for(let z=z0;z<z1;z++) s+=side[y*G+z]}
      for(let x=x0;x<x1;x++) for(let z=z0;z<z1;z++) u+=top[(l*G+x)*G+z]
      if(Math.max((f/(4*(x1-x0))+s/(4*(z1-z0)))/2,u/((x1-x0)*(z1-z0)))<.48) continue
      const box=[lo[l][0],hi[l][0],l/S,(l+1)/S,lo[l][1],hi[l][1]].map(v=>Math.max(0,Math.min(1,v))),last=slabs.at(-1)
      if(last && Math.abs(last[3]-box[2])<1e-6 && [0,1,4,5].every(k=>Math.abs(last[k]-box[k])<.09)){
        last[3]=box[3];for(const k of [0,4]) last[k]=Math.min(last[k],box[k]);for(const k of [1,5]) last[k]=Math.max(last[k],box[k])
      } else slabs.push(box)
    }
    const volume=slabs.reduce((n,[a,b,c,d,e,f])=>n+(b-a)*(d-c)*(f-e),0)
    if(volume<.86) out[a.id]=slabs.slice(0,5).map(s=>s.map(v=>+v.toFixed(3)))
  }
  return out
}
const parts=await Promise.all(Array.from({length:N},async(_,k)=>{
  const p=await b.newPage();p.setDefaultTimeout(0);await p.goto(address);await p.waitForSelector('html[data-ready=true]')
  return p.evaluate(measure,[k,N])
}))
await b.close()
const all=Object.fromEntries(Object.entries(Object.assign({},...parts)).sort(([a],[b])=>a<b?-1:1))
writeFileSync(new URL('solid.json',import.meta.url),'{\n'+Object.entries(all).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n}\n')
console.log(Object.keys(all).length,'things are not full boxes')
for(const id of ['mk-tripod-lamp','mk-loveseat','dh-coffee-table','ph-armchair-01','mk-tv-unit']) console.log(id,JSON.stringify(all[id]))
