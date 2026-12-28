// The same shared house on your own computer: node together/local.mjs [--port 5208]
// Only this computer can reach it. Put it online with wrangler, see together/README.md.
import {createServer} from 'node:http'
import {readFile,writeFile,rename,mkdir,rm,stat} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {Readable} from 'node:stream'
import {extname,join,normalize,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Room,ROOM,body,json,mcp,newRoom,roomOf,wrong} from './room.js'
import {Refused} from '../web/core/people.js'
import {page,safe} from './site.js'

const root=fileURLToPath(new URL('..',import.meta.url)),web=join(root,'web')
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8','.woff2':'font/woff2','.ktx2':'image/ktx2','.hdr':'application/octet-stream'}

export function serve({port=5208,folder=join(root,'data','together'),now}={}) {
  const rooms=new Map()
  let items
  const catalogue=async()=>items??=JSON.parse(await readFile(join(web,'public/catalogue.json'),'utf8'))
  function at(id) {
    if (!rooms.has(id)) {
      const file=join(folder,id+'.json')
      rooms.set(id,new Room({
        load:()=>readFile(file,'utf8').then(JSON.parse,e=>{if (e.code!=='ENOENT') throw e}),
        async save(room) {
          await mkdir(folder,{recursive:true,mode:0o700})
          await writeFile(file+'.new',JSON.stringify(room),{mode:0o600})
          await rename(file+'.new',file)
        },
        drop:()=>rm(file,{force:true})
      },catalogue,now))
    }
    return rooms.get(id)
  }
  async function answer(request) {
    const url=new URL(request.url)
    if (url.pathname==='/mcp') return mcp(request,(key,...rest)=>at(roomOf(key)).agent(key,...rest))
    if (url.pathname==='/api/rooms' && request.method==='POST') {
      const data=await body(request),id=newRoom()
      return json(await at(id).create(id,data),201)
    }
    const route=/^\/api\/rooms\/([^/]+)(\/[a-z]+)?$/.exec(url.pathname)
    if (route) {
      if (!ROOM.test(route[1])) throw new Refused('no_house','This house is not here. Check the link.',404)
      return at(route[1]).fetch(request,route[2]??'')
    }
    return null
  }
  const server=createServer(async(req,res)=>{
    const gone=new AbortController()
    res.on('close',()=>gone.abort())
    try {
      const host=req.headers.host??'',name=host.replace(/:\d+$/,'')
      // A page elsewhere must not reach this server through a borrowed name
      if (!['127.0.0.1','localhost','[::1]'].includes(name)) {res.writeHead(421).end();return}
      const url=new URL(req.url,'http://'+host)
      if (req.headers.origin && req.headers.origin!==url.origin) {res.writeHead(403).end();return}
      const request=new Request(url,{method:req.method,headers:Object.entries(req.headers).flatMap(([k,v])=>[v].flat().map(x=>[k,x])),signal:gone.signal,
        ...(['GET','HEAD'].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:'half'})})
      const out=/^\/(api\/|mcp$)/.test(url.pathname)?await answer(request).catch(wrong)??json({error:'Not found'},404):null
      if (out) {
        res.writeHead(out.status,Object.fromEntries(out.headers))
        if (out.body) Readable.fromWeb(out.body).on('error',()=>res.destroy()).pipe(res)
        else res.end()
        return
      }
      const file=normalize(join(web,decodeURIComponent(url.pathname)))+(url.pathname.endsWith('/')?'index.html':'')
      if (!file.startsWith(web+sep) || !['GET','HEAD'].includes(req.method)) {res.writeHead(404).end();return}
      const info=await stat(file).catch(()=>null)
      if (!info?.isFile()) {res.writeHead(404).end();return}
      const type=TYPES[extname(file).toLowerCase()]??'application/octet-stream'
      if (extname(file)==='.html') {
        res.writeHead(200,{'content-type':type,'cache-control':'no-cache',...safe}).end(page(await readFile(file,'utf8')))
        return
      }
      res.writeHead(200,{'content-type':type,'content-length':info.size,'cache-control':'no-cache','x-content-type-options':'nosniff'})
      req.method==='HEAD'?res.end():createReadStream(file).pipe(res)
    } catch(e) {
      if (!res.headersSent) res.writeHead(400)
      res.end()
    }
  })
  return new Promise((ok,bad)=>server.once('error',bad).listen(port,'127.0.0.1',()=>ok(server)))
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const i=process.argv.indexOf('--port'),server=await serve({port:i>0?+process.argv[i+1]:5208})
  console.log(`http://127.0.0.1:${server.address().port}/`)
}
