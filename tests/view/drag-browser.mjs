// node --use-bundled-ca tests/view/drag-browser.mjs
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=new URL('../../web/',import.meta.url)
const family=JSON.parse(await readFile(new URL('plans/family.json',root)))
const fixture={version:1,levels:[{id:'g',y:0,height:2.7}],
  rooms:[{id:'left',name:'Left',level:'g',poly:[[0,0],[5,0],[5,5],[0,5]]},
    {id:'right',name:'Right',level:'g',poly:[[5,0],[10,0],[10,5],[5,5]]}],
  openings:[{id:'door',kind:'door',room:'left',edge:1,at:1,width:1,to:'right'}],
  items:[{id:'unit',room:'left',asset:'mk-tv-unit',at:[2,0,3],yaw:0,on:'floor'}]}
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
try{
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const cdp=await page.context().newCDPSession(page)
    await page.route('**/*',async route=>{
      const file=new URL(route.request().url()).pathname.slice(1)||'index.html'
      if(file.startsWith('api/')) return route.fulfill({json:{bakes:[]}})
      if(file==='plans/studio.json') return route.fulfill({json:fixture})
      const type={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',wasm:'application/wasm',webp:'image/webp',glb:'model/gltf-binary'}
      try{
        let body=await readFile(new URL(file,root))
        if(file==='view/main.js') body=body.toString().replace('editor=editing(ui)','editor=editing(ui);window.testView=view')
        await route.fulfill({body,contentType:type[file.split('.').pop()]})
      }catch{await route.fulfill({status:404})}
    })
    await page.goto('http://localhost/')
    await page.waitForSelector('html[data-ready=true]',{timeout:30000})
    const set=async plan=>{
      assert.ok(await page.evaluate(async p=>(await house.set(p)).ok,plan))
      await page.evaluate(()=>testView.look({view:'top',level:'g'},true))
      await page.waitForTimeout(600)
    }
    const get=()=>page.evaluate(async()=>(await house.get()).plan)
    const xy=q=>page.evaluate(at=>{
      const [x,y]=testView.project(at),r=document.querySelector('#view').getBoundingClientRect()
      return [r.left+x,r.top+y]
    },q)
    const click=async p=>touch?page.touchscreen.tap(...p):page.mouse.click(...p)
    const handle=async selector=>{
      const b=await page.locator('#handles '+selector).boundingBox()
      assert.ok(b,selector)
      return [b.x+b.width/2,b.y+b.height/2]
    }
    const finger=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
    const down=async p=>{
      if(touch) await finger('touchStart',p)
      else{await page.mouse.move(...p);await page.mouse.down()}
    }
    const move=async p=>touch?finger('touchMove',p):page.mouse.move(...p)
    const up=async()=>touch?finger('touchEnd'):page.mouse.up()
    const undo=async()=>{assert.ok(await page.evaluate(async()=>(await house.undo()).ok));await page.waitForTimeout(450)}
    const camera=()=>page.evaluate(()=>[...testView.controls.object.position.toArray(),...testView.controls.target.toArray()])
    await set(fixture)
    const first=await get(),eye=await camera()
    const unit=await xy([2,.43,3]),goal=await xy([7.5,.43,3])
    if(touch) await click(unit)
    await down(unit)
    await move(goal)
    if(!touch) await page.keyboard.press('r')
    assert.deepEqual(await get(),first)
    await up()
    const after=await get()
    assert.equal(after.items[0].room,'right')
    if(!touch) assert.equal(after.items[0].yaw,90)
    assert.deepEqual(await camera(),eye)
    await undo()
    assert.deepEqual(await get(),first)
    await set(fixture)
    if(!touch){
      await down(unit)
      await move(goal)
      await page.keyboard.press('Escape')
      await up()
      assert.deepEqual(await get(),first)
      await down(unit)
      await move(await xy([-.8,.4,3]))
      await page.waitForSelector('#drag-readout.invalid')
      await up()
      await page.waitForTimeout(240)
      assert.deepEqual(await get(),first)
      const door=await xy([5,2.7,1])
      await down(door)
      await move(await xy([5,2.7,2]))
      await up()
      assert.ok((await get()).openings[0].at>1.5)
      const end=await handle('[data-end="1"]')
      await down(end)
      await move([end[0],end[1]+30])
      await up()
      assert.ok((await get()).openings[0].width>1)
      await set(fixture)
      await click(await xy([2,0,1.5]))
      const wall=await handle('[data-edge="1"]')
      await down(wall)
      await move([wall[0]+45,wall[1]])
      assert.match(await page.locator('#drag-readout').textContent(),/×/)
      await up()
      const plan=await get()
      assert.ok(plan.rooms[0].poly[1][0]>5)
      assert.equal(plan.rooms[0].poly[1][0],plan.rooms[1].poly[0][0])
      const wide=plan.rooms[0].poly[1][0]
      await page.locator('#handles [data-edge="1"]').focus()
      await page.keyboard.press('ArrowRight')
      await page.waitForFunction(async w=>(await house.get()).plan.rooms[0].poly[1][0]>w+.05,wide)
      await page.waitForFunction(()=>document.activeElement?.dataset.edge==='1')
      await page.keyboard.press('ArrowLeft')
      await page.waitForFunction(async w=>Math.abs((await house.get()).plan.rooms[0].poly[1][0]-w)<.01,wide)
    }
    await set(family)
    if(touch) await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
    const floor=await page.evaluate(()=>{
      const r=document.querySelector('#view').getBoundingClientRect()
      for(let x=5.1;x<7.4;x+=.14) for(let z=4.1;z<5.8;z+=.14){
        const [u,v]=testView.project([x,0,z]),clientX=r.left+u,clientY=r.top+v
        const hit=testView.point({clientX,clientY})
        if(hit?.meta.kind==='floor'&&hit.meta.room==='bath') return [clientX,clientY]
      }
    })
    assert.ok(floor)
    await click(floor)
    const center=await handle('[data-move]'),start=await get(),before=await camera()
    await page.evaluate(()=>{
      window.samples={preview:[],frames:[]}
      let prev
      const t=e=>{if(e.target.id==='view') window.began=performance.now()}
      document.addEventListener('pointermove',t,true)
      const original=testView.preview
      testView.preview=(p,opts)=>{
        original(p,opts)
        if(!p||!opts.room) return
        samples.preview.push(performance.now()-window.began)
        requestAnimationFrame(now=>{if(prev&&now>prev) samples.frames.push(now-prev);prev=now})
      }
    })
    const a=await xy([6.2,0,4.95]),b=await xy([7.2,0,6.35])
    await down(center)
    for(let n=1;n<=22;n++){
      await move([center[0]+(b[0]-a[0])*n/22,center[1]+(b[1]-a[1])*n/22+(touch?34:0)])
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))
    }
    await page.screenshot({path:new URL(touch?'drag-phone.png':'drag-desktop.png',import.meta.url).pathname})
    assert.deepEqual(await get(),start)
    await up()
    assert.notDeepEqual((await get()).rooms[2].poly,start.rooms[2].poly)
    assert.deepEqual(await camera(),before)
    const stats=await page.evaluate(()=>Object.fromEntries(Object.entries(samples).map(([k,v])=>{
      v.sort((a,b)=>a-b)
      return [k,{n:v.length,median:v[Math.floor(.5*v.length)],p95:v[Math.floor(.95*v.length)]}]
    })))
    assert.ok(stats.preview.n>=3)
    console.log(touch?'390x844 touch 4x':'desktop',stats)
    await undo()
    assert.deepEqual(await get(),start)
    if(touch){
      await set(fixture)
      await click(await xy([2,0,1]))
      const a=await handle('[data-move]'),b=[a[0]+85,a[1]]
      const eye=await camera(),p=await get()
      await down(a)
      await move([a[0],a[1]+28])
      await finger('touchStart',a,b)
      await finger('touchMove',[a[0]-30,a[1]],[b[0]+30,b[1]])
      await up()
      assert.deepEqual(await get(),p)
      assert.notDeepEqual(await camera(),eye)
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
