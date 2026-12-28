// node --use-bundled-ca tests/connect/review-browser.mjs
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile,mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const web=new URL('../../web/',import.meta.url)
const shots=await mkdtemp(join(tmpdir(),'dollhouse-review-'))
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--ignore-gpu-blocklist',
  ...(process.platform==='darwin'?['--use-angle=metal']:[])]})
const findings=new Set()
const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',glb:'model/gltf-binary',
  webp:'image/webp',wasm:'application/wasm',svg:'image/svg+xml'}
try {
  for(const [width,locale] of [[375,'en-US'],[390,'zh-TW']]){
    const page=await browser.newPage({locale,viewport:{width,height:844},isMobile:true,hasTouch:true,
      deviceScaleFactor:2,reducedMotion:'reduce'})
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
    await cdp.send('Accessibility.enable')
    const flag=msg=>findings.add(width+' '+msg)
    page.on('pageerror',err=>flag(err.message))
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url()),name=url.pathname.slice(1)||'index.html'
      if(url.origin!=='http://localhost') return route.abort()
      if(name.startsWith('api/')) return route.fulfill({json:{bakes:[]}})
      try {
        await route.fulfill({body:await readFile(new URL(name,web)),contentType:types[name.split('.').pop()]})
      } catch {await route.fulfill({status:404})}
    })
    const capture=async label=>{
      await page.screenshot({path:join(shots,width+'-'+label+'.png')})
      const {nodes}=await cdp.send('Accessibility.getFullAXTree')
      for(const n of nodes) if(!n.ignored && ['dialog','button','slider','textbox','combobox'].includes(n.role?.value)
          && !n.name?.value) flag(label+' unnamed '+n.role.value)
      const issues=await page.evaluate(()=>{
        const results=[]
        if(document.documentElement.scrollWidth>innerWidth) results.push('horizontal overflow')
        const root=document.querySelector('dialog[open]')??document.body
        for(const el of root.querySelectorAll('button,select,a[href],textarea,input:not([type=checkbox])')){
          const r=el.getBoundingClientRect()
          if(!r.width||!r.height||el.closest('.agent')) continue
          const key=el.id||el.getAttribute('aria-label')||el.innerText.slice(0,28)
          if(r.width<43.9||r.height<43.9) results.push('small target '+key)
          if((el.closest('header')||el.closest('dialog'))&&(r.left<-.5||r.right>innerWidth+.5)) results.push('clipped '+key)
        }
        return results
      })
      for(const message of issues) flag(label+' '+message)
    }
    const press=key=>page.keyboard.press(key)
    async function reach(selector){
      for(let i=0;i<120;i++){
        if(await page.evaluate(s=>document.activeElement?.matches(s),selector)) return
        await press('Tab')
      }
      throw Error('Tab did not reach '+selector)
    }
    await page.goto('http://localhost/?empty')
    await page.waitForSelector('html[data-ready=true]',{timeout:60000})
    await page.waitForSelector('#plot')
    const lang=locale==='en-US'?'en':'zh-Hant'
    assert.equal(await page.locator('html').getAttribute('lang'),lang)
    await capture('start')
    await reach('#start-ask')
    await press('Enter')
    await page.waitForSelector('#ask-text:focus')
    await capture('ask')
    await press('Escape')
    await reach('#start-ready')
    await press('Enter')
    await capture('rooms')
    await reach('[data-ready-room="living"]')
    await press('Enter')
    await page.waitForFunction(async()=>!!(await house.get()).plan.rooms.length)
    await capture('furnished')
    await page.tap('#undo')
    await page.waitForSelector('#plot')
    await page.tap('#redo')
    await page.waitForSelector('#plot',{state:'hidden'})
    await page.tap('#export')
    await capture('exports')
    await press('Escape')
    await page.tap('[data-tab=catalogue]')
    await page.tap('#sets-tab')
    await capture('sets')
    await page.tap('#language')
    await page.tap('#language')
    await page.tap('#language')
    assert.equal(await page.locator('html').getAttribute('lang'),lang)
    if(lang==='zh-Hant'){
      if(await page.locator('#language').getAttribute('aria-label')!=='語言') flag('language label is not Traditional')
      await page.evaluate(async()=>{
        const plan=(await house.get()).plan
        await house.set({...plan,name:'我的书房'})
        const input=document.querySelector('#agent-in')
        input.value='{"cmd":"get"}'
        input.dispatchEvent(new Event('change'))
      })
      await page.waitForFunction(()=>document.querySelector('#agent-out').textContent)
      const name=await page.evaluate(()=>JSON.parse(document.querySelector('#agent-out').textContent).plan.name)
      if(name!=='我的书房') flag('Traditional converter rewrote JSON output')
    }
    await page.close()
  }
} finally {
  console.log('Screenshots',shots)
  await browser.close()
}
assert.deepEqual([...findings],[])
