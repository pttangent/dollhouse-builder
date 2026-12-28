import {add,right,world,sub,unit,len} from './math.js'

export function opening(mesh,{o,w,s,center},meta,timber,metal){
  if(o.kind==='arch') return
  const h=o.height, width=o.width, half=width/2, base=w.level.y+o.sill
  const f=s.normal, door=!['window','glass'].includes(o.kind), jamb=.045
  function bar(name,x,y,z,b,t,d,finish=timber,kind=door?'door':'window',bevel=.002){
    mesh.box({...meta,kind,finish,name:o.id+'-'+name},world(center,f,x,z),f,b,base+y,base+y+t,d,bevel)
  }
  const depth=2*w.half
  for(const k of [-1,1]) bar('jamb',k*(half-jamb/2),0,0,jamb,h-jamb,depth)
  bar('head',0,h-jamb,0,width,jamb,depth)
  const span=width-2*jamb
  if(door){
    const sliding=o.kind==='sliding',pair=o.kind!=='door'
    const thick=sliding?.029:.041, leaf=span/(pair?2:1)-.006
    const bottom=sliding?.013:.009, top=h-jamb-.004
    if(sliding) bar('track',0,0,0,span,.013,.082,metal)
    for(const sign of pair?[1,-1]:[1]){
      const angle=sliding?0:sign*Math.PI/2*o.open
      const dir=add(f.map(x=>x*Math.cos(angle)),right(f),-Math.sin(angle))
      const anchor=sliding?world(center,f,-sign*span/2+(sign>0?o.open*leaf:0),sign*.019)
        :world(center,f,-sign*span/2,w.half)
      const origin=sliding?anchor:add(anchor,dir,-thick/2)
      function part(name,x,y,z,b,t,d,finish=timber,kind='door',bevel=.002){
        mesh.box({...meta,kind,finish,name:o.id+'-'+name},world(origin,dir,sign*(x+.003),z),dir,b,base+y,base+y+t,d,bevel)
      }
      if(!sliding) for(const y of [.17,h/2,h-.31]) if(y>.1&&y+.09<h-jamb)
        part('hinge',-.0015,y,0,.003,.09,.032,metal,'door',.0004)
      if(o.kind==='french'||sliding){
        const stile=Math.min(o.trim==='trim-black'?.045:.075,leaf/4), toe=o.panel?o.panel.height:.13
        for(const x of [stile/2,leaf-stile/2]) part('stile',x,bottom,0,stile,top-bottom,thick)
        const clear=leaf-2*stile
        part('base',leaf/2,bottom,0,clear,toe,thick,o.panel?.finish??timber)
        part('top',leaf/2,top-stile,0,clear,stile,thick)
        const count=o.grid?.[1]??(sliding?1:3), pane=(top-bottom-toe-stile-(count-1)*.026)/count
        for(let i=0;i<count;i++){
          const y=bottom+toe+(pane+.026)*i
          if(i) part('rail',leaf/2,y-.026,0,clear,.026,thick)
          part('pane',leaf/2,y,0,clear,pane,.008,'glass','glass',0)
        }
      }else{
        part('leaf',leaf/2,bottom,0,leaf,top-bottom,thick)
        if(leaf>.32) for(const k of [-1,1]) for(const [y,t] of [[.19,.62],[1.01,h-1.21]])
          part('panel',leaf/2,y,k*.024,leaf-.21,t,.007,timber,'door',.003)
      }
      if(sliding){
        for(const y of [.88,1.13]) part('mount',leaf-.038,y,sign*.032,.018,.018,.035,metal)
        part('pull',leaf-.038,.868,sign*.059,.019,.29,.019,metal)
      }else for(const k of [-1,1]){
        const x=leaf-(o.kind==='french'?.038:.062)
        part('rose',x,.961,k*.025,.05,.09,.009,metal)
        part('spindle',x,.996,k*.05,.018,.018,.041,metal)
        part('lever',x-.05,.994,k*.079,.122,.022,.017,metal)
      }
    }
  }else{
    bar('sill',0,0,0,span,jamb,depth+(o.sill?.082:0))
    const count=o.grid?.[0]??Math.max(2,Math.ceil(span/.9)), mullion=.032, rows=o.grid?.[1]??1
    // A low solid part makes a partition out of a glass wall
    const low=o.panel?o.panel.height:0, foot=jamb+low
    if(low) bar('base',0,jamb,0,span,low,.05,o.panel.finish??timber)
    for(let j=low?0:1;j<rows;j++) bar('transom',0,foot+(h-jamb-foot)*j/rows-.014,0,span,.028,.06)
    const pane=(span-(count-1)*mullion)/count
    for(let i=0;i<count;i++){
      const x=-span/2+(pane+mullion)*i
      if(i) bar('mullion',x-mullion/2,foot,0,mullion,h-jamb-foot,.068)
      bar('pane',x+pane/2,foot,0,pane,h-jamb-foot,.008,'glass','glass',0)
    }
  }
}

export function railing(mesh,meta,a,b,y,timber,metal,height=1.02){
  const length=len(sub(b,a))
  if(length<.079) return
  const f=unit(sub(b,a)),mid=add(a,f,length/2)
  const bar=(name,p,w,lo,hi,d,finish)=>mesh.box({...meta,kind:'rail',name,finish},p,f,w,y+lo,y+hi,d,.002)
  bar('cap',mid,.065,height-.05,height,length,timber)
  const n=Math.ceil((length-.078)/.13)
  for(let i=0;i<=n;i++){
    const end=i===0||i===n, w=end?.046:.019
    bar(end?'post':'baluster',add(a,f,.039+(length-.078)*i/n),w,0,height-.05,w,metal)
  }
}

