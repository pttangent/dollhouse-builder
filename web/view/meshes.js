import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {appearance,roomMaterial} from './materials.js'
import {edgeAt} from './geometry.js'
import {rounded,soften,solids} from './soften.js'

export function geometry(part) {
  const g=new T.BufferGeometry()
  for (const [name,data,n] of [['position',part.positions,3],['normal',part.normals,3],['uv',part.uvs,2]]) g.setAttribute(name,new T.BufferAttribute(data,n))
  g.setIndex(new T.BufferAttribute(part.indices,1))
  g.computeBoundingBox()
  return g
}

export function leafAt(p,plan) {
  if (!['door','glass'].includes(p.kind) || /-(jamb|head|hinge|track)-\d+$/.test(p.name)) return
  const o=plan.openings.find(o=>!['glass','window','arch'].includes(o.kind) && o.room===p.room && p.name.includes('-'+o.id+'-'))
  const r=o && plan.rooms.find(r=>r.id===o.room)
  if (!r) return
  const {a,dir}=edgeAt(r,o.edge,[0,0])
  return [a[0]+dir[0]*o.at,a[1]+dir[1]*o.at,o.width*.5]
}

// Merge only pieces that disappear together, retaining the original parts for export.
export function batches(parts,plan,uv,soft) {
  const groups=new Map(),solid=soft && solids(parts), pieces=[]
  for (const [i,p] of parts.entries()) {
    if (p.kind==='ground' || soft && p.finish==='cut') continue
    const round=soft && rounded(p) && soften(p,solid)
    pieces.push([p,i,round,round||p])
    if (round?.ends?.length) pieces.push([{...p,finish:'cut'},i,round,{...round,indices:round.ends}])
  }
  for (const [p,i,round,shape] of pieces) {
    const leaf=leafAt(p,plan), g=geometry(shape), n=p.side?.normal
    if (uv) g.setAttribute('uv1',new T.BufferAttribute(round?Float32Array.from(round.from.flatMap(j=>[uv[i][2*j],uv[i][2*j+1]])):uv[i],2))
    const c=g.boundingBox.getCenter(new T.Vector3())
    const plane=n?Math.round((c.x*n[0]+c.z*n[1])*5):null
    const key=JSON.stringify([p.level,p.room,p.kind,p.finish,n,plane,leaf,p.sheer])
    if (!groups.has(key)) groups.set(key,{meta:{...p,leaf},geometries:[]})
    groups.get(key).geometries.push(g)
  }
  return Array.from(groups.values(),({meta,geometries})=>{
    const g=geometries.length===1?geometries[0]:mergeGeometries(geometries)
    if (geometries.length>1) for (const src of geometries) src.dispose()
    return {meta,geometry:g}
  })
}

// Originals remain pickable and cast shadows even where the camera cuts the wall.
export function roomBatches(group,lights,fans) {
  const bins=new Map(),result=[],lamps=new Map()
  for (const o of group.children) {
    const m=o.material,g=o.geometry
    if (m.isShade && o.lampKey && !o.isInstancedMesh) {
      const key=o.lampKey+g.uuid
      if (!lamps.has(key)) lamps.set(key,[])
      lamps.get(key).push(o)
    }
    if (o.isInstancedMesh || !g.index || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial ||
        m.transparent || m.alphaTest || m.isShade || m.polygonOffset || m.emissive.getHex() ||
        o.painted || fans.has(o) || o.matrix.determinant()<0) continue
    if (o.probe && (m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.aoMap ||
        m.vertexColors || m.map && (!g.attributes.uv || m.map.channel))) continue
    const key=JSON.stringify([o.meta.level,o.meta.room,o.probe?null:m.name,m.side,o.look])
    let bin=bins.get(key)
    if (!bin || o.probe && m.map && !bin.maps.includes(m.map) && bin.maps.length===6) {
      if (bin) result.push(bin)
      bins.set(key,bin={sources:[],maps:[]})
    }
    if (o.probe && m.map && !bin.maps.includes(m.map)) bin.maps.push(m.map)
    bin.sources.push(o)
  }
  const jobs=[...result,...bins.values()].filter(b=>b.sources.length>1).map(b=>()=>combine(b,lights))
  for (const group of lamps.values()) if (group.length>1) jobs.push(()=>lampBatch(group))
  return jobs
}

function lampBatch(group) {
  const first=group[0]
  const mesh=new T.InstancedMesh(first.geometry,first.material,group.length)
  mesh.meta=first.meta
  mesh.receiveShadow=mesh.sharedMaterial=true
  mesh.sync=(moved,restore)=>{
    mesh.visible=group.every((o,i)=>o.layers.isEnabled(0) && !moved?.has(o) &&
      o.probe.row.value===first.probe.row.value+i && o.material.emissiveIntensity===first.material.emissiveIntensity)
    if (!mesh.visible) return
    for (const o of group) {o.layers.set(1);restore.push(o)}
  }
  group.forEach((o,i)=>mesh.setMatrixAt(i,o.matrix))
  return mesh
}

