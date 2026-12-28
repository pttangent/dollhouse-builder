import * as T from 'three'

// How a body moves: one skeleton of 21 bones for all animals, arms straight out at rest, +Z ahead.
// A pose is the turn of every bone in the one before it, so any two poses can be mixed and nothing is wrung on the way.
// No picture and no page in here: the checks run the same file.
export const ORDER=['Hips','Waist','Spine','Chest','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand',
  'LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','Tail']
export const UP=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,0,17,18,0]
export const BONE=Object.fromEntries(ORDER.map((n,i)=>[n,i]))
const V=T.Vector3,Q=T.Quaternion
export const v=(x,y,z)=>new V(x,y,z)
export const clamp=(x,l,h)=>Math.min(h,Math.max(l,x)),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const RAD=Math.PI/180,X=v(1,0,0),Y=v(0,1,0),Z=v(0,0,1),DOWN=v(0,-1,0),NONE=new Q()
const ARMS={Left:[6,7,8,9],Right:[10,11,12,13]},LEGS={Left:[14,15,16],Right:[17,18,19]}
// Everything above the hips: what a seated one can still move
export const UPPER=[1,2,3,4,5,6,7,8,9,10,11,12,13]
const TWIN=ORDER.map((n,i)=>BONE[n.replace(/^(Left|Right)/,m=>m==='Left'?'Right':'Left')]??i)
const LIMBS=[14,15,16,17,18,19]

// ---- the motions of Formosa Sports, packed by assets/moves.py
export async function unpack(bytes) {
  let b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
  if (b[0]===31) b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const n=new DataView(b.buffer,b.byteOffset).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n))),clips={}
  let at=4+n
  for (const [name,c] of Object.entries(head)) {
    const turns=c.q.length*4,wide=turns+c.d.length*3+1,size=wide*c.m,data=new Float32Array(size)
    for (let i=0;i<wide;i++) {
      let sum=0
      for (let f=0;f<c.m;f++) {
        const z=b[at+i*c.m+f]|b[at+size+i*c.m+f]<<8
        sum+=(z>>>1)^-(z&1)
        data[f*wide+i]=sum/(i<turns?2048:4096)
      }
    }
    at+=size*2
    clips[name]={...c,wide,data}
  }
  return clips
}
export const blank=()=>({q:ORDER.map(()=>new Q()),d:ORDER.map(()=>new V()),s:0})
function keep(from,to) {
  from.q.forEach((q,i)=>to.q[i].copy(q))
  from.d.forEach((d,i)=>to.d[i].copy(d))
  to.s=from.s
}
export function blend(P,other,w,bones) {
  if (w<=0) return
  for (const i of bones??P.q.keys()) {
    P.q[i].slerp(other.q[i],w)
    P.d[i].lerp(other.d[i],w)
  }
  if (!bones) P.s+=(other.s-P.s)*w
}
const q0=new Q(),q1=new Q(),d0=new V(),d1=new V()
// A clip at second t, mixed into P by w. far: longer steps, for whoever walks faster than the clip.
export function sample(c,t,P,w=1,bones,far=1) {
  let x=t/c.T*c.n
  x=c.loop?((x%c.n)+c.n)%c.n:clamp(x,0,c.m-1)
  const i=Math.min(x|0,c.m-1),j=c.loop?(i+1)%c.m:Math.min(i+1,c.m-1),u=x-i,D=c.data,a=i*c.wide,b=j*c.wide
  c.q.forEach((bone,k)=>{
    if (bones && !bones.includes(bone)) return
    q0.fromArray(D,a+k*4).normalize().slerp(q1.fromArray(D,b+k*4).normalize(),u)
    if (far!==1) q0.set(q0.x*far,q0.y*far,q0.z*far,q0.w).normalize()
    P.q[bone].slerp(q0,w)
  })
  const o=c.q.length*4
  // A bone that this clip leaves in place goes back there
  if (!bones && c.q.length===ORDER.length) for (const bone of P.d.keys()) if (!c.d.includes(bone)) P.d[bone].multiplyScalar(1-w)
  c.d.forEach((bone,k)=>{
    if (bones && !bones.includes(bone)) return
    P.d[bone].lerp(d0.fromArray(D,a+o+k*3).lerp(d1.fromArray(D,b+o+k*3),u).multiplyScalar(far),w)
  })
  if (!bones) P.s+=(D[a+c.wide-1]*(1-u)+D[b+c.wide-1]*u-P.s)*w
}