export function staircase(mesh,t,timber,metal){
  const {s,from,to,f,step,going,run,hole}=t
  const meta={kind:'stair',room:t.lower?.id,level:from.id}
  const beam=(name,x,z,w,y,h,d,slope=0,finish=timber,kind='stair',bevel=.002)=>{
    mesh.box({...meta,name:s.id+'-'+name,kind,finish},world(s.at,f,x,z),f,w,from.y+y,from.y+y+h,d,bevel,slope)
  }
  const b=s.width/2, slope=step/going
  for(let i=0;i<t.n;i++){
    const y=step*i
    if(i<t.n-1) beam('tread',0,(i+.5)*going,s.width-.08,y+step-.036,.036,going)
    beam('riser',0,i*going+.009,s.width-.08,y,step-(i===t.n-1?t.slab:.036),.018)
    if(i===t.n-1) break
    for(const k of [-1,1]) for(const q of [.22,.7]){
      const z=(i+q)*going
      const base=from.y+y+step
      mesh.box({...meta,name:s.id+'-spindle',kind:'rail',finish:metal},world(s.at,f,k*(b-.068),z),
        f,.024,base,base+.9+q*step,.024,0,0,slope)
    }
  }
  for(const k of [-1,1]){
    beam('stringer',k*(b-.02),run/2,.04,run*slope/2,step,run,slope)
    beam('handrail',k*(b-.068),run/2,.062,run*slope/2+step+.9,.052,run,slope,timber,'rail',.004)
  }
  const upper={room:t.upper?.id,level:to.id}
  for(const [i,j] of [[0,1],[1,2],[3,0]]){
    const v=unit(sub(hole[j],hole[i])),out=right(v)
    const offset=.035
    const a=add(add(hole[i],out,offset),v,i===3?0:i===0?-.0675:-.0025)
    const b=add(add(hole[j],out,offset),v,i===1?0:i===0?.0675:.0025)
    railing(mesh,upper,a,b,to.y,timber,metal)
  }
}

// Steel or timber under an open roof. They stay when the ceiling is lifted off.
export function beams(mesh,room,level,top){
  const {count,along,finish}=room.beams,k=along==='x'?0:1
  const range=j=>{const v=room.poly.map(q=>q[j]);return [Math.min(...v),Math.max(...v)]}
  const [a,b]=range(k),[c,d]=range(1-k),f=k?[1,0]:[0,1],meta={kind:'beam',room:room.id,level:level.id,finish}
  for(let i=0;i<count;i++){
    const q=c+(d-c)*(i+1)/(count+1),p=k?[q,(a+b)/2]:[(a+b)/2,q]
    // An I section: two flanges and a web
    for(const [name,w,lo,hi] of [['flange',.13,.2,.18],['web',.03,.18,.05],['flange',.13,.05,.03]])
      mesh.box({...meta,name:'beam-'+name},p,f,b-a,top-lo,top-hi,w,.002)
  }
}

const spines=['paint-terracotta','paint-sage','paint-cream','paint-ochre','paint-ink','paint-blush','paint-sky','trim-walnut']
// Shelves or cupboards that fill the space below a straight flight, up to its steps.
export function underStair(mesh,t,open,timber){
  const {going,step,n}=t,f=t.exit,v=right(f).map(x=>x*open),start=add(t.end,f,-(n-1)*going)
  const w=t.s.width,deep=Math.min(.34,w-.06),y=t.from.y,meta={kind:'case',room:t.lower?.id,level:t.from.id}
  const box=(name,d,out,along,lo,hi,thick,finish=timber,bevel=.002)=>
    mesh.box({...meta,finish,name:t.s.id+'-'+name},add(add(start,f,d),v,w/2-out),v,along,y+lo,y+hi,thick,bevel)
  const bay=Math.max(2,Math.round(.52/going))
  let seed=7
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647
  for(let i=1;i<n-1;i+=bay){
    const d0=i*going,d1=Math.min(n-1,i+bay)*going,h=(i+1)*step-t.step-.004
    if(h<.24||d1-d0<.2) continue
    const mid=(d0+d1)/2,clear=d1-d0-.024
    box('back',mid,deep-.01,d1-d0,0,h,.018)
    for(const d of [d0+.012,d1-.012]) box('side',d,deep/2,.022,0,h,deep)
    box('plinth',mid,deep/2+.02,clear,0,.06,deep-.04)
    const rows=Math.max(1,Math.floor((h-.06)/.33)),pitch=(h-.06)/rows
    for(let j=0;j<=rows;j++) box('shelf',mid,deep/2,clear,Math.min(h-.02,.06+pitch*j),Math.min(h,.08+pitch*j),deep-.004)
    for(let j=0;j<rows;j++){
      const base=.08+pitch*j,room=pitch-.03
      if(t.s.under==='cupboards'){
        box('front',mid,.004,clear-.008,base,base+room-.004,.018,'paint-sage')
        box('knob',d1-.06,-.014,.022,base+room/2-.011,base+room/2+.011,.02,'trim-black')
        continue
      }
      let x=d0+.03
      const end=d1-.03-(rnd()<.35?.12*rnd()+.05:0)
      while(x<end-.02){
        const wide=.018+.03*rnd(),tall=Math.min(room-.02,.17+.1*rnd()),dep=.13+.06*rnd()
        if(x+wide>end) break
        box('book',x+wide/2,.03+dep/2,wide-.002,base,base+tall,dep,spines[Math.floor(rnd()*spines.length)],0)
        x+=wide
      }
    }
  }
}
