import {readFileSync,readdirSync} from 'node:fs'

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)))
export const catalogue=read('../../web/public/catalogue.json')
export const finishes=read('../../web/public/finishes.json')
export const briefs=readdirSync(new URL('briefs/',import.meta.url)).filter(f=>f.endsWith('.json')).sort()
  .map(f=>({id:f.slice(0,-5),input:read('briefs/'+f)}))
