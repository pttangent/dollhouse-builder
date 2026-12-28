import {attribution,cc0} from '../../web/core/credits.js'
// JSON lines, also usable directly: see examples/README.md.
import {createInterface} from 'node:readline'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import * as core from '../../web/core/index.js'
import {start} from '../../web/agent.js'
import {questions,normalizeBrief} from '../../web/core/design/brief.js'
import {daylight} from '../../web/core/design/daylight.js'
import {compare,learn} from '../../web/core/design/preferences.js'
import {preview,comparison} from './preview.mjs'
import {glb,meshes} from './meshes.mjs'

const moduleURL=process.argv[2]?pathToFileURL(process.argv[2]):new URL('../../web/core/design/index.js',import.meta.url)
let designAPI
async function design(){
  if(!designAPI){
    if(!existsSync(moduleURL)) throw Error('The design module is unavailable. Check web/core/design/index.js.')
    designAPI=await import(moduleURL.href)
  }
  return designAPI
}
const files={}
function read(name){
  const path=new URL('../../web/public/'+name+'.json',import.meta.url),mtime=statSync(path).mtimeMs
  if(files[name]?.mtime!==mtime) files[name]={mtime,data:JSON.parse(readFileSync(path))}
  return files[name].data
}
function checked(res){
  if(!res.ok) throw Object.assign(Error(res.error),{hint:res.hint,problems:res.problems})
  return res
}

function normalize(p){
  if(!Array.isArray(p?.rooms)) throw Error('Expected a plan with rooms')
  for(const [k,n] of Object.entries({rooms:512,items:1024,openings:2048,stairs:128,levels:32,points:4096})){
    if(p[k]!==undefined&&(!Array.isArray(p[k])||p[k].length>n)) throw Error('Invalid or excessive '+k)
  }
  if(p.rooms?.some(r=>r.poly?.length>1024)) throw Error('Too many corners')
  return core.normalize(p)
}

async function run({op,plan,brief={},args={},plans,commands}){
  const catalogue=read('catalogue'),finishes=read('finishes')
  const cat=brief.licence==='CC0'?{...catalogue,items:catalogue.items.filter(cc0)}:catalogue
  if(op==='interview'){
    const b=normalizeBrief(brief),qs=questions(brief).slice(0,5)
    return {understood:{who:b.who,wishes:b.wishes,computers:b.computers,accessibility:b.accessible},
      brief,questions:qs,defaults:Object.fromEntries(qs.map(q=>[q.key,q.default]))}
  }
  if(op==='catalogue'||op==='edit'||op==='suggest'){
    const api=await start({apply(){}},{catalogue:op==='suggest'?cat:catalogue,finishes,plan})
    if(op==='catalogue') return checked(await api.catalogue(args))
    const help=await api.help()
    if(help.loadError) throw Error(help.loadError.error)
    if(op==='suggest') return checked(await api.suggest(args))
    const {ids,problems}=checked(await api.do(commands))
    return {plan:normalize(checked(await api.get()).plan),problems,ids}
  }
  if(op==='normalize') return normalize(plan)
  if(op==='houses'){
    const root=new URL('../../',import.meta.url),{houses}=JSON.parse(readFileSync(new URL('web/plans/houses.json',root)))
    if(!args.house) return {houses}
    const found=houses.find(h=>h.id===args.house)
    if(!found) throw Error('No show house '+args.house+'. Choose '+houses.map(h=>h.id).join(', '))
    return {...found,draft:JSON.parse(readFileSync(new URL(found.draft,root))),plan:normalize(JSON.parse(readFileSync(new URL('web/'+found.plan,root))))}
  }
  if(op==='build'||op==='mend'){
    const result=op==='build'?core.arrange(args.draft,{catalogue:cat,sets:read('sets')}):core.mend(normalize(plan),{catalogue})
    if(result.error) throw Error(result.error)
    return {...result,plan:normalize(result.plan),summary:core.describe(result.plan,catalogue)}
  }
  if(op==='preview') return preview(plan,catalogue,finishes,args)
  if(op==='comparison') return comparison(plans,catalogue,finishes)
  if(op==='glb') return glb((await meshes(plan,catalogue,finishes)).parts,attribution(plan,catalogue,finishes)).toString('base64')
  if(op==='shell') return core.shell(plan,finishes)
  if(op==='describe') return core.describe(plan,catalogue)
  if(op==='daylight') return daylight(plan,catalogue,args)
  if(op==='check'){
    const result={problems:core.check(plan,catalogue),summary:core.describe(plan,catalogue)}
    if(plan.rooms.length&&existsSync(moduleURL)){
      const api=await design()
      if(api.score) result.scores=await api.score(plan,brief,catalogue,finishes)
    }
    return result
  }
  if(op==='learn'){
    const next=learn(brief,{...args,liked:plans[0],disliked:plans[1]})
    next.keep=[...new Set([...(brief.keep??[]),...(args.keep??[])])]
    return next
  }
  const api=await design()
  function proposal(result){
    if(!result?.plan&&!result?.rooms) throw Error(result?.reason??result?.error??'No layout fits this brief')
    const p=normalize(result.plan??result)
    const {id,name,idea,gives=[],costs=[],why=[],unmet=[]}=result
    const scores=result.scores??api.score?.(p,brief,cat,finishes)
    return {option:id,name:name??p.name,idea,gives,costs,why,unmet,plan:p,
      scores,problems:core.check(p,catalogue),summary:core.describe(p,catalogue)}
  }
  if(op==='options'){
    const {count=3}=args
    const options=count===1&&!plan?[await api.design(brief,cat,finishes)]:
      await api.options(brief,{count,catalogue:cat,finishes,base:plan},cat,finishes)
    if(!options.length) throw Error('No options fit this brief')
    const rows=options.slice(0,count).map(proposal)
    return {options:rows,comparisons:rows.slice(1).map((r,i)=>({a:0,b:i+1,...compare(rows[0].plan,r.plan)}))}
  }
  if(op==='revise') return proposal(await api.revise(plan,brief,args,cat,finishes))
  if(op==='mix') return proposal(await api.mix(plans[0],plans[1],args,brief,cat,finishes))
  throw Error('Unknown worker action')
}
const binary=(_,v)=>ArrayBuffer.isView(v)?Buffer.from(v.buffer,v.byteOffset,v.byteLength).toString('base64'):v
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  try{
    const result=await run(JSON.parse(line))
    process.stdout.write(JSON.stringify({result},binary)+'\n')
  }catch(e){
    process.stdout.write(JSON.stringify({error:(e.path?e.path+' · ':'')+e.message,hint:e.hint,problems:e.problems})+'\n')
  }
}
