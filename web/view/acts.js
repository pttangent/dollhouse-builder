import * as T from 'three'
import {BONE,clamp,smooth,v,UPPER} from './motion.js'

// What each activity looks like. A pose tells the body (see motion.js) what to do at second t; w says how far one has settled into it.
const wave=(t,every,shift=0)=>Math.sin((t/every+shift)*Math.PI*2)
// Directions of a raised arm: out first and then up, or the paw runs into the big head
const HIGH=[[.84,.54,-.04],[.46,.88,-.06],[0,0,1]],AHEAD=[[.62,-.14,.77],[.2,.1,.97],[0,-1,0]]
const HANG=[[.14,-1,.02],[.04,-1,.05],[-1,0,0]]
const between=(a,b,u)=>a.map((d,i)=>d.map((n,k)=>n+(b[i][k]-n)*u))
// Gestures that touch the body. The clips were made on another animal: here the paws go to the cheeks, eyes, waist and belly of this one.
// Where these are on a cat at rest, left side; which way is out; how far the pad stays off the skin. fitted() finds them on any other animal.
const SPOTS={
  cheek:{at:[.158,.69,.262],out:[0,0,1],off:.013},eye:{at:[.088,.795,.318],out:[0,0,1],wide:.04,off:.012},chin:{at:[.055,.625,.25],out:[0,0,1],off:.015},temple:{at:[.252,.8,.07],out:[1,0,0],off:.008},
  belly:{at:[.125,.285,.276],out:[0,0,1],off:.004},waist:{at:[.226,.315,.1],out:[1,0,0],off:.004},front:{at:[0,.4,.297],out:[0,0,1],off:0},snout:{at:[0,.7,.324],out:[0,0,1],off:0}
}
// position, uv, index: the skin at rest. patch: the corner of the picture that holds the eyes.
export function fitted({position:p,uv,index},patch) {
  const out={},eye=[0,0,0]
  for (let i=0;i<p.length/3;i++) if (p[i*3]>0 && Math.max(uv[i*2],uv[i*2+1])<patch) {eye[0]+=p[i*3];eye[1]+=p[i*3+1];eye[2]++}
  for (const [name,s] of Object.entries(SPOTS)) {
    const at=[...s.at],k=s.out[0]?0:2,[a,b]=[0,1,2].filter(n=>n!==k)
    if (name==='eye' && eye[2]) {at[0]=eye[0]/eye[2];at[1]=eye[1]/eye[2]-.013}
    // The outermost skin on the line that goes out through the place
    const skin=(du,dv)=>{
      let far=-9
      for (let t=0;t<index.length;t+=3) {
        const [x,y,z]=[0,1,2].map(n=>index[t+n]*3),u=[at[a]+du,at[b]+dv],q=(i,n)=>p[i+(n?b:a)]-u[n]
        const area=(i,j)=>q(i,0)*q(j,1)-q(j,0)*q(i,1),A=area(y,z),B=area(z,x),C=area(x,y),sum=A+B+C
        if (Math.abs(sum)<1e-12 || A*sum<0 || B*sum<0 || C*sum<0) continue
        far=Math.max(far,(A*p[x+k]+B*p[y+k]+C*p[z+k])/sum)
      }
      return far
    }
    // A paw is wide: beside a snout it rests on the snout, not in the hollow of the eye
    let far=skin(0,0)
    if (s.wide) for (const [x,y] of [[1,0],[-1,0],[0,1],[0,-1],[.7,-.7],[-.7,-.7]]) far=Math.max(far,skin(x*s.wide,y*s.wide)-.015)
    if (Math.abs(far+s.off-at[k])<.12) at[k]=far+s.off
    out[name]=at
  }
  return out
}
const place=(k,name)=>k.fit?.[name]??SPOTS[name].at
// How much further this chest stands out than that of a cat: what is held in front of it goes along
const stout=k=>Math.max(0,place(k,'front')[2]-SPOTS.front.at[2])
// The same for the nose, from 0 to 1
const nosy=k=>Math.min(1,Math.max(0,place(k,'snout')[2]-SPOTS.snout.at[2])/.06)
// t: second of the clip
const spot=(on,at,normal,pole,hand)=>({on:BONE[on],at,normal,pole,hand})
// The same with the paw turned as the clip has it: only the place is another
const lay=(on,at)=>({on:BONE[on],at,normal:[0,0,1],keep:true}),moved=(at,x,y,z=0)=>[at[0]+x,at[1]+y,at[2]+z]
const PATTED=[[0,0],[.09,.05],[.2,0],[.38,0],[.47,.04],[.58,0],[1.6,0]],along=(keys,t)=>{const i=Math.max(1,keys.findIndex(k=>k[0]>=t)),[a,b]=[keys[i-1],keys[i]];return a[1]+(b[1]-a[1])*smooth((t-a[0])/(b[0]-a[0]))}
const TOUCH={
  hips:(t,k)=>{const s=spot('Spine',place(k,'waist'),[1,0,.05],[1,.05,-.35],[-.15,-.75,.62]);return [s,s]},
  cup:(t,k)=>{const s=lay('Head',place(k,'cheek'));return [s,s]},
  please:(t,k)=>{const s=spot('Chest',[.006,.4+.02*Math.sin(t/1.7*Math.PI*4),.372+stout(k)],[1,0,0],[1,-.7,-.1],[-.1,.62,.78]);return [s,s]},
  clap:(t,k)=>{const s=spot('Chest',[.004+.1*(.5+.5*Math.cos(t/1.04*Math.PI*4)),.41,.365+stout(k)],[1,0,.1],[1,-.6,-.1],[-.1,.45,.88]);return [s,s]},
  // One paw comes down for a look, just as the eyes open
  cover_face:(t,k)=>{
    const c=t%4,u=smooth((c-1.85)/.3)*(1-smooth((c-3.05)/.3)),at=place(k,'eye'),down=moved(place(k,'cheek'),.012,0)
    return [lay('Head',at),lay('Head',at.map((n,i)=>n+(down[i]-n)*u))]
  },
  rub_eye:(t,k)=>{const a=t/1.8*Math.PI*4;return [,lay('Head',moved(place(k,'eye'),.012+.014*Math.cos(a),-.005+.012*Math.sin(a),.004))]},
  scratch_head:(t,k)=>[,lay('Head',moved(place(k,'temple'),0,0,.02*Math.sin(t/1.5*Math.PI*8)))],
  think:(t,k)=>[,lay('Head',place(k,'chin'))],
  belly_pat:(t,k)=>{const s=spot('Spine',moved(place(k,'belly'),0,0,along(PATTED,t%1.6)),[.5,0,.86],[1,-.2,-.35],[-.75,-.25,.3]);return [s,s]}
}
function touches(k,hand,t,mirror) {
  return (TOUCH[hand]?.(t,k)??[]).flatMap((p,i)=>{
    if (!p) return []
    const side=(i===0)!==!!mirror?'Left':'Right',s=side==='Left'?1:-1,[x,y,z]=p.at,[a,b,c]=p.normal
    return [[side,{to:v(x*s,y,z),palm:v(-a*s,-b,-c),pole:p.pole,hand:p.hand,on:p.on,keep:p.keep,w:1,hold:true}]]
  })
}
// Motions one after the other, each for some seconds, one flowing into the next
function round(k,t,w,every,list,bones) {
  const i=Math.floor(t/every),u=smooth((t-i*every)/.45),at=n=>list[((n%list.length)+list.length)%list.length]
  for (const [m,share] of [[at(i-1),1],[at(i),u]]) {
    const [name,mirror]=[m].flat()
    if (share>0) k.use(name,t,w*share,bones,mirror,touches(k,name.slice(2),t,mirror))
  }
}

