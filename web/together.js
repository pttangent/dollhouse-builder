import {CHOICES,EMOTES,KINDS,LIMITS,PARTS,map} from './core/people.js'
import {hant} from './core/hant.js'
import {looks} from './view/people.js'

const NAMES={golden:['黄金猎犬','Golden retriever'],collie:['边境牧羊犬','Border collie'],shiba:['柴犬','Shiba'],husky:['哈士奇','Husky'],
  blackcat:['黑猫','Black cat'],orangecat:['橘猫','Orange cat'],greycat:['灰白猫','Grey cat'],peachcat:['奶桃猫','Peach cat']}
const PARTNAMES={coat:['毛色','Coat'],pale:['浅色','Pale'],marks:['花纹','Marks'],eyes:['眼睛','Eyes']}
const DOING={auto:['自己找事做','Whatever it likes'],read:['看书','Read','reading'],work:['工作','Work','working'],play:['打电动','Play a game','playing a game'],bath:['洗澡','Wash','washing'],
  exercise:['运动','Exercise','exercising'],sleep:['睡觉','Sleep','sleeping'],out:['外出','Go out','out'],rest:['坐着休息','','resting'],eat:['喝茶','','having tea'],cook:['做饭','','cooking'],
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
  document.head.append(Object.assign(el('link'),{rel:'stylesheet',href:new URL('together.css',import.meta.url).href}))
  const kinds=await looks()
  const url=new URL(location.href),id=url.searchParams.get('home')
  let key,state,stream,card={is:'people'},arranging=false,secret,invite,draft={},shownPlan,offers=new Set(CHOICES)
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
    key:'你已经不在这间房子里了。',no_house:'找不到这间房子，请检查链接。',name:'请写一个名字。',busy:'门口等的人太多了，晚点再来。',too_long:'太长了，请写短一点。',pass:'密码不对，或没有填。'}
  const sorry=e=>notice(SAID[e.code]??'没有成功，请再试一次。',e.message)
  const act=(action,args={})=>ask('/do',{data:{action,args}}).catch(e=>{sorry(e);return null})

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
  function door({title,text,go,done,change}) {
    const d=el('dialog'),form=el('form'),me=change??memory.get('me')??{name:'',kind:KINDS.find(k=>!kinds[k].repaint)??KINDS[0]},canvas=el('canvas'),side=el('div',null,'side'),paints=el('div')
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
      if (!change) memory.set('me',{name:me.name,kind:me.kind})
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

  // ---- not in a house yet
  if (!id) {
    const b=button(t('一起住','Live together'),()=>{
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
    })
    b.id='live-together'
    $('#topbar .bar').append(b)
    return
  }

  // ---- in the house
  ui.visiting=true
  editor.cancel()
  document.body.classList.add('home','closed')
  const names=el('div'),panel=el('div'),sheet=el('div',null,'sheet'),say=el('form',null,'bar'),grip=button('',()=>panel.classList.toggle('open'))
  names.id='people-names'
  panel.id='home-panel'
  say.id='say'
  grip.className='grip primary'
  panel.append(grip,sheet)
  const line=Object.assign(el('input'),{maxLength:LIMITS.say,placeholder:t('对大家说…','Say to everyone…')})
  line.setAttribute('aria-label',t('对大家说','Say to everyone'))
  say.append(line,button(t('说','Say')))
  say.onsubmit=async e=>{e.preventDefault();const text=line.value.trim();if (text && await act('say',{text})) line.value=''}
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
    const [zh,,en]=DOING[p.doing.what],own=s=>document.documentElement.lang==='zh-Hant'?hant(s):s,names=mates(p).map(q=>q.name)
    return names.length?t(own('和')+' '+names.join('、')+' '+own('一起'+zh),en+' with '+names.join(', ')):t(own(zh),en)
  }
  const busyWith=what=>state.people.filter(p=>p.id!==state.me && p.doing?.what===what).map(p=>p.name)
  function doings() {
    const box=el('div',null,'kinds'),me=self()
    box.append(...CHOICES.map(what=>{
      const b=button('',()=>act('do',{what})),who=what==='auto'?[]:busyWith(what)
      b.className='doing'
      b.disabled=what!=='auto' && !offers.has(what)
      if (b.disabled) b.title=t('这间房子没有可以做这件事的地方','This house has no place for that')
      if (what==='auto' && me.mode==='auto' && me.doing) b.classList.add('busy')
      b.append(el('span',t(DOING[what][0],DOING[what][1])),...(who.length?[raw('small',who.join('、'))]:b.classList.contains('busy')?[el('small',t(DOING[me.doing.what][0],DOING[me.doing.what][2]))]:[]))
      pressed(b,me.mode===what)
      return b
    }))
    return box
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
    if (next.is!=='people') panel.classList.add('open')
    draw()
  }
  const back=()=>button('‹ '+t('大家','Everyone'),()=>openCard({is:'people'}))

  const cards={
    people() {
      const me=self(),out=[raw('h2',state.room.name)]
      if (state.knocks?.length) {
        out.push(el('h3',t('有人敲门','At the door')))
        for (const k of state.knocks) {
          const row=el('div',null,'line')
          row.append(raw('span',k.name),primary(button(t('同意','Let in'),()=>act('admit',{id:k.id}))),button(t('不要','No'),()=>act('refuse',{id:k.id})))
          out.push(row)
        }
      }
      for (const p of [me,...state.people.filter(p=>p!==me)]) {
        const b=button('',()=>openCard(p===me?{is:'me'}:{is:'person',id:p.id})),text=el('span'),n=p!==me && unread(p.id)
        b.className='person'
        text.append(raw('strong',p.name),...(life(p)?[raw('small',life(p))]:[]),...(p.status?[raw('small',p.status)]:[]))
        if (p===me || p.host) text.append(el('small',p===me?t('你','you'):t('主人','host')))
        b.append(tag(p),text,...(n?[el('span',n,'count')]:[]))
        out.push(b)
      }
      out.push(el('h3',t('让它做什么？','What should it do?')),doings(),el('p',t('也可以直接点家具。','Or tap a piece of furniture.')),emotes())
      if (me.host) out.push(button(t('邀请与门','Invite and door'),()=>openCard({is:'door'})),
        button(arranging?t('布置好了','Done arranging'):t('布置房子','Arrange the house'),arrange))
      out.push(button(t('我的 Muse','My Muse'),()=>openCard({is:'agent'})))
      return out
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
      return [back(),raw('h2',me.name),form,grid,
        button(t('变回原来的颜色','Natural colours'),async()=>{if (await act('look',{colours:Object.fromEntries(PARTS.map(p=>[p,null]))})) memory.set('colours.'+me.kind,null)}),
        button(t('换角色','Change animal'),()=>outside(door({title:t('选一个角色','Choose your animal'),go:t('就是它','This one'),change:{name:me.name,kind:me.kind,colours:me.colours},
          done:({kind,colours})=>ask('/do',{data:{action:'look',args:{kind,colours:{...Object.fromEntries(PARTS.map(p=>[p,null])),...colours}}}})}))),
        button(t('挥手','Wave'),()=>act('wave')),
        ...(me.host?[]:[button(t('离开这里','Leave'),async()=>{if (confirm(t('离开后要重新受邀才能进来。','You will need a new invitation to come back.')) && await act('leave')) out()})])]
    },
    person() {
      const p=who(card.id)
      if (!p) return cards.people()
      const mail=state.mail.filter(m=>m.from===p.id || m.to===p.id),talk=el('div',null,'talk')
      for (const m of mail) {
        const row=el('p',null,m.from===state.me?'mine':'')
        row.append(raw('span',m.text))
        if (m.by==='agent') row.append(el('small',m.from===state.me?t('你的 Muse 写的','written by your Muse'):t('对方的 Muse 写的','written by their Muse')))
        talk.append(row)
      }
      const fresh=mail.filter(m=>m.to===state.me && !m.read).map(m=>m.id)
      if (fresh.length && !document.hidden && (panel.classList.contains('open') || !ui.mobile.matches)) act('read',{ids:fresh})
      const form=el('form'),text=Object.assign(el('textarea'),{id:'letter',rows:2,maxLength:LIMITS.message,value:draft[p.id]??'',placeholder:t('只有对方看得到','Only they can read this')})
      text.setAttribute('aria-label',t('给','To')+' '+p.name)
      text.oninput=()=>draft[p.id]=text.value
      text.onkeydown=e=>{if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {e.preventDefault();form.requestSubmit()}}
      const row=el('div',null,'line'),muted=state.muted.includes(p.id)
      form.append(text,primary(button(t('传送','Send'))))
      form.onsubmit=async e=>{e.preventDefault();if (text.value.trim() && await act('message',{to:p.id,text:text.value})) {delete draft[p.id];draw()}}
      row.append(button(t('走过去','Walk over'),()=>act('go',{person:p.id})),button(t('击掌','High five'),()=>act('five',{to:p.id})),button(t('挥手','Wave'),()=>act('wave',{to:p.id})),
        button(muted?t('恢复接收','Unmute'):t('不收他的消息','Mute'),()=>act('mute',{who:p.id,on:!muted})))
      const show=emotes(p.id)
      return [back(),raw('h2',p.name),...(life(p)?[raw('p',life(p))]:[]),...(p.status?[raw('p',p.status)]:[]),
        ...(p.doing && !mates(p).includes(self())?[primary(button(t('一起'+DOING[p.doing.what][0],'Join in'),()=>act('do',{with:p.id})))]:[]),...(mail.length?[talk]:[]),form,row,show,
        ...(self().host?[button(t('请他离开','Send out'),async()=>{if (confirm(t('请 '+p.name+' 离开？他和他的 Muse 都进不来了。','Send '+p.name+' out? Neither they nor their Muse can come back in.'))) {await act('remove',{who:p.id});openCard({is:'people'})}})]:[])]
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
      return [back(),el('h2',t('邀请一个人','Invite one person')),form,
        ...(invite?[el('p',t('传给 '+invite.name+'。只能用一次，七天内有效。','Send this to '+invite.name+'. It works once, within seven days.')),el('div',invite.link,'secret'),copy(invite.link)]:[]),
        ...(waiting.length?[el('h3',t('还没用掉的邀请','Unused invitations')),...waiting]:[]),
        el('h3',t('没有邀请的人','People without an invitation')),modes,copy(location.origin+'/?home='+id,t('复制房子的链接','Copy the house link')),
        button(t('关掉这间房子','Close this house'),async()=>{
          if (!confirm(t('关掉之后，里面的人和消息都会删除，不能恢复。','Everyone and every message in it will be deleted for good.'))) return
          await ask('',{method:'DELETE'}).then(out,sorry)
        })]
    },
    agent() {
      const list=[back(),el('h2',t('让我的 Muse 住进来','Let my Muse live here'))],a=state.agent
      if (secret) list.push(el('p',t('在 Muse App：设置 → 自定连接器。钥匙只显示这一次，请贴在密钥栏，不要贴进聊天。','In the Muse app: Settings → Custom connector. This key is shown once. Paste it into the key field, never into a chat.')),
        el('h3',t('网址','Address')),el('div',location.origin+'/mcp','secret'),copy(location.origin+'/mcp'),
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
    const n=unread()+(state.knocks?.length??0)
    grip.textContent=t('大家','Everyone')+' '+state.people.length+(n?' · '+t(n+' 则新的',n+' new'):'')
  }

  // ---- names and lines over their heads
  const tags=new Map()
  function label3d() {
    const now=Date.now()
    for (const [pid,b] of tags) if (!who(pid)) {b.remove();tags.delete(pid)}
    for (const p of state?.people??[]) {
      let b=tags.get(p.id)
      if (!b) {
        b=button('',()=>pick(p.id))
        b.dataset.raw=''
        b.append(el('q'),el('i'),el('b'))
        tags.set(p.id,b)
        names.append(b)
      }
      const [q,i,n]=b.children,said=state.said.findLast(s=>s.who===p.id && now-state.got+state.now-s.at<9000)
      b.className=p.id===state.me?'me':''
      n.textContent=p.name
      i.textContent=[life(p),p.status].filter(Boolean).join(' · ')
      i.hidden=!i.textContent || !!said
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
      if (shown) spots.push({b,x,y,w:b.offsetWidth,h:[...b.children].reduce((n,c)=>n+c.offsetHeight+3,0)})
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
    if (!ui.visiting || view.walk.active || !p || p.id!==e.pointerId || Math.hypot(e.clientX-p.x,e.clientY-p.y)>6) return
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
    const hit=[...bodies].filter(([,b])=>b.screen && y>b.screen.y && y<b.screen.foot+8 && Math.abs(x-b.screen.x)<Math.max(16,(b.screen.foot-b.screen.y)*.34))
      .sort((a,b)=>b[1].screen.foot-a[1].screen.foot)[0]
    if (hit) return pick(hit[0])
    const at=view.point(e)
    if (at?.id) act('do',{thing:at.id})
    else if (at?.meta.kind==='floor') act('go',{at:at.at.toArray()})
  })

  // ---- the host arranges, the others see it at once
  let saving,timer
  function arrange() {
    arranging=!arranging
    ui.visiting=!arranging
    if (!arranging) editor.cancel()
    document.body.classList.toggle('arranging',arranging)
    document.body.classList.toggle('closed',!arranging)
    clearInterval(timer)
    if (arranging) timer=setInterval(send,1200)
    else send()
    openCard({is:'people'})
  }
  async function send() {
    const text=JSON.stringify(ui.plan)
    if (saving || text===shownPlan) return
    saving=true
    if (await act('house',{plan:ui.plan})) shownPlan=text
    saving=false
  }

  async function plan(next) {
    if (arranging) return
    await ui.run('set',next)
    shownPlan=JSON.stringify(ui.plan)
    try {offers=new Set(map(ui.plan,{items:[...ui.assets.values()]}).activities.map(x=>x.what))} catch {offers=new Set(CHOICES)}
    draw()
  }
  const news={
    plan,
    house(next) {
      const before=state?unread():0
      state={...next,got:Date.now()}
      if (!panel.isConnected) {stage.before(panel);stage.append(say)}
      if (!arranging) document.title=(unread()?'('+unread()+') ':'')+state.room.name
      if (unread()>before) {
        const m=state.mail.findLast(m=>m.to===state.me)
        if (!(card.is==='person' && card.id===m.from)) notice(m.fromName+' 传来消息',m.fromName+' sent a message')
      }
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
  setInterval(()=>state && !document.hidden && label3d(),1000)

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