// ---- arms: written as directions, not angles
const arc=(from,to)=>from.dot(to)<-.9999?new Q(0,1,0,0):new Q().setFromUnitVectors(from,to)
const PART=[.36,.34,.25],MOST=62*RAD
// Turns of upper arm, forearm and paw that point along dirs. Each only bends out of the one before it. The turn that brings the palm
// round is small and shared by all three: one bone alone would wring the skin to a thread.
export function chain(s,dirs,palm) {
  const go=t=>{
    let turn=new Q()
    return dirs.map((d,i)=>turn=new Q().setFromAxisAngle(d,t*PART[i]).multiply(arc(v(s,0,0).applyQuaternion(turn),d)).multiply(turn))
  }
  const d=dirs[2],a=v(0,-1,0).applyQuaternion(go(0)[2]),b=palm.clone().addScaledVector(d,-palm.dot(d))
  if (b.length()<.05) return go(0)
  b.normalize()
  const x=Math.atan2(v().crossVectors(a,b).dot(d),a.dot(b))
  return go(MOST*Math.tanh(x/MOST))
}
// A hanging arm lets the shoulder down and in, a raised one leaves it up
function droop(s,dir) {
  const k=1-smooth((Math.acos(clamp(-dir.y,-1,1))/RAD-25)/75)
  return v(-.03*s*k,-.05*k,0)
}
// The pad of the paw from the elbow, arm straight out: what touches things
const PAD=v(.2,-.022,-.013)

// second order followers: turns a second, damping. The further out, the later.
const LAG={1:[4.6,.8],2:[4.4,.78],3:[4.2,.78],4:[3.4,.66],5:[3.2,.62],6:[4.6,.76],7:[4.2,.72],8:[3.7,.72],9:[3.2,.72],10:[4.6,.76],11:[4.2,.72],12:[3.7,.72],13:[3.2,.72],20:[2.4,.35]}

