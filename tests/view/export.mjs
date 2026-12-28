// Exercise the vendored Draco loader and exporter without a browser or local server.
// Run on macOS with the generated catalogue and Blender installed.
import {registerHooks} from 'node:module'
import {readFile,unlink,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import * as core from '../../web/core/index.js'
registerHooks({resolve(id,context,next) {
  if (id==='three') return {url:new URL('../../web/vendor/three.module.js',import.meta.url).href,shortCircuit:true}
  if (id.startsWith('three/addons/')) return {url:new URL('../../web/vendor/jsm/'+id.slice(13),import.meta.url).href,shortCircuit:true}
  return next(id,context)
}})
const path=file=>fileURLToPath(new URL(file,import.meta.url))
const pub=file=>path('../../web/public/'+file)
const catalogue=JSON.parse(await readFile(pub('catalogue.json')))
const finishes=JSON.parse(await readFile(pub('finishes.json')))
const asset=catalogue.items.find(a=>a.id==='mk-clamp-lamp')
const oak=finishes.finishes.find(f=>f.id==='oak-herringbone')
const plan=core.normalize({rooms:[{id:'test',floor:oak.id,poly:[[0,0],[4,0],[4,4],[0,4]]}],
  items:[{id:'lamp-one',asset:asset.id,at:[2,1,2]}]})
const T=await import('three')
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
}
globalThis.HTMLImageElement=class {}
globalThis.document={baseURI:new URL('../../web/',import.meta.url).href,createElement(){
  return {getContext(){return {drawImage:i=>this.image=i}},toBlob(cb,type){cb(new Blob([this.image.png],{type}))}}
}}
globalThis.Worker=class {
  constructor(url) {
    this.loaded=fetch(url).then(r=>r.text()).then(js=>{
      const self={console,setTimeout,clearTimeout,TextDecoder,postMessage:data=>this.onmessage({data:structuredClone(data)})}
      runInNewContext("globalThis.self=globalThis;\n"+js,self)
      return self
    })
  }
  postMessage(data){this.loaded.then(self=>self.onmessage({data:structuredClone(data)}))}
}
const {exportHouse}=await import('../../web/view/meshes.js')
const {models}=await import('../../web/view/materials.js')
models.dracoLoader._loadLibrary=async(url,type)=>{
  const bytes=await readFile(new URL(url))
  return type==='text'?bytes.toString():new Uint8Array(bytes).buffer
}
const bytes=await readFile(pub(asset.glb))
const {scene}=await models.parseAsync(new Uint8Array(bytes).buffer,'')
scene.updateMatrixWorld(true)
const parts=[]
scene.traverse(o=>{if(o.isMesh) parts.push({geometry:o.geometry,material:o.material,matrix:o.matrixWorld})})
const png=path('test-oak.png'),out=path('test-house.glb')
try {
  execFileSync('/usr/bin/sips',['-s','format','png',pub(oak.map),'--out',png])
  const pixel=await readFile(png)
  const texture=new T.Texture(Object.assign(new HTMLImageElement(),{width:pixel.readUInt32BE(16),height:pixel.readUInt32BE(20),png:pixel}))
  texture.flipY=false
  texture.userData.mimeType='image/webp'
  const surface=new T.MeshStandardMaterial({map:texture,name:oak.id}),white=new T.MeshStandardMaterial()
  const lib={load:()=>({parts}),finish:p=>p.finish===oak.id?surface:white}
  const buffer=await exportHouse(core.shell(plan,finishes),core.resolve(plan,catalogue),
    new Map(plan.items.map(i=>[i.id,i])),new Map([[asset.id,asset]]),lib)
  await writeFile(out,new Uint8Array(buffer))
  execFileSync('python3',['-B',path('blender.py'),out],{stdio:'inherit'})
} finally {
  await Promise.allSettled([unlink(png),unlink(out)])
}
