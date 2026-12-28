import * as T from 'three'

// A single translucent drawing can show through an opaque floor and never intercept a pick.
export function floorTrace(guides){
  const lines=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({
    transparent:true,opacity:.24,depthTest:false,depthWrite:false,color:0x485b63
  }))
  lines.renderOrder=3
  guides.add(lines)
  let last,level
  return (p,id,resolved)=>{
    if(last===p&&id===level) return
    last=p
    level=id
    const floor=p.levels.find(l=>l.id===id)
    const below=floor&&p.levels.filter(l=>l.y<floor.y).sort((a,b)=>b.y-a.y)[0]
    lines.visible=!!below
    if(!below) return
    const rooms=p.rooms.filter(r=>r.level===below.id&&!r.void),pts=[]
    function outline(poly){
      for(const [i,[x,z]] of poly.entries()){
        const [u,v]=poly.at(i-1)
        pts.push(x,below.y,z,u,below.y,v)
      }
    }
    for(const r of rooms) outline(r.poly)
    const ids=new Set(p.items.filter(i=>rooms.some(r=>r.id===i.room)).map(i=>i.id))
    for(const i of resolved.items) if(ids.has(i.id)&&i.foot) outline(i.foot)
    lines.geometry.dispose()
    lines.geometry=new T.BufferGeometry()
    lines.geometry.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  }
}
