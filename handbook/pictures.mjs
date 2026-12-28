// node handbook/pictures.mjs [name ...]   Makes the pictures an agent shows to people, from the real page. Needs Playwright with Chrome and
// the running service (python3 serve.py; HOUSE_URL when it is not on port 5190). Run again whenever the look of the page changes.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {options} from '../web/core/design/index.js'
const {chromium}=createRequire(process.cwd()+'/x.js')('playwright')
const url=process.env.HOUSE_URL??'http://localhost:5190', here=new URL('./pictures/',import.meta.url), web=new URL('../web/',import.meta.url)
const json=p=>JSON.parse(readFileSync(new URL(p,web)))
const catalogue=json('public/catalogue.json'), finishes=json('public/finishes.json'), {sets}=json('public/sets.json')
const inside={eye:[4.55,1.55,3.75],at:[1.5,.85,.5],fov:58}

// One plain sitting room, so that a pair of pictures differs in one thing only
function room({style='nordic',wide=2,wall='paint-white',walls,floor='wood-planks',hour=10,lamps='manual',on=false,ceiling=2.7,extra=[],drop=[]}={}){
  const set=sets.find(s=>s.id==='living-'+style)
  return {rooms:[{id:'den',name:'Room',use:'living',poly:[[0,0],[5,0],[5,4],[0,4]],floor,wall,...walls&&{walls}}],
    levels:[{id:'g',y:0,height:ceiling}],
    openings:[{id:'light',room:'den',kind:'window',edge:3,at:2,width:wide,sill:wide>2?.3:.9,height:wide>2?2.1:1.3},{id:'way',room:'den',kind:'door',edge:1,at:3.2,width:.9}],
    items:[...set.items.filter(i=>!drop.includes(i.role)).map(i=>({id:i.id,asset:i.asset,room:'den',at:[i.at[0]+.8,i.at[1],i.at[2]+.1],yaw:i.yaw,on:i.on==='rug'?'floor':i.on,on_state:on})),...extra],
    light:{hour,turn:-60,lamps}}
}
const at=(id,asset,x,z,yaw=0,more={})=>({id,asset,room:'den',at:[x,more.y??0,z],yaw,on:'floor',...more})
const family=json('plans/family.json')
const light=(p,l)=>({...p,light:{...p.light,...l}})
const brief='一對夫妻和一隻貓，70平方米，喜歡看書和做飯'
const three=()=>{const r=options(brief,{catalogue,finishes,count:3});return (r.options??r).map(o=>o.plan)}

// name: list of [plan, view]; two or more are put side by side in this order
const shots={
  hours:()=>[7,12,18,22].map(hour=>[light(family,{hour,lamps:'auto'}),'dollhouse']),
  styles:()=>['nordic','japanese','industrial','classic'].map(style=>[room({style,floor:{industrial:'concrete',classic:'oak-herringbone',japanese:'laminate-light'}[style],walls:{0:{industrial:'brick-red',classic:'paint-sage',japanese:'plaster-warm'}[style]??'paint-white'}}),inside]),
  window:()=>[[room({wide:1}),inside],[room({wide:3.2}),inside]],
  colour:()=>[[room({wall:'paint-white'}),inside],[room({wall:'paint-ink'}),inside]],
  floor:()=>['laminate-light','dark-planks','floor-tiles','carpet'].map(floor=>[room({floor}),inside]),
  lamps:()=>[[room({hour:21,extra:[at('top','PENDANT',2.4,1.9,0,{on:'ceiling',y:2.7})],drop:['lamp','floor-lamp']}),inside],[room({hour:21,on:true}),inside]],
  height:()=>[[room({ceiling:2.4}),'front'],[room({ceiling:3.4}),'front']],
  walkway:()=>[[room({extra:[at('chairA','mk-loveseat',1.95,3.2,180),at('shelf','mk-tv-unit',4.1,3.1,90)]}),'top'],[room({extra:[at('chairA','mk-loveseat',1.95,3.2,180)]}),'top']],
  layouts:()=>three().map(p=>[p,'top']),
  // The same place twice: as the page draws it at once, and as a photo that was calculated for minutes. photo.webp comes from
  // python3 dh.py photo handbook/pictures/photo.json --eye 4.55 1.55 3.75 --at 1.5 .85 .5 --fov 58 --width 960 --height 720 --hour 10 --quality good --out handbook/pictures/photo.webp
  photo:()=>[[JSON.parse(readFileSync(new URL('photo.json',here))),inside],'photo.webp'],
  looks:()=>['toon','real','paint','pencil'].map(render=>[{...room({style:'nordic'}),render},inside]),
  onelook:()=>[[{...room({}),render:'real'},inside],[(p=>({...p,render:'real',items:p.items.map(i=>/loveseat|sofa/.test(i.asset)?{...i,render:'toon'}:i)}))(room({})),inside]],
  inside:()=>[[family,'dollhouse'],[family,'top'],[family,'exterior']],
}
const pendant=catalogue.items.find(a=>a.mount==='ceiling'&&a.lamp&&a.size[0]<.6)?.id
const want=process.argv.slice(2), names=Object.keys(shots).filter(n=>!want.length||want.includes(n))
const b=await chromium.launch({channel:'chrome',args:['--ignore-gpu-blocklist','--use-angle=metal']})
const work=async list=>{
  const p=await b.newPage({viewport:{width:1280,height:800}}), sheet=await b.newPage()
  await p.goto(url);await p.waitForFunction(()=>document.documentElement.dataset.ready==='true')
  for(let n;n=list.shift();){
    const urls=[]
    for(const one of shots[n]()){
      if(typeof one==='string'){if(existsSync(new URL(one,here))) urls.push('data:image/webp;base64,'+readFileSync(new URL(one,here)).toString('base64'));continue}
      const [plan,view]=one
      const r=await p.evaluate(async([plan,view])=>{
        const s=await house.set(plan);if(!s.ok) return s
        const l=await house.look({view});if(!l.ok) return l
        const shot=await house.screenshot({width:960,height:720})
        return {...shot,problems:(await house.check()).problems.filter(x=>x.level==='error').map(x=>x.message?.en??x.en??x.message)}
      },[JSON.parse(JSON.stringify(plan).replaceAll('PENDANT',pendant)),view])
      if(!r.ok){console.log(n,'FAILED',r.error);continue}
      if(r.problems.length) console.log(n,'problems',r.problems.slice(0,3))
      urls.push(r.url)
    }
    await sheetOf(sheet,n,urls)
  }
}
async function sheetOf(p,name,urls){
  const cols=urls.length===4?2:urls.length
  await p.setViewportSize({width:cols*640+(cols-1)*8,height:(urls.length/cols)*480+(urls.length/cols-1)*8})
  // Only letters on the pictures: the words come from the agent, in the person's language
  await p.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},640px);gap:8px;background:#fff}div{position:relative;height:480px}img{width:640px;height:480px;object-fit:cover}
    b{position:absolute;left:12px;top:12px;width:40px;height:40px;border-radius:20px;background:#fffdf8;color:#2b2a27;font:600 22px/40px system-ui;text-align:center}</style>`+
    urls.map((u,i)=>`<div><img src="${u}"><b>${'ABCD'[i]}</b></div>`).join(''))
  await p.waitForFunction(()=>[...document.images].every(i=>i.complete))
  writeFileSync(new URL(name+'.jpg',here),await p.screenshot({type:'jpeg',quality:84}))
  console.log(name,urls.length)
}
const list=[...names]
await Promise.all([work(list),work(list)])
await b.close()
