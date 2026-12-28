import {readFileSync} from 'node:fs'
import {sun,lampsAt} from '../../web/core/design/daylight.js'
import {warmth} from '../../web/core/roomlight.js'

const {plan,hour}=JSON.parse(readFileSync(0,'utf8'))
plan.openings??=[]
plan.items??=[]
function at(h) {
  const sky=sun(plan,h)
  return {sun:sky,levels:lampsAt(plan,h)}
}
const current=at(hour)
const colours=Object.fromEntries(plan.items.filter(i=>i.warm).map(i=>[i.id,warmth(i.warm)]))
process.stdout.write(JSON.stringify({current,night:at(21),colours}))
