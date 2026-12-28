const restricted=id=>/^(dc|dh|fs)-/.test(id)
export const cc0=a=>a?.licence==='CC0'&&!restricted(a.id)

// Rebuild from the library at export time. An imported manifest can be stale or forged.
export function attribution(plan,catalogue,finishes=[]){
  const assets=catalogue instanceof Map?catalogue:new Map((catalogue.items??catalogue).map(a=>[a.id,a]))
  const surfaces=new Map((finishes.finishes??finishes).map(a=>[a.id,a]))
  const ids=new Set([plan.trim,plan.outside?.ground,plan.outside?.wall,
    ...plan.rooms.flatMap(r=>[r.floor,r.wall,r.ceiling,...Object.values(r.walls??{})]),
    ...(plan.openings??[]).map(o=>o.trim)])
  if(plan.roof?.kind&&plan.roof.kind!=='none') ids.add(plan.roof.finish)
  const objects=new Set((plan.items??[]).map(i=>i.asset))
  const groups=new Map()
  let commercial=true
  for(const id of [...new Set([...ids,...objects])].filter(Boolean).sort()){
    const a=objects.has(id)?assets.get(id):surfaces.get(id)
    if(!a&&!objects.has(id)&&!restricted(id)) continue
    const nc=restricted(id)
    if(!cc0(a)) commercial=false
    const source=a?.source??'',credit=a?.credit??'',url=a?.url??''
    const licence=nc&&!a?.licence?.includes('NC')?'CC BY-NC 4.0':a?.licence||'?'
    const key=JSON.stringify([source,credit,licence,url])
    if(!groups.has(key)) groups.set(key,{source,credit,licence,url,ids:[]})
    groups.get(key).ids.push(id)
  }
  return {commercial,credits:[...groups.values()]}
}

export function creditText({commercial,credits}){
  const rows=credits.map(a=>[a.ids.join(', '),a.source,a.credit,a.licence,a.url].filter(Boolean).join(' · '))
  if(!commercial) rows.unshift('非商用 / Non-commercial use only')
  if(credits.some(a=>a.licence.includes('NC'))) rows.push('https://creativecommons.org/licenses/by-nc/4.0/')
  if(credits.some(a=>a.credit.includes('CC BY 4.0'))) rows.push('https://creativecommons.org/licenses/by/4.0/')
  return rows.join('\n')
}
