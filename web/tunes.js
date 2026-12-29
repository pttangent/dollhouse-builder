// Music for a room, made on the spot: four slow chords, a bass, brushes and now and then a melody. No recording, so nobody's rights.
// A turntable crackles, a radio sounds small. The same moment of the tune on every screen, since it goes by the clock.
const BEAT=.72,BAR=BEAT*4,LOOP=8
// Semitones above C3
const CHORDS=[[5,9,12,16],[4,7,11,14],[2,5,9,12],[7,11,14,17],[5,9,12,16],[4,8,11,14],[9,12,16,19],[7,10,14,17]],BASS=[-7,-8,-10,-5,-7,-8,-3,-5],SCALE=[12,14,16,19,21,24,26]
const hz=n=>130.81*2**(n/12),chance=n=>{const s=Math.sin(n*127.1+11.7)*43758.5453;return s-Math.floor(s)}
export function tunes() {
  let ctx,out,tone,hiss,timer,next=0,kind=null,noise
  function begin() {
    ctx=new (globalThis.AudioContext??globalThis.webkitAudioContext)()
    out=ctx.createGain();out.gain.value=0
    tone=ctx.createBiquadFilter();tone.type='lowpass'
    const low=ctx.createBiquadFilter();low.type='highpass';low.frequency.value=60
    tone.low=low
    tone.connect(low).connect(out).connect(ctx.destination)
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const d=noise.getChannelData(0)
    for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1
    // Dust in the groove
    const dust=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),q=dust.getChannelData(0)
    for (let i=0;i<70;i++) {const at=Math.random()*(q.length-200)|0,l=.1+.5*Math.random()**3;for (let k=0;k<60;k++) q[at+k]+=l*Math.exp(-k/9)*(Math.random()*2-1)}
    const s=ctx.createBufferSource();s.buffer=dust;s.loop=true
    hiss=ctx.createGain();hiss.gain.value=0
    s.connect(hiss).connect(out);s.start()
  }
  function note(at,f,long,loud,type='sine') {
    const o=ctx.createOscillator(),g=ctx.createGain()
    o.type=type;o.frequency.value=f;o.detune.value=type==='sine'?0:4
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(loud,at+.012);g.gain.exponentialRampToValueAtTime(loud*.35,at+long*.4);g.gain.exponentialRampToValueAtTime(.0004,at+long)
    o.connect(g).connect(tone);o.start(at);o.stop(at+long+.05)
  }
  function brush(at,loud,long,from) {
    const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain()
    s.buffer=noise;f.type='highpass';f.frequency.value=from
    g.gain.setValueAtTime(loud,at);g.gain.exponentialRampToValueAtTime(.0004,at+long)
    s.connect(f).connect(g).connect(tone);s.start(at,Math.random());s.stop(at+long)
  }
  function bar(n,at) {
    const i=((n%LOOP)+LOOP)%LOOP
    CHORDS[i].forEach((c,k)=>{for (const [b,l] of [[0,1],[2.5,.6]]) {note(at+b*BEAT+k*.018,hz(c),BAR*.62*l+.4,.05*l);note(at+b*BEAT+k*.018,hz(c)*2,.5,.012*l,'triangle')}})
    note(at,hz(BASS[i]),1.5,.17);note(at+2.5*BEAT,hz(BASS[i]+(chance(n)>.5?7:0)),.9,.12)
    for (const b of [1,3]) brush(at+b*BEAT,.05,.16,1800)
    for (let b=0;b<8;b++) brush(at+(b*.5+(b%2?.08:0))*BEAT,b%2?.011:.017,.05,7000)
    for (const b of [0,2.55]) {const o=ctx.createOscillator(),g=ctx.createGain(),t=at+b*BEAT;o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);g.gain.setValueAtTime(.2,t);g.gain.exponentialRampToValueAtTime(.0004,t+.26);o.connect(g).connect(tone);o.start(t);o.stop(t+.3)}
    if ((n>>1)%2) {
      let p=Math.floor(chance(n*3)*4)+1
      for (let b=0;b<6;b++) if (chance(n*9+b)>.42) {
        p=Math.max(0,Math.min(6,p+Math.round((chance(n*5+b)-.5)*3)))
        // On the strong beats a note of the chord
        const c=b%2?SCALE[p]:CHORDS[i].map(x=>x+12).reduce((a,x)=>Math.abs(x-SCALE[p])<Math.abs(a-SCALE[p])?x:a)
        note(at+(b*.5+(b%2?.08:0)+.5)*BEAT,hz(c),.95,.055)
      }
    }
  }
  // Bars are counted by the clock on the wall
  function ahead() {
    const wall=Date.now()/1000-ctx.currentTime
    for (;;) {
      const n=Math.max(next,Math.ceil((ctx.currentTime+wall)/BAR)),at=n*BAR-wall
      if (at>ctx.currentTime+1.6) return
      bar(n,Math.max(at,ctx.currentTime+.01))
      next=n+1
    }
  }
  return {
    get kind() {return kind},
    // record, radio or nothing. Browsers let a page sound only after a touch: it starts with the next one.
    play(what) {
      if (what===kind) return
      kind=what
      if (what) {
        if (!ctx) try {begin()} catch {kind=null;return}
        ctx.resume()
        tone.frequency.setTargetAtTime(what==='radio'?2600:4200,ctx.currentTime,.1)
        tone.low.frequency.setTargetAtTime(what==='radio'?260:60,ctx.currentTime,.1)
        hiss.gain.setTargetAtTime(what==='record'?.05:0,ctx.currentTime,.3)
        out.gain.setTargetAtTime(.55,ctx.currentTime,.5)
        clearInterval(timer);next=0;timer=setInterval(ahead,400);ahead()
      } else if (ctx) {
        out.gain.setTargetAtTime(0,ctx.currentTime,.25)
        clearInterval(timer)
        timer=setTimeout(()=>ctx.suspend(),1500)
      }
    }
  }
}
