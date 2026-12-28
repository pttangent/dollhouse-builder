// A house with one resident to each person. The server that keeps it says who is asking; a name in the request never does.
import {EMOTES,KINDS,Refused,act,enter,found,looks,map,pass,tidy,waits} from './people.js'
import {glance,record} from './events.js'
import {hash} from './hash.js'

// What a resident can be set to, and what it does in the house then. Television: on the sofa, with nothing in the paws.
export const STATUS={auto:'auto',tv:'rest',reading:'read',work:'work',gaming:'play',sleep:'sleep',garden:'water',play:'dance',bath:'bath',eat:'eat',exercise:'exercise',out:'out'}
const BY_HAND=['auto','read','work','play','bath','exercise','sleep','out']
export const GESTURES=['wave',...Object.keys(EMOTES)]
const no=(code,message)=>{throw new Refused(code,message)}
const plain=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')

// store.read() gives {rev,data} or nothing. store.write(rev,data) saves only if rev is still the last one, and says whether it did.
export function household({store,plan,items,now=Date.now}) {
  let ways
  const net=()=>ways??=map(plan,{items}),mark=hash(plan)
  const mineOf=(room,key)=>key && Object.values(room.people).find(p=>p.key===key)
  async function load() {
    const row=await store.read()
    const room=row?JSON.parse(row.data):found({id:'space',name:plan.name,plan,now:now()})
    room.plan=plan
    // Furniture was moved since: everybody stands on the floor again
    if (room.mark!==mark) {
      const all=Object.values(room.people)
      for (const p of all) {
        delete p.way;delete p.doing;delete p.node
        let k=net().node(p.level,[p.at[0],p.at[2]])
        if (k<0) k=net().start(all.filter(q=>q!==p))
        if (k>=0) Object.assign(p,(({at,level})=>({at,level}))(net().spot(k)))
      }
      room.mark=mark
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
      const {plan:_,...kept}=room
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
    return {ok:true,viewer:{guest:!key,can_move_in:!!key && !me,resident:me?{id:me.id,name:me.name}:null},
      house:room.name,residents:Object.values(room.people).map(p=>({...person(p),mine:p===me})),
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
    const by=(name,args,who='person')=>act(room,net(),p.id,name,args,now(),who)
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
      try {return view((await change(room=>{if (waits(room,now())) pass(room,net(),now())})).room,key)} catch(e) {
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
        const p=enter(room,net(),look,key,now())
        if (a.position!=null) {
          const taken=Object.values(room.people).filter(q=>q!==p),{room:r,thing}=a.position
          const k=r!=null?net().room(String(r),taken):thing!=null?net().thing(String(thing),taken)?.node??-1:-1
          if (k<0) no('where','There is no place to stand there. Name a room or a thing in this house.')
          Object.assign(p,(({at,level})=>({at,level}))(net().spot(k)))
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
        if (a.leave) act(room,net(),p.id,'leave',{},now(),'person')
        else set(room,p,a)
      })
      return view(room,key)
    }),
    KINDS
  }
}
