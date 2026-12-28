// The hand-painted plants and the paper-cut lawn of Formosa Sports.
// A spray is one square with a painted picture that turns to the eye; a blade is a flat strip. Both take one light for the
// whole sheet, from the place where it grows, so nothing inside a crown looks shaded by a computer.
import * as T from 'three'
import {inside} from './geometry.js'

// 1 while the picture ends in the neutral curve, 0 for the film curve
export const clean={value:0}
// The lawn writes .2 as their alpha: no contact shade, no lines on them (frame.js). Each tuft would get a dark rim.
export const wind={time:{value:0},force:{value:1}}
// Broad fronts run over lawn and trees at the same moment. The trunk stands still, only the leaves tremble.
const WIND=`uniform float windTime,windForce;
  float gust(vec2 g){
    float al=dot(g,vec2(.83,.56)),ac=dot(g,vec2(-.56,.83)),fr=al*.40-windTime*1.55+1.1*sin(ac*.23+windTime*.11)+.55*sin(ac*.61-al*.17+1.7);
    return smoothstep(.38,1.,.5+.5*sin(fr))*(.45+.55*smoothstep(-.35,.45,sin(ac*.31+al*.07-windTime*.19)+.45*sin(al*.13+ac*.12)))*windForce;
  }
  float lift(float gu){return 1.+.050*step(.28,gu)+.065*step(.60,gu);}
`
// The colours were chosen by eye on the screen. Light changes how bright they are; the greens of the lawn decide the hue.
const PAINT=`
  uniform float cleanCurve;
  vec3 greens(vec3 c,float k){
    float y=dot(c,vec3(.3,.6,.1)); y*=1.32-.38*y;
    return mix(c,y*mix(mix(vec3(.38,1.45,.36),vec3(.60,1.31,.32),smoothstep(.20,.46,y)),vec3(.92,1.14,.34),smoothstep(.44,.70,y)),k);
  }
  // A curve comes later. Give it what it turns into exactly this colour.
  vec3 screen(vec3 c){
    if(cleanCurve>.5){
      vec3 q=min(pow(clamp(c,0.,1.),vec3(2.2)),vec3(.76));
      float m=min(q.r,min(q.g,q.b));
      return (q+(m<.04?.4*sqrt(m)-m:.04))*.79;
    }
    const mat3 enter=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
    const mat3 leave=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    vec3 y=clamp(inverse(leave)*pow(clamp(c,0.,.97),vec3(2.2)),0.,.93);
    vec3 a=1.-.983729*y,b=.0245786-.432951*y,d=-(.000090537+.238081*y);
    return max(inverse(enter)*((-b+sqrt(b*b-4.*a*d))/(2.*a)),0.)*.577;
  }
  vec3 lamp(vec3 e){float g=max(dot(e,vec3(.3,.6,.1)),1e-4); g=mix(g,.42*pow(g/.42,.62),cleanCurve*step(.02,g)); vec3 night=mix(vec3(.62,.88,1.7),vec3(1.),max(1.-cleanCurve,smoothstep(.02,.3,g))); return night*mix(vec3(1.),e/g,mix(.45,.18,cleanCurve))*min(1.22,pow(g*LEVEL));}`

const shared=(s,level)=>{
  s.uniforms.windTime=wind.time
  s.uniforms.windForce=wind.force
  s.uniforms.cleanCurve=clean
  s.fragmentShader=PAINT.replace('LEVEL',level)+'\n'+s.fragmentShader
}

// Corners of one square hang together after compression. Find each square again: its middle, its size, its cell.
export function sprays(geometry) {
  if (geometry.attributes.spray) return
  const {position:p,uv,index}={...geometry.attributes,index:geometry.index}
  const n=p.count, root=Int32Array.from({length:n},(_,i)=>i)
  const find=i=>{while(root[i]!==i) i=root[i]=root[root[i]]; return i}
  for (let i=0;i<index.count;i+=3) for (const k of [1,2]) root[find(index.getX(i+k))]=find(index.getX(i))
  const sum=new Map()
  for (let i=0;i<n;i++) {
    const r=find(i), s=sum.get(r)??[0,0,0,0,0,0]
    s[0]+=p.getX(i);s[1]+=p.getY(i);s[2]+=p.getZ(i);s[3]+=uv.getX(i);s[4]+=uv.getY(i);s[5]++
    sum.set(r,s)
  }
  const spray=new Float32Array(n*4), corner=new Float32Array(n*3)
  for (let i=0;i<n;i++) {
    const s=sum.get(find(i)), c=s.map(v=>v/s[5])
    const half=Math.hypot(p.getX(i)-c[0],p.getY(i)-c[1],p.getZ(i)-c[2])/Math.SQRT2
    spray.set([c[0],c[1],c[2],half],i*4)
    // 0: a spray of leaves, any way up. 1: a plant drawn whole. 2: bamboo that hangs
    corner.set([Math.sign(uv.getX(i)-c[3]),-Math.sign(uv.getY(i)-c[4]),c[4]>.667?2:c[3]>.5?1:0],i*3)
  }
  geometry.setAttribute('spray',new T.BufferAttribute(spray,4))
  geometry.setAttribute('corner',new T.BufferAttribute(corner,3))
}

