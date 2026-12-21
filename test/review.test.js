import test from 'node:test'
import assert from 'node:assert/strict'
import {review} from '../src/review.js'

const makeJob=(text,spans,guards=[],warnings=[],locked=[])=>({text,locked,spans,guards,warnings})
const job=makeJob(
 ['朝、仕事で駅に行った。','12人'],
 [[0,0,1,'朝','あさ'],[0,2,4,'仕事','しごと'],[0,5,6,'駅','えき'],[0,7,9,'行っ','おこなっ'],[1,0,2,'12','-'],[1,2,3,'人','ひと']].map(([line,start,end,word,reading])=>({line,start,end,word,reading})),
 [[1,1],[2,2],[3,3]]
)
const rows=[[2,2,'仕事で','しごどで'],[4,4,'行った','いった'],[5,6,'12人','じゅうににん']]

test('保護語の提案に印を付け、選択肢と省略案を検証する',()=>{
 const items=review(job,rows)
 assert.deepEqual(items.map(x=>x.flag),[true,false,false])
 assert(items.every(x=>x.action==='pending'))
 for(const action of ['use','omit','keep','custom:しごとで']){
   const chosen=review(job,rows,[action,'use','use'])
   assert.deepEqual(chosen.map(x=>x.action),[action,'use','use'])
 }
 const omitted=review(job,[[2,2,'仕事で','?']])
 assert.equal(omitted[0].flag,true)
 assert(omitted[0].reasons.includes('omission'))
 assert.equal(omitted[0].action,'pending')
 assert.deepEqual(review(job,[],['keep','keep']).map(x=>x.action),['keep','keep'])
})

test('一行でも不正な提案や不正な選択肢があれば全体を拒否する',()=>{
 for(const bad of [[0,1,'朝','あ'],[2,2,'物事','もの'],[2,2,'仕事で','しごと'],[2,2,'仕事','しごと'],[1,2,'朝、仕事','あ'],[2,2,'仕事','<b>'],[2,3,'仕事で','あ'],[1,2,'朝','あ'],[4,5,'行った。12','え'],[6,7,'人','ひと'],[5,5,'12','すう']])assert.throws(()=>review(job,[bad]))
 assert.throws(()=>review(job,[rows[0],rows[0]]))
 assert.throws(()=>review(job,[rows[1],rows[0]]))
 assert.throws(()=>review(job,rows,null))
 assert.throws(()=>review(job,rows,['keep']))
 assert.throws(()=>review(job,rows,['keep','keep','keep','keep']))
 for(const invalid of ['pending','custom:','custom:しごと','custom:仕事で','custom:あ'.padEnd(60,'あ')+'で',null])
   assert.throws(()=>review(job,rows,[invalid,'keep','keep']))
 assert.throws(()=>review(job,[[2,2,'仕事','?']],['use','keep','keep']))
 const warned={...job,warnings:[{line:0,kind:'comparison'}]}
 assert.throws(()=>review(warned,[],['keep','keep','keep']))
})

test('辞書が支持する区間の一部、結合案、読み不明の原文を優先する',()=>{
 const sample=makeJob(
   ['仕事で駅に行った。𠮷雨雪'],
   [[0,2,'仕事','しごと'],[3,4,'駅','えき'],[5,7,'行っ','いっ'],[9,10,'𠮷','?'],[10,11,'雨','あめ'],[11,12,'雪','ゆき']].map(([start,end,word,reading])=>({line:0,start,end,word,reading})),
   [[1,1],[2,2],[5,6]]
 )
 const proposed=[[1,2,'仕事で駅','しごどでえき'],[3,3,'行った','おこなった'],[4,4,'𠮷','よし'],[6,6,'雪','せつ']]
 const flags=[true,false,true,true]
 assert.deepEqual(review(sample,proposed).map(x=>x.flag),flags)
 for(const choice of ['keep','use','omit']){
   const items=review(sample,proposed,[choice,'keep',choice,'keep'])
   assert.deepEqual(items.map(x=>x.flag),flags)
   assert.deepEqual(items.map(x=>x.action),[choice,'keep',choice,'keep'])
 }
})

