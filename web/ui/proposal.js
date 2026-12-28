// Preview on a separate canvas so the house, camera and undo list stay untouched.
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b)
const byId = rows => new Map(rows.map(r=>[r.id,r]))
const oldColour = '#ab4330', newColour = '#007568', ink = '#62584e'

function changes(plan,next) {
  const pairs = []
  for (const field of ['rooms','items','openings','stairs']) {
    const was = byId(plan[field]??[])
    for (const after of next[field]??[]) {
      const before = was.get(after.id)
      if (!same(before,after)) pairs.push({field,before,after})
      was.delete(after.id)
    }
    for (const before of was.values()) pairs.push({field,before})
  }
  return pairs
}

function floor(plan,id) {
  const rooms = plan.rooms.filter(r=>r.level===id)
  const ids = new Set(rooms.map(r=>r.id))
  const onFloor = i=>ids.has(i.room)
  return {rooms,items:plan.items.filter(onFloor),openings:plan.openings.filter(onFloor),
    stairs:plan.stairs.filter(s=>s.from===id||s.to===id)}
}

export function ghosts(canvas,plan,next,sizes) {
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height
  const points = [...plan.rooms,...next.rooms].flatMap(r=>r.poly)
  if (!points.length) return
  let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity
  for (const [x,z] of points) {
    left=Math.min(x,left); right=Math.max(x,right)
    top=Math.min(z,top); bottom=Math.max(z,bottom)
  }
  const width = right-left, depth = bottom-top
  const s = Math.min((w-28)/width,(h-28)/depth)
  if (!Number.isFinite(s)) return
  ctx.save()
  ctx.translate((w-s*width)/2,(h-s*depth)/2)
  ctx.scale(s,s)
  ctx.translate(-left,-top)
  function shape(field,i,colour,rooms) {
    const changed = colour!==ink
    ctx.save()
    ctx.strokeStyle = colour
    ctx.lineWidth = (changed?4:2)/s
    ctx.setLineDash(colour===oldColour?[9/s,5/s]:[])
    if (field==='rooms') {
      ctx.beginPath()
      for (const p of i.poly) ctx.lineTo(...p)
      ctx.closePath()
      ctx.fillStyle = changed?colour+'1c':'#fffdf7'
      ctx.fill()
      ctx.stroke()
    } else if (field==='openings') {
      const poly = rooms.get(i.room)?.poly
      const a = poly?.[i.edge]
      if (a) {
        const b = poly[(i.edge+1)%poly.length]
        ctx.translate(...a)
        ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]))
        ctx.lineWidth = (changed?9:5)/s
        ctx.beginPath()
        ctx.moveTo(i.at-i.width/2,0)
        ctx.lineTo(i.at+i.width/2,0)
        ctx.stroke()
      }
    } else {
      const [a,,b] = sizes.get(i.asset) || [i.width??.5,0,.5]
      ctx.translate(i.at[0],i.at.at(-1))
      ctx.rotate(-(i.yaw||0)*Math.PI/180)
      ctx.fillStyle = colour+(changed?'5c':'22')
      ctx.fillRect(-a/2,-b/2,a,b)
      ctx.strokeRect(-a/2,-b/2,a,b)
    }
    ctx.restore()
  }
  const rooms = byId(plan.rooms), nextRooms = byId(next.rooms)
  for (const field of ['rooms','openings','stairs','items']) {
    const before = byId(plan[field]??[]), after = byId(next[field]??[])
    for (const i of before.values()) if (same(i,after.get(i.id))) shape(field,i,ink,rooms)
    for (const i of before.values()) if (!same(i,after.get(i.id))) shape(field,i,oldColour,rooms)
    for (const i of after.values()) if (!same(i,before.get(i.id))) shape(field,i,newColour,nextRooms)
  }
  ctx.restore()
}

function describe(row,pairs,names,say) {
  const {plan,proposal} = row, next = proposal.plan
  const parts = pairs.map(({field,before,after})=>{
    const i = after??before
    const name = names.get(i.asset) || i.name || ({rooms:say('房间','room'),stairs:say('楼梯','stairs'),
      openings:say('门窗','opening'),items:say('家具','item')})[field]
    const action = !before?say('加上','Add '):!after?say('移除','Remove '):
      !same(before.at,after.at)?say('移动','Move '):say('调整','Change ')
    return action+name
  })
  for (const [key,label] of [['light',say('调整光线','Change lighting')],['roof',say('调整屋顶','Change roof')],
    ['outside',say('调整外墙或地面','Change exterior')],['levels',say('调整楼层','Change floors')]]) {
    if (!same(plan[key],next[key])) parts.push(label)
  }
  const n = parts.length-2
  return parts.slice(0,2).join(' · ')+(n>0?say('，另有 '+n+' 处改动',' and '+n+' more'):'')
}

export function preview(ui,row,library,say,decide) {
  const {plan,proposal} = row, next = proposal.plan
  const pairs = changes(plan,next)
  const title = proposal.protected?.length?say('要改动你放的东西吗？','Change what you placed?'):say('试试这样摆？','Try this layout?')
  ui.label.textContent = title
  const sheet = document.createElement('div')
  sheet.style.cssText = 'flex:1 0 100%;min-width:0;box-sizing:border-box;padding:0 8px 6px;overflow-wrap:anywhere'
  const caption = document.createElement('div')
  caption.textContent = describe(row,pairs,new Map(),say)
  const canvas = document.createElement('canvas')
  canvas.setAttribute('data-ghost','')
  canvas.width=640
  canvas.height=380
  canvas.style.cssText = 'display:block;width:100%;max-height:31dvh;object-fit:contain;background:#f3eee4;border-radius:10px;margin:6px 0'
  const legend = document.createElement('div')
  legend.textContent = say('红色虚线是原位置，绿色实线是新位置','Dashed red shows the old position. Solid green shows the new one.')
  legend.style.cssText = 'font-size:13px;color:#65584a'
  sheet.append(caption,canvas,legend)
  ui.box.append(sheet)
  let sizes = new Map()
  const levels = [...new Set([...plan.rooms,...next.rooms].map(r=>r.level))]
  const rooms = byId([...plan.rooms,...next.rooms])
  const first = pairs[0]?.after??pairs[0]?.before
  let level = first?.level??first?.from??rooms.get(first?.room)?.level??levels[0]
  function draw() {
    canvas.width=640
    canvas.setAttribute('aria-label',caption.textContent+' · '+legend.textContent)
    ghosts(canvas,floor(plan,level),floor(next,level),sizes)
  }
  draw()
  if (levels.length>1) {
    const button = ui.button('',()=>{
      level=levels[(levels.indexOf(level)+1)%levels.length]
      button.textContent=say('楼层 ','Floor ')+(levels.indexOf(level)+1)+' / '+levels.length
      draw()
    })
    button.textContent=say('楼层 ','Floor ')+(levels.indexOf(level)+1)+' / '+levels.length
  }
  library.then(items=>{
    if (!canvas.isConnected) return
    sizes = new Map(items.map(i=>[i.id,i.size]))
    caption.textContent = describe(row,pairs,new Map(items.map(i=>[i.id,say(i.zh,i.en)])),say)
    draw()
  }).catch(()=>{})
  const controls = []
  for (const [action,label] of [['accept',say('接受','Accept')],['discard',say('不要','Discard')]]) {
    const button = ui.button(label,async()=>{
      if (button.disabled) return
      for (const b of controls) b.disabled=true
      try {return await decide(action,row.revision)}
      finally {for (const b of controls) b.disabled=false}
    },action==='accept')
    button.setAttribute('data-action',action)
    controls.push(button)
  }
}
