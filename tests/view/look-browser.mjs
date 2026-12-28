// node --use-bundled-ca tests/view/look-browser.mjs [address] : one lamp and one thing changed by hand, on a computer and a phone
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const address=process.argv[2]??'http://127.0.0.1:5190/', out=process.env.OUT??'/tmp'
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
const run=async phone=>{
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},hasTouch:phone,isMobile:phone})
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>m.type()==='error'&&errors.push(m.text().slice(0,300)))
  await page.goto(address);await page.waitForSelector('html[data-ready=true]',{timeout:30000})
  await page.evaluate(async()=>{await house.set(await(await fetch('plans/studio.json')).json());await house.light({hour:20.5})})
  await page.waitForTimeout(2000)
  const get=()=>page.evaluate(async()=>(await house.get()).plan)
  await page.locator('[data-tab=placed]').first().click();await page.waitForTimeout(300)
  const lamp=await page.evaluate(async()=>{const c=(await house.catalogue({category:'lighting'})).items.map(i=>i.id);return (await house.get()).plan.items.find(i=>c.includes(i.asset)).id})
  await page.locator(`#placed [title="${lamp}"]`).first().click();await page.waitForTimeout(900)
  await page.screenshot({path:`${out}/${phone?'phone':'desktop'}-lamp.png`})
  const warm=page.locator('.item-options .warm input');await warm.fill('5600');await warm.dispatchEvent('change');await page.waitForTimeout(500)
  assert.equal((await get()).items.find(i=>i.id===lamp).warm,5600)
  const dim=page.locator('.item-options .dim input');await dim.fill('0.4');await dim.dispatchEvent('change');await page.waitForTimeout(500)
  assert.equal((await get()).items.find(i=>i.id===lamp).dim,.4)
  const bed=(await get()).items.find(i=>/bed/.test(i.asset)).id
  if(phone) await page.locator('[data-tab=placed]').first().click()
  await page.locator(`#placed [title="${bed}"]`).first().click();await page.waitForTimeout(600)
  await page.locator('.item-options [data-look=toon]').click();await page.waitForTimeout(900)
  assert.equal((await get()).items.find(i=>i.id===bed).render,'toon');assert.equal((await get()).render,undefined)
  await page.screenshot({path:`${out}/${phone?'phone':'desktop'}-toon-bed.png`})
  await page.evaluate(()=>house.undo());assert.equal((await get()).items.find(i=>i.id===bed).render,undefined)
  assert.deepEqual(errors,[]);console.log('ok',phone?'phone':'desktop')
}
const r=await Promise.allSettled([run(false),run(true)]);await browser.close()
for(const x of r) if(x.reason) console.log('FAIL',x.reason.message.slice(0,500))
process.exit(r.some(x=>x.reason)?1:0)
