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
 const {items,skipped}=review(job,rows)
 assert.deepEqual(skipped,[])
 assert.deepEqual(items.map(x=>x.flag),[true,false,false])
 assert(items.every(x=>x.action==='pending'))
 for(const action of ['use','omit','keep','custom:しごとで']){
   const chosen=review(job,rows,[action,'use','use']).items
   assert.deepEqual(chosen.map(x=>x.action),[action,'use','use'])
 }
 const omitted=review(job,[[2,2,'仕事で','?']]).items
 assert.equal(omitted[0].flag,true)
 assert(omitted[0].reasons.includes('omission'))
 assert.equal(omitted[0].action,'pending')
 assert.deepEqual(review(job,[],['keep']).items.map(x=>x.action),['keep'])
})

test('正規化と昇順ソート、無変更のサイレント除外、省略済み漢字の before 表現を保つ',()=>{
 const single=makeJob(['仕事'],[{line:0,start:0,end:2,word:'仕事',reading:'しごと'}],[[1,1]])
 const norm=review(single,[[1,1,' 仕事 ',' オシゴト ']])
 assert.deepEqual(norm.skipped,[])
 assert.equal(norm.items.length,1)
 assert.deepEqual(norm.items[0].row,[1,1,'仕事','おしごと'])

 const reordered=review(job,[rows[1],rows[0]])
 assert.deepEqual(reordered.skipped,[])
 assert.deepEqual(reordered.items.filter(x=>x.source==='ai').map(x=>x.row),[rows[0],rows[1]])

 const noop=review(single,[[1,1,'仕事','しごと'],[1,1,'仕事','つとめ']])
 assert.deepEqual(noop.skipped,[])
 assert.equal(noop.items.length,1)
 assert.deepEqual(noop.items[0].row,[1,1,'仕事','つとめ'])

 // 手動省略した漢字（reading: '-'）の before には元の漢字ではなく '-' を使い、数字 span だけ表記を残す。
 const omittedKanji=makeJob(['日本橋'],[{line:0,start:0,end:3,word:'日本橋',reading:'-'}])
 const kanjiRes=review(omittedKanji,[[1,1,'日本橋','にっぽんばし']])
 assert.deepEqual(kanjiRes.skipped,[])
 assert.equal(kanjiRes.items[0].before,'-')
 assert.equal(review(job,[[5,6,'12人','じゅうににん']]).items[0].before,'12ひと')
})

test('不正な提案だけを理由別にスキップし、有効な行は受け入れる',()=>{
 for(const [bad,reason] of [
   ['not-array','format'],
   [[1,1,'朝'],'format'],
   [[1,1,123,'あさ'],'format'],
   [[0,1,'朝','あ'],'range'],
   [[6,7,'人','ひと'],'range'],
   [[4,5,'行った。12','え'],'range'],
   [[1,2,'朝','あ'],'range'],
   [[2,3,'仕事で','あ'],'range'],
   [[2,2,'仕事で駅','しごどでえき'],'range'],
   [[2,2,'物事','もの'],'surface'],
   [[1,2,'朝、仕事','あ'],'surface'],
   [[5,5,'12','すう'],'surface'],
   [[2,2,'仕事','<b>'],'reading'],
   [[2,2,'仕事','しごヶ'],'reading'],
   [[2,2,'仕事で','しごと'],'ending'],
   [[4,4,'行った','おこな'],'ending']
 ])assert.deepEqual(review(job,[bad]).skipped,[{row:1,reason}],JSON.stringify(bad))

 const mixed=[
   [4,4,'行った','いった'],
   [1,1,'朝'],
   [0,1,'朝','あ'],
   [2,2,'物事','もの'],
   [2,2,'仕事','<b>'],
   [2,2,'仕事で','しごと'],
   [2,2,'仕事で','しごどで'],
   [2,2,'仕事で','しごどで']
 ]
 const {items,skipped}=review(job,mixed)
 assert.deepEqual(items.filter(x=>x.source==='ai').map(x=>x.row),[[2,2,'仕事で','しごどで'],[4,4,'行った','いった']])
 assert.deepEqual(skipped,[
   {row:2,reason:'format'},
   {row:3,reason:'range'},
   {row:4,reason:'surface'},
   {row:5,reason:'reading'},
   {row:6,reason:'ending'},
   {row:8,reason:'overlap'}
 ])
 assert.throws(()=>review(job,null),e=>e.reason==='row')
 assert.throws(()=>review(job,Array.from({length:1001},()=>[])),e=>e.reason==='row')
})

