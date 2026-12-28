// node kit/pictures.mjs [house ...] [--at http://127.0.0.1:5190]   Photographs the show houses for people who choose one. Needs Chrome and the page served.
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {roomsToPhotograph} from '../web/core/describe.js'
import {normalize} from '../web/core/plan.js'
const args=process.argv.slice(2),k=args.indexOf('--at'),at=k<0?'http://127.0.0.1:5190':args.splice(k,2)[1]
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),catalogue=read('web/public/catalogue.json')
const houses=read('web/plans/houses.json').houses.filter(h=>!args.length || args.includes(h.id))
// Where the longest view is not the best one
const BETTER={barn:{living:{eye:[.7,1.6,10.3],at:[4.6,1.2,6],fov:70}}}
const out=new URL('./pictures/',import.meta.url)
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
const queue=[...houses]
await Promise.all([1,2,3,4].map(async()=>{
  for (let h;h=queue.shift();) {
    const page=await browser.newPage({viewport:{width:960,height:640}}),plan=normalize(read('web/'+h.plan))
    page.on('pageerror',e=>console.log(h.id,e.message))
    await page.goto(at+'/?plan='+h.plan)
    await page.waitForFunction(()=>document.documentElement.dataset.ready==='true')
    // Only the house, as large as the page
    await page.addStyleTag({content:'header,#drawer,#topbar,#dock,#loading,.agent,#round,#tool-hint,#notice{display:none!important}main,#stage,#view{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;border-radius:0!important}'})
    await page.evaluate(()=>dispatchEvent(new Event('resize')))
    await page.waitForTimeout(4500)
    const q=plan.rooms.filter(r=>!r.void).flatMap(r=>r.poly),mid=[0,1].map(i=>(Math.min(...q.map(p=>p[i]))+Math.max(...q.map(p=>p[i])))/2),wide=Math.max(...[0,1].map(i=>Math.max(...q.map(p=>p[i]))-Math.min(...q.map(p=>p[i]))))
    const best=roomsToPhotograph(plan,catalogue),rank=u=>['living','dining','kitchen','bedroom','study'].indexOf(u),use=r=>plan.rooms.find(o=>o.id===r.name)?.use
    const inside=best.filter(r=>rank(use(r))>=0).sort((a,b)=>rank(use(a))-rank(use(b))),two=[inside[0],inside.find(r=>use(r)==='bedroom')??inside[1]].filter(Boolean)
    const shots=[['1-outside','dollhouse'],['2-low',{eye:[mid[0]+wide*.35,wide*.42,mid[1]+wide*1.35],at:[mid[0],1.4,mid[1]],fov:40}],['3-top','top',plan.rooms.find(r=>r.use==='living')?.level],...two.map((r,i)=>[(4+i)+'-inside',BETTER[h.id]?.[r.name]??r.view])]
    for (const [name,view,level] of shots) {
      await page.evaluate(v=>window.house.look(v),{view,...(level?{level}:{})})
      // Until the picture has settled: it is laid over the last one, dot by dot
      await page.waitForTimeout(/inside/.test(name)?3200:1700)
      const shot=await page.screenshot({type:'png'})
      // Chrome writes the webp, so that nothing else is needed
      const webp=await page.evaluate(async b64=>{const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);return c.toDataURL('image/webp',.82).split(',')[1]},shot.toString('base64'))
      writeFileSync(new URL(h.id+'-'+name+'.webp',out),Buffer.from(webp,'base64'))
    }
    console.log(h.id,shots.length)
    await page.close()
  }
}))
await browser.close()
