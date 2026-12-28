import {shellFaces,charts,itemFaces,position,paint,patchGrid,probeGrid} from './geometry.js'
import {build} from './bvh.js'
import {bins,measure} from './transfer.js'
import {workspace} from './solve.js'

export {charts}
export {relight} from './solve.js'

const byId=list=>new Map((list??[]).map(x=>[x.id,x]))
function addItem(t,r,owner) {
  const asset=t.catalogue.get(r.asset)
  const fs=itemFaces(r,asset,t.planItems.get(r.id))
  for(const f of fs) f.owner=owner
  return {...r,owner,faces:fs}
}

export function prepare(plan,parts,resolved={},options={}) {
  const {catalogue,finishes,progress}=options
  const t={spacing:options.spacing??.5,planItems:byId(plan.items),catalogue:byId(catalogue?.items??catalogue),
    finishes:byId(finishes?.finishes??finishes)}
  const geometry=shellFaces(parts)
  if(options.charts) t.charts=charts(parts,geometry,t.spacing)
  t.items=(resolved.items??[]).map((r,i)=>addItem(t,r,i+1))
  const faces=t.faces=geometry.faces.concat(t.items.flatMap(o=>o.faces))
  const count=t.count=patchGrid(faces,t.spacing)
  const samples=t.samples=Math.max(16,options.samples??192)
  const probeRays=t.probeRays=options.probeRays??64
  const p=t.probes=probeGrid(plan,options.step??.6)
  const rays=p.count*probeRays
  t.probeLength=new Float32Array(rays)
  t.probeIndex=new Int32Array(rays)
  t.probeDir=new Float32Array(rays*3)
  t.probeTint=new Uint8Array(rays)
  t.tree=build(faces)
  t.centres=new Float32Array(count*3)
  t.faceOf=new Uint32Array(count)
  t.albedo=new Float32Array(count*3)
  t.sky=new Float32Array(count*bins*3)
  t.ao=new Float32Array(count)
  t.open=new Float32Array(count).fill(1)   // how much of what a patch sees is not a thing close by
  t.lengths=new Float32Array(count*samples)
  t.matrix={offsets:new Uint32Array(count+1),weights:new Float32Array(count*samples),indices:new Uint32Array(count*samples)}
  for(const f of faces) {
    position(t,f)
    const finish=t.finishes.get(f.finish)
    const mean=f.item?t.catalogue.get(f.finish)?.mean:parts[f.part].mean??finish?.mean??finish?.color
    paint(t,f,mean,t.planItems.get(f.item)?.tint)
  }
  t.lamps=(resolved.lamps??[]).map(l=>({...l,key:l.item,owner:t.items.find(i=>i.id===l.item)?.owner??-1,
    factor:new Float32Array(count),tint:new Uint8Array(count)}))
  workspace(t)
  progress?.(.08)
  measure(t,progress)
  return t
}

export function update(t,change) {
  if(change.item) {
    const r=change.item, index=t.items.findIndex(i=>i.id===r.id)
    const old=t.items[index]
    if(!old||old.asset!==r.asset) throw Error('Changing the item list needs prepare()')
    const next=addItem(t,r,old.owner)
    patchGrid(next.faces,t.spacing)
    for(const [j,f] of next.faces.entries()) {
      const prev=old.faces[j]
      if(f.nx!==prev.nx||f.ny!==prev.ny) throw Error('Resizing an item needs prepare()')
      f.index=prev.index;f.start=prev.start;f.end=prev.end
      t.faces[f.index]=f
      position(t,f)
    }
    t.items[index]=next
    t.tree=build(t.faces)
    let k=0
    for(const lamp of t.lamps) if(lamp.item===r.id) {
      const source=change.lamps?.filter(l=>l.item===r.id)[k++]
      if(!source) throw Error('Pass resolved lamps with a moved fixture')
      Object.assign(lamp,source)
    }
    measure(t,change.progress,{before:old.box,after:r.box,owner:old.owner})
  } else {
    if(change.mean==null) throw Error('Pass a linear RGB or hex mean')
    for(const f of t.faces) if(change.id!=null?f.item===change.id:
      (change.part!=null?f.part===change.part:f.finish===change.finish && !f.item)) paint(t,f,change.mean,change.tint)
    t.renewed=0
  }
  return t
}
