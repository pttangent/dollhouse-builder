// node --use-bundled-ca tests/view/drag-hand-browser.mjs
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=new URL('../../web/',import.meta.url)
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
try{
  for(const touch of [true,false]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch})
    const errors=[],cdp=await page.context().newCDPSession(page)
    if(touch) await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url()),file=url.pathname.slice(1)||'index.html'
      if(url.host!=='localhost') return route.abort()
      if(file.startsWith('api/')) return route.fulfill({json:{bakes:[]}})
      if(file==='plans/studio.json') return route.fulfill({json:{version:1,rooms:[]}})
      const types={js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',webp:'image/webp',glb:'model/gltf-binary',wasm:'application/wasm'}
      try{
        let body=await readFile(new URL(file,root))
        if(file==='view/main.js') body=body.toString().replace('editor=editing(ui)','editor=editing(ui);window.testView=view')
        await route.fulfill({body,contentType:types[file.split('.').pop()]})
      }catch{await route.fulfill({status:404})}
    })
    await page.goto('http://localhost/')
    await page.waitForSelector('html[data-ready=true]')
    const act=s=>touch?page.tap(s):page.click(s)
    const capture=name=>page.screenshot({path:join(tmpdir(),'hand-'+(touch?'phone-':'mouse-')+name+'.png')})
    const get=()=>page.evaluate(async()=>(await house.get()).plan)
    const xy=q=>page.evaluate(p=>{
      const [x,y]=testView.project([p[0],0,p[1]]),rect=document.querySelector('#view').getBoundingClientRect()
      return [x+rect.left,y+rect.top]
    },q)
    async function stroke(a,b){
      const [x,y]=await xy(a),[u,v]=await xy(b)
      if(touch){
        const finger=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
        await finger('touchStart',[{x,y}])
        for(let i=1;i<=6;i++) await finger('touchMove',[{x:x+(u-x)*i/6,y:y+(v-y)*i/6}])
        await finger('touchEnd',[])
      }else{
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(u,v,{steps:6})
        await page.mouse.up()
      }
      await page.waitForTimeout(600)
    }
    await page.evaluate(()=>house.set({version:1,rooms:[]}))
    await page.waitForSelector('#plot')
    await capture('plot')
    await act('#start-ask')
    assert.ok(await page.locator('#ask-text').isFocused?.()??await page.evaluate(()=>document.activeElement.id==='ask-text'))
    await act('#start-dialog form[method=dialog] button')
    await act('#start-draw')
    await page.waitForTimeout(600)
    const [a,b]=await page.evaluate(()=>{
      const r=document.querySelector('#view').getBoundingClientRect()
      return [[.2,.32],[.8,.68]].map(([x,y])=>testView.point({clientX:r.x+x*r.width,clientY:r.y+y*r.height},0))
    })
    await stroke(a,b)
    const drawn=await get()
    assert.equal(drawn.rooms.length,1)
    const [[x,z],,[u,v]]=drawn.rooms[0].poly,mid=(x+u)/2
    await stroke([mid,z],[mid,v])
    assert.equal((await get()).rooms.length,2)
    await capture('split')
    await stroke([mid,z+.2*(v-z)],[mid,z+.2*(v-z)])
    assert.equal((await get()).rooms.length,1)
    await act('#tool-hint button')
    await act('#undo')
    assert.equal((await get()).rooms.length,2)
    await page.evaluate(()=>house.set({rooms:[]}))
    await act('#start-ready')
    await act('[data-ready-room=living]')
    await page.waitForFunction(async()=>!!(await house.get()).plan.items.length)
    await capture('furnished')
    if(!await page.locator('#build').isVisible()) await act('[data-tab=build]')
    await act('[data-round=dog]')
    await page.waitForFunction(()=>!document.querySelector('#round').hidden&&!/…/.test(document.querySelector('#round-status').textContent))
    await capture('dog')
    await act('#round-end')
    await page.evaluate(()=>house.set({rooms:[{id:'home',poly:[[0,0],[8,0],[8,8],[0,8]]}]}))
    if(!await page.locator('#build').isVisible()) await act('[data-tab=build]')
    await act('[data-tool=loft]')
    await page.waitForTimeout(650)
    await stroke([8,4],[4,4])
    assert.equal((await get()).stairs.length,1)
    await act('#floor-up')
    await page.waitForTimeout(500)
    await capture('upper')
    await act('#floor-down')
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
