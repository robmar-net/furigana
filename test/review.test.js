import test from 'node:test'
import assert from 'node:assert/strict'
import {createJob} from '../src/job.js'
import {review,approve,reopen,readings} from '../src/review.js'
const job=await createJob({title:'冬',site:'hatena',url:'https://example.org/entry/a',text:['朝、仕事で駅に行った。','12人']},{
 spans:[[0,0,1,'朝','あさ'],[0,2,4,'仕事','しごと'],[0,5,6,'駅','えき'],[0,7,9,'行っ','おこなっ'],[1,0,2,'12','-'],[1,2,3,'人','ひと']].map(([line,start,end,word,reading])=>({line,start,end,word,reading})),
 guards:[[2,2]],warnings:[],analyzers:['test']})
const rows=[[2,2,'仕事で','しごどで'],[4,4,'行った','いった'],[5,6,'12人','じゅうににん']]
test('送り仮名を含む候補を非表示にして保存し、再度開く',()=>{
 const r=review(job,rows)
 assert(r[0].flag)
 for(const action of ['use','omit','keep']){
   const a=approve(job,rows,[action,'use','use'])
   const b=JSON.parse(JSON.stringify(a))
   assert.equal(reopen(job,b)[0].action,action)
   assert.deepEqual(readings(job,a),readings(job,b))
   const map=readings(job,b)
   assert.equal(map[0].find(x=>x[0]===2)?.[2],{omit:undefined,keep:'しごと',use:'しごどで'}[action])
   assert.deepEqual(map[1],[[0,3,'じゅうににん']])
   assert.throws(()=>reopen(job,{...a,edits:[]}))
 }
 assert.doesNotThrow(()=>review(job,[[2,2,'仕事で','?']]))
 assert.equal(readings(job,approve(job,[],[]))[0].length,4)
 assert.throws(()=>reopen(job,[job.code,job.end,[]]))
})
test('一行でも不正なら全体を拒否する',()=>{
 for(const bad of [[0,1,'朝','あ'],[2,2,'物事','もの'],[2,2,'仕事で','しごと'],[2,2,'仕事','しごと'],[1,2,'朝、仕事','あ'],[2,2,'仕事','<b>'],[2,3,'仕事で','あ'],[1,2,'朝','あ'],[4,5,'行った。12','え'],[6,7,'人','ひと'],[5,5,'12','すう']])assert.throws(()=>review(job,[bad]))
 assert.throws(()=>review(job,[rows[0],rows[0]]))
 assert.throws(()=>review(job,[rows[1],rows[0]]))
 assert.throws(()=>approve(job,rows,['keep']))
})
