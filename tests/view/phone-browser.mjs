// node --use-bundled-ca tests/view/phone-browser.mjs (installed Chrome and Playwright)
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const root=new URL('../../web/',import.meta.url),origin='http://localhost/'
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3})
  const errors=[],cdp=await page.context().newCDPSession(page)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if (/Indirect light|Shader Error|GL_INVALID/.test(m.text())) errors.push(m.text().slice(0,500))})
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  await page.context().route('**/*',async route=>{
    const url=route.request().url()
    if (!url.startsWith(origin)) return route.abort()
    const file=new URL(url).pathname.slice(1)||'index.html'
    if (file.startsWith('api/')) return route.fulfill({json:{bakes:[]}})
    const type={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',wasm:'application/wasm',webp:'image/webp',glb:'model/gltf-binary'}
    try {
      let body=await readFile(new URL(file,root))
      if (file==='view/scene.js') body=body.toString().replace('return {stats,', 'return window.phoneView={stats,')
      await route.fulfill({body,contentType:type[file.split('.').pop()]})
    } catch {await route.fulfill({status:404})}
  })
  await page.addInitScript(()=>{
    window.measures=[]
    window.blocks=[]
    new PerformanceObserver(list=>blocks.push(...list.getEntries().map(e=>[e.startTime,e.duration]))).observe({type:'longtask'})
    window.Worker=class extends Worker {
      constructor(url,...args) {
        super(url,...args)
        this.light=String(url).includes('light-worker')
        if (this.light) this.addEventListener('message',()=>this.job.ms=performance.now()-this.job.start)
      }
      postMessage(data,...args) {
        if (this.light) {
          this.job={start:performance.now(),samples:data.job?.options?.samples,turns:0}
          measures.push(this.job)
          const job=this.job
          const tick=()=>{if (!job.ms && this.job===job) {job.turns++;setTimeout(tick,50)}}
          setTimeout(tick,50)
        }
        return super.postMessage(data,...args)
      }
    }
  })
  for (const name of ['family','modern-apartment']) {
    await page.goto(origin+'?plan=plans/'+name+'.json')
    await page.waitForFunction(()=>window.phoneView?.stats(false).ready && measures[0]?.ms)
    await page.waitForTimeout(550)
    const {stats,solve}=await page.evaluate(()=>({stats:phoneView.stats(),solve:measures[0]}))
    console.log(name,stats,solve)
    await page.screenshot({path:new URL('phone-'+name+'.png',import.meta.url).pathname})
    assert.ok(stats.triangles>50000 && stats.triangles<=200000 && stats.calls<=150 && stats.textureMB<=150)
    assert.equal(solve.samples,80)
    assert.ok(solve.ms<4000 && solve.turns>0)
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(()=>phoneView.stats().frame),stats.frame)
    await page.evaluate(()=>phoneView.previewLight('hour',10))
    await page.waitForFunction(()=>measures.length>1 && measures.at(-1).ms)
    const ms=await page.evaluate(()=>measures.at(-1).ms)
    console.log('relight ms',ms)
    assert.ok(ms<100)
    if (name!=='family') continue
    await page.evaluate(()=>phoneView.look({view:'top',level:'g'},true))
    await page.waitForTimeout(450)
    const floor=await page.evaluate(()=>{
      const r=document.querySelector('#view').getBoundingClientRect()
      for (let x=5.1;x<7.4;x+=.16) for (let z=4.1;z<5.8;z+=.16) {
        const [u,v]=phoneView.project([x,0,z]),clientX=r.left+u,clientY=r.top+v
        const m=phoneView.point({clientX,clientY})?.meta
        if (m?.kind==='floor' && m.room==='bath') return [clientX,clientY]
      }
    })
    await page.touchscreen.tap(...floor)
    const box=await page.locator('#handles [data-move]').boundingBox()
    const start={x:box.x+box.width/2,y:box.y+box.height/2}
    const finger=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await page.evaluate(()=>{
      window.drag=[]
      const preview=phoneView.preview
      phoneView.preview=(p,o)=>{
        const t=performance.now()
        preview(p,o)
        if (p && o?.room) requestAnimationFrame(()=>{
          const s=phoneView.stats(false)
          drag.push({time:t,ms:s.intervalMs,cpu:s.frameMs,shadow:s.shadowCalls})
        })
      }
    })
    await finger('touchStart',start)
    for (let n=1;n<=40;n++) await finger('touchMove',{x:start.x+n,y:start.y+34+n})
    await page.screenshot({path:new URL('phone-drag.png',import.meta.url).pathname})
    await finger('touchEnd')
    const result=await page.evaluate(()=>{
      const times=drag.map(s=>s.ms).filter(Boolean).sort((a,b)=>a-b)
      const cpu=drag.map(s=>s.cpu).sort((a,b)=>a-b)
      return {n:times.length,cpu:cpu[Math.floor(cpu.length*.95)],median:times[Math.floor(times.length*.5)],p95:times[Math.floor(times.length*.95)],
        worst:drag.sort((a,b)=>b.ms-a.ms).slice(0,3),blocks:blocks.filter(([time])=>time>=Math.min(...drag.map(s=>s.time)))}
    })
    console.log('bathroom drag',result)
    assert.ok(result.n>5 && result.worst.every(s=>!s.shadow))
    await page.evaluate(()=>phoneView.quality('normal'))
    await page.waitForTimeout(600)
    const before=await page.evaluate(async()=>(await house.get()).plan)
    await page.evaluate(()=>{
      const gl=document.querySelector('#view').getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context')
      gl.canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),150),{once:true})
      ext.loseContext()
    })
    await page.waitForFunction(()=>!document.querySelector('#view').getContext('webgl2').isContextLost() && phoneView.stats().level==='light' && phoneView.stats().calls>0)
    assert.deepEqual(await page.evaluate(async()=>(await house.get()).plan),before)
    // Headless Chrome waits between synthetic touches, so the time between frames says little. Our own work must fit a frame.
    assert.ok(result.cpu<=20 && !result.blocks.length)
  }
  assert.deepEqual(errors,[])
} finally {await browser.close()}
