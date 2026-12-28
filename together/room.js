// One shared house behind HTTP. Web standard Request and Response only, so that Node and Cloudflare run it alike.
import * as people from '../web/core/people.js'
import {normalize} from '../web/core/plan.js'
import {tools,call,INSTRUCTIONS} from './tools.js'
import {glance,record} from '../web/core/events.js'

const {Refused,seen,act,map,tidy}=people
const MAX=1048576, PLAN=524288
export const ROOM=/^[a-f0-9]{24}$/
const OWN=/^dhp_[A-Za-z0-9_-]{43}$/, AGENT=/^dha_([a-f0-9]{24})_([A-Za-z0-9_-]{43})$/, INVITE=/^[A-Za-z0-9_-]{43}$/

export const token=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')
export const newRoom=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('')
export const digest=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('')
export const roomOf=key=>AGENT.exec(key)?.[1]
export const bearer=request=>/^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization')??'')?.[1]??''
export const json=(data,status=200,headers={})=>new Response(data===undefined?null:JSON.stringify(data),{status,
  headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...headers}})
export async function body(request,limit=MAX) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type')??'')) throw new Refused('type','Send application/json.',415)
  if (+(request.headers.get('content-length')??0)>limit) throw new Refused('size','That is too large.',413)
  const text=await request.text()
  if (text.length>limit) throw new Refused('size','That is too large.',413)
  let data
  try {data=JSON.parse(text)} catch {throw new Refused('json','Invalid JSON.')}
  if (!data || typeof data!=='object' || Array.isArray(data)) throw new Refused('json','Send an object.')
  return data
}
export const wrong=e=>{
  if (e instanceof Refused) return json({error:e.message,code:e.code},e.status)
  console.error(e)
  return json({error:'Something went wrong here.'},500)
}
function planned(input) {
  if (!input || typeof input!=='object' || JSON.stringify(input).length>PLAN) throw new Refused('plan','Send a house plan of up to 512 KB.')
  try {return normalize(input)} catch (e) {throw new Refused('plan',String(e.message).slice(0,200))}
}

export class Room {
  // store: {load(),save(room),drop()}. catalogue: async () => items
  constructor(store,catalogue,now=Date.now) {
    Object.assign(this,{store,catalogue,now,streams:new Set(),queue:Promise.resolve()})
  }
  async open() {
    this.room??=await this.store.load()
    if (!this.room) throw new Refused('no_house','This house is not here. Check the link.',404)
    return this.room
  }
  async ways() {
    if (this.known!==this.room.plan) {
      this.net=map(this.room.plan,await this.catalogue())
      this.known=this.room.plan
    }
    return this.net
  }
  // While anyone watches, time passes for those left to themselves
  async pass() {
    if (this.room && people.waits(this.room,this.now())) await this.change((room,ways)=>{
      if (people.waits(room,this.now())) people.pass(room,ways,this.now())
    }).catch(()=>{})
  }
  watch() {
    if (this.streams.size && !this.timer) {
      this.timer=setInterval(()=>this.pass(),2000)
      this.timer.unref?.()
    }
    if (!this.streams.size) {clearInterval(this.timer);this.timer=undefined}
  }
  // One change at a time. A change that fails leaves nothing behind.
  change(fn) {
    const done=this.queue.then(async()=>{
      const before=JSON.stringify(await this.open()),was=glance(this.room)
      try {
        const result=await fn(this.room,await this.ways())
        tidy(this.room,this.now())
        record(was,this.room,this.now())
        await this.store.save(this.room)
        this.tell()
        return result
      } catch(e) {
        const plan=this.room.plan
        this.room=JSON.parse(before)
        if (JSON.stringify(plan)===JSON.stringify(this.room.plan)) this.known=this.known===plan?this.room.plan:undefined
        throw e
      }
    })
    this.queue=done.catch(()=>{})
    return done
  }
  async create(id,data) {
    if (await this.store.load()) throw new Refused('taken','Try again.',409)
    const look=people.looks(data.person),plan=planned(data.plan),key='dhp_'+token()
    this.room=people.found({id,name:data.name||plan.name,plan,now:this.now()})
    let me
    try {
      me=people.enter(this.room,await this.ways(),look,await digest(key),this.now(),true)
    } catch(e) {this.room=undefined;throw e}
    await this.store.save(this.room)
    return {room:id,key,me:me.id}
  }
  who(hash) {return Object.values(this.room.people).find(p=>p.key===hash)}

  async join(data) {
    const look=people.looks(data.person),key='dhp_'+token(),hash=await digest(key)
    const pass=typeof data.invite==='string' && INVITE.test(data.invite) && await digest(data.invite)
    return this.change((room,ways)=>{
      const now=this.now(),invite=pass && Object.hasOwn(room.invites,pass) && room.invites[pass]
      if (invite && invite.until>now || room.door==='link') {
        const me=people.enter(room,ways,look,hash,now)
        if (invite) delete room.invites[pass]
        room.rev++
        return {key,me:me.id}
      }
      if (Object.keys(room.knocks).length>=people.LIMITS.knocks) throw new Refused('busy','Too many people are waiting at the door. Try later.',429)
      room.knocks['k'+room.next++]={look,key:hash,at:now}
      return {key,waiting:true}
    })
  }
  waiting(hash) {return Object.values(this.room.knocks).some(k=>k.key===hash)}

