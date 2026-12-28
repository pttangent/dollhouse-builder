// Draco unpacked on the page itself. A page inside another app may be forbidden to start a worker from a blob, or to compile
// WebAssembly. Then nothing arrives and nothing complains, so this is the way round: the plain decoder, as an ordinary script.
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'
let ready
const decoder=()=>ready??=new Promise((yes,no)=>{
  const s=document.createElement('script')
  s.src=new URL('../vendor/jsm/libs/draco/gltf/draco_decoder.js',import.meta.url).href
  s.onload=()=>globalThis.DracoDecoderModule({onModuleLoaded:draco=>yes({draco})})
  s.onerror=()=>{ready=undefined;s.remove();no(Error('draco_decoder.js'))}
  document.head.append(s)
})
const KIND=new Map([[Float32Array,'DT_FLOAT32'],[Int8Array,'DT_INT8'],[Int16Array,'DT_INT16'],[Int32Array,'DT_INT32'],[Uint8Array,'DT_UINT8'],[Uint16Array,'DT_UINT16'],[Uint32Array,'DT_UINT32']])
// What the worker of three's loader does for a glTF file: attributes by their own number, rows filled up to four bytes
function unpack(draco,buffer,{attributeIDs,attributeTypes}) {
  const d=new draco.Decoder(),mesh=new draco.Mesh(),data=new Int8Array(buffer)
  try {
    const status=d.DecodeArrayToMesh(data,data.byteLength,mesh)
    if (!status.ok() || !mesh.ptr) throw Error('Draco: '+status.error_msg())
    const attributes=Object.keys(attributeIDs).map(name=>{
      const Type=globalThis[attributeTypes[name]],a=d.GetAttributeByUniqueId(mesh,attributeIDs[name]),count=mesh.num_points(),itemSize=a.num_components()
      const one=Type.BYTES_PER_ELEMENT,stride=Math.ceil(itemSize*one/4)*4/one,size=count*itemSize*one,at=draco._malloc(size)
      d.GetAttributeDataArrayForAllPoints(mesh,a,draco[KIND.get(Type)],size,at)
      const from=new Type(draco.HEAPF32.buffer,at,count*itemSize)
      let array=from.slice()
      if (stride!==itemSize) {
        array=new Type(count*stride)
        for (let i=0;i<count;i++) for (let k=0;k<itemSize;k++) array[i*stride+k]=from[i*itemSize+k]
      }
      draco._free(at)
      return {name,count,itemSize,array,stride}
    })
    const n=mesh.num_faces()*3,at=draco._malloc(n*4)
    d.GetTrianglesUInt32Array(mesh,n*4,at)
    const array=new Uint32Array(draco.HEAPF32.buffer,at,n).slice()
    draco._free(at)
    return {index:{array,itemSize:1},attributes}
  } finally {draco.destroy(mesh);draco.destroy(d)}
}
export class HereLoader extends DRACOLoader {
  preload() {return this}
  async _getWorker() {
    const {draco}=await decoder(),worker={_callbacks:{},_taskCosts:{},_taskLoad:0}
    worker.postMessage=({id,buffer,taskConfig})=>{
      try {worker._callbacks[id].resolve({geometry:unpack(draco,buffer,taskConfig)})} catch(e) {worker._callbacks[id].reject(e)}
    }
    return worker
  }
}