test('不正な選択肢を例外で拒否し、歴史的仮名遣いの custom 入力は許容する',()=>{
 assert.throws(()=>review(job,rows,null))
 assert.throws(()=>review(job,rows,['keep']))
 assert.throws(()=>review(job,rows,['keep','keep','keep','keep']))
 for(const invalid of ['pending','custom:','custom:しごと','custom:仕事で','custom:あ'.padEnd(60,'あ')+'で',null])
   assert.throws(()=>review(job,rows,[invalid,'keep','keep']))
 assert.throws(()=>review(job,[[2,2,'仕事','?']],['use','keep']))
 const warned={...job,warnings:[{line:0,kind:'baseline'}]}
 assert.throws(()=>review(warned,[],['keep','keep']))
 // tail が空なら語尾の文字が異なっても歴史的仮名遣いの手入力を許可する。
 const classic=makeJob(['<ruby>前<rt>まえ</rt></ruby>','思ふ'],[{line:1,start:0,end:2,word:'思ふ',reading:'おもふ'}],[],[],[0])
 assert.equal(review(classic,[],['custom:おもう']).items[0].action,'custom:おもう')
})

test('辞書が支持する区間の一部、結合案、読み不明の原文を優先する',()=>{
 const sample=makeJob(
   ['仕事で駅に行った。𠮷雨雪'],
   [[0,2,'仕事','しごと'],[3,4,'駅','えき'],[5,7,'行っ','いっ'],[9,10,'𠮷','?'],[10,11,'雨','あめ'],[11,12,'雪','ゆき']].map(([start,end,word,reading])=>({line:0,start,end,word,reading})),
   [[1,1],[2,2],[5,6]]
 )
 const proposed=[[1,2,'仕事で駅','しごどでえき'],[3,3,'行った','おこなった'],[4,4,'𠮷','よし'],[6,6,'雪','せつ']]
 const flags=[true,false,true,true]
 assert.deepEqual(review(sample,proposed).items.map(x=>x.flag),flags)
 for(const choice of ['keep','use','omit']){
   const {items}=review(sample,proposed,[choice,'keep',choice,'keep'])
   assert.deepEqual(items.map(x=>x.flag),flags)
   assert.deepEqual(items.map(x=>x.action),[choice,'keep',choice,'keep'])
 }
})

test('空の返信でも助数詞、未知語、文脈境界、解析失敗を無視できない',()=>{
 const sample={...job,warnings:[{line:1,kind:'baseline'}]}
 const {items,skipped}=review(sample,[])
 assert.deepEqual(skipped,[])
 assert.deepEqual(items.map(i=>i.kind||i.row[2]),['12人','baseline'])
 assert.deepEqual(items[0].reasons,['number'])
 assert.throws(()=>review(sample,[],[]))
 assert.throws(()=>review(sample,[],['keep','keep']))
 const resolved=review(sample,[],['custom:じゅうににん','ack']).items
 assert.deepEqual(resolved.map(x=>x.action),['custom:じゅうににん','ack'])
 const missing=review(job,[[2,2,'仕事','?']]).items[0]
 assert(missing.reasons.includes('omission'))
 assert.equal(missing.action,'pending')
 assert.throws(()=>review(job,[missing.row],['use','keep']))
 const extra=makeJob(
   ['前','駅。𠮷'],
   [{line:1,start:0,end:1,word:'駅',reading:'えき'},{line:1,start:2,end:3,word:'𠮷',reading:'?'}],
   [],[],[0]
 )
 assert.deepEqual(review(extra,[]).items.map(i=>[i.row[2],i.reasons]),[['駅',['context']],['𠮷',['unknown']]])
})

test('AI 提案で IVS・〆・NFD 仮名を受け入れ、NFC と同値の NFD 提案はサイレントに除外する',()=>{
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
 const input=[
   [1,1,'葛\u{E0100}飾','かつしか'],
   [2,2,'〆切','しめぎり'],
   [3,3,'食へ\u3099る','たべる'],
   [4,5,'仕事て\u3099駅','しごどでえき']
 ]
 const {items,skipped}=review(sample,input)
 assert.deepEqual(skipped,[])
 assert.equal(items.length,4)
 assert.equal(items[0].row[2],'葛\u{E0100}飾')
 assert.equal(items[1].row[2],'〆切')
 assert.equal(items[2].tail,'べる')
 assert.equal(items[2].before,'しょくべる')
 assert.equal(items[3].before,'しごとでえき')
 assert.equal(review(sample,input,['use','use','custom:たべる','use']).items[2].action,'custom:たべる')

 // 送り仮名や中間の NFD が読みの NFC と同値なら変更なしとして静かに省き、ゖ は reading としてスキップする。
 const sameTail=makeJob(
   ['食へ\u3099る'],
   [{line:0,start:0,end:1,word:'食',reading:'た'}]
 )
 assert.deepEqual(review(sameTail,[[1,1,'食へ\u3099る','たべる']]),{items:[],skipped:[]})
 assert.deepEqual(review(sample,[[4,5,'仕事て\u3099駅','しごとでえき']]),{items:[],skipped:[]})
 assert.deepEqual(review(sample,[[2,2,'〆切','しめきゖ']]),{items:[],skipped:[{row:1,reason:'reading'}]})
})

test('保護された前行の末尾に補助面の文字が境界をまたいでも単独サロゲートを出さない',()=>{
 const prefix='あ'.repeat(10)+'𠮷'+'あ'.repeat(27)
 const {items}=review({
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
