import {readJSON} from '../data.js'
import {preview} from '../ui/proposal.js'

const fields={
  id:'string',name:'string',use:'string',room:'string',level:'string',kind:'string',asset:'string',
  edge:'integer',width:'number',height:'number',sill:'number',yaw:'number',from:'string',to:'string',
  floor:'string',wall:'string',ceiling:'string',hour:'number',turn:'number',item:'string',dim:'number',
  warm:'number',as:'string',finish:'string',pitch:'number',overhang:'number',against:'integer',
  around:'string',count:'integer',gap:'number'
}
const point={type:'array',items:{type:'number'}}
const shapes={
  room:['poly','id name use level floor wall ceiling'],opening:['room edge at','id kind width height sill to'],
  stairs:['at from to','id yaw width'],add:['asset','id room at yaw on'],move:['id','room at yaw on'],
  remove:['id'],finish:['id','floor wall ceiling'],light:['','hour turn room item dim warm'],
  switch:['id on'],render:['as','room item'],roof:['','kind pitch overhang finish'],
  run:['room against assets','gap'],around:['around asset','count gap'],set:['plan']
}

function tool(name,[needed,optional='']){
  const required=needed.split(' ').filter(Boolean)
  const properties={poly:{type:'array',items:point},plan:{type:'object'},
    at:name==='opening'?{type:'number'}:point,on:{type:name==='switch'?'boolean':'string'},
    assets:{type:'array',items:{type:'string'}}}
  const keys=required.concat(optional.split(' ').filter(Boolean))
  return {type:'function',function:{name,description:'Propose a house edit: '+name,
    parameters:{type:'object',required,additionalProperties:false,
      properties:Object.fromEntries(keys.map(k=>[k,properties[k]??{type:fields[k]}]))}}}
}

const tools=Object.entries(shapes).map(([name,shape])=>tool(name,shape))
const settingsKey='house.ask.endpoint'

export function endpointAddress(value,page){
  const url=new URL(value),here=new URL(page)
  const local=host=>['localhost','[::1]','0.0.0.0'].includes(host)||/^127\.\d+\.\d+\.\d+$/.test(host)
  if(url.username||url.password||url.search||url.hash||url.origin===here.origin||
    (local(here.hostname)&&local(url.hostname)&&url.port===here.port)||
    !(url.protocol==='https:'||url.protocol==='http:'&&local(url.hostname))) throw Error()
  return url.href
}

// The credential is bound to the saved URL and is never part of a house request.
export function connection(page,storage){
  let current
  function forget(){
    current=undefined
    try{storage().removeItem(settingsKey)}catch{}
  }
  function config({address,model,key=''},remember){
    const url=endpointAddress(address,page)
    if(!model.trim()||/[\r\n]/.test(key)) throw Error()
    return {address:url,model:model.trim(),key:key.trim(),remember}
  }
  function save(input,remember=false){
    const next=config(input,remember)
    if(!next.key&&current?.address===next.address) next.key=current.key
    if(remember) storage().setItem(settingsKey,JSON.stringify(next))
    else if(current?.remember) storage().removeItem(settingsKey)
    current=next
  }
  try{
    const saved=JSON.parse(storage().getItem(settingsKey))
    if(saved?.remember) current=config(saved,true)
  }catch{}
  return {
    save,forget,
    get info(){
      if(!current) return
      const {address,model,remember}=current
      return {address,model,remember}
    },
    async send(request,signal){
      const {address,model,key}=current
      const headers={'Content-Type':'application/json'}
      if(key) headers.Authorization='Bearer '+key
      const messages=[
        {role:'system',content:'Reply in the person’s language. Suggest changes only with tools. Use metres, room corners [east,south], item positions [east,up,south], yaw in degrees. Ask for missing ids. Use set only for a whole plan.'},
        {role:'user',content:JSON.stringify(request)}
      ]
      const options={method:'POST',headers,body:JSON.stringify({model,messages,tools}),signal,
        redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}
      const response=await fetch(address,options)
      if(!response.ok) throw Error()
      let message
      try{message=(await readJSON(response,2*1024**2)).choices[0].message}
      catch{throw Error('Invalid reply')}
      const {content,tool_calls}=message
      const commands=(tool_calls??[]).map(call=>{
        const {name,arguments:args}=call.function
        if(!Object.hasOwn(shapes,name)) throw Error()
        let values
        try{values=JSON.parse(args)}catch{throw Error('Invalid command')}
        if(!values||typeof values!=='object'||Array.isArray(values)) throw Error()
        return {...values,cmd:name}
      })
      const answer={text:content??'',commands}
      // An endpoint may echo headers even in a successful response.
      if(key&&JSON.stringify(answer).includes(JSON.stringify(key).slice(1,-1))) throw Error()
      return answer
    }
  }
}

