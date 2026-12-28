// Same key ordering and numeric spelling as server/package.py.
function canonical(v){
  if(Array.isArray(v)) return '['+v.map(canonical).join(',')+']'
  if(v&&typeof v==='object'){
    const keys=Object.keys(v).filter(k=>k!=='name'&&k!=='on_state'&&k!=='render'&&v[k]!==undefined).sort()
    return '{'+keys.map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'
  }
  return JSON.stringify(v)
}

// Synchronous SHA-256 also works on a local HTTP origin without SubtleCrypto.
const K=new Uint32Array(64), initial=new Uint32Array(8)
for(let n=2,i=0;i<64;n++){
  let prime=true
  for(let d=2;d*d<=n;d++) if(n%d===0) prime=false
  if(prime){
    if(i<8) initial[i]=Math.sqrt(n)*2**32
    K[i++]=Math.cbrt(n)*2**32
  }
}
const rot=(n,k)=>n>>>k|n<<(32-k)
export function hash(plan){
  const bytes=new TextEncoder().encode(canonical(plan))
  const data=new DataView(new ArrayBuffer(Math.ceil((bytes.length+9)/64)*64))
  new Uint8Array(data.buffer).set(bytes)
  data.setUint8(bytes.length,128)
  data.setBigUint64(data.byteLength-8,BigInt(bytes.length)*8n)
  const sums=initial.slice(),w=new Uint32Array(64)
  for(let pos=0;pos<data.byteLength;pos+=64){
    let [a,b,c,d,e,f,g,h]=sums
    for(let i=0;i<64;i++){
      const x=w[i-15],y=w[i-2]
      w[i]=i<16?data.getUint32(pos+4*i):w[i-16]+(rot(x,7)^rot(x,18)^x>>>3)+w[i-7]+(rot(y,17)^rot(y,19)^y>>>10)
      const t=h+(rot(e,6)^rot(e,11)^rot(e,25))+(e&f^~e&g)+K[i]+w[i]
      const u=(rot(a,2)^rot(a,13)^rot(a,22))+(a&b^a&c^b&c)
      h=g; g=f; f=e; e=d+t|0; d=c; c=b; b=a; a=t+u|0
    }
    ;[a,b,c,d,e,f,g,h].forEach((n,i)=>sums[i]+=n)
  }
  return Array.from(sums,n=>n.toString(16).padStart(8,'0')).join('')
}
