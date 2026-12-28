import * as T from 'three'

function figure(dog){
  const root=new T.Group(),limbs=[]
  const sphere=new T.SphereGeometry(1,12,8)
  const coat=0xb96130,shirt=0x167870,skin=0xe9aa7a,dark=0x39312d
  function part(color,x,y,z,w,h,d,parent=root){
    const m=new T.Mesh(sphere,new T.MeshStandardMaterial({color,roughness:.84}))
    m.position.set(x,y,z)
    m.scale.set(w,h,d)
    parent.add(m)
    return m
  }
  function limb(x,y,z,length,color,phase){
    const joint=new T.Group()
    root.add(joint)
    joint.position.set(x,y,z)
    part(color,0,-length/2,0,length*.135,length*.54,length*.135,joint)
    part(dark,0,-length,.025,length*.14,length*.09,length*.2,joint)
    limbs.push({joint,phase})
  }
  if(dog){
    part(coat,0,.27,0,.116,.126,.266)
    part(coat,0,.403,.213,.125,.139,.121)
    part(0xffdfb3,0,.374,.315,.075,.056,.075)
    part(dark,0,.397,.383,.033,.022,.021)
    part(coat,0,.37,-.247,.035,.14,.035).rotation.x=-.62
    for(const side of [-1,1]){
      part(dark,.053*side,.448,.307,.014,.018,.014)
      part(dark,.109*side,.446,.186,.045,.093,.065).rotation.z=.32*side
      for(const end of [-1,1]) limb(.072*side,.26,.16*end,.229,coat,end*side)
    }
  }else{
    part(shirt,0,1.065,0,.209,.353,.142)
    part(skin,0,1.524,0,.14,.182,.148)
    part(dark,0,1.607,-.025,.155,.127,.157)
    for(const side of [-1,1]){
      limb(side*.105,.815,0,.74,0x344d5a,side)
      limb(side*.214,1.264,0,.511,shirt,-side)
    }
  }
  return {root,pose(distance){
    for(const {joint,phase} of limbs) joint.rotation.x=phase*Math.sin(distance*(dog?15:5.5))*.38
  }}
}

function trail(points){
  const vertices=[],colors=[]
  const safe=new T.Color(0x168b7c),tight=new T.Color(0xf17c22)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],wide=a.tight||b.tight
    const p=new T.Vector3(...a.at),q=new T.Vector3(...b.at)
    p.y+=.024;q.y+=.024
    const v=new T.Vector3(p.z-q.z,0,q.x-p.x).normalize().multiplyScalar(wide?.19:.055)
    const quad=[p.clone().add(v),p.sub(v),q.clone().add(v),q.sub(v)]
    for(const j of [0,1,2,2,1,3]){
      vertices.push(...quad[j].toArray())
      colors.push(...(wide?tight:safe).toArray())
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.83,side:T.DoubleSide,depthWrite:false}))
}

export function rehearsal(guides,request,reduce){
  let demo
  function stop(){
    if(!demo) return
    const {group}=demo
    guides.remove(group)
    const shapes=new Set()
    group.traverse(o=>{if(o.isMesh){shapes.add(o.geometry);o.material.dispose()}})
    for(const g of shapes) g.dispose()
    demo=null
    request()
  }
  function step(dt){
    if(!demo) return false
    const {points,actor}=demo
    if(reduce.matches) dt=0
    let left=dt*1.25
    while(demo.i<points.length-1){
      const a=points[demo.i],b=points[demo.i+1],length=a.distanceTo(b)
      const d=Math.min(left,length-demo.along)
      demo.along+=d
      demo.distance+=d
      left-=d
      actor.root.position.lerpVectors(a,b,length?demo.along/length:1)
      actor.root.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)
      if(demo.along<length) break
      demo.i++
      demo.along=0
    }
    actor.pose(demo.distance)
    return !reduce.matches&&demo.i<points.length-1
  }
  function show(route,who){
    stop()
    const group=new T.Group(),actor=figure(who==='dog')
    group.add(actor.root,trail(route.points))
    guides.add(group)
    const points=route.points.map(p=>new T.Vector3(...p.at))
    demo={group,actor,points,i:0,distance:0,along:0}
    actor.root.position.copy(points[0])
    request()
  }
  function jump(index){
    if(!demo) return
    demo.i=index
    demo.along=0
    demo.actor.root.position.copy(demo.points[index])
    request()
  }
  return {step,stop,show,jump}
}

export function tryLiving(ui,editor){
  const {$,view,t,assets,notice}=ui
  let worker,route
  function stop(){
    worker?.terminate()
    worker=route=null
    view.rehearsal.stop()
    $('#round').hidden=true
  }
  $('#round-end').onclick=stop
  $('#round-next').onclick=()=>{
    if(!route) return
    route.index=(route.index+1)%(route.stops.length+1)
    view.rehearsal.jump(route.stops[route.index-1]?.index??0)
  }
  for(const b of ui.all('[data-round]')) b.onclick=()=>{
    if(!ui.plan.rooms.length) return notice('先画一个房间','Draw a room first')
    stop()
    editor.cancel()
    if(ui.mobile.matches) ui.panel('build',true)
    view.look({view:'dollhouse'},true)
    const who=b.dataset.round,plan=ui.plan
    $('#round').hidden=false
    $('#round-status').textContent=t('正在找路…','Finding a route…')
    worker=new Worker(new URL('./round-worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      worker.terminate()
      worker=null
      if(!data?.points.length){stop();return notice('没有可走的地方','No clear floor to walk on')}
      route={...data,index:0}
      view.rehearsal.show(route,who)
      $('#round-status').textContent=data.missed.length?t('有些地方走不到','Some stops are out of reach')
        :data.points.some(p=>p.tight)?t('橙色处较窄','Orange marks tight spots'):t('沿途宽敞','Clear along the way')
    }
    worker.onerror=()=>{stop();notice('找不到路线','Could not trace the route')}
    const used=new Set(plan.items.map(i=>i.asset))
    worker.postMessage({plan,assets:[...used].map(id=>assets.get(id)).filter(Boolean),who})
  }
  return stop
}
