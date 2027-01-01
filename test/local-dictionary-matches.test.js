import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from './node-analyze.js'
import {parseSource,removeGenerated} from '../src/local/source.js'
import {Session} from '../src/local/session.js'
import {parseDictionary} from '../src/local/dictionary.js'
import {dictionaryMatches,extendRange} from '../src/local/dictionary-matches.js'

async function open(raw,mode='html'){
 const doc=parseSource(raw,mode)
 return new Session(doc,await analyze(doc.text,doc.locked))
}
const bridge=parseDictionary('日本橋 にっぽんばし')
test('直前の異体字セレクタを越えて漢字の隣接を調べ、表記と位置は変えない',async()=>{
 const raw='新日本橋へ。新\uFE00日本橋へ。𠮷\u{E0100}日本橋へ。大阪の日本橋。日本橋\u{E0100}へ。'
 const s=await open(raw)
 const [group]=dictionaryMatches(s,bridge)
 assert.deepEqual(group.places.map(p=>p.risk),['adjacent','adjacent','adjacent',''])
 for(const p of group.places)assert.equal(Array.from(raw).slice(p.start,p.end).join(''),'日本橋')
 assert.equal(removeGenerated(parseSource(s.output())),raw)
})
test('通常の読みは候補にし、長い地名と複合語を区別して本文は変えない',async()=>{
 const s=await open('また日本橋へ。大阪の日本橋と東京の日本橋。日本橋駅。新日本橋駅。')
 const before=s.output(),id=s.snapshot().identity
 const [group]=dictionaryMatches(s,bridge)
 assert.equal(group.places.length,5)
 assert.deepEqual(group.places.map(p=>p.risk),['','','','adjacent','adjacent'])
 assert.equal(group.places[0].before,'にほんばし')
 const collision=dictionaryMatches(s,parseDictionary('日本橋 にっぽんばし\n新日本橋 しんにっぽんばし'))
 assert.equal(collision[0].places.at(-1).other,'新日本橋')
 assert.equal(collision[1].places[0].other,'日本橋')
 assert.deepEqual(dictionaryMatches(s,new Map()),[])
 assert.equal(s.output(),before)
 assert.equal(s.snapshot().identity,id)
})
test('絵文字の後の姓を両側から広げ、未知語を明示して元の本文を復元できる',async()=>{
 const raw='🍵小鳥遊さんの庭。🍵𠮷田さんに会う。'
 const s=await open(raw)
 const a=extendRange(s,s.ranges[0],1)
 assert.equal(a.word,'小鳥遊')
 assert.deepEqual([a.start,a.end],[1,4])
 assert.equal(extendRange(s,s.ranges[1],-1).word,a.word)
 const withKana=extendRange(s,a,1)
 assert.equal(withKana.word,'小鳥遊さんの庭')
 assert.equal(extendRange(s,withKana,1),null)
 const groups=dictionaryMatches(s,parseDictionary('𠮷田 よしだ\n小鳥遊 たかなし'))
 assert.deepEqual(groups.map(g=>g.word),['小鳥遊','𠮷田'])
 for(const group of groups){
   const place=group.places[0]
   assert.equal(place.risk,'unknown')
   s.edit(place,group.reading)
 }
 assert.equal(removeGenerated(parseSource(s.output())),raw)
})
test('部分一致、既存ルビ、コード、リンク先やタグ越しを除外する',async()=>{
 const raw='中村さん。一人称。小鳥<em>遊</em><code>日本橋</code><ruby>日本橋<rt>にほんばし</rt></ruby><ruby class="furigana-auto">日本橋<rt>にほんばし</rt></ruby><a href="/日本橋">日本橋</a>\n`日本橋`'
 const s=await open(raw,'notation')
 const list=parseDictionary('村 むら\n一人 いちにん\n小鳥遊 たかなし\n日本橋 にっぽんばし')
 const groups=dictionaryMatches(s,list)
 assert.equal(groups.length,1)
 assert.equal(groups[0].places.length,1)
 assert.equal(groups[0].places[0].risk,'context')
 assert.equal(extendRange(s,s.ranges.find(x=>x.word==='小鳥'),1),null)
 s.edit(groups[0].places[0],null)
 assert.deepEqual(dictionaryMatches(s,list),[])
})
test('複数語、送り仮名、数字、異体字と未解析行を安全に扱う',async()=>{
 const s=await open('駅へ行った。調査を行った。振り仮名。四月一日さんの家。')
 const groups=dictionaryMatches(s,parseDictionary('行った いった\n振り仮名 ふりがな\n四月一日 わたぬき'))
 assert.deepEqual(groups.map(g=>g.word),['行った','振り仮名','四月一日'])
 assert.equal(groups[0].places.length,1)
 assert.equal(groups[0].places[0].before,'おこなった')
 assert.equal(groups[2].places[0].risk,'number')
 const word='葛\u{E0100}',nfd='泳き\u3099'
 const custom=new Session(parseSource(word+'の'+nfd+'\n雨'),{
  spans:[{line:0,start:0,end:2,word,reading:'くず'},{line:0,start:3,end:6,word:nfd,reading:'およぎ'}],
  warnings:[{line:1,kind:'baseline'}],guards:[]
 })
 const found=dictionaryMatches(custom,parseDictionary('葛 かつ\n'+word+' かつ\n'+nfd+' みずぎ\n雨 う'))
 assert.deepEqual(found.map(g=>g.word),[word,nfd])
})
test('同じ語が重なっても先頭を優先せず、間の仮名も読みと比較する',()=>{
 const s=new Session(parseSource('山山山。山の川'),{spans:[0,1,2,4,6].map(start=>({line:0,start,end:start+1,word:start===6?'川':'山',reading:start===6?'かわ':'やま'})),guards:[],warnings:[]})
 const groups=dictionaryMatches(s,parseDictionary('山山 さんざん\n山の川 やまのかわ'))
 assert.equal(groups.length,1)
 assert.deepEqual(groups[0].places.map(x=>x.other),['山山','山山'])
})
