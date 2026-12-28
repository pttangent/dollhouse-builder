// Cloudflare: one Durable Object holds one house. Pages come from the static assets.
import {DurableObject} from 'cloudflare:workers'
import {Room,ROOM,body,json,mcp,newRoom,roomOf,wrong,bearer} from './room.js'
import {Refused} from '../web/core/people.js'
import {page,safe} from './site.js'

const IDLE=60*86400000
export class House extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env)
    let items
    const store={
      load:async()=>(await ctx.storage.get('room'))??undefined,
      // An empty house is cleared away
      save:async room=>{await ctx.storage.put('room',room);await ctx.storage.setAlarm(Date.now()+IDLE)},
      drop:()=>ctx.storage.deleteAll()
    }
    this.room=new Room(store,async()=>items??=await (await env.ASSETS.fetch('https://assets.local/public/catalogue.json')).json())
  }
  create(id,data) {return this.room.create(id,data).then(ok=>({ok}),e=>({error:e.message,code:e.code,status:e.status??500}))}
  agent(key,method,params) {return this.room.agent(key,method,params)}
  fetch(request) {return this.room.fetch(request,new URL(request.url).pathname.replace(/^\/api\/rooms\/[a-f0-9]+/,''))}
  async alarm() {await this.room.close()}
}

export default {
  async fetch(request,env) {
    try {
      const url=new URL(request.url),at=id=>env.HOUSE.get(env.HOUSE.idFromName(id))
      const limited=async(what,many)=>{
        const who=request.headers.get('cf-connecting-ip')??'local'
        if (many && !(await many.limit({key:what+who})).success) throw new Refused('slow_down','Too many requests. Try again in a minute.',429)
      }
      if (url.pathname==='/mcp') {
        const key=bearer(request)
        if (env.CALLS && key && !(await env.CALLS.limit({key:key.slice(0,40)})).success) return json({jsonrpc:'2.0',id:null,error:{code:-32000,message:'Too many calls. Slow down.'}},429,{'retry-after':'10'})
        return mcp(request,async(k,...rest)=>at(roomOf(k)).agent(k,...rest))
      }
      if (url.pathname==='/api/rooms' && request.method==='POST') {
        await limited('new',env.DOORS)
        const data=await body(request)
        // With MAKE_KEY set, only people who know it can open a house
        if (env.MAKE_KEY && data.pass!==env.MAKE_KEY) throw new Refused('pass','This site asks for a password to open a new house.',403)
        const id=newRoom(),made=await at(id).create(id,data)
        if (!made.ok) return json({error:made.error,code:made.code},made.status)
        return json(made.ok,201)
      }
      const route=/^\/api\/rooms\/([^/]+)(\/[a-z]+)?$/.exec(url.pathname)
      if (route) {
        if (!ROOM.test(route[1])) throw new Refused('no_house','This house is not here. Check the link.',404)
        if (route[2]==='/join') await limited('join',env.DOORS)
        return at(route[1]).fetch(request)
      }
      if (url.pathname.startsWith('/api/')) return json({error:'Not found'},404)
      const file=await env.ASSETS.fetch(request)
      if (!/text\/html/.test(file.headers.get('content-type')??'')) return file
      const headers=new Headers({...Object.fromEntries(file.headers),...safe})
      for (const h of ['etag','content-length']) headers.delete(h)
      return new Response(page(await file.text()),{status:file.status,headers})
    } catch(e) {return wrong(e)}
  }
}
