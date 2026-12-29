import * as T from 'three'

// Small things for the paws that no catalogue has: they have to move with what is done.
const mat=(color,more={})=>new T.MeshStandardMaterial({color,roughness:.8,...more})
const box=(w,h,d,material,x=0,y=0,z=0)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;return m}
const COVERS=['#2f6f62','#b5523b','#35588a','#c08a2e','#7a4a6d','#4f6b35']
let leaves
// Two pages as printed: lines in blocks, a small picture. Nothing to read.
function printed() {
  if (leaves) return leaves
  leaves=[0,1].map(side=>{
    const c=document.createElement('canvas'),pen=c.getContext('2d')
    c.width=256;c.height=352
    pen.fillStyle='#fbf5e6';pen.fillRect(0,0,256,352)
    const g=pen.createLinearGradient(side?0:256,0,side?70:186,0)
    g.addColorStop(0,'#8a745455');g.addColorStop(1,'#8a745400');pen.fillStyle=g;pen.fillRect(0,0,256,352)
    let y=34
    if (side) {
      pen.fillStyle='#b9d6d8';pen.fillRect(34,34,188,112)
      pen.fillStyle='#e7c46a';pen.beginPath();pen.arc(172,66,15,0,7);pen.fill()
      pen.fillStyle='#6f9a69';pen.beginPath();pen.moveTo(34,146);pen.lineTo(34,112);pen.quadraticCurveTo(84,78,128,116);pen.quadraticCurveTo(176,88,222,122);pen.lineTo(222,146);pen.fill()
      y=168
    } else {pen.fillStyle='#5b4a3a';pen.fillRect(34,34,96,9);y=62}
    pen.fillStyle='#6d5d4c'
    for (let i=0;y<316;y+=12,i++) pen.fillRect(34,y,(i%6===5?92:188)-((i*37+side*13)%17),3.4)
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    return map
  })
  return leaves
}
const HALF=.145,TALL=.205
// A page as a strip across: x from the spine outwards, how it bows
function sheet(material,flat) {
  const g=new T.PlaneGeometry(HALF,TALL,12,1).translate(HALF/2,0,0)
  if (flat) bow(g,x=>.004+.017*Math.sin(Math.min(1,x/HALF*1.25+.1)*Math.PI*.62)*(1-.35*x/HALF))
  const m=new T.Mesh(g,material)
  return m
}
function bow(g,height) {
  const p=g.attributes.position
  for (let i=0;i<p.count;i++) p.setZ(i,height(p.getX(i)))
  p.needsUpdate=true
  g.computeVertexNormals()
}
export function book(seed=0) {
  const root=new T.Group(),cover=mat(COVERS[seed%COVERS.length],{roughness:.62}),gilt=mat('#e9d9a6',{roughness:.5}),edge=mat('#eadfc6'),halves=[]
  const [left,right]=printed()
  for (const s of [-1,1]) {
    const half=new T.Group()
    half.scale.x=s
    half.add(box(HALF+.006,TALL+.012,.0045,cover,HALF/2+.003,0,-.0022))
    // The block of pages: as thick at the spine as at the fore-edge
    const block=new T.Shape()
    block.moveTo(.002,0);block.lineTo(.002,.006)
    for (let i=0;i<=12;i++) {const x=HALF*i/12;block.lineTo(Math.max(.002,x),.0035+.017*Math.sin(Math.min(1,x/HALF*1.25+.1)*Math.PI*.62)*(1-.35*x/HALF))}
    block.lineTo(HALF,0)
    const g=new T.ExtrudeGeometry(block,{depth:TALL,bevelEnabled:false,curveSegments:4}).rotateX(Math.PI/2).translate(0,TALL/2,0)
    const pages=new T.Mesh(g,edge)
    pages.castShadow=true
    half.add(pages)
    const top=sheet(new T.MeshStandardMaterial({map:s<0?left:right,roughness:.95,side:T.DoubleSide}),true)
    // Mirrored halves would mirror the print
    if (s<0) {const uv=top.geometry.attributes.uv;for (let i=0;i<uv.count;i++) uv.setX(i,1-uv.getX(i))}
    top.position.z=.0006
    half.add(top)
    // On the outside a frame and a mark in gilt
    const z=-.0049,w=.0016
    for (const [bw,bh,x,y] of [[.105,.003,.074,.082],[.105,.003,.074,-.082],[.003,.167,.023,0],[.003,.167,.125,0]]) half.add(box(bw,bh,w,gilt,x,y,z))
    if (s>0) half.add(box(.05,.02,w,gilt,.074,.036,z))
    halves.push(half)
    root.add(half)
  }
  root.add(box(.014,TALL+.012,.005,cover,0,0,-.004))
  const loose=sheet(new T.MeshStandardMaterial({map:right,roughness:.95,side:T.DoubleSide}),false),base=loose.geometry.attributes.position.array.slice()
  root.add(loose)
  root.userData.set=({open,turn})=>{
    // Shut, both covers stand on the spine and meet
    const lay=open*.19+(1-open)*(Math.PI/2-.06)
    halves[0].rotation.y=lay
    halves[1].rotation.y=-lay
    loose.visible=turn!=null && open>.9
    if (!loose.visible) return
    const p=loose.geometry.attributes.position,e=turn*turn*(3-2*turn),at=.19+(Math.PI-.38)*e
    for (let i=0;i<p.count;i++) {
      // The free edge lags: paper bends
      const x=base[i*3],u=x/HALF,angle=at-.75*Math.sin(e*Math.PI)*u*u
      p.setXYZ(i,x*Math.cos(angle),base[i*3+1],x*Math.sin(angle)+.018)
    }
    p.needsUpdate=true
    loose.geometry.computeVertexNormals()
  }
  return root
}
// A rice ball. Two bites go from the top.
export function snack() {
  const root=new T.Group(),rice=mat('#fbf7ea',{roughness:.95}),leaf=mat('#26372b'),bites=[]
  const shape=n=>{
    const s=new T.Shape(),r=.055
    s.absarc(0,.034,.026,Math.PI*.17,Math.PI*.83);s.absarc(-r*.72,-.03,.02,Math.PI*.83,Math.PI*1.5);s.absarc(r*.72,-.03,.02,-Math.PI*.5,Math.PI*.17)
    if (!n) return s
    const cut=new T.Shape(),y=[0,.036,.012][n]
    cut.moveTo(-r*.72,-.05);cut.lineTo(r*.72,-.05);cut.absarc(r*.72,-.03,.02,-Math.PI*.5,Math.PI*.17);cut.lineTo(.026+(.036-y)*.55,y);cut.absarc(.014,y+.004,.013,0,Math.PI,true);cut.absarc(-.014,y+.004,.013,0,Math.PI,true);cut.lineTo(-.026-(.036-y)*.55,y);cut.absarc(-r*.72,-.03,.02,Math.PI*.83,Math.PI*1.5)
    return cut
  }
  for (const n of [0,1,2]) {
    const m=new T.Mesh(new T.ExtrudeGeometry(shape(n),{depth:.026,bevelEnabled:true,bevelSize:.007,bevelThickness:.009,bevelSegments:3,curveSegments:8}).translate(0,0,-.013),rice)
    m.castShadow=true
    bites.push(m)
  }
  root.add(...bites,box(.04,.034,.048,leaf,0,-.036,0))
  root.userData.set=n=>bites.forEach((b,i)=>b.visible=i===n)
  return root
}
export function pan() {
  const root=new T.Group(),iron=mat('#2e2f31',{roughness:.5,metalness:.5,side:T.DoubleSide}),wood=mat('#9a6a3f')
  const dish=new T.Mesh(new T.LatheGeometry([[0,.004],[.1,.004],[.125,.036],[.13,.036],[.106,0],[0,0]].map(q=>new T.Vector2(...q)),32),iron)
  dish.castShadow=true
  const grip=box(.15,.018,.026,wood,.2,.034,0)
  const cake=new T.Mesh(new T.CylinderGeometry(.078,.074,.013,28),mat('#e2ab57'))
  cake.position.y=.013
  const butter=box(.026,.008,.026,mat('#fbe7a1'),0,.0105,0)
  cake.add(butter)
  const tool=new T.Group()
  tool.add(box(.017,.2,.012,wood,0,.02,0),box(.058,.07,.006,mat('#b9bdc0',{metalness:.6,roughness:.4}),0,-.105,0))
  root.add(dish,grip,cake)
  return {root,tool,set({paw,y,toss}) {
    root.position.set(0,y+.004,.47)
    root.rotation.y=.42
    const u=toss==null?0:Math.min(1,toss)
    cake.position.y=.013+.2*Math.sin(u*Math.PI)
    cake.rotation.x=u*Math.PI*2
    tool.position.set(paw.x+.01,paw.y-.05,paw.z+.03)
    tool.rotation.set(-.16,0,.16)
  }}
}
export function stool(high) {
  const root=new T.Group(),wood=mat('#c79a63'),top=mat('#e8cfa1')
  root.add(box(.46,.03,.36,top,0,high-.015,.06))
  for (const x of [-1,1]) for (const z of [-1,1]) root.add(box(.034,high-.03,.034,wood,x*.195,(high-.03)/2,.06+z*.145))
  root.add(box(.38,.022,.026,wood,0,high*.4,.205),box(.38,.022,.026,wood,0,high*.4,-.085))
  if (high>.3) root.add(box(.44,.024,.16,top,0,high*.5,-.19),...[-1,1].map(x=>box(.03,high*.5,.03,wood,x*.19,high*.25,-.24)))
  return root
}
// Laid out for the exercise, rolled at one end
export function rug() {
  const root=new T.Group(),blue=mat('#4f9b92',{roughness:.95}),roll=new T.Mesh(new T.CylinderGeometry(.032,.032,.6,20).rotateZ(Math.PI/2),blue)
  roll.position.set(0,.032,-.62)
  root.add(box(.6,.012,1.3,blue,0,.006,.02),box(.56,.0015,.02,mat('#f3ead6'),0,.0125,.6),roll)
  for (const m of root.children) m.receiveShadow=true
  return root
}
const bubble=()=>new T.MeshStandardMaterial({color:'#ffffff',roughness:.35,emissive:'#dfeaf2',emissiveIntensity:.25})
export function foam(spots) {
  const m=new T.InstancedMesh(new T.IcosahedronGeometry(1,2),bubble(),spots.length),at=new T.Matrix4()
  spots.forEach(([x,y,z,r],i)=>m.setMatrixAt(i,at.makeScale(r,r*.85,r).setPosition(x,y,z)))
  m.castShadow=true
  m.frustumCulled=false
  return m
}
const rand=i=>{const s=Math.sin(i*127.1+11.7)*43758.5453;return s-Math.floor(s)}
export const cap=()=>foam([[0,.0,.02,.075],[.07,-.02,.02,.055],[-.07,-.015,.0,.058],[.03,.05,-.01,.05],[-.035,.04,.03,.045],[0,-.01,.09,.045],[.1,-.05,-.04,.04],[-.1,-.05,-.03,.042]])
export function water(long,short) {
  const root=new T.Group(),face=new T.Mesh(new T.CircleGeometry(1,40).rotateX(-Math.PI/2).scale(long/2,1,short/2),new T.MeshStandardMaterial({color:'#a9d8de',transparent:true,opacity:.86,roughness:.12}))
  const spots=[]
  for (let i=0;i<64;i++) {const a=rand(i)*Math.PI*2,r=.45+.5*rand(i+90);spots.push([Math.cos(a)*long*.5*r*.96,.01+.012*rand(i+7),Math.sin(a)*short*.5*r*.94,.028+.045*rand(i+33)])}
  root.add(face,foam(spots))
  return root
}
// Falling water: short streaks that start again at the top
export function drops(count,thick=.004,length=.05) {
  const m=new T.InstancedMesh(new T.CapsuleGeometry(thick,length,2,5),new T.MeshStandardMaterial({color:'#d7eef6',roughness:.1,transparent:true,opacity:.75}),count),at=new T.Matrix4()
  m.frustumCulled=false
  m.userData.set=(t,spot)=>{
    for (let i=0;i<count;i++) {
      const u=(t*(1.5+.4*rand(i))+rand(i+50))%1,[x,y,z,s=1]=spot(u,rand(i+9),rand(i+71))
      m.setMatrixAt(i,at.makeScale(s,s,s).setPosition(x,y,z))
    }
    m.instanceMatrix.needsUpdate=true
  }
  return m
}
let cloud
function mist() {
  if (cloud) return cloud
  const c=document.createElement('canvas'),pen=c.getContext('2d'),g=pen.createRadialGradient(32,32,0,32,32,32)
  c.width=c.height=64
  for (const [at,a] of [[0,.9],[.4,.45],[1,0]]) g.addColorStop(at,`rgba(255,255,255,${a})`)
  pen.fillStyle=g;pen.fillRect(0,0,64,64)
  return cloud=new T.CanvasTexture(c)
}
// What runs from the spout, and steam. It stands where the cup is.
export function coffee() {
  const root=new T.Group(),stream=new T.Mesh(new T.CylinderGeometry(.0035,.0028,1,8).translate(0,.5,0),mat('#4a2a17',{roughness:.3})),puffs=[]
  for (let i=0;i<5;i++) {const m=new T.Sprite(new T.SpriteMaterial({map:mist(),transparent:true,depthWrite:false}));puffs.push(m);root.add(m)}
  root.add(stream)
  root.userData.set=(t,{flow,top,steam})=>{
    stream.visible=flow
    stream.scale.y=Math.max(.01,top-root.position.y)
    puffs.forEach((m,i)=>{
      const u=(t*.4+i/5)%1
      m.visible=steam>0
      m.position.set(.018*Math.sin(t*1.7+i*2.1)*(.4+u),.05+.17*u,.02*Math.cos(t*1.3+i))
      m.scale.setScalar(.05+.09*u)
      m.material.opacity=.42*steam*Math.sin(u*Math.PI)
    })
  }
  return root
}
// Notes that rise from whatever plays, one after the other, and face whoever looks
let signs
export function notes() {
  signs??=['\u266a','\u266b'].map(text=>{
    const c=document.createElement('canvas'),pen=c.getContext('2d')
    c.width=c.height=96
    pen.font='700 76px "Apple Symbols","Segoe UI Symbol","Noto Sans Symbols 2","Noto Music",sans-serif';pen.textAlign='center';pen.textBaseline='middle'
    pen.lineWidth=9;pen.lineJoin='round';pen.strokeStyle='#fffaf0';pen.strokeText(text,48,50);pen.fillStyle='#c4562f';pen.fillText(text,48,50)
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace
    return map
  })
  const root=new T.Group(),all=[0,1,2,3].map(i=>{const s=new T.Sprite(new T.SpriteMaterial({map:signs[i%2],transparent:true,depthWrite:false,toneMapped:false}));root.add(s);return s})
  root.userData.set=t=>all.forEach((s,i)=>{
    const u=(t*.24+i/4)%1
    s.position.set(.13*Math.sin(t*1.1+i*1.9)+.07*(i-1.5),.06+.62*u,.05*Math.cos(t+i))
    s.scale.setScalar(.13*Math.min(1,u*5))
    s.material.opacity=Math.min(1,u*6)*Math.min(1,(1-u)*2.6)
    s.material.rotation=.22*Math.sin(t*1.6+i)
  })
  return root
}
export function drop(o) {
  o.removeFromParent()
  o.traverse(m=>{if (m.isSprite) m.material.dispose();if (m.isMesh) {m.geometry.dispose();m.material.dispose()}})
}
