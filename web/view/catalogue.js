import {portrait} from './look.js'
import {base} from './materials.js'
import {icon} from './icons.js'
import {fitLimit} from './details.js'
import {clamp,edgeAt,inside,onTop} from './geometry.js'
import {placement} from './drag.js'
import {dragIssue} from '../core/build/index.js'

const groups={
  sit:['坐','Sit','seating'],light:['灯','Lights','lighting'],sleep:['睡觉','Sleep','bed'],
  eat:['用餐','Eat','table'],work:['工作','Work','computer'],store:['收纳','Storage','storage'],
  cook:['做饭','Cook','kitchen'],wash:['洗浴','Wash','bath'],av:['影音','Media','av'],
  machines:['家电','Appliances','appliance'],soft:['布艺','Textiles','rug'],wall:['墙上','Wall','decor'],
  tabletop:['桌上','Tabletop','tableware'],plants:['植物','Plants','plant'],outdoors:['户外','Outside','outdoor'],
  children:['儿童','Kids','toy'],animals:['宠物','Pets','pet']
}
const rooms={
  living:['客厅','Living room'],bedroom:['卧室','Bedroom'],dining:['餐厅','Dining room'],study:['书房','Study'],
  kitchen:['厨房','Kitchen'],bathroom:['浴室','Bathroom'],entry:['玄关','Entry'],kids:['儿童房','Kids’ room'],
  nursery:['婴儿房','Nursery'],laundry:['洗衣间','Laundry'],balcony:['阳台','Balcony'],garden:['花园','Garden']
}
const styles={
  nordic:['北欧','Nordic'],japanese:['日式','Japanese'],'mid-century':['中古','Mid-century'],
  modern:['现代','Modern'],classic:['古典','Classic'],industrial:['工业','Industrial'],
  cottage:['田园','Cottage'],playful:['童趣','Playful'],'hand-painted':['手绘','Hand-painted'],basic:['百搭','Basic']
}
const types={
  sofa:'沙发',armchair:'扶手椅',rocker:'摇椅',chair:'椅子',barstool:'吧凳',stool:'凳子',bench:'长凳',
  'coffee-table':'茶几','side-table':'边几',pouf:'软墩',daybed:'榻',bed:'床',table:'餐桌',
  sideboard:'餐边柜',console:'玄关桌',nightstand:'床头柜',cabinet:'柜子',bookcase:'书柜',dresser:'斗柜',
  luggage:'行李箱','tv-stand':'电视柜',umbrella:'雨伞',wardrobe:'衣柜',mirror:'镜子',desk:'书桌',
  laptop:'笔记本电脑',computer:'电脑',keyboard:'键盘',monitor:'显示器',tv:'电视',radio:'收音机',player:'播放器',
  projector:'投影仪',camera:'相机',speaker:'音箱',handheld:'掌机',clock:'钟',bottle:'瓶子',food:'食物',
  fruit:'水果',vase:'花瓶',sculpture:'雕塑',books:'书',cup:'杯子',candles:'蜡烛',art:'画',frame:'画框',
  range:'炉灶',kettle:'水壶',pots:'锅具',hood:'抽油烟机','wall-cabinet':'吊柜',microwave:'微波炉',
  fan:'风扇',heater:'暖气',fridge:'冰箱',dishwasher:'洗碗机',pillows:'抱枕',rug:'地毯',curtains:'窗帘',
  potted:'盆栽',tree:'树',palm:'棕榈',bamboo:'竹子',shrub:'灌木',flowering:'花树',hedge:'树篱',
  grass:'草',foliage:'观叶植物',planter:'花盆',dining:'户外餐桌椅','watering-can':'洒水壶',plush:'毛绒玩具',
  mobile:'吊饰',model:'模型',shoes:'鞋子',bath:'浴缸',instrument:'乐器',fireplace:'壁炉',single:'单人床',shower:'淋浴',basin:'洗手盆',bowls:'食盆'
}
const lights={
  desk:['书桌灯','Desk lamps'],pendant:['吊灯','Pendants'],chandelier:['枝形吊灯','Chandeliers'],
  sconce:['壁灯','Wall lights'],table:['台灯','Table lamps'],flush:['吸顶灯','Ceiling lights'],floor:['落地灯','Floor lamps']
}
function groupBy(items,key) {
  const bins={}
  for (const item of items) (bins[key(item)]??=[]).push(item)
  return bins
}
const dimensions=a=>a.size.map(v=>Math.round(v*100)).join(' × ')+' cm'
function read(key) {
  try {
    const list=JSON.parse(localStorage.getItem('dollhouse.'+key))
    if (Array.isArray(list)) return list
  } catch {}
  return []
}
function save(key,list) {
  try {localStorage.setItem('dollhouse.'+key,JSON.stringify(list))} catch {}
}

