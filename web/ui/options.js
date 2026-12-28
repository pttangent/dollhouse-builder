// What a chosen thing can do besides standing there: a lamp has brightness and warmth, everything has a look.
import {usual} from '../view/look.js'
export const names={toon:['圆润','Cosy'],real:['写实','Real'],paint:['水彩','Watercolour'],pencil:['铅笔','Pencil'],clay:['白模','Clay']}

export function itemOptions(ui,box) {
  const {t,el,run,view}=ui, rows=el('div',null,'item-options')
  box.append(rows)
  function slider(label,kind,id,value,min,max,step,own) {
    const row=el('label',label,'field '+kind), input=Object.assign(el('input'),{type:'range',min,max,step,value})
    input.setAttribute('aria-label',label)
    // The room follows the finger. The house is only changed, and can be undone, when it lets go.
    input.oninput=()=>view.previewLamp(id,{[kind]:+input.value})
    input.onchange=()=>run('light',{item:id,[kind]:+input.value===own?null:+input.value})
    row.append(input)
    return row
  }
  let shown
  return function update(i,a) {
    const key=i && JSON.stringify([i.id,i.dim,i.warm,i.render,ui.plan.render,document.documentElement.lang])
    if (key===shown) return
    shown=key
    rows.replaceChildren()
    rows.hidden=!i
    if (!i) return
    if (a?.lamp) rows.append(slider(t('亮度','Brightness'),'dim',i.id,i.dim??1,.05,1,.05,1),
      slider(t('冷暖','Warmth'),'warm',i.id,i.warm??2850,2200,6500,50))
    rows.append(lookRow(ui,i.render??ui.plan.render??usual,as=>run('render',{item:i.id,as})))
  }
}

export function lookRow(ui,now,choose) {
  const {t,el,button,pressed}=ui, row=el('div',null,'looks')
  row.setAttribute('role','group')
  row.setAttribute('aria-label',t('风格','Look'))
  for (const [id,label] of Object.entries(names)) {
    const b=button(t(...label),()=>choose(id))
    b.setAttribute('data-look',id)
    pressed(b,id===now)
    row.append(b)
  }
  return row
}

export function houseLook(ui,section) {
  const {t,el,run}=ui, box=el('div',null,'house-look')
  section.prepend(box)
  return ()=>box.replaceChildren(el('h3',t('整间风格','Look of the house')),lookRow(ui,ui.plan.render??usual,as=>run('render',{as})))
}