// ---- legs of those who sit or lie
// As on the swing in Formosa Sports: hips on the edge, thighs ahead, shins straight down, the feet free
export function sitting(k,kind,t,w,n=0,tight=false) {
  // Against a backrest or a mattress there is no room for a tail: it lies close. Elsewhere it swings clear of the head.
  k.tail(tight?-1.1:-.42,tight?0:.16*wave(t,4.6,n*.21),w)
  k.short=tight?w:0
  k.P.d[0].multiplyScalar(1-w)
  for (const [side,s] of [['Left',0],['Right',.5]]) {
    const sway=.13*wave(t,2.9,s+n*.17)*smooth(wave(t,17,n*.13)*2)
    if (kind==='seat') k.leg(side,[.1,-.3,1],[.03,-1,.1+sway],.27,.24-sway,w)
    if (kind==='floor') k.leg(side,[.34,-.16,1],[.2,-.12,1],.2,-1.05,w)
    if (kind==='tub') k.leg(side,[.2,.1,1],[.1,-.1,1],.14,-1.2,w)
    if (kind==='bed') k.leg(side,[.12,-1,.04],[.05,-1,.02],.147,-.1,w)
  }
}

// ---- the open book: pages face the reader. It leans on the belly, and the paws hold it by its outer edges.
const N=v(0,.62,-.78).normalize(),U=v(0,.78,.62).normalize(),R=v().crossVectors(U,N)
const BOOK=v(0,.405,.385),page=(x,y,z)=>v().copy(BOOK).addScaledVector(R,x).addScaledVector(U,y).addScaledVector(N,z)
const bookFrame=new T.Matrix4().makeBasis(R,U,N).setPosition(BOOK)
const carried=new T.Matrix4().makeRotationFromEuler(new T.Euler(-.1,-1.35,.06)).setPosition(.262,.33,.17)
const TURN=1.15,EVERY=8.5

