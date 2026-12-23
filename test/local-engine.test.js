import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeText} from '../src/analysis-core.js'
import {initialize} from '../src/local/engine.js'
import {loadAssets} from '../src/local/assets.js'
import {analyze} from './node-analyze.js'

test('解析の失敗を警告として記録し、保護行を除外して直後の先頭語を保護区間に含めない',()=>{
 const error=()=>{throw Error('failed')}
 const ok={tokenize:s=>Array.from(s).map(surface_form=>({surface_form,reading:surface_form==='駅'?'エキ':'マエ'}))}
 const value=analyzeText(['駅','駅前'],[0],{base:ok})
 assert.deepEqual(value.spans,[
   {start:0,end:1,word:'駅',reading:'えき',line:1},
   {start:1,end:2,word:'前',reading:'まえ',line:1}
 ])
 assert.deepEqual(value.guards,[[2,2]])
 assert.deepEqual(value.warnings,[])
 assert.deepEqual(value.analyzers,['@patdx/kuromoji@1.0.4','IPADIC/2.7.0-20070801'])
 for(const span of value.spans)assert.deepEqual(Object.keys(span),['start','end','word','reading','line'])

 const failed=analyzeText(['駅'],[],{base:{tokenize:error}})
 assert.deepEqual(failed.warnings,[{line:0,kind:'baseline'}])
 assert.deepEqual(failed.spans,[])
 assert.deepEqual(failed.guards,[])
})

test('漢字の直前に連続する数字トークンを 1 つにまとめ、数字と直後の語を保護区間から外す',()=>{
 const digitSplit=s=>Array.from(s).map(ch=>({
   surface_form:ch,
   reading:{'１':'イチ','２':'ニ','1':'イチ','2':'ニ','人':'ニン','駅':'エキ'}[ch]||'ノ'
 }))

 const full=analyzeText(['１２人'],[],{base:{tokenize:digitSplit}})
 assert.deepEqual(full.spans,[
   {start:0,end:2,word:'１２',reading:'-',line:0},
   {start:2,end:3,word:'人',reading:'にん',line:0}
 ])
 assert.deepEqual(full.guards,[])

 const ascii=analyzeText(['12人'],[],{base:{tokenize:digitSplit}})
 assert.deepEqual(ascii.spans,[
   {start:0,end:2,word:'12',reading:'-',line:0},
   {start:2,end:3,word:'人',reading:'にん',line:0}
 ])
 assert.deepEqual(ascii.guards,[])

 const none=analyzeText(['１２のみ'],[],{base:{tokenize:digitSplit}})
 assert.deepEqual(none.spans,[])
 assert.deepEqual(none.guards,[])

 // 漢字に隣接しない数字や空白を挟んだ数字は span にしない。
 const separated=analyzeText(['１ ２人','１２ 人','１２のみ駅'],[],{base:{tokenize:digitSplit}})
 assert.deepEqual(separated.spans,[
   {start:2,end:3,word:'２',reading:'-',line:0},
   {start:3,end:4,word:'人',reading:'にん',line:0},
   {start:3,end:4,word:'人',reading:'にん',line:1},
   {start:4,end:5,word:'駅',reading:'えき',line:2}
 ])
 assert.deepEqual(separated.guards,[[3,4]])
})