export class Body {
  constructor(root,clips) {
    this.root=root
    this.clips=clips
    this.bones=[]
    root.traverse(o=>{if (o.isBone || o.type==='Bone') {const i=ORDER.includes(o.name)?BONE[o.name]:/^b\d+$/.test(o.name)?+o.name.slice(1):-1;if (i>=0) this.bones[i]=o}})
    this.rest=ORDER.map((_,i)=>this.bones[i]?.position.clone()??v(0,0,0))
    this.P=blank()
    this.E=blank()
    this.K=blank()
    this.soft={}
    this.arms={}
    this.steps=0
    this.on=0
    this.fade=1
  }
  get Head() {return this.bones[5]}
  // Where a bone is in the body, in pose P
  world(i,P=this.P) {
    const q=new Q(),p=v(0,0,0)
    for (let b=i;b>=0;b=UP[b]) {
      p.applyQuaternion(P.q[b]).add(d0.copy(this.rest[b]).add(P.d[b]))
      q.premultiply(P.q[b])
    }
    return {q,p}
  }
  // Standing or walking. gone: metres walked so far, which keeps the feet on the floor
  base(t,walk=0,gone=0) {
    const {P,clips:C}=this
    sample(C.idle,t,P)
    if (walk>0) {
      // Legs this short take quick steps. Longer ones than in the clip keep them from whirring.
      const beat=gone/(STRIDE*FAR)*C.walk.T
      sample(C.walk,beat,P,walk,undefined,FAR)
      const swing=Math.sin(gone/(STRIDE*FAR)*Math.PI*2)*.3*walk
      for (const [side,s] of [['Left',1],['Right',-1]]) P.q[ARMS[side][1]].premultiply(q0.setFromAxisAngle(X,swing*s))
    }
    this.arms={}
    this.short=this.loose=0
  }
  // ---- what an act says about the body: radians, + forward, + to its left, + to its right
  spine(pitch,yaw,roll,w=1) {
    q0.setFromEuler(new T.Euler(pitch/3,yaw/3,-roll/3,'YXZ'))
    for (const i of [1,2,3]) this.P.q[i].slerp(q0,w)
  }
  hips(roll,w=1) {this.P.q[0].multiply(q0.setFromAxisAngle(Z,-roll*w))}
  // The head keeps itself up: it goes only half the way with the back. Said from straight ahead, neck and head share it.
  head(pitch,yaw,roll,w=1) {
    const {P}=this,chest=this.world(3).q,want=NONE.clone().slerp(chest,.35).multiply(q1.setFromEuler(new T.Euler(pitch,yaw,-roll,'YXZ')))
    const all=chest.invert().multiply(want),neck=NONE.clone().slerp(all,.42)
    P.q[4].slerp(neck,w)
    P.q[5].slerp(q0.copy(neck).invert().multiply(all),w)
  }
  tail(pitch,yaw,w=1) {this.P.q[20].slerp(q0.setFromEuler(new T.Euler(pitch,yaw,0,'YXZ')),w)}
  // A motion from the list as part of an act. mirror: left and right change places. touch: paws that lie on the body, as in emote.
  // It is worked out whole before it is mixed in, or a paw would look for the face from a half-way arm.
  use(name,t,w=1,bones,mirror,touch) {
    if (w<=0) return
    const M=this.M??=blank()
    keep(this.P,M)
    sample(this.clips[name],t,M)
    if (mirror) {
      const F=this.F??=blank()
      for (const [i,to] of TWIN.entries()) {
        const q=M.q[to],d=M.d[to]
        F.q[i].set(q.x,-q.y,-q.z,q.w)
        F.d[i].set(-d.x,d.y,d.z)
      }
      F.s=M.s
      keep(F,M)
    }
    this.lay(M,touch)
    blend(this.P,M,w,bones)
    // The clips have their own springs
    this.loose=(this.loose??0)+(1-(this.loose??0))*w
  }
  lay(M,touch) {
    for (const [side,want] of touch??[]) {
      const out=this.solve(side,want,M),ids=ARMS[side]
      ids.forEach((b,k)=>{M.q[b].copy(out.q[k]);if (!want.keep) M.d[b].set(0,0,0)})
      M.d[ids[0]].copy(out.d)
    }
  }
  // By directions (out, up, ahead) seen from the chest: upper arm, forearm, palm, and the paw if it goes its own way
  arm(side,[upper,lower,palm,hand=lower],w=1) {this.add(side,{dirs:[upper,lower,hand],palm,w})}
  // One after the other: a later word covers an earlier one by its w
  add(side,want) {if (want.w>0) (this.arms[side]??=[]).push(want)}
  // The paw to a place in the body's space. The length of the arm is what it is: the elbow bends more or less.
  // on: a bone. Then place and palm are said on the body at rest and go wherever that bone goes: a cheek, the belly.
  // palm: which way it looks. pole: to which side the elbow goes. hold: the paw is on a thing and must not lag behind it.
  reach(side,to,palm,w=1,{pole=[.55,-.75,-.35],hold=true,hand,on}={}) {this.add(side,{to,palm,pole,w,hold,hand,on})}
  both(make,w=1) {for (const [side,s] of [['Left',1],['Right',-1]]) make(side,s,w)}