function liveRequest({id,revision,text,selected},signal,reply,failed,offline){
  const token=crypto.randomUUID()
  const post=body=>fetch('/api/houses/'+id+'/ask',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),redirect:'error',keepalive:true})
  const sent=post({token,revision,text,selected})
  const receive=e=>{
    const data=e.detail
    if(data.id===id&&data.token===token&&data.revision===revision) reply(data.answer)
  }
  window.addEventListener('house:reply',receive,{signal})
  const timer=setTimeout(failed,120000)
  signal.addEventListener('abort',()=>{
    clearTimeout(timer)
    sent.then(r=>r.ok&&post({token,cancel:true})).catch(()=>{})
  },{once:true})
  sent.then(r=>{
    if([404,503].includes(r.status)) offline()
    else if(!r.ok) failed()
  }).catch(failed)
}

function controls(ui,endpoint,stop){
  const {$,t,el}=ui,form=$('#start-ask-form'),send=form.querySelector('button')
  form.noValidate=true
  const make=(tag,zh,en)=>{
    const node=el(tag,t(zh,en))
    node.dataset.t=zh+'|'+en
    return node
  }
  const button=(zh,en,onclick)=>Object.assign(make('button',zh,en),{type:'button',onclick})
  const show=()=>$('#start-ask').click()
  const open=button('和助手一起盖','Build with an agent',show)
  open.id='ask-open'
  $('#new-plot').before(open)
  // Switching panels clears the selection.
  $('#measure').before(Object.assign(button('问助手','Ask',show),{id:'ask-selected'}))
  document.head.append(Object.assign(el('link'),{rel:'stylesheet',href:new URL('./ask.css',import.meta.url).href}))
  const cancel=button('停止','Stop',stop),box=el('div'),guide=el('details')
  cancel.id='ask-stop'
  cancel.hidden=true
  box.id='ask-preview'
  box.hidden=true
  guide.id='ask-guide'
  const summary=make('summary','如何连接','How to connect')
  const link=make('a','查看连接步骤','Read the connection steps')
  Object.assign(link,{href:'./connect.txt',target:'_blank',rel:'noopener noreferrer'})
  guide.append(summary,make('p','用助手给你的房子链接打开页面，或让扩展程序连接。也可以填写自己的聊天服务。',
    'Open the house link from your agent, connect a browser extension, or use your own chat service.'),link)
  // Any chat can be the builder's hand: this is what it needs to know
  const hand=button('复制一段话，贴给任何 AI 助手','Copy a note for any AI agent',async()=>{
    const wish=$('#ask-text').value.trim(),live=window.house?.live,page=location.href.split('#')[0]
    const text=[t('请读 https://github.com/pttangent/dollhouse-builder 里的 AGENTS.md，和我一起盖房子。','Read AGENTS.md in https://github.com/pttangent/dollhouse-builder and build a home with me.'),
      wish&&t('我想要：','I would like: ')+wish,
      live?t('我们的房子：','Our house: ')+page:t('先挑一间最像的样板屋，改它的草稿，盖好后给我看图，再给我 house.json。','Start from the show house that comes closest, change its draft, show me a picture, then give me house.json.')].filter(Boolean).join('\n')
    try{await navigator.clipboard.writeText(text);$('#ask-reply').textContent=t('已复制。','Copied.')}
    catch{$('#ask-reply').textContent=text}
  })
  hand.id='ask-note'
  guide.append(hand)
  function field(id,type,zh,en){
    const label=el('label')
    const input=Object.assign(el('input'),{id:'ask-'+id,type,autocomplete:'off',spellcheck:false})
    label.append(make('span',zh,en))
    if(type==='checkbox') label.prepend(input)
    else label.append(input)
    guide.append(label)
    return input
  }
  const address=field('address','url','聊天地址','Chat completions URL')
  address.placeholder='https://…/v1/chat/completions'
  const model=field('model','text','模型名称','Model name')
  const key=field('key','password','密钥（可不填）','Key (optional)')
  const remember=field('remember','checkbox','记在这台设备上','Remember on this device')
  const note=make('p','会发送你的话、房子编号、版本和选中的物品。密钥只发给这个地址，默认关掉页面就忘记。',
    'This sends your words, house ID, revision and selection. The key goes only to this address. By default it is forgotten when you close the page.')
  const error=el('p')
  error.setAttribute('role','alert')
  const save=button('连接','Connect',()=>{
    try{
      endpoint.save({address:address.value,model:model.value,key:key.value},remember.checked)
      refresh()
      guide.open=false
      $('#ask-text').focus()
    }catch{
      error.textContent=t('请检查地址、模型名称和储存权限。','Check the URL, model name and storage permission.')
    }
  })
  const forget=button('忘记这个地址和密钥','Forget address and key',()=>{
    endpoint.forget()
    refresh()
  })
  const buttons=el('div',null,'row')
  buttons.append(save,forget)
  guide.append(note,error,buttons)
  function refresh(){
    const info=endpoint.info
    address.value=info?.address??''
    model.value=info?.model??''
    remember.checked=!!info?.remember
    key.value=error.textContent=''
    forget.hidden=!info
    const host=info&&new URL(info.address).host
    summary.dataset.t=host?'发送到 '+host+'|Send to '+host:'如何连接|How to connect'
    summary.textContent=t(...summary.dataset.t.split('|'))
  }
  refresh()
  address.oninput=()=>{key.value=''}
  remember.onchange=()=>{
    if(!remember.checked&&endpoint.info?.remember){
      try{endpoint.save(endpoint.info);refresh()}
      catch{remember.checked=true;error.textContent=t('请检查储存权限。','Check storage permission.')}
    }
  }
  guide.onkeydown=e=>{
    if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();save.click()}
  }
  send.after(cancel)
  form.append(box,guide)
  $('#start-dialog').addEventListener('close',()=>{stop();refresh();guide.open=false})
  return {
    guide,box,
    busy(active){
      send.hidden=guide.hidden=active
      cancel.hidden=!active
      $('#ask-text').readOnly=active
    },
    review(row,decide){
      send.hidden=guide.hidden=true
      $('#ask-text').readOnly=true
      box.hidden=false
      const label=el('strong')
      box.append(label)
      preview({box,label,button(title,onclick,primary){
        const b=Object.assign(el('button',title),{type:'button',onclick})
        if(primary) b.className='primary'
        box.append(b)
        return b
      }},row,Promise.resolve([...ui.assets.values()]),t,decide)
      box.querySelector('[data-action="accept"]').focus()
    }
  }
}

