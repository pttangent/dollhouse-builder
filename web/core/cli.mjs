import {readFileSync,existsSync} from 'node:fs'
import * as core from './index.js'

const [cmd,file,...args]=process.argv.slice(2)
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const data=name=>new URL('../public/'+name+'.json',import.meta.url)
try{
  if(!['check','describe','shell','resolve','hash','normalize'].includes(cmd)||!file)
    throw Error('Usage: node web/core/cli.mjs check|describe|shell|resolve|hash|normalize plan.json [--catalogue path]')
  const path=args.includes('--catalogue')?args[args.indexOf('--catalogue')+1]:data('catalogue')
  const plan=read(file==='-'?0:file)
  const lib=cmd==='shell'?(existsSync(data('finishes'))?read(data('finishes')):[]):(existsSync(path)||args.includes('--catalogue')?read(path):[])
  const result=core[cmd](plan,lib)
  console.log(JSON.stringify(result,(_,a)=>ArrayBuffer.isView(a)?Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64'):a))
}catch(e){
  console.error(JSON.stringify({path:e.path??file,message:e.message}))
  process.exitCode=1
}
