// The catalogue bakes node transforms into mesh coordinates.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {compileFunction} from 'node:vm'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {resolve,shell} from '../../web/core/index.js'

const read=url=>readFileSync(new URL(url,import.meta.url))
const colours=JSON.parse(read('colours.json'))
const folder='../../web/vendor/jsm/libs/draco/gltf/'
const cache=new Map()
let draco

export const rgb=hex=>[0,2,4].map(i=>parseInt(hex.replace('#','').slice(i,i+2),16))

async function decoder(){
  // The vendored wrapper is a classic script, even inside a type:module checkout.
  const load=compileFunction(read(folder+'draco_wasm_wrapper.js').toString()+'\nreturn DracoDecoderModule',
    ['require','__dirname'])
  return load(createRequire(import.meta.url),fileURLToPath(new URL(folder,import.meta.url)))({
    wasmBinary:read(folder+'draco_decoder.wasm')
  })
}

function unpack(D,bytes,attrs){
  const dec=new D.Decoder(),mesh=new D.Mesh(),buf=new D.DecoderBuffer()
  try{
    buf.Init(new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length),bytes.length)
    if(!dec.DecodeBufferToMesh(buf,mesh).ok()) throw Error('Cannot decode catalogue mesh')
    function array(Type,count,fill){
      const n=count*4,p=D._malloc(n)
      try{
        if(!fill(n,p)) throw Error('Invalid Draco attribute')
        return new Type(D.HEAPU8.buffer,p,count).slice()
      }finally{D._free(p)}
    }
    const attr=id=>array(Float32Array,mesh.num_points()*3,(n,p)=>
      dec.GetAttributeDataArrayForAllPoints(mesh,dec.GetAttributeByUniqueId(mesh,id),D.DT_FLOAT32,n,p))
    return {positions:attr(attrs.POSITION),normals:attr(attrs.NORMAL),
      indices:array(Uint32Array,mesh.num_faces()*3,(n,p)=>dec.GetTrianglesUInt32Array(mesh,n,p))}
  }finally{D.destroy(mesh);D.destroy(buf);D.destroy(dec)}
}

async function load(asset){
  if(cache.has(asset.glb)) return cache.get(asset.glb)
  if(!/^items\/[\w.-]+\.glb$/.test(asset.glb)) throw Error('Invalid asset file')
  const bin=read('../../web/public/'+asset.glb),len=bin.readUInt32LE(12)
  const g=JSON.parse(bin.subarray(20,20+len)),parts=[]
  function view(index){
    const {byteOffset=0,byteLength}=g.bufferViews[index],start=len+28+byteOffset
    return bin.subarray(start,start+byteLength)
  }
  function plain(index){
    const a=g.accessors[index],src=view(a.bufferView),off=a.byteOffset||0
    const Type=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
    const k=a.type==='VEC3'?3:1,stride=g.bufferViews[a.bufferView].byteStride||k*Type.BYTES_PER_ELEMENT
    const dst=new Type(a.count*k)
    for(let i=0;i<a.count;i++) dst.set(new Type(src.buffer,src.byteOffset+off+i*stride,k),i*k)
    return dst
  }
  for(const mesh of g.meshes) for(const p of mesh.primitives){
    const ext=p.extensions?.KHR_draco_mesh_compression
    const geom=ext?unpack(draco??=await decoder(),view(ext.bufferView),ext.attributes):
      {positions:plain(p.attributes.POSITION),normals:plain(p.attributes.NORMAL),indices:Uint32Array.from(plain(p.indices))}
    const mat=g.materials?.[p.material]??{},m=mat.pbrMetallicRoughness??{}
    const tex=g.textures?.[m.baseColorTexture?.index]
    const img=g.images?.[tex?.extensions?.EXT_texture_webp?.source??tex?.source]
    const key=img&&createHash('sha256').update(view(img.bufferView)).digest('hex').slice(0,16)
    const base=rgb(colours[key]??(tex?'b7ab9a':'ffffff'))
    const color=base.map((v,i)=>Math.round(v*Math.pow(m.baseColorFactor?.[i]??1,1/2.2)))
    parts.push({...geom,color,glow:!!mat.emissiveFactor?.some(v=>v>0),finish:mat.name})
  }
  if(cache.size>=72) cache.delete(cache.keys().next().value)
  cache.set(asset.glb,parts)
  return parts
}

