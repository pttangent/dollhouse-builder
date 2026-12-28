// The catalogue bakes node transforms into mesh coordinates.
import {existsSync,readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {compileFunction} from 'node:vm'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {resolve,shell} from '../../web/core/index.js'

const read=url=>readFileSync(new URL(url,import.meta.url))
// Small copies of every picture, made by pictures.py: Node reads no WebP
const store=read('pictures.bin'),line=store.indexOf(10),pictures=new Map()
{
  const body=inflateSync(store.subarray(line+1))
  let at=0
  for(const [key,[w,h,n,mean]] of Object.entries(JSON.parse(store.subarray(0,line)).pictures)){
    pictures.set(key,{w,h,mean,palette:body.subarray(at,at+3*n),pixels:body.subarray(at+3*n,at+3*n+w*h)})
    at+=3*n+w*h
  }
}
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

function unpack(D,bytes,attrs,shape){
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
    const attr=(id,k=3)=>array(Float32Array,mesh.num_points()*k,(n,p)=>
      dec.GetAttributeDataArrayForAllPoints(mesh,dec.GetAttributeByUniqueId(mesh,id),D.DT_FLOAT32,n,p))
    return {positions:attr(attrs.POSITION),normals:attr(attrs.NORMAL),...(attrs.TEXCOORD_0!=null?{uv:attr(attrs.TEXCOORD_0,2)}:{}),...(attrs.COLOR_0!=null?{paint:attr(attrs.COLOR_0,shape)}:{}),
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
    const k=({VEC3:3,VEC2:2})[a.type]??1,stride=g.bufferViews[a.bufferView].byteStride||k*Type.BYTES_PER_ELEMENT
    const dst=new Type(a.count*k)
    for(let i=0;i<a.count;i++) dst.set(new Type(src.buffer,src.byteOffset+off+i*stride,k),i*k)
    return dst
  }
  for(const mesh of g.meshes) for(const p of mesh.primitives){
    const ext=p.extensions?.KHR_draco_mesh_compression
    const geom=ext?unpack(draco??=await decoder(),view(ext.bufferView),ext.attributes,g.accessors[p.attributes.COLOR_0]?.type==='VEC4'?4:3):
      {positions:plain(p.attributes.POSITION),normals:plain(p.attributes.NORMAL),...(p.attributes.TEXCOORD_0!=null?{uv:plain(p.attributes.TEXCOORD_0)}:{}),indices:Uint32Array.from(plain(p.indices))}
    const mat=g.materials?.[p.material]??{},m=mat.pbrMetallicRoughness??{}
    const tex=g.textures?.[m.baseColorTexture?.index]
    const img=g.images?.[tex?.extensions?.EXT_texture_webp?.source??tex?.source]
    const key=img&&createHash('sha256').update(view(img.bufferView)).digest('hex').slice(0,16)
    const picture=pictures.get(key),factor=[0,1,2].map(i=>Math.pow(m.baseColorFactor?.[i]??1,1/2.2))
    // Many things are painted corner by corner. Linear light in the file, eye's light here.
    const mean=[1,1,1]
    if(geom.paint){
      const from=geom.paint,k=from.length/geom.positions.length*3,most=from.reduce((a,b)=>Math.max(a,b),0)>2?65535:1,to=new Float32Array(geom.positions.length)
      for(let i=0,j=0;i<from.length;i+=k) for(let c=0;c<3;c++) to[j++]=Math.pow(Math.max(0,from[i+c])/most,1/2.2)
      geom.paint=to
      for(let c=0;c<3;c++){let sum=0;for(let i=c;i<to.length;i+=3) sum+=to[i];mean[c]=sum/(to.length/3)}
    }
    const color=rgb(picture?.mean??(tex?'b7ab9a':'ffffff')).map((v,i)=>Math.round(v*factor[i]*mean[i]))
    const {offset=[0,0],scale=[1,1]}=m.baseColorTexture?.extensions?.KHR_texture_transform??{}
    if(geom.uv&&(offset[0]||offset[1]||scale[0]!==1||scale[1]!==1)) geom.uv=geom.uv.map((v,i)=>v*scale[i&1]+offset[i&1])
    // Glass and voile let part of what is behind them through
    const seen=mat.alphaMode==='BLEND'?m.baseColorFactor?.[3]??1:1,clear=mat.extensions?.KHR_materials_transmission?.transmissionFactor??0
    parts.push({...geom,color,factor,opacity:Math.min(seen,1-.8*clear),...(picture&&geom.uv?{picture}:{}),glow:!!mat.emissiveFactor?.some(v=>v>0),finish:mat.name})
  }
  if(cache.size>=72) cache.delete(cache.keys().next().value)
  cache.set(asset.glb,parts)
  return parts
}

// A copy of the repository with only some of the models: say which are gone and how to get them
function present(plan,assets){
  const gone=[...new Set(plan.items.map(i=>assets.get(i.asset)?.glb).filter(f=>f&&!existsSync(new URL('../../web/public/'+f,import.meta.url))))].map(f=>'web/public/'+f)
  if(!gone.length) return
  const some=gone.slice(0,6).join('\n  ')+(gone.length>6?`\n  and ${gone.length-6} more`:'')
  throw Error(`${gone.length} model${gone.length>1?'s are':' is'} not in this copy of the builder:\n  ${some}\nFetch them with: python3 kit/pull.py models <your house.json>`)
}

export async function meshes(plan,catalogue,finishes){
  const materials=new Map(finishes.finishes.map(f=>[f.id,f]))
  const assets=new Map(catalogue.items.map(a=>[a.id,a]))
  const items=new Map(plan.items.map(i=>[i.id,i]))
  present(plan,assets)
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
      const tint=it.tint?rgb(it.tint).map(v=>v/255):[1,1,1],color=part.color.map((v,i)=>v*tint[i])
      parts.push({...part,color,factor:part.factor.map((v,i)=>v*tint[i]),positions:transform(part.positions,1),normals:transform(part.normals,0),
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
