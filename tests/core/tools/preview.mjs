// Optional visual check using only files intercepted from this checkout.
import {chromium} from 'playwright'
import {readFile,writeFile,access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const root=new URL('../../../web/',import.meta.url)
const real=await access(new URL('public/catalogue.json',root)).then(()=>true,()=>false)
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1220,height:840}})
  page.on('pageerror',e=>console.error(e))
  const types={js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',glb:'model/gltf-binary',webp:'image/webp',wasm:'application/wasm'}
  await page.route('**/*',async route=>{
    const path=new URL(route.request().url()).pathname.slice('/builder/'.length)||'index.html'
    if(!real&&path==='public/catalogue.json') return route.fulfill({json:{categories:[],items:[]}})
    if(!real&&path==='public/finishes.json') return route.fulfill({json:{finishes:[
      {id:'oak',color:'#bb8e62',for:['floor']},{id:'wall',color:'#f4efe6',for:['wall']},
      {id:'metal',color:'#443b34'},{id:'ground',color:'#dbded7'},{id:'concrete',color:'#bab3ad'}]}})
    try{await route.fulfill({path:fileURLToPath(new URL(path,root)),contentType:types[path.split('.').pop()]})}
    catch{await route.fulfill({status:404})}
  })
  await page.goto('http://localhost/builder/?empty')
  await page.waitForSelector('html[data-ready=true]',{timeout:15000})
  for(const name of process.argv.slice(2)){
    const plan=JSON.parse(await readFile(new URL('plans/'+name+'.json',root)))
    const result=await page.evaluate(async p=>{
      const change=await house.set(p)
      if(!change.ok) return change
      await house.look({view:'dollhouse',level:p.levels[0].id})
      return house.screenshot({width:1100,height:740})
    },plan)
    if(!result.ok) throw Error(result.error)
    await writeFile(new URL(name+'.png',import.meta.url),Buffer.from(result.url.split(',')[1],'base64'))
  }
}finally{await browser.close()}