export async function meshes(plan,catalogue,finishes){
  const materials=new Map(finishes.finishes.map(f=>[f.id,f]))
  const assets=new Map(catalogue.items.map(a=>[a.id,a]))
  const items=new Map(plan.items.map(i=>[i.id,i]))
  const resolved=resolve(plan,catalogue)
  const parts=shell(plan,finishes).filter(p=>p.kind!=='ground')
  for(const p of parts) p.color=rgb(p.finish==='cut'?'645543':materials.get(p.finish)?.color??'c4dce4')
  for(const {id,asset,matrix:m} of resolved.items){
    const it=items.get(id),a=assets.get(asset)
    const level=plan.rooms.find(r=>r.id===it.room)?.level
    function transform(src,move){
      const dst=new Float32Array(src.length)
      for(let i=0;i<src.length;i+=3){
        dst[i]=src[i]*m[0]+src[i+2]*m[8]+move*m[12]
        dst[i+1]=src[i+1]+move*m[13]
        dst[i+2]=src[i]*m[2]+src[i+2]*m[10]+move*m[14]
      }
      return dst
    }
    for(const part of await load(a)){
      const color=it.tint?rgb(it.tint).map((v,i)=>v*part.color[i]/255):part.color
      parts.push({...part,color,positions:transform(part.positions,1),normals:transform(part.normals,0),
        kind:'item',name:id,level,room:it.room,mount:a.mount,yaw:it.yaw,credit:[a.source,a.credit,a.licence,a.url]})
    }
  }
  return {parts,lamps:resolved.lamps}
}

// A self-contained uncompressed GLB is available even before the first bake.
export function glb(parts,rights){
  const g={asset:{version:'2.0',generator:'Dollhouse',extras:rights},scene:0,scenes:[{nodes:[]}],nodes:[],
    meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]}
  const chunks=[],materials=new Map(),nodes=new Map()
  function accessor(data,type,bounds=false){
    const bufferView=g.bufferViews.length,bytes=Buffer.from(data.buffer,data.byteOffset,data.byteLength)
    g.bufferViews.push({buffer:0,byteOffset:g.buffers[0].byteLength,byteLength:bytes.length})
    g.buffers[0].byteLength+=bytes.length
    chunks.push(bytes)
    const rec={bufferView,componentType:type==='SCALAR'?5125:5126,type,count:data.length/(type==='SCALAR'?1:3)}
    if(bounds){
      rec.min=[Infinity,Infinity,Infinity];rec.max=[-Infinity,-Infinity,-Infinity]
      for(let i=0;i<data.length;i++){
        rec.min[i%3]=Math.min(rec.min[i%3],data[i]);rec.max[i%3]=Math.max(rec.max[i%3],data[i])
      }
    }
    return g.accessors.push(rec)-1
  }
  for(const p of parts){
    const key=JSON.stringify([p.color,p.finish,p.kind==='glass'])
    if(!materials.has(key)){
      const glass=p.kind==='glass'
      materials.set(key,g.materials.push({name:p.finish,doubleSided:true,alphaMode:glass?'BLEND':'OPAQUE',
        pbrMetallicRoughness:{baseColorFactor:[...p.color.map(x=>Math.min(1,x/255)**2.2),glass?.25:1],
          metallicFactor:0,roughnessFactor:.78}})-1)
    }
    const nodeKey=p.kind+' '+p.name
    if(!nodes.has(nodeKey)){
      g.scenes[0].nodes.push(g.nodes.length)
      g.nodes.push({name:p.name,mesh:g.meshes.length,extras:{credit:p.credit,room:p.room,level:p.level}})
      const mesh={primitives:[]}
      g.meshes.push(mesh);nodes.set(nodeKey,mesh)
    }
    nodes.get(nodeKey).primitives.push({material:materials.get(key),indices:accessor(p.indices,'SCALAR'),
      attributes:{POSITION:accessor(p.positions,'VEC3',true),NORMAL:accessor(p.normals,'VEC3')}})
  }
  let json=Buffer.from(JSON.stringify(g))
  json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)])
  const n=g.buffers[0].byteLength
  const words=(...a)=>Buffer.from(new Uint32Array(a).buffer)
  return Buffer.concat([words(0x46546c67,2,28+json.length+n,json.length,0x4e4f534a),json,words(n,0x004e4942),...chunks])
}
