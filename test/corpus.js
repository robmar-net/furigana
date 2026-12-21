import assert from 'node:assert/strict'
import {parseSource} from '../src/local/source.js'
import {Session} from '../src/local/session.js'
import {analyzeLocal,confirmVowels} from '../src/local/reading-evidence.js'
import {analyze,readyAnalyzers} from './node-analyze.js'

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
const engine=await readyAnalyzers()
let correct=0,missed=0
console.log('文 / 期待値 / 旧版 / 現在 / 空の回答での判定')
for(const [sentence,word,expected,old,prefix=0] of cases){
 const raw=prefix?'<ruby>'+sentence.slice(0,prefix)+'<rt>あ</rt></ruby>'+sentence.slice(prefix):sentence
 const doc=parseSource(raw)
 const analysis=confirmVowels(analyzeLocal(doc.text,doc.locked,engine))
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
 console.log(sentence,expected,old,current, current===old?'＝':'Δ',current===expected?'一致':visible?'要確認':'見逃し')
}
console.log('一致',correct,'/',cases.length,'・要確認',cases.length-correct-missed,'・見逃し',missed)
assert.equal(missed,0)

// 単一ファイル版の独立標本。旧版の九例とは分けて集計する。
const {measure,newMisses}=await import('./reading-metrics.js')
const current=(text,locked)=>confirmVowels(analyzeLocal(text,locked,engine))
const variants={
 baseline:analyze,
 names:(text,locked)=>({...analyzeLocal(text,locked,engine),common:[]}),
 vowels:(text,locked)=>({...confirmVowels(analyzeLocal(text,locked,engine)),places:[],common:[]}),
 combined:(text,locked)=>({...current(text,locked),common:[]})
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

// 報告例・独立標本・既存標本を混ぜず、正解に増えた確認と全体の負担を別々に記録する。
const {difference}=await import('./reading-metrics.js')
const {commonCases}=await import('./fixtures/common-holdout.js')
const reported=[['reported','辛い唐辛子。\n仕事が辛い。\n人気のない夜道。\n人気のある歌手。',
 ['からい','つらい','ひとけ','にんき'].map((reading,i)=>{
   const start=i===1?3:0
   return [i,start,start+2,i<2?'辛い':'人気',[reading],'common']
 })]]
for(const [name,sample] of [['reported',reported],['common',commonCases],['previous',undefined]]){
 let offline
 for(const empty of [false,true]){
   const before=await measure(variants.combined,empty,sample)
   const after=await measure(current,empty,sample)
   const diff=difference(before,after)
   for(const [state,r] of Object.entries({before,after})){
     console.log(name,empty?'empty':'offline',state,r.total,r.correct,r.flagged.length,r.missed.length,r.pending)
     if(process.env.FURIGANA_METRICS==='1')console.log(JSON.stringify(r.byCase))
   }
   console.log(name,JSON.stringify(diff))
   assert.deepEqual(diff.newMisses,[])
   assert.equal(before.output,after.output)
   assert.equal(after.pending-before.pending,diff.added.length)
   if(name==='reported')assert.deepEqual([after.correct,after.flagged.length,after.missed.length,after.pending],[2,2,0,4])
   if(empty)assert.deepEqual({before,after},offline)
   else offline={before,after}
 }
}
