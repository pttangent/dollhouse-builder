import {cc0} from '../credits.js'
import {limit} from './brief.js'

export function programme(b){
  const {counts:n,has:h,rooms,size}=b
  const requested=use=>rooms.filter(r=>r.use===use)
  const studio=(size<36||h.studio)&&!n.child&&!h.separate&&!requested('bedroom').length
  const privateRooms=[]
  function add(id,use,name,area,min,extra={}){
    const request=requested(use)[privateRooms.filter(r=>r.use===use).length]
    privateRooms.push({id,use,name,area:+request?.area||area,min,...extra})
  }
  if(!studio){
    const adults=n.adult||n.elder
    const double=adults>=2&&!h.separate
    add('bedroom','bedroom','主卧',h.wheel?(double?18:15):n.baby?17:double?14:11,h.wheel?(double?3.55:3.15):double?3.12:2.95,{double})
    const singles=adults-(double?2:1)+(n.adult?n.elder:0)
    for(let i=0;i<singles;i++) add('bedroom'+(i+2),'bedroom','卧室 '+(i+2),12,2.85)
    // A bunk sleeps two. Keep the short side of the loft clear of the stair.
    const bunks=h.separate?0:Math.min(Math.floor(n.child/2),size<82?n.child:h.loft?Math.max(0,n.child-2):0)
    for(let i=0;i<n.child-bunks;i++){
      const shared=i<bunks
      add('child'+(i+1),'bedroom','儿童房 '+(i+1),shared?12:9,2.6,{child:true,shared})
    }
    while(privateRooms.length<requested('bedroom').length){
      const i=privateRooms.length+1
      add('guest'+i,'bedroom','客房 '+i,10,2.65)
    }
    if(requested('study').length||h.paint||((b.computers||h.desk||h.music)&&size>=57)){
      add('study','study',h.paint?'画室':h.music?'琴房':'书房',b.computers>1?13:10,b.computers>1?3.25:2.75)
    }
  }
  const kitchenArea=+requested('kitchen')[0]?.area||(h.cook||h.island||b.diners>5?20:13)
  return {privateRooms,studio,kitchenArea,bathWidth:h.wheel?3.05:limit((+requested('bathroom')[0]?.area||8)/3.35,1.95,3.4),
    door:Math.max(b.accessible?1.08:.94,(+b.access?.width||0)+.09),doorHeight:h.tall?2.36:2.17}
}
export function bounds(r){
  const xs=r.poly.map(p=>p[0]),zs=r.poly.map(p=>p[1])
  const x=Math.min(...xs),z=Math.min(...zs),u=Math.max(...xs),v=Math.max(...zs)
  return {x,z,u,v,w:u-x,d:v-z,cx:(x+u)/2,cz:(z+v)/2}
}
export const area=r=>Math.abs(r.poly.reduce((a,[x,z],i)=>a+x*(r.poly[(i+1)%r.poly.length][1]-z),0))
export function nearby(r,t){
  if(r.level!==t.level) return false
  return r.poly.some((a,i)=>{
    const b=r.poly[(i+1)%r.poly.length],k=a[0]===b[0]?0:1
    return t.poly.some((c,j)=>{
      const d=t.poly[(j+1)%t.poly.length]
      return c[k]===a[k]&&d[k]===a[k]&&Math.min(Math.max(a[1-k],b[1-k]),Math.max(c[1-k],d[1-k]))-
        Math.max(Math.min(a[1-k],b[1-k]),Math.min(c[1-k],d[1-k]))>.2
    })
  })
}
export function palette(b,finishes){
  const all=(finishes?.finishes??finishes??[]).filter(a=>b.licence!=='CC0'||cc0(a))
  const matches=(a,keys)=>keys.some(s=>(a.id+' '+a.zh+' '+a.en+' '+a.color).toLowerCase().includes(s.toLowerCase()))
  const pick=(kind,pattern,prefer=false)=>{
    const valid=all.filter(a=>a.for.includes(kind)&&!matches(a,b.avoid))
    return ((prefer&&valid.find(a=>matches(a,b.colours)))||valid.find(a=>pattern.test(a.id))||valid[0])?.id
  }
  const light=/nordic|japandi|北欧|北歐|日式/i.test(b.style),old=/vintage|复古|復古/i.test(b.style)
  const wood=pick('floor',light?/laminate-light/:old?/herringbone/:/laminate-warm/,true)
  const white=pick('wall',light?/paint-white/:/plaster-white/)
  const accent=pick('wall',old?/floral/:/playful/.test(b.style)?/blush/:/sage/,true)
  const tile=pick('floor',old?/checker/:/terrazzo/)
  return {trim:pick('trim',old?/walnut/:/oak/),ground:pick('ground',/grass/),white,
    room(r){
      const wet=r.use==='bathroom'
      return {floor:r.open?pick('floor',r.use==='garden'?/grass/:/deck/):wet||r.use==='kitchen'?tile:wood,
        wall:wet?pick('wall',/square-tiles/):white,ceiling:pick('ceiling',/paint-white/),
        walls:accent&&['bedroom','living','study'].includes(r.use)?{0:accent}:{}}
    }}
}
