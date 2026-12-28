// node --use-bundled-ca tests/view/game-browser.mjs
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'

const root=new URL('../../web/',import.meta.url)
const room={id:'den',name:'Den',poly:[[0,0],[8,0],[8,6],[0,6]]}
const unit={id:'a',room:'den',asset:'mk-base-60',at:[3,0,3],on:'floor',yaw:0}
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
try{
  for(const touch of [true,false]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'})
    const errors=[],cdp=await page.context().newCDPSession(page),mode=touch?'phone':'mouse'
    page.on('pageerror',e=>errors.push(e.message))
    if(touch) await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url()),file=url.pathname.slice(1)||'index.html'
      if(url.host!=='localhost') return route.abort()
      if(file.startsWith('api/')) return route.fulfill({json:{bakes:[]}})
      if(file==='plans/studio.json') return route.fulfill({json:{rooms:[room],items:[]}})
      const types={js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',webp:'image/webp',glb:'model/gltf-binary',wasm:'application/wasm'}
      try{
        let body=await readFile(new URL(file,root))
        if(file==='view/main.js') body=body.toString().replace('editor=editing(ui)','editor=editing(ui);window.game={view,ui,editor}')
        await route.fulfill({body,contentType:types[file.split('.').pop()]})
      }catch{await route.fulfill({status:404})}
    })
    const capture=name=>page.screenshot({path:join(tmpdir(),'game-'+mode+'-'+name+'.png')})
    const act=s=>touch?page.tap(s):page.click(s)
    const get=()=>page.evaluate(async()=>(await house.get()).plan)
    const xy=(x,z,y=0)=>page.evaluate(p=>{
      const [u,v]=game.view.project(p),r=document.querySelector('#view').getBoundingClientRect()
      return [r.left+u,r.top+v]
    },[x,y,z])
    const center=async selector=>{
      const el=page.locator(selector).first()
      await el.scrollIntoViewIfNeeded()
      const b=await el.boundingBox()
      return [b.x+b.width/2,b.y+b.height/2]
    }
    const tab=async name=>{
      if(!await page.locator('#'+name).isVisible()) await act('[data-tab='+name+']')
    }
    const set=async(items=[],openings=[])=>{
      assert.ok(await page.evaluate(async p=>{
        game.editor.cancel()
        const result=await house.set(p)
        game.view.look({view:'top',level:'g'},true)
        return result.ok
      },{rooms:[room],items,openings}))
      await page.waitForTimeout(550)
    }
    const choose=async id=>{
      await page.evaluate(id=>game.editor.choose(game.ui.assets.get(id)),id)
      await page.waitForTimeout(200)
    }
    const finger=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
    const down=async p=>{
      if(touch) return finger('touchStart',p)
      await page.mouse.move(...p)
      await page.mouse.down()
    }
    const move=p=>touch?finger('touchMove',p):page.mouse.move(...p,{steps:5})
    const up=async()=>{
      if(touch) await finger('touchEnd')
      else await page.mouse.up()
      await page.waitForTimeout(220)
    }
    const tap=p=>touch?page.touchscreen.tap(...p):page.mouse.click(...p)
    const pull=async(s,p,hold=false)=>{
      const from=await center(s)
      await down(from)
      if(touch) await move([from[0],from[1]-24])
      await move(p)
      if(hold) await page.waitForTimeout(550)
      await capture('drag-'+(s.includes('swatch')?'paint':s.includes('door')?'door':'window'))
      await up()
    }
    try{
      await page.goto('http://localhost/')
      await page.waitForSelector('html[data-ready=true]')
      await tab('build')
      await set()
      await pull('[data-tool=door]',await xy(2,.05))
      await pull('[data-tool=window]',await xy(6,.05))
      assert.deepEqual((await get()).openings.map(o=>o.kind),['door','window'])
      await tab('finish')
      await act('[data-surface=wall]')
      const swatch='#swatches .swatch'
      await page.locator(swatch).first().scrollIntoViewIfNeeded()
      await pull(swatch,await xy(7.95,3))
      assert.ok((await get()).rooms[0].walls[1])
      if(!touch) await page.keyboard.down('Shift')
      await pull(swatch,await xy(7.95,3),touch)
      if(!touch) await page.keyboard.up('Shift')
      const painted=(await get()).rooms[0]
      assert.deepEqual(painted.walls,{})
      assert.notEqual(painted.wall,'wall')
      await tab('catalogue')
      await set([unit])
      const start=await xy(3,3,.89),end=await xy(4,3,.89)
      if(touch){await tap(start);end[1]+=34}
      await down(start)
      await move(end)
      if(touch){
        const other=[end[0]+64,end[1]-55]
        await finger('touchStart',end,other)
      }else{
        await page.keyboard.press('r')
        await page.mouse.wheel(0,100)
      }
      await up()
      await capture('turn')
      assert.equal((await get()).items[0].yaw,touch?90:135)
      await act('#undo')
      await set([unit])
      await choose('mk-drawers-60')
      await tap(await xy(3.69,3.06))
      await page.waitForTimeout(250)
      assert.deepEqual((await get()).items[1].at,[3.6,0,3])
      await capture('row')
      await set()
      await choose(unit.asset)
      if(touch) await act('#repeat')
      else await page.keyboard.down('Shift')
      await tap(await xy(2,2))
      await page.waitForTimeout(250)
      if(!touch) await page.keyboard.up('Shift')
      await tap(await xy(5,2))
      await page.waitForTimeout(250)
      if(touch) await act('#cancel')
      assert.equal((await get()).items.length,2)
      if(touch){
        const a=await xy(2,4),b=await xy(5,4)
        await finger('touchStart',a,b)
        await up()
        assert.equal((await get()).items.length,1)
        await choose('ph-armchair-01')
        const first=await xy(3,3),second=await xy(5,3)
        await down(first)
        await finger('touchStart',first,second)
        await finger('touchMove',[first[0]-12,first[1]-12],[second[0]+22,second[1]-12])
        assert.equal(await page.evaluate(()=>game.editor.placing),'ph-armchair-01')
        await up()
        assert.equal((await get()).items.length,2)
      }
      await tab('catalogue')
      await set([unit])
      const grab=await xy(3,3,.89)
      if(touch) await tap(grab)
      await down(grab)
      await move(await center('[data-tab=catalogue]'))
      await page.waitForSelector('#drawer.returning')
      await capture('return')
      await up()
      assert.equal((await get()).items.length,0)
      await act('#undo')
      assert.equal((await get()).items.length,1)
      assert.deepEqual(errors,[])
      console.log('ok',mode,'openings, paint, turning, snapping, repeats, history and drawer return')
    }catch(error){
      await capture('failed')
      console.error(mode,errors)
      throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
