// Where the page's own files are. Beside these scripts and not beside the address: inside another app's page the address is about:srcdoc.
export const home=/^https?:/.test(import.meta.url)?new URL('./',import.meta.url):new URL(globalThis.document?.baseURI??'http://localhost/')

// Count decoded bytes too. A short link or compressed reply can expand far past its wire size.
export async function readBytes(stream,limit){
  const reader=stream.getReader(),chunks=[]
  let size=0
  while(true){
    const {done,value}=await reader.read()
    if(done) break
    size+=value.byteLength
    if(size>limit){
      await reader.cancel().catch(()=>{})
      throw Error('Data too large.')
    }
    chunks.push(value)
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}

export async function readJSON(response,limit){
  if(!response.body?.getReader) return response.json()
  const bytes=await readBytes(response.body,limit)
  return JSON.parse(new TextDecoder().decode(bytes))
}

// Ask, and ask again: after a while when nobody answers, a little later when the answer is no. The first good answer counts.
// A door that is asked for a hundred files at once turns some away, and lets them in a few seconds on.
export function patient(ask,{quiet=[8000,15000,30000,60000],pause=[500,2500,8000]}={}){
  return new Promise((yes,no)=>{
    let tries=0,over=false,timer,last=Error('no answer')
    const end=(f,v)=>{if(!over){over=true;clearTimeout(timer);f(v)}}
    const next=()=>{
      clearTimeout(timer)
      if(over) return
      if(tries>=quiet.length) return end(no,last)
      const n=tries++
      timer=setTimeout(next,quiet[n])
      Promise.resolve().then(()=>ask(n)).then(v=>end(yes,v),e=>{
        last=e
        if(e?.status===404||n>=pause.length) return end(no,e)
        if(!over&&n===tries-1){clearTimeout(timer);timer=setTimeout(next,pause[n])}
      })
    }
    next()
  })
}
// The same file under an address nobody is still waiting at
export const again=(url,n)=>n?url+(url.includes('?')?'&':'?')+'again='+n:url
const get=async(url,n)=>{
  const r=await fetch(again(url,n))
  if(!r.ok) throw Object.assign(Error(String(r.status)),{status:r.status})
  return r.arrayBuffer()
}

// kit/pull.py puts what the house needs at once into one file: how long the list is, the list {path:[from,size]}, the files.
let pack
const opened=()=>pack??=globalThis.document?.documentElement?.dataset?.pack==null?Promise.resolve():patient(n=>get(new URL('pack.bin',home).href,n)).then(all=>{
  const n=new DataView(all).getUint32(0,true)
  return {all,from:4+n,list:JSON.parse(new TextDecoder().decode(new Uint8Array(all,4,n)))}
}).catch(e=>{console.warn('pack.bin',e);return undefined})
export async function packed(path){
  const p=await opened(),at=p?.list[path]
  return at&&p.all.slice(p.from+at[0],p.from+at[0]+at[1])
}
// A file of the page itself
export const bytes=async path=>await packed(path)??patient(n=>get(new URL(path,home).href,n))
export async function own(path,limit=4*1024**2){
  try{
    const b=await bytes(path)
    if(b.byteLength>limit) throw Error('Data too large.')
    return JSON.parse(new TextDecoder().decode(b))
  }catch(e){throw Object.assign(Error(path+' · '+(e.message||e)),{status:e.status})}
}