test('IPADIC だけで決定論的な guards を生成し、仕事・映画を保護して危険語を外す',async()=>{
 const safe=await analyze(['仕事','映画'])
 assert.deepEqual(safe.spans.map(s=>[s.word,s.reading]),[['仕事','しごと'],['映画','えいが']])
 assert.deepEqual(safe.guards,[[1,2]])
 assert.deepEqual(safe.warnings,[])
 assert.deepEqual(safe.analyzers,['@patdx/kuromoji@1.0.4','IPADIC/2.7.0-20070801'])
 for(const s of safe.spans)assert.equal('supported' in s,false)

 for(const risky of ['12人','１２人','四月一日','𠮷']){
   const r=await analyze([risky])
   assert(r.spans.length>0,risky)
   assert.deepEqual(r.guards,[],risky)
 }

 // 保護行の直後の先頭語だけ保護区間から外す。
 const afterLocked=await analyze(['東京','仕事と映画'],[0])
 assert.deepEqual(afterLocked.spans.map(s=>s.word),['仕事','映画'])
 assert.deepEqual(afterLocked.guards,[[2,2]])

 const input=['🙂𠮷野家で仕事で昨日駅へ行った。','三人と12人',' 仕事で仕事で','駅へ行った。','字のない abc']
 const result=await analyze(input)
 const guarded=new Set()
 for(const [a,b] of result.guards)for(let id=a;id<=b;id++)guarded.add(id)
 const line0=result.spans.filter(x=>x.line===0)
 const shigotoIndex=result.spans.findIndex(x=>x.line===0&&x.start===5&&x.end===7&&x.reading==='しごと')
 assert(shigotoIndex>=0)
 assert(guarded.has(shigotoIndex+1))
 const yoshiIndex=result.spans.findIndex(x=>x.line===0&&x.start===1&&x.reading==='?')
 assert(yoshiIndex>=0)
 assert(!guarded.has(yoshiIndex+1))
 assert(line0.some(x=>x.start===2))
 assert(result.spans.filter(x=>x.line===1).some(x=>x.reading==='-'))
 for(const [i,w] of result.spans.entries()){
   assert.equal(Array.from(input[w.line]).slice(w.start,w.end).join(''),w.word)
   if(w.line===1)assert(!guarded.has(i+1))
 }
 assert.equal(result.spans.filter(x=>x.line===2&&x.word==='仕事').length,2)
 assert.equal(result.analyzers[1],'IPADIC/2.7.0-20070801')
 assert.deepEqual(await analyze(input),result)
})

test('initialize は ipadic のみを段階的に展開して入力文字列を解放し、不正な資産を拒む',async()=>{
 for(const bad of [null,{},{ipadic:null},{ipadic:{'base.dat.gz':123}}]){
   await assert.rejects(initialize(bad,()=>{}),/asset/)
 }
 const {payload}=await loadAssets()
 const assets={ipadic:Object.fromEntries(Object.entries(payload.ipadic).map(([k,b])=>[k,b.toString('base64')]))}
 const phases=[]
 const engine=await initialize(assets,p=>phases.push(p))
 assert.deepEqual(phases,['ipadic'])
 assert.deepEqual(Object.keys(engine),['base'])
 assert.deepEqual(Object.keys(assets.ipadic),[])
 assert.deepEqual(analyzeText(['仕事','映画'],[],engine),await analyze(['仕事','映画']))
})

test('worker は初期化・解析を処理し、解析エラー後も初期化済みエンジンを保持する',async()=>{
 const {payload}=await loadAssets()
 const ipadic=Object.fromEntries(Object.entries(payload.ipadic).map(([k,b])=>[k,b.toString('base64')]))
 const hadSelf=Object.hasOwn(globalThis,'self')
 const prevSelf=globalThis.self
 const hadPost=Object.hasOwn(globalThis,'postMessage')
 const prevPost=globalThis.postMessage
 const messages=[]
 const stubSelf={}
 globalThis.self=stubSelf
 globalThis.postMessage=msg=>messages.push(msg)
 try{
   await import('../src/local/worker.js')
   assert.equal(typeof stubSelf.onmessage,'function')

   await stubSelf.onmessage({data:{id:0,assets:{}}})
   assert.deepEqual(messages.splice(0),[{id:0,error:'load'}])

   await stubSelf.onmessage({data:{assets:{ipadic}}})
   assert.deepEqual(messages.splice(0),[{progress:'ipadic'},{ready:true}])

   await stubSelf.onmessage({data:{id:1,text:['映画'],locked:[]}})
   const first=messages.splice(0)
   assert.equal(first.length,1)
   assert.equal(first[0].id,1)
   assert.deepEqual(first[0].value,await analyze(['映画']))

   // 解析時エラーが出ても初期化済みの engine を壊さない。
   await stubSelf.onmessage({data:{id:2,text:null,locked:[]}})
   assert.deepEqual(messages.splice(0),[{id:2,error:'analysis'}])

   await stubSelf.onmessage({data:{id:3,text:['仕事'],locked:[]}})
   const after=messages.splice(0)
   assert.equal(after.length,1)
   assert.equal(after[0].id,3)
   assert.deepEqual(after[0].value,await analyze(['仕事']))
 }finally{
   if(hadSelf)globalThis.self=prevSelf
   else delete globalThis.self
   if(hadPost)globalThis.postMessage=prevPost
   else delete globalThis.postMessage
 }
})
