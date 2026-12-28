// The page of the house is plain JavaScript. This hands it the space's own typed client.
import {createActionClient} from '@hatch/space-sdk/client'
import type * as actions from '../../server/src/actions'

const api=createActionClient<typeof actions>()
;(globalThis as any).dollhouseSpace={
  getResidents:()=>api.getResidents({}),
  addMyResident:(args: any)=>api.addMyResident(args),
  updateMyResident:(args: any)=>api.updateMyResident(args),
  getHouse:()=>api.getHouse({}),
  changeHouse:(args: any)=>api.changeHouse(args)
}