function protect(before,after){
  const protectedIds=[]
  for(const field of ['rooms','openings','stairs','items','points']){
    const byId=new Map((after[field]??[]).map(o=>[o.id,o]))
    for(const old of before[field]??[]) if(old.by==='human'){
      const next=byId.get(old.id)
      if(next) next.by='human'
      if(JSON.stringify(old)!==JSON.stringify(next)) protectedIds.push(old.id)
    }
  }
  return protectedIds
}

export function ask(ui,editor){
  const {$,t}=ui,form=$('#start-ask-form'),input=$('#ask-text'),status=$('#ask-reply')
  const endpoint=connection(location.href,()=>window.localStorage)
  let handler,active
  const panel=form.ownerDocument&&controls(ui,endpoint,stop)
  function install(){
    if(!window.house) return false
    window.house.onAsk=fn=>{
      handler=fn
      return ()=>{if(handler===fn) handler=null}
    }
    return true
  }
  if(!install()){
    const ready=new MutationObserver(()=>{if(install()) ready.disconnect()})
    ready.observe(document.documentElement,{attributes:true,attributeFilter:['data-ready']})
  }
  function stop(){
    if(!active) return
    const previous=active
    active=null
    previous.abort()
    panel?.busy(false)
    if(panel){panel.box.replaceChildren();panel.box.hidden=true}
    status.textContent=''
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const text=input.value
    if(!text.trim()||active) return
    const api=window.house,live=api?.live,plan=ui.plan,version=api?.revision
    const item=editor?.selected
    const selected={item:item?.id??null,room:item?.room??editor?.currentRoom??null}
    const request={text,id:live?.id??null,revision:live?.revision??version??1,selected}
    const task=active=new AbortController(),{signal}=task
    panel?.busy(true)
    status.textContent=t('等待回复…','Waiting for a reply…')
    const current=()=>active===task&&api.revision===version&&api.live===live&&ui.plan===plan
    function finish(message,guide=false){
      if(active!==task) return
      stop()
      status.textContent=message
      if(panel) panel.guide.open=guide
    }
    const failed=()=>finish(t('没有收到回复，请检查连接。','No reply. Check the connection.'),true)
    const offline=()=>finish(t('还没有连接助手。','No agent is connected.'),true)
    const stale=()=>finish(t('房子已变动，请重新询问。','The house changed. Please ask again.'))
    let answered=false
    async function reply(value){
      if(active!==task||answered) return
      answered=true
      // Release the live inbox while the person takes their time reviewing.
      task.abort()
      try{
        const {text:answer='',commands=[]}=typeof value==='string'?{text:value}:value
        if(typeof answer!=='string'||!Array.isArray(commands)||(!answer.trim()&&!commands.length)) return failed()
        if(!commands.length) return finish(answer)
        if(!current()||live?.pending) return stale()
        const result=await api.preview(structuredClone(commands))
        if(!current()) return stale()
        if(!result.ok) return finish([answer,t('无法预览这些改动。','These changes could not be previewed.')].filter(Boolean).join('\n'))
        const next=result.plan,protectedIds=protect(plan,next)
        status.textContent=answer
        panel.busy(false)
        panel.review({plan,revision:request.revision,proposal:{plan:next,protected:protectedIds}},async action=>{
          if(action==='discard') return finish(answer)
          if(!current()) return stale()
          const applied=await api.do([{cmd:'set',plan:next}],{revision:version,live})
          if(!applied.ok) return stale()
          finish(answer)
          $('#start-dialog').close()
        })
      }catch{failed()}
    }
    const event=new CustomEvent('house:ask',{cancelable:true,detail:{...request,signal,reply}})
    if(!window.dispatchEvent(event)||answered) return
    try{
      if(endpoint.info) endpoint.send(request,signal).then(reply,failed)
      else if(handler) Promise.resolve(handler(request,{reply,signal})).then(v=>{if(v!==undefined) reply(v)},failed)
      else if(live) liveRequest(request,signal,reply,failed,offline)
      else offline()
    }catch{failed()}
  }
}