export const poses={
  rest(k,t,w,{n}) {
    k.spine(.02+.02*wave(t,5),0,.02*wave(t,7),w)
    k.head(.03*wave(t,6.1),.2*wave(t,11,n*.1),.06*wave(t,7),w)
    k.both((side,s)=>k.reach(side,v(.115*s,.262,.282),v(-.45*s,.05,-.88),w,{pole:[1,-.35,-.35],on:BONE.Spine,hand:[-.6,-.35,.35]}))
  },
  read(k,t,w,{n}) {
    const c=(t+n*2.7)%EVERY,u=clamp(c/TURN,0,1),flip=smooth(u),off=c<TURN+.5?Math.sin(clamp(c/(TURN+.5),0,1)*Math.PI):0
    k.spine(.06+.015*wave(t,4.8),0,0,w)
    // Along the lines, page after page, and the head goes along with the leaf
    k.head(.42+.03*wave(t,EVERY),.13-.26*((c/EVERY*6)%1)*(1-off)-.1*off,.05*wave(t,13,n*.2),w)
    const far=v(0,0,stout(k)),edge=s=>page(-.152*s,-.03,.004).add(far),grip=s=>v().copy(R).multiplyScalar(s).addScaledVector(N,.25)
    // The leaf lies on the reader's right, which is the animal's own right paw
    const leaf=page(-.15*Math.cos(flip*Math.PI*.55),.0,.03+.085*Math.sin(flip*Math.PI)).add(far)
    k.reach('Left',edge(1),grip(1),w,{pole:[1,-.7,-.1]})
    k.reach('Right',edge(-1).lerp(leaf,off),grip(-1).addScaledVector(N,-1.1*off).normalize(),w,{pole:[1,-.7+.3*off,-.1]})
    return {book:{frame:bookFrame.clone().setPosition(BOOK.clone().add(far)),open:1,turn:c<TURN?u:null},held:true}
  },
  work(k,t,w,{n,s}) {
    const y=(s.top??.4)+.035,think=smooth(wave(t,13,n*.21)*4-2.6),hit=i=>.016*Math.max(0,wave(t,.29,i+n*.3))*(1-think)
    k.spine(.06-.05*think,.03*wave(t,3.1),0,w)
    k.head(.2-.3*think,.1*wave(t,6.3,n*.2)+.12*think,.1*think,w)
    k.reach('Left',v(.085+.02*wave(t,1.7),y+hit(0),.41),v(0,-1,0),w,{pole:[1,-.55,-.3]})
    // Now and then a paw at the chin
    k.reach('Right',v(-.085-.02*wave(t,2.1),y+hit(.5),.41).lerp(v(-.07,.6,.335),think),v(0,-1+1.5*think,-think),w,{pole:[1,-.55,-.3]})
    return {laptop:!!s.laptop,typing:true}
  },
  play(k,t,w,{n}) {
    const lean=.11*wave(t,3.1,n*.37)+.05*wave(t,1.3,n*.2),press=.008*wave(t,.31,n*.5),x=-lean*.3,back=.05*wave(t,7,n*.3)
    k.spine(.08+back,.25*lean,-lean,w)
    k.head(.02-back*.5,.2*lean,-lean*.6,w)
    const z=stout(k),at=v(x,.4,.385+z)
    k.both((side,s)=>k.reach(side,v(x+.088*s,.395+press*s-lean*.07*s,.375+z),v(-s,-.1,.05),w,{pole:[1,-.7,-.1]}))
    return {pad:{at,tip:.7,lean},held:true}
  },
  eat(k,t,w,{n}) {
    const c=(t+n*2.3)%7,u=c<2.8?Math.sin(c/2.8*Math.PI)**.7:0,at=v(0,.4+.165*u,.385+.035*u)
    k.spine(.04-.05*u,0,0,w)
    k.head(.1-.2*u,.1*wave(t,9)*(1-u),0,w)
    k.both((side,s)=>k.reach(side,v(.058*s,at.y-.01,at.z-.005),v(-s,0,-.1),w,{pole:[1,-.6,-.1]}))
    return {mug:{at,tip:.62*u},held:true,shut:u>.8?1:0}
  },
  cook(k,t,w,{n,s}) {
    const r=wave(t,1.5,n*.4),o=wave(t,1.5,n*.4+.25),y=s.top??.48,c=((t+n)%9)/.9,toss=c<1?c:null,up=toss==null?0:Math.sin(toss*Math.PI),far=nosy(k)
    k.spine(.07-.1*up,.05*r,.03*o,w)
    k.head(.2-.1*far-.36*up,.04*r,0,w)
    const paw=v(-.12-.045*far+.035*r,y+.115-.02*far,.385+.008*far+.025*o)
    k.reach('Right',paw,v(1,-.1,0),w,{pole:[1,-.4,-.3]})
    k.reach('Left',v(.2,y+.055+.03*up,.375),v(-.2,-1,0),w,{pole:[1,-.4,-.3]})
    return {pan:{paw,y,toss,up},held:true}
  },
  // Cup under the spout, a press on the button, a wait with the nose over it, then two sips
  coffee(k,t,w,{n,s}) {
    const y=s.top??.48,c=(s.age??t+n*3)%18,z=s.machine?(s.reach??.42)+.125:Math.min(.44,(s.reach??.5)-.1),x=s.machine?0:.13,step=(a,b)=>smooth((c-a)/(b-a))
    const held=1-step(.5,1.7)+step(8.2,9.4),press=step(2,2.6)*(1-step(3,3.6)),flow=c>3 && c<7.2,sip=Math.max(0,Math.sin(clamp((c-10.2)/2.4,0,1)*Math.PI),Math.sin(clamp((c-13.8)/2.4,0,1)*Math.PI))**.7
    // Cup: at the chest, or on the tray
    const tray=v(x,y+(s.machine?.105:.055),z),at=v(0,.41+.165*sip,.385+.035*sip).lerp(tray,1-held),lift=Math.sin(held*Math.PI)
    at.y+=.04*lift
    const near=1-held,wait=step(3.4,4.2)*(1-step(7.4,8.2))
    k.spine(.06+.1*near-.06*sip,0,.03*wave(t,3)*wait,w)
    k.head(.1+(.12-.3*nosy(k))*near-.2*sip,.1*wave(t,8)*(1-near),.13*wave(t,4.2)*wait,w)
    // Whatever is too far for the paw it lets go of, the cup then stands by itself
    const grip=1-step(1.7,2.2)+step(7.6,8.2),rest=(side,q)=>v(.15*q,y+.05,.36)
    const cup=q=>v(at.x+.058*q,at.y-.01,Math.min(at.z,.47)-.005)
    k.reach('Left',rest('Left',1).lerp(cup(1),grip),v(-1,-.6*(1-grip),-.1),w,{pole:[1,-.6,-.1]})
    k.reach('Right',rest('Right',-1).lerp(cup(-1),grip).lerp(s.machine?v(-.06,y+.27,Math.min(.46,s.reach??.42)):v(-.12,y+.15,.42),press),v(1,-.6*(1-grip),-.1).lerp(v(.1,-.1,1),press).normalize(),w,{pole:[1,-.6,-.1]})
    return {mug:{at,tip:.62*sip},coffee:{flow:flow && !!s.machine,top:y+.185,steam:c>4?1:0},held:true,shut:sip>.8 || wait>.5 && wave(t,4.2)>.2?1:0}
  },
  // The needle goes down, and from then on it is only listening
  music(k,t,w,{n,s}) {
    const c=(s.age??t+99)%48,y=s.top??.48,set=s.help?0:smooth(c/.7)*(1-smooth((c-2.3)/.8)),u=smooth((c-.9)/1),far=Math.min(.45,(s.reach??.4)+.1)
    round(k,t+n*2.1,w*(1-set),7.8,['h.sway','h.cup','h.sway','h.rest'],UPPER)
    k.spine(.04+.08*set,0,.075*wave(t,3)*(1-set),w)
    k.head(.05+.12*set,.08*wave(t,6),.15*wave(t,3)*(1-set),w*.8)
    if (set>.001) {
      k.reach('Right',v(-.06,y+.24-.07*u,far),v(.1,-1,.1),w*set,{pole:[1,-.5,-.3]})
      k.reach('Left',v(.14,y+.05,.36),v(0,-1,0),w*set,{pole:[1,-.5,-.3]})
    }
    return {shut:set<.1 && wave(t,15.6,n*.13)>-.55?1:0,look:set<.1?'happy_arc':''}
  },
  water(k,t,w) {
    const pour=smooth(.5+1.1*wave(t,5)),at=v(-.1,.41+.05*pour,.36)
    k.spine(.05+.07*pour,-.06*pour,.05*pour,w)
    k.head(.22+.1*pour,-.05,.08*pour,w)
    k.reach('Right',at,v(.9,-.4,0),w,{pole:[1,-.5,-.3]})
    k.reach('Left',v(.05,.35+.02*pour,.37),v(-.7,.5,0),w,{pole:[1,-.7,-.1]})
    return {can:{at,tip:.12+.42*pour,pour},held:true}
  },
  stars(k,t,w) {
    k.spine(.05,0,0,w)
    k.head(-.12+.04*wave(t,5),.05*wave(t,8),.1,w)
    k.both((side,s)=>k.reach(side,v(.07*s,.5,.37),v(-s,.1,-.1),w,{pole:[1,-.5,-.2]}))
    return {shut:0}
  },
  // Beside the cook: looks into the pan, claps when something flies
  watch(k,t,w,{n}) {
    round(k,t+n,w,4.5,['h.please','h.rest','h.clap','h.hips'],UPPER)
    k.head(.16+.05*wave(t,4),.18*wave(t,6),.08*wave(t,5),w*.8)
  },
  window(k,t,w,{n}) {
    round(k,t+n*3,w,7,['h.rest','h.think','h.rest',['h.sway']],UPPER)
    if (Math.floor((t+n*3)/7)%4!==1) k.head(-.05,.3*wave(t,9,n*.1),.07*wave(t,13),w)
  },
  fridge(k,t,w) {
    const c=t%6,u=smooth(c/.5)*smooth((3-c)/.5)
    k.spine(.08+.05*u,.1*wave(t,6),0,w)
    k.head(.05+.2*wave(t,6),.22*wave(t,3.7),.05*wave(t,5),w)
    k.reach('Right',v(-.17,.56+.03*wave(t,3),.36),v(.2,0,1),w,{pole:[1,-.6,-.2]})
    k.reach('Left',v(.16,.32,.3).lerp(v(.1,.5,.4),u),v(-.6,-.5,-.4+1*u),w,{pole:[1,-.7,-.2]})
  },
  mirror(k,t,w) {round(k,t,w,3.8,['h.hips','h.cup','h.sway',['h.scratch_head',true]],UPPER);return {spin:.35*wave(t,7.6,.25)}},
  stretch(k,t,w) {
    const c=t%4.4
    k.use('stretch',c,w*smooth(c/.3)*smooth((2.8-c)/.4))
    return {shut:c>.7 && c<2?1:0}
  },
  // Jumps, squats, side bends, quick arms. By the clock, so that two of them keep time.
  exercise(k,t,w) {
    const each=6,c=((t%24)+24)%24,part=c/each|0,b=c%each,go=smooth(b/.35)*smooth((each-b)/.35)
    if (part===0) k.use('h.cheer_up',t,w*go)
    if (part===1) {
      const u=(.5-.5*Math.cos(b*Math.PI*2/2))*go
      k.crouch(.06*u,w)
      k.spine(.16*u,0,0,w);k.head(-.02,0,0,w*go)
      k.both(side=>k.arm(side,between(HANG,AHEAD,smooth(u*1.15)),w))
    }
    if (part===2) {
      const u=wave(b,3)*go
      k.spine(0,0,.42*u,w);k.head(0,0,.16*u,w*go);k.hips(-.07*u,w)
      // One paw on the waist, the other over the head
      for (const [side,want] of touches(k,'hips',t)) {k.add(side,{...want,w:w*go});k.arm(side,HIGH,w*smooth((side==='Left'?1:-1)*u*1.6))}
    }
    if (part===3) k.use('h.flap',t,w*go)
    return {pant:part}
  },
  // In the tub or under the shower: the head, the belly, the face. A tub has no room for elbows.
  bath(k,t,w,{n,s}) {
    const i=Math.floor((t+n*1.7)/4)%4
    round(k,t+n*1.7,w,4,['h.scratch_head',s.kind==='tub'?'h.please':'h.belly_pat',['h.scratch_head',true],'h.cup'],UPPER)
    return {foam:1,shut:i%2===0?1:0}
  },
  dance(k,t,w,{n}) {
    round(k,t+(n%2)*.5,w,6.2,['h.sway','h.flap','h.pump','h.cheer_up'])
    k.head(.04*wave(t,1.04),.12*wave(t,4.16),.14*wave(t,2.08),w*.6)
    return {spin:.35*wave(t,8.32)}
  },
  sleep(k,t,w,{s}) {
    k.spine(.02*wave(t,3.6),0,0,w)
    if (s.kind==='bed') {k.head(0,.12,.06,w);k.both(side=>k.arm(side,[[.24,-1,.06],[.1,-1,.1],[-1,0,0]],w));return {shut:1}}
    k.head(.34+.04*wave(t,3.6),.08,.16,w)
    k.both((side,s_)=>k.reach(side,v(.07*s_,.29,.335),v(-.3*s_,0,-1),w,{pole:[1,-.5,-.2]}))
    return {shut:1}
  },
  // Both paws back beside the head, then forward onto those of the other. meet: where, in the body's space, for each paw
  five(k,t,meet) {
    const w=smooth(t/.35)*(1-smooth((t-1.02)/.45)),hit=smooth((t-.45)/.24),back=smooth(t/.4)*(1-hit)
    k.spine(-.12*back+.1*hit*w,0,0);k.head(-.1*w,0,0,w)
    for (const [side,s] of [['Left',1],['Right',-1]]) if (meet[side]) k.reach(side,v(.3*s,.62,.16).lerp(meet[side],hit),v(0,.05,1),w,{pole:[1,-.7,-.3],hand:[.1,.9,.35]})
    return {away:w}
  },
  // At the shelf: up for the book. Later it goes along under the arm.
  fetch(k,t) {
    const u=Math.sin(clamp(t,0,1)*Math.PI)
    k.spine(-.05*u,0,.08*u);k.head(-.2*u,0,-.05*u,u)
    k.reach('Right',v(-.17,.35,.28).lerp(v(-.16,.64,.35),smooth(u*1.3)),v(.1,-.1,1),smooth(u*2.5),{pole:[1,-.5,-.2],hold:false})
  },
  carry(k,t,w) {
    k.arm('Left',[[.42,-.9,.02],[-.05,-.55,.83],[-1,0,0]],w)
    return {book:{frame:carried,open:0,turn:null},held:true}
  }
}

