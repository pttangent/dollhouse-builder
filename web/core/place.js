import {normalize} from './plan.js'
import {context,inspect} from './check.js'
import {walk} from './walk.js'
import {body,table,chair} from './resolve.js'
import {ceilingY} from './layout.js'
import {add,sub,len,rect,world,xz,xyz,front,right,range,round,dot,yawOf,clamp} from './math.js'

const fraction=x=>({left:0,middle:.5,centre:.5,center:.5,right:1}[x]??clamp(Number(x??.5),0,1))
const fail=reason=>({reason})
function offsets(min,max,ideal,step=.04){
  if(max<min-1e-6) return []
  ideal=clamp(ideal,min,max)
  const result=[ideal]
  for(let d=step;d<Math.max(ideal-min,max-ideal);d+=step){
    if(ideal-d>min) result.push(ideal-d)
    if(ideal+d<max) result.push(ideal+d)
  }
  return [...new Set([...result,min,max])]
}
function routes(ctx,cache,extra){
  const issues=new Map()
  walk(ctx,(code,ids,msg)=>issues.set(code+ids.join('|'),ids.join(' / ')+' · '+msg),cache,extra)
  return issues
}

export function place(input,catalogue,req={}){
  let p
  try{p=normalize(input)}catch(e){return fail(e.path+' · '+e.message)}
  const ctx=context(p,catalogue)
  const asset=ctx.assets.get(req.asset)
  if(!asset) return fail('Unknown asset '+req.asset+'. Use catalogue({q:"..."}) and copy its id.')
  const support=req.on&&!['floor','ceiling','wall'].includes(req.on)?req.on:null
  const target=support??req.beside??req.facing
  const ref=ctx.bodies.find(t=>t.id===target)
  if(target&&!ref) return fail('Unknown item '+target+'. Use an item id from get().plan.items.')
  const room=p.rooms.find(r=>r.id===(req.room??ref?.item.room??p.rooms[0]?.id))
  const level=p.levels.find(l=>l.id===room?.level)
  if(!room||!level||room.void) return fail('Choose the id of a room with a floor. Use room({poly:[[0,0],[5,0],[5,4],[0,4]]}) first.')
  const h=asset.size[1],[w,d]=asset.foot??[asset.size[0],asset.size[2]],wall=asset.mount==='wall',ceiling=asset.mount==='ceiling'
  if(asset.mount==='surface'&&!support) return fail('Needs a top. Pass on:"desk1" with an existing item id and u,v in [0,1].')
  const on=support??(wall?'wall':ceiling?'ceiling':'floor')
  if(req.on&&req.on!==on) return fail(asset.id+' needs on:"'+on+'".')
  if(ceiling&&room.open) return fail('There is no ceiling in '+room.id+'. Use a floor lamp.')
  const y=wall?level.y+Number(req.height??asset.height??Math.max(.1,1.45-h/2)):ceiling?ceilingY(p,level):level.y
  const gap=Number(req.gap??(req.beside?.08:.018))
  const locations=[]
  function candidate(q,yaw=0,score=0,height=y){
    if(q.every(Number.isFinite)&&Number.isFinite(+yaw)&&Number.isFinite(height))
      locations.push({at:xyz(q,height).map(round),yaw:round(+yaw)===-180?180:round(+yaw),on,score})
  }
  if(support){
    if(asset.mount!=='surface') return fail('Only mount:"surface" assets can stand on furniture.')
    const yaw=Number(req.yaw??ref.item.yaw)
    const foot=rect([0,0],front(yaw),w,d)
    const dx=range(foot,ref.r)[1],dz=range(foot,ref.f)[1]
    for(const t of [...(ref.asset.tops??[])].sort((a,b)=>b.y-a.y)){
      const x=t.x[0]+fraction(req.u)*(t.x[1]-t.x[0]),z=t.z[0]+fraction(req.v)*(t.z[1]-t.z[0])
      for(const u of offsets(t.x[0]+dx,t.x[1]-dx,x,.025)) for(const v of offsets(t.z[0]+dz,t.z[1]-dz,z,.025))
        candidate(world(xz(ref.item.at),ref.f,u,v),yaw,Math.hypot(u-x,v-z)-t.y*.02,ref.item.at[1]+t.y)
    }
    if(!locations.length) return fail(`${target} needs a usable top at least ${Math.round(w*100)} × ${Math.round(d*100)} cm for this orientation.`)
  }else if(req.against!=null||wall){
    const direction={north:[0,1],south:[0,-1],west:[1,0],east:[-1,0],left:[1,0],right:[-1,0]}[req.against]
    for(const a of ctx.walls){
      const side=a.sides.find(s=>s.room===room)
      if(!side||a.rail||req.against!=null&&!(direction?dot(direction,side.normal)>.99:Number(req.against)===side.edge)) continue
      const f=side.normal,along=fraction(req.along)
      const lo=w/2+Math.max(0,a.inset(false,f))+.014,hi=a.length-w/2-Math.max(0,a.inset(true,f))-.014
      const edge=room.poly[side.edge],end=room.poly[(side.edge+1)%room.poly.length]
      const reverse=['left','right'].includes(req.along)&&dot(right(f),side.v)<0
      const offset=(reverse?1-along:along)*len(sub(end,edge))-side.start
      const ideal=dot(side.v,a.v)>0?offset:a.length-offset
      for(const u of offsets(lo,hi,ideal)) candidate(add(add(a.a,a.v,u),f,a.half+(wall?0:d/2+gap)),yawOf(f),Math.abs(u-ideal))
    }
    if(!locations.length) return fail('No matching solid wall wide enough. Try against:"north" or an edge number starting at 0.')
  }else if(ref){
    const side=req.facing?'front':req.side??'right'
    const dir={left:ref.r.map(x=>-x),right:ref.r,front:ref.f,behind:ref.f.map(x=>-x)}[side]
    if(!dir) return fail('Use side: left, right, front or behind.')
    const yaw=Number(req.yaw??(req.facing?ref.item.yaw+180:ref.item.yaw))
    const size=range(rect([0,0],front(yaw),w,d),dir)[1]+(['left','right'].includes(side)?ref.w:ref.d)/2
    const base=req.align==='back'?add(ref.center,ref.f,(d-ref.d)/2):ref.center
    const mid=add(base,dir,req.facing?Number(req.distance??size+.8):size+gap)
    for(const dx of offsets(-1.2,1.2,0,.05)) for(const dz of offsets(req.facing?-.8:0,.8,0,.05)){
      const q=world(mid,dir,dx,dz)
      candidate(q,req.facing?yawOf(sub(ref.center,q)):yaw,Math.hypot(dx,dz))
    }
  }else{
    const [xmin,xmax]=range(room.poly,[1,0]),[zmin,zmax]=range(room.poly,[0,1])
    const mid=[(xmin+xmax)/2,(zmin+zmax)/2],step=Math.max(Math.min(.1,Math.max(.05,w/12)),(xmax-xmin)/200,(zmax-zmin)/200)
    const yaw=Number(req.yaw??0)
    const foot=rect([0,0],front(yaw),w,d)
    const rx=range(foot,[1,0])[1],rz=range(foot,[0,1])[1]
    if(ceiling&&y-h<level.y+2){
      for(const t of ctx.bodies.filter(t=>t.item.room===room.id&&t.asset.tops?.length)){
        for(const dx of offsets((w-t.w)/2,(t.w-w)/2,0,.075)) for(const dz of offsets((d-t.d)/2,(t.d-d)/2,0,.075)){
          const q=world(t.center,t.f,dx,dz)
          candidate(q,yaw,len(sub(q,mid)))
        }
      }
      if(!locations.length) return fail('Less than 200 cm headroom. Place a table first or choose a shallower light.')
    }else{
      // Cull whole intervals before running polygon and circulation checks.
      const blocked=[]
      if(yaw%90===0&&asset.mount==='floor'){
        const isChair=chair(asset),isTable=table(asset)
        for(const b of ctx.bodies){
          if(b.item.yaw%90||b.top<=y+.003||b.bottom>=y+h-.003||b.asset.mount==='rug') continue
          if(isChair&&table(b.asset)||isTable&&chair(b.asset)) continue
          const {min,max}=b.box
          blocked.push([min[0]-rx+.005,max[0]+rx-.005,min[2]-rz+.005,max[2]+rz-.005])
        }
        for(const t of ctx.stairs) if(t.s.yaw%90===0&&(t.from===level||t.to===level)){
          const shape=t.from===level?t.foot:t.hole
          const [a,b]=range(shape,[1,0]),[c,d]=range(shape,[0,1])
          blocked.push([a-rx+.003,b+rx-.003,c-rz+.003,d+rz-.003])
        }
      }
      const xs=offsets(xmin+rx,xmax-rx,mid[0],step),zs=offsets(zmin+rz,zmax-rz,mid[1],step)
      for(const x of xs){
        const intervals=blocked.filter(v=>x>v[0]&&x<v[1])
        for(const z of zs){
          const score=(x-mid[0])**2+(z-mid[1])**2
          if(score&&intervals.some(v=>z>v[2]&&z<v[3])) continue
          candidate([x,z],yaw,score)
        }
      }
    }
  }
  locations.sort((a,b)=>a.score-b.score)
  const cache=new Map()
  let before,reason,attempts=0
  for(const {at,yaw,on} of locations){
    const b=body({id:'@candidate',asset:asset.id,room:room.id,at,yaw,on},asset)
    let error
    inspect(ctx,b,(code,ids,msg)=>error??=ids.slice(1).join(' / ')+' · '+msg)
    if(error){reason??=error; continue}
    if(asset.mount!=='rug'&&b.bottom<level.y+1.98){
      const after=routes(ctx,cache,b)
      if(after.size) before??=routes(ctx,cache)
      const blocked=[...after].find(([key])=>!before.has(key))
      if(blocked){
        reason=blocked[1].replace('@candidate',asset.id)
        if(++attempts>=64) break
        continue
      }
    }
    return {at,yaw,on}
  }
  return fail(`${asset.id} in ${room.id}: ${reason??'no usable location'} Try another wall, a smaller asset or an explicit at:[x,y,z].`)
}
