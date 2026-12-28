import * as T from 'three'
import {GTAOShader,generateMagicSquareNoise} from 'three/addons/shaders/GTAOShader.js'

const levels=['light','normal','fine']
export function qualityControl(change) {
  let rank=0,fixed=false,fast=0,slow=0,hold=0,fell=false,asked=0
  function set(next) {
    fast=slow=0
    if (rank===next) return
    hold=next<rank?120:30
    fell||=next<rank
    rank=next
    change(rank)
  }
  return {
    get rank(){return rank},
    get level(){return levels[rank]},
    choose(name) {
      if (name!=='auto' && !levels.includes(name)) throw Error('Unknown quality level')
      fixed=name!=='auto'
      set(fixed?levels.indexOf(name):rank)
      return {level:levels[rank],fixed}
    },
    lower(){fixed=false;set(Math.max(0,rank-1))},
    // Someone who only looks deserves the better picture too: a finished picture that came easily earns a step.
    get idle(){return !fixed && !fell && rank<2 && asked<6},
    rest(ms) {
      asked++
      // The first one still carries the building of the shaders
      if (ms<(rank?30:45)) set(rank+1)
    },
    // Only sample consecutive interactive frames. Idle gaps and loading stalls are not GPU pressure.
    sample(ms) {
      if (fixed) return
      if (hold>0) {hold--;return}
      fast=ms<21?fast+1:Math.max(0,fast-4)
      slow=ms>33.5?slow+1:Math.max(0,slow-1)
      if (slow>=6 && rank) set(rank-1)
      else if (fast>=45 && rank<2) set(rank+1)
    }
  }
}

const vertexShader='varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}'
function quad(uniforms,fragmentShader) {
  return new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false
  }))
}

// Count shared GPU allocations once, including the offscreen targets.
export function textureBytes(texture) {
  const image=texture.image, first=Array.isArray(image)?image[0]:image
  if (!first?.width) return 0
  const channels=texture.format===T.RedFormat?1:texture.format===T.RGFormat?2:texture.isDepthTexture?1:4
  const bytes=texture.type===T.UnsignedByteType?1:[T.HalfFloatType,T.UnsignedShortType].includes(texture.type)?2:4
  return first.width*first.height*(Array.isArray(image)?image.length:first.depth||1)*channels*bytes*(texture.generateMipmaps?4/3:1)
}

export function textureMB(renderer,scene,extra) {
  const seen=new Set()
  let bytes=0
  function add(t) {
    if (!t?.isTexture) return
    const handle=renderer.properties?.get(t).__webglTexture
    if (!handle || seen.has(handle)) return
    seen.add(handle)
    bytes+=textureBytes(t)
  }
  add(scene.environment)
  for (const t of extra) add(t)
  scene.traverse(o=>{
    add(o.shadow?.map?.texture)
    add(o.shadow?.map?.depthTexture)
    add(o.probe?.map.value)
    if (o.material) for (const t of Object.values(o.material)) add(t)
  })
  return Math.ceil(bytes/1e4)/100
}