// ---- all of what a person can show: hands, head ('' is the gesture's own), eyes, and eyes that change on the way [second, eyes]
export const COMBOS={
  greet:['wave_up_bent','tilt','happy_arc'],me:['raise_up','','big'],yay:['cheer_up','','happy_arc'],banzai:['banzai','up','happy_dome'],excited:['flap','bob','sparkle_white'],
  clap:['clap','','happy_arc'],pump:['pump','nod','big'],highfive:['highfive','','happy_dome'],hug:['hug','','happy_arc'],hum:['cup','hum','dot'],hum_smile:['cup','hum','happy_arc'],
  hum_wink:['cup','bob','wink'],wink:['sway','tilt','wink'],laugh:['flap','laugh','squeeze'],proud:['hips','up','happy_dome'],confused:['shrug','','skeptical'],think:['think','wonder','dot'],
  oops:['scratch_head','','content'],shy:['cover_face','','closed_arc',[[0,'closed_arc'],[2.12,'dot'],[3.2,'closed_arc']]],please:['please','','big'],come:['beckon','','happy_arc'],
  look:['point','','wide'],bow:['bow','','closed_arc'],eat:['eat','','content'],full:['belly_pat','','content'],sleepy:['rub_eye','','sleepy'],asleep:['rest','doze','closed_arc'],shocked:['shrug','startle','ring'],
  blank:['rest','tilt','blank'],sad:['droop','','sad'],angry:['stomp','','stern'],frustrated:['stomp','frantic','x'],scared:['tremble','shiver','ring_dot'],dizzy:['sway','dizzy','spiral']
}
// One paw is enough for these: the other keeps the book
const ONE=new Set(['wave','wave_up','wave_up_bent','raise_up','raise_up_bent','scratch_head','rub_eye','think','point','beckon'])
const FREE=[4,5,10,11,12,13]

