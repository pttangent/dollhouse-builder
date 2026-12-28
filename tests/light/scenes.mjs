import {normalize,shell,resolve} from '../../web/core/index.js'
import {sun} from '../../web/core/design/daylight.js'
import {prepare} from '../../web/core/light/index.js'

export const catalogue={items:[
  {id:'lamp',mount:'ceiling',size:[.14,.16,.14],mean:[.48,.45,.37],
    lamp:{at:[[0,-.2,0]],lumens:850,color:'#ffd7a3'}},
  {id:'chair',mount:'floor',size:[.52,.83,.49],mean:[.43,.27,.14]},
  {id:'desk',mount:'floor',size:[1.5,.78,.72],tops:[{y:.78,x:[-.75,.75],z:[-.36,.36]}],mean:'#b4875a'}
]}
export const finishes={finishes:Object.entries({
  floor:[.32,.26,.19],wall:[.55,.55,.55],ceiling:[.66,.66,.66],red:[.72,.055,.026],
  ground:[.22,.22,.21],'trim-white':[.5,.49,.48],'plaster-white':[.48,.49,.49]
}).map(([id,mean])=>({id,mean}))}
const room=(id,x=0,level='g')=>({id,poly:[[x,0],[x+4,0],[x+4,3.5],[x,3.5]],level})
const window={kind:'window',edge:2,at:2,width:2,height:1.52,sill:.76}
const lamp={id:'fixture',asset:'lamp',at:[2.34,2.7,1.7],room:'A',on:'ceiling'}
export function scenes() {
  const a=room('A')
  return [
    ['Noon',{rooms:[a],openings:[window]},12],
    ['Sunset',{rooms:[a],openings:[window],light:{turn:80}},17.63],
    ['Door',{rooms:[a,room('B',4)],openings:[{kind:'door',room:'A',to:'B',edge:1,at:1.75,width:1.21,open:1}],items:[lamp]},23],
    ['Storeys',{levels:[{id:'g'},{id:'up',y:2.86}],rooms:[a,room('B',0,'up')],openings:[{...window,room:'B'}],items:[lamp]},12],
    ['Bleed',{rooms:[{...a,walls:{0:'red'}}],items:[{...lamp,at:[2.4,2.7,1.1]}]},22]
  ]
}
export function fixture([name,params,hour],opts={}) {
  const plan=normalize({...params,light:{lat:40,month:3,...params.light,hour}})
  const parts=shell(plan,finishes),resolved=resolve(plan,catalogue)
  const t=prepare(plan,parts,resolved,{catalogue,finishes,...opts})
  const light={sun:sun(plan,hour),fill:0,lamps:resolved.lamps.map(l=>({...l,live:true}))}
  return {name,plan,parts,resolved,t,light}
}
