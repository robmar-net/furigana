import assert from 'node:assert/strict'
import {parseSource} from '../src/local/source.js'
import {Session} from '../src/local/session.js'
import {analyze} from './node-analyze.js'
import {measure} from './reading-metrics.js'
import {commonCases} from './fixtures/common-holdout.js'

// 文、対象、期待する読み、e7f142c の実測値、手動ルビで保護された文頭の長さ。
const cases=[
 ['一人で歩いた。','一人','ひとり','いちにん'],
 ['四月一日','四月一日','しがつついたち','しがついちにち'],
 ['四月八日','四月八日','しがつようか','しがつはちにち'],
 ['本を一冊買った。','一冊','いっさつ','いちさつ'],
 ['𠮷野家','𠮷','よし','?'],
 ['東京の日本橋。','日本橋','にほんばし','にほんばし',2],
 ['大阪の日本橋。','日本橋','にっぽんばし','にほんばし',2],
 ['学校に行った。','行った','いった','いった'],
 ['調査を行った。','行った','おこなった','おこなった']
]
let correct=0,missed=0
console.log('文 / 期待値 / 旧版 / 現在 / 空の回答での判定')
for(const [sentence,word,expected,old,prefix=0] of cases){
 const raw=prefix?'<ruby>'+sentence.slice(0,prefix)+'<rt>あ</rt></ruby>'+sentence.slice(prefix):sentence
 const doc=parseSource(raw)
 const analysis=await analyze(doc.text,doc.locked)
 const session=new Session(doc,analysis)
 const line=doc.text.length-1,chars=Array.from(doc.text[line])
 const start=Array.from(doc.text[line].slice(0,doc.text[line].indexOf(word))).length,end=start+Array.from(word).length
 let current='',pos=start
 for(const t of analysis.spans){
   if(t.line!==line||t.end<=start||t.start>=end)continue
   assert(t.start>=pos&&t.end<=end,sentence)
   current+=chars.slice(pos,t.start).join('')+t.reading
   pos=t.end
 }
 current+=chars.slice(pos,end).join('')
 const visible=session.items.some(x=>x.source!=='warning'&&x.line===line&&x.start<=start&&x.end>=end)
 if(current===expected)correct++
 else if(!visible)missed++
 console.log(sentence,expected,old,current,current===old?'＝':'Δ',current===expected?'一致':visible?'要確認':'見逃し')
}
console.log('一致',correct,'/',cases.length,'・要確認',cases.length-correct-missed,'・見逃し',missed)
assert.equal(missed,0)

// 単一辞書（IPADIC）の独立標本。旧版の九例とは分けて集計する。
const holdoutOffline=await measure(analyze,false)
const holdoutEmpty=await measure(analyze,true)
assert.deepEqual(holdoutEmpty,holdoutOffline)
const {byCase:holdoutByCase,...holdoutTotals}=holdoutOffline
console.log('holdout',JSON.stringify(holdoutTotals))
assert.equal(holdoutOffline.sound,0)
assert.equal(holdoutOffline.other,0)
assert.equal(holdoutOffline.legitimate,3)
assert.equal(holdoutOffline.flagged.length,3)
assert.deepEqual(holdoutOffline.missed,['town/0:3-5'])

// 同形異音語・一般語の独立標本。
const commonOffline=await measure(analyze,false,commonCases)
const commonEmpty=await measure(analyze,true,commonCases)
assert.deepEqual(commonEmpty,commonOffline)
console.log('common','total',commonOffline.total,'correct',commonOffline.correct,'flagged',commonOffline.flagged.length,'missed',commonOffline.missed.length,'pending',commonOffline.pending)
assert.equal(commonOffline.pending,0)
if(process.env.FURIGANA_METRICS==='1')console.log(JSON.stringify({holdout:holdoutByCase,common:commonOffline.byCase}))
