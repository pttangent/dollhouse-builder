import * as T from 'three'
import {coat,copy,model,outline,shade,tint} from './people.js'

// One animal in full detail on a small stage of its own. Loaded only where someone chooses.
export function portrait(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(24,1,.1,20),turn=new T.Group()
  renderer.toneMapping=T.NeutralToneMapping
  renderer.shadowMap.enabled=true
  const sun=new T.DirectionalLight('#fff1dc',2.7),rim=new T.DirectionalLight('#dbe9ff',4.2)
  sun.position.set(1.4,2.6,2.6)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.012
  sun.shadow.radius=5
  Object.assign(sun.shadow.camera,{left:-.9,right:.9,top:1.3,bottom:-.5,near:.5,far:7})
  rim.position.set(-2,1.8,-2.2)
  const floor=shade()
  floor.scale.setScalar(1.25)
  floor.position.y=.002
  scene.add(new T.HemisphereLight('#fffaf0','#e6cda9',2.3),sun,rim,turn,floor)
  camera.position.set(0,.86,3.15)
  camera.lookAt(0,.535,0)
  const calm=matchMedia('(prefers-reduced-motion: reduce)'),clock=new T.Clock()
  let now,wanted,dead=false,angle=-.42,speed=0,held=null,rest=0
  canvas.style.touchAction='pan-y'
  canvas.onpointerdown=e=>{held=e.clientX;speed=0;canvas.setPointerCapture(e.pointerId)}
  canvas.onpointermove=e=>{if (held!=null) {speed=(e.clientX-held)*.011;angle+=speed;held=e.clientX;rest=0}}
  canvas.onpointerup=canvas.onpointercancel=()=>held=null
  canvas.onkeydown=e=>{const d={ArrowLeft:-.25,ArrowRight:.25}[e.key];if (d) {angle+=d;rest=0;e.preventDefault()}}
  function size() {
    const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,devicePixelRatio)
    if (!w || !h) return
    if (canvas.width!==Math.round(w*r) || canvas.height!==Math.round(h*r)) {
      renderer.setPixelRatio(r)
      renderer.setSize(w,h,false)
      camera.aspect=w/h
      // Ears and paws stay inside on a narrow one too
      camera.fov=w/h<.86?24*.86/(w/h):24
      camera.updateProjectionMatrix()
    }
  }
  function frame() {
    if (dead) return
    requestAnimationFrame(frame)
    const dt=Math.min(.05,clock.getDelta())
    size()
    rest+=dt
    if (held==null) {speed*=.93;angle+=speed+(rest>3 && !calm.matches?.22*dt*Math.sin(rest*.35):0)}
    turn.rotation.y=angle
    now?.mixer.update(calm.matches?0:dt)
    renderer.render(scene,camera)
  }
  requestAnimationFrame(frame)
  return {
    async show(kind,colours) {
      wanted=kind
      if (now?.kind!==kind) {
        canvas.setAttribute('aria-busy','true')
        const m=await model(kind)
        if (dead || wanted!==kind) return
        if (now) {turn.remove(now.body);now.material.dispose()}
        const body=copy(m.gltf.scene),material=coat(m,{exposure:{value:1},neutral:{value:1}}),mixer=new T.AnimationMixer(body),clip=n=>m.gltf.animations.find(a=>a.name===n)
        body.traverse(o=>{if (o.isMesh) {o.material=material;o.castShadow=o.receiveShadow=true;o.frustumCulled=false}})
        outline(body,material)
        turn.add(body)
        if (clip('idle')) mixer.clipAction(clip('idle')).play()
        const hello=now && clip('happy') && !calm.matches && mixer.clipAction(clip('happy'))
        if (hello) {
          hello.setLoop(T.LoopOnce).play()
          mixer.addEventListener('finished',()=>hello.fadeOut(.25))
        }
        now={kind,body,material,mixer,k:m.k}
        canvas.removeAttribute('aria-busy')
      }
      tint(now.material,now.k,colours)
    },
    drop() {dead=true;now?.material.dispose();renderer.dispose();renderer.forceContextLoss()}
  }
}

// A small round picture of a face, in the colours its person chose. One little stage draws them all, one after the other.
let booth,queue=Promise.resolve(),closing
const taken=new Map()
export function face(kind,colours={}) {
  const key=kind+JSON.stringify(colours)
  if (!taken.has(key)) taken.set(key,queue=queue.catch(()=>{}).then(()=>snap(kind,colours)))
  return taken.get(key)
}
async function snap(kind,colours) {
  const m=await model(kind)
  if (!booth) {
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(20,1,.1,9),sun=new T.DirectionalLight('#fff1dc',2.7)
    renderer.setSize(144,144,false)
    renderer.toneMapping=T.NeutralToneMapping
    sun.position.set(1.2,2.4,2.6)
    scene.add(new T.HemisphereLight('#fffaf0','#e6cda9',2.3),sun)
    camera.position.set(.42,.94,2.15)
    camera.lookAt(0,.8,0)
    booth={renderer,scene,camera}
  }
  clearTimeout(closing)
  const body=copy(m.gltf.scene),material=coat(m,{exposure:{value:1},neutral:{value:1}})
  body.traverse(o=>{if (o.isMesh) {o.material=material;o.frustumCulled=false}})
  outline(body,material)
  tint(material,m.k,colours)
  booth.scene.add(body)
  booth.renderer.render(booth.scene,booth.camera)
  const url=booth.renderer.domElement.toDataURL('image/png')
  booth.scene.remove(body)
  material.dispose()
  // A phone has few of these stages to give
  closing=setTimeout(()=>{booth.renderer.dispose();booth.renderer.forceContextLoss();booth=undefined},4000)
  return url
}
