import assert from 'node:assert/strict'
import {analyze} from '../src/analyze.js'
import {review} from '../src/review.js'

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
 const text=prefix?[sentence.slice(0,prefix),sentence.slice(prefix)]:[sentence],locked=prefix?[0]:[]
 const job={text,locked,...await analyze(text,locked)}
 const line=text.length-1,chars=Array.from(text[line])
 const start=Array.from(text[line].slice(0,text[line].indexOf(word))).length,end=start+Array.from(word).length
 let current='',pos=start
 for(const t of job.spans){
   if(t.line!==line||t.end<=start||t.start>=end)continue
   assert(t.start>=pos&&t.end<=end,sentence)
   current+=chars.slice(pos,t.start).join('')+t.reading
   pos=t.end
 }
 current+=chars.slice(pos,end).join('')
 const visible=review(job,[]).some(x=>x.line===line&&x.start<=start&&x.end>=end)
 if(current===expected)correct++
 else if(!visible)missed++
 console.log(sentence,expected,old,current, current===old?'＝':'Δ',current===expected?'一致':visible?'要確認':'見逃し')
}
console.log('一致',correct,'/',cases.length,'・要確認',cases.length-correct-missed,'・見逃し',missed)
assert.equal(missed,0)

// 単一ファイル版の独立標本。旧版の九例とは分けて集計する。
const {measure,newMisses}=await import('./reading-metrics.js')
const {analyzeLocal,confirmVowels}=await import('../src/local/reading-evidence.js')
const {readyAnalyzers}=await import('../src/analyze.js')
const engine=await readyAnalyzers()
const variants={
 baseline:analyze,
 names:(text,locked)=>analyzeLocal(text,locked,engine),
 vowels:(text,locked)=>({...confirmVowels(analyzeLocal(text,locked,engine)),places:[]}),
 combined:(text,locked)=>confirmVowels(analyzeLocal(text,locked,engine))
}
const measurements={}
for(const condition of ['offline','empty']){
 const results=measurements[condition]={}
 for(const [name,run] of Object.entries(variants)){
   const result=results[name]=await measure(run,condition==='empty')
   const {byCase,...totals}=result
   console.log(condition,name,JSON.stringify(totals))
 }
 for(const [before,after] of [['baseline','vowels'],['names','combined']]){
   const prev=results[before],next=results[after]
   const changes=Object.keys(prev.byCase).filter(id=>JSON.stringify(prev.byCase[id])!==JSON.stringify(next.byCase[id]))
   console.log(before,after,changes.join(','))
   assert(prev.flagged.length>0&&prev.sound>next.sound)
   assert.deepEqual(newMisses(prev,next),[])
   assert.equal(next.output,prev.output)
 }
}
assert.deepEqual(measurements.empty,measurements.offline)
if(process.env.FURIGANA_METRICS==='1')console.log(JSON.stringify(measurements))
