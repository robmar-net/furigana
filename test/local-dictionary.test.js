import test from 'node:test'
import assert from 'node:assert/strict'
import {parseDictionary,readDictionary,dictionaryText,addEntries,entry} from '../src/local/dictionary.js'

const file=text=>new File([text],'names.txt')
test('同じ辞書をファイルと貼り付けで往復し、表記と順序を保つ',async()=>{
 const raw='\uFEFF 日本橋　ニッポンバシ \r\n\r小鳥遊\tたかなし\n 日本橋  にっぽんばし\n三田  サンタ\u3099'
 const list=parseDictionary(raw)
 assert.equal(dictionaryText(list),'日本橋 にっぽんばし\n小鳥遊 たかなし\n三田 さんだ')
 assert.deepEqual(await readDictionary(file(raw)),list)
 assert.deepEqual(parseDictionary(dictionaryText(list)),list)
 assert.equal(addEntries(list,[['三田','サンダ']]),list)
 assert.throws(()=>addEntries(list,[['三田','みた']]),{reason:'conflict'})
 const changed=addEntries(list,[['三田','みた']],true)
 assert.equal(list.get('三田'),'さんだ')
 assert.equal(changed.get('三田'),'みた')
})
test('不正な行番号と競合元を示し、利用中の辞書に一部だけ追加しない',()=>{
 assert.throws(()=>parseDictionary('\n駅 えき\n駅\na ええ\r\n駅 うまや\n川 かわ 川'),err=>{
   assert.deepEqual(err.issues.map(i=>[i.line,i.reason,i.first]),[[3,'fields',undefined],[4,'word',undefined],[5,'conflict',2],[6,'fields',undefined]])
   return true
 })
 const list=parseDictionary('駅 えき')
 assert.throws(()=>addEntries(list,[['川','かわ'],['空','a']]))
 assert.equal(list.size,1)
 for(const x of ['',' \n\t','<駅> えき','あ あ','駅 ?','駅 -','駅 えき\0','行った ゆき','行った った','\ufe0f駅 えき','\u3099森 もり'])assert.throws(()=>parseDictionary(x))
})
test('UTF-8 の破損、二重 BOM、途中の BOM と読み込む前後のサイズ超過を拒む',async()=>{
 for(const bad of ['\ufeff\ufeff駅 えき','駅 \ufeffえき','駅 えき\ufeff']){
   await assert.rejects(readDictionary(file(bad)))
   assert.throws(()=>parseDictionary(bad))
 }
 await assert.rejects(readDictionary(file(new Uint8Array([0xff]))),{reason:'encoding'})
 await assert.rejects(readDictionary({size:1000001,arrayBuffer:()=>assert.fail()}),{reason:'size'})
 await assert.rejects(readDictionary({size:1,arrayBuffer:async()=>new ArrayBuffer(1000001)}),{reason:'size'})
 const exact='駅 えき'+' '.repeat(999990)
 assert.equal((await readDictionary(file(exact))).size,1)
 assert.throws(()=>parseDictionary(exact+' '),{reason:'size'})
})
test('語数、コードポイント、読みと送り仮名を除いたルビの長さを検査する',()=>{
 const rows=Array.from({length:5000},(_,i)=>'森'+i+' もり').join('\n')
 const list=parseDictionary(rows+'\n森1 もり')
 assert.equal(list.size,5000)
 assert.throws(()=>addEntries(list,[['川','かわ']]),{reason:'count'})
 assert.throws(()=>parseDictionary(rows+'\n川 かわ'))
 assert.equal(entry('𠮷'.repeat(32),'よし')[0].length,64)
 assert.throws(()=>entry('𠮷'.repeat(33),'よし'))
 assert.equal(entry('駅','あ'.repeat(10))[1].length,10)
 assert.throws(()=>entry('駅','あ'.repeat(11)))
 assert.doesNotThrow(()=>entry('行った','あ'.repeat(10)+'った'))
 assert.throws(()=>entry('行った','あ'.repeat(11)+'った'))
 const long=Array.from({length:2000},(_,i)=>['森'.repeat(24)+i,'も'.repeat(150)])
 assert.throws(()=>addEntries(new Map(),long),{reason:'size'})
})
