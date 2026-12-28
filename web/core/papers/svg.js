import { titleOf, kindNames, notice, storey } from './tables.js'
import { kinds } from './points.js'

const ink = '#20343c', accent = '#006e68', slate = '#47616a', pale = '#edf4f3'
const scale = 20 // 1:50, millimetres of paper per metre
const num = x => +x.toFixed(4)
const xy = p => p.map(num).join(' ')
const paper = p => p.map(x => num(x*scale))
const esc = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const units = c => c.charCodeAt(0)>255 ? 1 : /[il .,:]/.test(c) ? .31 : .6
function text(x,y,value,size=3,colour=ink,anchor='start',bold=false,limit,angle=0) {
  const length = [...String(value)].reduce((a,c) => a+units(c),0)*size
  const fit = limit && length>limit ? ' textLength="'+num(limit)+'" lengthAdjust="spacingAndGlyphs"' : ''
  const rotate = angle ? ' transform="rotate('+angle+' '+num(x)+' '+num(y)+')"' : ''
  return '<text x="'+num(x)+'" y="'+num(y)+'" fill="'+colour+'" stroke="none" font-size="'+size+
    '" text-anchor="'+anchor+'" dominant-baseline="central"'+(bold?' font-weight="700"':'')+fit+rotate+'>'+esc(value)+'</text>'
}
const block = (x,y,w,h,fill) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>'
const rule = (x,y,w) => block(x,y,w,.22,'#a8b9bc')

function vector(m) {
  const {layer,style,a,b,centre} = m
  const colour = layer==='DIM' ? slate : ['POINTS','DOOR','WINDOW'].includes(layer) ? accent : ink
  if (m.at) return text(...paper(m.at),m.text,num(m.size*scale),colour,'middle',
    layer==='ROOM'||layer==='POINTS',m.limit*scale,m.angle)
  const fill = {pale,glass:'#d2ecec',paper:'white',point:'white',solid:ink}[style] ?? 'none'
  const weight = {fine:.006,tick:.014,leaf:.025,point:.018}[style] ??
    ({DIM:.009,ELEVATION:.024,FURNITURE:.012}[layer] ?? .015)
  const attrs = ' stroke="'+colour+'" stroke-width="'+num(weight*scale)+'" fill="'+fill+'"'+
    (style==='dash'?' stroke-dasharray="1.2 .8"':'')
  if (m.poly) return '<polygon points="'+m.poly.map(p => xy(paper(p))).join(' ')+'"'+attrs+'/>'
  if (m.r) return '<circle cx="'+paper(centre)[0]+'" cy="'+paper(centre)[1]+'" r="'+num(m.r*scale)+'"'+attrs+'/>'
  const r = centre && num(scale*Math.hypot(a[0]-centre[0],a[1]-centre[1]))
  return '<path d="M'+xy(paper(a))+(centre?' A'+r+' '+r+' 0 0 1 ':' L')+xy(paper(b))+'"'+attrs+'/>'
}
function drawing(view,origin) {
  return '<g transform="translate('+xy(origin)+')">'+view.marks.map(vector).join('')+'</g>'
}

function frame(m,t,w,h,page,i,count) {
  const numbered = x => String(x).padStart(2,'0')
  const title = numbered(i+1)+' / '+numbered(count)
  let out = block(0,0,w,h,'white')+block(10,9,1.4,10,accent)+text(15,14,page.title,5.5,ink,'start',true,w*.56)
    +text(w-37,14,m.plan.name,3.35,slate,'end',false,w*.27)+text(w-10,14,title,3.2,accent,'end',true)
    +rule(10,23,w-20)+rule(10,h-23,w-20)
    +text(10,h-15,t('設計草稿，不能用來申請許可或作為結構圖。',notice),3,ink,'start',true)
    +text(10,h-9,t(notice,'Print at 100% · Check dimensions on site.'),2.7,slate)
  if (!page.origin && !page.walls) return out
  const x = w-73, y = h-14
  out += text(x-5,y,'1:50  /  mm',3.4,accent,'end',true)
  for (let j=0;j<3;j++) out += block(x+j*20,y-1,20,2,j===1?'#b5c8c9':ink)
  for (let j=0;j<=3;j++) out += text(x+j*20,y+4,j===3?'3 m':j,2.5,slate,'middle')
  if (page.origin) {
    out += '<g transform="translate('+(w-20)+' 37)"><path fill="'+ink+'" d="M0 -5L3 5L0 3L-3 5Z"/>'+
      text(0,-8,'N',3,ink,'middle',true)+'</g>'
  }
  if (page.kind==='points') {
    const names = kindNames(t)
    out += text(12,30,kinds.map((k,i) => ['P','S','L','W'][i]+'  '+names[k]).join('    /    '),3,accent)
  }
  return out
}

