import {bytes,own} from '../data.js'
import * as T from 'three'
import {pace} from './pace.js'
import {EMOTES,arrives,place,showing} from '../core/people.js'
import {model as glb,picture_} from './materials.js'
import {COMBOS,fitted,perform,screen} from './acts.js'
import {Body,smooth,unpack} from './motion.js'
import * as eyes from './eyes.js'
import {fluff} from './fluff.js'
import * as things from './props.js'

// A house taken along leaves big files where they are and names the place
const at_=f=>/^https?:/.test(f)?f:'people/'+f
// How everybody moves, once for all
export const motions=()=>once('moves.bin',async()=>{
  const far=Object.values(await looks()).find(k=>k.moves)?.moves
  return unpack(await bytes(far??'public/people/moves.bin'))
})
const paint={coat:0,pale:1,marks:2}
let kinds
export const looks=()=>kinds??=own('public/people/kinds.json').catch(e=>{kinds=null;throw e})

const files=new Map()
const once=(key,load)=>files.get(key)??files.set(key,load().catch(e=>{files.delete(key);throw e})).get(key)
const picture=(name,colour)=>once(name,async()=>{
  const t=new T.Texture(await picture_(at_(name)))
  t.needsUpdate=true
  t.flipY=false
  if (colour) t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4
  return t
})
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4
// How light each part is by itself, so that a new colour keeps the fur's light and dark
function average(map,mask) {
  const c=document.createElement('canvas'),n=c.width=c.height=128,pen=c.getContext('2d',{willReadFrequently:true})
  const read=image=>{pen.clearRect(0,0,n,n);pen.drawImage(image,0,0,n,n);return pen.getImageData(0,0,n,n).data}
  const a=read(map.image),b=read(mask.image),sum=[0,0,0],weight=[0,0,0]
  for (let i=0;i<a.length;i+=4) {
    const l=.2126*linear(a[i]/255)+.7152*linear(a[i+1]/255)+.0722*linear(a[i+2]/255)
    for (let k=0;k<3;k++) {sum[k]+=l*b[i+k];weight[k]+=b[i+k]}
  }
  return new T.Vector3(...sum.map((s,k)=>weight[k]?Math.max(.02,s/weight[k]):1))
}
// The iris is marked in the alpha, which a canvas keeps
function shine(map,iris) {
  const c=document.createElement('canvas'),n=c.width=c.height=256,pen=c.getContext('2d',{willReadFrequently:true})
  const read=image=>{pen.clearRect(0,0,n,n);pen.drawImage(image,0,0,n,n);return pen.getImageData(0,0,n,n).data}
  const a=read(map.image),b=read(iris.image)
  let sum=0,weight=0
  for (let i=0;i<a.length;i+=4) if (b[i+3]) {
    sum+=b[i+3]*(.2126*linear(a[i]/255)+.7152*linear(a[i+1]/255)+.0722*linear(a[i+2]/255))
    weight+=b[i+3]
  }
  return weight?Math.max(.01,sum/weight):1
}
// Two corners of the skin in one place must go with the same bones, or a slit opens when a limb is lifted far
function weld(gltf) {
  gltf.scene.traverse(o=>{
    if (!o.isSkinnedMesh) return
    const {position:p,skinIndex:j,skinWeight:w}=o.geometry.attributes,first=new Map(),at=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*600))
    for (let i=0;i<p.count;i++) {
      const [x,y,z]=at(i)
      let twin
      for (let a=-1;a<2 && twin===undefined;a++) for (let b=-1;b<2 && twin===undefined;b++) for (let c=-1;c<2 && twin===undefined;c++) twin=first.get((x+a)+','+(y+b)+','+(z+c))
      if (twin===undefined) first.set(x+','+y+','+z,i)
      else for (let k=0;k<4;k++) {j.setComponent(i,k,j.getComponent(twin,k));w.setComponent(i,k,w.getComponent(twin,k))}
    }
  })
  return gltf
}
const floats=a=>a.isInterleavedBufferAttribute || a.normalized?Float32Array.from({length:a.count*a.itemSize},(_,i)=>a.getComponent(i/a.itemSize|0,i%a.itemSize)):a.array
export async function model(kind) {
  const all=await looks(),k=all[kind]
  if (!k) throw Error('Unknown animal: '+kind)
  const name=k.file.replace(/\.glb$/,'')
  const [gltf,map,mask]=await Promise.all([once(k.file,()=>glb(at_(k.file)).then(weld)),
    picture(k.map??kind+'.webp',true),picture(k.mask??kind+'.mask.png')])
  const iris=k.eyes?await picture(k.irises??kind+'.eyes.png'):null
  // Asked for again whenever anybody does something new, so worked out only once
  const side=iris?await once('side '+k.file,async()=>eyes.beside(gltf.scene,map,(k.patch??76)/512)):null
  let skin
  gltf.scene.traverse(o=>{if (o.isSkinnedMesh) skin??=o.geometry})
  const [fit,look]=await once('fit '+k.file,async()=>{
    const bare={position:floats(skin.attributes.position),uv:floats(skin.attributes.uv),index:skin.index.array},patch=(k.patch??76)/512
    return [fitted(bare,patch),iris?eyes.seen(bare,patch):null]
  })
  return {k,gltf,map,mask,iris,side,fit,look,mean:await once('mean '+kind+name,async()=>average(map,mask))}
}
// The same body with fewer triangles. Bones, uv and picture are the same, so only the skin changes.
const thinner=async(kind,level)=>{
  const file=(await looks())[kind].levels[level].file,g=await once(file,()=>glb(at_(file)).then(weld))
  let skin
  g.scene.traverse(o=>{if (o.isSkinnedMesh) skin??=o.geometry})
  return skin
}
// A skinned body has to bring its own bones along
export function copy(source) {
  const twin=new Map(),out=source.clone(true),walk=(a,b)=>{twin.set(a,b);a.children.forEach((c,i)=>walk(c,b.children[i]))}
  walk(source,out)
  source.traverse(a=>{
    if (!a.isSkinnedMesh) return
    const b=twin.get(a)
    b.skeleton=a.skeleton.clone()
    b.skeleton.bones=a.skeleton.bones.map(x=>twin.get(x))
    b.bind(b.skeleton,a.bindMatrix)
  })
  return out
}
// The colours a person chose, over the light and dark of the fur
const WORN=`
vec3 worn(vec3 c,vec3 w) {
  // Nearly covered is covered: no old colour shows at a border
  float all=w.r+w.g+w.b;
  w*=smoothstep(.08,.6,all)/max(all,.001)*coatOn;
  vec3 l=clamp(vec3(dot(c,vec3(.2126,.7152,.0722)))/coatMean,.25,2.2);
  return c*max(0.,1.-w.r-w.g-w.b)+coatTint[0]*w.r*l.r+coatTint[1]*w.g*l.g+coatTint[2]*w.b*l.b;
}
`
// The figure shader of Formosa Sports, under the lamps and shadows of the house: three tones, hairs that catch the light, a soft edge.
// The relief of the fur lies in the alpha of the picture.
const FUR=`
uniform float furExposure,furNeutral;
uniform vec3 furRoom;
vec3 furSun=vec3(0.),furSky=vec3(0.),furEdge=vec3(0.),furRelief=vec3(0.);
bool furEye=false;
void RE_Direct_Fur(const in IncidentLight directLight,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 c,const in PhysicalMaterial material,inout ReflectedLight reflectedLight) {
  float l=dot(n,directLight.direction),z=1.-max(dot(n,v),0.);
  vec3 s=directLight.color*RECIPROCAL_PI;
  // The edge of a tone follows the body, a single hair only makes it lighter or darker
  furSun+=s*(furEye?.75:max(0.,.62*smoothstep(-.1,.1,l)+.3*smoothstep(.42,.6,l)+.55*(dot(furRelief,directLight.direction)-l)));
  if (!furEye) furEdge+=s*z*z*(.02+.05*max(l+.35,0.));
}
void RE_IndirectDiffuse_Fur(const in vec3 irradiance,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 c,const in PhysicalMaterial material,inout ReflectedLight reflectedLight) {furSky+=irradiance*RECIPROCAL_PI;}
void RE_IndirectSpecular_Fur(const in vec3 radiance,const in vec3 irradiance,const in vec3 clear,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 c,const in PhysicalMaterial material,inout ReflectedLight reflectedLight) {furSky+=irradiance*RECIPROCAL_PI;}
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct RE_Direct_Fur
#define RE_IndirectDiffuse RE_IndirectDiffuse_Fur
#define RE_IndirectSpecular RE_IndirectSpecular_Fur
`
const RELIEF=patch=>`
furRelief=normal;
furEye=max(vMapUv.x,vMapUv.y)<${patch.toFixed(5)};
if (!furEye) {
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);
  float d=dot(px,r1),h=texture2D(map,vMapUv).a;
  vec2 rise=vec2(texture2D(map,vMapUv+dFdx(vMapUv)).a,texture2D(map,vMapUv+dFdy(vMapUv)).a)-h;
  furRelief=normalize(abs(d)*normal-sign(d)*.006*(rise.x*r1+rise.y*r2));
}
`
const SHOWN=`
{
  // What reaches the eye counts, so the exposure goes in before and out after
  float z=1.-max(dot(normalize(normal),normalize(vViewPosition)),0.);
  furSky+=furRoom*RECIPROCAL_PI;
  furSun*=furExposure;
  furSky*=furExposure;
  furEdge*=furExposure;
  vec3 light=furSun+furSky;
  // In full light a coat has the colours of its picture. More light than that bends over softly.
  float most=max(light.r,max(light.g,light.b)),bent=most<.8?most:.8+.35*(1.-exp((.8-most)/.35));
  float k=bent/max(most,.0001);
  outgoingLight=diffuseColor.rgb*light*k+(furEye?furSky*z*z*.22:furSky*(z*z*.3+.012)*(.45+diffuseColor.rgb)+furEdge)*k;
  // The neutral tone curve takes a little off every colour, and nearly all of a black coat. Given beforehand, the picture stays as it was painted.
  float low=min(outgoingLight.r,min(outgoingLight.g,outgoingLight.b));
  outgoingLight=(outgoingLight+furNeutral*(low<.04?.4*sqrt(max(low,0.))-low:.04))/furExposure;
}
`
// The dark brown line round the outside. It lies a little behind the figure and so never runs along the mouth or the nose.
export function outline(body,material,patch=76/512) {
  const ink=new T.ShaderMaterial({side:T.BackSide,uniforms:{deep:material.userData.u.deep,ink:{value:new T.Color().setRGB(.13,.075,.06,T.SRGBColorSpace)}},
    vertexShader:`#include <common>
#include <skinning_pars_vertex>
varying float high;varying vec2 place;
void main() {
  #include <skinbase_vertex>
  vec3 objectNormal=normal;
  #include <skinnormal_vertex>
  vec3 transformed=position;
  #include <skinning_vertex>
  place=uv;
  vec4 w=modelMatrix*vec4(transformed,1.);
  if (max(uv.x,uv.y)>${patch.toFixed(5)}) w.xyz+=normalize(mat3(modelMatrix)*objectNormal)*.0052;
  high=w.y;
  vec4 e=viewMatrix*w;
  e.xyz*=1.+.07/length(e.xyz);
  gl_Position=projectionMatrix*e;
}`,
    fragmentShader:`uniform vec3 ink;uniform float deep;varying float high;varying vec2 place;
void main() {
  if (high<deep || max(place.x,place.y)<${patch.toFixed(5)}) discard;
  gl_FragColor=vec4(ink,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`})
  const skins=[]
  body.traverse(o=>{if (o.isSkinnedMesh) skins.push(o)})
  for (const o of skins) {
    const line=new T.SkinnedMesh(o.geometry,ink)
    line.bind(o.skeleton,o.bindMatrix)
    line.frustumCulled=false
    line.raycast=()=>{}
    o.parent.add(line)
  }
  material.addEventListener('dispose',()=>ink.dispose())
  if (material.userData.fluff) fluff(skins,material,patch)
}
// How the house shows its light: set by the scene
export const shown={exposure:{value:1},neutral:{value:1}}
export function coat({k,map,mask,mean,iris,side,look:open},view=shown) {
  const patch=(k.patch??76)/512
  const material=new T.MeshStandardMaterial({map,roughness:1,metalness:0,side:T.DoubleSide})
  const u={mask:{value:mask},mean:{value:mean},on:{value:new T.Vector3()},tints:{value:[new T.Color(),new T.Color(),new T.Color()]},
    deep:{value:-1e3},room:{value:new T.Color(0)},iris:{value:iris},eye:{value:new T.Color()},eyeOn:{value:0},eyeMean:{value:iris?shine(map,iris):1}}
  const look=iris?eyes.uniforms():{}
  Object.assign(u,look)
  if (side) u.faceFur.value.set(...side)
  if (open) u.faceSeen.value.set(...open)
  if (iris) material.userData.gaze=new eyes.Gaze(u)
  material.userData.u=u
  material.userData.fluff=k.fluff
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{coatMask:u.mask,coatMean:u.mean,coatOn:u.on,coatTint:u.tints,irisMask:u.iris,irisTint:u.eye,irisOn:u.eyeOn,irisMean:u.eyeMean},look)
    s.uniforms.deep=u.deep
    s.vertexShader='varying float high;\n'+(iris?eyes.vertex.head:'')+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n high=(modelMatrix*vec4(transformed,1.)).y;'+(iris?eyes.vertex.main:''))
    s.fragmentShader='uniform float deep;varying float high;uniform sampler2D coatMask;uniform vec3 coatMean,coatOn,coatTint[3];\n'+(iris?'uniform sampler2D irisMask;uniform vec3 irisTint;uniform float irisOn,irisMean;\n'+eyes.fragment.head:'')+WORN+s.fragmentShader.replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0','1.0')).replace('#include <map_fragment>',`#include <map_fragment>
      {
        // Nothing is drawn under the bath water, where a tub is narrower than a cat
        if (high<deep) discard;
        diffuseColor.rgb=worn(diffuseColor.rgb,texture2D(coatMask,vMapUv).rgb);
        ${iris?`float e=texture2D(irisMask,vMapUv).a*irisOn,g=dot(texture2D(map,vMapUv).rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb=mix(diffuseColor.rgb,irisTint*clamp(g/irisMean,.2,2.5),e);
        // The eye is one patch of the picture
        vec2 eye=vMapUv/${patch.toFixed(5)};
        if (max(eye.x,eye.y)<1.) {
          vec3 fur=worn(texture2D(map,faceFur,2.).rgb,texture2D(coatMask,faceFur,2.).rgb);
          ${eyes.fragment.main}
        }`:''}
      }`)
  }
  const colours=material.onBeforeCompile
  material.onBeforeCompile=s=>{
    colours(s)
    Object.assign(s.uniforms,{furExposure:view.exposure,furNeutral:view.neutral,furRoom:u.room})
    s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>'+FUR)
      .replace('#include <lights_fragment_begin>',RELIEF(patch)+'#include <lights_fragment_begin>').replace('#include <opaque_fragment>',SHOWN+'#include <opaque_fragment>')
  }
  material.customProgramCacheKey=()=>iris?'coat eyes':'coat'
  return material
}
export function tint(material,k,colours) {
  const u=material.userData.u,natural=k.colours
  for (const [part,i] of Object.entries(paint)) {
    const c=natural[part]===null?null:colours[part]??(k.repaint?natural[part]:null)
    u.on.value.setComponent(i,c?1:0)
    if (c) u.tints.value[i].set(c)
  }
  if (!k.repaint) u.tints.value[0].set(colours.coat??natural.coat)
  u.eyeOn.value=colours.eyes?1:0
  if (colours.eyes) u.eye.value.set(colours.eyes)
  u.faceIris?.value.set(colours.eyes??natural.eyes??'#8a6a3a')
}
let blob
export function shade() {
  if (!blob) {
    const c=document.createElement('canvas'),n=c.width=c.height=64,pen=c.getContext('2d'),g=pen.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2)
    for (const [at,a] of [[0,.42],[.45,.26],[1,0]]) g.addColorStop(at,`rgba(58,40,26,${a})`)
    pen.fillStyle=g
    pen.fillRect(0,0,n,n)
    blob=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
  }
  const m=new T.Mesh(new T.PlaneGeometry(.78,.78).rotateX(-Math.PI/2),blob)
  m.position.y=.014
  return m
}

// Head, hands and tail
const HELD=[5,9,13,20],turnedAway=new T.Vector3(1e4,0,0)
// Everyone in the house. The scene calls step() before each picture and hears whether anything still moves.
export function crowd(group,request,home={}) {
  const all=new Map(),still=matchMedia('(prefers-reduced-motion: reduce)')
  const screens=new Map(),tubs=new Map(),tunes=new Map(),key=d=>d.what+d.thing+d.at.join()
  const point=new T.Vector3(),turned=new T.Quaternion()
  let ahead=0,last=0,after=()=>{}
  const hash=e=>e.n??=[...e.p.id].reduce((s,c)=>s+c.charCodeAt(0),0)%7
  // Something to hold or stand on, made when first wanted and gone with the act
  function prop(e,name,make,parent=e.body) {
    e.props??={}
    let o=e.props[name]
    if (!o) {
      o=e.props[name]=make()
      if (!o) {delete e.props[name];return}
      parent.add(o)
    }
    o.used=true
    return o
  }
  const real=(asset,size)=>{
    const t=home.thing?.(asset)
    if (!t) return
    t.scale.setScalar(size)
    t.borrowed=true
    const g=new T.Group()
    g.add(t)
    return g
  }
  function clean(e,all=false) {
    for (const [name,o] of Object.entries(e.props??{})) {
      if (o.used && !all) {o.used=false;continue}
      // What came from the catalogue is shared, only the frame goes
      if (o.children[0]?.borrowed) o.removeFromParent()
      else things.drop(o)
      delete e.props[name]
    }
  }
  function handle(e,x,t,w) {
    if (!x) return
    // Away while the paws talk: it shrinks out of them and comes back
    const here=1-smooth((x.away??0)*1.6),show=w>.45 && here>.02,n=hash(e)
    if (x.book && show) {
      const o=prop(e,'book',()=>{const g=new T.Group();g.matrixAutoUpdate=false;const b=things.book(n);g.add(b);g.userData=b.userData;return g})
      o.matrix.copy(x.book.frame).scale(point.setScalar(here))
      o.matrixWorldNeedsUpdate=true
      o.userData.set(x.book)
    }
    if (x.laptop && show && e.pose.top!=null) {
      const o=prop(e,'laptop',()=>real('mk-slim-laptop',1))
      if (o) {o.position.set(0,e.pose.top,.5);o.rotation.y=Math.PI}
    }
    if (x.pad && show) {
      const o=prop(e,'pad',()=>real('dc-game-pad',1.25))
      if (o) {o.scale.setScalar(here);o.position.copy(x.pad.at);o.rotation.set(x.pad.tip,0,x.pad.lean,'ZXY')}
    }
    if (x.mug && show) {
      const o=prop(e,'mug',()=>real('dc-enamel-mug',1.25))
      if (o) {o.scale.setScalar(here);o.position.copy(x.mug.at);o.rotation.set(-x.mug.tip,0,0);o.translateY(-.055)}
    }
    if (x.coffee && w>.45) {
      const o=prop(e,'coffee',things.coffee),q=x.mug.at
      o.position.copy(q)
      o.userData.set(t,x.coffee)
    }
    if (x.can && show) {
      const o=prop(e,'can',()=>real('dc-watering-can',.62)),d=prop(e,'pour',()=>things.drops(12,.004,.02))
      if (o) {o.scale.setScalar(here);o.position.copy(x.can.at).add(point.set(0,-.12,.1));o.rotation.set(x.can.tip,-Math.PI/2,0,'XYZ')}
      d.visible=x.can.pour>.55
      d.userData.set(t,(u,a,b)=>[-.13+.05*(a-.5),.42-u*u*.42,.62+.12*u+.05*(b-.5),1])
    }
    if (x.pan && show) {
      const o=prop(e,'pan',()=>{const p=things.pan(),g=new T.Group();g.add(p.root,p.tool);g.userData=p;return g})
      o.userData.set(x.pan)
    }
    if (x.snack) {
      const o=prop(e,'snack',things.snack),[a,b]=x.snack.between
      o.position.copy(a).add(b).multiplyScalar(.5)
      o.scale.setScalar(x.snack.size)
      o.userData.set(x.snack.bitten)
    }
    if (x.foam) {
      const o=prop(e,'cap',()=>things.cap(),e.k.Head)
      o.position.set(0,.415,-.02)
      o.scale.setScalar(Math.max(.01,w))
    }
  }
  // Where exactly: how high the seat is, where its edge runs, what stands ahead. False until the furniture is there.
  function fit(e) {
    const s=e.pose,sin=Math.sin(s.face),cos=Math.cos(s.face),at=[...s.at],top=(id,ahead,side=0,push=0,from)=>home.top?.(id,s.at[0]+sin*(ahead+push)+cos*side,s.at[2]+cos*(ahead+push)-sin*side,s.at[1],from)
    s.raise=0
    if (!home.top) return s.fit=true
    if (s.kind==='seat' || s.kind==='bed') {
      const out=slides.has(s.on)?0:s.pull??0,high=top(s.on,s.kind==='bed'?-.3:0,0,out)
      if (high===undefined) return false
      s.high=high-s.at[1]
      if (s.kind==='seat') {
        s.tight=(top(s.on,-.36,0,out)??0)>high+.12 || (top(s.on,-.24,0,out)??0)>high+.12
        // From the front inwards to where the cushion starts
        let edge
        for (let k=.42;k>-.1 && edge===undefined;k-=.02) {const y=top(s.on,k,0,out);if (y>high-.05 && y<high+.12) edge=k}
        if (edge!==undefined) {
          const by=Math.max(s.table?-.05:-.4,Math.min(s.table?0:.3,edge-.17))
          at[0]+=sin*by;at[2]+=cos*by
          s.high=(top(s.on,by,0,out)??high)-s.at[1]
        }
      }
    }
    if (s.kind==='shower') s.high=Math.max(0,Math.min(.25,(top(s.on,0,0,0,.6)??s.at[1])-s.at[1]))
    if (s.kind==='tub') {
      const b=home.size(s.on)
      if (!b) return false
      let rim=0
      for (const k of [.3,.34,.38,.42,.46]) for (const x of [-1,1]) rim=Math.max(rim,Math.min(b.h,(top(s.on,.1,x*k)??s.at[1])-s.at[1]))
      s.rim=rim||b.h*.8
      s.surface=s.rim-.085
      s.high=s.surface-.42
    }
    // A table may be drawn smaller than its box: the chair goes on until the edge is really near
    if (s.table && s.kind==='seat') for (let k=.16;k<.9;k+=.04) {
      const y=home.top(s.table,at[0]+sin*k,at[2]+cos*k,s.at[1])
      if (y===undefined || y<s.at[1]+.4) continue
      const by=k-.3
      if (Math.abs(by)>.03) {at[0]+=sin*by;at[2]+=cos*by;s.pull=(s.pull??0)-by}
      s.top=y-s.at[1]-(s.high-.09)
      break
    }
    if (s.top===undefined && (s.table || ['cook','coffee','music'].includes(s.what) && !s.help)) {
      // Some tops cannot be hit from above: then the size in the catalogue says it
      const id=s.table??s.host??s.thing,known=home.size(id),y=[.42,.5,.36].map(k=>top(id,s.what==='cook'?k+.05:s.host?k-.04:k)).find(y=>y!==undefined)??(known && s.at[1]+Math.min(known.h,.95))
      if (y===undefined) return false
      const body=s.kind==='seat'?s.high-.09:0
      s.top=y-s.at[1]-body
      if (s.kind==='stand' && s.top>.5) {s.raise=s.top-.48;s.top=.48}
    }
    s.goal=[at[0],s.at[1]+(s.high??0)+s.raise,at[2]]
    return s.fit=true
  }
  const slides=new Map()
  // The doors on somebody's way
  function doors(e,plan) {
    const way=e.p.way
    if (e.doorsOf!==way) {
      e.doorsOf=way
      e.doors=!way?[]:plan.openings.flatMap(o=>{
        const r=plan.rooms.find(r=>r.id===o.room),a=r?.poly[o.edge],b=r?.poly[(o.edge+1)%r.poly.length],y=r && plan.levels.find(l=>l.id===r.level)?.y
        if (!a || o.kind!=='door') return []
        const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],mid=[a[0]+u[0]*o.at,a[1]+u[1]*o.at],off=q=>(q[0]-mid[0])*-u[1]+(q[2]-mid[1])*u[0],along=q=>(q[0]-mid[0])*u[0]+(q[2]-mid[1])*u[1]
        const through=way.slice(1).some((q,i)=>{const p=way[i],m=off(p),n=off(q);if (m*n>0 || m===n || Math.abs(p[1]-y)>.5) return false;const k=m/(m-n);return Math.abs(along(p)+(along(q)-along(p))*k)<o.width/2})
        return through?[{id:o.id,mid}]:[]
      })
    }
    return e.doors
  }
  const speed=pace(()=>{for (const e of all.values()) if (e.body) refine(e).catch(error=>console.error(error))})
  async function refine(e) {
    const level=speed.level,kind=e.kind
    if (e.level===level) return
    const skin=await thinner(kind,level)
    if (e.gone || e.kind!==kind || speed.level!==level) return
    e.level=level
    e.body.traverse(o=>{if (o.isSkinnedMesh && !o.userData.hair) o.geometry=skin})
    e.material.userData.hair?.(skin,level)
    request()
  }
  async function dress(e) {
    const {kind}=e.p,[m,clips]=await Promise.all([model(kind),motions()])
    if (e.gone || e.p.kind!==kind) return
    if (e.kind!==kind) {
      clean(e,true)
      if (e.body) {e.root.remove(e.body);e.material.dispose()}
      e.kind=kind
      e.body=copy(m.gltf.scene)
      e.material=coat(m)
      e.body.traverse(o=>{if (o.isMesh) {o.material=e.material;o.frustumCulled=false}})
      e.k=new Body(e.body,clips)
      e.k.fit=m.fit
      outline(e.body,e.material)
      e.material.userData.hair?.(null,0)
      e.root.add(e.body)
      e.level=0
      if (speed.level) refine(e).catch(error=>console.error(error))
    }
    e.natural=m.k.colours.coat
    tint(e.material,m.k,e.p.colours)
    request()
  }
  // What someone shows with paws and face at this moment, the same on every screen: {hand,head} or {clip}, at which second of it
  function shows(e,clock,everyone) {
    const g=still.matches?e.p.gesture:showing(e.p,clock,everyone),since=g?(clock-g.at)/1000:-1
    if (!(since>=0)) return
    if (g.name==='wave' && since<2) return {what:{clip:'wave'},t:since,eyes:'happy_arc'}
    const combo=g.name==='emote' && since<EMOTES[g.what] && COMBOS[g.what]
    if (!combo) return
    const [hand,head,look,later]=combo
    let now=look
    // Eyes that change on the way, in every round
    if (later) for (const [at,name] of later) if (since%4>=at) now=name
    return {what:{hand,head},t:since,eyes:now}
  }
  return {
    show(people,now) {
      ahead=now-Date.now()
      const here=new Set(people.map(p=>p.id))
      for (const [id,e] of all) if (!here.has(id)) {
        e.gone=true
        clean(e,true)
        e.material?.dispose()
        group.remove(e.root)
        all.delete(id)
      }
      for (const p of people) {
        let e=all.get(p.id)
        if (!e) {
          e={root:new T.Group(),turn:p.look??p.face??0,waved:p.gesture?.at}
          e.root.add(shade())
          group.add(e.root)
          all.set(p.id,e)
        }
        e.p=p
        dress(e).catch(error=>console.error(error))
      }
      request()
    },
    after(cb) {after=cb},
    // The floor it is on now. On its way upstairs that is not yet the one it is going to.
    where(id) {const e=all.get(id);return e?.at && {at:e.at,level:e.floor??e.p.level}},
    took:speed.took,
    get count() {return all.size},
    // Of each one now, for the record
    get triangles() {const n=[];for (const e of all.values()) {let t=0;e.body?.traverse(o=>{if (o.isSkinnedMesh && !t) t=o.geometry.index.count/3});n.push(t)} return n},
    clear() {this.show([],Date.now())},
    // rich: a card with room to spare also shows people breathe
    step(now,{rich,level,plan}) {
      const dt=Math.min(.1,(now-last)/1000)
      last=now
      if (!all.size) return after(all),''
      const clock=Date.now()+ahead,time=still.matches?0:clock/1000
      let busy=''
      const games=new Map(),baths=new Map(),playing=new Map()
      slides.clear()
      const wanted=new Set()
      const everyone=[...all.values()].map(e=>e.p)
      for (const e of all.values()) {
        const w=place(e.p,clock),floor=plan.levels.find(l=>l.id===level)
        // Settle, do, get up: a new thing starts when the last one is over, and on the spot where it is done
        const doing=w.there && e.p.doing,away=doing?.kind==='out',want=doing && !away?key(doing):null
        if (want && e.pose?.key!==want && !(e.w>0)) {e.pose={...doing,key:want};e.w=0;e.first=!e.known}
        // Only who sat there before the page came is simply there
        e.known=true
        const s=e.pose
        if (s && !s.fit && e.body && !fit(e) && now-(s.asked??=now)>4000) {s.goal=[s.at[0],s.at[1]+(s.high??={seat:.45,bed:.5}[s.kind]??0),s.at[2]];s.raise=0;s.fit=true}
        const on=!!s && s.key===want
        if (s && (s.fit || !on)) e.w=still.matches || on && e.first?+on:Math.min(1,Math.max(0,e.w+(on?dt/.62:-dt/.6)))
        if (s && !on && !(e.w>0)) {e.pose=null;clean(e,true)}
        const act=e.pose,x=e.w>0 && act?e.w:0,soft=x*x*(3-2*x)
        let at=w.at,face=w.face
        if (act && x) {
          at=act.goal.map((n,i)=>w.at[i]+(n-w.at[i])*soft)
          if (act.kind!=='stand' && act.kind!=='mat' && act.kind!=='dance') at[1]+=.15*Math.sin(Math.PI*soft)
          if (on) face=act.face
          else if (!w.moving) face=act.face
          if (act.pull) slides.set(act.on,[-Math.sin(act.face)*act.pull*soft,-Math.cos(act.face)*act.pull*soft])
        }
        // Steps go by how far one has come, so that the feet stay on the floor
        const came=e.was?Math.hypot(w.at[0]-e.was[0],w.at[2]-e.was[2]):0
        e.was=w.at
        e.trod=((e.trod??0)+(came<.5?came:0))%240
        e.walk=still.matches?+w.moving:Math.min(1,Math.max(0,(e.walk??0)+(w.moving?dt/.16:-dt/.22)))
        const gesture=e.p.gesture,show=shows(e,clock,everyone)
        // Two who meet paw to paw: a small step towards each other
        const since=gesture?.name==='five'?(clock-gesture.at)/1000:-1,mate=since>=0 && since<1.5 && !w.moving && all.get(gesture.to)
        let five
        if (mate?.root && e.k) {
          const way=point.set(mate.at?.[0]-at[0],0,mate.at?.[2]-at[2]),far=way.length(),near=smooth(since/.45)*(1-smooth((since-1.1)/.4))
          if (far>.05 && far<2) {
            way.divideScalar(far)
            const free=o=>!o.kind3 || o.kind3==='stand',step=free(e)?Math.max(-.12,Math.min(.4,(far-.78)/(free(mate)?2:1)))*near:0
            at=[at[0]+way.x*step,at[1],at[2]+way.z*step]
            if (free(e)) face=Math.atan2(way.x,way.z)
            five={way:way.clone(),mate}
          }
        }
        if (w.moving && !still.matches) for (const d of doors(e,plan)) if (Math.hypot(w.at[0]-d.mid[0],w.at[2]-d.mid[1])<1.45) wanted.add(d.id)
        e.at=five?e.at??at:at
        e.moving=w.moving
        e.floor=w.moving || !w.there?plan.levels.reduce((b,l)=>l.y<=at[1]+.3 && l.y>b.y || b.y>at[1]+.3?l:b).id:e.p.level
        e.kind3=x>.5?act.kind:null
        const turn=Math.atan2(Math.sin(face-e.turn),Math.cos(face-e.turn))
        e.turn+=still.matches || e.first && on?turn:turn*Math.min(1,dt*9)
        if (e.body) {e.body.position.set(0,0,0);e.body.rotation.set(0,0,0)}
        const k=e.k,low=act && x && ['seat','floor','bed','tub'].includes(act.kind),sunk=low?({bed:.21,tub:0}[act.kind]??-.09)*soft:0
        let extra
        if (k) {
          let meet
          if (five) {
            // Each paw in the middle between the two, at a height both can reach. Who looks elsewhere gives one paw.
            const other=five.mate.high??0,mine=at[1]+sunk,y=Math.min(.7,Math.max(.46,.62+(other-mine)/2)),cos=Math.cos(e.turn),sin=Math.sin(e.turn),half=Math.min(.4,Math.hypot(five.mate.root.position.x-at[0],five.mate.root.position.z-at[2])/2)
            const lx=five.way.x*cos-five.way.z*sin,lz=five.way.x*sin+five.way.z*cos
            meet={}
            for (const [side,s] of [['Left',1],['Right',-1]]) if (lz>.8 || s*lx>0) meet[side]=new T.Vector3(lx*half+lz*.25*s,y,lz*half-lx*.25*s)
          }
          e.high=at[1]+sunk
          // Whoever sits within an arm's length, and on which side
          k.near={Left:0,Right:0}
          if (low) for (const o of all.values()) if (o!==e && o.at && Math.abs(o.at[1]-at[1])<.5) {
            const dx=o.at[0]-at[0],dz=o.at[2]-at[2],far=Math.hypot(dx,dz),aside=dx*Math.cos(e.turn)-dz*Math.sin(e.turn)
            if (Math.abs(aside)>far*.6) {const side=aside>0?'Left':'Right';k.near[side]=Math.max(k.near[side],1-smooth((far-.72)/.3))}
          }
          if (act && on) act.age=still.matches?12:Math.max(0,(clock-arrives(e.p))/1000)
          extra=perform(k,{time,dt:still.matches?0:dt,walk:smooth(e.walk),gone:e.trod,act:x?act:null,w:soft,n:hash(e),fetching:x?undefined:w.fetching,
            carrying:!x && w.fetched && e.p.doing?.what==='read',gesture:show?.what,gt:show?.t,five:meet,ft:since})
          if (x) {
            if (act.kind==='shower') extra.rain=true
            if (act.what==='play' && on) games.set(act.thing,[...games.get(act.thing)??[],e])
            if ((act.what==='music' || act.what==='dance') && on && (act.what==='dance' || act.age>2.2) && home.size?.(act.thing)) playing.set(act.thing,playing.get(act.thing) || (!floor || e.floor===level))
            if (act.kind==='tub') baths.set(act.on,act)
          }
        }
        if (act?.raise && x) {
          const o=prop(e,'stool',()=>things.stool(act.raise),e.root)
          o.position.y=-act.raise*soft
        }
        if (act?.what==='exercise' && x) {const o=prop(e,'mat',things.rug,group);o.position.set(act.goal[0],act.goal[1]+.003,act.goal[2]);o.rotation.y=act.face;o.scale.z=Math.max(.05,soft)}
        e.root.position.set(at[0],at[1]+(still.matches?0:extra?.hop??0)*soft,at[2])
        e.root.rotation.set(0,e.turn+(still.matches?0:extra?.spin??0)*soft,0)
        if (e.body) {
          e.body.position.y+=sunk
          e.body.rotation.x=act?.kind==='bed'?-Math.PI/2*soft:0
        }
        if (k) {
          if (extra?.rain) {
            const o=prop(e,'rain',()=>things.drops(46,.0035,.06),e.root)
            o.userData.set(time,(u,a,b)=>[(a-.5)*.62,1.95*(1-u),(b-.5)*.62,soft])
          }
          handle(e,extra,time,x || 1)
          clean(e)
        }
        e.root.children[0].visible=!(x && (low || act.raise))
        // Off through the door: the last steps are not seen
        const gone=e.p.doing?.kind==='out'?Math.hypot(w.at[0]-e.p.doing.at[0],w.at[2]-e.p.doing.at[2]):9
        e.away=!!away
        e.root.scale.setScalar(Math.min(1,Math.max(.001,(gone-.02)/.3)))
        e.root.visible=!away && (!floor || e.floor===level || w.at[1]<floor.y+floor.height*.6 && w.at[1]>floor.y-.6)
        // Eyes close for sleep, and for a moment now and then
        const u=e.material?.userData.u,gaze=e.material?.userData.gaze
        let looking=false
        if (gaze) {
          const blink=still.matches?0:Math.max(0,1-Math.abs((clock/1000+hash(e)*.7)%4.3-.12)/.09)
          looking=gaze.step(show?.eyes??(since>.5 && since<1.4 && five?'happy_dome':extra?.shut && soft>.5?'closed_arc':extra?.look??''),still.matches?0:dt,Math.min(1,blink))
        }
        if (u) {
          // Most lamps of a room reach things as the light of that room. The first time at once, then as it walks from one to the next.
          const lit=home.lit?.(at)
          if (lit) {u.room.value.lerp(lit,e.lit?Math.min(1,dt*5):1);e.lit=true}
          u.deep.value=act?.kind==='tub' && x>.75?act.at[1]+act.surface-.004:-1e3
        }
        if (Math.abs(turn)>.02 && !still.matches) busy='walk'
        if (w.moving || show || k?.on>0 || five || looking || !w.there || act && x!==+on || extra?.hop && rich && !still.matches) busy='walk'
        else if (gesture && gesture.at>clock && gesture.at<clock+9000) busy='walk'
        else if ((rich || act) && !away && !still.matches) busy||='idle'
      }
      // The shade where things touch is kept while nobody walks. Whoever sways or reaches more than a finger's breadth takes it along too.
      if (busy==='idle') for (const e of all.values()) if (e.k && e.root.visible && HELD.some(b=>e.k.bones[b].getWorldPosition(point).distanceTo(e.shade?.[b]??turnedAway)>.005)) {busy='walk';break}
      if (busy==='walk') for (const e of all.values()) if (e.k && e.root.visible) {e.shade??={};for (const b of HELD) e.k.bones[b].getWorldPosition(e.shade[b]??=new T.Vector3())}
      home.slide?.(slides)
      if (home.ajar?.(wanted,dt)) busy='walk'
      for (const [id,g] of tubs) if (!baths.has(id)) {things.drop(g);tubs.delete(id)}
      for (const [id,s] of baths) {
        const b=home.size(id)
        if (!b) continue
        if (!tubs.has(id)) {
          const g=things.water(Math.max(b.w,b.d)*.78,Math.min(b.w,b.d)*.64),duck=real('dc-rubber-duck',1)
          g.matrixAutoUpdate=false
          g.matrix.fromArray(b.matrix)
          if (b.d>b.w) g.matrix.multiply(new T.Matrix4().makeRotationY(Math.PI/2))
          if (duck) {duck.name='duck';g.add(duck)}
          group.add(g)
          tubs.set(id,g)
        }
        const g=tubs.get(id),duck=g.getObjectByName('duck')
        g.matrix.elements[13]=s.at[1]+s.surface
        g.matrixWorldNeedsUpdate=true
        if (duck) {duck.position.set(.03*Math.sin(time*.4),-.02+.006*Math.sin(time*1.7),.06+.03*Math.cos(time*.33));duck.rotation.set(.05*Math.sin(time*1.7),time*.12,0)}
      }
      for (const [id,g] of tunes) if (!playing.has(id)) {things.drop(g);tunes.delete(id)}
      for (const [id,seen] of playing) {
        const b=home.size(id)
        if (!b) continue
        if (!tunes.has(id)) {const g=things.notes();group.add(g);tunes.set(id,g)}
        const g=tunes.get(id)
        g.position.set(b.matrix[12],b.matrix[13]+b.h,b.matrix[14])
        g.visible=seen
        g.userData.set(time)
      }
      for (const [id,g] of screens) if (!games.has(id)) {g.drop();screens.delete(id)}
      for (const [id,players] of games) {
        if (!screens.has(id)) {
          const at=home.screen?.(id)
          if (!at) continue
          const g=screen()
          g.mesh.matrixAutoUpdate=false
          g.mesh.matrix.copy(at)
          group.add(g.mesh)
          screens.set(id,g)
        }
        screens.get(id).step(now,players.sort((a,b)=>a.p.since-b.p.since).slice(0,4).map(e=>e.p.colours.coat??e.natural??'#ffffff'))
        screens.get(id).mesh.visible=players.some(e=>e.root.visible)
      }
      after(all)
      return busy
    }
  }
}
