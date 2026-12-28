import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
// What people really say in handbook/practice.md has to find its answer
const talks={start:'幫我弄一個家',whatever:'隨便',bake:'這個烘焙是要按嗎？',ugly:'我覺得好醜',walkway:'我還要再放一張沙發！','two-wishes':'一人要書房，一人要大客廳',real:'這面牆拆掉好了',moved:'你把我放的椅子移走了',unfinished:'做完了嗎'}
test('the talks of the practice are answered',()=>{
  const code='import sys,json;sys.path[:0]=["."];from server.tools import answer_person as a;print(json.dumps([(a(q)[0].get("answers") or [{}])[0].get("id") for q in json.loads(sys.argv[1])]))'
  const got=JSON.parse(execFileSync('python3',['-B','-c',code,JSON.stringify(Object.values(talks))],{cwd:new URL('../../',import.meta.url)}))
  assert.deepEqual(got,Object.keys(talks))
})
