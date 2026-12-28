import * as T from 'three'
import {restyle,lookOf} from './look.js'
import {meadow} from './painted.js'

// Distance to the real ground-floor perimeter, including recesses and terraces.
export function contactField(plan,center,diameter,n=192) {
  const data=new Uint8Array(n*n)
  const low=Math.min(...plan.levels.map(l=>l.y))
  const levels=new Set(plan.levels.filter(l=>l.y===low).map(l=>l.id))
  const cell=diameter/n
  const unit=v=>Math.max(0,Math.min(n,Math.floor(v/cell+n/2)))
  for (const room of plan.rooms) {
    if (room.void || !levels.has(room.level)) continue
    room.poly.forEach((a,i)=>{
      const b=room.poly[(i+1)%room.poly.length]
      const x0=Math.min(a[0],b[0])-center.x, x1=Math.max(a[0],b[0])-center.x
      const z0=Math.min(a[1],b[1])-center.z, z1=Math.max(a[1],b[1])-center.z
      const xmax=unit(x1+1.8), zmax=unit(z1+1.8)
      for(let iz=unit(z0-1.8);iz<zmax;iz++) for(let ix=unit(x0-1.8);ix<xmax;ix++) {
        const x=(ix+.5-n/2)*cell,z=(iz+.5-n/2)*cell
        const d=Math.max(0,Math.hypot(Math.max(0,x0-x,x-x1),Math.max(0,z0-z,z-z1))-plan.wall.outer/2)
        const j=iz*n+ix
        data[j]=Math.max(data[j],Math.round(255*(.67*Math.exp(-d/.115)+.33*Math.exp(-d/.56))))
      }
    })
  }
  return data
}

export function backdrop(scene,lib) {
  const uniforms={paper:{value:new T.Color()},zenith:{value:new T.Color()},origin:{value:new T.Vector2()},
    extent:{value:1},contact:{value:null},sunUp:{value:1}}
  const sky=new T.Mesh(new T.SphereGeometry(1,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying float elevation;
      void main(){elevation=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}`,
    fragmentShader:`varying float elevation;uniform vec3 paper,zenith;
      void main(){
        gl_FragColor=vec4(mix(paper,zenith,smoothstep(.0,.8,elevation)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder=-20
  sky.frustumCulled=false
  const floor=new T.Mesh()
  floor.receiveShadow=true
  floor.rotation.x=-Math.PI/2
  scene.add(sky,floor)
  let cosy
  function rebuild(plan,bounds,part) {
    cosy=lookOf(plan)==='toon'
    const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
    const radius=Math.hypot(size.x,size.z)*.5
    const span=2*(radius+Math.max(4,radius*.85))
    uniforms.origin.value.set(center.x,center.z)
    uniforms.extent.value=span
    uniforms.contact.value?.dispose()
    const tex=new T.DataTexture(contactField(plan,center,span),192,192,T.RedFormat)
    tex.magFilter=tex.minFilter=T.LinearFilter
    tex.needsUpdate=true
    uniforms.contact.value=tex
    floor.position.set(center.x,bounds.min.y,center.z)
    floor.geometry.dispose()
    floor.geometry=new T.PlaneGeometry(span,span)
    const uv=floor.geometry.attributes.uv
    for(let i=0;i<uv.count;i++) {
      const [u,v]=lib.size(part?.finish)
      uv.setXY(i,(center.x+(uv.getX(i)-.5)*span)/u,(-center.z+(uv.getY(i)-.5)*span)/v)
    }
    floor.material.dispose()
    const lawn=!!lib.info(part?.finish)?.blades
    const surface=lawn?restyle(meadow(lib.finish(part)),lookOf(plan)):part && plan.outside?.ground!=='ground'?lib.finish(part).clone():new T.MeshStandardMaterial({color:cosy?0x9fcb7c:0xded9ce,roughness:.94})
    const paint=surface.onBeforeCompile
    surface.customProgramCacheKey=()=>'backdrop'+lawn+lookOf(plan)
    surface.onBeforeCompile=s=>{
      paint(s)
      Object.assign(s.uniforms,uniforms,{edgeRadius:{value:lawn?span*.5:radius*(cosy?1.12:1)},lawn:{value:+(lawn||cosy)}})
      s.fragmentShader='uniform vec2 origin; uniform float extent,edgeRadius,sunUp,lawn; uniform vec3 paper; uniform sampler2D contact;\n'+s.fragmentShader
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 offsetXZ=((vec4(-vViewPosition,1.)-viewMatrix[3])*viewMatrix).xz-origin;
        float shadow=texture2D(contact,offsetXZ/extent+.5).r;
        float edge=smoothstep(edgeRadius*.72,extent*.495,length(offsetXZ));
        if(edge>.999) discard;
        outgoingLight=mix(mix(paper,outgoingLight,mix(.42+.25*sunUp,1.,lawn))*(1.-.47*shadow),paper,edge);
        #include <opaque_fragment>`)
    }
    floor.material=surface
    return {center,reach:span*.36}
  }
  function camera(cam,day) {
    sky.position.copy(cam.position)
    // From straight above it has to reach the corners, however far out one goes
    sky.scale.setScalar(cam.isOrthographicCamera?Math.hypot(cam.right-cam.left,cam.top-cam.bottom)/cam.zoom:cam.far*.94)
    uniforms.sunUp.value=day
    uniforms.paper.value.setRGB(.012,.024,.06).lerp(cosy?new T.Color(.55,.66,.68):new T.Color(1.75,1.63,1.44),day)
    uniforms.zenith.value.setRGB(.004,.009,.034).lerp(cosy?new T.Color(.30,.52,.70):new T.Color(.72,1.03,1.55),day)
  }
  return {rebuild,camera}
}
