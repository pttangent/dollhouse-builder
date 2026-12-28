import { add, dot, sub } from '../math.js'
import { labels } from '../resolve.js'
import { along, axis, bounds, mm, unique, xz } from './model.js'

function drawing() {
  const marks = []
  return {
    marks,
    line:(layer,a,b,style) => marks.push({layer,a,b,style}),
    poly:(layer,poly,style) => marks.push({layer,poly,style}),
    arc:(layer,centre,a,b) => marks.push({layer,centre,a,b}),
    circle:(layer,centre,r,style) => marks.push({layer,centre,r,style}),
    text:(layer,at,text,size=.14,angle=0,limit) => marks.push({layer,at,text:String(text),size,angle,limit})
  }
}

const rect = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const offset = (p,x,y) => [p[0]+x,p[1]+y]
function chain(d, values, base, distance, vertical=false, inside=false) {
  const xs = unique(values), s = Math.sign(distance)
  const pt = (x,y=0) => vertical ? [base+distance+y,x] : [x,base+distance+y]
  d.line('DIM',pt(xs[0]-.06),pt(xs.at(-1)+.06))
  for (const [i,x] of xs.entries()) {
    d.line('DIM',pt(x,-distance+s*.04),pt(x,s*.08),'fine')
    d.line('DIM',pt(x-.05,.05),pt(x+.05,-.05),'tick')
    if (!i) continue
    const a = xs[i-1], span = x-a
    if (span < .055) continue
    const narrow = span<.31
    // Leave the perpendicular dimension line clear at an inside corner.
    let middle = (x+a)/2
    if (inside && span<.92) {
      if (i===1) middle = a+Math.min(.15,span/2)
      else if (i===xs.length-1) middle = x-Math.min(.15,span/2)
    }
    d.text('DIM',pt(middle,(narrow ? .17 : .13)*s),mm(span),narrow ? .108 : .128,
      (vertical!==narrow) ? -90 : 0)
  }
}

function wallMarks(d,w) {
  const n = [-w.v[1],w.v[0]]
  const loc = (t,s) => add(add(w.a,w.v,t),n,s*w.half)
  function solid(a,b) {
    if (b<=a) return
    const end = (x,s) => loc(x===0 ? w.inset(false,n.map(k => k*s)) :
      x===w.length ? x-w.inset(true,n.map(k => k*s)) : x,s)
    // A mitre runs to the centre line even where three walls meet.
    d.poly(w.rail?'RAIL':'WALL',[end(a,-1),end(b,-1),loc(b,0),end(b,1),end(a,1),loc(a,0)],
      w.rail?'pale':'solid')
  }
  let last = 0
  for (const {lo,hi,o,s,center} of w.cuts) {
    solid(last,lo)
    last = hi
    const side = s.normal, v = axis(side)
    if (o.kind==='door') {
      const hinge = add(add(center,v,-o.width/2),side,w.half)
      const closed = add(hinge,v,o.width), open = add(hinge,side,o.width)
      d.line('DOOR',hinge,open,'leaf')
      d.arc('DOOR',hinge,closed,open)
    } else if (o.kind==='arch') {
      d.line('DOOR',loc(lo,0),loc(hi,0),'dash')
    } else {
      d.poly('WINDOW',[loc(lo,-1),loc(hi,-1),loc(hi,1),loc(lo,1)],'glass')
      for (const k of [-.25,.25]) d.line('WINDOW',loc(lo,k),loc(hi,k))
      d.line('WINDOW',loc((lo+hi)/2,-1),loc((lo+hi)/2,1))
    }
  }
  solid(last,w.length)
}

function outside(d,walls,box) {
  for (const k of [0,1]) for (const s of [-1,1]) {
    const [a,b] = box[k], base = box[1-k][s>0?1:0]
    const xs = [a,b]
    for (const w of walls) {
      if (w.sides.length!==1 || w.sides[0].normal[1-k]!==-s) continue
      xs.push(w.a[k],w.b[k])
      for (const {center,o} of w.cuts) xs.push(center[k]-o.width/2,center[k]+o.width/2)
    }
    chain(d,xs.filter(x => x===a || x===b || (x>a+.16 && x<b-.16)),base,s*.6,!!k)
    if (s<0) chain(d,[a,b],base,s*1.04,!!k)
  }
}

