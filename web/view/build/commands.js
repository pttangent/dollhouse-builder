import {loft,split,join} from '../../core/build/index.js'

// Keep one history even when the host only exposes get and set.
export function handCommands(api,catalogue){
  for(const [name,edit] of Object.entries({loft,split,join})) api[name]??=async args=>{
    try{
      const current=await api.get()
      if(!current.ok) return current
      const result=edit(current.plan,args,catalogue)
      if(!result.plan) return {ok:false,...result}
      const {plan,...ids}=result
      return {...await api.set(plan),...ids}
    }catch(e){return {ok:false,error:e.message}}
  }
}
