import assert from 'node:assert/strict'
import test from 'node:test'
import {score,newMisses} from './reading-metrics.js'

const marks=[[0,0,1,'雨',['あめ'],'sound'],[0,1,2,'雲',['くも'],'place']]
const ranges=[{line:0,start:0,end:1,reading:'あめ'},{line:0,start:1,end:2,reading:'うん'}]
const pending=(start,end,reason='unconfirmed')=>({line:0,start,end,action:'pending',source:'baseline',reasons:[reason]})
const run=(spans,items)=>score('a',marks,{job:{text:['雨雲']},ranges:spans,items})

test('ルビの欠落や別の箇所の警告を見逃しとして数える',()=>{
 const r=run([],[pending(0,1),{action:'pending',line:0,source:'warning'}])
 assert.deepEqual(r.missed,['a/0:1-2'])
 assert.equal(r.flagged.length,1)
 assert.equal(r.pending,2)
 const together=run(ranges,[pending(0,2)])
 assert.equal(together.pending,1)
 assert.equal(together.flagged.length,1)
 assert.equal(together.correct,1)
 assert.equal(together.sound,0)
})
test('地名と文脈は正しい読みでも必要な確認として残す',()=>{
 const fixed=[ranges[0],{...ranges[1],reading:'くも'}]
 for(const reason of ['context','place']){
   const r=run(fixed,[pending(0,1),pending(1,2,reason)])
   assert.equal(r.sound,1)
   assert.equal(r.legitimate,1)
 }
 assert.deepEqual(newMisses({missed:['a','b']},{missed:['c']}),['c'])
})

test('空の返信は校正結果を変えない',async()=>{
 const {measure}=await import('./reading-metrics.js')
 const missing=()=>({spans:[],warnings:[],guards:[]})
 const noAI=await measure(missing,false)
 assert.equal(noAI.missed.length,31)
 assert.deepEqual(await measure(missing,true),noAI)
})
