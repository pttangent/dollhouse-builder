import {defineAction,z} from '@hatch/space-sdk'
import {and,eq} from 'drizzle-orm'
import {household as table} from './schema'
import {identity} from './identity'
import {GESTURES,STATUS,household} from './dollhouse/residents.js'
import {items,plan} from './dollhouse/house.js'

const db=(ctx: any)=>ctx.db()
const house=(ctx: any)=>household({plan,items,store:{
  async read() {return (await db(ctx).select().from(table).where(eq(table.id,1)))[0]},
  async write(rev: number,data: string) {
    const done=rev===0
      ?await db(ctx).insert(table).values({id:1,rev:1,data}).onConflictDoNothing().returning({rev:table.rev})
      :await db(ctx).update(table).set({rev:rev+1,data}).where(and(eq(table.id,1),eq(table.rev,rev))).returning({rev:table.rev})
    return done.length>0
  }
}})
const after=async(ctx: any,answer: any)=>{
  if (answer.ok) ctx.invalidateQueries?.()
  return answer
}

const animal=z.enum(['golden','collie','shiba','husky','blackcat','orangecat','greycat','peachcat'])
const colour=z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable()
const coat=z.object({coat:colour.optional(),pale:colour.optional(),marks:colour.optional(),eyes:colour.optional()}).strict()
const status=z.enum(Object.keys(STATUS) as [string,...string[]])
const answer=z.object({
  ok:z.boolean(),code:z.string().optional(),message:z.string().optional(),
  viewer:z.object({guest:z.boolean(),can_move_in:z.boolean(),resident:z.object({id:z.string(),name:z.string()}).nullable()}).optional(),
  house:z.string().optional(),residents:z.array(z.any()).optional(),said:z.array(z.any()).optional(),log:z.array(z.any()).optional(),rev:z.number().optional(),now:z.number().optional()
})

export const getResidents=defineAction({
  description:'Everyone who lives in this house and what they are doing, and who you are here: your own resident, or a guest who can only look.',
  request:z.object({}).strict(),
  response:answer,
  async handler(ctx: any) {return house(ctx).getResidents(identity(ctx.viewer))}
})

export const addMyResident=defineAction({
  description:'Move in with your own resident: name, animal, coat colours, and where it stands. One person, one resident. You cannot add one for somebody else.',
  request:z.object({name:z.string(),animal,coat:coat.optional(),
    position:z.object({room:z.string().optional(),thing:z.string().optional()}).strict().optional(),
    status:status.optional(),note:z.string().optional(),say:z.string().optional()}).strict(),
  response:answer,
  async handler(ctx: any,args: any) {return after(ctx,await house(ctx).addMyResident(identity(ctx.viewer),args))}
})

export const updateMyResident=defineAction({
  description:'Change your own resident: status, position, note, what it says or thinks, a gesture, its look. Naming somebody else\'s resident is refused.',
  request:z.object({
    resident:z.string().optional(),
    status:status.optional(),
    position:z.object({room:z.string().optional(),thing:z.string().optional(),person:z.string().optional(),at:z.array(z.number()).length(3).optional()}).strict().optional(),
    use:z.string().optional(),join:z.string().optional(),stop:z.boolean().optional(),
    note:z.string().optional(),say:z.string().optional(),think:z.string().optional(),
    gesture:z.object({name:z.enum(GESTURES as [string,...string[]]),to:z.string().optional()}).strict().optional(),
    name:z.string().optional(),animal:animal.optional(),coat:coat.optional(),
    leave:z.boolean().optional()}).strict(),
  response:answer,
  async handler(ctx: any,args: any) {return after(ctx,await house(ctx).updateMyResident(identity(ctx.viewer),args))}
})