  // The pose of one arm in the frame of the chest: shoulder and its shift, upper arm, forearm, paw, each in the one before
  aim(side,dirs,palm,slide) {
    const s=side==='Left'?1:-1,[a,b,c]=chain(s,dirs,palm),[sh,arm]=ARMS[side],joint=this.rest[sh].clone().add(this.rest[arm]).add(droop(s,dirs[0]))
    if (slide) joint.add(slide)
    // The blade takes half the turn while the joint stays where it is
    const blade=NONE.clone().slerp(a,.5),shift=joint.clone().sub(this.rest[arm].clone().applyQuaternion(blade)).sub(this.rest[sh])
    return {q:[blade,blade.clone().invert().multiply(a),a.clone().invert().multiply(b),b.clone().invert().multiply(c)],d:shift,joint,turns:[a,b,c]}
  }
  pad(side,{joint,turns:[a,b,c]}) {
    const s=side==='Left'?1:-1,[,,fore,hand]=ARMS[side],r=this.rest[hand]
    return joint.clone().add(this.rest[fore].clone().applyQuaternion(a)).add(r.clone().applyQuaternion(b)).add(v(PAD.x*s-r.x,PAD.y-r.y,PAD.z-r.z).applyQuaternion(c))
  }
  // The arm of a clip, moved so that its pad comes to another place. Paw and palm stay turned as they are, the elbow keeps its side.
  nudge(side,{to,on},P) {
    const s=side==='Left'?1:-1,[sh,arm,fore,hand]=ARMS[side],r=this.rest[hand],pad=v(PAD.x*s-r.x,PAD.y-r.y,PAD.z-r.z)
    const blade=this.world(sh,P),A=this.world(arm,P),B=this.world(fore,P),C=this.world(hand,P)
    const goal=this.onto(on,to,P).sub(pad.applyQuaternion(C.q)),la=B.p.distanceTo(A.p),lb=C.p.distanceTo(B.p),way=goal.clone().sub(A.p),shift=v(0,0,0)
    let far=way.length()
    if (far>(la+lb)*.985) {shift.copy(way).multiplyScalar(Math.min(.045,far-(la+lb)*.985)/far);way.sub(shift);far=way.length()}
    const D=clamp(far,Math.max(.09,Math.abs(la-lb)*1.05),(la+lb)*.985),u=way.divideScalar(far),out=B.p.clone().sub(A.p)
    out.addScaledVector(u,-out.dot(u)).normalize()
    const cos=clamp((la*la+D*D-lb*lb)/(2*la*D),-1,1),one=u.clone().multiplyScalar(cos).addScaledVector(out,Math.sqrt(1-cos*cos)),two=u.clone().multiplyScalar(D).addScaledVector(one,-la).normalize()
    const a=arc(B.p.clone().sub(A.p).normalize(),one).multiply(A.q),b=arc(C.p.clone().sub(B.p).normalize(),two).multiply(B.q),chest=this.world(3,P).q.invert()
    return {q:[P.q[sh].clone(),blade.q.invert().multiply(a),a.clone().invert().multiply(b),b.clone().invert().multiply(C.q)],d:P.d[sh].clone().add(shift.applyQuaternion(chest)),miss:Math.max(0,far-D)}
  }
  // A place on the body at rest, where it is in pose P
  onto(on,at,P) {
    const now=this.world(on,P),place=v(0,0,0)
    for (let b=on;b>=0;b=UP[b]) place.add(this.rest[b])
    return at.clone().sub(place).applyQuaternion(now.q).add(now.p)
  }
  solve(side,want,P=this.P) {
    if (want.keep) return this.nudge(side,want,P)
    let {to,palm,pole,hand,on}=want
    const s=side==='Left'?1:-1,chest=this.world(3,P),back=chest.q.clone().invert()
    if (on!==undefined) {
      to=this.onto(on,to,P)
      palm=palm.clone().applyQuaternion(this.world(on,P).q)
    }
    const goal=to.clone().sub(chest.p).applyQuaternion(back),face=palm.clone().applyQuaternion(back),knee=v(pole[0]*s,pole[1],pole[2]).applyQuaternion(back)
    const [sh,arm,fore]=ARMS[side],A=this.rest[fore].length(),B=PAD.length()
    let joint=this.rest[sh].clone().add(this.rest[arm]),aimed=goal.clone(),out,slide=v(0,0,0)
    // The joint sinks with the arm and the pad lies off the bone: a few rounds and the pad is where it should be
    for (let k=0;k<5;k++) {
      const way=aimed.clone().sub(joint),full=(A+B)*.985
      let far=way.length()
      // Out of reach by a little: the shoulder comes along, as it does in anyone
      if (far>full) {
        const by=Math.min(.045-slide.length(),far-full)
        if (by>0) {slide.addScaledVector(way,by/far);joint.addScaledVector(way,by/far);way.copy(aimed).sub(joint);far=way.length()}
      }
      const D=clamp(far,.09,full)
      way.normalize()
      const cos=clamp((A*A+D*D-B*B)/(2*A*D),-1,1),side_=knee.clone().addScaledVector(way,-knee.dot(way)).normalize()
      const one=way.clone().multiplyScalar(A*cos).addScaledVector(side_,A*Math.sqrt(1-cos*cos)),two=way.clone().multiplyScalar(D).sub(one).normalize()
      one.normalize()
      out=this.aim(side,[one,two,hand?v(hand[0]*s,hand[1],hand[2]).applyQuaternion(back).normalize():two],face,slide)
      const miss=goal.clone().sub(this.pad(side,out))
      joint=out.joint.clone()
      out.miss=miss.length()
      if (out.miss<.0015) break
      aimed.add(miss.multiplyScalar(.8))
    }
    return out
  }
  // Back, head and tail follow late, then the arms are worked out from where the back is now
  settle(dt) {
    const {P}=this
    for (const i of [1,2,3,4,5,20]) this.follow(i,dt,this.loose)
    for (const side of ['Left','Right']) {
      const ids=ARMS[side],s=side==='Left'?1:-1,flip=d=>v(d[0]*s,d[1],d[2]).normalize()
      let hold=this.loose
      this['miss'+side]=0
      for (const want of this.arms[side]??[]) {
        const out=want.to?this.solve(side,want):this.aim(side,want.dirs.map(flip),flip(want.palm))
        hold+=((want.hold?1:0)-hold)*want.w
        if (want.w>.95) this['miss'+side]=out.miss??0
        ids.forEach((b,k)=>P.q[b].slerp(out.q[k],want.w))
        P.d[ids[0]].lerp(out.d,want.w)
      }
      for (const b of ids) this.follow(b,dt,hold)
    }
  }
  follow(i,dt,hold=0) {
    const goal=this.P.q[i],s=this.soft[i]
    if (!s || !(dt>0)) {this.soft[i]={q:goal.clone(),v:[0,0,0,0]};return}
    const [f,z]=LAG[i],w=2*Math.PI*f,n=Math.ceil(dt*240),h=dt/n,sign=s.q.dot(goal)<0?-1:1,g=[goal.x*sign,goal.y*sign,goal.z*sign,goal.w*sign],y=[s.q.x,s.q.y,s.q.z,s.q.w]
    for (let k=0;k<n;k++) for (let e=0;e<4;e++) {s.v[e]+=(w*w*(g[e]-y[e])-2*z*w*s.v[e])*h;y[e]+=s.v[e]*h}
    s.q.set(...y).normalize()
    // A paw on a thing stays on it. The spring runs along so that letting go is no jump.
    if (hold>0) s.q.slerp(goal,hold)
    goal.copy(s.q)
  }
  // ---- legs
  // Where thigh and shin point, how long the two are together, how far the toes tip
  leg(side,thigh,shin,long,toes,w) {
    const s=side==='Left'?1:-1,{P}=this,[up,low,foot]=LEGS[side],hips=P.q[0].clone().invert()
    const a=new Q().setFromUnitVectors(DOWN,v(thigh[0]*s,thigh[1],thigh[2]).normalize()),b=new Q().setFromUnitVectors(DOWN,v(shin[0]*s,shin[1],shin[2]).normalize())
    P.q[up].slerp(hips.multiply(a),w)
    P.q[low].slerp(a.clone().invert().multiply(b),w)
    P.q[foot].slerp(b.clone().invert().multiply(q0.setFromAxisAngle(X,toes)),w)
    P.d[up].multiplyScalar(1-w)
    P.d[low].lerp(d0.copy(this.rest[low]).setLength(long/2).sub(this.rest[low]),w)
    P.d[foot].lerp(d0.copy(this.rest[foot]).setLength(long/2).sub(this.rest[foot]),w)
  }
  // The body comes down by so much (or up) and the feet stay where they are, a leg between hip and foot
  crouch(by,w=1,feet={}) {
    // From standing into it without a jolt at the ankles
    const {P}=this,k_=smooth(Math.abs(by)*w/.015)
    if (!(k_>0)) return
    P.d[0].y-=by*w
    for (const side of ['Left','Right']) {
      const [up,low,foot]=LEGS[side],s=side==='Left'?1:-1,f=feet[side]??[0,0,0],hip=this.world(up),turn=P.q[0].clone().invert()
      const stood=v(0,0,0)
      for (const b of [0,up,low,foot]) stood.add(this.rest[b])
      const to=stood.add(v(f[0]*s*w,f[1]*w,f[2]*w)),was=this.rest[low].clone().add(this.rest[foot]),now=to.clone().sub(hip.p),k=now.length()/was.length()
      const lean=arc(was.clone().normalize(),now.clone().normalize()),half=NONE.clone().slerp(lean,.5)
      P.q[up].slerp(turn.multiply(half),k_)
      P.q[low].slerp(NONE,k_)
      P.d[low].lerp(this.rest[low].clone().applyQuaternion(lean).multiplyScalar(k).applyQuaternion(half.clone().invert()).sub(this.rest[low]),k_)
      P.d[foot].lerp(this.rest[foot].clone().applyQuaternion(lean).multiplyScalar(k).applyQuaternion(half.clone().invert()).sub(this.rest[foot]),k_)
      P.q[foot].slerp(half.clone().invert(),k_)
    }
  }