  view(hash) {
    const me=this.room && this.who(hash)
    return me?{event:'house',data:seen(this.room,me.id,this.now()),plan:this.room.plan}:
      this.room && this.waiting(hash)?{event:'waiting',data:{waiting:true}}:{event:'out',data:{out:true}}
  }
  tell() {for (const s of this.streams) this.push(s)}
  push(s) {
    const v=this.view(s.hash)
    try {
      // The plan is big and seldom new
      if (v.plan && v.plan!==s.plan) {
        s.plan=v.plan
        s.out.enqueue(line('plan',v.plan))
      }
      s.out.enqueue(line(v.event,v.data))
      if (v.event==='out') {this.streams.delete(s);clearInterval(s.beat);s.out.close()}
    } catch {this.streams.delete(s);clearInterval(s.beat)}
  }
  stream(hash,signal) {
    const s={hash}
    const stop=()=>{this.streams.delete(s);clearInterval(s.beat);this.watch()}
    const mine=[...this.streams].filter(x=>x.hash===hash)
    // A few tabs are fine
    if (mine.length>=4) {const old=mine[0];this.streams.delete(old);clearInterval(old.beat);try {old.out.close()} catch {}}
    const stream=new ReadableStream({
      start:out=>{
        s.out=out
        this.streams.add(s)
        s.beat=setInterval(()=>{try {out.enqueue(new TextEncoder().encode(':\n\n'))} catch {stop()}},25000)
        s.beat.unref?.()
        this.push(s)
        this.watch()
        this.pass()
      },
      cancel:stop
    })
    signal?.addEventListener('abort',stop)
    return new Response(stream,{headers:{'content-type':'text/event-stream','cache-control':'no-store','x-accel-buffering':'no'}})
  }

  async fetch(request,route) {
    try {
      if (route==='/join' && request.method==='POST') return json(await this.join(await body(request,4096)))
      await this.open()
      const key=bearer(request)
      if (!OWN.test(key)) throw new Refused('key','Come in through your own link.',401)
      const hash=await digest(key)
      if (!this.who(hash) && !this.waiting(hash)) throw new Refused('key','You are not in this house any more.',401)
      if (route==='/events' && request.method==='GET') return this.stream(hash,request.signal)
      const me=this.who(hash)
      if (!me) throw new Refused('waiting','You are still at the door.',403)
      if (route==='/do' && request.method==='POST') {
        const {action,args={}}=await body(request)
        return json(await this.byHand(me.id,action,args))
      }
      if (route==='/agent' && request.method==='POST') {
        const secret=token()
        const full='dha_'+this.room.id+'_'+secret,h=await digest(full)
        await this.change(room=>{room.people[me.id].agent={key:h,at:this.now(),seen:0};room.rev++})
        return json({key:full})
      }
      if (route==='/agent' && request.method==='DELETE') {
        await this.change(room=>{delete room.people[me.id].agent;room.rev++})
        return json({ok:true})
      }
      if (route==='' && request.method==='DELETE') {
        if (!me.host) throw new Refused('host_only','Only the person whose house this is can close it.',403)
        await this.close()
        return json({ok:true})
      }
      throw new Refused('route','Not found.',404)
    } catch(e) {return wrong(e)}
  }
  async close() {
    await this.queue
    this.room=undefined
    await this.store.drop()
    this.tell()
  }
  async byHand(id,action,args) {
    if (action==='invite') {
      const secret=token(),hash=await digest(secret)
      const made=await this.change((room,ways)=>act(room,ways,id,'invite',{name:args?.name,hash},this.now(),'person'))
      return {...made,invite:secret}
    }
    if (action==='house') {
      const plan=planned(args?.plan)
      return this.change(async room=>{
        const result=act(room,null,id,'house',{plan},this.now(),'person'),ways=await this.ways()
        // Whoever stood where a wall is now steps aside
        for (const p of Object.values(room.people)) {
          let k=ways.node(p.level,[p.at[0],p.at[2]])
          if (k<0) k=ways.start(Object.values(room.people).filter(q=>q!==p))
          if (k<0) throw new Refused('no_floor','There is no floor left to stand on.',409)
          const {at,level}=ways.spot(k)
          Object.assign(p,{at,level})
        }
        return result
      })
    }
    return this.change((room,ways)=>act(room,ways,id,action,args,this.now(),'person'))
  }

