// Optional local check with a preinstalled Playwright and Chrome. No external requests.
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import {hooked} from './hooks.mjs'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--enable-unsafe-swiftshader']})
try {
  const origin='http://localhost/'
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const page=await ctx.newPage(), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('Indirect light')) errors.push(m.text().slice(0,420))})
  await ctx.route('**/*',async route=>{
    const url=route.request().url()
    if(!url.startsWith(origin)) return route.abort()
    const name=url.slice(origin.length).split('?')[0]
    if(!name) return route.fulfill({contentType:'text/html',body:`
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <script type="importmap">{"imports":{"three":"./vendor/three.module.js","three/addons/":"./vendor/jsm/"}}</script>
      <style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>`})
    try {
      let body
      if(name==='view/scene.js') body=hooked('scene').replace('  return {preview:previewPlan',`
        window.inspect=()=>({blend:bounce.surface.blend.value,
          pooled:[...lights.values()].reduce((a,u)=>a+u.pool.value.r+u.spill.value.r,0),
          shades:objects.children.filter(o=>o.material.isShade).map(o=>o.material.emissiveIntensity)})
        return {preview:previewPlan`)
      else if(name==='view/materials.js') body=hooked('materials')
      else if(name==='view/light-worker.js') body=(await readFile(new URL('../../web/'+name,import.meta.url),'utf8'))
        .replace('    if (job?.parts)', '    const started=performance.now(); if (job?.parts)')
        .replace('{version,width,height,uv:', '{elapsed:performance.now()-started,version,width,height,uv:')
      else body=await readFile(new URL('../../web/'+name,import.meta.url))
      const type={js:'application/javascript',json:'application/json',webp:'image/webp',png:'image/png',wasm:'application/wasm'}
      await route.fulfill({body,contentType:type[name.split('.').pop()]??'application/octet-stream'})
    } catch {await route.fulfill({status:404})}
  })
  const cdp=await ctx.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  await page.goto(origin)
  await page.evaluate(async()=>{
    window.jobs=[]
    const Native=Worker
    window.Worker=class extends Native {
      constructor(url,...args) {
        super(url,...args)
        this.light=String(url).includes('light-worker')
        if(this.light) this.addEventListener('message',e=>jobs.find(j=>j.version===e.data.version).ms=e.data.elapsed)
      }
      postMessage(data,...args) {
        if(!this.light) return super.postMessage(data,...args)
        const t=performance.now()
        super.postMessage(data,...args)
        jobs.push({version:data.version,type:data.job?.parts?'prepare':data.job?'move':'relight',send:performance.now()-t})
      }
    }
    const {createView}=await import('./view/scene.js'),core=await import('./core/index.js')
    const json=name=>fetch(name+'.json').then(r=>r.json())
    const [raw,catalogue,finishes]=await Promise.all(['plans/family','public/catalogue','public/finishes'].map(json))
    window.plan=core.normalize(raw)
    plan.light.lamps='auto'
    plan.light.hour=12
    window.view=createView(document.querySelector('canvas'),core,catalogue,finishes,new Proxy({},{get:()=>()=>{}}))
    view.apply(plan)
  })
  const ready=()=>page.waitForFunction(()=>inspect().blend===1 && jobs.at(-1).ms>0,undefined,{timeout:45000})
  await ready()
  const noon=await page.evaluate(()=>inspect())
  assert.equal(noon.pooled,0)
  assert.ok(noon.shades.every(v=>v===0))
  const filename=process.argv[2]
  if(filename) await writeFile(filename,await page.screenshot())
  await page.evaluate(()=>{
    view.previewLight('hour',22)
    const next=structuredClone(plan)
    next.items.find(i=>i.id==='i6').at[0]+=.24
    window.next=next
    view.preview(next,{item:'i6'})
  })
  assert.deepEqual(await page.evaluate(()=>jobs.map(j=>j.type)),['prepare','relight'])
  await page.evaluate(()=>{next.light.hour=22;view.apply(next)})
  await ready()
  const jobs=await page.evaluate(()=>window.jobs)
  console.log({jobs,shades:await page.evaluate(()=>inspect().shades.length)})
  assert.deepEqual(jobs.map(j=>j.type),['prepare','relight','move'])
  assert.ok(jobs[0].ms<4000 && jobs[1].ms<100)
  assert.deepEqual(errors,[])
} finally {await browser.close()}
