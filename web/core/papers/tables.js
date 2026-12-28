import {hans,hant} from '../hant.js'
import { mm } from './model.js'

export const notice = 'Design draft, not a permit or structural drawing.'
// 'zh' and 'zh-Hant' are Traditional, 'zh-Hans' Simplified
export const script = lang => lang==='en' ? s=>s : lang==='zh-Hans' ? hans : hant
export const language = lang => Object.assign((zh,en) => lang==='en' ? en : script(lang)(zh),{script:script(lang)})
// A person counts floors, the plan has ids
export const storey = (m,id,t) => {const n=m.levels.findIndex(l => l.id===id)+1;return t(n+' 樓','Floor '+n)}
export const titleOf = t => ({
  credits:t('素材來源','Credits'), plan:t('尺寸平面圖','Measured plan'), furniture:t('家具平面圖','Furniture plan'),
  elevation:t('牆面立面圖','Wall elevations'), points:t('水電位置圖','Service plan'),
  finishes:t('地板和牆面','Finishes'), openings:t('門窗表','Doors and windows'),
  services:t('水電位置表','Service points'), shopping:t('各房間購物清單','Shopping by room')
})
export const kindNames = t => ({
  socket:t('插座','Socket'), switch:t('開關','Switch'), lamp:t('燈','Lamp'), water:t('給水','Water'),
  floor:t('地板','Floor'), wall:t('牆面','Wall'), door:t('門','Door'), window:t('窗','Window'),
  arch:t('門洞','Arch'), glass:t('玻璃','Glass')
})

export function schedules(m,t) {
  const names = kindNames(t)
  const rooms = new Map(m.rooms.map(r => [r.id,r]))
  const room = id => rooms.has(id) ? rooms.get(id).code+' '+rooms.get(id).name : id
  const ref = t('編號','Ref'), level = t('樓層','Level'), space = t('房間','Room'), type = t('類型','Type')
  const code = t('牆號','Wall'), height = t('高 mm','H mm')
  return {
    finishes:{
      columns:[level,space,ref,type,t('材料','Material'),t('淨面積 m²','Net m²'),t('損耗','Waste'),t('訂購 m²','Order m²')],
      widths:[9,18,9,10,22,12,9,11],
      rows:m.finishes.map(f => [storey(m,rooms.get(f.room).level,t),room(f.room),f.code,names[f.kind],f.material,
        f.area.toFixed(3),Math.round(f.waste*100)+'%',f.order.toFixed(2)])
    },
    openings:{
      columns:[ref,level,space,t('通往','To'),code,type,t('距邊起點 mm','Edge offset mm'),t('寬 mm','W mm'),height,
        t('底高 mm','Sill mm'),t('頂高 mm','Head mm')],
      widths:[11,7,14,13,7,9,11,7,7,7,7],
      rows:m.openings.map(o => [o.id,storey(m,o.level,t),room(o.room),room(o.to),o.code,names[o.kind],
        mm(o.at),mm(o.width),mm(o.height),mm(o.sill),mm(o.sill+o.height)])
    },
    services:{
      columns:[ref,level,space,type,t('東 mm','East mm'),t('南 mm','South mm'),t('離地 mm','Above floor mm'),t('位置代號','Point ID')],
      widths:[7,8,16,10,10,10,13,26],
      rows:m.points.map(p => [p.code,storey(m,rooms.get(p.room).level,t),room(p.room),names[p.kind],
        mm(p.at[0]),mm(p.at[2]),mm(p.at[1]-rooms.get(p.room).y),p.id])
    },
    shopping:{
      columns:[ref,space,t('品名','Item'),t('型號','Asset ID'),t('顏色','Tint'),t('數量','Qty'),t('授權','Licence'),
        t('來源','Source'),t('作者','Credit'),t('連結','URL')],
      widths:[6,12,14,14,8,5,10,10,10,11],
      rows:m.shopping.map(s => [s.code,room(s.room),t(s.zh,s.en) || s.en || s.zh || s.asset,
        s.asset,s.tint,s.quantity,s.licence,s.source,s.credit,s.url])
    }
  }
}

function field(value) {
  let s = String(value ?? '')
  if (typeof value==='string' && /^\s*[=+@-]/.test(s)) s = "'"+s
  return '"'+s.replaceAll('"','""')+'"'
}

export function csv(table,credits='',script=s=>s) {
  const rows = [table.columns.concat('Note'),...table.rows.map(row => row.concat(notice))]
  return rows.map((row,i) => {
    const values=script(row.map(field).join(','))
    return credits ? values+','+field(i===0 ? (table.rows.length?'Credits':'Credits · '+credits) : i===1?credits:'') : values
  }).join('\r\n')+'\r\n'
}
