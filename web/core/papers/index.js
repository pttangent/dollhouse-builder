import { attribution, creditText } from '../credits.js'
import { measure } from './model.js'
import { pointsFor, kinds } from './points.js'
import { planDrawing, elevationDrawing } from './draw.js'
import { language, schedules, csv, notice } from './tables.js'
import { sheets } from './svg.js'
import { dxf } from './dxf.js'

export { paperPoints, movePaperPoint } from './points.js'

export function papers(input,catalogue,options={}) {
  const m = measure(input,catalogue,options), t = language(options.lang)
  const ref = (letter,n) => letter+String(n).padStart(2,'0')
  const counts = [0,0,0,0]
  m.points = pointsFor(m).map(p => {
    const i = kinds.indexOf(p.kind)
    return {...p,code:ref('PSLW'[i],++counts[i])}
  })
  m.shopping.forEach((s,i) => { s.code = ref('F',i+1) })
  for (const b of m.items) b.code = m.shopping.find(s => s.room===b.item.room &&
    s.asset===b.item.asset && s.tint===(b.item.tint ?? ''))?.code ?? '?'
  const views = ['plan','furniture','points'].flatMap(kind => m.levels.map(l => planDrawing(m,l,kind)))
  views.push(...m.elevations.map(e => elevationDrawing(m,e)))
  const tables = schedules(m,t)
  const rights = attribution(m.plan,catalogue,options.finishes??catalogue.finishes)
  const credits = creditText(rights)
  const printed = {...tables}
  if (credits) printed.credits = {columns:[t('素材來源和授權','Asset credits and licences')],widths:[100],
    rows:credits.split('\n').map(line=>[line])}
  return {
    name:m.plan.name,notice,scale:50,rooms:m.rooms,elevations:m.elevations,openings:m.openings,
    points:m.points,shopping:m.shopping,finishes:m.finishes,
    rights,sheets:sheets(m,views,printed,t,credits),
    get csv() { return Object.fromEntries(Object.entries(tables).map(([k,v]) => [k,csv(v,credits,t.script)])) },
    get dxf() { return dxf(views,credits) }
  }
}
