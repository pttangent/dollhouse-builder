import * as T from 'three'

// What the eyes say. The flat shapes of Formosa Sports, laid over the painted eye: this file is all there is to change when the eyes change.
// The animals' eyes are one patch of their picture (kinds.json, patch), the same for both. Here a small sheet of shapes, one cell each.
// blue: fur covers the painted eye here. green: a white glint. green and blue: the colour of this animal's eyes.
// red: line, dark on light fur, in the colour of the eyes on dark fur. red and green: dark on any.
const S=128,ROW=8,WIDE=.68,P=Math.PI
// name: how each cell is drawn, or a pair [its right eye, its left eye]. 0 leaves the painted eye as it is.
const SHAPES={
  dot:0,big:0,wide:0,
  happy_arc:c=>c.arcs(.18,.6,.42,1.08,1.92),content:c=>c.arcs(.1,.56,.26,1.08,1.92,1.25),closed_arc:c=>c.arcs(-.2,.6,.36,.08,.92),
  happy_dome:c=>c.arcs(.16,.58,.4,1.06,1.94,1.45),sleepy:c=>c.arcs(-.02,.56,.16,.06,.94,1.1),
  sparkle_white:c=>{c.star(.95,.04,-.02);c.star(.34,.42,-.36)},
  squeeze:[c=>c.path([[-.45,-.34],[.42,0],[-.45,.34]]),c=>c.path([[.45,-.34],[-.42,0],[.45,.34]])],
  wink:[0,c=>c.arcs(.18,.6,.42,1.08,1.92)],
  skeptical:[c=>c.lid(.52,0),c=>c.brow()],stern:[c=>c.lid(.36,16),c=>c.lid(.36,-16)],sad:[c=>c.lid(.3,-20),c=>c.lid(.3,20)],
  blank:c=>c.disc(.34),ring:c=>c.ring(),ring_dot:c=>c.ring(true),
  x:c=>{c.path([[-.4,-.36],[.4,.36]]);c.path([[-.4,.36],[.4,-.36]])},
  spiral:[c=>c.spiral(1),c=>c.spiral(-1)]
}
const cells=[],FACES={}
for (const [name,s] of Object.entries(SHAPES)) FACES[name]=(Array.isArray(s)?s:[s,s]).map(f=>{
  if (!f) return -1
  const i=cells.indexOf(f)
  return i<0?cells.push(f)-1:i
})
const TURN={spiral:4.2},LINES=new Set(['happy_arc','content','closed_arc','happy_dome','sleepy','squeeze','x','spiral'])
let sheet
function draw() {
  if (sheet) return sheet
  const a=document.createElement('canvas'),g=a.getContext('2d'),w=S*WIDE
  a.width=S*ROW;a.height=S*Math.ceil(cells.length/ROW)
  g.lineCap=g.lineJoin='round'
  // Everything in widths of the eye, from its middle
  const line=(k=1)=>{g.globalCompositeOperation='lighter';g.strokeStyle='#f00';g.lineWidth=.2*w*k;g.stroke()}
  const fill=(colour,how='source-over')=>{g.globalCompositeOperation=how;g.fillStyle=colour;g.fill()}
  const cover=()=>{g.beginPath();g.rect(-S/2,-S/2,S,S);fill('#00f')}
  const c={
    arcs(dy,rx,ry,from,to,k) {cover();g.beginPath();g.ellipse(0,dy*w,rx*w,ry*w,0,from*P,to*P);line(k)},
    path(p) {if (!c.covered) {cover();c.covered=true};g.beginPath();p.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x*w,y*w));line()},
    star(k,x=0,y=0) {
      // White, on the painted eye
      g.beginPath()
      for (let i=0;i<8;i++) {const a=-P/2+i*P/4,r=(i%2?.15:.7)*w*k;g.lineTo(x*w+Math.cos(a)*r,y*w+Math.sin(a)*r)}
      g.closePath();fill('#0f0')
    },
    // The lid comes down to there and slants; the painted eye looks out below it
    lid(open,slant) {
      const y=(open-.5)*w,t=Math.tan(slant*P/180),at=x=>[x*w,y+x*w*t]
      g.beginPath();g.moveTo(...at(-1.2));g.lineTo(...at(1.2));g.lineTo(1.2*w,-1.5*w);g.lineTo(-1.2*w,-1.5*w);g.closePath();fill('#00f')
      g.beginPath();g.moveTo(...at(-.62));g.lineTo(...at(.62));line(1.05)
    },
    brow() {g.beginPath();g.ellipse(0,-.28*w,.5*w,.3*w,-.18,1.15*P,1.85*P);line(.8)},
    disc(r) {cover();g.beginPath();g.arc(0,0,r*w,0,7);fill('#f00','lighter');g.beginPath();g.arc(0,0,(r-.09)*w,0,7);fill('#0f0','lighter')},
    ring(pupil) {
      cover()
      g.beginPath();g.ellipse(0,0,.55*w,.52*w,0,0,7);fill('#0ff')
      line()
      if (pupil) {g.beginPath();g.arc(0,0,.14*w,0,7);fill('#f00','lighter')}
    },
    spiral(s) {cover();g.beginPath();for (let i=0;i<131;i++) {const a=i*.12,r=(.06+.032*a)*w;g.lineTo(s*Math.cos(a)*r,Math.sin(a)*r)};line(.7)}
  }
  cells.forEach((f,i)=>{
    g.save()
    g.beginPath();g.rect(i%ROW*S,(i/ROW|0)*S,S,S);g.clip()
    g.translate((i%ROW+.5)*S,((i/ROW|0)+.5)*S)
    c.covered=false
    f(c)
    g.restore()
  })
  sheet=new T.CanvasTexture(a)
  sheet.flipY=false
  sheet.minFilter=T.LinearFilter
  sheet.generateMipmaps=false
  return sheet
}
export const uniforms=()=>({faceSheet:{value:draw()},faceCell:{value:new T.Vector2(-1,-1)},faceTurn:{value:new T.Vector2(0,1)},faceFur:{value:new T.Vector2()},faceIris:{value:new T.Color('#8a6a3a')},faceSeen:{value:new T.Vector4(.5,.5,.5,.46)},lid:{value:0}})
// Declarations, and what happens to the colour of a point of the eye. eye: 0 to 1 over the patch. fur: the colour of the coat.
export const vertex={head:'varying float eyeSide;\n',main:' eyeSide=position.x;'}
export const fragment={head:'uniform sampler2D faceSheet;uniform vec2 faceCell,faceTurn,faceFur;uniform vec3 faceIris;uniform vec4 faceSeen;uniform float lid;varying float eyeSide;\n',main:`
  {
    // A dark brown iris would not be seen as a line or a ring: the same colour, lit
    const vec3 bright=vec3(.2126,.7152,.0722);
    vec3 iris=min(faceIris*max(1.,.3/max(.004,dot(faceIris,bright))),1.);
    vec3 ink=dot(fur,bright)<.06?iris:vec3(.012,.009,.008);
    float cell=eyeSide>0.?faceCell.y:faceCell.x;
    // What of the eye looks out between the lids: x for each, y, half as wide
    vec2 seen=(eye-vec2(eyeSide>0.?faceSeen.y:faceSeen.x,faceSeen.z))/faceSeen.w*.46,e=seen;
    e.y/=max(.05,1.-lid);
    if (cell>=0.) {
      vec2 r=vec2(faceTurn.x*sign(eyeSide),1.);
      e=vec2(e.x*cos(r.x)-e.y*sin(r.x),e.x*sin(r.x)+e.y*cos(r.x))*faceTurn.y;
      vec3 s=texture2D(faceSheet,(vec2(mod(cell,${ROW}.),floor(cell/${ROW}.))+clamp(e+.5,.01,.99))/vec2(${ROW}.,${Math.ceil(cells.length/ROW)}.)).rgb;
      float out_=step(.49,max(abs(e.x),abs(e.y)));
      diffuseColor.rgb=mix(diffuseColor.rgb,fur,max(s.b,out_));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.93,.92,.88),iris,s.b),s.g*(1.-out_));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(ink,vec3(.012,.009,.008),s.g),s.r*(1.-out_));
    } else if (lid>.01) {
      // The painted one: fur comes from above and below and meets in a soft line
      float open=step(abs(seen.y),.5*(1.-lid)+step(lid,.02));
      diffuseColor.rgb=mix(fur,diffuseColor.rgb,open);
      diffuseColor.rgb=mix(diffuseColor.rgb,ink,smoothstep(.07,.03,abs(seen.y-.02))*smoothstep(.7,.95,lid)*step(abs(seen.x),.42));
    }
  }`}
