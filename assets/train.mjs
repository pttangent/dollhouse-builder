// Writes the train's own things as .glb files, many at a time:  node assets/train.mjs OUTDIR room id,id,id
// Only reads the train: its catalogue tool (tools/catalogue) finds the pieces, this opens each room once.
import {writeFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const root=fileURLToPath(new URL('../../',import.meta.url)),[out,room,ids]=process.argv.slice(2)
const {chromium}=await import(root+'node_modules/playwright/index.mjs'),{createServer}=await import(root+'node_modules/vite/dist/node/index.js'),{ROOMS}=await import(root+'tools/catalogue/objects.mjs')
mkdirSync(out,{recursive:true});const r=ROOMS.find(q=>q.id===+room),want=ids.split(',')
const things=r.list.filter(e=>want.includes(e[0])).map(([id,name,kind,at,pick,more={}])=>({id,name,kind,at,pick,room:r.id,...more}))
const server=await createServer({root,cacheDir:tmpdir()+'/dh-vite-'+room,logLevel:'error',server:{port:0,hmr:false,watch:null}});await server.listen()
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']}),p=await browser.newPage({viewport:{width:640,height:360}});p.on('pageerror',e=>console.log('page:',e.message))
const aside=r.closed||r.raw;await p.goto(server.resolvedUrls.local[0].replace(/\/$/,'')+'/?study&capture&dpr=1&room='+(aside?10:r.id));await p.waitForSelector('body[data-drawn=true]',{timeout:180000,state:'attached'})
await p.evaluate(async([a,b,c])=>{window.cat=await import('/tools/catalogue/page.js');await cat.open(a,b,c)},[r.id,!!r.closed,!!r.raw])
for(const e of things){const g=await p.evaluate(e=>cat.glb(e).catch(x=>({error:x.message})),e);if(g.error){console.log('MISSING',e.id,g.error);continue}
  writeFileSync(`${out}/${e.id}.glb`,Buffer.from(g.data,'base64'));console.log(e.id,g.size.join('x'),g.triangles,(g.data.length*.75/1024|0)+'kB')}
await browser.close();await server.close();process.exit(0)
