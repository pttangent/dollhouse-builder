import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {start} from '../../web/agent.js'
import {check} from '../../web/core/index.js'
import {editing} from '../../web/view/edit.js'

const read=file=>JSON.parse(readFileSync(new URL('../../web/public/'+file+'.json',import.meta.url)))
const catalogue=read('catalogue'),finishes=read('finishes')
const assets=new Map(catalogue.items.map(a=>[a.id,a]))
export const den={id:'den',name:'Den',poly:[[0,0],[8,0],[8,6],[0,6]]}
export const piece=(asset='mk-base-60',x=3,z=3,id='a',yaw=0)=>({id,asset,room:'den',at:[x,0,z],yaw,on:'floor'})
export const hit=(id='a',x=3,z=3)=>({id,meta:{kind:'item',room:'den'},at:{x,y:.5,z}})
export const floor={meta:{kind:'floor',room:'den'},at:{x:2,y:0,z:2}}
export const wall={meta:{kind:'wall',side:{room:'den'},room:'den',level:'g'},at:{x:3,y:1,z:.1}}
export const flush=()=>new Promise(resolve=>setImmediate(resolve))

function element(tag,textContent='',className=''){
  const classes=new Set(className.split(' ')),listeners={}
  return {tag,textContent,children:[],style:{setProperty(k,v){this[k]=v}},dataset:{},className,
    classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},
    addEventListener(k,fn){(listeners[k]??=[]).push(fn)},removeEventListener(k,fn){listeners[k]=listeners[k]?.filter(f=>f!==fn)},
    async fire(k,e){for(const fn of listeners[k]??[]) await fn(e);await this['on'+k]?.(e)},
    setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:390,height:600}),
    append(...xs){this.children.push(...xs)},prepend(...xs){this.children.unshift(...xs)},replaceChildren(...xs){this.children=xs},
    setAttribute(k,v){this[k]=v},querySelectorAll(){return this.children},querySelector(){return null},closest(){return null},
    contains(x){return this===x||this.children.includes(x)},focus(){},showModal(){},close(){}}
}

export async function game(touch=false,items=[],plan={}){
  const nodes={},$=s=>nodes[s]??=element(s),notes=[],looks=[],ghosts=[],previews=[],events=element('window')
  const canvas=$('#view'),stage=$('#stage'),drawer=$('#drawer'),tools=['door','window','copy','hammer','sample'].map(tool=>{
    const b=$('[data-tool="'+tool+'"]');b.dataset.tool=tool;return b
  })
  stage.append(canvas)
  canvas.closest=s=>s.includes('#view')?canvas:null
  $('#door-kind').value='door'
  $('#finish-room').onchange=()=>{}
  for(const action of ['turn','copy','delete']){
    const b=$('[data-action='+action+']')
    b.dataset.action=action
    $('#room-actions').append(b)
  }
  Object.assign(globalThis,{window:globalThis,document:{body:element('body'),getElementById:()=>null,querySelector:()=>null,
    documentElement:{dataset:{}},elementFromPoint:(x,y)=>y>=600?drawer:canvas},
    location:new URL('http://localhost/'),addEventListener:events.addEventListener.bind(events),matchMedia:()=>({matches:true}),
    getComputedStyle:()=>({touchAction:'pan-x'}),cancelAnimationFrame(){},MutationObserver:class {observe(){}},
    PointerEvent:class{constructor(type,e){Object.assign(this,e,{type})}}})
  const controls={target:{x:0,z:0},object:{isOrthographicCamera:true,zoom:1,position:{x:0,z:0},updateProjectionMatrix(){}},update(){}}
  const view={shot:{view:'top',level:'g'},controls,walk:{},request(){},select(){},lock(){},overlay(){},preview(p,o){if(p)previews.push([p,o])},
    ghost(...args){ghosts.push(args)},apply(p){ui.plan=p;editor.update()},onEdit(edit){this.edit=edit},look(shot){this.shot=shot;looks.push(shot)},
    project:([x,,z])=>[x*40,z*40],point(e,y){return y==null?e.hit??this.hit:
      [controls.target.x+e.clientX/40/controls.object.zoom,controls.target.z+e.clientY/40/controls.object.zoom]}}
  const ui={view,$,el:element,t:(zh,en)=>en,assets,button:element,options(){},all:s=>s==='[data-tool]'?tools:[],pressed(b,v){b.pressed=v},
    name:a=>a?.en??'',mobile:{matches:touch},panel(){},fit(){},recent(){},check:p=>check(p,catalogue),notice:(a,b)=>notes.push(b??a),
    async run(...args){const r=await view.edit(...args);if(r?.ok===false) notes.push(r.error);return r??{ok:true}}}
  const editor=editing(ui)
  const api=await start(view,{catalogue,finishes,plan:{rooms:[den],items,...plan}})
  assert.ok(ui.plan)
  function event(x,z,extra={}){
    return {pointerType:touch?'touch':'mouse',pointerId:1,button:0,clientX:x*40,clientY:z*40,target:canvas,
      preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},stopImmediatePropagation(){this.stopped=true},...extra}
  }
  async function send(type,x,z,extra={}){
    const e=event(x,z,{type,...extra})
    await events.fire(type,e)
    if(type==='pointerdown'&&e.target===canvas&&!e.stopped) await stage.fire(type,e)
    if(!e.stopped) await e.target.fire(type,e)
    await flush()
    return e
  }
  const press=(x,z,extra)=>send('pointerdown',x,z,extra),move=(x,z,extra)=>send('pointermove',x,z,extra),up=(x,z,extra)=>send('pointerup',x,z,extra)
  async function tap(x,z,extra){await press(x,z,extra);await up(x,z,extra)}
  const choose=id=>editor.choose(assets.get(id))
  function card(id){
    const b=element('button')
    editor.draggable(b,assets.get(id))
    return b
  }
  return {ui,view,$,editor,api,controls,notes,looks,ghosts,previews,press,move,up,tap,send,choose,card,canvas,drawer}
}
