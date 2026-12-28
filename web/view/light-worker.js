import {prepare,relight,update} from '../core/light/index.js'
import {atlas,coefficients} from './transport.js'
import {DataUtils} from '../vendor/three.core.js'

// Half floats can be filtered on WebGL2 even without float-linear support.
function half(values) {
  if (typeof Float16Array!=='undefined') return new Uint16Array(new Float16Array(values).buffer)
  const out=new Uint16Array(values.length)
  for(let i=0;i<values.length;i++) out[i]=DataUtils.toHalfFloat(values[i])
  return out
}
const within=(poly,x,z)=>{
  let is=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const [a,b]=poly[i],[c,d]=poly[j]
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) is=!is
  }
  return is
}
// An eye gets used to a dim room, though never wholly: a small window stays darker than a large one.
// Only light that has bounced indoors is raised. The sun, the lamps and the street stay as they are.
function indoors(t,e) {
  t.indoors??=t.faces.map(f=>{
    if(f.end<=f.start) return false
    const i=(f.start+f.end)>>1, [x,,z]=t.centres.subarray(i*3,i*3+3), r=t.plan?.rooms.find(r=>r.id===f.room)
    if(!r) return false
    // The far side of a door belongs to the room it looks into
    const at=[r,...t.plan.rooms.filter(q=>q!==r && q.level===r.level)].find(q=>within(q.poly,x+f.n[0]*.06,z+f.n[2]*.06))
    return at && !at.open && (at===r?f.space??at.id:at.id)
  })
  let sum=0,area=0
  const own=new Map()
  const mean3=[0,0,0]
  t.faces.forEach((f,k)=>{
    if(!t.indoors[k] || Math.abs(f.n[1])<.99) return
    const a=f.area/(f.end-f.start)
    const room=t.indoors[k]
    if(!own.has(room)) own.set(room,[0,0])
    const mine=own.get(room)
    for(let i=f.start;i<f.end;i++) {const y=a*(.2126*e[i*3]+.7152*e[i*3+1]+.0722*e[i*3+2]);mine[0]+=y;mine[1]+=a;for(let h=0;h<3;h++) mean3[h]+=a*e[i*3+h];sum+=a*(.2126*e[i*3]+.7152*e[i*3+1]+.0722*e[i*3+2]);area+=a}
  })
  const mean=area?sum/area:0, gain=mean>.001?Math.max(.5,Math.min(12,2.9*mean**-.7,2.1/mean)):1
  // It gets used to the colour as well, most of the way: a white wall under a blue sky still looks white.
  // By lamplight in the evening the warmth stays, that is what one knows from home.
  const tint=mean3.map((v,h)=>{
    if(!sum || mean3[2]<mean3[0]) return gain
    return gain*(1+.8*(([1.025,.995,.95][h]*sum/Math.max(1e-6,v))-1))
  })
  // Room by room it looks again: a lit hall does not leave the bedroom beside it black. Part of the way, so they still differ.
  tint.rooms=new Map([...own].map(([id,[y,a]])=>[id,mean>.001?Math.max(.6,Math.min(2.2,(Math.max(1e-4,y/a)/mean)**-.45)):1]))
  t.faces.forEach((f,k)=>{if(t.indoors[k]) for(let i=f.start*3,g=tint.rooms.get(t.indoors[k])??1;i<f.end*3;i++) e[i]*=tint[i%3]*g})
  return tint
}
let transfer
self.onmessage=({data:{version,job,light}})=>{
  try {
    if (job?.parts) {
      transfer=prepare(job.plan,job.parts,job.resolved,job.options)
      transfer.plan=job.plan
    }
    else if (job) update(transfer,job)
    const {probes,patches}=relight(transfer,light), gain=indoors(transfer,patches)
    const {width,height,uv}=transfer.charts
    const texels=typeof Float16Array==='undefined'?atlas(transfer.charts,patches,DataUtils.toHalfFloat,transfer.open):half(atlas(transfer.charts,patches,null,transfer.open))
    const sh=new Uint16Array(transfer.items.length*16)
    transfer.items.forEach(({id,box},i)=>sh.set(half(coefficients(probes,box,transfer.planItems.get(id).room).map((v,j)=>v*(gain[j&3]??1)*(gain.rooms?.get(transfer.planItems.get(id).room)??1))),16*i))
    self.postMessage({version,width,height,uv:job?.parts?uv:null,texels,sh},[texels.buffer,sh.buffer])
  } catch (error) {
    self.postMessage({version,error:error.message})
  }
}