// One moment of one body. The page and the checks both go through here.
// act: what it does and where (null: nothing), w: how far it has settled into that. gesture: {hand,head} or {clip}, at second gt.
export function perform(k,{time,dt,walk=0,gone=0,act=null,w=0,n=0,fetching,carrying,gesture=null,gt=0,five,ft=0}) {
  k.base(time+n*.7,walk,gone)
  let extra
  if (act && w>0) {
    sitting_(k,act,time,w,n)
    extra=poses[act.help?'watch':act.what]?.(k,time,w,{n,s:act})
  } else if (fetching!==undefined) poses.fetch(k,fetching)
  else if (carrying) extra=poses.carry(k,time,1)
  extra??={}
  const met=five?poses.five(k,ft,five).away:0
  k.settle(dt)
  const low=act && w>0 && (['seat','floor','bed','tub'].includes(act.kind) || act.raise),one=extra.held && ONE.has((gesture??k.what)?.hand??(gesture??k.what)?.clip)
  const g=k.emote(gesture,gt,dt,one?FREE:low || walk>0?UPPER:undefined,(what,at)=>touches(k,what.hand,at))
  k.write()
  // What two paws held is out of the way while they talk
  extra.away=Math.max(met,one?0:g)
  if (g>.3 && k.what?.hand==='eat') extra.snack={between:[k.pad3('Left'),k.pad3('Right')],size:smooth((g-.3)/.4),bitten:gesture?Math.min(2,Math.floor(gt/2)):2}
  return extra
}
const sitting_=(k,act,time,w,n)=>{if (!['stand','mat','dance','shower'].includes(act.kind)) sitting(k,act.kind,time,w,n,['bed','tub'].includes(act.kind) || act.tight)}

