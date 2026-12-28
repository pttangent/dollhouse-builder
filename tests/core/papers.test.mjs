import test from 'node:test'
import assert from 'node:assert/strict'
import { papers, paperPoints, movePaperPoint } from '../../web/core/papers/index.js'
import { printPage } from '../../web/view/papers.js'
import { studio, cottage, catalogue } from './papers-fixtures.mjs'

const make = plan => papers(plan,catalogue,{lang:'en'})
const byKind = (book,kind) => book.sheets.filter(s => s.kind===kind)

test('measured faces, per-wall finishes and order rounding use the same cut dimensions', () => {
  const original = structuredClone(studio)
  const book = make(studio)
  assert.deepEqual(studio,original)
  assert.equal(book.rooms[0].area,25.52)
  assert.deepEqual(book.elevations.map(e => e.width),[5.8,4.4,5.8,4.4])
  assert.deepEqual(book.finishes.map(f => f.area),[25.52,13.06,11.88,13.77,10.19])
  assert.equal(book.finishes[2].material,'tile')
  assert.equal(book.finishes[0].order,28.08)
  assert.equal(book.finishes[1].order,13.72)
  assert.ok(book.finishes.every(f => f.waste>=.05 && f.waste<=.1))
  assert.deepEqual(papers(studio,catalogue,{waste:.09}).finishes.map(f => f.waste),Array(5).fill(.09))
  assert.deepEqual(book.sheets.flatMap(s => s.walls ?? []),book.elevations.map(w => w.code))
  const [front] = byKind(book,'plan')
  assert.match(front.svg,/6200<\/text>/)
  assert.match(front.svg,/2700<\/text>/)
  assert.match(front.svg,/25\.52 m²/)
  assert.match(front.svg,/>N<\/text>/)
  assert.match(front.svg,/ A18 18 0 0 1 /)
  assert.match(front.svg,/1:50/)
  assert.match(byKind(book,'elevation')[0].svg,/2000 × 1300/)
  assert.match(byKind(book,'furniture')[0].svg,/>F01</)
  assert.equal(byKind(book,'points').length,1)
})

