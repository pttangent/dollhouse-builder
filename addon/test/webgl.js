import {
  BackSide,BoxGeometry,FloatType,Mesh,MeshLambertMaterial,OrthographicCamera,
  Scene,ShaderMaterial,Vector3,WebGLRenderer,WebGLRenderTarget
} from 'three'
import {LightProbeGridWebGL} from 'three/addons/lighting/LightProbeGridWebGL.js'
import {RelightableLightMap} from '../RelightableLightMap.js'
import {bounds,hours,resolution,study} from '../study.js'
import {points,error,readMap} from './compare.mjs'

// The grid captures incident sky radiance through the open upper hemisphere.
function background() {
  const material=new ShaderMaterial({
    uniforms:{low:{value:null},high:{value:null},strength:{value:0}},side:BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray=position-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 low,high;
      uniform float strength;
      void main() {
        float y=normalize(ray).y;
        gl_FragColor=vec4(y>0.?mix(low,high,y)*strength/3.14159265:vec3(0.),1.);
      }`
  })
  return new Mesh(new BoxGeometry(48,48,48),material)
}

// Isolate indirect light with a unit-white Lambert receiver and no live lights.
function sample(renderer,base,grid,texture) {
  const scene=new Scene(),camera=new OrthographicCamera(-.001,.001,.001,-.001,.1,5)
  const target=new WebGLRenderTarget(1,1,{type:FloatType})
  const receiver=new Mesh(base.geometry,new MeshLambertMaterial({lightMap:texture}))
  receiver.rotation.copy(base.rotation)
  if(grid) scene.add(grid)
  scene.add(receiver)
  const pixel=new Float32Array(4)
  camera.rotation.x=-Math.PI/2
  renderer.setRenderTarget(target)
  const values=points.map(([x,,z])=>{
    camera.position.set(x,1,z)
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,1,1,pixel)
    return Array.from(pixel.subarray(0,3),v=>v*Math.PI)
  })
  renderer.setRenderTarget(null)
  target.dispose()
  receiver.material.dispose()
  return values
}

export async function compare(expected) {
  const renderer=new WebGLRenderer()
  renderer.shadowMap.enabled=true
  const gl=renderer.getContext()
  if(!gl.getExtension('EXT_color_buffer_float')||!gl.getExtension('OES_texture_float_linear')) {
    renderer.dispose()
    return {unsupported:'The r187 grid needs renderable and filterable float textures'}
  }
  const map=new RelightableLightMap(64,{resolution})
  const {group,scene,base,point,setHour}=study()
  const start=performance.now()
  await map.prepare(group,[point],bounds)
  const prepareMs=performance.now()-start
  const grid=new LightProbeGridWebGL(...bounds.getSize(new Vector3()).toArray(),...resolution)
  bounds.getCenter(grid.position)
  const dome=background(),uniforms=dome.material.uniforms
  const rows=[]
  // Warm both paths once. Synchronize uploads and bakes, excluding validation readbacks.
  for(const i of [0,0,1,2,3]) {
    const hour=hours[i],light=setHour(hour)
    const {sky}=light
    uniforms.low.value=sky.horizon
    uniforms.high.value=sky.zenith
    uniforms.strength.value=sky.strength
    gl.finish()
    const a=performance.now()
    await map.update(light)
    renderer.initTexture(map.texture)
    gl.finish()
    const mapMs=performance.now()-a
    const mapped=sample(renderer,base,null,map.texture)
    const readError=error(mapped,readMap(base,map.texture))
    if(!(readError<2)) throw Error('WebGL texture mismatch '+readError+'%')
    scene.add(grid,dome)
    gl.finish()
    const b=performance.now()
    grid.bake(renderer,scene,{cubemapSize:8,bounces:4,near:.01,far:60})
    gl.finish()
    const gridMs=performance.now()-b
    const captured=sample(renderer,base,grid,null)
    const mapError=error(mapped,expected[i]),gridError=error(captured,expected[i])
    if(!Number.isFinite(gridError)||!captured.flat().some(v=>v>0)||!(mapError<8)) throw Error('Invalid indirect samples')
    rows.push({hour,mapMs,mapError,gridMs,gridError})
  }
  const {width,height,depth}=grid.texture.image
  const atlasBytes=width*height*depth*16
  const memory={mapGPU:map.texture.image.data.byteLength,transferCPU:map.stats.transferBytes,
    probesCPU:map.probes.sh.byteLength,gridGPU:2*atlasBytes+9*60*16+6*8*8*8+8}
  grid.dispose()
  map.dispose()
  renderer.dispose()
  return {prepareMs,memory,rows:rows.slice(1)}
}