function wrapped(value,width) {
  const rows = ['']
  let n = 0
  for (const c of String(value ?? '')) {
    if (n+units(c)>width || c==='\n') { rows.push(''); n=0 }
    if (c!=='\n') { rows[rows.length-1]+=c; n+=units(c) }
  }
  return rows
}

function tablePages(table,w,h,t) {
  const pages = [], widths = table.widths.map(x => (w-20)*x/100)
  let out, y
  function row(cells,header=false) {
    const lines = cells.map((c,i) => wrapped(c,(widths[i]-3)/3))
    const n = Math.max(...lines.map(s => s.length))
    for (let start=0;start<n;) {
      if (y+9>h-26 || (!header && !start && y>45 && y+n*4.2+4>h-26)) {
        pages.push(out)
        begin()
      }
      const count = Math.min(n-start,Math.floor((h-30-y)/4.2))
      const height = 4.2*count+4
      if (header) out+=block(10,y,w-20,height,pale)
      let x = 10
      for (const [i,cell] of lines.entries()) {
        cell.slice(start,start+count).forEach((s,j) => {
          out+=text(x+1.5,y+4+j*4.2,s,3,header?accent:ink,'start',header,widths[i]-3)
        })
        x+=widths[i]
      }
      y+=height
      out+=rule(10,y,w-20)
      start+=count
    }
  }
  function begin() {
    out=''
    y=28
    row(table.columns,true)
  }
  begin()
  for (const cells of table.rows) row(cells)
  if (!table.rows.length) out+=text(12,y+7,t('沒有項目','No entries'),3,slate)
  pages.push(out)
  return pages
}

// Keep a single physical page size so print engines never rescale mixed sheets.
export function sheets(m,views,tables,t,credits='') {
  const titles = titleOf(t), pages = []
  const plans = views.filter(v => !v.wall), elevations = views.filter(v => v.wall)
  const size = (v,k) => (v.box[k][1]-v.box[k][0])*scale
  const minW = Math.max(0,...plans.map(v => size(v,0)+92))
  const minH = Math.max(210,...plans.map(v => size(v,1)+108),...elevations.map(v => size(v,1)+94))
  const [w,h] = [[297,210],[420,297],[594,420],[841,594],[1189,841]]
    .find(([x,y]) => x>=minW && y>=minH) ?? [Math.ceil(Math.max(297,minW)),Math.ceil(minH)]
  for (const v of plans) {
    const origin = v.box.map(([a,b],i) => ((i?h:w)-(a+b)*scale)/2)
    pages.push({kind:v.kind,level:v.level,title:titles[v.kind]+'   /   '+storey(m,v.level,t),origin,
      content:() => drawing(v,origin)})
  }
  let sheet, x, y, rowHeight
  for (const v of elevations) {
    const wall = v.wall, room = m.rooms.find(r => r.id===wall.room)
    const width = size(v,0)+35, height = size(v,1)+42
    if (sheet && x+width>w-9) { x=9; y+=rowHeight; rowHeight=0 }
    if (!sheet || sheet.level!==v.level || y+height>h-24) {
      sheet = {kind:v.kind,title:titles[v.kind]+'   /   '+storey(m,v.level,t),level:v.level,walls:[],parts:[]}
      pages.push(sheet)
      x=9; y=26; rowHeight=0
    }
    const origin = [x+16,y+15+size(v,1)]
    const caption = wall.code+'   '+room.name+'   /   '+wall.finish
    const heading = text(x+3,y+5,caption,3.35,accent,'start',true,width-6)
    sheet.walls.push(wall.code)
    sheet.parts.push(() => heading+drawing(v,origin))
    x+=width
    rowHeight=Math.max(rowHeight,height)
  }
  for (const [kind,table] of Object.entries(tables)) {
    for (const html of tablePages(table,w,h,t)) pages.push({kind,title:titles[kind],content:() => html})
  }
  return pages.map(({content,parts,...p},i) => ({
    ...p,id:String(i+1).padStart(2,'0')+'-'+p.kind,width:w,height:h,
    get svg() {
      const svg=t.script('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+
        '" font-family="Arial, sans-serif" stroke-linejoin="round" role="img"><title>'+esc(p.title)+'</title>'+
        frame(m,t,w,h,p,i,pages.length)+(content ? content() : parts.map(f => f()).join(''))+'</svg>')
      return svg.replace('</title>',()=>'</title><metadata>'+esc(credits)+'</metadata>')
    }
  }))
}