test('reversed edges and a T junction cut both finishes but schedule the door once', () => {
  const book = make(cottage)
  const [living,bedroom] = book.rooms
  assert.equal(living.area,24.072)
  assert.equal(bedroom.area,13.2096)
  assert.equal(living.sides[1].cuts.length,2)
  assert.equal(living.sides[1].area,12.3)
  assert.equal(bedroom.sides[0].cuts[0].id,'D2')
  assert.equal(book.openings.filter(o => o.id==='D2').length,1)
  assert.equal(book.openings.find(o => o.id==='D2').to,'living')
  assert.equal(book.elevations.length,14)
  assert.equal(book.sheets.flatMap(s => s.walls ?? []).length,14)
  assert.deepEqual(book.points.filter(p => p.id.endsWith('door:D2')).map(p => p.at),
    [[3.94,1.25,2.075],[4.06,1.25,2.075]])
  assert.doesNotMatch(book.csv.services,/"'-/)
  assert.match(papers(cottage,catalogue).sheets[0].svg,/客廳/)
})

test('service heights, both bedsides, and only edited locations persist', () => {
  const points = paperPoints(studio,catalogue)
  const at = k => points.filter(p => p.kind===k).map(p => p.at)
  assert.deepEqual(at('switch'),[[4.3,1.25,4.5]])
  assert.deepEqual(at('lamp'),[[3,2.7,2.3]])
  assert.deepEqual(at('water'),[[5.9,.55,2.1]])
  assert.deepEqual(at('socket').map(p => p[1]),[.65,.65,1.15,.3])
  assert.deepEqual(at('socket').slice(0,2),[[.4,.65,.1],[2.5,.65,.1]])
  const p = make(studio).points[0]
  const edited = movePaperPoint(studio,p,[4.16,1.3,4.5])
  assert.equal(edited.points.length,1)
  assert.equal(edited.points[0].by,'human')
  assert.ok(!('code' in edited.points[0]))
  assert.equal(studio.points,undefined)
  const next = movePaperPoint(edited,p,[4.1001,1.23,4.5])
  assert.equal(next.points.length,1)
  assert.deepEqual(make(next).points[0].at,[4.1,1.23,4.5])
  assert.match(make(next).csv.services,/"4100","4500","1230"/)
  assert.throws(() => movePaperPoint(edited,p,[NaN,0,0]))
  const custom = {id:'garden',room:'studio',kind:'water',at:[1,.4,2]}
  assert.deepEqual(paperPoints({...studio,points:[custom]},catalogue).at(-1),custom)
})

test('stair voids reduce the upper floor and service heights use finished floors', () => {
  const levels = [{id:'g',y:0,height:3},{id:'u',y:3,height:2.6}]
  const rooms = levels.map(l => ({id:'room-'+l.id,level:l.id,poly:[[0,0],[6,0],[6,7],[0,7]]}))
  const stairs = [{id:'stair',from:'g',to:'u',at:[3,1],yaw:0,width:1}]
  const book = make({version:1,levels,rooms,stairs})
  assert.equal(byKind(book,'plan').length,2)
  assert.equal(book.rooms[0].height,2.84)
  assert.equal(book.rooms[0].area,39.44)
  assert.ok(Math.abs(book.rooms[1].area-34.43)<.001)
  assert.deepEqual(book.points.filter(p => p.room==='room-u').map(p => p.at[1]),[5.6,3.3])
  assert.match(book.csv.services,/"2600","lamp:room-u:ceiling"/)
  assert.match(book.dxf,/\r\nSTAIR\r\n/)
})

test('open spaces have no interior walls and voids have no floor order', () => {
  const rooms = [
    {id:'deck',open:true,poly:[[0,0],[3,0],[3,2],[0,2]]},
    {id:'void',void:true,poly:[[4,0],[6,0],[6,3],[4,3]]}
  ]
  const b = make({version:1,rooms})
  assert.equal(b.elevations.length,4)
  assert.equal(b.finishes.filter(r => r.kind==='floor').length,1)
  assert.equal(b.points.length,0)
  assert.ok(make({version:1,rooms:[]}).sheets.every(s => s.svg.includes('No entries')))
})

test('R12 pairs contain millimetre geometry, layers, arcs and the draft note', () => {
  const dxf = make(studio).dxf
  const fields = dxf.trimEnd().split('\r\n')
  assert.equal(fields.length%2,0)
  const pairs = []
  for (let i=0;i<fields.length;i+=2) {
    assert.match(fields[i],/^\d+$/)
    pairs.push([Number(fields[i]),fields[i+1]])
  }
  assert.deepEqual(pairs.at(-1),[0,'EOF'])
  assert.match(dxf,/\$ACADVER\r\n1\r\nAC1009/)
  assert.match(dxf,/Design draft, not a permit or structural drawing\./)
  const layers = new Set(pairs.filter(([code]) => code===8).map(([,v]) => v))
  for (const l of ['WALL','FURNITURE','POINTS','WINDOW','DOOR','ELEVATION','DIM']) assert.ok(layers.has(l))
  assert.match(dxf,/ARC\r\n8\r\nDOOR\r\n10\r\n5350\r\n20\r\n-4500\r\n30\r\n0\r\n40\r\n900/)
  assert.doesNotMatch(dxf,/NaN|undefined|Infinity|LWPOLYLINE/)
})

test('CSV groups shopping by room, preserves credit and quotes spreadsheet input', () => {
  const plan = structuredClone(studio)
  plan.items.push({id:'extra',asset:'dh-unknown',room:'studio',at:[1,0,2]})
  const cat = structuredClone(catalogue)
  cat.items[0].en = '=SUM(1,2)'
  const b = papers(plan,cat,{lang:'en'})
  assert.equal(b.shopping.find(s => s.asset==='dc-chair').quantity,2)
  assert.match(b.csv.shopping,/"CC BY-NC","Collection","A, ""B"""/)
  assert.match(b.csv.shopping,/"'=SUM\(1,2\)"/)
  assert.match(b.csv.shopping,/"dh-unknown","","1","CC BY-NC"/)
  assert.match(b.csv.openings,/"W1".*"2000","1300","900","2200"/)
  assert.equal(Object.keys(b.csv).length,4)
})

test('standalone SVG and paginated print HTML escape user labels and keep physical scale', () => {
  const plan = structuredClone(studio)
  plan.name = '</title><script>bad()</script>&'
  plan.points = Array.from({length:80},(_,i) => ({id:'tap-'+i,kind:'water',room:'studio',at:[1,.55,1]}))
  const b = make(plan)
  assert.ok(byKind(b,'services').length>1)
  const html = printPage(b)
  assert.doesNotMatch(html,/<script>|undefined|NaN|Infinity/)
  assert.match(html,/&lt;script&gt;/)
  assert.equal(html.split('<svg ').length-1,b.sheets.length)
  const {width,height} = b.sheets[0]
  assert.ok(html.includes('@page {size:'+width+'mm '+height+'mm'))
  for (const s of b.sheets) {
    assert.ok(s.svg.includes(b.notice))
    assert.ok(s.svg.includes('width="'+width+'mm" height="'+height+'mm"'))
  }
  assert.ok(byKind(b,'services').every(s => s.svg.includes('Point ID')))
})
