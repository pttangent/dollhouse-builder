import {readFileSync} from 'node:fs'
export const hooked=name=>readFileSync(new URL('../../web/view/'+name+'.js',import.meta.url),'utf8')
