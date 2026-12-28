import {limit,round} from './brief.js'
import {windowless} from '../roomlight.js'

const rad=Math.PI/180
function fade(a,b,x){
  const t=limit((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}
const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t)
const clock=h=>String(Math.floor(h)%24).padStart(2,'0')+':'+String(Math.round(h%1*60)).padStart(2,'0')

// Local apparent solar time, middle of the month. No longitude or civil time zone in a plan.
export function sun(plan={},hour=plan.light?.hour??12){
  const {lat=35,month=6,turn=0}=plan.light??{}
  const day=[15,46,74,105,135,166,196,227,258,288,319,349][limit(Math.round(month),1,12)-1]
  const dec=23.44*rad*Math.sin(2*Math.PI*(day-81)/365)
  const phi=lat*rad, t=(hour-12)*Math.PI/12, spin=turn*rad
  const east=-Math.cos(dec)*Math.sin(t), forward=Math.cos(dec)*Math.cos(t)
  const up=Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*forward
  const south=Math.sin(phi)*forward-Math.cos(phi)*Math.sin(dec)
  const dir=[east*Math.cos(spin)+south*Math.sin(spin),up,south*Math.cos(spin)-east*Math.sin(spin)]
  const elevation=Math.asin(limit(up,-1,1))/rad
  const azimuth=(Math.atan2(dir[0],-dir[2])/rad+360)%360
  const morning=Math.sin(t)<0,e=elevation
  const phase=e< -6?'night':e<0?morning?'dawn':'dusk':e<9?'golden':
    Math.cos(t)>.86?'noon':morning?'morning':'afternoon'
  const warm=fade(-1,24,e),daylight=fade(-9,10,e)
  const colour=mix([1,.27,.085],[1,.92,.8],warm)
  const sky={
    zenith:mix([.055,.088,.19],[.4,.62,1],daylight),
    horizon:mix(mix([.12,.16,.32],[1,.45,.24],fade(-10,0,e)),[.88,.93,1],fade(0,18,e)),
    strength:.038+1.19*daylight
  }
  // An idealised full moon. Its phase cannot be inferred from a month alone.
  const moon={dir:dir.map(n=>-n),strength:.115*fade(0,16,-e),colour:[.48,.63,1]}
  return {dir,elevation,azimuth,strength:8.4*fade(0,5,e)*Math.sqrt(Math.max(0,up)),colour,color:colour,sky,moon,phase}
}
function interval(h,a,b){
  const span=b-a>=24?24:(b-a+24)%24
  const t=((h-a+12-span/2)%24+24)%24-12
  return span===24?1:1-fade(span/2-.24,span/2+.24,Math.abs(t))
}
export function lampsAt(plan,hour=plan.light?.hour??19){
  const manual=plan.light?.lamps==='manual'
  const night=1-fade(-4,15,sun(plan,hour).elevation), levels={}
  for(const r of plan.rooms){
    const dark=windowless(plan,r)?Math.max(night,.5):night
    const eating=r.use==='kitchen'||r.use==='dining'
    const active=(plan.routine??[]).filter(a=>a.room===r.id||a.room===r.use||(!a.room&&eating&&/meal|breakfast|dinner|早|晚/.test(a.does)))
    const planned=Math.max(0,...active.map(a=>interval(hour,+a.from,+a.to)))
    const home=interval(hour,6.4,23.35), evening=interval(hour,17,23.2)
    const meal=Math.max(interval(hour,6.7,9),interval(hour,17.4,20.6))
    const task=Math.max(planned,eating?meal:r.use==='study'?interval(hour,8,22.3):r.use==='bedroom'?interval(hour,19.3,22.8):evening)
    for(const i of plan.items.filter(i=>i.room===r.id)){
      const dim=i.dim??1
      if(i.on_state===false){levels[i.id]=0;continue}
      if(manual){levels[i.id]=dim;continue}
      const glimmer=i.layer==='mood'&&!r.open?.095*dark:0
      const ambient=Math.max(home*dark*.68,evening*.46,planned*.66,eating?meal*.58:0)
      const intensity=i.layer==='task'?Math.max(task*.95,evening*.22):i.layer==='mood'?Math.max(glimmer,evening*.78,dark*home*.48):ambient
      levels[i.id]=limit(intensity,0,1)*dim
    }
  }
  return levels
}
const transparent=new Set(['window','glass','arch','sliding','french'])
export function aperture(r,o){
  const a=r.poly[o.edge],b=r.poly[(o.edge+1)%r.poly.length]
  const k=a[0]===b[0]?1:0,c=a[k]+Math.sign(b[k]-a[k])*o.at
  return {k,line:a[1-k],c,point:k?[a[0],c]:[c,a[1]],o}
}
function scene(plan,level){
  const walls=[],cuts=[]
  for(const r of plan.rooms.filter(r=>!r.open&&r.level===level)){
    for(const [j,a] of r.poly.entries()){
      const b=r.poly[(j+1)%r.poly.length],k=a[0]===b[0]?1:0
      walls.push({k,line:a[1-k],lo:Math.min(a[k],b[k]),hi:Math.max(a[k],b[k])})
    }
    for(const o of plan.openings) if(o.room===r.id&&transparent.has(o.kind)) cuts.push(aperture(r,o))
  }
  // Both sides of a partition share a single aperture, even on a partial edge.
  for(const w of walls) w.holes=cuts.filter(a=>w.k===a.k&&a.line===w.line&&a.c>w.lo&&a.c<w.hi)
  return {walls,height:plan.levels.find(l=>l.id===level)?.height??2.7}
}
function beam({walls,height},[x,z],y,[dx,dy,dz],open=false){
  if(dy<=0) return false
  let through=open,last=-1
  for(const w of walls){
    const d=w.k?dx:dz
    if(Math.abs(d)<1e-8) continue
    const t=(w.line-(w.k?x:z))/d
    if(t<=.001) continue
    const a=w.k?z+t*dz:x+t*dx
    if(a<w.lo||a>=w.hi) continue
    const h=y+t*dy
    if(h>height) continue
    const cut=w.holes.find(({c,o})=>Math.abs(c-a)<o.width/2-.04&&h>o.sill+.04&&h<o.sill+o.height-.045)
    if(!cut) return false
    if(t>last){last=t;through=!cut.o.to}
  }
  return through
}
// Integrate horizontal strips, including disjoint spans of an L or U.
function samples(r,step){
  const zs=r.poly.map(p=>p[1]),lo=Math.min(...zs),hi=Math.max(...zs),out=[]
  const n=Math.ceil((hi-lo)/step),dz=(hi-lo)/n
  for(let i=0;i<n;i++){
    const z=lo+(i+.5)*dz
    const xs=r.poly.filter((a,j)=>(a[1]>z)!==(zs[(j+1)%zs.length]>z)).map(p=>p[0]).sort((a,b)=>a-b)
    for(let j=1;j<xs.length;j+=2){
      const w=xs[j]-xs[j-1],m=Math.ceil(w/step)
      for(let k=0;k<m;k++) out.push({q:[xs[j-1]+(k+.5)*w/m,z],area:dz*w/m})
    }
  }
  return out
}
const targetNames={table:'breakfast table',reading:'reading seat',sofa:'sofa',desk:'desk',bed:'bed',easel:'work table',plant:'plant'}
export function daylight(plan,catalogue=[],options={}){
  const lib=new Map((catalogue.items??catalogue).map(a=>[a.id,a]))
  const geometry=new Map(plan.levels.map(l=>[l.id,scene(plan,l.id)]))
  const hours=options.hours??Array.from({length:25},(_,i)=>i)
  const states=hours.map(h=>({hour:h,sun:sun(plan,h),levels:lampsAt(plan,h)}))
  const rooms=[],events=[]
  for(const r of plan.rooms.filter(r=>!r.void)){
    const geo=geometry.get(r.level),points=samples(r,options.step??.26)
    const area=points.reduce((n,v)=>n+v.area,0)||1
    const glass=plan.openings.filter(o=>o.room===r.id&&!o.to&&transparent.has(o.kind)).reduce((n,o)=>n+o.width*o.height,0)
    const items=plan.items.filter(i=>i.room===r.id),base=plan.levels.find(l=>l.id===r.level)?.y??0
    const lamps=items.filter(i=>i.layer||lib.get(i.asset)?.lamp)
    const targets=items.map(i=>{
      const a=lib.get(i.asset),name=a?.en??i.asset
      const screen=i.role==='computer'||/monitor|laptop|television|\btv\b|all.in.one/i.test(name)
      const role=i.role??(/dining table/i.test(name)?'table':/armchair/i.test(name)?'reading':/desk/i.test(name)?'desk':null)
      const y=i.at[1]-base+(a?.size[1]??(screen?.4:.74))*(screen?.6:role==='sofa'||role==='reading'?.55:1)
      return {i,y,q:[i.at[0],i.at[2]],screen,label:targetNames[role]}
    }).filter(t=>t.label||t.screen)
    const rows=states.map(({hour,sun:s,levels})=>{
      let patch=0
      if(s.strength>0) for(const p of points) if(beam(geo,p.q,.015,s.dir,r.open)) patch+=p.area
      const glare=[]
      for(const t of targets) if(t.screen&&s.strength>.2){
        const a=t.i.yaw*rad
        if(Math.sin(a)*s.dir[0]+Math.cos(a)*s.dir[2]>.28&&beam(geo,t.q,t.y,s.dir)) glare.push(t.i.id)
      }
      const level=limit((r.open?1:Math.min(.82,glass/area*2.4))*fade(-7,12,s.elevation)+patch/area*s.strength*.42,0,1)
      const lux=lamps.reduce((n,i)=>n+(lib.get(i.asset)?.lamp?.lumens??i.lumens??400)*(levels[i.id]??0),0)/area
      return {hour,patch:round(patch),daylight:round(level),glare,lamps:round(limit(lux/110,0,1)),lux:round(lux)}
    })
    const words=[]
    if(!options.quick){
      for(const t of targets.filter(t=>t.label)){
        const preferred=t.label==='breakfast table'?7.5:t.label==='bed'?9:16
        const times=Array.from({length:47},(_,i)=>(i+1)/2).sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred))
        const h=times.find(h=>{const s=sun(plan,h);return s.strength>.15&&beam(geo,t.q,t.y,s.dir,r.open)})
        if(h!=null) words.push({about:t.i.id,hour:h,because:clock(h)+' the sun reaches the '+(t.label==='breakfast table'&&h>=11?'dining table':t.label)+'.'})
      }
      const peak=rows.reduce((p,v)=>v.patch>p.patch?v:p,rows[0])
      if(peak?.patch>0&&!r.open) words.push({about:r.id,hour:peak.hour,because:clock(peak.hour)+' sunlight falls on '+peak.patch.toFixed(1)+' m² of the '+r.id+' floor.'})
    }
    rooms.push({room:r.id,hours:rows,events:words})
    events.push(...words)
  }
  return {rooms,events}
}
