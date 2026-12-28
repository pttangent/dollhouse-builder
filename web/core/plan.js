import {area,pairs,sub,len,EPS} from './math.js'

function fail(path,message){ throw Object.assign(new Error(message),{path}) }
function number(x,path,min=-1e5,max=1e5){
  if(typeof x==='string'&&x.trim()) x=Number(x)
  if(!Number.isFinite(x)||x<min||x>max) fail(path,`Expected a number from ${min} to ${max}`)
  return x
}
function vector(a,n,path){
  if(!Array.isArray(a)||a.length!==n) fail(path,{2:'Expected [x,z] in metres',3:'Expected [x,y,z] in world metres'}[n]??'Expected '+n+' numbers in metres')
  return a.map(x=>number(x,path))
}
function polygon(poly,path){
  if(!Array.isArray(poly)) fail(path,'Give at least four corners, e.g. [[0,0],[4,0],[4,3],[0,3]]')
  const p=poly.map(v=>vector(v,2,path))
  if(p.length>1&&len(sub(p[0],p.at(-1)))<EPS) p.pop()
  if(p.length<4||Math.abs(area(p))<EPS) fail(path,'A room needs four or more corners and positive area')
  const edges=pairs(p)
  for(const [i,[a,b]] of edges.entries()){
    if((a[0]!==b[0]&&a[1]!==b[1])||len(sub(a,b))<EPS) fail(path,`Edge ${i} must be horizontal or vertical with nonzero length`)
    for(let j=0;j<i;j++){
      const [c,d]=edges[j]
      const spans=a.map((x,k)=>Math.min(Math.max(x,b[k]),Math.max(c[k],d[k]))-Math.max(Math.min(x,b[k]),Math.min(c[k],d[k])))
      if(spans.every(s=>s>=0)&&((i!==j+1&&(i!==p.length-1||j!==0))||Math.max(...spans)>0))
        fail(path,`Edges ${i} and ${j} intersect`)
    }
  }
  return p
}
export function empty(){
  return {version:1,name:'新家',levels:[{id:'g',y:0,height:2.7}],rooms:[],wall:{outer:.2,inner:.12},
    openings:[],stairs:[],items:[],trim:'trim-white',outside:{ground:'ground',wall:'plaster-white'},
    roof:{kind:'none',pitch:30,overhang:.3,finish:'paint-ink'},light:{hour:15.5,turn:0}}
}
const renders=['real','toon','paint','pencil','clay']
export function normalize(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input)) fail('plan','Expected a plan object')
  const p={...empty(),...structuredClone(input)}
  if(Number(p.version)!==1) fail('version','Only plan version 1 is supported')
  p.version=1
  delete p.credits
  delete p.commercial
  if(p.render!=null&&!renders.includes(p.render)) fail('render','Use '+renders.join(', '))
  if(typeof p.name!=='string') fail('name','Expected a house name')
  const ids=new Set()
  for(const [key,prefix] of Object.entries({levels:'level',rooms:'room',openings:'o',stairs:'s',items:'i'})){
    const list=p[key]
    if(!Array.isArray(list)) fail(key,'Expected an array')
    if(!list.length&&key==='levels') fail(key,'Include at least the ground level')
    const reserved=new Set(list.map(o=>o?.id))
    let k=1
    for(const [i,o] of list.entries()){
      const path=key+'['+i+']'
      if(!o||typeof o!=='object'||Array.isArray(o)) fail(path,'Expected an object')
      if(!o.id){
        while(ids.has(prefix+k)||reserved.has(prefix+k)) k++
        o.id=key==='levels'&&!i&&!reserved.has('g')?'g':prefix+k++
      }
      if(typeof o.id!=='string'||!o.id.trim()||ids.has(o.id)) fail(path+'.id','Use a unique non-empty id, got '+o.id)
      ids.add(o.id)
      const num=(k,d,min,max)=>o[k]=number(o[k]??d,path+'.'+k,min,max)
      if(key==='levels'){
        const below=list[i-1]
        num('y',i?below.y+below.height+.16:0); num('height',2.7,.2,100)
      }
      if(key==='rooms'){
        for(const flag of ['open','void']) if(o[flag]!=null&&typeof o[flag]!=='boolean') fail(path+'.'+flag,'Use true or false')
        if(o.enclosed!=null&&typeof o.enclosed!=='boolean') num('enclosed',2.1,.4,12)
        if(o.rail!=null&&typeof o.rail!=='boolean') fail(path+'.rail','Use false for a garden without a railing')
        if(o.beams!=null){
          const b=typeof o.beams==='number'?{count:o.beams}:o.beams
          if(!b||typeof b!=='object'||b.along!=null&&!['x','z'].includes(b.along)) fail(path+'.beams','Use {count, along: x or z, finish}')
          o.beams={count:number(b.count??2,path+'.beams.count',1,12),along:b.along??'x',finish:b.finish??'trim-black'}
        }
        if(o.open&&o.void) fail(path,'Choose an open terrace or a void, not both')
        o.level??=p.levels[0].id; o.name??=o.id; o.use??='room'
        o.poly=polygon(o.poly,path+'.poly')
        o.floor??='floor'; o.wall??='wall'; o.ceiling??='ceiling'; o.walls??={}
        for(const key of ['name','use','floor','wall','ceiling'])
          if(typeof o[key]!=='string') fail(path+'.'+key,'Expected text')
        if(typeof o.walls!=='object'||Array.isArray(o.walls)||Object.values(o.walls).some(v=>typeof v!=='string'))
          fail(path+'.walls','Use a map from edge to finish id')
      }
      if(key==='openings'){
        o.room??=p.rooms[0]?.id; o.kind??='door'
        if(!['door','window','arch','glass','double-door','sliding','french'].includes(o.kind)) fail(path+'.kind','Use door, double-door, sliding, french, window, glass or arch')
        const win=o.kind==='window', pair=['double-door','sliding','french'].includes(o.kind)
        num('edge',0,0); num('at',1,0); num('width',pair?1.8:win?1.5:.9,.16); num('height',win?1.3:2.1,.16)
        num('sill',win?.9:0,0); num('open',0,0,1)
        if(o.trim!=null&&(typeof o.trim!=='string'||!o.trim)) fail(path+'.trim','Use a trim finish id')
        if(o.grid!=null&&(!Array.isArray(o.grid)||o.grid.length!==2||o.grid.some(n=>!Number.isInteger(n)||n<1||n>12)))
          fail(path+'.grid','Use [columns, rows] of panes, each 1 to 12')
        if(o.panel!=null){
          if(typeof o.panel!=='object'||typeof (o.panel.finish??'')!=='string') fail(path+'.panel','Use {height, finish}')
          o.panel={height:number(o.panel.height??.9,path+'.panel.height',.1,o.height-.3),...(o.panel.finish?{finish:o.panel.finish}:{})}
        }
        if(!Number.isInteger(o.edge)) fail(path+'.edge','Use an edge index starting at 0')
      }
      if(key==='stairs'){
        o.from??=p.levels[0].id; o.to??=p.levels[1]?.id
        o.at=vector(o.at,2,path+'.at'); num('yaw',0); num('width',.9,.2)
        if(o.finish!=null&&typeof o.finish!=='string') fail(path+'.finish','Use a trim finish id')
        if(o.under!=null&&!['books','cupboards'].includes(o.under)) fail(path+'.under','Use books or cupboards')
      }
      if(key==='items'){
        if(!o.asset||typeof o.asset!=='string') fail(path+'.asset','Choose an asset id from catalogue()')
        o.room??=p.rooms[0]?.id; o.at=vector(o.at,3,path+'.at'); num('yaw',0)
        o.on??='floor'; o.on_state??=true
        if(typeof o.on!=='string') fail(path+'.on','Use floor, wall, ceiling or a support id')
        if(typeof o.on_state!=='boolean') fail(path+'.on_state','Use true or false')
        if(o.render!=null&&!renders.includes(o.render)) fail(path+'.render','Use '+renders.join(', '))
        if(o.dim!=null) num('dim',1,.05,1)
        if(o.warm!=null) num('warm',2700,2200,6500)
        if(o.tint!=null&&!/^#[0-9a-f]{6}$/i.test(o.tint)) fail(path+'.tint','Use #rrggbb')
      }
    }
  }
  if(p.points!==undefined){
    if(!Array.isArray(p.points)||p.points.length>4096) fail('points','Use an array of at most 4096 service points')
    const used=new Set()
    for(const [i,v] of p.points.entries()){
      const path='points['+i+']'
      if(typeof v?.id!=='string'||!v.id.trim()||used.has(v.id)) fail(path+'.id','Use a unique service point id')
      used.add(v.id)
      if(!['socket','switch','lamp','water'].includes(v.kind)) fail(path+'.kind','Unknown service point')
      if(!p.rooms.some(r=>r.id===v.room)) fail(path+'.room','Unknown room')
      v.at=vector(v.at,3,path+'.at')
    }
  }
  p.columns=(p.columns??[]).map((c,i)=>{
    const path='columns['+i+']',level=c?.level??p.levels[0].id
    if(!p.levels.some(l=>l.id===level)) fail(path+'.level','Unknown level')
    if(c.finish!=null&&typeof c.finish!=='string') fail(path+'.finish','Use a finish id')
    return {...c,id:c.id??'column'+(i+1),at:vector(c.at,2,path+'.at'),level,size:number(c.size??.18,path+'.size',.05,1.5),round:!!c.round,finish:c.finish??'trim-black'}
  })
  if(p.columns.length>256) fail('columns','Use at most 256 columns')
  if(!p.columns.length) delete p.columns
  p.wall={outer:number(p.wall?.outer??.2,'wall.outer',.02,2),inner:number(p.wall?.inner??.12,'wall.inner',.02,2)}
  p.light={...p.light,hour:number(p.light?.hour??15.5,'light.hour',0,24),turn:number(p.light?.turn??0,'light.turn')}
  if(p.light.lat!=null) p.light.lat=number(p.light.lat,'light.lat',-90,90)
  if(p.light.month!=null){
    p.light.month=number(p.light.month,'light.month',1,12)
    if(!Number.isInteger(p.light.month)) fail('light.month','Use a whole month')
  }
  if(p.light.cycle!=null&&typeof p.light.cycle!=='boolean') fail('light.cycle','Use true or false')
  p.outside={...empty().outside,...p.outside}
  p.roof={...empty().roof,...p.roof}
  if(!['none','flat','gable','shed'].includes(p.roof.kind)) fail('roof.kind','Use none, flat, gable or shed')
  p.roof.pitch=number(p.roof.pitch,'roof.pitch',0,80)
  p.roof.overhang=number(p.roof.overhang,'roof.overhang',0,5)
  if(p.roof.parts!=null){
    if(!Array.isArray(p.roof.parts)||p.roof.parts.length>16) fail('roof.parts','Use a list of {box:[x0,z0,x1,z1], along, kind, pitch, level}')
    p.roof.parts=p.roof.parts.map((v,i)=>{
      const path='roof.parts['+i+']',box=vector(v?.box,4,path+'.box')
      if(box[2]-box[0]<.5||box[3]-box[1]<.5) fail(path+'.box','Give west, north, east, south in metres')
      if(v.along!=null&&!['x','z'].includes(v.along)) fail(path+'.along','Use x or z for the direction of the ridge')
      if(v.kind!=null&&!['flat','gable','shed'].includes(v.kind)) fail(path+'.kind','Use flat, gable or shed')
      return {...v,box,...(v.pitch!=null?{pitch:number(v.pitch,path+'.pitch',0,80)}:{}),...(v.overhang!=null?{overhang:number(v.overhang,path+'.overhang',0,5)}:{})}
    })
  }
  for(const [key,v] of [['trim',p.trim],['outside.wall',p.outside.wall],['roof.finish',p.roof.finish]])
    if(typeof v!=='string'||!v) fail(key,'Use a finish id')
  return p
}
