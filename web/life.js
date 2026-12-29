// What lies over the picture while one lives in the house: who is here, what time it is, what happened, what to do next.
import {thought} from './core/thoughts.js'
import {hant} from './core/hant.js'

// Two rows of four
const STATES={auto:['随意','Anything'],work:['工作','Work'],read:['读书','Read'],play:['电动','Games'],exercise:['运动','Exercise'],bath:['洗澡','Bath'],sleep:['睡觉','Sleep'],out:['外出','Out']}
const ICONS={
  auto:'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18 16l.8 2.2L21 19l-2.2.8L18 22l-.8-2.2L15 19l2.2-.8z',
  read:'M12 6q-4-3-9-2v14q5-1 9 2 4-3 9-2V4q-5-1-9 2zm0 0v14',work:'M5 5h14v10H5zM2 19h20',play:'M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.6 1.5L15 14H9l-1.400 1.500A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5zM7 10.500v3M5.500 12h3m7-.8h.1m2 1.600h.1',
  bath:'M2 12h20m-19 0q0 8 9 8t9-8M6 12V6a2.500 2.500 0 0 1 5 0M7 20l-1 2m11-2 1 2',exercise:'M4 9v6m3-8v10m10-10v10m3-8v6M7 12h10',
  sleep:'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10zM15 4h5l-5 5h5',out:'M4 21V3h11v18M2 21h15M11 12h.1M18 12h5m-2-2 2 2-2 2',
  eye:'M2 12q4-7 10-7t10 7q-4 7-10 7T2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  note:'M3 4h18v13H11l-5 4v-4H3zM8 9h8m-8 4h5',whole:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',more:'M5 12h14M12 5v14',
  tune:'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',hush:'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3 3l18 18'
}
export const icon=k=>{
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(s.namespaceURI,'path')
  s.setAttribute('viewBox','0 0 24 24')
  s.setAttribute('aria-hidden','true')
  p.setAttribute('d',ICONS[k])
  s.append(p)
  return s
}
export function hud({ui,space,join,DOING,SHOW,life,act,open,focus,pick,unread,offers,face}) {
  const {$,el,t,button,pressed,view}=ui,root=el('div'),people=el('div',null,'people'),corner=el('div',null,'corner'),bar=el('div',null,'states'),foot=el('div',null,'foot'),faces=new Map()
  root.id='life'
  const own=s=>document.documentElement.lang==='zh-Hant'?hant(s):s
  const raw=(tag,text,cls)=>{const e=el(tag,text,cls);e.dataset.raw='';return e}
  // ---- top right: the time of whoever looks on, and what happened last
  const told_=()=>{seen=newest;keep();mark();open({is:'events'})},when=button('',told_),latest=button('',told_),others=raw('li','')
  latest.className='news'
  latest.dataset.raw=''
  latest.setAttribute('aria-label',t('刚刚发生的事','What happened'))
  when.className='dial'
  when.dataset.raw=''
  others.className='more'
  // The newest thing in words, and how many more nobody has looked at yet
  let newest=0,seen=0,log=[]
  try {seen=+localStorage.getItem('dollhouse.seen')||0} catch {}
  const keep=()=>{try {localStorage.setItem('dollhouse.seen',seen)} catch {}}
  const mark=()=>{
    const n=log.slice(0,-1).filter(e=>+new Date(e.at)>seen).length
    others.textContent='more '+n
    others.hidden=!n
  }
  const drawn=(name,set)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',name);for (const [k,v] of Object.entries(set)) e.setAttribute(k,v);return e}
  const dial=drawn('svg',{viewBox:'-50 -50 100 100','aria-hidden':'true'}),hand=(cls,from,to)=>drawn('line',{class:cls,x1:0,y1:from,x2:0,y2:to})
  for (let k=0;k<12;k++) dial.append(drawn('line',{class:k%3?'tick':'tick main',x1:0,y1:-42,x2:0,y2:k%3?-38:-34,transform:`rotate(${k*30})`}))
  const short=hand('hour',5,-22),long=hand('minute',6,-34)
  dial.append(short,long,drawn('circle',{r:3.2}))
  when.append(dial)
  corner.append(when,latest)
  const clock=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
  // One event after the other along a line, the newest on top
  // In the list a minute is written once, and the name stands out
  const line=(list,whole)=>{
    let before
    return list.map(e=>{
      const row=el('li'),at=clock(new Date(e.at)),words=told(e),text=el('span')
      if (whole && words.startsWith(e.name)) text.append(raw('b',e.name),raw('span',words.slice(e.name.length)));else text.append(raw('span',words))
      row.append(raw('time',whole && at===before?'':at),text);before=at
      return row
    })
  }
  let minute
  function tick(force) {
    const now=new Date(),m=now.getHours()*60+now.getMinutes()
    if (m===minute && !force) return
    minute=m
    short.setAttribute('transform',`rotate(${m/2})`)
    long.setAttribute('transform',`rotate(${m%60*6})`)
    // Ten in the morning and ten at night look the same on a dial, so the dial is dark at night
    when.classList.toggle('night',m<360 || m>=1080)
    when.title=clock(now)+' · '+now.toLocaleDateString(document.documentElement.lang==='en'?'en':'zh-Hant',{month:'short',day:'numeric',weekday:'short'})
    when.setAttribute('aria-label',when.title)
    // The sun outside this house stands where it stands outside the window
    view.hour(m/60)
  }
  function told(e) {
    const {name,kind}=e,zh=s=>own(s)
    if (kind==='came') return t(name+' '+zh('来了'),name+' came in')
    if (kind==='left') return t(name+' '+zh('离开了'),name+' left')
    if (kind==='activity' && DOING[e.activity]) return e.with?.length?t(name+' '+zh('和')+' '+e.with.join('、')+' '+zh('一起'+DOING[e.activity][0]),name+' and '+e.with.join(', ')+': '+DOING[e.activity][2]):
      t(name+' '+zh('去'+DOING[e.activity][0]),name+' is '+DOING[e.activity][2])
    if (kind==='said') return name+t('：',': ')+e.text
    if (kind==='status' && e.text) return name+t(zh('：')+'「'+e.text+'」',': “'+e.text+'”')
    if (kind==='gesture' && e.gesture==='five') return t(name+' '+zh('和')+' '+e.to_name+' '+zh('击掌'),name+' and '+e.to_name+' high-five')
    if (kind==='gesture' && e.gesture==='wave') return e.to_name?t(name+' '+zh('向')+' '+e.to_name+' '+zh('挥手'),name+' waves to '+e.to_name):t(name+' '+zh('挥手'),name+' waves')
    if (kind==='gesture') {const s=SHOW[e.gesture];return s && (e.to_name?t(name+' '+zh('对')+' '+e.to_name+' '+zh(s[0]),name+' to '+e.to_name+': '+s[1]):t(name+' '+zh(s[0]),name+': '+s[1]))}
    if (kind==='look') return t(name+' '+zh('换了样子'),name+' has a new look')
    if (kind==='house') return t(zh('房子重新布置过了'),'The house was rearranged')
  }
  // ---- bottom: what to do, and a word to the others
  const choices=new Map(Object.keys(STATES).map(what=>{
    const b=button('',()=>act('do',{what}))
    b.append(icon(what),el('span',t(...STATES[what])))
    bar.append(b)
    return [what,b]
  }))
  const note=button('',()=>open({is:'notes'})),notes=el('span',null,'count')
  note.className='note primary'
  note.append(icon('note'),el('span',t('留言','Message')),notes)
  foot.append(bar,note)
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label',t('现在做什么','What to do now'))
  // ---- top left: everyone's face
  const whole=button('',()=>focus(null)),more=button('',()=>open({is:'house'})),waiting=el('span',null,'count')
  whole.className='round'
  more.className='round'
  whole.append(icon('whole'),el('span',t('看全部','See all')))
  more.append(icon('more'),el('span',t('居民与邀请','Residents')),waiting)
  // In a Space nobody is asked in from here: whoever comes with their own name moves in
  const move=button(t('住进来','Move in'),()=>join())
  move.className='round primary'
  move.hidden=true
  people.append(whole,...(space?[move]:[more]))
  if (space) foot.hidden=whole.hidden=latest.hidden=true
  root.append(people,corner,foot)

  // Names and what they do where there is room for them. Where there is not, the faces alone.
  function fit() {
    const w=root.clientWidth,h=root.clientHeight
    people.classList.toggle('slim',w>0 && (w<600 || (faces.size+1)*46>h-190))
  }
  new ResizeObserver(fit).observe(root)

  function update(state) {
    for (const [id,b] of faces) if (!state.people.some(p=>p.id===id)) {b.remove();faces.delete(id)}
    const sorted=[...state.people].sort((a,b)=>(b.id===state.me && !state.all)-(a.id===state.me && !state.all))
    for (const p of sorted) {
      let b=faces.get(p.id)
      if (!b) {
        b=button('',()=>view.following===p.id?pick(p.id):focus(p.id))
        b.className='face'
        b.append(el('img'),raw('span'),el('span',null,'count'))
        b.children[0].alt=''
        faces.set(p.id,b)
        whole.before(b)
      }
      const [img,text,n]=b.children,look=p.kind+JSON.stringify(p.colours),news=state.all || p.id===state.me?0:unread(p.id)
      if (b.look!==look) {b.look=look;face(p.kind,p.colours).then(url=>{if (b.look===look) img.src=url}).catch(()=>{})}
      text.replaceChildren(raw('strong',p.name),raw('small',p.status||life(p)||own(t('站着','standing'))))
      b.title=p.name
      n.textContent=news||''
      n.hidden=!news
      pressed(b,view.following===p.id)
      b.classList.toggle('mine',p.id===state.me)
    }
    whole.hidden=!view.following
    if (space) {move.hidden=!state.mayMoveIn;foot.hidden=!state.me}
    const knocks=state.knocks?.length??0
    waiting.textContent=knocks||''
    waiting.hidden=!knocks
    const me=state.people.find(p=>p.id===state.me)
    for (const [what,b] of choices) {
      b.disabled=what!=='auto' && !offers().has(what)
      if (b.disabled) b.title=t('这间房子没有可以做这件事的地方','This house has no place for that')
      else b.removeAttribute('title')
      pressed(b,me?.mode===what)
    }
    const n=state.all?0:unread()
    notes.textContent=n||''
    notes.hidden=!n
    log=(state.log??[]).filter(e=>told(e))
    newest=Math.max(0,...log.map(e=>+new Date(e.at)))
    mark()
    const last=log.slice(-1)
    latest.replaceChildren(...line(last),others)
    latest.hidden=!last.length
    fit()
  }
  let timer
  return {
    root,update,told,own,raw,line,
    // Over a head: what it said, else what it thinks
    bubble(p,now,all) {
      const x=thought(p,now,all)
      return x && (x.own??own(t(x.zh,x.en)).replace('{n}',x.name??''))
    },
    on() {$('#stage').append(root);tick(true);clearInterval(timer);timer=setInterval(tick,5000)},
    off() {root.remove();clearInterval(timer)},
    light:()=>tick(true)
  }
}
