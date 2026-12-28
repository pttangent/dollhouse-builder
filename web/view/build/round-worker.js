import {dailyRound} from '../../core/walk.js'

self.onmessage=({data:{plan,assets,who}})=>{
  try{self.postMessage(dailyRound(plan,assets,who))}
  catch{self.postMessage(null)}
}
