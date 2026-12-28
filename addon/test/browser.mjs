// Offline Playwright check. Only local ES modules and the example are served.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {truth} from './truth.mjs'

const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-webgpu','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:['--enable-unsafe-swiftshader'])]})
try {
  const origin='http://localhost'
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    locale:'en-US',reducedMotion:'reduce'})
  await context.route('**/*',async route=>{
    const {origin:host,pathname}=new URL(route.request().url())
    if(host!==origin||!/^\/(addon|node_modules\/three)\/[\w./-]+\.(html|m?js)$/.test(pathname)) return route.abort()
    const local=pathname.startsWith('/addon/')?'../'+pathname.slice(7):'../../../'+pathname.slice(1)
    const body=await readFile(new URL(local,import.meta.url))
    return route.fulfill({body,contentType:pathname.endsWith('.html')?'text/html':'text/javascript'})
  })
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,500))})
  const cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  await page.addInitScript(()=>{
    window.longTasks=[]
    new PerformanceObserver(list=>{
      for(const task of list.getEntries()) longTasks.push(Math.round(task.duration))
    }).observe({type:'longtask',buffered:true})
  })
  await page.goto(origin+'/addon/example.html')
  await page.waitForFunction(()=>window.studyResult?.hour===7)
  const platform=await page.evaluate(async()=>({
    webgl2:!!document.querySelector('canvas').getContext('webgl2'),
    webgpu:!!(await navigator.gpu?.requestAdapter())
  }))
  assert.equal(platform.webgl2,true)
  console.log('pmndrs/gi',platform.webgpu?'WebGPU adapter present, package not bundled':'Unavailable on this WebGL2-only target')
  const check=async()=>{
    const report=await page.evaluate(()=>({
      ...window.studyResult,draws:drawCount(),overflow:document.body.scrollWidth>innerWidth||document.body.scrollHeight>innerHeight,
      touch:[...document.querySelectorAll('button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)
    }))
    assert.ok(report.touch&&!report.overflow)
    assert.ok(report.stats.prepareMs<=4000&&report.stats.relightMs<=100)
    return report
  }
  console.log('Phone',await check())
  const morning=await page.locator('canvas').screenshot()
  for(const [i,hour] of [[1,12],[2,18],[3,22]]) {
    await page.locator('nav button').nth(i).tap()
    await page.waitForFunction(h=>studyResult.hour===h,hour)
    await check()
  }
  assert.notDeepEqual(await page.locator('canvas').screenshot(),morning)
  await page.screenshot({path:process.argv[2]??'addon/phone.png'})
  await page.locator('#lamp').tap()
  await page.waitForFunction(()=>!studyResult.lit)
  const idle=await check()
  await page.waitForTimeout(400)
  assert.equal((await check()).draws,idle.draws)
  await page.setViewportSize({width:844,height:390})
  await page.waitForTimeout(150)
  await check()
  console.log('Main-thread tasks of at least 50 ms, including WebGL startup',await page.evaluate(()=>longTasks))
  assert.deepEqual(errors,[])
  const result=await page.evaluate(async expected=>(await import('./test/webgl.js')).compare(expected),truth(4096))
  console.log('WebGL2, 4x CPU',result)
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
