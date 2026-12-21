import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {parseSource} from '../src/local/source.js'
import {Session} from '../src/local/session.js'
import {request} from '../src/local/exchange.js'
import {sourceFile} from '../src/local/import.js'
import {readReview,saveReview,reviewLimit,needsAnalysis,isReview} from '../src/local/recovery.js'

const version='v0.3.0',empty={spans:[],guards:[],warnings:[],analyzers:[]}
const raw='日本橋駅。雨'
const analysis={
 spans:[['日本橋',0,3,'にほんばし'],['駅',3,4,'えき'],['雨',5,6,'あめ']].map(([word,start,end,reading])=>({line:0,word,start,end,reading})),
 guards:[[1,2]],warnings:[{line:0,kind:'baseline'}],places:[{index:0,readings:['にほんばし','にっぽんばし']}]
}
const create=()=>new Session(parseSource(raw),analysis)
const save=s=>saveReview(s,version)
async function roundtrip(s,engine=empty){
 const text=await save(s)
 assert(isReview(text))
 const file=readReview(text,version)
 assert.equal(file.doc.raw,s.doc.raw)
 assert.equal(file.doc.mode,s.doc.mode)
 assert.equal(file.operation,s.operation)
 const next=await file.restore(engine)
 assert.notEqual(s,next)
 assert.deepEqual(next.snapshot(),s.snapshot())
 assert.deepEqual(next.batchable,s.batchable)
 assert.equal(await save(next),text)
 return next
}
test('結合、個別の確定、一括、警告、空回答と再依頼の順序を復元する',async()=>{
 const s=create()
 const ask=rows=>s.proposals(s.snapshot().job,rows)
 ask([])
 ask([[1,2,'日本橋駅','にっぽんばしえき'],[3,3,'雨','あま']])
 const pending=await roundtrip(s,analysis)
 assert.throws(()=>pending.output())
 assert.equal(pending.batchable.length,1)
 s.batch()
 s.choose(s.items[0],'keep')
 s.choose(s.items.find(i=>i.source==='warning'),'ack')
 ask([[1,1,'日本橋','にっぽんばし']])
 s.choose(s.items[0],'use')
 s.edit(s.ranges[1],null)
 assert.equal(s.history.length,8)
 const next=await roundtrip(s,analysis)
 assert.equal(next.output(),s.output())
 assert.deepEqual(await request(next,'ja'),await request(s,'ja'))
 assert.doesNotMatch((await request(next,'en')).text,/private-review|"choose"/)
})
test('手動ルビを残し、自動ルビだけの原稿や編集のみの作業を辞書なしで再開する',async()=>{
 const owned='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
 for(const action of ['add','edit']){
   const doc=parseSource('<ruby>町<rt>まち</rt></ruby>'+owned)
   assert(!needsAnalysis(doc,action))
   const s=new Session(doc,empty,action)
   s.edit(s.ranges[0],'うまや')
   assert.equal((await roundtrip(s)).output(),s.output())
 }
 const doc=parseSource('\uFEFF駅\r\n雨\r風\n','notation')
 assert(!needsAnalysis(doc,'edit'))
 assert(needsAnalysis(doc,'add'))
 const s=new Session(doc,empty,'edit')
 s.edit({line:0,start:1,end:2,word:'駅'},'えき')
 assert.equal((await roundtrip(s)).output(),s.output())
})
test('原稿が上限ちょうどでも、保存ファイル用の上限で開く',async()=>{
 const doc=parseSource('<!--'+'"'.repeat(3999990)+'-->駅','passage')
 assert.equal(Buffer.byteLength(doc.raw),4000000)
 const text=await save(new Session(doc,empty,'edit'))
 const file=new Blob([text])
 assert(file.size>4000000)
 await assert.rejects(sourceFile(file))
 assert.equal(readReview(await sourceFile(file,reviewLimit),version).doc.raw,doc.raw)
 const padded=text.padEnd(reviewLimit-(Buffer.byteLength(text)-text.length))
 assert.equal(readReview(padded,version).doc.raw,doc.raw)
 assert.throws(()=>readReview(padded+' ',version),/size/)
 await assert.rejects(sourceFile(new Blob([new Uint8Array([0xff])]),reviewLimit))
})
test('壊れたデータ、異なる版、過剰な操作、分析の変化を拒む',async()=>{
 const s=create(),text=await save(s),file=JSON.parse(text)
 for(const input of ['{}',raw,'[]',text.slice(0,-2),JSON.stringify(file.slice(1)),JSON.stringify([...file,0]),text.replace(version,'v0.2.1')])
   assert.throws(()=>readReview(input,version))
 await assert.rejects(readReview(text.replace('雨','雲'),version).restore(analysis))
 await assert.rejects(readReview(text,version).restore({...analysis,places:[]}))
 const extra=Array(10001).fill(['reply',[]])
 s.history=extra
 await assert.rejects(save(s),/size/)
 file[5]=extra
 assert.throws(()=>readReview(JSON.stringify(file),version),/size/)
 s.history=Array(5500).fill(['reply',[]])
 await assert.rejects(save(s),/size/)
})
test('整合値を計算し直しても、実行できない操作は再生しない',async()=>{
 const s=create(),before=s.snapshot()
 const file=JSON.parse(await save(s)).slice(0,-1)
 const row=['reply',[[1,1,'日本橋','にっぽんばし']]]
 for(const records of [
   [['edit',0,0,1,'日','に']], [['edit',0,0,3,'日本橋','<script>']],
   [['edit',0,4,5,'。',null]], [['edit','0',0,3,'日本橋','よみ']],
   [['unknown']], [row,row], [['reply',[[1,1,'日本橋','?']]],['reply',[]]],
   [['choose',0,'stale','keep']], [['choose',0,{},'ack']]
 ]){
   file[5]=records
   const hash=createHash('sha256').update(JSON.stringify([file,before.identity])).digest('hex')
   await assert.rejects(async()=>readReview(JSON.stringify([...file,hash]),version).restore(analysis),e=>e.message!=='checksum')
 }
 const locked=new Session(parseSource('<code>秘密</code><ruby>駅<rt>えき</rt></ruby>'),empty,'edit')
 const tampered=JSON.parse(await save(locked))
 tampered[5]=[['edit',0,0,1,'駅','よみ']]
 await assert.rejects(readReview(JSON.stringify(tampered),version).restore(empty),e=>e.message!=='checksum')
 assert.deepEqual(s.snapshot(),before)
})
test('保存ファイルの連番も追跡対象から外す',()=>{
 for(const file of ['furigana-private-review.json','furigana-private-review (1).json','furigana-private-review 2.json']){
   assert.match(execFileSync('git',['check-ignore',file],{encoding:'utf8'}),/private-review/)
 }
})
