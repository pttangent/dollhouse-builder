import { add, len, sub } from '../math.js'
import { bed, labels } from '../resolve.js'
import { along, measure, metres, xz } from './model.js'

export const kinds = ['socket','switch','lamp','water']
const clamp = (x,a,b) => Math.max(a,Math.min(b,x))

// Each face is seen from inside, so its right end is always the latch side.
function nearest(room, target, height, preferred) {
  let best
  for (const wall of room.sides) {
    const y = height-wall.base
    if (y<0 || y>wall.height) continue
    let intervals = [[.1,wall.width-.1]]
    for (const c of wall.cuts) {
      if (y<c.y-.08 || y>c.y+c.height+.08) continue
      const a = c.x-c.width/2-.12, b = c.x+c.width/2+.12
      intervals = intervals.flatMap(([lo,hi]) => [[lo,Math.min(hi,a)],[Math.max(lo,b),hi]])
        .filter(([lo,hi]) => hi>=lo)
    }
    for (const [lo,hi] of intervals) {
      if (lo>hi) continue
      const x = clamp(along(wall,target),lo,hi)
      const p = add(wall.a,wall.v,x)
      const score = len(sub(p,target)) + (preferred && wall!==preferred ? .4 : 0)
      if (!best || score<best.score) best = {p,score}
    }
  }
  return best?.p
}

export function pointsFor(model) {
  const points = new Map()
  for (const room of model.rooms) {
    if (room.open || room.void) continue
    function put(kind, key, p, h, wall) {
      if (wall !== false) p = nearest(room,p,h,wall)
      if (!p) return
      const id = [kind,encodeURIComponent(room.id),key].join(':')
      points.set(id,{id,kind,room:room.id,at:[p[0],room.y+h,p[1]].map(metres)})
    }
    for (const w of room.sides) for (const c of w.cuts) {
      if (c.kind !== 'door') continue
      const hand = c.room===room.id ? 1 : -1
      put('switch','door:'+c.id,add(w.a,w.v,c.x+hand*(c.width/2+.15)),1.25,w)
    }
    let lamp = false
    for (const b of model.items) {
      if (b.item.room!==room.id) continue
      const name = labels(b.asset), key = 'item:'+b.id
      const back = add(b.center,b.f,-b.d/2)
      const wet = /sink|basin|shower|toilet|bathtub|dishwasher|washing machine|washer|bidet/.test(name)
      if (wet) put('water',key,back,/toilet|bidet/.test(name) ? .2 : .55)
      if (b.asset.lamp) {
        const ceiling = b.asset.mount==='ceiling'
        put('lamp',key,xz(b.item.at),b.item.at[1]-room.y,false)
        lamp = lamp || ceiling
      }
      if (bed(b.asset)) {
        for (const side of [-1,1]) put('socket',key+':'+side,add(back,b.r,side*(b.w/2+.25)),.65)
      } else if (!wet && !/hob|stove|cooktop/.test(name) && /counter|worktop|base cabinet|kitchen unit/.test(name)) {
        put('socket',key,back,1.15)
      } else if (b.asset.power && !wet && b.asset.mount!=='ceiling') {
        put('socket',key,back,.3)
      }
    }
    if (!lamp) put('lamp','ceiling',room.anchor,room.height,false)
    if (!/bath|shower|wc|toilet/i.test(room.use)) {
      const w = room.sides.reduce((a,b) => !a || b.width>a.width ? b : a,null)
      if (w) put('socket','wall',add(w.a,w.v,w.width/2),.3,w)
    }
  }
  for (const p of model.plan.points ?? []) {
    if (!p?.id || !kinds.includes(p.kind) || !model.rooms.some(r => r.id===p.room)
      || p.at?.length!==3 || !Array.isArray(p.at) || !p.at.every(Number.isFinite)) continue
    points.set(p.id,{...p,at:[...p.at]})
  }
  return [...points.values()]
}

export const paperPoints = (plan,catalogue) => pointsFor(measure(plan,catalogue))

export function movePaperPoint(plan, point, at) {
  if (!point?.id || !kinds.includes(point.kind) || !plan.rooms.some(r => r.id===point.room)
    || !Array.isArray(at) || at.length!==3 || !at.every(Number.isFinite)) throw new TypeError('Invalid service point')
  const points = [...(plan.points ?? [])], index = points.findIndex(p => p.id===point.id)
  const edit = {id:point.id,room:point.room,kind:point.kind,at:at.map(metres),by:'human'}
  if (index<0) points.push(edit)
  else points[index] = {...points[index],...edit}
  return {...plan,points}
}
