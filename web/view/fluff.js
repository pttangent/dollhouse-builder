import * as T from 'three'

// A long coat: thin skins one over the other, in each only the dots of the hairs that reach so far. After formosa-pets toon.js,
// under the lamps of the house. All skins are drawn in one go, as copies of one body.
const HEAD=`
uniform float hairLong,hairCount;uniform vec4 hairFace;varying float hairRise,hairBare;
`
const GROW=`
{
  // Short on face, hands, feet and ears; none on the eyes, the nose and the mouth
  vec3 p=position;vec4 q=hairFace;
  float face=smoothstep(.10,.20,p.z)*smoothstep(.62,.70,p.y),hand=smoothstep(.44,.50,abs(p.x)),foot=1.-smoothstep(.05,.13,p.y),ear=smoothstep(q.w,q.w+.07,p.y);
  float near=min(min(length(vec2(abs(p.x)-q.x,p.y-q.y)/q.z),length(vec2(p.x/.105,(p.y-q.y+.088)/.062))),min(length(vec2(p.x/.056,(p.y-q.y+.050)/.036)),length(vec2((abs(p.x)-.162)/.046,(p.y-q.y+.047)/.033))));
  hairBare=max(max(max(face*.5,hand*.75),max(foot*.7,ear*.8)),smoothstep(.08,.14,p.z)*(1.-smoothstep(.75,1.15,near)));
  hairRise=float(gl_InstanceID+1)/hairCount*.94;
  float h=hairLong*(1.-hairBare)*hairRise;
  vec3 n=normalize(objectNormal),down=normalize((vec4(0.,-1.,0.,0.)*modelMatrix).xyz);
  transformed+=n*h+(down-n*dot(down,n))*h*(.35+1.1*hairRise);
}
`
// The same skin again, with room for many copies
const many=(skin,n)=>{
  const kept=skin.userData.hair??=new Map()
  if (!kept.has(n)) {
    const g=new T.InstancedBufferGeometry()
    for (const [name,a] of Object.entries(skin.attributes)) g.setAttribute(name,a)
    g.setIndex(skin.index)
    g.instanceCount=n
    kept.set(n,g)
  }
  return kept.get(n)
}
// Root and tip in the space of the figure at rest, one side, mirrored for the other; the last number is how far the middle rises
const drawn=new Map()
function whiskers(list,head) {
  const key=head+JSON.stringify(list)
  if (drawn.has(key)) return drawn.get(key)
  const p=[],si=[],sw=[],f=[],n=9
  for (const s of [-1,1]) for (const [a,b,up] of list) {
    const c=a.map((v,i)=>(v+b[i])/2+[0,up,.012][i])
    for (let i=0;i<=n;i++) {
      const t=i/n,w=.0011*(1-t*.88),o=p.length/3,q=a.map((v,k)=>(v*(1-t)**2+c[k]*2*t*(1-t)+b[k]*t*t)*(k?1:s))
      for (let k=0;k<3;k++) {const g=k*Math.PI*2/3;p.push(q[0],q[1]+Math.cos(g)*w,q[2]+Math.sin(g)*w);si.push(head,0,0,0);sw.push(1,0,0,0)}
      if (i<n) for (let k=0;k<3;k++) {const x=o+k,y=o+(k+1)%3;f.push(x,y,x+3,y,y+3,x+3)}
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4))
  g.setIndex(f)
  g.computeVertexNormals()
  drawn.set(key,g)
  return g
}
// Puts the hairs on. Afterwards material.userData.hair(skin,level) says which body they grow on and how many skins there are.
export function fluff(skins,material,patch) {
  const k=material.userData.fluff,room=material.userData.u?.room.value,count={value:k.layers.full}
  const hair=new T.MeshStandardMaterial({map:material.map,roughness:1,metalness:0})
  const base=material.onBeforeCompile
  hair.userData=material.userData
  hair.onBeforeCompile=s=>{
    base(s)
    Object.assign(s.uniforms,{hairLong:{value:k.length},hairDots:{value:k.dots},hairFace:{value:new T.Vector4(...k.eyes)},hairCount:count})
    s.vertexShader=HEAD+s.vertexShader.replace('#include <skinning_vertex>','#include <skinning_vertex>\n'+GROW)
    s.fragmentShader='uniform float hairDots;varying float hairRise,hairBare;\nfloat hairDot(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n'+s.fragmentShader
      .replace('#include <map_fragment>',`if (max(vMapUv.x,vMapUv.y)<${patch.toFixed(5)} || hairBare>.96) discard;
      vec2 hairAt=vMapUv*hairDots,hairIn=fract(hairAt)-.5;
      if (hairDot(floor(hairAt))<hairRise || dot(hairIn,hairIn)>.3*(1.-hairRise*hairRise)) discard;
      #include <map_fragment>`)
      .replace('furSky*(z*z*.3+.012)','furSky*(z*z*.1+.012)')
      // Dark at the root, light at the tip
      .replace('outgoingLight=(outgoingLight+furNeutral','outgoingLight*=.84+.34*hairRise;\n  outgoingLight=(outgoingLight+furNeutral')
  }
  hair.customProgramCacheKey=()=>material.customProgramCacheKey()+' hair'
  const long=[],lines=new T.MeshLambertMaterial({color:'#b0a6a0',side:T.DoubleSide,transparent:true,opacity:.75,emissiveIntensity:.22})
  // The light of the room reaches them as it reaches the fur
  if (room) lines.emissive=room
  const add=(o,geometry,m)=>{
    const x=new T.SkinnedMesh(geometry,m)
    x.userData.hair=true
    x.bind(o.skeleton,o.bindMatrix)
    x.frustumCulled=false
    x.raycast=()=>{}
    o.parent.add(x)
    return x
  }
  for (const o of skins) {
    long.push(add(o,many(o.geometry,count.value),hair))
    const head=o.skeleton.bones.findIndex(b=>/Head$/.test(b.name))
    if (k.whiskers && head>=0) add(o,whiskers(k.whiskers,head),lines)
  }
  let on=skins[0]?.geometry
  material.userData.hair=(skin,level)=>{
    on=skin??on
    const n=[k.layers.small,k.layers.small,3,0][level]
    count.value=n||1
    for (const x of long) {x.visible=n>0;if (n) x.geometry=many(on,n)}
  }
  material.addEventListener('dispose',()=>{hair.dispose();lines.dispose()})
}