// Catalogue coordinates describe the whole stand. Only its usable top can hold a lamp.
export function fitSet(set,assets) {
  const items=set.items.map(i=>{
    const support=set.items.find(j=>j.id===i.on)
    if (!support) return i
    const a=assets.get(i.asset), top=assets.get(support.asset).tops.find(t=>Math.abs(t.y-i.at[1])<.01)
    const place=b=>top && onTop(b,support,top,[i.at[0],i.at[2]],i.yaw)
    const exact=place(a)
    if (exact) return {...i,at:exact.at}
    const matches=[...assets.values()].filter(b=>b.function.join('/')===a.function.join('/') && b.licence===a.licence &&
      b.styles.some(s=>a.styles.includes(s)) && b.size[1]<=a.size[1] && place(b))
    const alt=matches.find(b=>b.styles.includes(set.style))??matches[0]
    return alt?{...i,asset:alt.id,size:alt.size,at:place(alt).at}:i
  })
  return {...set,items}
}

// Keep each support local to this copy, even when two identical sets share a room.
export function setLayout(plan,catalogue,set,room,level,p,search=false) {
  const [w,,d]=set.size, wall=set.items.find(i=>i.on==='wall')
  const wallAsset=wall && catalogue.items.find(a=>a.id===wall.asset)
  let n=1
  while (plan.items.some(i=>i.id.startsWith(set.id+'-'+n+'-'))) n++
  const prefix=set.id+'-'+n+'-', moved=new Set(set.items.map(i=>prefix+i.id))
  const margin=plan.wall.outer/2+.01
  const edges=room.poly.map((_,j)=>edgeAt(room,j,p)).sort((a,b)=>a.dist-b.dist)
  let first
  for (const edge of edges) {
    if (edge.length<w+2*margin) continue
    const [nx,nz]=edge.normal, yaw=Math.atan2(nx,nz)*180/Math.PI
    const along=clamp(edge.at,w/2+margin,edge.length-w/2-margin)
    const fromWall=wall?0:Math.max(edge.dist-d/2,margin)
    const offsets=search?[0,-.3,.3,-.65,.65,-1.2,1.2,-2,2]:[0]
    for (const offset of offsets) {
      const u=along+offset
      if (u<w/2+margin || u>edge.length-w/2-margin) continue
      const x=edge.a[0]+edge.dir[0]*u,z=edge.a[1]+edge.dir[1]*u
      const back=wall && placement(plan,level,wallAsset,[x+nx*.01,z+nz*.01],yaw,wall.at[1],true,false)
      if (wall && back?.room!==room.id) continue
      const gap=back?(back.at[0]-x)*nx+(back.at[2]-z)*nz:fromWall
      const at=(a,y,b)=>[x+nz*(a-w/2)+nx*(b+gap),level.y+y,z-nx*(a-w/2)+nz*(b+gap)]
      const items=set.items.map(i=>({
        id:prefix+i.id,asset:i.asset,room:room.id,at:at(...i.at),yaw:i.yaw+yaw,
        on:i.on==='rug'?'floor':['floor','wall'].includes(i.on)?i.on:prefix+i.on,on_state:true
      }))
      const blocked=dragIssue({...plan,items:[...plan.items,...items]},catalogue,{moved})
      const spot={items,at:at(w/2,0,d/2),yaw,blocked}
      if (!blocked) return spot
      first??=spot
      if (!search) return first
    }
  }
  return first
}

