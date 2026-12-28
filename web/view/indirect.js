import * as T from 'three'

function texture(w,h,filter) {
  const map=new T.DataTexture(new Uint16Array(w*h*4),w,h,T.RGBAFormat,T.HalfFloatType)
  map.minFilter=map.magFilter=filter
  return map
}

// Only the latest light is wanted, but a pending geometry change must never be lost.
export function indirect(catalogue,finishes,small,apply) {
  let worker,version=0,task,queued,active,resolve,light,data,shape,failed=false
  let lastMotion,ids=[],key,layout,held,delayed
  const assets=new Map(catalogue.items.map(a=>[a.id,a]))
  function stop() {
    worker?.terminate()
    worker=task=queued=shape=lastMotion=layout=delayed=null
    resolve?.()
    active?.map.dispose()
    active?.sh.dispose()
    active=null
  }
  function fail(message) {
    console.warn('Indirect light',message)
    failed=true
    stop()
    apply(null)
  }
  function dispatch() {
    if (!worker || task || !queued) return
    task=queued
    queued=null
    try {worker.postMessage(task)} catch(e) {fail(e.message)}
  }
  function receive({data:result}) {
    if (result.version!==task?.version) return
    if (held) {delayed=result;return}
    task=null
    if (result.error) return fail(result.error)
    if (result.uv) layout=result.uv
    if (queued) return dispatch()
    const first=!active || !!layout
    if (first) {
      active?.map.dispose()
      active?.sh.dispose()
      active={map:texture(result.width,result.height,T.LinearFilter),uv:layout,
        sh:texture(4,Math.max(1,ids.length),T.NearestFilter)}
      active.map.channel=1
      layout=null
    }
    active.map.image.data=result.texels
    active.map.needsUpdate=true
    active.values=new Map(ids.map((id,i)=>[id,result.sh.subarray(i*16,i*16+16)]))
    apply(active,first)
    resolve?.()
  }
  function request(job) {
    if (!worker) return
    if (!queued && !task) data=new Promise(done=>resolve=done)
    queued={version:++version,job:job??queued?.job,light}
    dispatch()
  }
  function change(plan,parts,resolved,options) {
    light=options
    if (failed || typeof Worker==='undefined') return
    if (!plan.rooms.length) {stop();apply(null);return true}
    const items=new Map(plan.items.map(i=>[i.id,i]))
    const list=resolved.items.map(({id,asset})=>[id,asset,items.get(id)?.room,items.get(id)?.tint])
    const signature=JSON.stringify(list)
    const poses=resolved.items.map(i=>i.matrix.join())
    const moved=poses.flatMap((p,i)=>lastMotion?.[i]===p?[]:[i])
    const reset=parts!==shape || signature!==key || moved.length>1 || !!(moved.length && queued?.job)
    if (reset) {
      stop()
      apply(null)
      shape=parts
      ids=list.map(i=>i[0])
      key=signature
      try {worker=new Worker(new URL('./light-worker.js',import.meta.url),{type:'module'})}
      catch(e){fail(e.message);return}
      const current=worker
      worker.onmessage=e=>{if(current===worker) receive(e)}
      worker.onerror=worker.onmessageerror=e=>{if(current===worker) fail(e.message??'Worker error')}
      const used=[...new Set(list.map(i=>i[1]))].map(id=>assets.get(id)).filter(Boolean)
      request({plan,parts,resolved,options:{catalogue:used,finishes,charts:true,...(small?
        {samples:80,spacing:.58,step:.8,probeRays:32}:{samples:160,probeRays:48})}})
    } else if (moved.length) request({item:resolved.items[moved[0]],lamps:resolved.lamps})
    else request()
    lastMotion=poses
    return reset
  }
  function hold(value) {
    held=value
    if (!held && delayed) {
      const result=delayed
      delayed=null
      receive({data:result})
    }
  }
  return {change,hold,relight(options){light=options;request()},async ready(){while(!held && (task || queued)) await data}}
}

export function writeRows(active,order) {
  for (const [i,id] of order.entries()) {
    const values=active.values.get(id)
    if (values) active.sh.image.data.set(values,i*16)
  }
  active.sh.needsUpdate=true
}