test('空の返信でも不一致、助数詞、解析失敗を無視できない',()=>{
 const sample={...job,warnings:[{line:0,kind:'comparison'},{line:1,kind:'baseline'}]}
 const items=review(sample,[])
 assert.deepEqual(items.map(i=>i.kind||i.row[2]),['行っ','12人','comparison','baseline'])
 assert(items[0].reasons.includes('unconfirmed'))
 assert(items[1].reasons.includes('number'))
 assert.throws(()=>review(sample,[],[]))
 assert.throws(()=>review(sample,[],['keep','keep','ack','keep']))
 const resolved=review(sample,[],['keep','custom:じゅうににん','ack','ack'])
 assert.deepEqual(resolved.map(x=>x.action),['keep','custom:じゅうににん','ack','ack'])
 const missing=review(job,[[2,2,'仕事','?']])[0]
 assert(missing.reasons.includes('omission'))
 assert.equal(missing.action,'pending')
 assert.throws(()=>review(job,[missing.row],['use','keep','keep']))
})

test('AI 提案で IVS・〆・NFD 仮名を受け入れ、NFC と同値の NFD 提案は拒む',()=>{
 const sample=makeJob(
   ['葛\u{E0100}飾と〆切と食へ\u3099ると仕事て\u3099駅'],
   [
     {line:0,start:0,end:3,word:'葛\u{E0100}飾',reading:'くずかざり'},
     {line:0,start:4,end:6,word:'〆切',reading:'しめきり'},
     {line:0,start:7,end:8,word:'食',reading:'しょく'},
     {line:0,start:12,end:14,word:'仕事',reading:'しごと'},
     {line:0,start:16,end:17,word:'駅',reading:'えき'}
   ]
 )
 const rows=[
   [1,1,'葛\u{E0100}飾','かつしか'],
   [2,2,'〆切','しめぎり'],
   [3,3,'食へ\u3099る','たべる'],
   [4,5,'仕事て\u3099駅','しごどでえき']
 ]
 const items=review(sample,rows)
 assert.equal(items.length,4)
 assert.equal(items[0].row[2],'葛\u{E0100}飾')
 assert.equal(items[1].row[2],'〆切')
 assert.equal(items[2].tail,'べる')
 assert.equal(items[2].before,'しょくべる')
 assert.equal(items[3].before,'しごとでえき')
 assert.equal(review(sample,rows,['use','use','custom:たべる','use'])[2].action,'custom:たべる')

 // 送り仮名や中間の NFD が読みの NFC と同値なら変更なしとして拒否する。
 const sameTail=makeJob(
   ['食へ\u3099る'],
   [{line:0,start:0,end:1,word:'食',reading:'た'}]
 )
 assert.throws(()=>review(sameTail,[[1,1,'食へ\u3099る','たべる']]))
 assert.throws(()=>review(sample,[[4,5,'仕事て\u3099駅','しごとでえき']]))
 assert.throws(()=>review(sample,[[2,2,'〆切','しめきゖ']]))
})

test('保護された前行の末尾に補助面の文字が境界をまたいでも単独サロゲートを出さない',()=>{
 const prefix='あ'.repeat(10)+'𠮷'+'あ'.repeat(27)
 const items=review({
   text:[prefix,'駅'],
   locked:[0],
   spans:[{line:1,start:0,end:1,word:'駅',reading:'?'}],
   guards:[],
   warnings:[]
 },[])
 assert.equal(items.length,1)
 assert.equal(items[0].left,'𠮷'+'あ'.repeat(27))
 assert(!/[\uD800-\uDFFF]/.test(items[0].left.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g,'')))
})
