import {prepare,relight,stats} from './transport.js'

let transfer
self.onmessage=({data:{id,input,light}})=>{
  try {
    const start=performance.now()
    if(input) {
      transfer=prepare(input)
      self.postMessage({id,...stats(transfer),ms:performance.now()-start})
    } else {
      const {rgb,sh}=relight(transfer,light)
      self.postMessage({id,rgb,sh,ms:performance.now()-start},[rgb.buffer,sh.buffer])
    }
  } catch(e) {
    self.postMessage({id,error:e.message})
  }
}
