// node kit/animal.mjs [kind ...]   A short film of every dog and cat alone: a greeting, a cheer, and once round in little steps. Needs Chrome.
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../together/local.mjs'
const at=p=>new URL('./'+p,import.meta.url),all=Object.keys(JSON.parse(readFileSync(at('../web/public/people/kinds.json')))),wanted=process.argv.slice(2),folder=mkdtempSync(join(tmpdir(),'film-'))
const server=await serve({port:0,folder}),base='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']}),page=await browser.newPage()
page.on('pageerror',e=>console.log(e.message))
await page.route('**/film-mp4.js',r=>r.fulfill({contentType:'text/javascript',body:readFileSync(at('mp4.js'))}))
await page.route('**/film-stage',r=>r.fulfill({contentType:'text/html',body:`<base href="${base}"><script type="importmap">{"imports":{"three":"${base}vendor/three.module.js","three/addons/":"${base}vendor/jsm/"}}</script><body></body>`}))
await page.goto(base+'film-stage')
mkdirSync(at('films/animals/'),{recursive:true})
for (const kind of wanted.length?wanted:all) {
  const data=await page.evaluate(async kind=>{
    const T=await import('three'),{coat,copy,model,motions,outline,shade,tint}=await import('/view/people.js'),{Body}=await import('/view/motion.js'),{COMBOS,perform}=await import('/view/acts.js'),{recorder,text}=await import('/film-mp4.js')
    const N=720,FPS=30,LONG=12,canvas=Object.assign(document.createElement('canvas'),{width:N,height:N}),flat=Object.assign(document.createElement('canvas'),{width:N,height:N}),pen=flat.getContext('2d',{willReadFrequently:true})
    // The light of the page where one chooses
    const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,.1,20),turn=new T.Group()
    renderer.setSize(N,N,false)
    renderer.toneMapping=T.NeutralToneMapping
    renderer.shadowMap.enabled=true
    const sun=new T.DirectionalLight('#fff1dc',2.7),rim=new T.DirectionalLight('#dbe9ff',4.2),floor=shade()
    sun.position.set(1.4,2.6,2.6)
    sun.castShadow=true
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.normalBias=.012
    sun.shadow.radius=5
    Object.assign(sun.shadow.camera,{left:-.9,right:.9,top:1.4,bottom:-.5,near:.5,far:7})
    rim.position.set(-2,1.8,-2.2)
    floor.scale.setScalar(1.25)
    scene.add(new T.HemisphereLight('#fffaf0','#e6cda9',2.3),sun,rim,turn,floor)
    camera.position.set(0,.86,3.15)
    camera.lookAt(0,.56,0)
    const [m,clips]=await Promise.all([model(kind),motions()]),body=copy(m.gltf.scene),material=coat(m,{exposure:{value:1},neutral:{value:1}})
    body.traverse(o=>{if (o.isMesh) {o.material=material;o.castShadow=o.receiveShadow=true;o.frustumCulled=false}})
    const k=new Body(body,clips)
    k.fit=m.fit
    outline(body,material)
    turn.add(body)
    tint(material,m.k,{})
    const back=pen.createRadialGradient(N/2,N*.42,0,N/2,N*.42,N*.72)
    back.addColorStop(0,'#fff8e8')
    back.addColorStop(1,'#f1dfb8')
    const film=await recorder(N,N,FPS,2000000),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
    const SHOW=[['greet',.4,3.4],['yay',4.2,4]]
    // A second beforehand lets ears and arms come to rest
    for (let n=-FPS;n<FPS*LONG;n++) {
      const t=n/FPS,now=SHOW.find(([,from,long])=>t>=from && t<from+long),c=now && COMBOS[now[0]],round=smooth((t-8.3)/3.3),stepping=smooth((t-8.3)/.3)*(1-smooth((t-11.4)/.3))
      turn.rotation.y=-.32+round*Math.PI*2
      let look=c?.[2]
      for (const [at,name] of c?.[3]??[]) if ((t-now[1])%4>=at) look=name
      const x=perform(k,{time:t+40,dt:1/FPS,walk:stepping*.55,gone:Math.max(0,t-8.3)*.42,gesture:c?{hand:c[0],head:c[1]}:null,gt:c?t-now[1]:0})
      const blink=Math.max(0,1-Math.abs((t+20)%3.1-1.5)/.09)
      material.userData.gaze?.step(look??(x.shut?'closed_arc':''),1/FPS,blink)
      renderer.render(scene,camera)
      if (n<0) continue
      pen.fillStyle=back
      pen.fillRect(0,0,N,N)
      pen.drawImage(canvas,0,0)
      await film.add(flat)
    }
    const done=text(await film.done())
    renderer.dispose()
    renderer.forceContextLoss()
    return done
  },kind)
  writeFileSync(at('films/animals/'+kind+'.mp4'),Buffer.from(data,'base64'))
  console.log('kit/films/animals/'+kind+'.mp4',Math.round(data.length*.75/1024)+' KB')
}
await browser.close()
server.closeAllConnections()
server.close()
rmSync(folder,{recursive:true})
