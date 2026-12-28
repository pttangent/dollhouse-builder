// Things people ask for by name. Each is placed, or the answer says that it is not there.
const things={
  kotatsu:[/kotatsu|被炉|被爐|暖桌/i,/kotatsu/i,'living'],
  futon:[/\bfutons?\b|地铺|地鋪|布団|日式床垫|日式床墊/i,/futon/i,'bedroom'],
  tatami:[/tatami|榻榻米|塌塌米/i,/tatami/i,'bedroom'],
  screen:[/shoji|folding screen|屏风|屏風|障子/i,/shoji/i,'living','bedroom'],
  piano:[/piano|钢琴|鋼琴/i,/upright piano/i,'living','study'],
  fireplace:[/fire ?place|壁炉|壁爐/i,/fireplace/i,'living'],
  bathtub:[/bath ?tub|soaking bath|浴缸|泡澡/i,/bathtub|soaking bath/i,'bathroom'],
  rockingchair:[/rocking chair|摇椅|搖椅/i,/^rocking chair/i,'living','bedroom'],
  telescope:[/telescope|望远镜|望遠鏡/i,/telescope/i,'study','bedroom','living'],
  arcade:[/arcade|街机|街機/i,/arcade/i,'living'],
  clock:[/grandfather clock|落地钟|落地鐘|老爷钟|老爺鐘/i,/grandfather clock/i,'hall','living'],
  dartboard:[/dart ?board|飞镖|飛鏢/i,/dartboard/i,'living','study'],
  bicycle:[/bicycle|\bbikes?\b|脚踏车|腳踏車|自行车|自行車|单车|單車/i,/bicycle/i,'hall','living']
}
const refused=/(?:\b(?:no|not|without|don'?t (?:want|need|have))(?: an?| any| the)?|不要|不用|别放|別放|不想要|没有|沒有)\s*\S{0,3}$/i
export function named(text){
  return Object.keys(things).filter(k=>{
    const m=text.match(things[k][0])
    return m&&!refused.test(text.slice(0,m.index))
  }).map(key=>({key,said:text.match(things[key][0])[0]}))
}
export const pattern=key=>things[key][1]
export const homes=key=>things[key].slice(2)