function insideDimensions(d,r) {
  const size = bounds(r.outline).map(([a,b]) => b-a)
  for (const w of r.sides) {
    const k = w.v[0] ? 0 : 1, s = w.n[1-k], a = w.a[k]
    if (w.width<.45 || (size[1-k]<2.5 && s<0 && !w.cuts.length)) continue
    const xs = w.cuts.flatMap(c => [c.x-c.width/2,c.x+c.width/2]).map(x => a+w.v[k]*x)
    chain(d,[a,...xs,w.b[k]],w.a[1-k],s*.3,!!k,true)
  }
}

function furniture(d,b) {
  const name = labels(b.asset), w = b.w, h = b.d
  const pt = (x,z) => add(add(b.center,b.r,w*x),b.f,h*z)
  const box = (x,y,u,v) => rect(x,y,u,v).map(([a,c]) => pt(a,c))
  const line = (a,b,x,y) => d.line('FURNITURE',pt(a,b),pt(x,y))
  const layer = 'FURNITURE'
  d.poly(layer,b.foot,b.asset.mount==='rug'?'dash':'pale')
  if (/\b(bed|futon)\b/.test(name) && !/table|side|lamp/.test(name)) {
    line(-.5,-.19,.5,-.19)
    const n = w>1.25 ? 2 : 1
    for (let j=0;j<n;j++) d.poly(layer,box(-.45+j/n,-.45,1/n-.1,.21))
  } else if (/sofa|armchair|couch/.test(name)) {
    d.poly(layer,box(-.41,-.3,.82,.79))
    const n = Math.max(1,Math.round(w/.72))
    for (let j=1;j<n;j++) line(-.41+.82*j/n,-.3,-.41+.82*j/n,.49)
  } else if (/sink|basin|bathtub/.test(name)) {
    d.poly(layer,box(-.4,-.35,.8,.7))
    d.circle(layer,pt(0,-.2),.032)
  } else if (/chair|desk|wardrobe|cabinet|counter/.test(name)) line(-.46,-.32,.46,-.32)
  if (Math.min(w,h)>.32) d.text(layer,b.center,b.code,.125,0,Math.max(.23,w-.05))
}

function symbol(d,p,at,n) {
  const l = 'POINTS', label = n ? add(at,n,.34) : at
  if (n) {
    d.line(l,at,label)
    d.circle(l,at,.032,'solid')
  }
  d.circle(l,label,.154,'point')
  d.text(l,label,p.code,.118)
}

function wallLabel(d,w,items) {
  const occupied = w.cuts.map(c => [c.x-c.width/2,c.x+c.width/2])
  for (const b of items) {
    if (b.item.room!==w.room || Math.min(...b.foot.map(p => dot(sub(p,w.a),w.n)))>.28) continue
    const xs = b.foot.map(p => along(w,p))
    occupied.push([Math.min(...xs),Math.max(...xs)])
  }
  let x = 0, best = 0, centre = w.width/2
  for (const [a,b] of occupied.sort((a,b) => a[0]-b[0]).concat([[w.width,w.width]])) {
    const gap = Math.min(a,w.width)-x
    if (gap>best) { best=gap; centre=x+gap/2 }
    x=Math.max(x,b)
  }
  const p = add(add(w.a,w.v,centre),w.n,.16)
  if (best<.45) d.poly('ROOM',rect(p[0]-.19,p[1]-.09,.38,.18),'paper')
  d.text('ROOM',p,w.code,.115,best<.45 || w.v[0] ? 0 : -90)
}

function stairs(d,t) {
  const v = axis(t.f)
  d.poly('STAIR',t.foot,'pale')
  for (let i=1;i<t.n-1;i++) {
    const p = add(t.s.at,t.f,t.going*i)
    d.line('STAIR',add(p,v,-t.s.width/2),add(p,v,t.s.width/2))
  }
  const tip = add(t.end,t.f,-.2)
  d.line('STAIR',add(t.s.at,t.f,.2),tip,'leaf')
  for (const s of [-1,1]) d.line('STAIR',tip,add(add(tip,t.f,-.27),v,.12*s),'leaf')
}

