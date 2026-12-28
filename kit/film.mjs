// node kit/film.mjs <house> [seconds] [--at http://127.0.0.1:5208]   Once round a show house, with several animals inside, each at its own thing.
// Needs Chrome and the shared-house server (node together/local.mjs). Chrome itself writes the video.
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {map} from '../web/core/people.js'
import {normalize} from '../web/core/plan.js'
const args=process.argv.slice(2),k=args.indexOf('--at'),at=k<0?'http://127.0.0.1:5208':args.splice(k,2)[1],[house,seconds=16]=args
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
  const cats=kinds.filter(k=>k.endsWith('cat')),dogs=kinds.filter(k=>!k.endsWith('cat')),from=i%2?dogs:cats,person={name:NAMES[i],kind:from[(Math.max(0,turn)+(i>>1)*2)%from.length]}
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
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
const context=await browser.newContext({viewport:{width:1280,height:720}})
await context.addInitScript(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),['dollhouse.home.'+people[0].room,people[0].key])
const page=await context.newPage()
page.on('pageerror',e=>console.log(e.message))
page.setDefaultTimeout(15000)
await page.goto(at+'/?home='+people[0].room)
await page.waitForSelector('#people-names button',{state:'attached'})
await page.addStyleTag({content:'header,#drawer,#topbar,#dock,#say,#home-panel,#loading,.agent,#round,#tool-hint,#notice,#people-names{display:none!important}main,#stage,#view{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;border-radius:0!important}'})
await page.evaluate(()=>dispatchEvent(new Event('resize')))
const q=plan.rooms.filter(r=>!r.void && r.use!=='outdoor').flatMap(r=>r.poly),mid=[0,1].map(i=>(Math.min(...q.map(p=>p[i]))+Math.max(...q.map(p=>p[i])))/2),wide=Math.max(...[0,1].map(i=>Math.max(...q.map(p=>p[i]))-Math.min(...q.map(p=>p[i]))))
// Once round the whole house. The last picture meets the first, so that it can play on and on.
const top=Math.max(...plan.levels.map(l=>l.y+l.height)),size=Math.hypot(wide,top*1.1)*(plan.roof?1.14:1)
const shot=u=>{const a=.62-u*Math.PI*2,d=size*1.42;return {eye:[mid[0]+Math.sin(a)*d,top*.5+size*.82,mid[1]+Math.cos(a)*d],at:[mid[0],top*.36,mid[1]],fov:36}}
await page.evaluate(v=>house.look({view:v}),shot(0))
// Everyone has walked over and settled
await page.waitForTimeout(16000)
await page.evaluate(([seconds,mid,top,size])=>{
  // The page itself turns the camera, one step for every picture
  const t0=performance.now(),turn=()=>{
    const u=(performance.now()-t0)/seconds/1000
    if (u>1.02) return
    const a=.62-u*Math.PI*2,d=size*1.42
    house.look({view:{eye:[mid[0]+Math.sin(a)*d,top*.5+size*.82,mid[1]+Math.cos(a)*d],at:[mid[0],top*.36,mid[1]],fov:36},instant:true})
    requestAnimationFrame(turn)
  }
  turn()
  const canvas=document.querySelector('#view'),type=['video/mp4;codecs=avc1.64002A','video/webm;codecs=vp9'].find(t=>MediaRecorder.isTypeSupported(t))
  const r=new MediaRecorder(canvas.captureStream(30),{mimeType:type,videoBitsPerSecond:2000000}),parts=[]
  r.ondataavailable=e=>parts.push(e.data)
  window.film=new Promise(ok=>r.onstop=()=>{const f=new FileReader();f.onload=()=>ok([type,f.result.split(',')[1]]);f.readAsDataURL(new Blob(parts,{type}))})
  r.start(500)
  setTimeout(()=>r.stop(),seconds*1000)
},[+seconds,mid,top,size])
const began=Date.now()
let moved=false
while (Date.now()-began<seconds*1000) {
  const u=(Date.now()-began)/seconds/1000
  if (u>.45 && !moved) {moved=true;for (const [i,p] of people.entries()) go(p,THEN[i])}
  await page.waitForTimeout(200)
}
const [type,data]=await page.evaluate(()=>window.film),out=new URL('./films/',import.meta.url),file=house+(type.includes('mp4')?'.mp4':'.webm')
mkdirSync(out,{recursive:true})
writeFileSync(new URL(file,out),Buffer.from(data,'base64'))
await browser.close()
await fetch(at+R,{method:'DELETE',headers:{authorization:'Bearer '+people[0].key}})
console.log('kit/films/'+file,Math.round(data.length*.75/1024)+' KB')
