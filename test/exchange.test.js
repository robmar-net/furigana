import test from 'node:test'
import assert from 'node:assert/strict'
import {createJob,verifyJob} from '../src/job.js'
import {request,parseReply} from '../src/exchange.js'
const p={site:'hatena',url:'https://example.org/entry/rain',title:'雨',text:['雨。']}
const base={spans:[{word:'雨',start:0,end:1,line:0,reading:'あめ'}],guards:[],warnings:[],analyzers:['test']}
test('言語を切り替えても本文と識別子は不変',async()=>{
 const j=await createJob(p,base)
 assert.equal((await verifyJob(j)).id,j.id)
 const en=request(j,'en'),ja=request(j,'ja')
 for(const x of [en,ja]){
   assert(x.text.includes(j.code)&&x.text.includes(j.end)&&x.text.includes('〈1|雨|あめ〉'))
   assert(!x.text.includes(p.url))
 }
 assert.match(ja.text,/本文ここまで/);assert.match(en.text,/End of article/)
 assert.match(ja.prompt,/添付/);assert.match(en.prompt,/attached/)
 assert.throws(()=>request(j,'pl'))
 await assert.rejects(verifyJob({...j,title:'別'}))
 await assert.rejects(createJob({...p,text:['〈1|字|あざ〉']},base))
})
test('応答の形式、識別子、サイズを検証する',async()=>{
 const j=await createJob(p,base)
 const s=JSON.stringify([j.code,j.end,[]])
 assert.deepEqual(parseReply(j,'```json\n'+s+'\n```'),[])
 assert.deepEqual(parseReply(j,s.padEnd(2000000)),[])
 for(const x of [s.padEnd(2000001),s+'補足',s.replace(j.end,'z'),s.replace(j.code,'F1-old'),'{','[]','{}'])assert.throws(()=>parseReply(j,x))
})