export function restyle(plan,room,style,library,assets,cc,check) {
  const changes=new Map()
  for (const i of plan.items) {
    if (i.room!==room || i.fitted) continue
    const set=library.sets.find(s=>i.id.startsWith(s.id+'-'))
    const role=set && i.id.slice(set.id.length+1).replace(/^\d+-/,'')
    const original=set?.items.find(m=>m.id===role)
    const id=original?.asset===i.asset?set.swap[style]?.[role]:library.swap[i.asset]?.[style]
    const a=assets.get(id)
    if (a && id!==i.asset && (!cc || a.licence==='CC0')) changes.set(i.id,a)
  }
  const original=new Map(plan.items.map(i=>[i.id,i]))
  // A larger match may hit a neighbour. Leave those pieces and their supports in place.
  while (changes.size) {
    const items=plan.items.map(i=>{
      const parent=changes.get(i.on), a=changes.get(i.id)
      if (!a && !parent) return i
      const next={...i,asset:a?.id??i.asset}
      if (parent?.tops?.length) {
        const support=original.get(i.on), h=i.at[1]-support.at[1]
        const top=parent.tops.reduce((x,y)=>Math.abs(x.y-h)<Math.abs(y.y-h)?x:y)
        const pos=onTop(a??assets.get(i.asset),support,top,[i.at[0],i.at[2]],i.yaw)
        if (pos) next.at=pos.at
      }
      return next
    })
    const candidate={...plan,items}, count=changes.size
    for (const issue of check?.(candidate)??[]) if (issue.level==='error') {
      for (const id of issue.ids) {
        changes.delete(id)
        changes.delete(original.get(id)?.on)
      }
    }
    if (count===changes.size) return {plan:candidate,changes}
  }
  return {plan,changes}
}

