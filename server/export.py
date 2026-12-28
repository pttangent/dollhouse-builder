"""Write a static viewer with one house and the viewer's local Three.js dependencies."""
from pathlib import Path
from html import escape
import shutil
import tempfile
import zipfile

from .package import ROOT, require, parse

MODULES = (
    'view/indirect.js','view/painted.js','view/look.js','vendor/LICENSE-draco',
    'data.js','view/unpack.js','view/bake.js','view/materials.js','view/geometry.js',
    'vendor/LICENSE-three','vendor/three.core.js','vendor/three.module.js',
    'vendor/jsm/loaders/GLTFLoader.js','vendor/jsm/loaders/DRACOLoader.js',
    'vendor/jsm/utils/SkeletonUtils.js','vendor/jsm/utils/BufferGeometryUtils.js',
    'vendor/jsm/controls/OrbitControls.js','vendor/jsm/environments/RoomEnvironment.js',
    'vendor/jsm/libs/draco/gltf/draco_wasm_wrapper.js','vendor/jsm/libs/draco/gltf/draco_decoder.wasm',
    'vendor/jsm/libs/draco/gltf/draco_decoder.js',
)

# No submitted text or JSON is interpolated into executable markup.
PAGE = r'''<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dollhouse</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#ede9df;font:15px system-ui;color:#352f27}
canvas,dialog img,#cover{width:100%;height:100%;object-fit:contain}canvas,#cover{position:fixed;inset:0}
nav{position:fixed;bottom:4%;left:50%;transform:translateX(-50%);display:flex;gap:.35rem;
padding:.45rem;background:#fffdf5ec;border-radius:2rem;box-shadow:0 3px 22px #46371b24;max-width:95%;overflow:auto}
button{background:none;border:0;border-radius:1.5rem;font:inherit;color:inherit;white-space:nowrap;
padding:.6rem 1rem;cursor:pointer}button:hover{background:#ece6da}button[aria-pressed=true]{background:#493a30;color:white}
dialog{background:transparent;max-width:94vw;max-height:95vh;padding:0;border:0;cursor:zoom-out}dialog::backdrop{background:#161411db}
</style>
<script type="importmap">{"imports":{"three":"./vendor/three.module.js","three/addons/":"./vendor/jsm/"}}</script>
<canvas></canvas><img id="cover" alt="Dollhouse" src="./public/bakes/@ID@/preview.webp">
<nav aria-label="View"></nav><dialog><img alt="Path-traced still"></dialog>
<script type="module">
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {fetchBake,readBake} from './view/bake.js'
import {illuminate,appearance} from './view/materials.js'
const id='@ID@', root='./public/bakes/'+id+'/', get=f=>fetch(root+f).then(r=>r.json())
const data=await readBake(id)
const [house,plan,nodes,assets]=await Promise.all([fetchBake(data),...(data.plan?
  ['plan.json','nodes.json','items.json'].map(get):[{items:[]},{},{}])])
document.title=plan.name||'Dollhouse'
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const camera=new T.PerspectiveCamera(34,1,.01,1000), controls=new OrbitControls(camera,renderer.domElement)
const scene=new T.Scene(), sun=new T.DirectionalLight(new T.Color(...data.sun.color),data.sun.strength)
scene.add(house.scene)
scene.background=new T.Color(0xe7e6de)
scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture
scene.environmentIntensity=.25
const bounds=new T.Box3(), parts=[], items=new Map(plan.items.map(i=>[i.id,i]))
scene.traverse(o=>{
  if(!o.isMesh)return
  let name
  for(let n=o;n;n=n.parent){
    const key=n.userData.name??n.name
    if(Object.hasOwn(nodes,key)||items.has(key)||!data.plan&&/-(wall|floor|glass|window|door|ceiling|roof|ground|trim)-/.test(key)){
      name=key
      break
    }
  }
  const meta=nodes[name]??{kind:name?.match(/-(wall|floor|glass|window|door|ceiling|roof|ground|trim)-/)?.[1]}
  const item=items.get(name), asset=assets[item?.asset], box=new T.Box3().setFromObject(o)
  if(!['roof','ground'].includes(meta.kind))bounds.union(box)
  o.castShadow=meta.kind!=='glass'
  o.receiveShadow=true
  const src=o.material
  if(meta.kind==='glass'||src.name==='@glass') Object.assign(src,{transparent:true,opacity:.065,depthWrite:false})
  const part={o,box,meta,item,asset,src}
  parts.push(part)
})
const centre=bounds.getCenter(new T.Vector3()), extent=bounds.getSize(new T.Vector3()), span=extent.length()||1
controls.target.copy(centre)
controls.maxDistance=span*4
sun.target.position.copy(centre)
sun.position.copy(centre).addScaledVector(new T.Vector3(...data.sun.dir),span*1.5)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.006
sun.shadow.bias=-.00008
Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.02,far:span*3})
sun.shadow.camera.layers.enable(1)
sun.shadow.camera.updateProjectionMatrix()
scene.add(sun,sun.target)
let closed=false
function draw(){
  for(const {o,meta,box} of parts){
    const n=meta.side?.normal, p=box.getCenter(new T.Vector3())
    const wall=n?(camera.position.x-p.x)*n[0]+(camera.position.z-p.z)*n[1]<-.06:
      !data.plan&&['wall','door','glass','window','trim'].includes(meta.kind)&&p.z>bounds.max.z-.28
    o.layers.set(!closed&&(wall||meta.kind==='ceiling'||meta.kind==='roof')?1:0)
  }
  renderer.render(scene,camera)
}
function lights(){
  house.mix(renderer,items)
  for(const {o,item,asset,src,meta} of parts){
    if(o.material!==src)o.material.dispose()
    o.material=illuminate(appearance(src,asset,item),null,meta.kind==='glass'?null:house.chart)
  }
  draw()
}
function fit(){
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
  camera.position.copy(centre).addScaledVector(new T.Vector3(.16,.48,1).normalize(),
    Math.max(extent.x/camera.aspect,extent.y+extent.z*.52)*1.95+extent.z*.5)
  controls.update()
  draw()
}
const zh=navigator.language.startsWith('zh'), label=(en,cn)=>zh?cn:en
function button(title,action,on){
  const b=document.createElement('button')
  b.textContent=title
  if(on!==undefined)b.setAttribute('aria-pressed',on)
  b.onclick=()=>{const state=action();if(typeof state==='boolean')b.setAttribute('aria-pressed',state)}
  document.querySelector('nav').append(b)
}
if(data.attribution){
  const a=document.createElement('a')
  a.href=root+'credits.txt'
  a.textContent=label('Credits','素材来源')
  a.style.cssText='display:flex;align-items:center;min-height:44px;padding:0 1rem;white-space:nowrap;color:inherit'
  document.querySelector('nav').append(a)
}
button(label('Reset','复位'),fit)
button(label('Exterior','外观'),()=>{closed=!closed;draw();return closed},false)
for(const [i,g] of data.lamps.entries()){
  const group=g.items.map(k=>items.get(k)).filter(Boolean)
  if(group.length)button(label('Light ','灯光 ')+(i+1),()=>{
    const on=!group.some(t=>t.on_state!==false)
    group.forEach(t=>t.on_state=on);lights();return on
  },group.some(t=>t.on_state!==false))
}
const dialog=document.querySelector('dialog')
dialog.onclick=()=>dialog.close()
for(const [k,file] of Object.entries(data.previews??{day:'preview.webp'})){
  button(k==='day'?label('Day still','日景'):label('Night still','夜景'),()=>{
    dialog.querySelector('img').src=root+file
    dialog.showModal()
  })
}
addEventListener('resize',fit)
controls.addEventListener('change',draw)
fit()
lights()
document.querySelector('#cover').remove()
document.documentElement.dataset.ready='true'
</script></html>'''


