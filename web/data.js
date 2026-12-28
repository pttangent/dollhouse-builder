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
