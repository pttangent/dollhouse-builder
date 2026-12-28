import {clearances,roomOf,similar} from './details.js'

const cm=n=>Math.round(n*1000)/10
export function distances(ui,item,asset) {
  const {t}=ui
  const labels={north:t('北','N'),east:t('东','E'),south:t('南','S'),west:t('西','W')}
  const gaps=clearances(ui.plan,item,asset)
  const entries=Object.entries(labels).filter(([k])=>Number.isFinite(gaps[k]))
  return entries.length?entries.map(([k,v])=>v+' '+cm(gaps[k])).join(' · ')+' cm':''
}

export function inspect(ui,i,a,select) {
  const {t,el,button,name,options,run,assets,$}=ui
  const box=el('form')
  const field=(label,input)=>{
    const row=el('label',label,'field')
    row.append(input)
    box.append(row)
    return input
  }
  const number=(label,value)=>field(label,Object.assign(el('input'),{type:'number',step:'any',value,required:true}))
  const title=el('p',a.size.map(cm).join(' × ')+' cm')
  const gaps=el('p',distances(ui,i,a))
  const at=i.at.map((v,k)=>number('XYZ'[k]+' (cm)',cm(v)))
  const angle=number(t('转角 (°)','Rotation (°)'),i.yaw)
  const tint=field(t('着色','Tint'),Object.assign(el('input'),{type:'color',value:i.tint??'#ffffff'}))
  const choice=field(t('替换为','Replace with'),el('select'))
  options(choice,[a,...similar(a,assets)].map(asset=>[asset.id,name(asset)]))
  const message=el('p',null,'error')
  async function change(op,...args) {
    message.textContent=''
    const result=await run(op,...args)
    if (!result.ok) {message.textContent=result.error??t('此处无法放置','No space here');return}
    $('#files').close()
    if (op==='add') select(result.id)
  }
  box.onsubmit=e=>{
    e.preventDefault()
    const edit={at:at.map(input=>+input.value/100),yaw:+angle.value,asset:choice.value,tint:tint.value}
    edit.room=roomOf(ui.plan,{...i,...edit}).id
    change('move',i.id,edit)
  }
  box.append(Object.assign(el('button',t('应用','Apply'),'primary'),{type:'submit'}))
  const duplicate=button(t('复制一件','Duplicate'),()=>{
    const pose=a.mount==='surface'?{on:i.on}:a.mount==='floor'?{beside:i.id,side:'right'}:{centre:true}
    change('add',{asset:i.asset,room:i.room,...pose,yaw:i.yaw,tint:i.tint,on_state:i.on_state})
  })
  const extra=[]
  if (a.category==='table') {
    const chair=el('select')
    const seats=[...assets.values()].filter(b=>b.category==='seating' && b.mount==='floor' && b.seats===1)
    options(chair,seats.map(b=>[b.id,name(b)]))
    const label=el('label',t('座椅','Chair'),'field')
    label.append(chair)
    const count=Object.assign(el('input'),{type:'number',min:1,max:24,value:4})
    const row=el('label',t('数量','Count'),'field')
    row.append(count)
    if (seats.length) extra.push(label,row,button(t('围桌摆放','Seat around table'),()=>change('around',{around:i.id,asset:chair.value,count:+count.value})))
  }
  ui.open(name(a),title,gaps,box,duplicate,...extra,message)
}
