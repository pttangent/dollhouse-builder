import {CHOICES,EMOTES,KINDS,LIMITS,PARTS,arrives,map} from './core/people.js'
import {hant} from './core/hant.js'
import {own} from './data.js'
import {looks} from './view/people.js'
import {alone} from './core/alone.js'
import {face} from './view/portrait.js'
import {hud,icon} from './life.js'
import {tunes} from './tunes.js'

const NAMES={golden:['黄金猎犬','Golden retriever'],collie:['边境牧羊犬','Border collie'],shiba:['柴犬','Shiba'],husky:['哈士奇','Husky'],sake:['唐狗','Tugou'],
  blackcat:['黑猫','Black cat'],orangecat:['橘猫','Orange cat'],greycat:['灰白猫','Grey cat'],peachcat:['奶桃猫','Peach cat'],mainecoon:['缅因猫','Maine coon']}
const PARTNAMES={coat:['毛色','Coat'],pale:['浅色','Pale'],marks:['花纹','Marks'],eyes:['眼睛','Eyes']}
const DOING={auto:['自己找事做','Whatever it likes'],read:['看书','Read','reading'],work:['工作','Work','working'],play:['打电动','Play a game','playing a game'],bath:['洗澡','Wash','washing'],
  exercise:['运动','Exercise','exercising'],sleep:['睡觉','Sleep','sleeping'],out:['外出','Go out','out'],rest:['坐着休息','','resting'],eat:['喝茶','','having tea'],cook:['做饭','','cooking'],coffee:['煮咖啡','','making coffee'],music:['听音乐','','listening to music'],
  water:['浇花','','watering the plants'],dance:['跳舞','','dancing'],stars:['看星星','','looking at the stars'],window:['看窗外','','looking out of the window'],fridge:['找东西吃','','raiding the fridge'],
  mirror:['照镜子','','looking in the mirror'],stretch:['伸懒腰','','stretching']}
const SHOW={greet:['打招呼','Hello'],me:['举手','Me!'],yay:['欢呼','Hooray'],banzai:['万岁','Banzai'],excited:['雀跃','Excited'],clap:['拍手叫好','Bravo'],pump:['加油','Go!'],highfive:['击掌','High five'],
  hug:['抱抱','Hug'],hum:['捧脸哼歌','Humming'],hum_smile:['陶醉','Blissful'],hum_wink:['俏皮哼歌','Merry tune'],wink:['俏皮','Wink'],laugh:['开怀大笑','Laughing'],proud:['得意','Proud'],confused:['疑惑','Puzzled'],
  think:['想一想','Thinking'],oops:['不好意思','Oops'],shy:['害羞','Shy'],please:['拜托','Please'],come:['过来这边','Come here'],look:['看那边','Look there'],bow:['鞠躬道谢','Thank you'],eat:['吃饭团','Snack'],full:['饱了','Full'],
  sleepy:['想睡','Sleepy'],asleep:['打瞌睡','Dozing'],shocked:['吓呆','Shocked'],blank:['愣住','Blank'],sad:['难过','Sad'],angry:['生气','Angry'],frustrated:['抓狂','Frantic'],scared:['害怕','Scared'],dizzy:['晕眩','Dizzy']}
const memory={
  get(k) {try {return JSON.parse(localStorage.getItem('dollhouse.'+k))} catch {return null}},
  set(k,v) {try {v==null?localStorage.removeItem('dollhouse.'+k):localStorage.setItem('dollhouse.'+k,JSON.stringify(v))} catch {}}
}

