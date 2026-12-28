import {integer,sqliteTable,text} from 'drizzle-orm/sqlite-core'

// One row: the residents and what they are doing. rev lets two people write at the same moment without losing either.
export const household=sqliteTable('household',{id:integer('id').primaryKey(),rev:integer('rev').notNull(),data:text('data').notNull()})
