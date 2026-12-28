// A house with one resident to each person. The server that keeps it says who is asking; a name in the request never does.
import {EMOTES,KINDS,Refused,act,enter,found,looks,map,pass,tidy,waits} from './people.js'
import {glance,record} from './events.js'
import {hash} from './hash.js'
import {normalize} from './plan.js'

// What a resident can be set to, and what it does in the house then. Television: on the sofa, with nothing in the paws.
export const STATUS={auto:'auto',tv:'rest',reading:'read',work:'work',gaming:'play',sleep:'sleep',garden:'water',play:'dance',bath:'bath',eat:'eat',exercise:'exercise',out:'out'}
const BY_HAND=['auto','read','work','play','bath','exercise','sleep','out']
export const GESTURES=['wave',...Object.keys(EMOTES)]
const no=(code,message)=>{throw new Refused(code,message)}
const plain=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')

// store.read() gives {rev,data} or nothing. store.write(rev,data) saves only if rev is still the last one, and says whether it did.
// The first house is plan, until somebody who may build changes it. layouts: other houses to go on from, [{id,name,plan}].
const nets=new Map()
export function household({store,plan,items,layouts=[],now=Date.now}) {
  const first=hash(plan),stock=new Set(items.map(a=>a.id))
  // Working out where one can walk takes a while, and the house seldom changes
  function net(room) {
    let w=nets.get(room.mark)
    if (!w) {
      w=map(room.plan,{items})
      nets.set(room.mark,w)
      if (nets.size>4) nets.delete(nets.keys().next().value)
    }
    return w
  }
  // The floor may be elsewhere now: everybody stands on it again
  function settle(room) {
    const all=Object.values(room.people),ways=net(room)
    for (const p of all) {
      delete p.way;delete p.doing;delete p.node;delete p.wanted
      p.mode='auto'
      p.until=now()+2500
      let k=ways.node(p.level,[p.at[0],p.at[2]])
      if (k<0) k=ways.start(all.filter(q=>q!==p))
      if (k<0) no('no_floor','There is no floor left to stand on.')
      Object.assign(p,(({at,level})=>({at,level}))(ways.spot(k)))
    }
  }
  const OWNER='owner'
  const mayBuild=(room,key)=>{
    const b=room.build??{who:'me',ids:[]},me=mineOf(room,key)
    return !!key && (key===OWNER?b.who!=='nobody':!!me && (b.who==='everyone' || b.ids.includes(me.id)))
  }
  const mineOf=(room,key)=>key && Object.values(room.people).find(p=>p.key===key)
  async function load() {
    const row=await store.read()
    const room=row?JSON.parse(row.data):found({id:'space',name:plan.name,plan,now:now()})
    // A house that people changed stays as they left it, also when the space is made anew
    if (!room.own) {
      room.plan=plan
      const was=room.mark
      room.mark=first
      if (was && was!==first) {room.plan_rev=(room.plan_rev??0)+1;settle(room)}
    }
    return {rev:row?.rev??0,room}
  }
  // No transactions here: whoever comes second reads again and tries again
  async function change(fn) {
    for (let n=0;n<8;n++) {
      const {rev,room}=await load(),was=glance(room),result=fn(room)
      tidy(room,now())
      record(was,room,now())
      room.rev=rev+1
      const kept={...room}
      if (!room.own) delete kept.plan
      if (await store.write(rev,JSON.stringify(kept))) return {room,result}
      await new Promise(done=>setTimeout(done,5+Math.random()*20*(n+1)))
    }
    no('busy','Many people are here at once. Try again in a moment.')
  }
  const person=p=>({id:p.id,name:p.name,animal:p.kind,coat:p.colours,note:p.status,
    status:p.wanted && STATUS[p.wanted]===p.doing?.what?p.wanted:Object.keys(STATUS).find(s=>STATUS[s]===p.doing?.what)??'auto',
    activity:p.doing?.what??null,mode:p.mode??'auto',at:p.at,level:p.level,face:p.face,look:p.look,doing:p.doing,way:p.way,since:p.since,fetch:p.fetch,gesture:p.gesture,thought:p.thought})
  function view(room,key) {
    const me=mineOf(room,key),t=now()
    return {ok:true,viewer:{guest:!key,can_move_in:!!key && !me,resident:me?{id:me.id,name:me.name}:null,can_build:mayBuild(room,key),owner:key===OWNER},
      house:room.name,plan_rev:room.plan_rev??0,...(room.hands && t-room.hands.at<20000 && room.hands.key!==key?{building_now:room.people[room.hands.id]?.name??'owner'}:{}),residents:Object.values(room.people).map(p=>({...person(p),mine:p===me})),
      said:room.said.filter(s=>t-s.at<180000).map(({who,name,text,at})=>({who,name,text,at})),log:(room.log??[]).filter(e=>!e.only).slice(-40),rev:room.rev,now:t}
  }
  const known=key=>key || no('guest','Guests can look, not change anything. Open the house signed in with your own Muse account.')
  const free=(room,name,but)=>{
    if (!plain(name)) no('name','Use letters or digits in the name.')
    if (Object.values(room.people).some(p=>p!==but && plain(p.name)===plain(name))) no('name_taken','Somebody with that name lives here already. A name does not make you that person.')
  }
  const own=(p,a)=>{
    if (a.resident==null) return
    if (a.resident!==p.id && plain(String(a.resident))!==plain(p.name)) no('not_yours','That resident belongs to somebody else. You can only change your own.')
  }
  const wrap=async fn=>{
    try {return await fn()} catch(e) {
      if (!(e instanceof Refused)) throw e
      return {ok:false,code:e.code,message:e.message}
    }
  }
  function set(room,p,a) {
    const by=(name,args,who='person')=>act(room,net(room),p.id,name,args,now(),who)
    if (a.name!=null || a.animal!=null || a.coat!=null) {
      if (a.name!=null) free(room,a.name,p)
      by('look',{name:a.name,kind:a.animal,colours:a.coat})
    }
    if (a.note!=null) by('status',{text:a.note})
    if (a.say!=null) by('say',{text:a.say})
    if (a.think!=null) by('think',{text:a.think})
    if (a.stop) {delete p.wanted;by('stop',{})}
    if (a.position!=null) {delete p.wanted;by('go',a.position)}
    if (a.use!=null) {delete p.wanted;by('do',{thing:a.use})}
    if (a.join!=null) {delete p.wanted;by('do',{with:a.join})}
    if (a.status!=null) {
      if (!Object.hasOwn(STATUS,a.status)) no('status','Choose one of: '+Object.keys(STATUS).join(', ')+'.')
      const what=STATUS[a.status],hand=BY_HAND.includes(what)
      // What is not on the bar below is still the resident's own choice
      if (!hand) p.mode='auto'
      by('do',{what},hand?'person':'agent')
      p.wanted=a.status
    }
    if (a.gesture!=null) {
      const {name,to}=a.gesture
      if (!GESTURES.includes(name)) no('gesture','Choose one of: '+GESTURES.join(', ')+'.')
      by(name==='wave'?'wave':'emote',{...(name==='wave'?{}:{what:name}),...(to!=null?{to}:{})})
    }
  }
  return {
    getResidents:key=>wrap(async()=>{
      const {room}=await load(),t=now()
      if (!waits(room,t)) return view(room,key)
      // Time passes when somebody looks. If another reader was first, this one takes what that one made.
      try {return view((await change(room=>{if (waits(room,now())) pass(room,net(room),now())})).room,key)} catch(e) {
        if (!(e instanceof Refused)) throw e
        return view(room,key)
      }
    }),
    addMyResident:(key,a={})=>wrap(async()=>{
      known(key)
      const {room}=await change(room=>{
        const mine=mineOf(room,key)
        if (mine) no('one_each','You live here already, as '+mine.name+'. One person, one resident.')
        const look=looks({name:a.name,kind:a.animal,colours:a.coat})
        free(room,look.name)
        const p=enter(room,net(room),look,key,now())
        if (a.position!=null) {
          const taken=Object.values(room.people).filter(q=>q!==p),{room:r,thing}=a.position
          const k=r!=null?net(room).room(String(r),taken):thing!=null?net(room).thing(String(thing),taken)?.node??-1:-1
          if (k<0) no('where','There is no place to stand there. Name a room or a thing in this house.')
          Object.assign(p,(({at,level})=>({at,level}))(net(room).spot(k)))
        }
        const {note,say,status}=a
        set(room,p,{note,say,status})
      })
      return view(room,key)
    }),
    updateMyResident:(key,a={})=>wrap(async()=>{
      known(key)
      const {room}=await change(room=>{
        const p=mineOf(room,key)
        // Whose it is comes first: somebody without a resident learns the same about the others
        if (a.resident!=null && !p) no('not_yours','That resident belongs to somebody else. You can only change your own.')
        if (!p) no('no_resident','You have no resident here yet. Use addMyResident first.')
        own(p,a)
        if (!['name','animal','coat','note','say','think','stop','position','use','join','status','gesture','leave'].some(k=>a[k]!=null)) no('nothing','Say what to change.')
        if (a.leave) act(room,net(room),p.id,'leave',{},now(),'person')
        else set(room,p,a)
      })
      return view(room,key)
    }),
    getHouse:key=>wrap(async()=>{
      const {room}=await load()
      return {ok:true,plan:room.plan,plan_rev:room.plan_rev??0,can_build:mayBuild(room,key),can_go_back:!!room.back,layouts:layouts.map(({id,name,words})=>({id,name,...(words?{words}:{})}))}
    }),
    // A whole plan, one of the layouts, or back to the house before the last layout
    changeHouse:(key,a={})=>wrap(async()=>{
      known(key)
      if ([a.plan,a.layout,a.back].filter(x=>x!=null && x!==false).length!==1) no('nothing','Give one of: plan, layout, back.')
      let next
      if (a.layout!=null) next=layouts.find(l=>l.id===a.layout)?.plan??no('layout','No such layout. Choose one of: '+layouts.map(l=>l.id).join(', ')+'.')
      else if (a.plan!=null) {
        if (typeof a.plan!=='object' || JSON.stringify(a.plan).length>524288) no('plan','Send a house plan of up to 512 KB.')
        try {next=normalize(a.plan)} catch(e) {no('plan',String(e.message).slice(0,200))}
        const strange=[...new Set(next.items.map(i=>i.asset).filter(id=>!stock.has(id)))]
        if (strange.length) no('asset','This Space does not have: '+strange.slice(0,12).join(', ')+'. Pull it again with --add.')
        if (!next.rooms.length) no('no_floor','A house needs a room.')
      }
      const {room}=await change(room=>{
        if (!mayBuild(room,key)) no('no_building','You may not change this house. The owner of the Space decides who can.')
        if (a.base!=null && a.base!==(room.plan_rev??0)) no('changed','The house was changed in the meantime. Get it again first.')
        const t=now()
        // Two pairs of hands would undo each other
        if (room.hands && room.hands.key!==key && t-room.hands.at<20000) no('hands','Somebody else is changing the house. Wait a moment.')
        if (a.back) {
          if (!room.back) no('no_back','There is no house to go back to.')
          next=room.back
          delete room.back
        } else if (a.layout!=null) room.back=room.plan
        room.hands={key,id:mineOf(room,key)?.id,at:t}
        room.plan=next
        room.own=true
        room.mark=hash(next)
        room.name=next.name||room.name
        room.plan_rev=(room.plan_rev??0)+1
        settle(room)
      })
      return view(room,key)
    }),
    // Only the owner, or the owner's Muse. Moving in never gives this right by itself.
    setBuilding:(key,{who,resident,allow=true}={})=>wrap(async()=>{
      known(key)
      if (key!==OWNER) no('owner_only','Only the owner of this Space decides who may change the house.')
      const {room}=await change(room=>{
        const b=room.build??={who:'me',ids:[]}
        if (resident!=null) {
          const p=Object.values(room.people).find(p=>p.id===resident || plain(p.name)===plain(String(resident)))??no('who','Nobody here is called that.')
          b.ids=b.ids.filter(id=>id!==p.id)
          if (allow) b.ids.push(p.id)
          else if (b.who==='everyone') no('everyone','Everyone may build now. Say who: me first, then allow them one by one.')
        } else if (['nobody','me','everyone'].includes(who)) Object.assign(b,{who},who==='nobody'?{ids:[]}:{})
        else no('who','Say who: nobody, me or everyone. Or name a resident, with allow true or false.')
      })
      return {...view(room,key),can_build:Object.values(room.people).filter(p=>mayBuild(room,p.key)).map(p=>p.name)}
    }),
    KINDS
  }
}