  // ---- an agent's side
  async agent(key,method,params) {
    await this.open().catch(()=>{})
    if (method==='tools/call') await this.pass()
    const hash=await digest(key),me=this.room && Object.values(this.room.people).find(p=>p.agent?.key===hash)
    if (!me) return {out:true}
    if (method===null) return {}
    if (method==='tools/list') return {result:{tools}}
    if (method!=='tools/call') return {result:{}}
    const t=tools.find(t=>t.name===params?.name)
    if (!t) return {error:{code:-32602,message:'Unknown tool. Call tools/list.'}}
    try {
      const data=await call(this,me.id,t,params.arguments??{})
      const {png,...rest}=data??{}
      return {result:{structuredContent:rest,content:[{type:'text',text:JSON.stringify(rest)},...(png?[{type:'image',data:png,mimeType:'image/png'}]:[])]}}
    } catch(e) {
      if (!(e instanceof Refused)) throw e
      return {result:{isError:true,structuredContent:{refused:e.code,message:e.message},content:[{type:'text',text:e.message}]}}
    }
  }
}
const line=(event,data)=>new TextEncoder().encode('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')

// ---- MCP over HTTP: the handshake revisions and 2026-07-28, which has no handshake
const NEW='2026-07-28',OLD=['2025-11-25','2025-06-18','2025-03-26'],ALL=[NEW,...OLD]
const VERSION='io.modelcontextprotocol/protocolVersion',CAPS='io.modelcontextprotocol/clientCapabilities'
const INFO={name:'dollhouse-together',title:'Doll house, together',version:'1.0.0'}
const plain=v=>v && typeof v==='object' && !Array.isArray(v)
export async function mcp(request,ask) {
  const url=new URL(request.url),origin=request.headers.get('origin')
  const fail=(id,code,message,status=200,data,headers)=>json({jsonrpc:'2.0',id:id??null,error:{code,message,...(data?{data}:{})}},status,headers)
  if (origin && origin!==url.origin) return fail(null,-32600,'Origin not allowed',403)
  if (request.method!=='POST') return new Response('This address is for an agent. Add it as a custom connector.\n',{status:405,headers:{allow:'POST','cache-control':'no-store'}})
  const key=bearer(request)
  const locked=()=>fail(null,-32001,'Send Authorization: Bearer <your doll house key>',401,undefined,{'www-authenticate':'Bearer realm="dollhouse"'+(key?', error="invalid_token"':'')})
  if (!AGENT.test(key) || (await ask(key,null)).out) return locked()
  const text=await request.text()
  if (text.length>65536) return fail(null,-32600,'Request too large',413)
  let m
  try {m=JSON.parse(text)} catch {return fail(null,-32700,'Parse error',400)}
  if (!plain(m) || m.jsonrpc!=='2.0') return fail(null,-32600,'Send one JSON-RPC 2.0 message.',400)
  const {id,method,params}=m
  if (id!=null && !['string','number'].includes(typeof id)) return fail(null,-32600,'Invalid id',400)
  const head=request.headers.get('mcp-protocol-version'),meta=plain(params?._meta)?params._meta:{},said=meta[VERSION]
  for (const v of [head,said]) if (v!=null && !ALL.includes(v)) return fail(id,-32022,'Unsupported protocol version',400,{supported:ALL,requested:String(v).slice(0,40)})
  if (said && head!==said) return fail(id,-32020,'MCP-Protocol-Version does not match _meta',400)
  if (method===undefined && (m.result!==undefined || m.error!==undefined)) return head===NEW?fail(null,-32600,'Clients send no responses in '+NEW,400):new Response(null,{status:202})
  if (typeof method!=='string') return fail(id,-32600,'Provide a method.',400)
  if (id==null) return method.startsWith('notifications/')?new Response(null,{status:202}):fail(null,-32600,'A request needs an id.',400)
  const now=head===NEW && !(method==='initialize' && !said)
  if (now) {
    if (!said || !plain(meta[CAPS])) return fail(id,-32602,`_meta needs ${VERSION} and ${CAPS}`,400)
    if (request.headers.get('mcp-method')!==method) return fail(id,-32020,'Mcp-Method does not match the method',400)
    if (method==='tools/call' && named(request.headers.get('mcp-name'))!==params?.name) return fail(id,-32020,'Mcp-Name does not match params.name',400)
  }
  let out
  const about={capabilities:{tools:{listChanged:false}},instructions:INSTRUCTIONS}
  if (method==='initialize' && !now) out={result:{protocolVersion:OLD.includes(params?.protocolVersion)?params.protocolVersion:OLD[0],serverInfo:INFO,...about}}
  else if (method==='server/discover' && now) out={result:{supportedVersions:ALL,...about}}
  else if (method==='ping' && !now) out={result:{}}
  else if (['tools/list','tools/call'].includes(method)) out=await ask(key,method,params)
  else return fail(id,-32601,'Method not found: '+method.slice(0,60),now?404:200)
  if (out.out) return locked()
  if (out.error) return json({jsonrpc:'2.0',id,error:out.error})
  return json({jsonrpc:'2.0',id,result:now?{...out.result,resultType:'complete',_meta:{'io.modelcontextprotocol/serverInfo':INFO},
    ...(method==='tools/call'?{}:{ttlMs:300000,cacheScope:'public'})}:out.result})
}
function named(v) {
  const b=/^=\?base64\?([A-Za-z0-9+/]*={0,2})\?=$/.exec(v??'')
  try {return b?new TextDecoder().decode(Uint8Array.from(atob(b[1]),c=>c.charCodeAt(0))):v} catch {return null}
}
