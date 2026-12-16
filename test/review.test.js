import test from 'node:test'
import assert from 'node:assert/strict'
import {createJob} from '../src/job.js'
import {review,approve,reopen,readings} from '../src/review.js'
const job=await createJob({title:'冬',site:'hatena',url:'https://example.org/entry/a',text:['朝、仕事で駅に行った。','12人']},{
 spans:[[0,0,1,'朝','あさ'],[0,2,4,'仕事','しごと'],[0,5,6,'駅','えき'],[0,7,9,'行っ','おこなっ'],[1,0,2,'12','-'],[1,2,3,'人','ひと']].map(([line,start,end,word,reading])=>({line,start,end,word,reading})),
 guards:[[1,1],[2,2],[3,3]],warnings:[],analyzers:['test']})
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
 assert.equal(readings(job,approve(job,[],['keep','keep']))[0].length,4)
 assert.throws(()=>reopen(job,[job.code,job.end,[]]))
})
test('一行でも不正なら全体を拒否する',()=>{
 for(const bad of [[0,1,'朝','あ'],[2,2,'物事','もの'],[2,2,'仕事で','しごと'],[2,2,'仕事','しごと'],[1,2,'朝、仕事','あ'],[2,2,'仕事','<b>'],[2,3,'仕事で','あ'],[1,2,'朝','あ'],[4,5,'行った。12','え'],[6,7,'人','ひと'],[5,5,'12','すう']])assert.throws(()=>review(job,[bad]))
 assert.throws(()=>review(job,[rows[0],rows[0]]))
 assert.throws(()=>review(job,[rows[1],rows[0]]))
 assert.throws(()=>approve(job,rows,['keep']))
})

test('辞書が支持する区間の一部、結合案、読み不明の原文を優先する',async()=>{
 const sample=await createJob({...job,text:['仕事で駅に行った。𠮷雨雪']},{
   spans:[[0,2,'仕事','しごと'],[3,4,'駅','えき'],[5,7,'行っ','いっ'],[9,10,'𠮷','?'],[10,11,'雨','あめ'],[11,12,'雪','ゆき']].map(([start,end,word,reading])=>({line:0,start,end,word,reading})),
   guards:[[1,1],[2,2],[5,6]],warnings:[],analyzers:[]})
 const rows=[[1,2,'仕事で駅','しごどでえき'],[3,3,'行った','おこなった'],[4,4,'𠮷','よし'],[6,6,'雪','せつ']]
 const flags=[true,false,true,true]
 assert.deepEqual(review(sample,rows).map(x=>x.flag),flags)
 for(const choice of ['keep','use','omit']){
   const file=approve(sample,rows,[choice,'keep',choice,'keep'])
   const items=reopen(sample,JSON.parse(JSON.stringify(file)))
   assert.deepEqual(items.map(x=>x.flag),flags)
   assert.deepEqual(items.map(x=>x.action),file.choices)
   const result=readings(sample,file)[0]
   assert.equal(result.find(x=>x[0]===0)?.[2],{keep:'しごと',use:'しごどでえき',omit:undefined}[choice])
   assert.equal(result.find(x=>x[0]===9)?.[2],choice==='use'?'よし':undefined)
 }
})

test('全提案の未選択を拒み、本人が入力した読みを復元する',()=>{
 assert(review(job,rows).every(x=>x.action==='pending'))
 assert.throws(()=>approve(job,rows))
 for(const invalid of ['pending','custom:','custom:しごと','custom:仕事で','custom:あ'.padEnd(60,'あ')+'で',null])
   assert.throws(()=>approve(job,rows,[invalid,'keep','keep']))
 const file=approve(job,rows,['custom:しごとで','omit','keep'])
 assert.equal(reopen(job,file)[0].action,'custom:しごとで')
 assert.deepEqual(readings(job,file)[0][1],[2,5,'しごとで'])
 assert.throws(()=>reopen(job,{...file,choices:['pending','omit','keep']}))
})
test('空の返信でも不一致、助数詞、解析失敗を無視できない',()=>{
 const sample={...job,warnings:[{line:0,kind:'comparison'},{line:1,kind:'baseline'}]}
 const items=review(sample,[])
 assert.deepEqual(items.map(i=>i.kind||i.row[2]),['行っ','12人','comparison','baseline'])
 assert.throws(()=>approve(sample,[],[]))
 assert.throws(()=>approve(sample,[],['keep','keep','ack','keep']))
 const result=approve(sample,[],['keep','custom:じゅうににん','ack','ack'])
 assert.deepEqual(readings(sample,result)[1],[[0,3,'じゅうににん']])
 const missing=review(job,[[2,2,'仕事','?']])[0]
 assert(missing.reasons.includes('omission'))
 assert.equal(missing.action,'pending')
 assert.throws(()=>approve(job,[missing.row],['use','keep','keep']))
})

test('v0.1.1 で保存した配信版の識別子と承認順を再現する',()=>{
 const saved={v:2,approved:true,job:'504bbf8066c83a6e0446caa888dc62319604f7c47cbb34fecbcb4b712ebc6839',
   article:'a8ebdf33452830a0fc97099e394cec0e943836ba49b38366d4e25c5a8cd17ad1',
   revision:'c771bc6b057db48915e2bc4233cca8a9c629bc16cd0dd3285caf1ab97f2a0d56',
   proposals:rows,choices:['keep','use','use'],edits:[rows[1],rows[2]]}
 assert.deepEqual(approve(job,rows,saved.choices),saved)
 assert.deepEqual(reopen(job,saved).map(x=>x.action),saved.choices)
 assert.deepEqual(readings(job,saved),[[[0,1,'あさ'],[2,4,'しごと'],[5,6,'えき'],[7,10,'いった']],[[0,3,'じゅうににん']]])
})
