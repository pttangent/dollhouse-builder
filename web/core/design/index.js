import catalogue from '../../public/catalogue.json' with {type:'json'}
import finishes from '../../public/finishes.json' with {type:'json'}
import {check} from '../index.js'
import {normalizeBrief,random,round} from './brief.js'
import {area,nearby,programme} from './rooms.js'
import {layouts} from './layout.js'
import {furnish} from './furnish.js'
import {distance} from './preferences.js'
import {assess,missing,score as evaluate} from './score.js'
import {revise as resize,mix as combine,retained} from './edit.js'

export {questions,normalizeBrief} from './brief.js'
export {compare,learn,distance,diversity} from './preferences.js'
export {daylight,sun,lampsAt} from './daylight.js'
export function score(plan,brief,settings=catalogue){return evaluate(plan,brief,settings)}
export function revise(plan,brief,request,settings={}){
  return resize(plan,brief,request,{catalogue:settings.catalogue??(settings.items||Array.isArray(settings)?settings:catalogue)})
}
export function mix(a,b,take={},settings={}){
  if(a?.a&&a.b){
    if(Array.isArray(b)) return mix(b[0],b[1],a,take)
    if(a.a.rooms||a.a.plan) return mix(a.a,a.b,a.parts??{b:a.take,keep:a.keep},a)
  }
  return combine(a,b,take,{catalogue:settings.catalogue??take.catalogue??catalogue})
}

const words=(en,zh)=>({en,zh})
function describe(plan){
  const room=use=>plan.rooms.find(r=>r.use===use)
  const kitchen=room('kitchen'),sleep=room('bedroom'),living=room('living')
  const join=plan.openings.find(o=>o.room===kitchen?.id&&o.to==='living')
  const open=!kitchen||join?.kind==='arch'
  const a=round(area(living)),bedrooms=plan.rooms.filter(r=>r.use==='bedroom')
  const upstairs=plan.rooms.some(r=>r.level==='u'&&r.use==='bathroom')
  const together=bedrooms.some(r=>bedrooms.some(t=>t!==r&&nearby(r,t)))
  const title=upstairs?words('A bathroom upstairs','楼上也有浴室'):
    together?words('Bedrooms together','卧室相邻'):
    !sleep?words(kitchen?'Separate kitchen':'One open room',kitchen?'独立厨房':'一间大屋'):
    !kitchen?words('Cook and eat together','共用餐厨起居室'):
    join?.kind==='sliding'?words('Sliding kitchen doors','推拉门厨房'):
    open?words('A wide kitchen opening','敞开式厨房'):words('A kitchen with a door','可关门的厨房')
  const idea=upstairs?words('Use the bathroom without going downstairs.','夜里去浴室不用下楼。'):
    together?words('Two bedrooms share a wall.','有两间卧室相邻。'):
    !sleep?words('Sleep and relax in the same room.','睡觉和休息都在同一间屋子里。'):
    open?words('You can talk to people in the living room while cooking.','做饭时也能和起居室里的人聊天。'):
    words('Close the kitchen when someone needs quiet.','有人想安静时，可以关上厨房门。')
  const gives=[words(a+' m² of shared living space','起居空间有 '+a+' 平方米')]
  const costs=[open?words('Cooking sounds carry into the living room.','起居室能听见做饭的声音。'):
    words('Serving meals involves a doorway.','端菜要经过一道门。')]
  if(!sleep) costs.push(words('The bed shares the living space.','床在起居室里。'))
  if(upstairs) costs.push(words('A second bathroom takes floor space.','第二间浴室占用了一部分面积。'))
  return {name:title.en,idea:idea.en,zh:{name:title.zh,idea:idea.zh},gives,costs}
}

function distinguish(choices){
  const axes={openness:words('Open living','更开敞的起居室'),privacy:words('More privacy','更安静的独处空间'),
    light:words('More daylight','更多自然光'),walking:words('Shorter bathroom trip','去浴室更近'),
    storage:words('More storage','更多收纳'),cooking:words('Larger kitchen','更大的厨房'),work:words('Room to work','更多工作空间')}
  const titles=choices.map(o=>o.name)
  for(const o of choices){
    if(choices.length===1) return
    const differences=Object.keys(axes).map(k=>{
      const others=choices.filter(x=>x!==o).map(x=>x.score.features[k])
      return {k,delta:o.score.features[k]-Math.max(...others)}
    }).sort((a,b)=>b.delta-a.delta)
    const first=differences[0]
    if(first.delta>.01) o.gives.unshift(axes[first.k])
    if(titles.filter(t=>t===o.name).length>1){
      const a=round(area(o.plan.rooms.find(r=>r.use==='living')))
      const title=first.delta>.01?axes[first.k]:words(a+' m² living room',a+' 平方米起居室')
      o.name=title.en
      o.zh.name=title.zh
    }
  }
}

export function options(input,settings={}){
  const b=normalizeBrief(input),lib=settings.catalogue??catalogue
  if(settings.seed!=null) b.seed=settings.seed
  const count=Math.max(1,Math.floor(settings.count??3))
  const previous=settings.plan??settings.base??b.base??b.plan
  const fixed=['rooms','openings','items','stairs','points'].some(k=>previous?.[k]?.some(o=>o.by==='human'))
  const base=(fixed||b.keep?.length)&&previous
  const parent=b.parent??base?.option??'house-'+Math.floor(random(JSON.stringify(b))()*2**32).toString(36)
  const studio=programme(b).studio
  const plans=base?retained(base,b,lib):layouts(b,settings.finishes??finishes,Math.max(studio?33:15,count*4))
  const chosen=[],failures=new Set()
  let j=0
  for(const plan of plans){
    j++
    if(chosen.some(t=>distance(t.plan,plan)<(base?.01:.18))) continue
    if(!base) furnish(plan,b,lib)
    const problems=check(plan,lib)
    const faults=[...missing(plan,b),...problems.filter(q=>q.level==='error').map(q=>q.code)]
    if(faults.length){
      for(const key of faults) failures.add(key)
      continue
    }
    const id=parent+'-'+j
    plan.parent=parent
    plan.option=id
    const result=assess(plan,b,lib,problems)
    if(result.score.access?.tight.length||result.score.access?.narrow.length){
      failures.add('wheelchair turning space or doorway width')
      continue
    }
    chosen.push({id,parent,plan,advice:problems.length,...result,scores:result.score,...describe(plan)})
    if(chosen.length===count) break
  }
  if(!chosen.length) throw Error('No furnished layout fits. Check the space and catalogue for '+[...failures].join(', ')+'.')
  distinguish(chosen)
  // The one shown first is the one a person has least to put right in
  const lacks=o=>b.wanted.filter(w=>o.unmet.some(u=>u.need===w.said)).length
  return chosen.sort((a,b)=>lacks(a)-lacks(b)||a.advice-b.advice||b.score.least-a.score.least||b.score.sum-a.score.sum||b.score.total-a.score.total)
}

export function design(input,settings={},materials){
  if(Array.isArray(settings)||settings.items) settings={catalogue:settings,finishes:materials}
  const n=settings.alternatives??input?.alternatives??0
  const [best,...others]=options(input,{...settings,count:Math.max(3,n+1)})
  const {plan,score,why,unmet}=best
  return {plan,score,why,unmet,...(n?{alternatives:others.slice(0,n)}:{})}
}
