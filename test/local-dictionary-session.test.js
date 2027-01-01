import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from './node-analyze.js'
import {Session} from '../src/local/session.js'
import {parseSource,removeGenerated} from '../src/local/source.js'
import {parseDictionary} from '../src/local/dictionary.js'
import {request,acceptReply} from '../src/local/exchange.js'

async function open(text){
 const doc=parseSource(text)
 return new Session(doc,await analyze(doc.text,doc.locked))
}
const list=parseDictionary('日本橋 にっぽんばし\n月森堂 つきもりどう')
const raw='また日本橋へ。大阪の日本橋と東京の日本橋。'
test('東京だけ除外し、辞書を切り替えても例外を保持して記事ごとに初期化する',async()=>{
 const s=await open(raw)
 const before=await request(s,'ja')
 const view=s.dictionaryView(list),g=view.groups[0]
 assert.deepEqual(await request(s,'ja'),before)
 const result=s.applyDictionary(view,list,g,new Set(g.places.slice(0,2)))
 assert.equal(result.output,s.output())
 assert.equal(removeGenerated(parseSource(result.output)),raw)
 assert.deepEqual(s.ranges.filter(r=>r.word==='日本橋').map(r=>r.reading),['にっぽんばし','にっぽんばし','にほんばし'])
 assert.deepEqual(s.manualEdits(new Map()),[])
 const after=await request(s,'ja')
 assert.ok(!after.text.includes('月森堂')&&after.text.includes('にっぽんばし'))
 await assert.rejects(acceptReply(s,JSON.stringify([before.code,before.end,[]])))
 const other=new Map(list)
 const next=s.dictionaryView(other),last=next.groups[0]
 assert.equal(last.places.length,1)
 assert.equal(last.places[0].exception,true)
 s.applyDictionary(next,other,last,new Set(last.places))
 assert.equal(s.dictionaryView(other).groups.length,0)
 assert.equal((await open(raw)).dictionaryView(list).groups[0].places.length,3)
 s.edit(s.ranges[0],'にほんばし')
 assert.deepEqual(s.manualEdits(list),[])
})
test('数字表現の一部に適用すると、元の残りと独立した警告は未確定のままになる',()=>{
 const s=new Session(parseSource('四月一日\n雨'),{spans:[
   {line:0,start:0,end:2,word:'四月',reading:'しがつ'},
   {line:0,start:2,end:4,word:'一日',reading:'いちにち'}
 ],guards:[],warnings:[{line:1,kind:'baseline'}]})
 const dict=parseDictionary('一日 ついたち')
 const v=s.dictionaryView(dict),g=v.groups[0]
 s.applyDictionary(v,dict,g,new Set(g.places))
 assert.deepEqual(s.items.map(i=>i.row?.[2]||i.kind),['四月','baseline'])
 assert.equal(s.remaining,2)
})
test('変更前に全体を検証し、古い選択や一部不正な選択で本文も確認項目も変えない',async()=>{
 const s=await open(raw),old=s.output()
 const v=s.dictionaryView(list),g=v.groups[0],set=new Set(g.places)
 assert.throws(()=>s.applyDictionary(v,new Map(list),g,set))
 g.places[1].end++
 assert.throws(()=>s.applyDictionary(v,list,g,set))
 assert.equal(s.output(),old)
 assert.equal(s.remaining,0)
 const valid=s.dictionaryView(list)
 s.edit(s.ranges[0],null)
 const omitted=s.output()
 assert.throws(()=>s.applyDictionary(valid,list,valid.groups[0],new Set(valid.groups[0].places)))
 assert.equal(s.output(),omitted)
 assert.equal(s.dictionaryView(list).groups[0].places.length,2)
})
test('手動の読みだけを残し、再確認、AI 提案、取り消し、省略、変更を判別する',async()=>{
 const s=await open('日本橋。日本橋。')
 const changes=()=>s.manualEdits(new Map()).map(r=>r.reading)
 s.edit(s.ranges[0],'にっぽんばし')
 s.edit(s.ranges[0],'にっぽんばし')
 assert.deepEqual(changes(),['にっぽんばし'])
 assert.deepEqual(s.manualEdits(list),[])
 s.edit(s.ranges[0],'にほんばし')
 assert.deepEqual(changes(),[])
 const suggest=()=>s.proposals(s.snapshot().job,[[2,2,'日本橋','にっぽんばし']])
 suggest()
 s.choose(s.items[0],'custom:にっぽんばし')
 assert.deepEqual(changes(),[])
 s.proposals(s.snapshot().job,[[1,1,'日本橋','にっぽんばし']])
 s.choose(s.items[0],'custom:にほんはし')
 assert.deepEqual(changes(),['にほんはし'])
 s.edit(s.ranges[0],null)
 assert.deepEqual(changes(),[])
 const name=await open('小鳥遊さん。')
 name.edit({word:'小鳥遊',line:0,start:0,end:3},'たかなし')
 assert.equal(name.manualEdits(new Map())[0].word,'小鳥遊')
})
test('見送りと確定は別で、keep 後の再提案でも確定箇所を守る',async()=>{
 const s=await open(raw),v=s.dictionaryView(list)
 const id=s.snapshot().identity
 assert.equal(s.applyDictionary(v,list,v.groups[0],new Set()).output,null)
 assert.equal(s.snapshot().identity,id)
 const suggest=()=>s.proposals(s.snapshot().job,[[1,1,'日本橋','にっぽんばし']])
 suggest()
 const old=s.dictionaryView(list)
 s.choose(s.items[0],'keep')
 assert.throws(()=>s.applyDictionary(old,list,old.groups[0],new Set()))
 assert.equal(s.snapshot().identity,id)
 suggest()
 assert.equal(s.dictionaryView(list).groups[0].places.length,2)
 assert.equal(s.batchable.length,0)
})
test('古い結合案は originals の有無にかかわらず破棄し、独立した確認箇所を残す',()=>{
 for(const reading of ['?','ゆう']){
   const s=new Session(parseSource('小鳥遊駅'),{spans:[
     {line:0,start:0,end:2,word:'小鳥',reading:'ことり'},
     {line:0,start:2,end:3,word:'遊',reading},
     {line:0,start:3,end:4,word:'駅',reading:'えき'}
   ],guards:[],warnings:[]})
   s.proposals(s.snapshot().job,[[1,2,'小鳥遊','たかなし'],[3,3,'駅','うまや']])
   const dict=parseDictionary('小鳥 おどり')
   const v=s.dictionaryView(dict),g=v.groups[0]
   const old=s.items[0]
   s.applyDictionary(v,dict,g,new Set(g.places))
   assert.throws(()=>s.choose(old,'use'))
   assert.deepEqual(s.items.filter(i=>i.action==='pending').map(i=>i.row[2]).sort(),reading==='?'?['遊','駅']:['駅'])
 }
})
test('例外は AI の一括採用から守り、衝突する範囲の同時選択を拒む',()=>{
 const s=new Session(parseSource('山山山'),{spans:[0,1,2].map(start=>({line:0,start,end:start+1,word:'山',reading:'やま'})),guards:[],warnings:[]})
 const dict=parseDictionary('山山 さんざん')
 const v=s.dictionaryView(dict),g=v.groups[0]
 assert.throws(()=>s.applyDictionary(v,dict,g,new Set(g.places)))
 s.applyDictionary(v,dict,g,new Set())
 s.proposals(s.snapshot().job,[[1,1,'山','さん']])
 assert.equal(s.batchable.length,0)
 s.acceptRemaining()
 assert.ok(!s.output().includes('さん'))
})
