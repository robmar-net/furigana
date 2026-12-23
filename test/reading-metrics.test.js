import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {score,newMisses,measure,difference} from './reading-metrics.js'
import {commonCases} from './fixtures/common-holdout.js'

const marks=[[0,0,1,'雨',['あめ'],'sound'],[0,1,2,'雲',['くも'],'place']]
const ranges=[{line:0,start:0,end:1,reading:'あめ'},{line:0,start:1,end:2,reading:'うん'}]
const pending=(start,end,...reasons)=>({line:0,start,end,action:'pending',source:'baseline',reasons})
const run=(spans,items)=>score('a',marks,{job:{text:['雨雲']},ranges:spans,items})

test('ルビの欠落や別の箇所の警告を見逃しとして数える',()=>{
 const r=run([],[pending(0,1),{action:'pending',line:0,source:'warning'}])
 assert.deepEqual(r.missed,['a/0:1-2'])
 assert.equal(r.flagged.length,1)
 assert.equal(r.pending,2)
 const together=run(ranges,[pending(0,2,'number')])
 assert.equal(together.pending,1)
 assert.equal(together.flagged.length,1)
 assert.equal(together.correct,1)
 assert.equal(together.sound,0)
 assert.equal(together.other,1)
})

test('地名と文脈は正しい読みでも必要な確認として残し、sound への誤警告は理由によらず sound に数える',()=>{
 const fixed=[ranges[0],{...ranges[1],reading:'くも'}]
 for(const soundReason of [[],['number'],['unknown']]){
   const r=run(fixed,[pending(0,1,...soundReason),pending(1,2,'context')])
   assert.equal(r.sound,1)
   assert.equal(r.legitimate,1)
   assert.equal(r.other,0)
 }
 assert.deepEqual(newMisses({missed:['a','b']},{missed:['c']}),['c'])
})

test('空の返信は校正結果を変えない',async()=>{
 const missing=()=>({spans:[],warnings:[],guards:[]})
 const noAI=await measure(missing,false)
 assert.equal(noAI.missed.length,31)
 assert.deepEqual(await measure(missing,true),noAI)
})

test('別標本の原稿、読みと位置を測定前の状態に固定する',()=>{
 const bytes=readFileSync(new URL('./fixtures/common-holdout.js',import.meta.url))
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'48f20806e8050e1c27daa9f61e8125aa2c0a7a96c2afeac09d8f9130e577536e')
 assert.equal(new Set(commonCases.map(([id])=>id)).size,20)
 for(const [,raw,labels] of commonCases)for(const [,start,end,word] of labels){
   assert.equal(Array.from(raw).slice(start,end).join(''),word)
 }
})

test('一つの判断が二つの正解にかかる場合と既存の確認理由の追加を区別する',()=>{
 const fixed=[ranges[0],{...ranges[1],reading:'くも'}]
 const after=run(fixed,[pending(0,2,'context')])
 const extra=difference(run(fixed,[]),after)
 assert.equal(extra.added.length,1)
 assert.equal(extra.correctPrompted.length,2)
 assert.deepEqual(difference(run(fixed,[pending(0,2)]),after).added,[])
})
