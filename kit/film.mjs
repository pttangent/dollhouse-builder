// node kit/film.mjs <house> [seconds]   Once round a show house, with several animals inside, each at its own thing.
// Needs Chrome. The clock of the house and of the page stand still while a picture is drawn, so a busy computer makes no gaps.
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../together/local.mjs'
import {map} from '../web/core/people.js'
import {normalize} from '../web/core/plan.js'
const FPS=30,[house,seconds=14]=process.argv.slice(2),folder=mkdtempSync(join(tmpdir(),'film-'))
// They set out half a minute ago, so that everyone has arrived when the film starts
let still,early=30000
const server=await serve({port:0,folder,now:()=>still??Date.now()-early}),at='http://127.0.0.1:'+server.address().port
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),raw=read('web/plans/'+house+'.json'),plan=normalize(raw),ways=map(plan,read('web/public/catalogue.json'))
const kinds=Object.keys(read('web/public/people/kinds.json')),turn=read('web/plans/houses.json').houses.findIndex(h=>h.id===house)
const NAMES=['小橘','阿墨','灰灰','奶茶']
const post=async(path,key,body)=>{const r=await fetch(at+path,{method:'POST',headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},body:JSON.stringify(body??{})});return r.json()}
const can=what=>ways.activities.some(x=>x.what===what)
// Four things in four places, then each goes on to another
const LIKE=[['read','rest'],['cook','eat','water'],['exercise','dance','work'],['bath','sleep','play','window']],THEN=[['play','eat'],['water','work'],['read','window'],['stretch','rest']]
const people=[]
for (let i=0;i<4;i++) {
  // Two dogs and two cats, others in every house
  const cat=k=>/cat$|coon$/.test(k),cats=kinds.filter(cat),dogs=kinds.filter(k=>!cat(k)),from=i%2?dogs:cats,person={name:NAMES[i],kind:from[(Math.max(0,turn)+(i>>1)*2)%from.length]}
  if (!i) {
    const made=await post('/api/rooms',null,{plan:raw,person})
    people.push({key:made.key,room:made.room})
    await post('/api/rooms/'+made.room+'/do',made.key,{action:'door',args:{mode:'link'}})
  } else people.push(await post('/api/rooms/'+people[0].room+'/join',null,{person}))
}
const R='/api/rooms/'+people[0].room
for (const p of people) p.agent=(await post(R+'/agent',p.key)).key
const go=(p,list)=>{const activity=list.find(can)??'rest';return post('/mcp',p.agent,{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'do_activity',arguments:{activity}}})}
for (const [i,p] of people.entries()) await go(p,LIKE[i])
early=0
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
const context=await browser.newContext({viewport:{width:1280,height:720}})
await context.addInitScript(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),['dollhouse.home.'+people[0].room,people[0].key])
await context.addInitScript(()=>{
  const date=Date.now.bind(Date),since=performance.now.bind(performance)
  Date.now=()=>window.hold?window.hold.date:date()
  performance.now=()=>window.hold?window.hold.since:since()
  // Keep what was drawn until it is copied
  const context=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,options) {return context.call(this,kind,/webgl/.test(kind)?{...options,preserveDrawingBuffer:true}:options)}
})
const page=await context.newPage()
await page.route('**/film-mp4.js',r=>r.fulfill({contentType:'text/javascript',body:readFileSync(new URL('./mp4.js',import.meta.url))}))
page.on('pageerror',e=>console.log(e.message))
page.setDefaultTimeout(15000)
await page.goto(at+'/?home='+people[0].room)
await page.waitForSelector('#people-names button',{state:'attached'})
await page.addStyleTag({content:'header,#drawer,#topbar,#dock,#say,#home-panel,#loading,.agent,#round,#tool-hint,#notice,#people-names,#life,#mode{display:none!important}main,#stage,#view{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;border-radius:0!important}'})
await page.evaluate(()=>dispatchEvent(new Event('resize')))
const q=plan.rooms.filter(r=>!r.void && r.use!=='outdoor').flatMap(r=>r.poly),mid=[0,1].map(i=>(Math.min(...q.map(p=>p[i]))+Math.max(...q.map(p=>p[i])))/2),wide=Math.max(...[0,1].map(i=>Math.max(...q.map(p=>p[i]))-Math.min(...q.map(p=>p[i]))))
// Once round the whole house. The last picture meets the first, so that it can play on and on.
const top=Math.max(...plan.levels.map(l=>l.y+l.height)),size=Math.hypot(wide,top*1.1)*(plan.roof?1.14:1)
const shot=u=>{const a=.62-u*Math.PI*2,d=size*1.42;return {eye:[mid[0]+Math.sin(a)*d,top*.5+size*.82,mid[1]+Math.cos(a)*d],at:[mid[0],top*.36,mid[1]],fov:36}}
await page.evaluate(([v,hour])=>{house.look({view:v});house.do('quality','fine');house.do('walls','cut');house.do('clock',hour)},[shot(0),plan.light.hour])
await page.waitForFunction(()=>document.documentElement.dataset.ready==='true')
await page.waitForTimeout(6000)
still=await page.evaluate(async fps=>{
  const {recorder,text}=await import('/film-mp4.js'),canvas=document.querySelector('#view'),flat=Object.assign(document.createElement('canvas'),{width:1280,height:720}),pen=flat.getContext('2d',{willReadFrequently:true})
  const film=await recorder(1280,720,fps,2400000)
  window.hold={date:Date.now(),since:performance.now()}
  // One picture: the page draws it for this moment, then it is kept
  window.take=async views=>{
    // Once for nothing, so that the first picture is as finished as the others
    if (!window.warm) {
      window.warm=true
      for (let n=0;n<4;n++) {
        await house.look({view:views[0],instant:true})
        await new Promise(ok=>requestAnimationFrame(ok))
      }
    }
    for (const view of views) {
      hold.date+=1000/fps
      hold.since+=1000/fps
      await house.look({view,instant:true})
      // The page asks for its own turn first, so it has drawn when ours comes
      for (let n=0;n<2;n++) await new Promise(ok=>requestAnimationFrame(ok))
      pen.clearRect(0,0,1280,720)
      pen.drawImage(canvas,0,0,1280,720)
      if (!pen.getImageData(4,4,1,1).data[3]) throw Error('The page draws nothing')
      await film.add(flat)
    }
  }
  window.finish=async()=>text(await film.done())
  return hold.date
},FPS)
const all=seconds*FPS,first=still
let sent=false
for (let n=0;n<all;n+=15) {
  if (n>=all*.45 && !sent) {
    sent=true
    await Promise.all(people.map((p,i)=>go(p,THEN[i])))
    // The page has heard of it, and has what it needs in hand
    await page.waitForTimeout(1500)
  }
  await page.evaluate(v=>take(v),Array.from({length:Math.min(15,all-n)},(_,i)=>shot((n+i)/all)))
  still=first+(n+15)*1000/FPS
}
const data=await page.evaluate(()=>finish()),out=new URL('./films/',import.meta.url),file=house+'.mp4'
mkdirSync(out,{recursive:true})
writeFileSync(new URL(file,out),Buffer.from(data,'base64'))
await browser.close()
server.closeAllConnections()
server.close()
rmSync(folder,{recursive:true})
console.log('kit/films/'+file,Math.round(data.length*.75/1024)+' KB')
