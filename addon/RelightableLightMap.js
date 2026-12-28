import {Box3,Color,DataTexture,DataUtils,Group,HalfFloatType,LinearFilter,Mesh,RGBAFormat,Vector3} from 'three'
import {unwrapUVs} from 'three/addons/utils/unwrapUVs.js'
import {prepare,relight,stats} from './transport.js'

const white=new Color(1,1,1)
const position=object=>object.getWorldPosition(new Vector3())
function intensity(light) {
  return light.color.clone().multiplyScalar(light.visible?light.intensity:0).toArray()
}

function pointPosition(l) {
  if(!l.isPointLight||l.decay!==2||l.distance!==0) throw Error('Expected unlimited inverse-square PointLight')
  return position(l)
}

function snapshot(root,size) {
  const group=new Group(),originals=new Map()
  root.updateWorldMatrix(true,true)
  root.traverseVisible(object=>{
    if(!object.isMesh) return
    if(object.isInstancedMesh||object.isBatchedMesh||object.isSkinnedMesh||object.morphTargetInfluences)
      throw Error('Pass static triangle meshes or box proxies')
    const proxy=new Mesh(object.geometry,object.material)
    proxy.matrixAutoUpdate=false
    proxy.matrix.copy(object.matrixWorld)
    group.add(proxy)
    originals.set(proxy,object)
  })
  if(!originals.size) throw Error('No visible meshes')
  const atlas=unwrapUVs(group,{resolution:size,padding:1})
  if(!atlas) throw Error('Increase the light map size or simplify the geometry')
  const triangles=[],meshes=[],bounds=new Box3()
  for(const {mesh,faceCharts} of atlas.meshes) {
    const {geometry:g,material,matrixWorld}=mesh
    const {position:xyz,uv1}=g.attributes
    const reversed=matrixWorld.determinant()<0
    const original=originals.get(mesh)
    meshes.push({mesh:original,before:original.geometry,after:g})
    for(let f=0;f<faceCharts.length;f++) {
      const start=3*f
      if(faceCharts[f]<0||start<g.drawRange.start||start>=g.drawRange.start+g.drawRange.count) continue
      const range=Array.isArray(material)&&g.groups.find(a=>start>=a.start&&start<a.start+a.count)
      const m=Array.isArray(material)?material[range?.materialIndex]:material
      if(!m?.visible) continue
      const p=[],uv=[]
      for(const j of reversed?[0,2,1]:[0,1,2]) {
        const i=g.index.getX(start+j)
        const vertex=new Vector3().fromBufferAttribute(xyz,i).applyMatrix4(matrixWorld)
        bounds.expandByPoint(vertex)
        p.push(vertex.toArray())
        uv.push([uv1.getX(i)*size,uv1.getY(i)*size])
      }
      triangles.push({p,uv,color:(m.color??white).toArray()})
    }
  }
  if(!triangles.length) throw Error('No visible triangles with valid UVs')
  return {triangles,meshes,bounds,charts:atlas.charts,warnings:atlas.warnings}
}

/** Cell-centred, first-order diffuse irradiance probes, X fastest. */
export class IrradianceGrid {
  constructor(bounds,resolution) {
    this.bounds=bounds.clone()
    this.resolution=resolution.slice()
    this.sh=new Float32Array(12*resolution[0]*resolution[1]*resolution[2])
  }

  /**
   * Trilinear interpolation with edge clamping, for objects outside the atlas.
   * @param {Vector3} point World position.
   * @param {Vector3} normal Unit world normal.
   * @param {Color} [target] Destination in linear RGB.
   * @returns {Color} Sky plus reflected irradiance, excluding direct sun and point lights.
   */
  getIrradianceAt(point,normal,target=new Color()) {
    const {min,max}=this.bounds,{resolution:r,sh}=this
    const uvw=point.toArray().map((v,k)=>{
      const lo=min.getComponent(k),span=max.getComponent(k)-lo
      return Math.max(0,Math.min(r[k]-1,((span?(v-lo)/span:.5)*r[k]-.5)))
    })
    const [x,y,z]=uvw.map(Math.floor),rgb=[0,0,0]
    for(let i=x;i<=x+1&&i<r[0];i++) for(let j=y;j<=y+1&&j<r[1];j++) for(let k=z;k<=z+1&&k<r[2];k++) {
      const w=(1-Math.abs(i-uvw[0]))*(1-Math.abs(j-uvw[1]))*(1-Math.abs(k-uvw[2]))
      const a=12*(i+r[0]*(j+k*r[1]))
      for(let h=a;h<a+3;h++) rgb[h-a]+=w*(sh[h]+normal.x*sh[h+3]+normal.y*sh[h+6]+normal.z*sh[h+9])
    }
    return target.setRGB(...rgb.map(v=>Math.max(0,v)))
  }
}

/**
 * Static diffuse transport for WebGLRenderer. No animation loop or GPU compute.
 * @example
 * const map = new RelightableLightMap(64)
 * await map.prepare(group, [point])
 * await map.update({sun, sky: {strength: 1}})
 * material.lightMap = map.texture
 * material.needsUpdate = true
 */
export class RelightableLightMap {
  /**
   * @param {number} [size=64] Square uv1 atlas width. One patch per covered texel.
   * @param {Object} [options] Preparation options.
   * @param {number} [options.samples=96] Cosine rays per patch.
   * @param {number} [options.probeRays=64] Spherical rays per probe.
   * @param {number[]} [options.resolution=[4,3,4]] Probe counts along world X,Y,Z.
   * @param {boolean} [options.worker=true] Use a module worker where available.
   */
  constructor(size=64,{samples=96,probeRays=64,resolution=[4,3,4],worker=true}={}) {
    if(size<4||resolution.length!==3||![size,samples,probeRays,...resolution].every(n=>Number.isInteger(n)&&n>0))
      throw RangeError('Invalid atlas, sample or probe count')
    this.size=size
    this.options={samples,probeRays,resolution:resolution.slice(),worker}
    this.texture=new DataTexture(new Uint16Array(size*size*4),size,size,RGBAFormat,HalfFloatType)
    this.texture.channel=1
    this.texture.minFilter=this.texture.magFilter=LinearFilter
    this.probes=null
    this.stats=null
    this._pending=new Map()
    this._id=0
  }