import {ink} from './look.js'
export function frame(renderer) {
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(1,1)})
  const contact=new T.WebGLRenderTarget(1,1,{format:T.RedFormat,depthBuffer:false})
  const bloom=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const u=T.UniformsUtils.clone(GTAOShader.uniforms)
  u.tNoise.value=generateMagicSquareNoise()
  u.tDepth.value=target.depthTexture
  // What a sofa takes from the wall behind it is solved already, in patches of half a metre.
  // Only the last hand's breadth, finer than a patch, is left to the eye.
  u.radius.value=.2
  u.thickness.value=.3
  u.distanceExponent.value=1.85
  u.distanceFallOff.value=.68
  u.scale.value=1.48
  const ao=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    ...GTAOShader,uniforms:u,depthWrite:false,depthTest:false,
    defines:{...GTAOShader.defines,NORMAL_VECTOR_TYPE:0,SAMPLES:15},
    // A rounding error at the horizon must not go into acos.
    fragmentShader:GTAOShader.fragmentShader.replace('vec2 sinHorizons =','cosHorizons=clamp(cosHorizons,-1.,1.); vec2 sinHorizons =')
  }))
  const photo={value:target.texture}
  const bright=quad({photo},`
    varying vec2 coord; uniform sampler2D photo;
    void main(){
      vec3 c=texture2D(photo,coord).rgb;
      gl_FragColor=vec4(min(c,vec3(9.))*smoothstep(1.6,3.5,max(c.r,max(c.g,c.b))),1.);
    }`)
  const mix=quad({photo,mask:{value:contact.texture},shine:{value:bloom.texture},depth:{value:target.depthTexture},amount:{value:0},
    inkPass:ink,near:{value:.1},far:{value:100},tall:{value:0},pen:{value:1}},`
    varying vec2 coord; uniform sampler2D photo,mask,shine,depth; uniform float amount,inkPass,near,far,tall,pen;
    void main(){
      vec3 col=texture2D(photo,coord).rgb;
      vec2 delta=1./vec2(textureSize(mask,0));
      float v=0.,w=0.,z=texture2D(depth,coord).r;
      // Against the open sky there is nothing to touch
      vec2 px=4./vec2(textureSize(photo,0));
      float open=max(max(texture2D(depth,coord+vec2(px.x,0.)).r,texture2D(depth,coord-vec2(px.x,0.)).r),max(texture2D(depth,coord+vec2(0.,px.y)).r,texture2D(depth,coord-vec2(0.,px.y)).r));
      if(amount>0. && open<1.){
        for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
          vec2 p=coord+vec2(float(x),float(y))*delta;
          float k=1./(1.+900.*abs(texture2D(depth,p).r-z));
          v+=k*texture2D(mask,p).r; w+=k;
        }
        col*=mix(1.,max(.29,v/max(.001,w)),amount*smoothstep(.3,.8,texture2D(photo,coord).a));
      }
      // Raw depth is straight along every flat face, so its bend is an outline or a crease and nothing else.
      if(inkPass>.5){
        vec2 d=pen/vec2(textureSize(photo,0));
        vec4 n=vec4(texture2D(depth,coord+vec2(d.x,0.)).r,texture2D(depth,coord-vec2(d.x,0.)).r,texture2D(depth,coord+vec2(0.,d.y)).r,texture2D(depth,coord-vec2(0.,d.y)).r);
        float c=texture2D(depth,coord).r;
        float a=min(texture2D(photo,coord).a,min(min(texture2D(photo,coord+vec2(d.x,0.)).a,texture2D(photo,coord-vec2(d.x,0.)).a),
          min(texture2D(photo,coord+vec2(0.,d.y)).a,texture2D(photo,coord-vec2(0.,d.y)).a)));
        float metres=tall>0.?near*far/max(1e-4,far-c*(far-near)):1.;
        float span=tall>0.?metres*metres*(far-near)/(near*far):far-near;
        float pixel=pen*(tall>0.?metres*tall:-tall)/float(textureSize(photo,0).y);
        float bend=max(abs(n.x+n.y-2.*c),abs(n.z+n.w-2.*c))*span/pixel;
        col=mix(col,col*vec3(.1,.085,.08),smoothstep(.8,2.4,bend)*clamp((1.-a)*1.25,0.,1.));
      }
      vec3 haze=vec3(0.);
      vec2 pixel=1./vec2(textureSize(shine,0)), dir=vec2(1.,0.);
      for(int i=0;i<12;i++){
        haze+=texture2D(shine,coord+pixel*dir*(.55+.41*float(i))).rgb;
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      }
      gl_FragColor=vec4(col+haze*.007,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`)
  // quality 1: with contact shade. .5: the camera has not moved, keep the shade of the last picture. 0: quick
  draw.textures=[target.texture,target.depthTexture,contact.texture,bloom.texture,u.tNoise.value]
  draw.release=()=>{
    for (const rt of [target,contact,bloom]) rt.dispose()
  }
  let taken=[]
  return draw
  function draw(scene,camera,quality,lines=false) {
    ink.value=0
    if (!quality && !lines || !renderer.extensions.has('EXT_color_buffer_float')) {
      renderer.render(scene,camera)
      // Alpha carries a note for the contact shade. Drawn straight to the page it would let the page through.
      const gl=renderer.getContext?.()
      if (gl?.clearBufferfv && !renderer.getRenderTarget?.()) {
        gl.colorMask(false,false,false,true)
        gl.clearBufferfv(gl.COLOR,0,[0,0,0,1])
        gl.colorMask(true,true,true,true)
      }
      return
    }
    const {x,y}=renderer.getDrawingBufferSize(new T.Vector2())
    target.setSize(x,y)
    bloom.setSize(Math.ceil(x/4),Math.ceil(y/4))
    ink.value=+lines
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(bloom)
    renderer.render(bright,screen)
    // The shade of the last picture fits only where that was taken: a camera set down elsewhere needs its own
    const now=[...camera.matrixWorld.elements,...camera.projectionMatrix.elements,x,y],moved=now.some((n,i)=>n!==taken[i])
    if (quality>.5 || quality>0 && moved) {
      taken=now
      contact.setSize(Math.ceil(x*.67),Math.ceil(y*.67))
      u.resolution.value.set(contact.width,contact.height)
      u.cameraProjectionMatrix.value.copy(camera.projectionMatrix)
      u.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse)
      u.cameraNear.value=camera.near
      u.cameraFar.value=camera.far
      const perspective=Number(!!camera.isPerspectiveCamera)
      if (ao.material.defines.PERSPECTIVE_CAMERA!==perspective) {
        ao.material.defines.PERSPECTIVE_CAMERA=perspective
        ao.material.needsUpdate=true
      }
      renderer.setRenderTarget(contact)
      renderer.render(ao,screen)
    }
    const m=mix.material.uniforms
    m.amount.value=quality>0?.7:0
    m.near.value=camera.near
    m.far.value=camera.far
    // World height of the picture: per metre of distance in perspective, as it is (negative) without
    m.tall.value=camera.isPerspectiveCamera?2/camera.projectionMatrix.elements[5]:-2/camera.projectionMatrix.elements[5]
    m.pen.value=Math.max(1,Math.round(y/900))
    renderer.setRenderTarget(null)
    renderer.render(mix,screen)
  }
}
