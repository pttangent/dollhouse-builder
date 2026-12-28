// One look for the house, or for a single thing: item.render ?? plan.render. The light stays the live one, only how it is drawn changes.
// Unless someone chooses otherwise: soft light, rounded edges
export const usual='toon'
export const looks=['toon','real','paint','pencil','clay']
export const lookOf=(plan,item)=>item?.render??plan?.render??usual
export const ink={value:0}
// The cosy look has no sharp edge: rounded walls, and furniture modelled again without them
export const cosy=look=>look==='toon'
export const portrait=(plan,a)=>cosy(lookOf(plan)) && a.thumb_soft || a.thumb
const blur={toon:.35,paint:1.4,pencil:1.5,clay:0}
const line={toon:0,paint:.55,pencil:1,clay:.45}
export const drawn=plan=>[plan.render,...plan.items.map(i=>i.render)].some(l=>line[l])

const tools=`
  uniform float inkPass;
  float lumOf(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
  float hash3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float grain(vec3 x){
    vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float bands(float l,float n,float soft){
    float e=log2(max(l,.02))*n;
    return exp2((floor(e)+smoothstep(.5-soft,.5+soft,fract(e)))/n);
  }
`
const draw={
  // Few tones that run into each other, colour a little purer, the tint of the lamp kept
  toon:`
    vec3 sweet=mix(albedo,sqrt(albedo),.3), flatC=max(mix(vec3(lumOf(sweet)),sweet,1.3),0.);
    drawnC=flatC*mix(vec3(1.),shade,.62)*mix(bands(lit,1.05,.45),lit,.8);`,
  // Pigment settles in the grain of the paper, and pales where it ran thin
  paint:`
    float run=grain(place*5.), pulp=grain(place*70.);
    vec3 wash=mix(pow(max(mix(vec3(lumOf(albedo)),albedo,1.35),vec3(.01)),vec3(.8)),vec3(.9,.87,.8),.05+.13*run);
    drawnC=wash*mix(vec3(1.),shade,.55)*(.12+bands(lit*(.8+.4*run),1.3,.2))*(.88+.2*pulp);`,
  // Tone is laid in strokes, more of them where it is darker
  pencil:`
    float tone=sqrt(clamp(lumOf(albedo),0.,1.))*clamp(.22+.62*sqrt(lit),0.,1.2);
    vec2 px=gl_FragCoord.xy+2.2*vec2(grain(place*9.),grain(place*9.+7.));
    float a=abs(fract((px.x+px.y)/6.5)-.5)*2., b=abs(fract((px.x*.42-px.y)/7.)-.5)*2.;
    float s=1.;
    s-=.5*smoothstep(.78,.42,tone)*smoothstep(.45,.9,a);
    s-=.42*smoothstep(.5,.2,tone)*smoothstep(.45,.9,b);
    s-=.3*smoothstep(.3,.05,tone);
    drawnC=mix(vec3(.86,.83,.77),albedo+.2,.34)*s*(.95+.1*grain(place*80.));`,
  clay:`drawnC=vec3(.8,.75,.67)*mix(vec3(1.),shade,.5)*(.16+.84*pow(max(lit,.001),1.25));`
}
const real=l=>!draw[l]
export function flatten(s,look) {
  if (real(look)) return
  if (blur[look]) s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
    #ifdef USE_MAP
      diffuseColor*=texture2D(map,vMapUv,${blur[look].toFixed(1)});
    #endif`)
}
export const sheetBlur=look=>real(look)?1:2**blur[look]
export function stylise(s,look,clear=false) {
  if (real(look)) return
  s.uniforms.inkPass=ink
  s.fragmentShader=tools+s.fragmentShader
    .replace('#include <color_fragment>',look==='clay'?'#include <color_fragment>\ndiffuseColor.rgb=vec3(.7,.665,.61);':'#include <color_fragment>')
    .replace('#include <opaque_fragment>',`
      {
        vec3 albedo=max(diffuseColor.rgb,vec3(.012)), body=max(outgoingLight-totalEmissiveRadiance,0.), drawnC;
        float lit=lumOf(body)/lumOf(albedo);
        vec3 shade=clamp(body/albedo/max(lit,.001),.55,1.6);
        vec3 place=((vec4(-vViewPosition,1.)-viewMatrix[3])*viewMatrix).xyz;
        ${draw[look]}
        outgoingLight=drawnC+totalEmissiveRadiance;
      }
      #include <opaque_fragment>
      ${clear || !line[look]?'':`gl_FragColor.a=mix(1.,${(1-.8*line[look]).toFixed(2)},inkPass);`}`)
    .replace('#include <metalnessmap_fragment>',look==='clay'?'#include <metalnessmap_fragment>\nmetalnessFactor=0.;':'#include <metalnessmap_fragment>')
}
// Leaves and lawns are painted already: their colour and light come as one, so only their tones are set again.
export function restyle(m,look) {
  if (real(look)) return m
  const paint=m.onBeforeCompile,key=m.customProgramCacheKey()
  const tone={
    toon:'outgoingLight=mix(vec3(l),hue*l,1.04)*mix(bands(l,1.4,.3)/l,1.,.75);',
    paint:'outgoingLight=mix(hue*l,vec3(.9,.87,.8),.12+.2*grain(place*5.))*(.9+.17*grain(place*70.));',
    pencil:`float a=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/6.5)-.5)*2.;
      outgoingLight=mix(vec3(.86,.83,.77),hue*.7,.2)*(1.-.5*smoothstep(.55,.12,l)*smoothstep(.45,.9,a)-.35*smoothstep(.22,.03,l));`,
    clay:'outgoingLight=vec3(.8,.75,.67)*(.35+1.1*l);'
  }[look]
  m.onBeforeCompile=s=>{
    paint(s)
    s.uniforms.inkPass=ink
    s.fragmentShader=tools+s.fragmentShader.replace('#include <opaque_fragment>',`{
      float l=max(lumOf(max(outgoingLight,0.)),.004);
      vec3 hue=max(outgoingLight,0.)/l, place=((vec4(-vViewPosition,1.)-viewMatrix[3])*viewMatrix).xyz;
      ${tone}
      outgoingLight=max(outgoingLight,0.);
    }
    #include <opaque_fragment>`)
  }
  m.customProgramCacheKey=()=>key+'-'+look
  return m
}