  async _run(request) {
    if(!this._worker) {
      const start=performance.now()
      if(request.input) {
        this._transfer=prepare(request.input)
        return {...stats(this._transfer),ms:performance.now()-start}
      }
      return {...relight(this._transfer,request.light),ms:performance.now()-start}
    }
    const id=++this._id
    return new Promise((resolve,reject)=>{
      this._pending.set(id,{resolve,reject})
      this._worker.postMessage({id,...request})
    })
  }

  /**
   * Unwrap visible meshes in world space and measure transport once.
   * @param {Object3D} root Static triangle meshes, including BoxGeometry.
   * @param {PointLight[]} [lamps=[]] Fixed positions, inverse-square, unlimited range.
   * @param {Box3} [bounds] Probe volume. Defaults to the mesh bounds.
   * @returns {Promise<RelightableLightMap>} This mapper, ready for update().
   */
  async prepare(root,lamps=[],bounds) {
    if(this._disposed||this._busy||this.probes) throw Error('Use a new mapper for new geometry')
    const {samples,probeRays,resolution,worker}=this.options
    this._lamps=lamps.slice()
    this._positions=lamps.map(l=>pointPosition(l).toArray())
    if(bounds&&(bounds.isEmpty()||![...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite)))
      throw RangeError('Invalid probe bounds')
    const {triangles,meshes,charts,bounds:box,warnings}=snapshot(root,this.size)
    const volume=(bounds??box).clone()
    const grid={min:volume.min.toArray(),max:volume.max.toArray(),resolution}
    this._failed=null
    this._busy=true
    try {
      if(worker&&typeof Worker!=='undefined') {
        this._worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
        this._worker.onmessage=({data})=>{
          const job=this._pending.get(data.id)
          this._pending.delete(data.id)
          if(data.error) job.reject(Error(data.error))
          else job.resolve(data)
        }
        this._worker.onerror=e=>{
          this._failed=Error(e.message||'Light worker failed')
          this._stop(this._failed)
        }
      }
      const reply=await this._run({input:{size:this.size,samples,probeRays,grid,triangles,charts,lamps:this._positions}})
      if(this._disposed) throw Error('Disposed')
      this.stats={patches:reply.patches,links:reply.links,transferBytes:reply.transferBytes,prepareMs:reply.ms,warnings}
      this.probes=new IrradianceGrid(volume,resolution)
      this._meshes=meshes
      for(const {mesh,after} of meshes) mesh.geometry=after
      return this
    } catch(error) {
      this._stop(error)
      for(const {after} of meshes) after.dispose()
      throw error
    } finally {
      this._busy=false
    }
  }

  /**
   * Snapshot the directional light and registered points. Updates texture and probes in place.
   * @param {Object} [light] Omitted sun or sky is dark.
   * @param {DirectionalLight} [light.sun] Direction from target to source.
   * @param {{strength:number,horizon?:Color,zenith?:Color}} [light.sky] Upper hemisphere, radiance times pi.
   * @returns {Promise<RelightableLightMap>} Render after this resolves.
   */
  async update({sun,sky}={}) {
    if(!this.probes||this._disposed) throw Error('Call prepare() first')
    if(this._failed) throw this._failed
    if(sun&&!sun.isDirectionalLight) throw Error('Expected DirectionalLight')
    if(sky&&(!Number.isFinite(sky.strength)||sky.strength<0)) throw RangeError('Invalid sky strength')
    const lamps=this._lamps.map((l,i)=>{
      if(!pointPosition(l).equals(new Vector3().fromArray(this._positions[i]))) throw Error('Moved point light requires new preparation')
      return intensity(l)
    })
    const values=new Float32Array(48)
    if(sky) for(let i=0;i<16;i++) {
      const t=(Math.floor(i/4)+.5)/4
      const color=(sky.horizon??white).clone().lerp(sky.zenith??white,t)
      color.multiplyScalar(sky.strength).toArray(values,i*3)
    }
    const dir=sun&&position(sun).sub(position(sun.target)).normalize()
    const light={sky:values,lamps,sun:sun?.visible&&sun.intensity?{dir:dir.toArray(),rgb:intensity(sun)}:null}
    const {rgb,sh,ms}=await this._run({light})
    if(this._disposed) throw Error('Disposed')
    const data=this.texture.image.data
    for(let i=0;i<rgb.length/3;i++) {
      for(let k=0;k<3;k++) data[4*i+k]=DataUtils.toHalfFloat(Math.min(65504,rgb[3*i+k]))
      data[4*i+3]=0x3c00
    }
    this.texture.needsUpdate=true
    this.probes.sh.set(sh)
    this.stats.relightMs=ms
    return this
  }

  _stop(error) {
    this._worker?.terminate()
    this._worker=null
    for(const job of this._pending.values()) job.reject(error)
    this._pending.clear()
    this._transfer=null
  }

  /** Stop the worker, restore owned geometry replacements and release the texture. */
  dispose() {
    if(this._disposed) return
    this._disposed=true
    this._stop(Error('Disposed'))
    for(const {mesh,before,after} of this._meshes??[]) {
      if(mesh.geometry===after) mesh.geometry=before
      after.dispose()
    }
    this._meshes=this._lamps=this.probes=null
    this.texture.dispose()
  }
}
