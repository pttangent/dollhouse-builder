// node --use-bundled-ca assets/houses.mjs [name ...]   Pictures of the show houses for the start screen, from the real page (HOUSE_URL, needs Playwright with Chrome).
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
const {chromium}=createRequire(process.cwd()+'/x.js')('playwright')
const web=new URL('../web/',import.meta.url),url=process.env.HOUSE_URL??'http://127.0.0.1:5190/'
const all=JSON.parse(readFileSync(new URL('plans/houses.json',web))).houses,want=process.argv.slice(2),list=all.filter(h=>!want.length||want.includes(h.id))
mkdirSync(new URL('plans/pictures/',web),{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
await Promise.all([0,1].map(async()=>{
  const p=await b.newPage({viewport:{width:1280,height:800}})
  await p.goto(url);await p.waitForFunction(()=>document.documentElement.dataset.ready==='true')
  for(let h;h=list.shift();){
    const plan=JSON.parse(readFileSync(new URL(h.plan,web)))
    const data=await p.evaluate(async plan=>{
      await house.set(plan);await house.look({view:'dollhouse'});await new Promise(r=>setTimeout(r,2500))
      // At rest the page finds its best quality first
      await new Promise(r=>setTimeout(r,2500))
      const {url}=await house.screenshot({width:1200,height:800}),im=new Image();im.src=url;await im.decode()
      const c=Object.assign(document.createElement('canvas'),{width:480,height:320});c.getContext('2d').drawImage(im,0,0,480,320)
      return c.toDataURL('image/webp',.82)
    },plan)
    writeFileSync(new URL(h.picture,web),Buffer.from(data.split(',')[1],'base64'));console.log(h.id)
  }
}))
await b.close()