// Where on the picture the fur beside the eyes is: a lid has that colour. The corner next to an eye whose colour is most like all of them.
export function beside(scene,map,patch) {
  const near=[],lens=[]
  scene.traverse(o=>{
    const a=o.isSkinnedMesh && o.geometry.attributes
    if (!a) return
    for (let i=0;i<a.uv.count;i++) (Math.max(a.uv.getX(i),a.uv.getY(i))<patch?lens:near).push([a.position.getX(i),a.position.getY(i),a.position.getZ(i),a.uv.getX(i),a.uv.getY(i)])
  })
  if (!lens.length) return [.5,.5]
  const far=p=>lens.reduce((d,q)=>Math.min(d,Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])),1)
  // Past the dark rim painted close round the eye, which would make the lid a hole
  const from=[0,1,2].map(k=>lens.reduce((m,q)=>Math.min(m,q[k]),9)-.036),to=[0,1,2].map(k=>lens.reduce((m,q)=>Math.max(m,q[k]),-9)+.036)
  const some=near.filter(p=>{if (p[2]<.1 || from.some((n,k)=>p[k]<n) || to.some((n,k)=>p[k]>n)) return false;const d=far(p);return d>.016 && d<.036})
  const c=document.createElement('canvas'),n=c.width=c.height=256,pen=c.getContext('2d',{willReadFrequently:true})
  pen.drawImage(map.image,0,0,n,n)
  const colour=some.map(p=>[...pen.getImageData(Math.min(n-1,p[3]*n|0),Math.min(n-1,p[4]*n|0),1,1).data])
  // The one most like the others. A mean of black and white fur would be grey, which nobody has there.
  let best=1e9,at=[.5,.5]
  some.forEach((p,i)=>{const d=colour.reduce((s,c)=>s+Math.min(60,Math.hypot(c[0]-colour[i][0],c[1]-colour[i][1],c[2]-colour[i][2])),0);if (d<best) {best=d;at=[p[3],p[4]]}})
  return at
}
// How much of each eye is not under the skin of the face, in the patch: [x of its right eye, x of its left, y, half the width]
export function seen({position:p,uv,index},patch) {
  const eye=i=>Math.max(uv[i*2],uv[i*2+1])<patch,balls=[],face=[],box={'-1':[1,1,0,0],1:[1,1,0,0]}
  for (let t=0;t<index.length;t+=3) {
    const c=[index[t],index[t+1],index[t+2]]
    if (c.every(eye)) balls.push(c)
    else if (c.every(i=>p[i*3+2]>.12 && p[i*3+1]>.6)) face.push(c)
  }
  const mean=(c,a,n,k)=>(a[c[0]*n+k]+a[c[1]*n+k]+a[c[2]*n+k])/3
  for (const c of balls) {
    const [x,y,z]=[0,1,2].map(k=>mean(c,p,3,k)),s=Math.sign(x)
    // Its back, or something of the face in front of it
    const area=(a,b,d)=>(p[b*3]-p[a*3])*(p[d*3+1]-p[a*3+1])-(p[d*3]-p[a*3])*(p[b*3+1]-p[a*3+1])
    if (area(...c)<=0) continue
    const covered=face.some(([a,b,d])=>{
      const all=area(a,b,d);if (Math.abs(all)<1e-12) return false
      const f=(m,n)=>((p[m*3]-x)*(p[n*3+1]-y)-(p[n*3]-x)*(p[m*3+1]-y))/all,u=f(b,d),v=f(d,a),w=f(a,b)
      return u>=0 && v>=0 && w>=0 && u*p[a*3+2]+v*p[b*3+2]+w*p[d*3+2]>z+.0005
    })
    if (covered) continue
    const b=box[s],q=[mean(c,uv,2,0)/patch,mean(c,uv,2,1)/patch]
    b[0]=Math.min(b[0],q[0]);b[1]=Math.min(b[1],q[1]);b[2]=Math.max(b[2],q[0]);b[3]=Math.max(b[3],q[1])
  }
  const [r,l]=[box[-1],box[1]]
  if (!(r[2]>r[0] && l[2]>l[0])) return [.5,.5,.5,.46]
  return [(r[0]+r[2])/2,(l[0]+l[2])/2,(r[1]+r[3]+l[1]+l[3])/4,Math.min(r[2]-r[0],l[2]-l[0],r[3]-r[1],l[3]-l[1])/2+.02]
}
// One pair of eyes. Another look: they squash shut, and the new ones spring open.
export class Gaze {
  constructor(u) {this.u=u;this.name=this.shown='';this.t=9;this.turn=0}
  // blink: 0 to 1 from outside, so that everybody sees the same one
  step(name='',dt=0,blink=0) {
    if (!(name in FACES)) name=''
    const {u}=this
    if (name!==this.name) {this.name=name;this.t=0}
    this.t+=dt
    if (this.t>=.09 || !(dt>0)) this.shown=this.name
    const u_=this.t,back=x=>1+2.7*(x-1)**3+1.7*(x-1)**2
    const tall=u_<.09?1-u_/.09:u_<.25?back((u_-.09)/.16):1,lines=LINES.has(this.shown)
    u.lid.value=clampLid(1-tall*(1-(lines?0:blink)))
    u.faceCell.value.set(...(FACES[this.shown]??[-1,-1]))
    this.turn+=dt
    u.faceTurn.value.set((TURN[this.shown]??0)*this.turn,this.shown==='sparkle_white'?1/(.85+.2*Math.sin(this.turn*6)**2):1)
    return u_<.3
  }
}
const clampLid=x=>Math.min(1,Math.max(-.2,x))
