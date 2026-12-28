import { normalize } from '../plan.js'
import { layout, ceilingY } from '../layout.js'
import { assetsOf, body } from '../resolve.js'
import { add, area, dot, inside, sub, subtract } from '../math.js'

export const mm = x => Math.round(x * 1000)
export const metres = x => mm(x) / 1000
export const along = (wall, p) => dot(sub(p, wall.a), wall.v)
export const xz = p => [p[0], p[2]]
export const axis = normal => [normal[1], -normal[0]]
export const bounds = points => [0, 1].map(k => {
  const a = points.map(p => p[k])
  return [Math.min(...a), Math.max(...a)]
})
export const unique = values => [...new Set(values.map(metres))].sort((a,b) => a-b)
const sqm = p => Math.abs(area(p))
const roundArea = x => Math.round(x * 1e6) / 1e6

// Horizontal strips also work for concave rooms and rotated stair holes.
function floor(poly, holes) {
  const ys = unique(poly.map(p => p[1]))
  const tiles = []
  for (let i = 1; i < ys.length; i++) {
    const a = ys[i-1], b = ys[i], y = (a+b)/2
    const xs = poly.filter(([x,z], j) => (z > y) !== (poly[(j+1)%poly.length][1] > y))
      .map(p => p[0]).sort((a,b) => a-b)
    for (let j = 0; j < xs.length; j+=2) {
      const x = xs[j], u = xs[j+1]
      let parts = [[[x,a],[u,a],[u,b],[x,b]]]
      for (const hole of holes) parts = parts.flatMap(p => subtract(p, hole))
      tiles.push(...parts)
    }
  }
  const middle = p => bounds(p).map(([a,b]) => (a+b)/2)
  const centre = middle(poly)
  const large = tiles.sort((a,b) => sqm(b)-sqm(a))[0]
  const anchor = large && !tiles.some(p => inside(centre,p)) ? middle(large) : centre
  return { area:roundArea(tiles.reduce((s,t) => s+sqm(t),0)), anchor }
}

function faces(room, segments, height, base) {
  const walls = []
  for (const edge of room.poly.keys()) {
    const spans = segments.filter(s => s.side.edge === edge)
    if (!spans.length) continue
    const n = spans[0].side.normal, v = axis(n)
    const parts = spans.map(({w}) => {
      const from = add(w.a,w.v,w.inset(false,n)), to = add(w.b,w.v,-w.inset(true,n))
      const [a,b] = dot(w.v,v)>0 ? [from,to] : [to,from]
      return {a:add(a,n,w.half), b:add(b,n,w.half), cuts:w.cuts}
    }).sort((a,b) => dot(sub(a.a,b.a),v))
    const a = parts[0].a, b = parts.at(-1).b
    const width = metres(dot(sub(b,a),v))
    if (width <= 0) continue
    const cuts = parts.flatMap(s => s.cuts.map(({o,center}) => ({
      ...o, x:metres(dot(sub(center,a),v)), y:o.sill-base
    })))
    const removed = cuts.reduce((s,c) => s+c.width*Math.max(0,Math.min(c.height,height-c.y)),0)
    walls.push({edge, room:room.id, level:room.level, code:room.code+'.'+(edge+1),
      a,b,n,v,parts:parts.map(({a,b}) => ({a,b})),cuts,width,height,base,finish:room.walls[edge] ?? room.wall,
      area:roundArea(Math.max(0,width*height-removed))})
  }
  return walls
}

function shopping(items, assets, rooms) {
  const rows = new Map()
  for (const r of rooms) for (const i of items) {
    if (i.room !== r.id) continue
    const a = assets.get(i.asset), key = JSON.stringify([r.id,i.asset,i.tint])
    const nc = /^(dc|dh|fs)-/.test(i.asset)
    if (!rows.has(key)) rows.set(key, {room:r.id, asset:i.asset, tint:i.tint ?? '',
      zh:a?.zh, en:a?.en, quantity:0, source:a?.source ?? '', credit:a?.credit ?? '',
      licence:nc && !a?.licence?.includes('NC') ? 'CC BY-NC' : a?.licence || '?', url:a?.url ?? ''})
    rows.get(key).quantity++
  }
  return [...rows.values()]
}

export function measure(input, catalogue, options={}) {
  const plan = normalize(input), {walls, cuts, stairs} = layout(plan)
  const assets = assetsOf(catalogue)
  const items = plan.items.filter(i => assets.has(i.asset)).map(i => body(i,assets.get(i.asset)))
  const levels = plan.levels.filter(l => plan.rooms.some(r => r.level === l.id))
  const rooms = [], elevations = [], finishes = []
  function finish(room, kind, code, material, area) {
    const waste = Number.isFinite(options.waste) ? Math.min(.1,Math.max(.05,options.waste)) : kind==='floor' ? .1 : .05
    finishes.push({room,kind,code,material,area,waste,order:Math.ceil(area*(1+waste)*100-1e-7)/100})
  }
  for (const [i,r] of plan.rooms.entries()) {
    const level = levels.find(l => l.id === r.level)
    const below = levels.filter(l => l.y < level.y).sort((a,b) => b.y-a.y)[0]
    const base = r.void && below ? ceilingY(plan,below)-level.y : 0
    const height = metres(ceilingY(plan,level)-level.y)
    const room = {...r,code:String(i+1).padStart(2,'0'),y:level.y,height}
    const segments = []
    if (!r.open) for (const w of walls) if (!w.rail) {
      const side = w.sides.find(s => s.room === r)
      if (side) segments.push({w,side})
    }
    const sides = faces(room,segments,metres(height-base),base)
    // Follow the same mitres as the shell. A change of wall thickness adds a step.
    const outline = sides.flatMap(s => s.parts.flatMap(p => [p.a,p.b]))
    const poly = sides.length===r.poly.length ? (area(r.poly)>0 ? outline :
      sides.flatMap(s => s.parts.slice().reverse().flatMap(p => [p.b,p.a]))) : r.poly
    const measured = floor(poly,stairs.filter(t => t.to === level).map(t => t.hole))
    rooms.push({...room,...measured,area:r.void ? 0 : measured.area,outline:poly,sides})
    elevations.push(...sides)
    if (!r.void) finish(r.id,'floor',room.code,r.floor,measured.area)
    for (const s of sides) finish(r.id,'wall',s.code,s.finish,s.area)
  }
  const openings = cuts.map(({o,w,s,center}) => ({
    ...o, level:w.level.id, center, normal:s.normal, half:w.half,
    code:elevations.find(e => e.room===o.room && e.edge===o.edge)?.code ?? '',
    to:o.to ?? w.sides.find(t => t!==s)?.room.id ?? ''
  }))
  return {plan,levels,rooms,items,walls:walls.filter(w => !w.hidden),stairs,elevations,openings,
    finishes,shopping:shopping(plan.items,assets,rooms)}
}
