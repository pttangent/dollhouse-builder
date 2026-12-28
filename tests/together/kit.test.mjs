import assert from 'node:assert/strict'
import {test} from 'node:test'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const root=new URL('../../',import.meta.url).pathname,read=p=>JSON.parse(readFileSync(root+p)),py=(...a)=>execFileSync('python3',['-B',root+'kit/pull.py',...a],{encoding:'utf8'})
test('the lists for agents fit the catalogue and the houses (else: node kit/make.mjs)',()=>{
  execFileSync('node',['--no-warnings',root+'kit/make.mjs','--check'],{stdio:'pipe'})
  const {animals}=read('kit/animals.json')
  assert.deepEqual(animals.map(a=>a.id).sort(),Object.keys(read('web/public/people/kinds.json')).sort())
  for (const p of [...animals.map(a=>a.film),'kit/films/all-ten.mp4',...read('kit/houses.json').houses.map(h=>h.film)]) assert.ok(existsSync(root+p),p)
  for (const h of read('kit/houses.json').houses) for (const p of [h.plan,h.draft,h.picture,...h.pictures]) assert.ok(existsSync(root+p),p)
})
test('one house is taken with everything it needs and nothing else',()=>{
  const dir=mkdtempSync(join(tmpdir(),'kit-')),to=join(dir,'home')
  try {
    const out=JSON.parse(py('space','pocket-court',to,'--add','mk-loveseat','--resident','小橘:orangecat')),lib=JSON.parse(readFileSync(to+'/public/catalogue.json')),plan=JSON.parse(readFileSync(to+'/plans/studio.json'))
    assert.ok(out.mb<30)
    // The one who lives there is in the folder, the others stay on the web
    const kinds=JSON.parse(readFileSync(to+'/public/people/kinds.json'))
    assert.deepEqual(JSON.parse(readFileSync(to+'/plans/houses.json')).residents,[{name:'小橘',kind:'orangecat',colours:{}}])
    for (const l of kinds.orangecat.levels) assert.ok(existsSync(to+'/public/people/'+l.file))
    assert.match(kinds.husky.levels[0].file,/^https:/)
    assert.match(kinds.husky.moves,/^https:.*moves\.bin$/)
    for (const i of plan.items) assert.ok(lib.items.some(a=>a.id===i.asset))
    for (const a of lib.items) for (const k of ['glb','glb_small','glb_soft','thumb']) if (a[k] && !a[k].startsWith('https:')) assert.ok(statSync(to+'/public/'+a[k]).size>0,a[k])
    assert.ok(lib.items.some(a=>a.id==='mk-loveseat'))
    // One file holds what the house needs at once, exactly as the single files are
    const pack=readFileSync(to+'/pack.bin'),n=pack.readUInt32LE(0),{files:list,also}=JSON.parse(pack.subarray(4,4+n))
    for (const [p,[from,size]] of Object.entries(list)) assert.ok(pack.subarray(4+n+from,4+n+from+size).equals(readFileSync(to+'/'+p)),p)
    for (const i of plan.items) {const a=lib.items.find(a=>a.id===i.asset);assert.ok(list['public/'+(a.glb_soft??a.glb_small??a.glb)],a.id)}
    assert.ok(list['plans/studio.json'] && list['public/catalogue.json'])
    // The same once more as a script, for a page that may fetch nothing
    assert.ok(Buffer.from(readFileSync(to+'/pack.js','utf8').match(/^dollhousePack\("pack","(.*)"\)$/m)[1],'base64').equals(pack))
    for (const name of new Set(Object.values(also))) assert.ok(existsSync(to+'/'+name+'.js'),name)
    // After an update no browser may put an old style sheet or script beside the new ones
    const page=readFileSync(to+'/index.html','utf8'),v=page.match(/data-pack="(\w{10})"/)[1],map=JSON.parse(page.match(/importmap">(.*?)<\/script>/s)[1]).imports
    for (const [,f] of page.matchAll(/(?:src|href)="(\.\/[^"]+\.(?:js|css|bin)[^"]*)"/g)) assert.ok(f.endsWith('?v='+v),f)
    for (const f of ['./life.js','./view/materials.js','./vendor/three.core.js','three']) assert.ok(map[f]?.endsWith('?v='+v),f)
    assert.match(readFileSync(to+'/CREDITS.txt','utf8'),/^Non-commercial/)
    assert.throws(()=>py('space','loft',to),/not empty|Command failed/)
  } finally {rmSync(dir,{recursive:true})}
})
test('furniture is found by words, place and licence',()=>{
  const all=py('find','sofa','--does','rest','--free').trim().split('\n').map(l=>JSON.parse(l))
  assert.ok(all.length && all.every(a=>a.licence==='CC0' && a.does.includes('rest')))
})
test('no script of the page needs a browser that imports JSON',()=>{
  for (const p of read('kit/engine.json').files) if (/\.m?js$/.test(p) && !p.includes('/vendor/')) assert.doesNotMatch(readFileSync(root+p,'utf8'),/\b(with|assert)\s*\{\s*type\s*:/,p)
})
