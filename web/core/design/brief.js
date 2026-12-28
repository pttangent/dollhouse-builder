import {named} from './named.js'

// Keep the quote, even when several decisions follow from one sentence.
const words={
  open:/together|open[ -](?:plan|kitchen|living)|one big room|开放|開放|一起|通透/i, quiet:/quiet|silence|privacy|private rooms?|closed|安静|安靜|独处|獨處|关门|關門|隐私|隱私/i,
  work:/work(?:s|ing)? (?:at|from) home|remote work|home office|\bwfh\b|quiet desk|stud(?:ent|ying)|居家辦公|居家办公|在家(工作|办公|辦公|上班)|远程|遠距|书桌|書桌|学生|學生/i,
  knees:/bad knees?|knee (?:pain|trouble)|stairs? (?:hurt|are hard)|膝|腿脚|腿腳|爬不了楼|爬不了樓/i,
  wheel:/wheelchair|step.free|轮椅|輪椅|无障碍|無障礙/i,
  elder:/elder(?:ly)?|grand(?:ma|pa|mother|father)|senior|长辈|長輩|老人|奶奶|外婆|祖母|爷爷|爺爺|年迈|年邁/i,
  tall:/\btall\b|高个|高個|个子高|很高|身高一米九/i,
  baby:/baby|infant|expecting|newborn|宝宝|寶寶|婴|嬰|怀孕|懷孕|待产|待產/i,
  dog:/\bdogs?\b|puppy|狗|犬/i, cat:/\bcats?\b|kitten|猫|貓/i,
  cook:/cook|chef|big kitchen|baking|bake[rs]?\b|做饭|做飯|下厨|下廚|烹|大厨房|大廚房|烘焙/i,
  host:/host|entertain|friends (?:over|round)|guests?|聚餐|宴客|招待|请客|請客|朋友|客人/i,
  read:/read(?:s|ing)?\b|books?|阅读|閱讀|读书|讀書|看书|看書/i,
  game:/gam(?:e[rs]?s?|ing)\b|电竞|電競|游戏|遊戲|打电动|打電動/i,
  sleep:/light sleeper|sleep[s ]*lightly|sensitive to light|blackout|浅眠|淺眠|睡眠浅|睡眠淺|睡得浅|睡得淺|怕光/i,
  music:/music|piano|violin|guitar|ukulele|乐器|樂器|音乐|音樂|弹琴|彈琴|钢琴|鋼琴|吉他/i,
  plants:/plants?|greenery|绿植|綠植|植物|养花|養花/i,
  small:/small (?:budget|space|flat|apartment)|compact|tiny|little space|空间有限|空間有限|小户型|小戶型|小坪|坪数少|坪數少/i,
  separate:/flatmates?|roommates?|separate (?:beds|rooms|bedrooms)|室友|合租|分房/i,
  paint:/\b(?:paints|painter|painting|paint studio|to paint|art studio)\b|画画|畫畫|画室|畫室|画家|畫家/i,
  tea:/\btea\b|喝茶|泡茶|茶室|品茶/i,
  garden:/garden|花园|花園|庭院|院子/i, balcony:/balcon|阳台|陽台/i, terrace:/terrace|露台/i,
  island:/island|中岛|中島/i, morning:/breakfast|morning sun|早餐|晨光|早晨/i,
  laundry:/laundry|washer|洗衣/i, studio:/\bstudio\b(?! (?:for art|to paint))|单间|單間|套房/i,
  loft:/\bloft\b|夾層|夹层|樓中樓|阁楼|閣樓/i, afternoon:/afternoon|午後|午后|下午/i,
  desk:/desk|office|书房|書房|工作桌/i, curtain:/curtains?|blinds?|窗帘|窗簾/i
}
const kinds={大人:'adult',成人:'adult',小孩:'child',孩子:'child',儿童:'child',兒童:'child',老人:'elder',长辈:'elder',長輩:'elder',婴儿:'baby',嬰兒:'baby',宝宝:'baby',寶寶:'baby',猫:'cat',貓:'cat',狗:'dog',客人:'guest'}
const uses={卧室:'bedroom',臥室:'bedroom',书房:'study',書房:'study',厨房:'kitchen',廚房:'kitchen',起居室:'living',客厅:'living',客廳:'living',浴室:'bathroom',卫生间:'bathroom',衛浴:'bathroom',餐厅:'dining',餐廳:'dining',office:'study',bath:'bathroom'}
const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12,一:1,两:2,兩:2,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10}
const count=s=>numbers[s?.toLowerCase()]||Number(s)||0
const array=x=>x==null?[]:Array.isArray(x)?x:[x]
export const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
export const round=n=>Math.round(n*1000)/1000
export function random(seed){
  let x=2166136261
  for(const c of String(seed)) x=Math.imul(x^c.charCodeAt(0),16777619)
  return ()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)
}
export function tags(text){
  return Object.keys(words).filter(k=>words[k].test(text))
}
const pair=/both|couple|together|\b(?:home|house|flat|apartment|place|studio|cabin|loft|room) for (?:two|2|us)\b|two (?:people|adults)|side.by.side|夫妻|伴侶|伴侣|俩|倆|两人|兩人|两个人|兩個人|一起|並肩|并肩|都/i
function guests(s){
  return count(s.match(/(?:host\w*|entertain\w*|invite\w*|招待|宴请|宴請|请|請)\s*(?:up to )?(\d+|[一二两兩三四五六七八九十]|[a-z]+)/i)?.[1])||
    count(s.match(/(\d+|[一二两兩三四五六七八九十]|\w+)\s*(?:位|个|個)?\s*(?:friends|guests|朋友|客人)/i)?.[1])
}
export function normalizeBrief(raw={}){
  const b=typeof raw==='string'?{needs:[raw]}:structuredClone(raw??{})
  const wishes=array(b.wishes??b.needs).map(w=>typeof w==='string'?{text:w}:{...w,text:w.text??w.need??w.does??''})
  const needs=wishes.map(w=>w.text)
  const rooms=array(b.rooms).map(x=>{
    const r=typeof x==='string'?{use:x}:x
    return {...r,use:uses[r.use]??r.use,must:array(r.must),near:array(r.near).map(s=>uses[s]??s)}
  })
  const routine=array(b.routine).map(r=>({...r,room:uses[r.room]??r.room}))
  const who=array(b.who).flatMap(x=>{
    const p=typeof x==='string'?{kind:x}:x
    return Array.from({length:limit(+p.count||1,1,32)},()=>({...p,kind:kinds[p.kind]??p.kind??'adult',notes:array(p.notes).map(s=>s.text??s.need??String(s))}))
  })
  const quotes=[...needs,...who.flatMap(p=>p.notes),...rooms.flatMap(r=>r.must),...routine.map(r=>r.does).filter(Boolean)]
  const text=quotes.join(' '), has=Object.fromEntries(tags(text).map(k=>[k,true]))
  if(/(?:art|paint(?:ing)?|music) studio/i.test(text)) delete has.studio
  const number='(\\d+|one|two|three|four|five|six|[一二两兩三四五六])'
  const howMany=pattern=>count(text.match(new RegExp(number+'\\s*(?:位|個|个)?\\s*(?:'+pattern+')','i'))?.[1])
  if(!rooms.some(r=>r.use==='bedroom'))
    for(let i=0;i<Math.min(8,howMany('bedrooms?|間臥室|间卧室|房'));i++) rooms.push({use:'bedroom',must:[],near:[]})
  const n=k=>who.filter(p=>p.kind===k).length
  const ensure=(kind,min)=>{while(n(kind)<Math.min(min,32)) who.push({kind,notes:[]})}
  const family=count(text.match(/\bfamily of (\d+|[a-z]+)\b/i)?.[1])||howMany('口之家|口人')
  const inferFamily=family&&!who.some(p=>!['guest','dog','cat'].includes(p.kind))
  if(!n('adult')&&!n('elder')){
    const adults=howMany('adults?|people|roommates?|flatmates?|大人|成人|室友|人')
    if(adults||!has.elder) ensure('adult',adults||(inferFamily?Math.min(2,family):pair.test(text)||has.separate?2:1))
  }
  if(!n('child')&&/\b(?:child(?:ren)?|kids?|son|daughter)\b|孩子|小孩|兒子|女兒|女儿/i.test(text))
    ensure('child',howMany('child(?:ren)?|kids?|小孩|孩子')||1)
  for(const k of ['cat','dog','baby','elder']){
    if(has[k]){
      const m=text.match(k==='cat'?/(\d+|two|three|[两兩二三])\s*[只隻]?\s*(?:cats?|猫|貓)/i:k==='dog'?/(\d+|two|[两兩二])\s*[只隻]?\s*(?:dogs?|狗)/i:/$^/)
      ensure(k,count(m?.[1])||1)
    }
    if(n(k)) has[k]=true
  }
  if(inferFamily) ensure('child',family-n('adult')-n('elder')-n('baby'))
  if(who.some(p=>+p.height>=1.86)) has.tall=true
  const people=who.filter(p=>!['guest','dog','cat','baby'].includes(p.kind))
  const workers=people.filter(p=>p.notes.some(s=>words.work.test(s)||words.game.test(s)))
  const shared=quotes.some(s=>(words.work.test(s)||words.game.test(s))&&pair.test(s))
  const computers=Math.min(people.length,Math.max(workers.length,shared?2:has.work||has.game?1:0))
  const visitors=Math.max(n('guest'),+b.guests||0,...quotes.filter(s=>words.host.test(s)).map(guests))||(has.host?2:0)
  const outline=b.shell?.outline??b.shell?.poly
  const fixed=outline?.length>=4?Math.abs(outline.reduce((a,[x,z],i)=>a+x*(outline[(i+1)%outline.length][1]-z),0)):b.shell?.width*b.shell?.depth
  const metres=Number(text.match(/(\d+(?:\.\d+)?)\s*(?:m[²2]|sq\.?\s*m|square met(?:res|ers)|平方米|平方公尺|平米|㎡)/i)?.[1])
  const requestedFloors=b.requestedFloors??b.floors??(has.loft||/two[ -](?:storey|story|floors?)|兩層|两层|二層|双层/i.test(text)?2:1)
  const size=fixed||(+b.size>0?+b.size:metres||(+requestedFloors>1?108:has.studio?32:has.small?38:Math.max(55,40+people.length*15)))
  const outdoor=b.outdoor??['garden','balcony','terrace'].find(k=>has[k])??'none'
  const accessible=!!(has.wheel||has.knees||has.elder)
  const floors=accessible||b.shell?1:limit(Math.round(+requestedFloors||1),1,2)
  const climate={lat:limit(+(b.climate?.lat??35),-90,90),month:limit(Math.round(+b.climate?.month||6),1,12)}
  return {...b,who,needs,wishes,wanted:named(text),rooms,routine,has,quotes,people:people.length,visitors,computers,
    readers:has.read?(quotes.some(s=>words.read.test(s)&&pair.test(s))?2:1):0,
    diners:people.length+visitors,counts:Object.fromEntries(['adult','elder','child','baby','cat','dog'].map(k=>[k,n(k)])),
    size,floors,requestedFloors,outdoor,accessible,climate,seed:b.seed??1,
    colours:array(b.colours??b.colors),avoid:array(b.avoid),style:b.style||'warm',licence:b.licence??'any'}
}
export function questions(input={}){
  const b=typeof input==='string'?{needs:[input]}:input, d=normalizeBrief(b),out=[]
  function ask(key,en,zh,value){out.push({key,en,zh,default:value})}
  if(!b.who?.length) ask('who','Who will live here, including pets and anyone joining soon?','谁会住在这里？也算上宠物和快要加入的家人。',d.who)
  if(!b.size) ask('size','How many indoor square metres can we use?','室内有多少平方米？',d.size)
  if(d.has.wheel) ask('access','What clear width, turning space and transfer side do you need?','轮椅需要多宽的通道、多大的回转空间，在哪侧移乘？',{width:.95,turn:1.5})
  else if(!b.floors) ask('floors','Does anyone need to live on one level?','有人需要避免上下楼吗？',1)
  if(!b.needs?.length) ask('needs','Which moments at home matter most? What gets in the way now?','在家最在意哪些时刻？现在有什么不方便？',[])
  if(!b.routine?.length) ask('routine','When do people eat, work and wind down?','大家几点吃饭、工作和休息？',[{from:7,to:9,does:'breakfast',room:'kitchen'}])
  if(!b.style) ask('style','What materials or colours feel like home?','喜欢什么材质和颜色？',d.style)
  if(!b.climate) ask('climate','Where is the home and which month should we study?','家在哪里？想看几月的日照？',d.climate)
  return out.slice(0,5)
}
