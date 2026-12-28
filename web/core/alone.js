// A house where nobody else has a key: the same rules, run by the page itself. Everyone who lives there belongs to whoever looks on.
import {act,enter,found,looks,map,pass,seen,waits,LIMITS} from './people.js'
import {glance,record} from './events.js'

export function alone({plan,items,saved=[],tell,keep,now=Date.now}) {
  const room=found({id:'here',name:plan.name,plan,now:now()})
  let ways,timer,me
  const settle=()=>{ways=map(room.plan,items)}
  settle()
  const change=fn=>{
    const was=glance(room),done=fn()
    record(was,room,now())
    say()
    return done
  }
  const say=()=>{
    if (!me) return
    keep?.(Object.values(room.people).map(({name,kind,colours,status,mode})=>({name,kind,colours,status,mode})))
    tell({...seen(room,me,now()),all:true})
  }
  function add(look) {
    return change(()=>{
      const p=enter(room,ways,looks(look),null,now(),!Object.keys(room.people).length)
      if (typeof look.status==='string') p.status=look.status.slice(0,LIMITS.status)
      if (look.mode) p.mode=look.mode
      me??=p.id
      return p
    })
  }
  for (const p of saved) try {add(p)} catch {}
  return {
    room,add,
    get empty() {return !Object.keys(room.people).length},
    do(action,args={},who=me) {
      const p=room.people[who]
      // One hand moves them all: nobody else has to be spared
      if (p) p.acts=[]
      return change(()=>act(room,ways,who,action,args,now(),'person'))
    },
    be(id) {if (room.people[id]) {me=id;say()}},
    remove(id) {change(()=>{delete room.people[id];if (me===id) me=Object.keys(room.people)[0]});if (!me) keep?.([])},
    plan(next) {
      if (next===room.plan) return
      const all=Object.values(room.people)
      room.plan=next
      room.name=next.name||room.name
      settle()
      const t=now()
      for (const p of all) {
        delete p.way;delete p.doing;delete p.node
        p.until=t+1500
        let k=ways.node(p.level,[p.at[0],p.at[2]])
        if (k<0) k=ways.start(all.filter(q=>q!==p))
        if (k>=0) Object.assign(p,(({at,level})=>({at,level}))(ways.spot(k)))
      }
      say()
    },
    ways:()=>ways,
    start() {
      timer??=setInterval(()=>{if (!document.hidden && waits(room,now())) change(()=>pass(room,ways,now()))},1000)
      say()
    },
    stop() {clearInterval(timer);timer=undefined}
  }
}