def viewer(jid):
    return PAGE.replace('@ID@',jid).replace('<title>', '<base href="../../../"><title>')


def gallery(jobs):
    cards = []
    for j in jobs:
        if j['state']!='done':
            continue
        title = escape(j.get('name') or j['id'])
        made = escape(j['result'].get('made','')[:10])
        cards.append(f'<a href="{j["view"]}"><img src="{j["thumbnail"]}" alt="" loading="lazy">'
                     f'<strong>{title}</strong><small>{made} · {j["quality"]} · {j["seconds"]} s</small></a>')
    return """<!doctype html><meta charset="utf-8"><base href="../">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>作品 · Gallery</title><style>
body{background:#f4f1ea;color:#382d21;font:16px system-ui;margin:5vw}
main{display:grid;gap:2em;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))}
a{color:inherit;text-decoration:none;overflow-wrap:anywhere}
img{display:block;width:100%;aspect-ratio:1.6;object-fit:contain;background:#ebe6db;margin-bottom:.75em}
small{display:block;margin-top:.25em}a:hover strong{text-decoration:underline}
</style><h1>作品 · Gallery</h1><main>""" + ''.join(cards) + '</main>'


def export(queue, jid, folder):
    state = queue.get(jid)
    require(state and state['state']=='done' and state.get('kind')!='render','Choose a finished bake id')
    src = queue.out/jid
    require(not folder.exists() or folder.is_dir() and not any(folder.iterdir()),'Choose a new or empty directory')
    archive = folder.with_name(folder.name+'.zip')
    require(not archive.exists(),'Output zip already exists')
    folder.parent.mkdir(parents=True,exist_ok=True)
    meta = parse((src/'bake.json').read_bytes())
    names = ['bake.json','house.glb','day.webp','preview.webp']
    if meta.get('attribution'):
        names.append('credits.txt')
    names.extend(f'lamps{i}.webp' for i in range(len(meta['lamps'])))
    if meta.get('previews',{}).get('night'):
        names.append('preview-night.webp')
    if meta.get('plan'):
        names.extend(['plan.json','nodes.json','items.json'])
    with tempfile.TemporaryDirectory(dir=folder.parent) as work:
        stage = Path(work)/'site'
        for path in MODULES:
            dest = stage/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(ROOT/'web'/path,dest)
        for name in ('LICENSE','NOTICE','LICENSE-ASSETS.md'):
            shutil.copyfile(ROOT/name,stage/name)
        result = stage/'public/bakes'/jid
        result.mkdir(parents=True)
        for name in names:
            shutil.copyfile(src/name,result/name)
        (stage/'index.html').write_text(PAGE.replace('@ID@',jid),encoding='utf-8')
        with zipfile.ZipFile(Path(work)/'site.zip','w',zipfile.ZIP_DEFLATED) as z:
            for f in stage.rglob('*'):
                if f.is_file():
                    z.write(f,f.relative_to(stage))
        stage.replace(folder)
        (Path(work)/'site.zip').replace(archive)
    return dict(folder=str(folder),zip=str(archive))
