import { papers, movePaperPoint } from '../core/papers/index.js'
import { language, titleOf, kindNames } from '../core/papers/tables.js'
import { mm } from '../core/papers/model.js'

export function printPage(book) {
  const {width,height} = book.sheets[0]
  return `<!doctype html><html><head><meta charset="utf-8"><title>1-50</title>
    <style>
      @page {size:${width}mm ${height}mm; margin:0}
      html,body {margin:0;padding:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      svg {display:block;break-inside:avoid;break-after:page}
      svg:last-child {break-after:auto}
    </style></head><body>${book.sheets.map(s => s.svg).join('')}</body></html>`
}

export function printPapers(book) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;left:-200vw;top:0;width:1px;height:1px;border:none'
  frame.setAttribute('aria-hidden','true')
  frame.onload = () => {
    const win = frame.contentWindow
    win.addEventListener('afterprint',() => frame.remove(),{once:true})
    win.print()
  }
  frame.srcdoc = printPage(book)
  document.body.append(frame)
  return frame
}

function save(name,type,data) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([data],{type}))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),30000)
}

const style = `
  * {box-sizing:border-box}
  dialog {padding:0;border:0;border-radius:16px;color:#20343c;background:white;font:16px system-ui;
    width:min(960px,100%);max-width:100%;max-height:100dvh;overscroll-behavior:contain}
  dialog::backdrop {background:#12282fcc}
  section {height:min(92dvh,940px);display:flex;flex-direction:column;padding:10px;gap:8px}
  nav,form,footer {display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  button,select,input {border:1px solid #b4c5c7;background:white;color:inherit;border-radius:9px;
    font:inherit;min-width:44px;min-height:44px;max-width:100%;padding:6px;cursor:pointer}
  select {flex:1;width:0;min-width:90px}
  button:disabled {opacity:.45}
  .primary {background:#006e68;color:white;border-color:#006e68}
  main {background:#e5edec;overflow:auto;flex:1;min-height:150px;align-content:safe center}
  main svg {display:block;width:100%;height:auto}
  form {padding:4px 0}
  form select {width:100%;flex-basis:100%}
  label {display:grid;font-size:13px;gap:4px;flex:1;min-width:75px}
  input {width:100%;font-size:16px}
  small {font-size:13px;line-height:1.4}
  [hidden] {display:none}
  @media(max-width:640px),(max-height:540px) {
    dialog {margin:auto auto 0;border-radius:16px 16px 0 0}
    section {height:97dvh;padding-bottom:max(10px,env(safe-area-inset-bottom))}
    main {min-height:35dvh}
    footer select {flex-basis:calc(100% - 90px)}
    footer button {flex:auto}
  }
`

