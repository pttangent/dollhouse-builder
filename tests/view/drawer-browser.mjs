// node --use-bundled-ca tests/view/drawer-browser.mjs [address] : takes things out of the drawer as a person does, on the running page
import assert from 'node:assert/strict'
// --layouts exercises the generated groups without a browser or server.
if (process.argv[2]==='--layouts') {
  const {readFileSync}=await import('node:fs')
  const read=file=>JSON.parse(readFileSync(new URL('../../web/public/'+file+'.json',import.meta.url)))
  const catalogue=read('catalogue'), assets=new Map(catalogue.items.map(a=>[a.id,a]))
  const {normalize,check}=await import('../../web/core/index.js')
  globalThis.document={baseURI:import.meta.url}
  const {setLayout,fitSet,restyle}=await import('../../web/view/catalogue.js')
  delete globalThis.document
  const library=read('sets')
  library.sets=library.sets.map(s=>fitSet(s,assets))
  const plan=normalize({rooms:[{id:'den',poly:[[0,0],[8,0],[8,6],[0,6]]}]})
  const validate=p=>check(p,catalogue).filter(e=>e.level==='error')
  let placements=0,swaps=0
  for (const set of library.sets) for (const point of [[4,1],[7,3],[4,5],[1,3]]) {
    const spot=setLayout(plan,catalogue,set,plan.rooms[0],plan.levels[0],point,true)
    assert.ok(spot && !spot.blocked,set.id)
    const furnished={...plan,items:spot.items}
    assert.equal(spot.items.length,set.items.length)
    assert.deepEqual(validate(furnished),[],set.id)
    placements++
    for (const style of library.styles) {
      const changed=restyle(furnished,'den',style,library,assets,false,validate)
      assert.deepEqual(validate(changed.plan),[],set.id+' '+style)
      for (const [j,i] of changed.plan.items.entries()) {
        assert.deepEqual(assets.get(i.asset).function,assets.get(spot.items[j].asset).function)
        if (i.asset!==spot.items[j].asset) swaps++
      }
    }
  }
  assert.ok(placements && swaps)
  console.log('ok',placements,'placements,',swaps,'matching replacements')
  process.exit(0)
}
const {chromium}=await import('playwright')
const address=process.argv[2]??'http://127.0.0.1:5190/'
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
let bad=0
async function exerciseDrawer(page,touch,finger,label) {
  const cards=page.locator('#cards'), assets=cards.locator('[data-asset]')
  const items=()=>page.evaluate(async()=>(await house.get()).plan.items)
  const waitForItems=n=>page.waitForFunction(async n=>(await house.get()).plan.items.length===n,n,{timeout:8000})
  const reset=async()=>{
    await page.evaluate(async()=>{
      await house.set({rooms:[{id:'den',name:'Den',use:'living',poly:[[0,0],[7,0],[7,6],[0,6]]}]})
      await house.look({view:'top'})
    })
    if(!await page.locator('#search').isVisible()) await page.locator('[data-tab=catalogue]').first().click()
    await page.fill('#search','')
    await page.waitForTimeout(400)
  }
  async function grab(tile) {
    await tile.scrollIntoViewIfNeeded()
    const b=await tile.boundingBox(), v=await page.locator('#view').boundingBox()
    const from=[b.x+b.width*.4,b.y+b.height*.42], to=[v.x+v.width*.5,v.y+v.height*.5]
    if(touch) {
      await finger('touchStart',from)
      await finger('touchMove',[from[0],from[1]-28])
      await finger('touchMove',[from[0],from[1]-52])
    }else{
      await page.mouse.move(...from)
      await page.mouse.down()
      await page.mouse.move(from[0]+30,from[1])
    }
    await page.waitForSelector('body.carrying',{timeout:2000})
    assert.deepEqual(await page.locator('#view').boundingBox(),v,'the house moved on pickup')
    if(touch) await finger('touchMove',to)
    else await page.mouse.move(...to,{steps:5})
    await page.waitForTimeout(120)
    if(touch) await finger('touchEnd')
    else await page.mouse.up()
    await page.waitForSelector('body.carrying',{state:'detached'})
  }
  if(touch) await page.setViewportSize({width:375,height:667})
  await reset()
  const before=await items()
  if(touch) {
    const box=await cards.boundingBox()
    assert.ok(box.x>=0 && box.x+box.width<=375 && box.y+box.height<=668)
    assert.ok(await cards.evaluate(c=>c.scrollWidth>c.clientWidth && c.scrollHeight<=c.clientHeight+1))
    assert.equal(await assets.first().evaluate(b=>getComputedStyle(b).touchAction),'pan-x')
    assert.equal(await assets.evaluateAll(bs=>new Set(bs.map(b=>b.getBoundingClientRect().top)).size),1)
    assert.ok(await assets.count()<=5,'phone strip must stay virtual')
    assert.ok(await cards.locator('img[src]').count()<=3,'off-screen previews were loaded')
    const b=await assets.nth(1).boundingBox(), x=b.x+70,y=b.y+40
    await finger('touchStart',[x,y])
    for(let i=1;i<=8;i++) await finger('touchMove',[x-i*22,y])
    await finger('touchEnd')
    await page.waitForFunction(()=>document.querySelector('#cards').scrollLeft>60)
    assert.equal((await items()).length,before.length)
    assert.equal(await page.locator('body.carrying').count(),0)
    console.log('ok  ',label,'375 px sideways strip')
  }
  await page.locator('[data-function="light"]').click()
  await page.locator('[data-kind="flush"]').click()
  assert.ok(await assets.count()>0)
  assert.ok(await assets.evaluateAll(async bs=>{
    const data=await (await fetch('public/catalogue.json')).json()
    return bs.every(b=>data.items.find(a=>a.id===b.dataset.asset).function.join('/')==='light/flush')
  }))
  await page.locator('[data-function=""]').click()
  await page.locator('#styles [data-style="nordic"]').click()
  await page.locator('[data-function="sit"]').click()
  await page.locator('[data-kind="sofa"]').click()
  const id=await assets.first().getAttribute('data-asset')
  await grab(assets.first())
  await waitForItems(before.length+1)
  assert.equal((await items()).at(-1).asset,id)
  console.log('ok  ',label,'two-step filters and immediate pickup')
  await reset()
  await page.locator('#sets-tab').click()
  const set=cards.locator('[data-set="living-nordic"]')
  await set.waitFor()
  const expected=await page.evaluate(async()=>(await (await fetch('public/sets.json')).json()).sets.find(s=>s.id==='living-nordic').items)
  const initial=await items()
  await grab(set)
  await waitForItems(initial.length+expected.length)
  const placed=await items()
  assert.deepEqual(placed.slice(initial.length).map(i=>i.asset).sort(),expected.map(i=>i.asset).sort())
  await page.locator('#undo').click()
  await waitForItems(initial.length)
  await page.locator('#redo').click()
  await waitForItems(placed.length)
  await page.locator('#restyle').click()
  await page.locator('#files select').last().selectOption('modern')
  await page.locator('#file-menu button.primary').click()
  await page.waitForSelector('#files',{state:'hidden'})
  const changed=await items()
  assert.notDeepEqual(changed.map(i=>i.asset),placed.map(i=>i.asset))
  const location=({id,room,at,yaw,on})=>({id,room,at,yaw,on})
  assert.deepEqual(changed.map(location),placed.map(location))
  await page.locator('#undo').click()
  assert.deepEqual((await items()).map(i=>i.asset),placed.map(i=>i.asset))
  console.log('ok  ',label,'drag a set, restyle room, undo')
}
const run=async(touch,plan)=>{
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch})
  const label=(touch?'phone ':'desktop ')+plan, errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const cdp=await page.context().newCDPSession(page)
  if(touch) await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  await page.goto(address)
  await page.waitForSelector('html[data-ready=true]',{timeout:30000})
  await page.evaluate(async n=>house.set(n==='empty'?{rooms:[]}:await(await fetch('plans/'+n+'.json')).json()),plan)
  await page.waitForTimeout(1500)
  const count=()=>page.evaluate(async()=>(await house.get()).plan.items.length)
  const finger=(type,...p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([x,y])=>({x,y,id:0}))})
  const names=[['chair','椅'],['lamp','吸顶灯'],['picture','画']]
  for(const [what,q] of names){
    if(!await page.locator('#search').isVisible()) await page.locator('[data-tab=catalogue]').first().click()
    await page.waitForTimeout(400)
    await page.fill('#search',q)
    await page.waitForTimeout(500)
    const tile=page.locator('#cards [data-asset]').first(), id=await tile.getAttribute('data-asset'), b=await tile.boundingBox()
    const v=await page.locator('#view').boundingBox()
    const from=[b.x+b.width/2,b.y+b.height/2], to=[v.x+v.width*.5,v.y+(touch?v.height*.5:v.height*.52)], before=await count()
    if(touch){await finger('touchStart',from);await page.waitForTimeout(260)}else{await page.mouse.move(...from);await page.mouse.down()}
    for(let k=1;k<=16;k++){
      const p=from.map((f,i)=>f+(to[i]-f)*k/16)
      if(touch) await finger('touchMove',p);else await page.mouse.move(...p)
      await page.waitForTimeout(25)
    }
    await page.waitForTimeout(350)
    await (touch?finger('touchMove',[to[0]+2,to[1]]):page.mouse.move(to[0]+2,to[1]))
    await page.waitForTimeout(150)
    await page.screenshot({path:`${process.env.OUT??'/tmp'}/${label.replace(' ','-')}-${what}.png`})
    if(touch) await finger('touchEnd');else await page.mouse.up()
    await page.waitForTimeout(700)
    const after=await count(), note=(await page.evaluate(()=>document.querySelector('#note')?.innerText))+' '+await page.evaluate(async()=>{const p=(await house.get()).plan;return p.rooms.length+' rooms, last '+p.items.at(-1)?.asset})
    // A lamp of one's own takes the place of the one the room came with
    const good=note.endsWith(id) && (after>before || plan==='empty' && what==='lamp')
    if(!good || errors.length) bad++
    console.log(good?'ok  ':'FAIL',label,what,id,JSON.stringify(note),errors.splice(0).join(';'))
    await page.keyboard.press('Escape')
  }
  if(touch && plan==='studio' || !touch && plan==='empty') await exerciseDrawer(page,touch,finger,label)
  assert.deepEqual(errors,[])
  await page.close()
}
await Promise.all([[false,'studio'],[true,'studio'],[false,'empty'],[true,'family']].map(a=>run(...a).catch(e=>{bad++;console.log('FAIL',a,e.message.slice(0,300))})))
await browser.close()
process.exit(bad?1:0)