export async function start(ui,editor) {
  const {$,t,el,button,pressed,notice,view}=ui,canvas=$('#view'),stage=$('#stage')
  if (!document.querySelector('link[href*="together.css"]')) document.head.append(Object.assign(el('link'),{rel:'stylesheet',href:new URL('together.css',import.meta.url).href}))
  const kinds=await looks()
  const url=new URL(location.href),id=url.searchParams.get('home')
  // Kept by the server of a Space: one resident to each person, and the server knows who that is
  const space=!id && 'space' in document.documentElement.dataset
  let key,state,stream,card={is:'none'},arranging=false,living=false,solo,secret,invite,draft={},shownPlan,offers=new Set(CHOICES),ways
  const label=k=>t(...NAMES[k])
  const colour=(p,part='coat')=>p.colours[part]??kinds[p.kind]?.colours[part]??'#cccccc'
  // What a person wrote is shown as written, never turned into another script
  const raw=(tag,text,cls)=>{const e=el(tag,text,cls);e.dataset.raw='';return e}
  const primary=b=>(b.className='primary',b)

  async function ask(path,{method='POST',data,to=id}={}) {
    const r=await fetch('/api/rooms'+(to?'/'+to:'')+path,{method,headers:{...(data?{'content-type':'application/json'}:{}),...(key?{authorization:'Bearer '+key}:{})},
      body:data && JSON.stringify(data)})
    const answer=await r.json().catch(()=>({}))
    if (!r.ok) throw Object.assign(Error(answer.error??r.status),{status:r.status,code:answer.code})
    return answer
  }
  const SAID={full:'房子满了。',slow_down:'一次太多了，过一分钟再试。',where:'那里站不下。',no_way:'走不过去。',nothing_for_it:'这间房子里没有可以做这件事的东西。',by_itself:'这件事要它自己想做才会做。',chosen:'主人已经选好要做什么了。',no_place:'位子都有人了。',idle:'对方现在没有在做什么。',moving:'对方正在走，等他停下来。',closed:'对方现在不收你的消息。',host_only:'只有主人可以这样做。',
    key:'你已经不在这间房子里了。',no_house:'找不到这间房子，请检查链接。',name:'请写一个名字。',busy:'门口等的人太多了，晚点再来。',too_long:'太长了，请写短一点。',pass:'密码不对，或没有填。',no_agent:'你的 Muse 还没有连上。',errands:'Muse 手上的话太多了，等它来过再说。',self:'这是你自己。',no_building:'现在没有对你开放建造。',guest:'访客只能看。',one_each:'你已经住在这里了，一人一个角色。',name_taken:'已经有人叫这个名字了。',not_yours:'那不是你的角色。',no_resident:'你还没有住进来。',hands:'有人正在改房子，等一下再动。',changed:'房子刚被别人改过，换成最新的样子。',asset:'这里没有这件东西。',no_floor:'房子至少要有一个房间。',empty:'先写点什么。'}
  const sorry=e=>notice(SAID[e.code]??'没有成功，请再试一次。',e.message)
  const act=async(action,args={})=>{
    try {return solo?solo.do(action,args):space?await inSpace(action,args):await ask('/do',{data:{action,args}})} catch(e) {sorry(e);return null}
  }

  // What the hand does on this page, in the words of the Space's own actions
  async function call(name,args) {
    const answer=await globalThis.dollhouseSpace[name](args)
    if (!answer?.ok) throw Object.assign(Error(answer?.message??'No answer'),{code:answer?.code})
    // Whoever changed it has it before them already
    if (name==='changeHouse') planRev=answer.plan_rev
    settle(answer)
    return answer
  }
  const STATE={read:'reading',play:'gaming'}
  let planRev=0,fetching
  async function inSpace(action,what_) {
    if (action==='house') {await call('changeHouse',{plan:JSON.parse(JSON.stringify(what_.plan)),base:planRev});return {ok:true}}
    if (!self()) return null
    const {what,to,text,...a}=what_
    const change={do:()=>a.thing!=null?{use:a.thing}:a.with!=null?{join:a.with}:{status:STATE[what]??what},go:()=>({position:a}),say:()=>({say:text}),status:()=>({note:text}),
      wave:()=>({gesture:{name:'wave',...(to?{to}:{})}}),emote:()=>({gesture:{name:what,...(to?{to}:{})}}),stop:()=>({stop:true}),leave:()=>({leave:true}),
      look:()=>({...(a.name?{name:a.name}:{}),...(a.kind?{animal:a.kind}:{}),...(a.colours?{coat:a.colours}:{})})}[action]?.()
    if (!change) return null
    await call('updateMyResident',change)
    const me=self()
    return me?{kind:me.kind,colours:me.colours}:{left:true}
  }
  function settle(answer) {
    // An older answer that arrives late changes nothing
    if (state && answer.rev<state.room.rev) return
    const me=answer.viewer.resident?.id??null
    news.house({room:{id:'space',name:answer.house,rev:answer.rev},me,now:answer.now,guest:answer.viewer.guest,mayMoveIn:answer.viewer.can_move_in,
      people:answer.residents.map(({animal,coat,note,...p})=>({...p,kind:animal,colours:coat,status:note,wanted:p.status})),
      said:answer.said,log:answer.log,errands:[],mail:[],muted:[],agent:null,build:answer.viewer.can_build,hands:answer.building_now})
    if (answer.plan_rev!==planRev) refetch()
  }

  async function refetch() {
    if (fetching) return
    fetching=true
    try {
      const h=await globalThis.dollhouseSpace.getHouse()
      if (h?.ok) {planRev=h.plan_rev;await plan(h.plan);if (arranging && JSON.stringify(ui.plan)===shownPlan) await take(h.plan)}
    } catch {} finally {fetching=false}
  }

  // ---- at the door: a name and an animal
  function chooser(value,change) {
    const box=el('div',null,'kinds')
    box.append(...KINDS.map(k=>{
      const b=button(label(k),()=>{for (const x of box.children) pressed(x,x===b);change(k)})
      b.type='button'
      pressed(b,k===value)
      return b
    }))
    return box
  }
  function palette(value,natural,input,change) {
    const grid=el('div',null,'colours')
    for (const part of PARTS) {
      if (!natural[part]) continue
      const l=el('label'),i=Object.assign(el('input'),{type:'color',value:value()[part]??natural[part]})
      i.oninput=()=>input(part,i.value)
      if (change) i.onchange=()=>change(part,i.value)
      l.append(i,el('span',t(...PARTNAMES[part])))
      grid.append(l)
    }
    return grid
  }
  // One animal large and in full detail, the others by name beside it
  function door({title,text,go,done,change,fresh}) {
    const d=el('dialog'),form=el('form'),me=change??(fresh?null:memory.get('me'))??{name:'',kind:KINDS.find(k=>!state?.people.some(p=>p.kind===k))??KINDS[0]},canvas=el('canvas'),side=el('div',null,'side'),paints=el('div')
    d.id='home-door'
    d.className='choose'
    canvas.tabIndex=0
    canvas.setAttribute('role','img')
    let colours=change?.colours??memory.get('colours.'+me.kind)??{},stand
    const show=()=>stand?.show(me.kind,colours).catch(sorry)
    const repaint=()=>{
      canvas.setAttribute('aria-label',label(me.kind))
      paints.replaceChildren(palette(()=>colours,kinds[me.kind].colours,(part,c)=>{colours={...colours,[part]:c};show()}),
        Object.assign(button(t('原来的颜色','Natural colours'),()=>{colours={};repaint()}),{type:'button',className:'plain'}))
      show()
    }
    const name=Object.assign(el('input'),{value:me.name,maxLength:LIMITS.name,required:true,autocomplete:'nickname',placeholder:t('你的名字','Your name')})
    name.setAttribute('aria-label',t('你的名字','Your name'))
    const send=primary(button(go))
    side.append(el('h2',title),...(text?[el('p',text)]:[]),...(change?[]:[name]),chooser(me.kind,k=>{me.kind=k;colours=memory.get('colours.'+k)??{};repaint()}),paints,send)
    form.append(canvas,side)
    form.onsubmit=async e=>{
      e.preventDefault()
      send.disabled=true
      me.name=name.value.trim()
      if (!change && !fresh) memory.set('me',{name:me.name,kind:me.kind})
      memory.set('colours.'+me.kind,Object.keys(colours).length?colours:null)
      try {await done({name:me.name,kind:me.kind,colours});d.close();d.remove()}
      catch(error) {sorry(error)}
      send.disabled=false
    }
    d.addEventListener('close',()=>stand?.drop())
    d.append(form)
    document.body.append(d)
    d.showModal()
    import('./view/portrait.js').then(({portrait})=>{if (d.open) {stand=portrait(canvas);show()}}).catch(sorry)
    repaint()
    return d
  }
  const outside=d=>{
    d.addEventListener('click',e=>{if (e.target===d) d.close()})
    d.addEventListener('close',()=>d.remove())
  }

  // Open it to friends: needs the server that keeps the house
  const served='together' in document.documentElement.dataset
  function openHouse() {
    const d=door({title:t('把这间房子开给朋友','Open this house to friends'),text:t('只有你允许的人进得来。','Only the people you allow can come in.'),go:t('开门','Open'),
      async done(person) {
        const open=pass=>ask('',{data:{plan:ui.plan,name:ui.plan.name,person,...(pass?{pass}:{})},to:''})
        // Whoever runs the site may ask for a password before a new house opens
        const made=await open(memory.get('pass')).catch(e=>{
          if (e.code!=='pass') throw e
          const pass=prompt(t('这个网站开新房子要密码','This site asks for a password to open a new house'))
          if (!pass) throw e
          return open(pass).then(made=>(memory.set('pass',pass),made))
        })
        memory.set('home.'+made.room,made.key)
        location.href='/?home='+made.room
      }})
    outside(d)
  }
  if (!id && served) {
    const b=button(t('一起住','Live together'),openHouse)
    b.id='live-together'
    $('#topbar .bar').append(b)
  }

  // ---- in the house
  if (id || space) document.body.classList.add('home')
  const names=el('div'),panel=el('div'),sheet=el('div',null,'sheet'),shut=button('',()=>openCard({is:'none'}))
  names.id='people-names'
  panel.id='home-panel'
  shut.className='shut'
  shut.append(Object.assign(document.createElementNS('http://www.w3.org/2000/svg','svg'),{innerHTML:'<path d="m5 5 14 14M19 5 5 19"/>'}))
  shut.firstChild.setAttribute('viewBox','0 0 24 24')
  shut.setAttribute('aria-label',t('关上','Close'))
  panel.append(shut,sheet)
  stage.append(names)

  const who=pid=>state?.people.find(p=>p.id===pid),self=()=>who(state?.me)
  const unread=pid=>state.mail.filter(m=>m.to===state.me && !m.read && (!pid || m.from===pid)).length
  const tag=(p)=>{
    const dot=el('span',null,'dot')
    dot.style.background=colour(p)
    return dot
  }

  const mates=p=>p.doing?state.people.filter(q=>q!==p && q.doing?.what===p.doing.what && q.doing.thing===p.doing.thing):[]
  // Names stay as written, the rest follows the page's script
  function life(p) {
    if (!p.doing) return ''
    const [zh,,en]=p.wanted==='tv'?['看电视','','watching television']:DOING[p.doing.what],own=s=>document.documentElement.lang==='zh-Hant'?hant(s):s,names=mates(p).map(q=>q.name)
    return names.length?t(own('和')+' '+names.join('、')+' '+own('一起'+zh),en+' with '+names.join(', ')):t(own(zh),en)
  }
  // Everything one can show with paws and face, folded away until wanted
  function emotes(to) {
    const all=el('details',null,'emotes'),box=el('div',null,'kinds')
    all.append(el('summary',t('表情与动作','Gestures')),box)
    all.open=!!draft.emotes
    all.ontoggle=()=>draft.emotes=all.open
    box.append(...Object.keys(EMOTES).map(what=>button(t(...SHOW[what]),()=>act('emote',{what,...(to?{to}:{})}))))
    return all
  }
  function openCard(next) {
    card=next
    panel.classList.toggle('open',next.is!=='none')
    view.lift(next.is!=='none' && ui.mobile.matches?.17:0)
    draw()
  }
  // What somebody wrote, as lines of a conversation
  function talk(lines) {
    const box=el('div',null,'talk')
    for (const {mine,name,text,small} of lines) {
      const row=el('p',null,mine?'mine':'')
      if (name && !mine) row.append(raw('b',name))
      row.append(raw('span',text))
      if (small) row.append(el('small',small))
      box.append(row)
    }
    return box
  }
  function writing(id,max,placeholder,go,send) {
    const form=el('form'),text=Object.assign(el('textarea'),{id,rows:2,maxLength:max,value:draft[id]??'',placeholder})
    text.setAttribute('aria-label',placeholder)
    text.oninput=()=>draft[id]=text.value
    text.onkeydown=e=>{if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {e.preventDefault();form.requestSubmit()}}
    form.className='write'
    form.append(text,primary(button(go)))
    form.onsubmit=async e=>{e.preventDefault();if (text.value.trim() && await send(text.value)) {delete draft[id];text.value='';draw()}}
    return form
  }
  const others=()=>state.people.filter(p=>p.id!==state.me)

  const cards={
    none:()=>[],
    // Everyone here, and how one gets in
    house() {
      const me=self(),out=[raw('h2',state.room.name)]
      for (const k of state.knocks??[]) {
        const row=el('div',null,'line')
        row.append(raw('span',k.name+' '+hud_.own(t('在敲门','is at the door'))),primary(button(t('同意','Let in'),()=>act('admit',{id:k.id}))),button(t('不要','No'),()=>act('refuse',{id:k.id})))
        out.push(row)
      }
      for (const p of [...(me?[me]:[]),...others()]) {
        const b=button('',()=>{focus(p.id);pick(p.id)}),text=el('span')
        b.className='person'
        text.append(raw('strong',p.name),raw('small',p.status||life(p)))
        if (!state.all && (p===me || p.host)) text.append(el('small',p===me?t('你','you'):t('主人','host')))
        b.append(tag(p),text)
        out.push(b)
      }
      if (solo) out.push(primary(button(t('多一位居民','One more resident'),newcomer)),...(served?[button(t('开给朋友一起住','Open it to friends'),openHouse)]:[]))
      else if (!space) {
        if (me.host) out.push(primary(button(t('邀请朋友','Invite a friend'),()=>openCard({is:'door'}))))
        out.push(button(t('我的 Muse','My Muse'),()=>openCard({is:'agent'})))
      }
      return out
    },
    events() {
      const list=(state.log??[]).map(e=>[e,hud_.told(e)]).filter(([,x])=>x).reverse(),box=el('ol',null,'timeline')
      box.append(...hud_.line(list.map(([e])=>e),true))
      return [el('h2',t('刚刚发生的事','What happened')),list.length?box:el('p',t('还没有什么事。','Nothing yet.'))]
    },
    // Aloud to everyone, or a letter to one
    notes() {
      const to=who(card.to),tabs=el('div',null,'tabs')
      if (!solo && !space) for (const p of [null,...others()]) {
        const b=p?raw('button',p.name):el('button',t('大家','Everyone')),n=p && unread(p.id)
        b.onclick=()=>openCard({is:'notes',to:p?.id})
        pressed(b,(to?.id??null)===(p?.id??null))
        if (n) b.append(el('span',n,'count'))
        tabs.append(b)
      }
      if (!to) {
        const said=(state.log??[]).filter(e=>e.kind==='said').slice(-20)
        return [el('h2',t('对大家说','Say to everyone')),...(solo || space?[]:[tabs]),...(said.length?[talk(said.map(e=>({mine:e.who===state.me && !state.all,name:e.name,text:e.text})))]:[]),
          writing('aloud',LIMITS.say,t('大家都听得到','Everyone hears this'),t('说','Say'),text=>act('say',{text}))]
      }
      const mail=state.mail.filter(m=>m.from===to.id || m.to===to.id),fresh=mail.filter(m=>m.to===state.me && !m.read).map(m=>m.id)
      if (fresh.length && !document.hidden) act('read',{ids:fresh})
      return [el('h2',t('留言','Message')),tabs,...(mail.length?[talk(mail.map(m=>({mine:m.from===state.me,text:m.text,small:m.by==='agent'?m.from===state.me?t('你的 Muse 写的','written by your Muse'):t('对方的 Muse 写的','written by their Muse'):''})))]:[]),
        writing('letter-'+to.id,LIMITS.message,t('只有对方看得到','Only they can read this'),t('传送','Send'),text=>act('message',{to:to.id,text}))]
    },
    me() {
      const me=self(),status=Object.assign(el('input'),{id:'my-status',maxLength:LIMITS.status,value:draft.status??me.status,placeholder:t('在做什么？','What are you up to?')})
      status.oninput=()=>draft.status=status.value
      status.setAttribute('aria-label',t('我的状态','My status'))
      const form=el('form',null,'line'),grid=el('div',null,'colours')
      form.append(status,button(t('写上','Set')))
      form.onsubmit=async e=>{e.preventDefault();if (await act('status',{text:status.value})) {delete draft.status;status.blur()}}
      // Seen at once here, told to the others when the hand lets go
      grid.append(...palette(()=>me.colours,kinds[me.kind].colours,(part,c)=>{me.colours={...me.colours,[part]:c};view.people.show(state.people,state.now+(Date.now()-state.got))},async(part,c)=>{
        const done=await act('look',{colours:{[part]:c}})
        if (done) memory.set('colours.'+done.kind,done.colours)
      }).children)
      return [raw('h2',me.name),...thinks(me),form,emotes(),grid,
        button(t('变回原来的颜色','Natural colours'),async()=>{if (await act('look',{colours:Object.fromEntries(PARTS.map(p=>[p,null]))})) memory.set('colours.'+me.kind,null)}),
        button(t('换角色','Change animal'),()=>outside(door({title:t('选一个角色','Choose your animal'),go:t('就是它','This one'),change:{name:me.name,kind:me.kind,colours:me.colours},
          done:({kind,colours})=>act('look',{kind,colours:{...Object.fromEntries(PARTS.map(p=>[p,null])),...colours}})}))),
        ...(solo?[button(t('请它搬走','Move out'),()=>{if (confirm(t('让 '+me.name+' 搬走？','Let '+me.name+' move out?'))) {focus(null);solo.remove(me.id);openCard({is:'none'});if (solo.empty) newcomer()}})]:space?[]:[button(t('我的 Muse','My Muse'),()=>openCard({is:'agent'}))]),
        ...(me.host || solo?[]:[button(t('离开这里','Leave'),async()=>{if (space) {if (confirm(t('让 '+me.name+' 搬走？','Let '+me.name+' move out?')) && await act('leave')) {focus(null);openCard({is:'none'})};return} if (confirm(t('离开后要重新受邀才能进来。','You will need a new invitation to come back.')) && await act('leave')) out()})])]
    },
    // Somebody else: do something with them, or have the Muse pass a word on
    person() {
      const p=who(card.id)
      if (!p) return cards.house()
      const about=()=>[raw('h2',p.name),...(life(p)?[raw('p',life(p))]:[]),...(p.status?[raw('p','「'+p.status+'」')]:[]),...thinks(p)]
      if (!self()) return about()
      const box=el('div',null,'kinds'),say=(text,go,main)=>{const b=button(text,go);if (main) b.className='primary wide';box.append(b)}
      if (p.doing && !mates(p).includes(self())) say(t('一起'+DOING[p.doing.what][0],'Join in'),()=>act('do',{with:p.id}),true)
      say(t('走过去','Walk over'),()=>act('go',{person:p.id}))
      if (!space) say(t('击掌','High five'),()=>act('five',{to:p.id}))
      say(t('挥手','Wave'),()=>act('wave',{to:p.id}))
      say(t('抱抱','Hug'),()=>act('emote',{what:'hug',to:p.id}))
      say(t('拍手','Clap'),()=>act('emote',{what:'clap',to:p.id}))
      if (space) return [...about(),box,emotes(p.id)]
      if (!solo) say(t('写留言','Message'),()=>openCard({is:'notes',to:p.id}))
      const mine=(state.errands??[]).filter(e=>e.to===p.id).slice(-3),muted=state.muted.includes(p.id)
      const errand=solo || state.agent?writing('errand-'+p.id,LIMITS.errand,t('要跟他说什么？Muse 会用自己的话转告','What should your Muse pass on, in its own words?'),solo?t('复制','Copy'):t('交给 Muse','Give to Muse'),async text=>{
        if (!solo) return act('errand',{to:p.id,text})
        const words=t('帮我转告 '+p.name+'：'+text,'Please tell '+p.name+': '+text)
        try {await navigator.clipboard.writeText(words);notice('已复制，贴给你的 Muse','Copied. Paste it to your Muse')} catch {notice('请手动选取复制','Select it and copy by hand')}
        return true
      }):button(t('先连接我的 Muse','Connect my Muse first'),()=>openCard({is:'agent'}))
      return [...about(),box,emotes(p.id),
        el('h3',t('请 Muse 传话','Let my Muse pass it on')),errand,
        ...(mine.length?[talk(mine.map(e=>({mine:true,text:e.text,small:e.done?t('传到了','Passed on')+(e.note?'：'+e.note:''):t('等 Muse 来拿','Waiting for your Muse')})))]:[]),
        ...(solo?[]:[button(muted?t('恢复接收','Unmute'):t('不收他的消息','Mute'),()=>act('mute',{who:p.id,on:!muted}))]),
        ...(self().host && !solo?[button(t('请他离开','Send out'),async()=>{if (confirm(t('请 '+p.name+' 离开？他和他的 Muse 都进不来了。','Send '+p.name+' out? Neither they nor their Muse can come back in.'))) {await act('remove',{who:p.id});openCard({is:'none'})}})]:[])]
    },
    door() {
      const form=el('form',null,'line'),name=Object.assign(el('input'),{id:'guest',maxLength:LIMITS.name,required:true,value:draft.guest??'',placeholder:t('要邀请谁？','Who is it for?')})
      name.setAttribute('aria-label',t('要邀请谁？','Who is it for?'))
      name.oninput=()=>draft.guest=name.value
      form.append(name,primary(button(t('产生链接','Make a link'))))
      form.onsubmit=async e=>{
        e.preventDefault()
        const made=await act('invite',{name:name.value})
        if (!made) return
        delete draft.guest
        invite={name:made.name,link:location.origin+'/?home='+id+'#invite='+made.invite}
        draw()
      }
      const waiting=state.invites.map(i=>{
        const row=el('div',null,'line')
        row.append(i.name?raw('span',i.name):el('span',t('没有写名字','No name')),button(t('收回','Take back'),()=>act('uninvite',{id:i.id})))
        return row
      })
      const open=state.room.door==='link',modes=el('div',null,'kinds')
      modes.style.gridTemplateColumns='1fr 1fr'
      modes.append(...[['invited',t('要我同意','Ask me first')],['link',t('有链接就能进','Anyone with the link')]].map(([mode,text])=>{
        const b=button(text,()=>act('door',{mode}))
        pressed(b,open===(mode==='link'))
        return b
      }))
      return [el('h2',t('邀请一个人','Invite one person')),form,
        ...(invite?[el('p',t('传给 '+invite.name+'。只能用一次，七天内有效。','Send this to '+invite.name+'. It works once, within seven days.')),el('div',invite.link,'secret'),copy(invite.link)]:[]),
        ...(waiting.length?[el('h3',t('还没用掉的邀请','Unused invitations')),...waiting]:[]),
        el('h3',t('没有邀请的人','People without an invitation')),modes,copy(location.origin+'/?home='+id,t('复制房子的链接','Copy the house link')),
        button(t('关掉这间房子','Close this house'),async()=>{
          if (!confirm(t('关掉之后，里面的人和消息都会删除，不能恢复。','Everyone and every message in it will be deleted for good.'))) return
          await ask('',{method:'DELETE'}).then(out,sorry)
        })]
    },
    agent() {
      const list=[el('h2',t('让我的 Muse 住进来','Let my Muse live here'))],a=state.agent
      if (secret) list.push(el('p',t('把网址告诉 Muse，它会给你一个安全页面。钥匙贴在那里，不要贴进聊天。钥匙只显示这一次。','Tell Muse the address. It gives you a secure page: paste the key there, never into a chat. The key is shown once.')),
        el('h3',t('网址','Address')),el('div',location.origin,'secret'),copy(location.origin),
        el('h3',t('钥匙','Key')),el('div',secret,'secret'),copy(secret),
        ...(['localhost','127.0.0.1'].includes(location.hostname)?[el('p',t('这是你电脑上的试用版，Muse App 连不到。放上网之后才可以。','This copy runs on your computer, where the Muse app cannot reach it. Put it online first.'))]:[]),
        primary(button(t('我收好了','I have saved it'),()=>{secret=null;draw()})))
      else if (a) list.push(el('p',a.seen?t('最近来过：','Last here: ')+new Date(a.seen).toLocaleString():t('还没来过。','Not here yet.')),
        button(a.paused?t('让它继续','Let it go on'):t('先暂停它','Pause it'),()=>act('pause',{on:!a.paused})),
        button(t('换一把钥匙','New key'),make),button(t('收回钥匙','Take the key back'),()=>ask('/agent',{method:'DELETE'}).catch(sorry)))
      else list.push(el('p',t('它可以替你走动、打招呼、收发消息、换自己的颜色和状态。它不能放人进来。','It can walk, greet, read and send messages, and change your colours and status. It cannot let anyone in.')),
        primary(button(t('产生钥匙','Make a key'),make)))
      return list
    }
  }
  async function make() {
    try {secret=(await ask('/agent')).key;draw()} catch(e) {sorry(e)}
  }
  function copy(text,name=t('复制','Copy')) {
    return button(name,async()=>{
      try {await navigator.clipboard.writeText(text);notice('已复制','Copied')} catch {notice('请手动选取复制','Select it and copy by hand')}
    })
  }
  function draw() {
    if (!state) return
    // Whoever is typing keeps the place in the text
    const at=document.activeElement,typing=sheet.contains(at) && at.id && {id:at.id,a:at.selectionStart,b:at.selectionEnd}
    if (at?.type==='color' && sheet.contains(at)) return
    sheet.replaceChildren(...cards[card.is]())
    const again=typing && document.getElementById(typing.id)
    if (again) {again.focus();again.setSelectionRange?.(typing.a,typing.b)}
    const talk=sheet.querySelector('.talk')
    if (talk) talk.scrollTop=talk.scrollHeight
    hud_.update(state)
  }

  // What goes through its head, as the bubble says it
  const clock=()=>Date.now()-state.got+state.now
  const thinks=p=>{const x=hud_.bubble(p,clock(),state.people);return x?[raw('p',x,'thinks')]:[]}
  const hud_=hud({ui,space,join:()=>joinSpace(),DOING,SHOW,life,act,open:next=>openCard(card.is===next.is && !next.to?{is:'none'}:next),focus,pick:pid=>pick(pid),unread,offers:()=>offers,face})
  // One in the middle of the picture. In a house of one's own that one also listens to the bar below.
  function focus(pid) {
    view.follow(pid)
    if (solo && pid) solo.be(pid)
    if (!pid) ui.run('look',{view:'dollhouse'})
    if (state) hud_.update(state)
  }

  // ---- names and lines over their heads
  const tags=new Map()
  function label3d() {
    const now=state?clock():0
    for (const [pid,b] of tags) if (!who(pid)) {b.remove();tags.delete(pid)}
    for (const p of state?.people??[]) {
      let b=tags.get(p.id)
      if (!b) {
        b=button('',()=>pick(p.id))
        b.dataset.raw=''
        b.append(el('q'),el('i'),el('b'))
        b.setAttribute('aria-label',p.name)
        tags.set(p.id,b)
        names.append(b)
      }
      const [q,i,n]=b.children,said=state.said.findLast(s=>s.who===p.id && now-s.at<9000),mind=said?'':hud_.bubble(p,now,state.people)??''
      b.className=p.id===state.me?'me':''
      n.textContent=p.name
      if (mind && i.textContent!==mind) i.textContent=mind
      i.classList.toggle('on',!!mind)
      q.textContent=said?.text??''
      q.hidden=!said
    }
  }
  const pick=pid=>openCard(pid===state.me?{is:'me'}:{is:'person',id:pid})
  view.people.after(all=>{
    const spots=[]
    for (const [pid,b] of tags) {
      const e=all.get(pid)
      if (!e?.at) continue
      const [x,y]=view.project([e.at[0],e.at[1]+({seat:.99,bed:.6}[e.kind3]??1.09),e.at[2]]),shown=e.root.visible && !e.away && x>-80 && x<canvas.clientWidth+80 && y>0 && y<canvas.clientHeight+60
      b.style.visibility=shown?'visible':'hidden'
      e.screen=shown && {x,y,foot:view.project(e.at)[1]}
      if (shown) spots.push({b,x,y,w:b.offsetWidth,h:[...b.children].reduce((n,c)=>n+(c.tagName==='I' && !c.classList.contains('on')?0:c.offsetHeight+3),0)})
    }
    // Two heads close together: the farther name moves up
    spots.sort((a,b)=>b.y-a.y).forEach((s,i)=>{
      for (const o of spots.slice(0,i)) if (Math.abs(o.x-s.x)<(o.w+s.w)/2 && s.y>o.y-o.h && s.y-s.h<o.y) s.y=o.y-o.h
      s.b.style.transform=`translate(${Math.round(s.x)}px,${Math.round(s.y)}px) translate(-50%,-100%)`
    })
    bodies=all
  })
  let bodies=new Map(),press
  canvas.addEventListener('pointerdown',e=>{if (ui.visiting && e.isPrimary && e.button===0) press={x:e.clientX,y:e.clientY,id:e.pointerId}})
  canvas.addEventListener('pointerup',e=>{
    const p=press
    press=null
    if (!living || view.walk.active || !p || p.id!==e.pointerId || Math.hypot(e.clientX-p.x,e.clientY-p.y)>6) return
    const {at,id:thing,use,who:hit}=under(e)
    if (hit) return pick(hit)
    if (card.is!=='none' && ui.mobile.matches) return openCard({is:'none'})
    if (space && !self()) return
    if (use) {
      point_(e,use)
      // Whoever puts a record on wants to hear it
      if (use.what==='music') hear(true)
    }
    if (thing) act('do',{thing})
    else if (at?.meta.kind==='floor') act('go',{at:at.at.toArray()})
  })
  // What is there under the hand, and what the animal would do with it
  function under(e) {
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,at=view.point(e),near=at?view.distance(at.at.toArray()):Infinity
    // An animal, unless something stands before it
    const who=[...bodies].filter(([,b])=>b.screen && y>b.screen.y && y<b.screen.foot+8 && Math.abs(x-b.screen.x)<Math.max(16,(b.screen.foot-b.screen.y)*.34) && near>view.distance([b.at[0],b.at[1]+.5,b.at[2]])-.24)
      .sort((a,b)=>b[1].screen.foot-a[1].screen.foot)[0]?.[0]
    if (who) return {at,who}
    const id=at?.id??(at && at.meta.kind!=='floor'?ways?.opening(at.at.toArray()):undefined)
    return {at,id,use:id?ways?.uses(id):undefined}
  }
  // A word beside the pointer: read, make coffee, look out. After a tap it stays for a moment.
  const hint=el('div',null,'use')
  let hiding,looked=0,sure=0
  function point_(e,use) {
    clearTimeout(hiding)
    const r=canvas.getBoundingClientRect(),[zh,en,ing]=DOING[use.what]
    hint.textContent=t(zh,en||ing)
    hint.style.transform=`translate(${Math.round(Math.max(44,Math.min(r.width-44,e.clientX-r.left)))}px,${Math.round(Math.max(40,e.clientY-r.top-16))}px) translate(-50%,-100%)`
    names.append(hint)
    hint.classList.add('on')
    if (e.type!=='pointermove') {sure=performance.now()+1300;hiding=setTimeout(unpoint,1300)}
  }
  function unpoint() {
    hint.classList.remove('on')
    canvas.style.cursor=''
  }
  canvas.addEventListener('pointermove',e=>{
    // A ray through the whole house is not for every pixel
    if (!living || e.pointerType==='touch' || e.buttons || view.walk.active || space && !self()) return
    const now=performance.now()
    if (now<sure || now-looked<70) return
    looked=now
    const {use}=under(e)
    if (!use) return unpoint()
    point_(e,use)
    canvas.style.cursor='pointer'
  })
  canvas.addEventListener('pointerleave',()=>{if (performance.now()>sure) unpoint()})
  // ---- what plays in the house can be heard
  const tune=tunes(),sound=button('',()=>hear(!heard))
  let heard=false
  sound.className='round sound'
  sound.hidden=true
  function hear(on) {
    heard=on
    sound.replaceChildren(icon(on?'tune':'hush'))
    sound.title=on?t('关掉音乐','Turn the music off'):t('听听看','Listen')
    sound.setAttribute('aria-label',sound.title)
    pressed(sound,on)
    listen()
  }
  function listen() {
    const now=state?clock():0,p=living && state?.people.find(p=>['music','dance'].includes(p.doing?.what) && !String(p.doing.thing).startsWith('room:') && now>arrives(p)+(p.doing.what==='music'?2200:0))
    const asset=(p && ui.plan.items.find(i=>i.id===p.doing.thing)?.asset)??''
    sound.hidden=!p
    tune.play(p && heard && !/piano/.test(asset)?/turntable|record/.test(asset)?'record':'radio':null)
  }
  setInterval(()=>{if (state) listen()},700)
  hud_.root.querySelector('.corner').append(sound)
  hear(false)

  // ---- the host arranges, the others see it at once
  let saving,timer
  const modes=el('div',null,'bar'),live=button('',()=>mode(true)),build=button('',()=>mode(false))
  modes.id='mode'
  modes.setAttribute('role','group')
  live.append(el('span',t('生活','Live')))
  build.append(el('span',t('建造','Build')))
  const eye=button('',()=>walls(!seeWalls)),divider=el('span',null,'cut')
  eye.append(icon('eye'))
  eye.className='eye'
  eye.title=t('看见墙壁','Show the walls')
  eye.setAttribute('aria-label',eye.title)
  modes.append(live,build,divider,eye)
  // The eye open: the walls are there, all but the outer ones between the eye and the rooms
  let seeWalls=!!memory.get('walls')
  function walls(on) {
    seeWalls=on
    memory.set('walls',on)
    pressed(eye,on)
    const how=on?'open':living?'lines':'cut'
    view.wallMode(how)
    for (const b of ui.all('[data-walls]')) pressed(b,b.dataset.walls===how)
  }
  for (const b of ui.all('[data-walls]')) b.addEventListener('click',()=>{seeWalls=false;memory.set('walls',false);pressed(eye,false)})
  // Whether this person may build here. In a shared house the host or the host's Muse decides.
  let open=true
  function building(on) {
    open=on
    live.hidden=build.hidden=divider.hidden=!on
    if (!on && !living && (id || solo || space)) {if (id || space) notice('建造已经关上','Building was closed');mode(true)}
  }
  // Living: walls are lines on the floor and the day outside is the day in here. Building: the whole workshop.
  function mode(on) {
    if (!on && !open) return
    if (on && !id && !solo && !space) return moveIn()
    living=on
    ui.visiting=on
    editor.cancel()
    arranging=!on && !!(id || space)
    document.body.classList.toggle('living',on)
    document.body.classList.toggle('arranging',arranging)
    document.body.classList.toggle('closed',on || ui.mobile.matches)
    pressed(live,on)
    pressed(build,!on)
    walls(seeWalls)
    clearInterval(timer)
    if (on) {
      if (view.shot.view!=='dollhouse') ui.run('look',{view:'dollhouse'})
      stage.append(names,panel)
      hud_.on()
      if (solo) {solo.plan(ui.plan);settled();solo.start()} else send()
      if (state) {label3d();draw()}
    } else {
      view.follow(null)
      openCard({is:'none'})
      hud_.off()
      names.remove()
      solo?.stop()
      view.people.show([],Date.now())
      view.hour(null)
      if (id || solo || space) ui.run('look',{view:'dollhouse'})
      if (arranging) {timer=setInterval(send,1200);if (state) view.people.show(state.people,state.now)}
    }
    dispatchEvent(new Event('resize'))
  }
  // Where one can do what in this house
  function settled() {
    ways=undefined
    try {ways=solo?solo.ways():map(ui.plan,{items:[...ui.assets.values()]});offers=new Set(ways.activities.map(x=>x.what))} catch {offers=new Set(CHOICES)}
  }
  function joinSpace() {
    outside(door({title:t('住进来','Move in'),text:t('一人一个角色。只有你能控制它。','One resident each. Only you can move yours.'),go:t('搬进来','Move in'),change:null,fresh:true,
      async done({name,kind,colours}) {
        await call('addMyResident',{name,animal:kind,coat:colours})
        focus(state.me)
        openCard({is:'none'})
      }}))
  }
  // Ask the server again and again: a Space has no line that stays open
  async function live_() {
    open=false
    live.hidden=build.hidden=divider.hidden=true
    shownPlan=JSON.stringify(ui.plan)
    theirs=ui.plan
    stage.append(modes)
    mode(true)
    for (let n=0;!globalThis.dollhouseSpace && n<60;n++) await new Promise(r=>setTimeout(r,200))
    if (!globalThis.dollhouseSpace) return wait(t('连不上这间房子','This house cannot be reached'),t('关掉再打开一次。如果还是这样，请告诉做这间房子的人。','Close it and open it again. If it stays like this, tell whoever made this house.'))
    settled()
    for (let missed=0;;) {
      // Once in any case: a page may be opened behind another
      if (!document.hidden || !state) try {await call('getResidents',{});missed=0} catch {if (++missed===3) notice('重新连线中…','Reconnecting…')}
      await new Promise(r=>setTimeout(r,Math.min(15000,1500*2**Math.min(4,missed))))
    }
  }
  // A house of one's own: whoever moves in stays, in this browser
  function moveIn(those) {
    if (!ui.plan.rooms.length) return notice('先盖一个房间','Build a room first')
    solo=alone({plan:ui.plan,items:{items:[...ui.assets.values()]},saved:memory.get('residents')??those??[],keep:list=>memory.set('residents',list),tell:next=>news.house(next)})
    settled()
    if (!solo.empty) return mode(true)
    newcomer(true)
  }
  function newcomer(first) {
    const d=door({title:first===true?t('谁住在这里？','Who lives here?'):t('多一位居民','One more resident'),go:t('搬进来','Move in'),change:null,fresh:true,
      async done(person) {
        const p=solo.add(person)
        if (!living) mode(true)
        focus(p.id)
        openCard({is:'none'})
      }})
    d.addEventListener('close',()=>{if (solo?.empty) solo=null})
    outside(d)
  }
  async function send() {
    const text=JSON.stringify(ui.plan)
    if (saving || text===shownPlan) return
    saving=true
    if (await act('house',{plan:ui.plan})) shownPlan=text
    // Not taken: back to the house as everybody sees it
    else if (theirs) await take(theirs)
    saving=false
  }

  let theirs
  async function take(next) {
    await ui.run('set',next)
    shownPlan=JSON.stringify(ui.plan)
  }
  async function plan(next) {
    theirs=next
    if (arranging) return
    await ui.run('set',next)
    if (living) hud_.light()
    shownPlan=JSON.stringify(ui.plan)
    settled()
    draw()
  }
  let taken
  const news={
    plan,
    house(next) {
      const before=state?unread():0,first=!state
      state={...next,got:Date.now()}
      if (first && id) {stage.append(modes);mode(true)}
      if ((id || space) && open!==state.build) building(state.build)
      // Somebody else is at it while this one looks on in building mode
      if (arranging && theirs && state.hands && state.hands!==state.me && JSON.stringify(ui.plan)===shownPlan && taken!==theirs) take(taken=theirs)
      if (id && !arranging) document.title=(unread()?'('+unread()+') ':'')+state.room.name
      if (unread()>before && !state.all) {
        const m=state.mail.findLast(m=>m.to===state.me)
        if (!(card.is==='notes' && card.to===m.from)) notice(m.fromName+' 传来消息',m.fromName+' sent a message')
      }
      if (card.is==='me' && !self()) {card={is:'none'};panel.classList.remove('open');view.lift(0)}
      if (solo && !living) return
      label3d()
      view.people.show(state.people,state.now)
      draw()
    },
    waiting() {wait(t('已经敲门了','You have knocked'),t('等主人开门。这一页可以先开着。','Waiting for the host to open. You can leave this page open.'))},
    out() {out(true)}
  }
  let waitbox
  function wait(title,text) {
    if (waitbox) return
    waitbox=el('dialog')
    waitbox.id='home-door'
    waitbox.append(el('h2',title),el('p',text))
    waitbox.addEventListener('cancel',e=>e.preventDefault())
    document.body.append(waitbox)
    waitbox.showModal()
  }
  function out(told) {
    memory.set('home.'+id,null)
    stream?.abort()
    if (!told) return location.assign('/')
    waitbox?.remove()
    waitbox=null
    wait(t('门关上了','The door is closed'),t('主人没有让你进来，或已经请你离开。','The host did not let you in, or has asked you to leave.'))
  }
  // fetch and not EventSource: the key belongs in a header, never in an address
  async function listen() {
    stream?.abort()
    const mine=stream=new AbortController()
    for (let tries=0;!mine.signal.aborted;tries++) {
      try {
        const r=await fetch('/api/rooms/'+id+'/events',{headers:{authorization:'Bearer '+key},signal:mine.signal})
        if (r.status===401) return out(true)
        if (r.status===404) {memory.set('home.'+id,null);return wait(t('这间房子不在了','This house is gone'),t('主人可能已经关掉它。','The host may have closed it.'))}
        if (!r.ok) throw Error(r.status)
        const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
        let text=''
        for (;;) {
          const {value,done}=await reader.read()
          if (done) break
          text+=value
          let end
          while ((end=text.indexOf('\n\n'))>=0) {
            const block=text.slice(0,end),m=/^event: (\w+)\ndata: (.*)$/s.exec(block)
            text=text.slice(end+2)
            if (!m) continue
            tries=0
            if (m[1]!=='waiting' && waitbox) {waitbox.remove();waitbox=null}
            await news[m[1]]?.(JSON.parse(m[2]))
          }
        }
      } catch(e) {
        if (mine.signal.aborted) return
        if (tries===1) notice('重新连线中…','Reconnecting…')
      }
      await new Promise(r=>setTimeout(r,Math.min(15000,700*2**tries)))
    }
  }
  // Out of sight, nobody needs the line
  let hidden
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(hidden)
    if (document.hidden) hidden=setTimeout(()=>{stream?.abort();stream=null},120000)
    else if (key && !stream) listen()
  })
  setInterval(()=>state && living && !document.hidden && label3d(),1000)
  $('#language').addEventListener('click',()=>{if (state && living) draw()})
  if (space) {live_();return}
  if (!id) {
    stage.append(modes)
    mode(false)
    // For whoever builds a page around the house, an agent for instance
    if (window.house) window.house.life={
      open(those) {if (!living) solo?mode(true):moveIn(those)},
      close() {if (living) mode(false)},
      // false: no building mode for whoever looks on
      building,
      walls,
      add(person) {if (!solo) moveIn([person]);else solo.add(person)},
      do:(who,action,args)=>solo?.do(action,args,state.people.find(p=>p.id===who || p.name===who)?.id??who),
      focus:who=>focus(who && (state.people.find(p=>p.id===who || p.name===who)?.id??null)),
      get state() {return state && {people:state.people.map(({id,name,kind,status,mode,doing,level})=>({id,name,kind,status,mode,doing:doing?.what,level})),log:state.log}}
    }
    // A house that was given its residents opens with them at home
    const {residents,building:may}=served?{}:await own('plans/houses.json').catch(()=>({}))
    if (residents?.length && ui.plan.rooms.length) moveIn(residents)
    if (may===false) building(false)
    return
  }

  const token=/(?:^#|&)invite=([\w-]{43})/.exec(location.hash)?.[1]
  if (location.hash) history.replaceState(null,'',location.pathname+location.search)
  key=memory.get('home.'+id)
  if (key) listen()
  else {
    const d=door({title:t('进来坐','Come in'),text:token?'':t('你没有邀请，主人同意后才进得去。','You have no invitation, so the host decides.'),go:token?t('进去','Enter'):t('敲门','Knock'),
      async done(person) {
        const joined=await ask('/join',{data:{person,...(token?{invite:token}:{})}})
        key=joined.key
        memory.set('home.'+id,key)
        listen()
      }})
    d.addEventListener('cancel',e=>e.preventDefault())
  }
}