  // ---- gestures: a motion of the paws and one of the head, over whatever the body does
  // what: {hand, head} or a whole move {clip}. t: seconds since it began. bones: only these, the rest is busy
  // touch: where paws go that lie on the body, for this animal's own head and belly (side, reach)
  emote(what,t,dt,bones,touch) {
    const name=what?(what.clip??'h.'+what.hand)+'/'+(what.head??''):''
    // Another one, or the same from the start
    if (what && (name!==this.name || t<this.t-.1)) {
      if (this.on>0) {keep(this.E,this.K);this.fade=0}
      else this.fade=1
      this.name=name
      this.what=what
    }
    this.on=clamp(this.on+(what?dt:-dt)/.3,0,1)
    if (!what) t=(this.t??0)+dt
    this.t=t
    this.fade=Math.min(1,this.fade+dt/.28)
    if (!(this.on>0)) {this.name='';return 0}
    const {E,clips:C}=this,{hand,head,clip}=this.what,main=C[clip??'h.'+hand]
    sample(main,t,E)
    if (head) {
      const add=C['n.'+head+'+'],k=main.touch?.8:.16
      // With a paw on the face the waist turns instead of the neck, so that head and paw stay together
      if (!main.touch) sample(C['n.'+head],t,E)
      sample(add,t,this.A??=blank())
      for (const b of add.q) E.q[b].premultiply(q0.copy(this.A.q[b]).set(q0.x*k,q0.y*k,q0.z*k,1-k+q0.w*k).normalize())
    }
    this.lay(E,touch?.(this.what,t))
    // Somebody sits close by: arms that would go out sideways go forward instead
    for (const [side,s] of [['Left',1],['Right',-1]]) {
      const near=this.near?.[side]
      if (!near) continue
      const chest=this.world(3,E).q.invert(),[sh,arm]=ARMS[side],blade=chest.clone().multiply(this.world(sh,E).q),all=chest.multiply(this.world(arm,E).q),out=v(s,0,0).applyQuaternion(all).x*s
      const by=smooth((out-.4)/.45)*62*RAD*near
      if (by>0) E.q[arm].copy(blade.invert().multiply(q0.setFromAxisAngle(Y,-s*by)).multiply(all))
    }
    if (this.fade<1) {const u=1-smooth(this.fade);blend(E,this.K,u)}
    const w=smooth(this.on)
    blend(this.P,E,w,bones)
    return w
  }
  // Where the pad of a paw is now
  pad3(side) {
    const s=side==='Left'?1:-1,hand=ARMS[side][3],r=this.rest[hand],{q,p}=this.world(hand)
    return v(PAD.x*s-r.x,PAD.y-r.y,PAD.z-r.z).applyQuaternion(q).add(p)
  }
  // Onto the bones
  write() {
    const {P,bones,rest}=this
    bones.forEach((b,i)=>{b.quaternion.copy(P.q[i]);b.position.copy(rest[i]).add(P.d[i])})
    // Squashed on landing: as much wider as it is lower
    const y=1+P.s,x=1/Math.sqrt(y)
    this.root.scale.set(x,y,x)
    // Against a backrest there is no room for it
    bones[20]?.scale.setScalar(1-.96*(this.short??0))
  }
}
export const STRIDE=.24,FAR=1.35
export {LIMBS}
