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

// A file of the page itself. The network can fail for a moment, or never answer at all, so ask three times and wait only so long.
export async function own(path,limit=4*1024**2){
  for(let n=0;;n++) try{
    const stop=new AbortController(),late=setTimeout(()=>stop.abort(),[8000,20000,45000][n])
    try{
      const r=await fetch(new URL(path,home),{signal:stop.signal,...(n?{cache:'reload'}:{})})
      if(!r.ok) throw Object.assign(Error(String(r.status)),{status:r.status})
      return await readJSON(r,limit)
    }catch(e){throw stop.signal.aborted?Error('no answer'):e}
    finally{clearTimeout(late)}
  }catch(e){
    if(n>1) throw Object.assign(Error(path+' · '+e.message),{status:e.status})
    await new Promise(done=>setTimeout(done,400*3**n))
  }
}