// Keep programs, material instances and vertex buffers through the first solve.
export function liveLight(catalogue,finishes,small,request,studio) {
  const blend={value:0},map={value:null},sh={value:null}
  const surface={map,blend}
  let active,order=[],start,bindings=[],byName
  function mix(value) {
    blend.value=value
    studio.mix(value)
  }
  function assign(attribute,indices) {
    for (let i=0;i<indices.length;i+=2) {
      const uv=active.uv[indices[i]],j=indices[i+1]
      attribute.array[i]=uv?.[j]??uv?.[0]??0
      attribute.array[i+1]=uv?.[j+1]??uv?.[1]??0
    }
    attribute.needsUpdate=true
  }
  const worker=indirect(catalogue,finishes,small,(result,first)=>{
    active=result
    if (!active) {
      map.value=sh.value=null
      mix(0)
      request()
      return
    }
    if (first) {
      for (const binding of bindings) assign(...binding)
      map.value=active.map
      sh.value=active.sh
      start=null
    }
    writeRows(active,order)
    request()
  })
  return {...worker,surface,
    step(now,instant) {
      if (!active || blend.value===1) return false
      start??=now
      mix(instant?1:Math.min(1,(now-start)/240))
      return blend.value<1
    },
    finish() {if(active) mix(1)},
    // Pass source indices through batching once. A resize preview borrows committed UVs.
    coordinates(source,preview) {
      if (!preview) {
        bindings=[]
        byName=new Map(source.map((p,i)=>[p.name,i]))
      }
      return source.map((p,i)=>{
        const a=new Float32Array(p.positions.length/3*2)
        const id=preview?byName.get(p.name)??-1:i
        for(let j=0;j<a.length;j+=2){a[j]=id;a[j+1]=j}
        return a
      })
    },
    bind(geometry,preview) {
      const attr=geometry.getAttribute('uv1')
      const indices=attr.array.slice()
      if (preview && active) assign(attr,indices)
      else if (!preview) bindings.push([attr,indices])
      geometry.setAttribute('bounceUV',attr)
      geometry.deleteAttribute('uv1')
    },
    probe(ids) {return {map:sh,blend,ids,row:{value:0}}},
    arrange(meshes) {
      const seen=new Set()
      order=[]
      for (const {probe} of meshes) if (probe && !seen.has(probe)) {
        seen.add(probe)
        probe.row.value=order.length
        order.push(...probe.ids)
      }
      if (active && order.length<=active.sh.image.height) writeRows(active,order)
    }
  }
}

export function bounceShader(s,room,side,bounce) {
  Object.assign(s.uniforms,room)
  s.uniforms.inward={value:side?new T.Vector3(side[0],0,side[1]):new T.Vector3()}
  s.fragmentShader='uniform vec3 spill, daylight, pool, centre, inward; uniform vec4 portal;\n'+s.fragmentShader
  if (bounce) {
    s.uniforms.bounceMap=bounce.map
    s.uniforms.bounceAmount=bounce.blend
    s.fragmentShader='uniform float bounceAmount;\n'+s.fragmentShader
    if (bounce.row) {
      s.uniforms.firstRow=bounce.row
      s.vertexShader='uniform sampler2D bounceMap; uniform int firstRow; varying vec3 bounceRGB;\n'+
        s.vertexShader.replace('#include <defaultnormal_vertex>',`
          #include <defaultnormal_vertex>
          int row=firstRow+gl_InstanceID;
          vec3 nWorld=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz);
          bounceRGB=max(vec3(0.),texelFetch(bounceMap,ivec2(0,row),0).rgb+
            nWorld.x*texelFetch(bounceMap,ivec2(1,row),0).rgb+
            nWorld.y*texelFetch(bounceMap,ivec2(2,row),0).rgb+
            nWorld.z*texelFetch(bounceMap,ivec2(3,row),0).rgb);`)
      s.fragmentShader='varying vec3 bounceRGB;\n'+s.fragmentShader
    } else {
      s.vertexShader='attribute vec2 bounceUV; varying vec2 vBounceUV;\n'+
        s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBounceUV=bounceUV;')
      s.fragmentShader='uniform sampler2D bounceMap; varying vec2 vBounceUV;\n'+s.fragmentShader
    }
  }
  s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_maps>',`
    #include <lights_fragment_maps>
    iblIrradiance = vec3(0.);
    vec3 housePos = ((vec4(geometryPosition,1.)-viewMatrix[3])*viewMatrix).xyz;
    vec3 toWindow = portal.xyz - housePos;
    vec3 worldN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
    float facing = max(dot(worldN, toWindow), 0.);
    float d2 = dot(toWindow,toWindow) + 1.;
    vec3 deltaLamp = centre - housePos;
    vec3 roomFill = pool / (1. + dot(deltaLamp,deltaLamp)) + spill;
    roomFill += daylight * portal.w * (.18 + facing * inversesqrt(d2)) / d2;
    irradiance += roomFill * smoothstep(-.65, -.1, dot(worldN,inward));
    ${bounce?'irradiance += bounceAmount * '+(bounce.row?'bounceRGB':'texture2D(bounceMap,vBounceUV).rgb')+';':''}
  `)
}
