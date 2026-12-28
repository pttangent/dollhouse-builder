// What happened in a house, one numbered line each, so that an agent that comes by now and then asks only for what is new.
export const KEPT=400
const brief=room=>({people:Object.fromEntries(Object.values(room.people).map(p=>[p.id,{name:p.name,status:p.status,what:p.doing?.what,thing:p.doing?.thing,since:p.since,gesture:p.gesture?.at,look:p.kind+JSON.stringify(p.colours)}])),
  said:room.said.at(-1)?.at??0,saidBy:room.said.length,mail:new Set(room.mail.map(m=>m.id)),errands:new Set((room.errands??[]).map(e=>e.id)),plan:room.plan,knocks:new Set(Object.keys(room.knocks))})
export const glance=brief
export function record(before,room,now) {
  const was=before,is=brief(room),log=room.log??=[]
  const add=e=>log.push({n:room.count=(room.count??0)+1,at:now,...e})
  for (const [id,p] of Object.entries(is.people)) {
    const old=was.people[id],who={who:id,name:p.name}
    if (!old) {add({kind:'came',...who});continue}
    if (p.status!==old.status) add({kind:'status',...who,text:p.status})
    if (p.look!==old.look) add({kind:'look',...who})
    if (p.what && (p.what!==old.what || p.thing!==old.thing)) {
      const q=room.people[id],mates=Object.values(room.people).filter(o=>o.id!==id && o.doing?.what===p.what && o.doing.thing===p.thing).map(o=>o.name)
      add({kind:'activity',...who,activity:p.what,...(mates.length?{with:mates}:{}),...(q.mode && q.mode!=='auto'?{chosen:true}:{})})
    } else if (!p.what && p.since!==old.since) add({kind:'walked',...who})
    if (p.gesture && p.gesture!==old.gesture) {
      const g=room.people[id].gesture
      add({kind:'gesture',...who,gesture:g.name==='emote'?g.what:g.name,...(g.to?{to:g.to,to_name:room.people[g.to]?.name}:{})})
    }
  }
  for (const [id,p] of Object.entries(was.people)) if (!is.people[id]) add({kind:'left',who:id,name:p.name})
  for (const s of room.said) if (s.at>was.said || s.at===is.said && room.said.length>was.saidBy && s===room.said.at(-1)) add({kind:'said',who:s.who,name:s.name,text:s.text,by:s.by})
  // Only its reader ever sees this line
  for (const m of room.mail) if (!was.mail.has(m.id)) add({kind:'message',only:m.to,who:m.from,name:m.fromName,id:m.id,text:m.text,by:m.by,...(m.re?{reply_to:m.re}:{})})
  for (const e of room.errands??[]) if (!was.errands.has(e.id)) add({kind:'errand',only:e.from,id:e.id,to:e.to,to_name:e.toName,text:e.text})
  if (was.plan!==room.plan) add({kind:'house'})
  const host=Object.values(room.people).find(p=>p.host)
  for (const k of is.knocks) if (!was.knocks.has(k) && host) add({kind:'knock',only:host.id,name:room.knocks[k].look.name})
  if (log.length>KEPT) log.splice(0,log.length-KEPT)
}
// Without a number: only the number, to start from
export function since(room,id,from,muted=[]) {
  const last=room.count??0
  if (from==null) return {cursor:last,events:[]}
  const first=room.log?.[0]?.n??last+1
  return {cursor:last,...(from<first-1?{missed:first-1-from}:{}),
    events:(room.log??[]).filter(e=>e.n>from && (!e.only || e.only===id) && e.who!==id && !muted.includes(e.who)).map(({only,...e})=>e)}
}
