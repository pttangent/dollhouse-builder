import * as T from 'three'
import {base,models} from './materials.js'
import {groupGain} from './geometry.js'

const folder=id=>new URL('bakes/'+encodeURIComponent(id)+'/',base)
export async function readBake(input) {
  if (input.mesh) return input
  const id=typeof input==='string'?input:input.id
  return fetch(new URL('bake.json',folder(id))).then(r=>{
    if (!r.ok) throw Error('bake.json · '+r.status)
    return r.json()
  })
}
export async function fetchBake(data) {
  const root=folder(data.id)
  const url=file=>new URL(file,root).href
  const groups=data.lamps??[]
  const [g,...maps]=await Promise.all([
    models.loadAsync(url(data.mesh)),
    ...[data.day,...groups.map(l=>l.file)].map(async file=>{
      const map=await new T.TextureLoader().loadAsync(url(file))
      map.flipY=false
      map.generateMipmaps=false
      map.minFilter=T.LinearFilter
      return map
    })
  ])
  g.scene.updateMatrixWorld(true)
  // Sum once per switch to keep sampler count independent of the number of rooms.
  const {width,height}=maps[0].image
  const target=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:false})
  target.texture.channel=1
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,
    uniforms:{picture:{value:null},gain:{value:0},exponent:{value:data.encode.power}},
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 coord; uniform sampler2D picture; uniform float gain,exponent;
      void main(){vec3 c=texture2D(picture,coord).rgb; gl_FragColor=vec4(gain*pow(c,vec3(exponent)),1.);}`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  let last=''
  function mix(renderer,items) {
    const weights=[1,...groups.map(l=>groupGain(l,items))]
    if (last===weights.join()) return
    last=weights.join()
    const auto=renderer.autoClear, old=renderer.getRenderTarget(), color=renderer.getClearColor(new T.Color()), alpha=renderer.getClearAlpha()
    renderer.autoClear=false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0,0)
    renderer.clear()
    maps.forEach((map,i)=>{
      if (!weights[i]) return
      material.uniforms.picture.value=map
      material.uniforms.gain.value=data.encode.range*weights[i]
      renderer.render(quad,camera)
    })
    renderer.setClearColor(color,alpha)
    renderer.setRenderTarget(old)
    renderer.autoClear=auto
  }
  function dispose() {
    g.scene.traverse(o=>{
      if (!o.isMesh) return
      o.geometry.dispose()
      for (const t of Object.values(o.material)) if (t?.isTexture) t.dispose()
      o.material.dispose()
    })
    for (const map of maps) map.dispose()
    target.dispose()
    quad.geometry.dispose()
    material.dispose()
  }
  return {data,scene:g.scene,mix,chart:target.texture,dispose}
}