export function showPapers(input,catalogue,options={}) {
  const t = language(options.lang), names = kindNames(t), titles = titleOf(t)
  const lists = ['finishes','openings','services','shopping']
  let book = papers(input,catalogue,options), index = 0, zoom = 1
  const host = document.createElement('div')
  const root = host.attachShadow({mode:'open'})
  root.innerHTML = `<style>${style}</style><dialog><section>
    <nav><select></select><button>−</button><button>+</button><button>${t('關閉','Close')}</button></nav>
    <main></main>
    <form hidden><select></select>
      <label>${t('東 mm','East mm')}<input type="number" required></label>
      <label>${t('南 mm','South mm')}<input type="number" required></label>
      <label>${t('離地 mm','Height mm')}<input type="number" required min="0"></label>
      <button class="primary">${t('移動','Move')}</button>
      <button type="button">−50 mm</button><button type="button">+50 mm</button>
      <small>${t('選好位置後點圖，或填入尺寸，再按移動。','Choose a point. Tap the plan or enter measurements, then tap Move.')}</small>
    </form>
    <footer>
      <button class="primary">${t('列印 / PDF','Print / PDF')}</button>
      <button>SVG</button><button>DXF</button><button hidden>JSON</button>
      <select></select><button>CSV</button>
    </footer>
    <small role="status"></small>
  </section></dialog>`
  const one = s => root.querySelector(s)
  const dialog = one('dialog'), preview = one('main'), form = one('form'), status = one('[role=status]')
  const [page,point,list] = root.querySelectorAll('select')
  const [minus,plus,close,move,lower,raise,print,svg,cad,json,csv] = root.querySelectorAll('button')
  const [east,south,height] = root.querySelectorAll('input')
  dialog.plan = input
  dialog.setAttribute('aria-label',t('施工參考圖','Design sheets'))
  for (const [el,label] of [[minus,t('縮小','Zoom out')],[plus,t('放大','Zoom in')],
    [page,t('圖紙','Sheet')],[point,t('水電位置','Service point')],[list,t('表格','Schedule')]]) el.setAttribute('aria-label',label)
  dialog.onclose = () => host.remove()
  close.onclick = () => dialog.close()
  const current = () => book.sheets[index]
  const chosen = () => book.points.find(p => p.id===point.value)
  const room = id => book.rooms.find(r => r.id===id)
  lower.setAttribute('aria-label',t('降低 50 毫米','Lower by 50 mm'))
  raise.setAttribute('aria-label',t('升高 50 毫米','Raise by 50 mm'))
  lower.onclick = () => { height.value = Math.max(0,Number(height.value)-50) }
  raise.onclick = () => { height.value = Number(height.value)+50 }
  function resize(value) {
    zoom = Math.max(1,Math.min(5,value))
    preview.firstChild.style.width = 100*zoom+'%'
    minus.disabled = zoom===1
    plus.disabled = zoom===5
  }
  function mark() {
    preview.querySelector('[data-target]')?.remove()
    if (!east.value || !south.value) return
    const [x,y] = current().origin
    const circle = document.createElementNS('http://www.w3.org/2000/svg','circle')
    circle.setAttribute('data-target','')
    circle.setAttribute('cx',x+east.valueAsNumber/book.scale)
    circle.setAttribute('cy',y+south.valueAsNumber/book.scale)
    circle.setAttribute('r','5')
    circle.setAttribute('fill','none')
    circle.setAttribute('stroke','#b33b00')
    circle.setAttribute('stroke-width','.8')
    preview.firstChild.append(circle)
  }
  east.oninput = south.oninput = mark
  function position() {
    const p = chosen()
    if (!p) return
    east.value = mm(p.at[0])
    south.value = mm(p.at[2])
    height.value = mm(p.at[1]-room(p.room).y)
    mark()
  }
  function draw() {
    const s = current(), last = point.value
    page.replaceChildren(...book.sheets.map((a,i) => new Option((i+1)+'  '+a.title,i)))
    page.value = index
    preview.innerHTML = s.svg
    resize(zoom)
    status.textContent = s.width+' × '+s.height+' mm · '+t('列印比例選 100%','Print at 100%')
    if (lists.includes(s.kind)) list.value = s.kind
    form.hidden = s.kind!=='points'
    if (form.hidden) return
    const points = book.points.filter(p => room(p.room).level===s.level)
    form.hidden = !points.length
    point.replaceChildren(...points.map(p => new Option(p.code+'  '+room(p.room).name+' · '+names[p.kind],p.id)))
    if (points.some(p => p.id===last)) point.value = last
    position()
  }
  for (const key of lists) list.add(new Option(titles[key],key))
  page.onchange = () => { index=Number(page.value); draw() }
  minus.onclick = () => resize(zoom-1)
  plus.onclick = () => resize(zoom+1)
  point.onchange = position
  preview.onclick = event => {
    if (form.hidden) return
    const el = preview.firstChild, s = current()
    const q = new DOMPoint(event.clientX,event.clientY).matrixTransform(el.getScreenCTM().inverse())
    east.value = Math.round((q.x-s.origin[0])*book.scale)
    south.value = Math.round((q.y-s.origin[1])*book.scale)
    mark()
  }
  form.onsubmit = async event => {
    event.preventDefault()
    const p = chosen(), r = room(p.room)
    const at = [east.valueAsNumber/1000,r.y+height.valueAsNumber/1000,south.valueAsNumber/1000]
    const updated = movePaperPoint(dialog.plan,p,at)
    move.disabled = true
    try {
      await options.onChange?.(updated)
      dialog.plan = updated
      book = papers(updated,catalogue,options)
      json.hidden = !!options.onChange
      draw()
      status.textContent = options.onChange ? t('已移動','Moved') : t('按 JSON 儲存新位置。','Save the new position with JSON.')
    } catch {
      status.textContent = t('無法儲存，請再試一次。','Could not save. Please try again.')
    } finally { move.disabled = false }
  }
  print.onclick = () => printPapers(book)
  svg.onclick = () => save(current().id+'.svg','image/svg+xml',current().svg)
  cad.onclick = () => save('plans-mm.dxf','application/dxf',book.dxf)
  csv.onclick = () => save(list.value+'.csv','text/csv;charset=utf-8','\uFEFF'+book.csv[list.value])
  json.onclick = () => save('house.json','application/json',JSON.stringify({...dialog.plan,...book.rights},null,2))
  draw()
  document.body.append(host)
  dialog.showModal()
  return dialog
}
