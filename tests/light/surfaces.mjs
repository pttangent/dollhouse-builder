export function* surfacePoints({plan,t},kind,room) {
  const level=plan.levels.find(l=>l.id===room.level)
  for(const f of t.faces) {
    if(f.kind!==kind||f.room!==room.id||f.area<.18) continue
    for(let i=f.start;i<f.end;i++) {
      const [x,y,z]=t.centres.subarray(3*i,3*i+3)
      const local=x-room.poly[0][0]
      if(local<.08||local>3.92||z<.08||z>3.42||y<level.y||y>level.y+level.height) continue
      if(kind==='wall'&&(f.n[2]<.99||z>.11)||kind==='floor'&&f.n[1]<.99||kind==='ceiling'&&f.n[1]>-.99) continue
      yield {i,x,y,z,f,local,level}
    }
  }
}
