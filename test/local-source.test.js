import test from 'node:test'
import assert from 'node:assert/strict'
import {parseSource,applyEdits,removeGenerated} from '../src/local/source.js'
const manual='<ruby>澪<rt>みお</rt></ruby>'
const station='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
test('手動ルビと元の表記を守り、往復しても一字も変えない',()=>{
 const raw='<p title="A">𠮷 &amp; '+manual+'は駅へ行った。<a href="?q=&amp;">東京</a></p>\r\n'
 const doc=parseSource(raw)
 const line=doc.text.indexOf('は駅へ行った。')
 const out=applyEdits(doc,[{line,start:1,end:2,word:'駅',reading:'えき'}])
 assert.equal(out,raw.replace('駅',station))
 const reopened=parseSource(out)
 assert.equal(removeGenerated(reopened),raw)
 assert.equal(reopened.lines.filter(x=>x.owned).length,1)
 assert.equal(applyEdits(reopened,[]),out)
 assert.throws(()=>applyEdits(doc,[{line:doc.text.indexOf('澪'),start:0,end:1,word:'澪',reading:'みお'}]))
 assert.throws(()=>applyEdits(doc,[{line,start:1,end:2,word:'誤',reading:'えき'}]))
})
test('不明な所有者や壊れたタグは保護し、同じ語の一か所だけを編集する',()=>{
 for(const bad of [station.replace(' class="furigana-auto"',''),station.replace('駅','<b>駅</b>'),station.replace('駅','駅&amp;'),station.replace('</rt>',''),station.replace('</ruby>',''),station.replace('class','style="x" class'),station.replace('class','class="other" class')])assert.equal(removeGenerated(parseSource(bad)),bad)
 const doc=parseSource(station+station)
 assert.equal(applyEdits(doc,[{line:1,start:0,end:1,word:'駅',reading:null}]),station+'駅')
})
test('はてな記法の通常の pre ブロックを除外し、前後の本文だけを校正する',()=>{
 const raw='導入\n>|\n秘密の見本\n|<\n結論'
 assert.deepEqual(parseSource(raw,'notation').text,['導入','結論'])
})
test('記法で除外した行のルビは文脈にも入れず、境界をまたぐ場合も保護する',()=>{
 for(const [open,close] of [['~~~html','~~~'],['```html','```'],['>||','||<']]){
   const raw=['本文',open,manual,station,close,'続き',manual].join('\r\n')
   const doc=parseSource(raw,'notation')
   assert.deepEqual(doc.text,['本文','続き','澪'])
   assert.deepEqual(doc.locked,[2])
   assert.equal(removeGenerated(doc),raw)
 }
 for(const source of ['`'+station+'`','<ruby>例\n~~~\n秘密\n~~~\n<rt>れい</rt></ruby>']){
   assert.deepEqual(parseSource(source,'notation').text,[])
 }
})
test('コード、非表示、埋め込み、記法を保護し、送り仮名を外に出す',()=>{
 const doc=parseSource('<code>秘密</code><script>秘密</script><div hidden>秘密</div><iframe>秘密</iframe><span style="display:none">秘密</span><p>行った</p>')
 assert.deepEqual(doc.text,['行った'])
 assert(doc.active)
 assert(applyEdits(doc,[{line:0,start:0,end:3,word:'行った',reading:'いった'}]).endsWith('行<rt>い</rt></ruby>った</p>'))
 const md=parseSource('# 見出し\r\n本文\r\n~~~\n秘密\n~~~\n[リンク](https://example.com)\n','notation')
 assert.deepEqual(md.text,['本文'])
})

test('はてなと Markdown のブロック内は解析せず、閉じた直後に再開する',()=>{
 for(const nl of ['\n','\r\n'])for(const [open,close,inside] of [
   ['>|','|<','||<'],['>||','||<','|<'],['>|js|','||<','|<'],['>|??|','||<','|<'],
   ['~~~html','~~~~','    ~~~'],['````js','   `````\t','```'],['~~~','~~~','~~~x'],['~~~','~~~','```']
 ]){
   const block=[open,'<html><script>','<pre>',inside,'秘密',manual,station,close].join(nl)
   const raw=['𠮷野',block,block,'続き',station].join(nl)
   const doc=parseSource(raw,'notation')
   assert.deepEqual(doc.text,['𠮷野','続き','駅'],open)
   assert.equal(removeGenerated(doc),raw.slice(0,-station.length)+'駅')
   assert.deepEqual(parseSource(open+nl+'秘密'+nl+station,'notation').text,[])
 }
})

test('フォトライフの画像と代替テキストを除き、直後の本文を校正する',()=>{
 const raw='[f:id:example:20260101000000p:image:w300:left:alt=白い雲]駅で待つ。\n\n雨が降る。'
 assert.deepEqual(parseSource(raw,'notation').text,['駅で待つ。','雨が降る。'])
})

test('画像の両側だけを編集し、既存ルビ、保護範囲、改行を維持する',()=>{
 for(const nl of ['\n','\r\n'])for(const option of ['',':image:w300:left:alt=白い雲',':plain:right:h80:title=:alt=白い雲',':alt=空:title=雲:plain']){
   const photo='[f:id:some_id:20260101000000p'+option+']'
   const raw='𠮷の空'+photo+'駅'+photo+manual+nl+'雨'
   const doc=parseSource(raw,'notation')
   assert.deepEqual(doc.text,['𠮷の空','駅','澪','雨'])
   const marked=applyEdits(doc,[{line:1,start:0,end:1,word:'駅',reading:'えき'}])
   assert.equal(marked,raw.replace('駅',station))
   const again=parseSource(marked,'notation')
   assert.equal(removeGenerated(again),raw)
   assert.equal(applyEdits(again,[{line:1,start:0,end:1,word:'駅',reading:'えき'}]),marked)
   for(const [a,b] of [['>|','|<'],['>||','||<'],['>|js|','||<'],['~~~','~~~~']]){
     const block=[a,marked,b].join(nl)
     const protectedDoc=parseSource(block,'notation')
     assert.deepEqual(protectedDoc.text,[])
     assert.equal(removeGenerated(protectedDoc),block)
   }
 }
 for(const s of ['[f:id:x:123:alt=秘密','[f:id:x:20260101000000p:alt=[秘密]]','[リンク](https://example.org)','`秘密`']){
   const raw=s+station
   const doc=parseSource(raw,'notation')
   assert.deepEqual(doc.text,[])
   assert.equal(removeGenerated(doc),raw)
 }
})

test('除外した本文の行と安全な抜粋を示し、非表示部分や画像の情報は出さない',()=>{
 const image='[f:id:sample:20260101000000j:plain:alt=画像の秘密]'
 const raw=['# 最初の見出し','','[リンク](https://example.org)駅で待つ。',image,'<div hidden>','# 秘密','</div>','>|','# 秘密','|<','[f:id:x:123:alt=秘密','**雨**'+manual+station].join('\r\n')
 const doc=parseSource(raw,'notation')
 const list=doc.omissions
 assert.equal(list[0].number,1)
 assert.equal(list[0].sample,'最初の見出し')
 assert.equal(list.find(x=>x.number===3).sample,'駅で待つ。')
 assert.equal(list.filter(x=>x.number===12).length,1)
 assert(list.some(x=>x.number===11&&!x.sample))
 assert(!list.some(x=>[4,6,9].includes(x.number)))
 assert.doesNotMatch(JSON.stringify(list),/秘密|澪|えき|example/)
 assert.deepEqual(parseSource(image,'notation').omissions,[])
})
