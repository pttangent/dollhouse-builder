// The furniture and materials to design with when nobody hands any over. Not an import of JSON: a browser that does not know that
// yet, or a server that sends the file under another type, would run none of the page's scripts and say nothing.
const fs=globalThis.process?.getBuiltinModule?.('node:fs')
const read=file=>fs && import.meta.url.startsWith('file:')?JSON.parse(fs.readFileSync(new URL('../../public/'+file,import.meta.url),'utf8')):undefined
export const stock={catalogue:read('catalogue.json'),finishes:read('finishes.json')}