// A small game on the television: one bat for everyone who plays. It minds itself.
export function screen() {
  const c=document.createElement('canvas'),pen=c.getContext('2d')
  c.width=128;c.height=96
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.minFilter=T.LinearFilter
  map.generateMipmaps=false
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,toneMapped:false}))
  let ball={x:64,y:48,u:46,v:27},bats=[],points=[0,0],last=0
  return {mesh,
    step(now,colours) {
      const dt=Math.min(.12,(now-last)/1000)
      if (now-last<45) return
      last=now
      const two=colours.length>1
      ball.x+=ball.u*dt;ball.y+=ball.v*dt
      if (ball.y<5 || ball.y>91) {ball.v=Math.abs(ball.v)*(ball.y<5?1:-1);ball.y=ball.y<5?5:91}
      const n=Math.max(2,colours.length)
      for (let i=0;i<n;i++) {
        const mine=(i%2===0)===(ball.u<0),goal=mine?ball.y+7*Math.sin(now/700+i*2):48
        bats[i]??=48
        bats[i]+=(goal-bats[i])*Math.min(1,dt*(mine?6.5:2))
      }
      if (ball.x<13 || ball.x>115) {
        const side=ball.x<13?0:1,hit=!two && side || Math.abs((bats[side]??48)-ball.y)<13 || Math.abs((bats[side+2]??-99)-ball.y)<13
        if (hit) {ball.u=Math.min(78,Math.abs(ball.u)*1.04)*(side?-1:1);ball.v+=(ball.y-(bats[side]??48))*2.2;ball.x=side?115:13}
        else {points[1-side]=(points[1-side]+1)%10;ball={x:64,y:30+36*Math.abs(Math.sin(now)),u:46*(side?1:-1),v:27*Math.sign(ball.v||1)}}
      }
      pen.fillStyle='#17324a';pen.fillRect(0,0,128,96)
      pen.fillStyle='#2f5672';for (let y=3;y<96;y+=10) pen.fillRect(63,y,2,5)
      pen.font='bold 18px monospace';pen.textAlign='center';pen.fillText(points[0],44,22);if (two) pen.fillText(points[1],84,22)
      for (let i=0;i<colours.length;i++) {pen.fillStyle=colours[i];pen.fillRect(i%2?118-(i>1?9:0):6+(i>1?9:0),Math.round(bats[i]-10),4,20)}
      if (!two) {pen.fillStyle='#8fb4c9';pen.fillRect(120,0,3,96)}
      pen.fillStyle='#fff6d8';pen.fillRect(Math.round(ball.x)-2,Math.round(ball.y)-2,5,5)
      map.needsUpdate=true
    },
    drop() {mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();map.dispose()}
  }
}
