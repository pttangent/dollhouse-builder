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

// kit/pull.py puts what the house needs at once into one file: how long the list is, the list, the files.
// The list: {files:{path:[from,size]},also:{path:the pack it is in}}.
// A page inside another app may be allowed its scripts and forbidden every fetch. So each pack is there a second time, as a script.
const version=globalThis.document?.documentElement?.dataset?.pack,stamped=url=>new URL(url+(version&&'?v='+version),home).href
const opening=all=>{
  const n=new DataView(all).getUint32(0,true)
  return {all,from:4+n,...JSON.parse(new TextDecoder().decode(new Uint8Array(all,4,n)))}
}
const told=new Map()
const script=(name,n)=>new Promise((yes,no)=>{
  globalThis.dollhousePack=(name,text)=>told.set(name,text)
  const s=document.createElement('script')
  s.src=again(stamped(name+'.js'),n)
  s.onload=()=>{
    const text=told.get(name)
    s.remove();told.delete(name)
    text?yes(opening((Uint8Array.fromBase64?.(text)??Uint8Array.from(atob(text),c=>c.charCodeAt(0))).buffer)):no(Error(name+'.js is empty'))
  }
  s.onerror=()=>{s.remove();no(Error(name+'.js'))}
  document.head.append(s)
})
// True once the scripts had to bring what a fetch did not
export const route={scripts:false}
let pack
const opened=()=>pack??=version==null?Promise.resolve():new Promise(done=>{
  let left=2,timer,asked=false
  const lost=e=>{console.warn('pack',e);if (!--left) done(undefined)}
  const other=()=>{if (!asked) {asked=true;patient(n=>script('pack',n)).then(p=>{if (pack) {route.scripts=true;done(p)}},lost)}}
  timer=setTimeout(other,6000)
  patient(async n=>{try {return await get(again(stamped('pack.bin'),n),0)} catch (e) {other();throw e}}).then(b=>{clearTimeout(timer);if (!asked) left=1;done(opening(b))}).catch(e=>{other();lost(e)})
})
const others=new Map()
const cut=(p,path)=>{const at=p?.files[path];return at&&p.all.slice(p.from+at[0],p.from+at[0]+at[1])}
export async function packed(path){
  const p=await opened(),here=cut(p,path)
  if(here||!route.scripts) return here
  const name=p?.also[path]
  if(!name) return
  if(!others.has(name)) others.set(name,patient(n=>script(name,n)).catch(e=>{others.delete(name);console.warn(name,e)}))
  return cut(await others.get(name),path)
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