export function planDrawing(m,level,kind) {
  const d = drawing(), rooms = m.rooms.filter(r => r.level===level.id)
  const walls = m.walls.filter(w => w.level===level)
  for (const w of walls) wallMarks(d,w)
  const box = bounds(d.marks.flatMap(t => t.poly ?? []).concat(rooms.flatMap(r => r.poly)))
  for (const t of m.stairs) if (t.from===level || t.to===level) stairs(d,t)
  if (kind==='plan') outside(d,walls,box)
  for (const r of rooms) {
    const width = bounds(r.outline)[0].reduce((a,b) => b-a)
    if (kind==='plan') {
      insideDimensions(d,r)
      d.text('ROOM',offset(r.anchor,0,-.11),r.code+'  '+r.name,.195,0,Math.max(.6,width-1))
      d.text('ROOM',offset(r.anchor,0,.15),r.void ? '—' : r.area.toFixed(2)+' m²',.15)
    } else if (kind==='points') d.text('ROOM',offset(r.anchor,0,-.35),r.code+'  '+r.name,.16,0,Math.max(.6,width-.8))
  }
  const ids = new Set(rooms.map(r => r.id))
  if (kind==='furniture') {
    const visible = m.items.filter(b => ids.has(b.item.room))
    visible.sort((a,b) => a.bottom-b.bottom || b.w*b.d-a.w*a.d)
    for (const b of visible) furniture(d,b)
    for (const r of rooms) for (const w of r.sides) wallLabel(d,w,visible)
  }
  if (kind==='points') for (const p of m.points) if (ids.has(p.room)) {
    const q = xz(p.at), r = rooms.find(r => r.id===p.room)
    const wall = r.sides.find(w => Math.abs(dot(sub(q,w.a),w.n))<.065 && along(w,q)>=0 && along(w,q)<=w.width)
    symbol(d,p,q,wall?.n)
  }
  return {marks:d.marks,box,level:level.id,kind}
}

export function elevationDrawing(m,w) {
  const d = drawing(), h = w.height, room = m.rooms.find(r => r.id===w.room)
  d.poly('ELEVATION',rect(0,-h,w.width,h),'pale')
  const xs = [0,w.width]
  for (const c of w.cuts) {
    const a = c.x-c.width/2, b = c.x+c.width/2, top = -c.y-c.height
    xs.push(a,b)
    const door = c.kind==='door' || c.kind==='arch', l = door?'DOOR':'WINDOW'
    d.poly(l,rect(a,top,c.width,c.height),door?'paper':'glass')
    if (c.kind==='door') {
      const hand = c.room===w.room ? 1 : -1
      d.circle(l,[c.x+hand*(c.width/2-.09),-c.y-1],.035,'solid')
    } else if (!door && c.height>.6) d.line(l,[c.x,top+.53],[c.x,-c.y])
    d.text(l,[c.x,top+.21],c.id,.135,0,Math.max(.25,c.width-.08))
    d.text(l,[c.x,top+.4],mm(c.width)+' × '+mm(c.height),.115,0,Math.max(.25,c.width-.05))
  }
  for (const b of m.items) {
    if (b.item.room!==w.room) continue
    const near = Math.min(...b.foot.map(p => dot(sub(p,w.a),w.n)))
    if (near<-.12 || near>.18) continue
    const x = b.foot.map(p => along(w,p)), a = Math.max(0,Math.min(...x)), end = Math.min(w.width,Math.max(...x))
    if (end<=a) continue
    const top = room.y+w.base-b.top
    d.poly('FURNITURE',rect(a,top,end-a,b.h),'dash')
    if (end-a>.32 && b.h>.2) d.text('FURNITURE',[(a+end)/2,top+b.h/2],b.code,.12)
  }
  for (const p of m.points) {
    const q = xz(p.at), x = along(w,q)
    if (p.room===w.room && Math.abs(dot(sub(q,w.a),w.n))<.065 && x>=0 && x<=w.width)
      symbol(d,p,[x,room.y+w.base-p.at[1]])
  }
  chain(d,xs,0,.36)
  if (xs.length>2) chain(d,[0,w.width],0,.76)
  chain(d,[-h,0],0,-.42,true)
  if (w.cuts.length) chain(d,[-h,0,...w.cuts.flatMap(c => [-c.y-c.height,-c.y])],w.width,.42,true)
  return {marks:d.marks,box:[[0,w.width],[-h,0]],kind:'elevation',level:w.level,wall:w}
}
