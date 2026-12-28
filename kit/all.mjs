// node kit/all.mjs   All show houses turning at once in one upright film, numbered, so that somebody can choose with one word.
// Needs Chrome and the films of node kit/film.mjs.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import {hant} from '../web/core/hant.js'
const at=p=>new URL('./'+p,import.meta.url),{houses}=JSON.parse(readFileSync(at('houses.json')))
const list=houses.map((h,i)=>({n:i+1,name:hant(h.zh),more:h.ping+' 坪 · '+h.floors+' 層',id:h.id}))
const browser=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']}),page=await browser.newPage()
await page.route('**/*',r=>{
  const id=/films\/([\w-]+)\.mp4/.exec(r.request().url())?.[1]
  return id?r.fulfill({contentType:'video/mp4',body:readFileSync(at('films/'+id+'.mp4'))}):r.fulfill({contentType:'text/html',body:'<body></body>'})
})
await page.goto('http://127.0.0.1/')
const [type,data]=await page.evaluate(async list=>{
  const W=540,H=405,c=Object.assign(document.createElement('canvas'),{width:W*2,height:H*Math.ceil(list.length/2)}),pen=c.getContext('2d')
  document.body.append(c)
  const films=await Promise.all(list.map(async h=>{
    const v=Object.assign(document.createElement('video'),{muted:true,loop:true,preload:'auto',src:URL.createObjectURL(await (await fetch('/films/'+h.id+'.mp4')).blob())})
    await new Promise((ok,no)=>{v.oncanplaythrough=ok;v.onerror=()=>no(Error(h.id))})
    return v
  }))
  const draw=()=>{
    for (const [i,h] of list.entries()) {
      const x=i%2*W,y=(i>>1)*H,v=films[i],w=v.videoHeight*W/H
      pen.drawImage(v,(v.videoWidth-w)/2,0,w,v.videoHeight,x,y,W,H)
      // The number is what one answers with
      pen.fillStyle='#fffaeb'
      pen.beginPath();pen.roundRect(x+14,y+14,58,58,29);pen.fill()
      pen.fillStyle='#24795b';pen.textAlign='center';pen.textBaseline='middle';pen.font='700 34px "PingFang TC",sans-serif'
      pen.fillText(h.n,x+43,y+45)
      pen.textAlign='left';pen.font='600 27px "PingFang TC",sans-serif'
      const a=pen.measureText(h.name).width
      pen.font='400 21px "PingFang TC",sans-serif'
      const b=pen.measureText(h.more).width
      pen.fillStyle='rgba(255,250,235,.93)'
      pen.beginPath();pen.roundRect(x+14,y+H-60,a+b+48,46,23);pen.fill()
      pen.fillStyle='#4b3a2a';pen.font='600 27px "PingFang TC",sans-serif';pen.fillText(h.name,x+32,y+H-36)
      pen.fillStyle='#8a7558';pen.font='400 21px "PingFang TC",sans-serif';pen.fillText(h.more,x+44+a,y+H-36)
    }
    pen.fillStyle='#fffaeb'
    pen.fillRect(W-3,0,6,c.height)
    for (let i=1;i<list.length/2;i++) pen.fillRect(0,i*H-3,c.width,6)
  }
  await Promise.all(films.map(v=>v.play()))
  const type=['video/mp4;codecs=avc1.640033','video/mp4','video/webm;codecs=vp9'].find(t=>MediaRecorder.isTypeSupported(t))
  const r=new MediaRecorder(c.captureStream(30),{mimeType:type,videoBitsPerSecond:6000000}),parts=[]
  r.ondataavailable=e=>parts.push(e.data)
  let on=true
  const step=()=>{draw();if (on) requestAnimationFrame(step)}
  step()
  r.start(500)
  // Once round, all together
  await new Promise(ok=>setTimeout(ok,films[0].duration*1000))
  const done=new Promise(ok=>r.onstop=ok)
  r.stop();on=false
  await done
  const f=new FileReader()
  await new Promise(ok=>{f.onload=ok;f.readAsDataURL(new Blob(parts,{type}))})
  return [type,f.result.split(',')[1]]
},list)
await browser.close()
const file='films/all-ten'+(type.includes('mp4')?'.mp4':'.webm')
writeFileSync(at(file),Buffer.from(data,'base64'))
console.log('kit/'+file,Math.round(data.length*.75/1024)+' KB')