export function catalogueDrawer(ui,catalogue,editor) {
  const {$,t,el,button,pressed,assets,name,options}=ui
  const container=$('#cards'), sheet=el('div',null,'sheet'), rows=new Map()
  const saved=new Set(read('saved')), size=$('#size-limit'), drawer=$('#catalogue')
  const strip=matchMedia('(max-width:760px), (max-height:540px) and (pointer:coarse)')
  const byGroup=groupBy(catalogue.items,a=>a.function[0])
  const words=new Map(catalogue.items.map(a=>[a,[a.id,a.zh,a.en,a.category,a.source,...(a.tags??[]),
    ...a.function,...groups[a.function[0]],...a.styles,...a.styles.flatMap(s=>styles[s])].join(' ').toLowerCase()]))
  let library,sets=false,roomType='',loading
  let recent=read('recent'),filter='',style='',group='',kind='',result=[],across
  const pictures=new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) if (isIntersecting) {
      target.src=target.dataset.src
      pictures.unobserve(target)
    }
  },{root:container})
  function photo(a) {
    const img=Object.assign(el('img'),{alt:'',draggable:false,decoding:'async',loading:'lazy'})
    if (a.thumb) {
      img.dataset.src=new URL(portrait(ui.plan,a),base)
      // Taken from elsewhere, and elsewhere cannot be reached
      img.onerror=()=>img.replaceWith(el('span',t('需要连网','Needs the internet'),'swatch away'))
      pictures.observe(img)
    }
    return img
  }
  function info(a) {
    const picture=Object.assign(el('img',null,'detail-photo'),{alt:'',src:new URL(portrait(ui.plan,a),base)})
    const source=el('p',[a.licence,a.credit,a.source].filter(Boolean).join(' · '))
    if (/^https?:\/\//i.test(a.url)) source.append(Object.assign(el('a',t('素材来源','Source')),{href:a.url,rel:'noopener noreferrer',target:'_blank'}))
    ui.open(name(a),picture,el('p',dimensions(a)),source,
      button(t('放置','Place'),()=>{$('#files').close();editor.choose(a)}))
  }
  function tile(a) {
    const cell=el('div',null,'tile')
    const pick=button('',()=>editor.choose(a))
    pick.dataset.asset=a.id
    pick.title=name(a)
    pick.append(photo(a),el('strong',name(a)),el('small',dimensions(a)))
    pressed(pick,a.id===editor.placing)
    editor.draggable(pick,a)
    const star=button('',()=>{
      if (!saved.delete(a.id)) saved.add(a.id)
      save('saved',[...saved])
      pressed(star,saved.has(a.id))
      if (filter==='saved') refresh(false)
    })
    star.setAttribute('aria-label',t('收藏 ','Save ')+name(a))
    star.className='star'
    star.append(icon('heart'))
    pressed(star,saved.has(a.id))
    const credit=button('',()=>info(a))
    credit.append(el('span',a.licence))
    credit.className='credit'
    credit.title=[a.licence,a.source,a.credit].filter(Boolean).join(' · ')
    credit.setAttribute('aria-label',name(a)+' · '+credit.title)
    cell.append(pick,star,credit)
    return cell
  }
  const roomNow=()=>ui.plan?.rooms.find(r=>r.id===(editor.selected?.room??$('#finish-room').value))??
    ui.plan?.rooms.find(r=>r.id===editor.currentRoom)
  function roomPicker() {
    const pick=el('select')
    pick.setAttribute('aria-label',t('房间','Room'))
    options(pick,ui.plan.rooms.filter(r=>!r.void).map(r=>[r.id,r.name||r.id]),roomNow()?.id)
    return pick
  }
  function restyleRoom() {
    const pick=roomPicker(), to=el('select'), summary=el('div',null,'swaps')
    to.setAttribute('aria-label',t('新风格','New style'))
    const apply=button(t('换风格','Apply style'),async()=>{
      if (before!==ui.plan) {preview();return}
      if ((await ui.run('set',next.plan)).ok) $('#files').close()
    })
    apply.className='primary'
    let before,next
    function preview() {
      before=ui.plan
      next=restyle(before,pick.value,to.value,library,assets,$('#cc').checked,ui.check)
      const ids=[...next.changes.keys()]
      apply.disabled=!ids.length
      summary.replaceChildren()
      if (!ids.length) summary.append(el('p',t('没有尺寸相近、用途相同的替换物品。','No matching pieces of a similar size.')))
      for (const id of ids) {
        const old=assets.get(before.items.find(i=>i.id===id).asset)
        summary.append(el('p',name(old)+' → '+name(next.changes.get(id))))
      }
    }
    function choices() {
      const matches=library.styles.map(id=>[id,restyle(ui.plan,pick.value,id,library,assets,$('#cc').checked).changes.size])
      options(to,matches.map(([id])=>[id,t(...styles[id])]),matches.find(([id,n])=>id===style && n)?.[0]??matches.find(([,n])=>n)?.[0])
      preview()
    }
    pick.onchange=choices
    to.onchange=preview
    choices()
    ui.open(t('给房间换风格','Restyle room'),pick,to,summary,apply)
  }
  function target(set,e,room,search) {
    const {plan,view}=ui
    let level,p
    if (room) {
      level=plan.levels.find(l=>l.id===room.level)
      p=[0,1].map(k=>room.poly.reduce((sum,v)=>sum+v[k],0)/room.poly.length)
    } else {
      for (const l of [...plan.levels].sort((a,b)=>b.y-a.y)) {
        if (view.shot.level && l.id!==view.shot.level) continue
        p=e?view.point(e,l.y):[0,0]
        if (!p) continue
        room=plan.rooms.find(r=>r.level===l.id && !r.void && inside(p,r.poly))
        if (room || !plan.rooms.length) {level=l;break}
      }
    }
    if (!level) return
    let draft=plan,create
    if (!room) {
      const [x,z]=p, w=Math.max(5,set.size[0]+1.6)/2,d=Math.max(4,set.size[2]+1.6)/2
      create=room={id:'room1',level:level.id,name:t(...rooms[set.room]),use:set.room,poly:[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]]}
      draft={...plan,rooms:[room]}
    }
    const spot=setLayout(draft,catalogue,set,room,level,p,search)
    return spot && {...spot,create}
  }
  async function addSet(set,e,room) {
    const spot=target(set,e,room,true)
    if (!spot || spot.blocked) {
      ui.notice(t('这里放不下整套，试试空一点的地方。','This set needs more space. Try a clear area.'))
      return
    }
    const commands=spot.items.map(i=>({cmd:'add',...i,force:true}))
    if (spot.create) commands.unshift({cmd:'room',...spot.create})
    const result=await ui.run('do',commands)
    if (result.ok) {
      $('#files').close()
      for (const i of spot.items) record(i.asset)
    }
  }
  function inspectSet(set) {
    const pick=roomPicker(), list=el('div',null,'members')
    pick.hidden=!pick.options.length
    for (const i of set.items) {
      const a=assets.get(i.asset)
      const row=el('p',name(a))
      row.append(el('small',[a.licence,a.source,a.credit].filter(Boolean).join(' · ')))
      list.append(row)
    }
    const place=button(t('放置整套','Place set'),()=>addSet(set,null,ui.plan.rooms.find(r=>r.id===pick.value)))
    place.className='primary'
    ui.open(name(set),el('p',dimensions(set)),list,pick,place)
  }
  function setTile(set) {
    const cell=el('div',null,'tile'), collage=el('div',null,'collage')
    const pick=button('',()=>{if (!dragged) inspectSet(set)})
    pick.dataset.set=set.id
    pick.title=name(set)+' · '+dimensions(set)
    const members=[...new Set(set.items.map(i=>assets.get(i.asset)))]
    collage.append(...members.slice(0,3).map(photo))
    pick.append(collage,el('strong',t(...rooms[set.room])+' · '+t(...styles[set.style])),el('small',name(set)))
    const detail=button(t(set.items.length+' 件',set.items.length+' pcs'),()=>inspectSet(set))
    detail.className='credit'
    detail.setAttribute('aria-label',t('查看套组 ','View set ')+name(set))
    cell.append(pick,detail)
    let dragged=false
    pick.onpointerdown=e=>{
      if (e.button!==0 || !e.isPrimary) return
      dragged=false
      const touch=e.pointerType==='touch', point=ev=>touch?{clientX:ev.clientX,clientY:ev.clientY-30}:ev
      const over=ev=>$('#stage').contains(document.elementFromPoint(ev.clientX,ev.clientY))
      pick.setPointerCapture(e.pointerId)
      pick.onpointermove=ev=>{
        if (!dragged) {
          const dx=ev.clientX-e.clientX, dy=ev.clientY-e.clientY
          if (Math.hypot(dx,dy)<=7 || touch && strip.matches && -dy<=Math.abs(dx)) return
          dragged=true
          document.body.classList.add('carrying')
          editor.cancel()
          if (ui.view.walk.active) ui.view.look({view:'dollhouse'},true)
          ui.view.controls.enabled=false
          pick.classList.add('lifted')
        }
        const spot=over(ev) && target(set,point(ev))
        ui.view.ghost(spot?.at,set.size,spot?.yaw,'floor',!!spot?.blocked)
      }
      pick.onpointerup=pick.onpointercancel=ev=>{
        pick.onpointerup=pick.onpointermove=pick.onpointercancel=null
        if (!dragged) return
        pick.classList.remove('lifted')
        document.body.classList.remove('carrying')
        ui.view.ghost()
        ui.view.controls.enabled=true
        if (ev.type==='pointerup' && over(ev)) addSet(set,point(ev))
        setTimeout(()=>dragged=false,100)
      }
    }
    return cell
  }
  function clearRows() {
    pictures.disconnect()
    rows.clear()
    sheet.replaceChildren()
    sheet.style.width=sheet.style.height=''
  }
  function draw() {
    const horizontal=strip.matches, span=horizontal?container.clientWidth:container.clientHeight
    if (!span || !result.length) return
    if (across!==horizontal) clearRows()
    across=horizontal
    const n=across?1:2, stride=across?148:208, offset=across?container.scrollLeft:container.scrollTop
    const count=Math.ceil(result.length/n),first=Math.max(0,Math.floor(offset/stride)-1)
    const end=Math.min(count,Math.ceil((offset+span)/stride)+1)
    sheet.style[across?'width':'height']=count*stride+'px'
    for (const [j,row] of rows) if ((j<first || j>=end) && !row.contains(document.activeElement)) {
      for (const img of row.querySelectorAll('img')) pictures.unobserve(img)
      row.remove()
      rows.delete(j)
    }
    for(let j=first;j<end;j++) if (!rows.has(j)) {
      const row=el('div',null,'catalogue-row')
      row.style[across?'left':'top']=j*stride+'px'
      row.append(...result.slice(j*n,(j+1)*n).map(sets?setTile:tile))
      const next=[...rows.keys()].filter(i=>i>j).sort((a,b)=>a-b)[0]
      sheet.insertBefore(row,rows.get(next)??null)
      rows.set(j,row)
    }
  }
  function refresh(reset=true) {
    const q=$('#search').value.trim().toLowerCase().split(/\s+/)
    const room=roomNow()
    const fit=$('#fits').checked?fitLimit(ui.plan,room,editor.selected,assets):null
    const list=filter==='recent'?recent.map(id=>assets.get(id)).filter(Boolean):catalogue.items
    const sized=a=>!size.value || Math.max(a.size[0],a.size[2])<=+size.value
    const licensed=a=>!$('#cc').checked || a.licence==='CC0'
    result=sets?(library?.sets??[]).filter(s=>(!roomType || roomType===s.room) && (!style || s.style===style) &&
      sized(s) && (!fit || fit({...s,mount:'floor'})) && s.items.every(i=>licensed(assets.get(i.asset))) &&
      q.every(word=>words.get(s).includes(word))):list.filter(a=>(!group || a.function[0]===group) && (!kind || a.function[1]===kind) &&
      (!style || a.styles.includes(style)) && sized(a) && (!fit || fit(a)) &&
      (filter!=='saved' || saved.has(a.id)) && licensed(a) && q.every(s=>words.get(a).includes(s)))
    pressed($('#favorites'),filter==='saved')
    pressed($('#recent'),filter==='recent')
    $('#more-filters').classList.toggle('filtered',!!(filter || size.value || $('#cc').checked || $('#fits').checked))
    clearRows()
    if (reset) container.scrollLeft=container.scrollTop=0
    if (sets && !library) sheet.append(loading?el('p',t('正在取套组…','Loading sets…')):button(t('重新加载套组','Retry loading sets'),loadSets))
    else if (!result.length) sheet.append(el('p',t('没有匹配的物品','No matches')),button(t('重置筛选','Reset filters'),resetFilters))
    draw()
  }
  function chip(row,key,value,label,active,click,symbol) {
    const b=button('',click)
    b.dataset[key]=value
    if (symbol!==undefined) b.append(icon(symbol))
    b.append(el('span',label))
    pressed(b,active)
    row.append(b)
  }
  function functions() {
    const row=$('#functions')
    row.replaceChildren()
    row.scrollLeft=0
    if (sets) {
      const change=button(t('房间换风格','Restyle room'),restyleRoom)
      change.id='restyle'
      change.disabled=!library || !ui.plan?.rooms.some(r=>!r.void)
      row.append(change)
      for (const [id,label] of Object.entries({'':['全部房间','All rooms'],...rooms})) {
        chip(row,'roomType',id,t(...label),id===roomType,()=>{
          roomType=roomType===id?'':id
          for (const b of row.querySelectorAll('[data-room-type]')) pressed(b,b.dataset.roomType===roomType)
          refresh()
        })
      }
      return
    }
    const change=g=>{group=g;kind='';functions();refresh()}
    chip(row,'function','',t('全部','All'),!group,()=>change(''),group?'undo':'')
    if (!group) {
      for (const [g,[zh,en,symbol]] of Object.entries(groups)) if (byGroup[g])
        chip(row,'function',g,t(zh,en),false,()=>change(g),symbol)
      return
    }
    const [zh,en,symbol]=groups[group]
    chip(row,'kind','',t(zh,en),!kind,()=>change(group),symbol)
    for (const [id,list] of Object.entries(groupBy(byGroup[group],a=>a.function[1]))) {
      const label=group==='av' && id==='console'?'游戏机':types[id]
      const english=id==='tv'?'TV':id[0].toUpperCase()+id.slice(1).replaceAll('-',' ')
      const text=group==='light' && lights[id]?t(...lights[id]):list.length===1?name(list[0]):t(label,english)
      chip(row,'kind',id,text,id===kind,()=>{
        kind=kind===id?'':id
        for (const b of row.querySelectorAll('[data-kind]')) pressed(b,b.dataset.kind===kind)
        refresh()
      })
    }
  }
  function categories() {
    const row=$('#styles')
    for (const rail of [row,$('#functions')]) {
      const box=rail.parentElement
      for (const delta of [-1,1]) {
        const b=box.querySelector(delta<0?'.previous':'.next')??button('',()=>{rail.scrollLeft+=delta*(rail.clientWidth-24)})
        b.className=delta<0?'previous':'next'
        b.setAttribute('aria-label',delta<0?t('往前翻','Previous options'):t('往后翻','More options'))
        b.textContent=delta<0?'‹':'›'
        if (delta<0) box.prepend(b)
        else box.append(b)
      }
    }
    row.replaceChildren()
    for (const [id,label] of Object.entries({'':['全部风格','All styles'],...styles})) {
      if (sets && id==='basic') continue
      chip(row,'style',id,t(...label),id===style,()=>{
        style=style===id?'':id
        for (const b of row.children) pressed(b,b.dataset.style===style)
        refresh()
      })
    }
    options(size,[['',t('不限尺寸','Any size')],...[.5,1,1.5,2,2.5,3].map(n=>[String(n),'≤ '+n*100+' cm'])],size.value)
    functions()
    refresh()
  }
  function resetFilters() {
    roomType=group=kind=style=filter=size.value=$('#search').value=''
    $('#fits').checked=$('#cc').checked=false
    $('#styles').scrollLeft=0
    categories()
  }
  async function loadSets() {
    if (loading || library) return
    loading=true
    refresh()
    try {
      const response=await fetch(new URL('sets.json',base))
      if (!response.ok) return
      const data=await response.json()
      library={...data,sets:data.sets.map(s=>fitSet(s,assets))}
      for (const s of library.sets) words.set(s,[s.id,s.zh,s.en,...rooms[s.room],...styles[s.style],
        ...s.items.map(i=>words.get(assets.get(i.asset)))].join(' ').toLowerCase())
    } catch {library=null} finally {
      loading=false
      if (sets) {functions();refresh()}
    }
  }
  function tab(showSets) {
    if (sets===showSets) return
    sets=showSets
    pressed($('#sets-tab'),sets)
    pressed($('#things-tab'),!sets)
    $('#favorites').hidden=$('#recent').hidden=sets
    $('#search').value=filter=''
    if (sets && style==='basic') style=''
    drawer.classList.remove('filtering')
    $('#more-filters').setAttribute('aria-expanded',false)
    categories()
    if (sets) loadSets()
  }
  $('#sets-tab').onclick=()=>tab(true)
  $('#things-tab').onclick=()=>tab(false)
  function record(id) {
    recent=[id,...recent.filter(i=>i!==id)].slice(0,36)
    save('recent',recent)
    if (filter==='recent') refresh()
  }
  for (const [key,id] of [['recent','recent'],['saved','favorites']]) {
    $('#'+id).onclick=()=>{filter=filter===key?'':key;refresh()}
  }
  $('#more-filters').onclick=e=>e.currentTarget.setAttribute('aria-expanded',drawer.classList.toggle('filtering'))
  $('#reset-filters').onclick=resetFilters
  $('#search').oninput=size.onchange=$('#cc').onchange=$('#fits').onchange=()=>refresh()
  container.append(sheet)
  container.addEventListener('scroll',draw,{passive:true})
  new ResizeObserver(draw).observe(container)
  return {categories,record,fit(){
    if (sets && $('#restyle')) $('#restyle').disabled=!library || !ui.plan?.rooms.some(r=>!r.void)
    if ($('#fits').checked && !document.body.classList.contains('carrying')) refresh(false)
  }}
}
