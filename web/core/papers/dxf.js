import { mm } from './model.js'
import { notice } from './tables.js'

const ascii = value => String(value).replace(/[^ -~]/g,c =>
  c<' ' ? ' ' : '\\U+'+c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0'))
const colours = {WALL:7,WINDOW:4,DOOR:3,FURNITURE:5,POINTS:1,ROOM:2,DIM:8,RAIL:8,STAIR:7,ELEVATION:7,TITLE:7}

// R12 coordinates are unitless. The first plan keeps the site origin, in mm.
export function dxf(drawings,credits='') {
  const out = []
  const put = (...values) => { out.push(...values) }
  put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1009',999,'Units: mm. '+notice)
  for (const line of credits.split('\n')) for (const part of ascii(line).match(/.{1,240}/g)??[]) put(999,part)
  put(0,'ENDSEC',
    0,'SECTION',2,'TABLES',0,'TABLE',2,'LTYPE',70,1,
    0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB')
  const layers = {'0':7,...colours}
  put(0,'TABLE',2,'LAYER',70,Object.keys(layers).length)
  for (const [layer,n] of Object.entries(layers)) put(0,'LAYER',2,layer,70,0,62,n,6,'CONTINUOUS')
  put(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES')
  let next, row, bottom = -Infinity
  for (const view of drawings) {
    const [[x,u],[y,v]] = view.box
    if (row!==view.kind) {
      row = view.kind
      next = undefined
    }
    const dy = next===undefined ? (bottom===-Infinity ? 0 : bottom+5-y) : next.y-y
    const shiftX = next===undefined ? 0 : next.x-x
    next = {x:u+shiftX+5,y:y+dy}
    bottom = Math.max(bottom,v+dy)
    const at = ([a,b],i=0) => put(10+i,mm(a+shiftX),20+i,-mm(b+dy),30+i,0)
    function line(a,b) {
      at(a)
      at(b,1)
    }
    const caption = view.kind.toUpperCase()+'  '+view.level+'  '+(view.wall?.code ?? '')+'   mm'
    const titles = [caption,notice].map((text,i) => ({layer:'TITLE',text,size:.16,at:[(x+u)/2,y-2+i*.28]}))
    for (const m of [...view.marks,...titles]) {
      const entity = kind => put(0,kind,8,m.layer)
      if (m.text!==undefined) {
        entity('TEXT')
        at(m.at)
        put(40,mm(m.size),1,ascii(m.text).slice(0,250),50,-(m.angle ?? 0),72,1,73,2)
        at(m.at,1)
      } else if (m.poly) {
        m.poly.forEach((p,i) => {
          entity('LINE')
          line(p,m.poly[(i+1)%m.poly.length])
        })
      } else if (m.centre) {
        entity(m.r?'CIRCLE':'ARC')
        at(m.centre)
        const [a,b] = m.centre
        if (m.r) put(40,mm(m.r))
        else {
          const angle = p => (Math.atan2(b-p[1],p[0]-a)*180/Math.PI+360)%360
          const start = angle(m.a), end = angle(m.b)
          put(40,mm(Math.hypot(m.a[0]-a,m.a[1]-b)),50,end,51,start)
        }
      } else {
        entity('LINE')
        line(m.a,m.b)
      }
    }
  }
  put(0,'ENDSEC',0,'EOF')
  return out.join('\r\n')+'\r\n'
}
