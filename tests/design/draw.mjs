import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from '../../web/core/index.js'
import {bounds} from '../../web/core/design/rooms.js'
import {aperture} from '../../web/core/design/daylight.js'
import {catalogue,briefs} from './fixtures.mjs'
import {options} from '../../web/core/design/index.js'

const root=new URL('../../.work/design/',import.meta.url)
const paper='#fffdf7'
const colour={bedroom:'#f5e1d3',bathroom:'#d5eff2',living:'#fff5d6',kitchen:'#e8ecd2',study:'#e4e1f2',garden:'#dcefd9'}
const paint={bed:'#d6816d',cot:'#cc9179',sofa:'#a28fc7',reading:'#b392ca',desk:'#c1905f',workseat:'#cdab77',
  shower:'#81bed0',basin:'#76c4cf',toilet:'#83b5d5',sink:'#65b3bf',hob:'#575656',fridge:'#919a9e',prep:'#e5b852',
  table:'#ca915c',diner:'#d4a474',plant:'#69a06a',wardrobe:'#b39883',dog:'#cea461',cat:'#cea461'}
const short={fridge:'F',hob:'H',sink:'S',prep:'P',toilet:'WC',bed:'BED',desk:'D',table:'T',wardrobe:'W',sofa:'SOFA'}
const poly=(points,fill,width=.035)=>'<polygon points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+fill+'" stroke="#334448" stroke-width="'+width+'"/>'
const line=(p,q,c,w)=>'<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+q[0]+'" y2="'+q[1]+'" stroke="'+c+'" stroke-width="'+w+'"/>'
const label=(x,y,s,size=.17)=>'<text x="'+x+'" y="'+y+'" fill="#172e37" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="'+size+'">'+s+'</text>'
export function draw(plan,id){
  const bodies=new Map(resolve(plan,catalogue).items.map(a=>[a.id,a.foot]))
  const box=bounds({poly:plan.rooms.flatMap(r=>r.poly)})
  const w=box.w+.85,h=box.d+1.2
  const parts=[]
  for(const [j,l] of plan.levels.entries()){
    const rooms=plan.rooms.filter(r=>r.level===l.id)
    parts.push('<g transform="translate('+(j*w+.42-box.x)+','+(.8-box.z)+')">',label(box.cx,box.z-.42,id+' / '+l.id,.26))
    for(const r of rooms) parts.push(poly(r.poly,colour[r.use]??paper,.095))
    for(const o of plan.openings){
      const room=rooms.find(r=>r.id===o.room)
      if(!room) continue
      const {point,k}=aperture(room,o),a=[...point],b=[...point]
      const sign=Math.sign(room.poly[(o.edge+1)%room.poly.length][k]-room.poly[o.edge][k])
      a[k]-=o.width/2*sign
      b[k]+=o.width/2*sign
      parts.push(line(a,b,paper,.13))
      if(o.kind==='door'){
        const end=[...a]
        end[1-k]+=o.width*sign*(k?-1:1)
        parts.push(line(a,end,'#865c30',.038),'<path d="M'+b+' A'+o.width+' '+o.width+' 0 0 1 '+end+'" stroke="#865c30" stroke-width=".018" stroke-dasharray=".06 .04" fill="none"/>')
      }else if(o.kind!=='arch') parts.push(line(a,b,o.kind==='window'?'#148fbc':'#478879',.057))
    }
    for(const s of plan.stairs){
      const [x,z]=s.at
      for(let i=0;i<=16;i++) parts.push(line([x-s.width/2,z+i*.255],[x+s.width/2,z+i*.255],'#6f777e',.035))
    }
    for(const i of plan.items.filter(i=>rooms.some(r=>r.id===i.room)&&i.on==='floor'&&i.role!=='rug')){
      const foot=bodies.get(i.id)
      if(!foot) continue
      parts.push(poly(foot,paint[i.role]??'#d1cbbd'))
      if(short[i.role]) parts.push(label(i.at[0],i.at[2],short[i.role],i.role==='sofa'?.145:.165))
    }
    parts.push('</g>')
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w*plan.levels.length+' '+h+'"><rect width="100%" height="100%" fill="'+paper+'"/>'+parts.join('')+'</svg>'
}
export function save(plan,id){
  mkdirSync(root,{recursive:true})
  writeFileSync(new URL(id+'.svg',root),draw(plan,id))
}
if(process.argv[1]===new URL(import.meta.url).pathname){
  for(const {id,input} of briefs){
    const start=performance.now(),out=options(input)
    out.forEach((v,i)=>save(v.plan,id+'-'+(i+1)))
    console.log(id,out.length,Math.round(performance.now()-start)+' ms')
  }
}