const TURN=`
  mat3 stand=mat3(modelMatrix);
  #ifdef USE_INSTANCING
    stand=stand*mat3(instanceMatrix);
  #endif
  vec3 root=spray.xyz;
  #ifdef USE_INSTANCING
    root=(instanceMatrix*vec4(root,1.)).xyz;
  #endif
  root=(modelMatrix*vec4(root,1.)).xyz;
  float whole=min(corner.z,1.),gu=gust(root.xz),rn=fract(sin(dot(spray.xz,vec2(127.1,311.7)))*437.5);
  vec3 toRight=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),toTop=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  toTop=normalize(mix(toTop,vec3(0.,1.,0.)+toTop*.25,whole));
  float roll=rn*6.2832*(1.-whole)+(rn-.5)*.35*step(1.5,corner.z)+(.020*windForce+.040*gu)*sin(windTime*(1.7+rn*1.5)+rn*12.)*(1.-.6*whole);
  vec2 k=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*corner.xy;
  vec3 offset=(toRight*k.x+toTop*k.y)*spray.w;
  offset.xz+=vec2(.83,.56)*gu*.05*spray.w*(1.+corner.y);
  vec3 transformed=spray.xyz+transpose(stand)*offset;`

export function painted(map) {
  const m=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaToCoverage:true})
  m.name='painted leaves'
  m.onBeforeCompile=s=>{
    shared(s,'.60,.22')
    s.vertexShader='attribute vec4 spray; attribute vec3 corner,_tint; varying vec3 sheet; varying float airy;\n'+WIND+s.vertexShader
      .replace('#include <begin_vertex>',TURN+'\nsheet=_tint*(.5+.5*lift(gu)); airy=gu;')
      // One shadow for a sheet: asked at its middle, a little out of the crown.
      .replace('#include <shadowmap_vertex>','worldPosition=vec4(root+normalize(stand*normal)*spray.w*.9,1.);\n#include <shadowmap_vertex>')
    s.fragmentShader='varying vec3 sheet; varying float airy;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 leaf=texture2D(map,vMapUv);
        vec2 px=fwidth(vMapUv)*vec2(textureSize(map,0));
        float cover=leaf.a-.5+.05*max(0.,log2(max(px.x,px.y)));
        diffuseColor=vec4(1.,1.,1.,clamp(cover/max(fwidth(leaf.a),.02)+.5,0.,1.));
        if(diffuseColor.a<.04) discard;`)
      // Leaves let the sun through: the far side of a crown is not grey.
      .replace('#include <normal_fragment_maps>',`normal=normalize(vNormal);
        #if NUM_DIR_LIGHTS>0
          normal=normalize(normal+.55*directionalLights[0].direction);
        #endif`)
      .replace('#include <opaque_fragment>',`
        vec3 paint=pow(leaf.rgb,vec3(1./2.2))*sheet;
        outgoingLight=screen(greens(paint*lamp(outgoingLight),.8));
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey=()=>'painted'
  return m
}
export function shade(map,Kind=T.MeshDepthMaterial,options={depthPacking:T.RGBADepthPacking}) {
  const m=new Kind({map,alphaTest:.5,side:T.DoubleSide,...options})
  m.onBeforeCompile=s=>{
    s.uniforms.windTime=wind.time
    s.uniforms.windForce=wind.force
    s.vertexShader='attribute vec4 spray; attribute vec3 corner;\n'+WIND+s.vertexShader.replace('#include <begin_vertex>',TURN)
  }
  m.customProgramCacheKey=()=>'painted-shade'+Kind.name
  return m
}

// ---- lawn
// A tuft: flat blades that lean outwards, foot and tip in two steps of colour with a clean cut between them.
function tuft(blades,width,cut) {
  const v=[]
  for (let i=0;i<blades;i++) {
    const a=i*2.4+.5,c=Math.cos(a),s=Math.sin(a),r=.05+.10*(i%3)/2,o=.20+.34*((i*5)%7)/6,H=.66+.42*((i*3)%7)/6,m=r+(o-r)*.34
    const P=(x,y,e,k)=>v.push(c*x+s*width*.5*e,y,s*x-c*width*.5*e,k)
    if (cut) {
      P(r,0,1,0);P(r,0,-1,0);P(m,H*.6,.86,0); P(m,H*.6,.86,0);P(r,0,-1,0);P(m,H*.6,-.86,0)
      P(m,H*.6,.86,1);P(m,H*.6,-.86,1);P(o,H,0,1)
    } else {P(r,0,1,1);P(r,0,-1,1);P(o*.8,H*.96,0,1)}
  }
  return new Float32Array(v)
}
const near=tuft(6,.125,true), far=tuft(4,.30,false)

function blades(map,size,high) {
  const m=new T.MeshLambertMaterial({side:T.DoubleSide})
  m.name='lawn'
  m.onBeforeCompile=s=>{
    shared(s,'.55,.40')
    Object.assign(s.uniforms,{ground:{value:map},tile:{value:new T.Vector2(...size)},high:{value:high}})
    s.vertexShader='attribute vec4 blade,place; uniform sampler2D ground; uniform vec2 tile; uniform float high; varying vec3 sheet; varying float glow;\n'+WIND+s.vertexShader
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>',`
        float a=place.w*6.2832,z=fract(place.w*91.7),t=blade.y,s=high*(.72+.56*fract(place.w*37.3)),gu=gust(place.xz);
        vec3 q=vec3(blade.x*cos(a)-blade.z*sin(a),0.,blade.x*sin(a)+blade.z*cos(a));
        vec3 transformed=place.xyz+q*s+vec3(0.,t*s,0.);
        transformed.xz+=vec2(.83,.56)*(t*sqrt(t)*s*(.10*windForce+.52*gu))+t*t*s*windForce*vec2(.10*sin(windTime*2.3+place.x*2.+z*6.),.07*sin(windTime*1.9+place.z*2.3+z*9.));
        transformed.y-=t*t*s*.30*gu;
        vec3 g=pow(textureLod(ground,vec2(place.x,-place.z)/tile,3.).rgb,vec3(1./2.2));
        // One wash with the ground it grows from: no blade has a colour of its own, only its tip catches a little light,
        // and from further off not even that
        float off=smoothstep(7.,26.,length((modelViewMatrix*vec4(place.xyz,1.)).xyz));
        sheet=g*(1.+(lift(gu)-1.)*.6)*mix(vec3(1.),mix(vec3(1.11,1.08,.98),vec3(1.045,1.035,1.),off),smoothstep(.15,1.,t)); glow=blade.w*t*(1.-off);`)
      .replace('#include <shadowmap_vertex>','worldPosition=modelMatrix*vec4(place.xyz+vec3(0.,.02,0.),1.);\n#include <shadowmap_vertex>')
    s.fragmentShader='varying vec3 sheet; varying float glow;\n'+s.fragmentShader
      .replace('#include <normal_fragment_maps>','normal=normalize(vNormal);')
      .replace('#include <opaque_fragment>',`
        float back=0.;
        #if NUM_DIR_LIGHTS>0
          back=max(dot(-normalize(vViewPosition),-directionalLights[0].direction),0.);
          back=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.);
        #endif
        vec3 e=outgoingLight*(1.+.35*glow*back*back);
        outgoingLight=screen(sheet*lamp(e));
        #include <opaque_fragment>
        gl_FragColor.a=.2;`)
  }
  m.customProgramCacheKey=()=>'lawn'
  return m
}

// The ground under the blades: the same colours and the same light, so a gap does not show.
export function meadow(source,size) {
  const m=new T.MeshLambertMaterial({map:source.map})
  m.name=source.name
  m.onBeforeCompile=s=>{
    shared(s,'.55,.40')
    s.fragmentShader=s.fragmentShader
      .replace('#include <map_fragment>','vec3 sheet=pow(texture2D(map,vMapUv).rgb,vec3(1./2.2)); diffuseColor=vec4(1.);')
      .replace('#include <opaque_fragment>','outgoingLight=screen(sheet*lamp(outgoingLight));\n#include <opaque_fragment>\ngl_FragColor.a=.2;')
  }
  m.customProgramCacheKey=()=>'meadow'
  return m
}

// allowed(x,z): is there open lawn here?
export function grow({map,size,high},box,y,allowed,{density=70,limit=16000,close=true}={}) {
  const [x0,z0,x1,z1]=box, places=[]
  const step=1/Math.sqrt(density), n=Math.ceil((x1-x0)/step)*Math.ceil((z1-z0)/step)
  const every=Math.max(1,n/(limit*1.6))
  let seed=7
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const st=step*Math.sqrt(every)
  for (let z=z0+st/2;z<z1;z+=st) for (let x=x0+st/2;x<x1;x+=st) {
    const px=x+(random()-.5)*st*1.3,pz=z+(random()-.5)*st*1.3,r=random()
    if (places.length<limit*4 && allowed(px,pz)) places.push(px,y,pz,r)
  }
  if (!places.length) return
  const g=new T.InstancedBufferGeometry(), shape=close?near:far
  g.setAttribute('blade',new T.BufferAttribute(shape,4))
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(shape.length/4*3),3))
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(shape.length/4*3).fill(1),3))
  g.setAttribute('place',new T.InstancedBufferAttribute(new Float32Array(places),4))
  g.instanceCount=places.length/4
  g.boundingBox=new T.Box3(new T.Vector3(x0,y,z0),new T.Vector3(x1,y+high*1.4,z1))
  g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere())
  return new T.Mesh(g,blades(map,size,high))
}
export const within=(polys,x,z)=>polys.some(p=>inside([x,z],p))