function combine({sources,maps},lights) {
  const first=sources[0], item=!!first.probe
  const g=new T.BufferGeometry()
  const vertices=sources.reduce((n,o)=>n+o.geometry.attributes.position.count,0)
  function attr(key,n) {
    const a=new T.BufferAttribute(new Float32Array(vertices*n),n)
    g.setAttribute(key,a)
    return a
  }
  const pos=attr('position',3), normal=attr('normal',3), uv=attr('uv',2)
  const sides=item?null:attr('wallSide',2), bounce=item?null:attr('bounceUV',2)
  const colour=item && attr('color',3), finish=item && attr('finishData',4), ao=item && attr('_ao',1)
  let vertex=0
  const spans=sources.map(o=>{
    const a=o.geometry.attributes,m=o.material,start=vertex,n=a.position.count
    const mat=new T.Matrix3().getNormalMatrix(o.matrix),v=new T.Vector3(),sheet=maps.indexOf(m.map)
    const [x,z]=o.meta.side?.normal??[0,0]
    for (let j=0;j<n;j++,vertex++) {
      v.fromBufferAttribute(a.position,j).applyMatrix4(o.matrix).toArray(pos.array,3*vertex)
      v.fromBufferAttribute(a.normal,j).applyNormalMatrix(mat).toArray(normal.array,3*vertex)
      if (a.uv) uv.setXY(vertex,a.uv.getX(j),a.uv.getY(j))
      if (item) {
        colour.setXYZ(vertex,m.color.r,m.color.g,m.color.b)
        finish.setXYZW(vertex,m.roughness,m.metalness,sheet,o.probe.row.value)
        ao.setX(vertex,a._ao?.getX(j)??1)
      } else sides.setXY(vertex,x,z)
    }
    const indices=Uint32Array.from(o.geometry.index.array,i=>i+start)
    return {o,indices,start,version:-1}
  })
  const buffer=vertices>65535?Uint32Array:Uint16Array
  g.setIndex(new T.BufferAttribute(new buffer(spans.reduce((n,p)=>n+p.indices.length,0)),1).setUsage(T.DynamicDrawUsage))
  const mesh=new T.Mesh(g,roomMaterial(first,maps,lights.get(first.meta.room)))
  mesh.receiveShadow=true
  mesh.matrixAutoUpdate=false
  mesh.meta=first.meta
  mesh.owned=true
  mesh.sync=(moved,restore)=>{
    const shift=moved?.get(first)
    const together=shift && sources.every(s=>moved.get(s)?.elements.every((v,i)=>Math.abs(v-shift.elements[i])<1e-6))
    if (together) mesh.matrix.copy(shift)
    else mesh.matrix.identity()
    mesh.matrixWorldNeedsUpdate=true
    let changed=false
    for (const p of spans) {
      const {o}=p
      const visible=o.visible && o.layers.isEnabled(0) && (together || !moved?.has(o))
      if (p.visible!==visible) {p.visible=visible;changed=true}
      if (visible) {o.layers.set(1);restore.push(o)}
      const a=o.geometry.attributes.bounceUV
      if (a && a.version!==p.version) {
        bounce.array.set(a.array,p.start*2)
        bounce.needsUpdate=true
        p.version=a.version
      }
    }
    if (!changed) return
    let offset=0
    for (const {indices,visible} of spans) if (visible) {
      g.index.array.set(indices,offset)
      offset+=indices.length
    }
    mesh.visible=offset>0
    g.setDrawRange(0,offset)
    g.index.needsUpdate=true
  }
  return mesh
}

export function rotor(part,asset,item) {
  if (!asset?.power || item.on_state===false) return
  const name=part.material.name+' '+part.node
  if (!/blade|rotor|impeller/i.test(name) && !/^(fan|叶片)([ ._-]*\d+)?$/i.test(part.material.name) &&
      !/^fan([ ._-]*\d+)?$/i.test(part.node)) return
  if (!/fan|风扇|吊扇/i.test([asset.id,asset.en,asset.zh,asset.tags].join(' '))) return
  part.geometry.computeBoundingBox()
  const box=part.geometry.boundingBox, c=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3())
  const axis=size.y<=Math.min(size.x,size.z)?'y':size.x<size.z?'x':'z'
  return {axis,c}
}

export async function exportHouse(parts,resolved,items,assets,lib,rights) {
  const root=new T.Scene(), textures=new Map(), materials=new Map()
  root.userData=rights??{}
  function portable(m) {
    if (materials.has(m)) return materials.get(m)
    const copy=m.clone()
    for (const [key,map] of Object.entries(copy)) if (map?.isTexture && map.userData.mimeType==='image/webp') {
      if (!textures.has(map)) {
        const png=map.clone()
        png.userData={...png.userData,mimeType:'image/png'}
        textures.set(map,png)
      }
      copy[key]=textures.get(map)
    }
    materials.set(m,copy)
    return copy
  }
  for (const p of parts) {
    if (p.kind==='ground') continue
    const mesh=new T.Mesh(geometry(p),portable(lib.finish(p)))
    mesh.name=p.name
    root.add(mesh)
  }
  for (const r of resolved.items) {
    const item=items.get(r.id),asset=assets.get(item.asset)
    const group=new T.Group()
    group.name=r.id
    new T.Matrix4().fromArray(r.matrix).decompose(group.position,group.quaternion,group.scale)
    root.add(group)
    for (const part of lib.load(asset).parts) {
      const m=appearance(portable(part.material),asset,item)
      const mesh=new T.Mesh(part.geometry,m)
      part.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale)
      mesh.name=r.id+' · '+(part.material.name||part.node||asset.id)
      group.add(mesh)
    }
  }
  for (const [i,lamp] of resolved.lamps.entries()) {
    const bulb=new T.PointLight(lamp.color,lamp.on?lamp.lumens/(4*Math.PI):0,0,2)
    bulb.name=lamp.item+' · '+(i+1)
    bulb.position.fromArray(lamp.at)
    root.add(bulb)
  }
  return new GLTFExporter().parseAsync(root,{binary:true})
}
