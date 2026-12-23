import test from 'node:test'
import assert from 'node:assert/strict'
import {hiragana,han,kana,composeKana,splitSource,number,adjacentSpan,spanRisk} from '../src/offsets.js'

test('結合文字や補助面の位置を保ち、表記が一致しない分割結果を拒む',()=>{
 assert.throws(()=>splitSource('今日',()=>[{surface_form:'今'}]))
 assert.equal(splitSource('か\u3099昨日',s=>[{surface_form:s}])[0].end,4)
 const parts=splitSource('🙂𠮷野家で仕事で',s=>[{surface_form:s,reading:'テスト',pronunciation:'テスト'}])
 assert.deepEqual(parts.map(({word,start,end})=>({word,start,end})),[
   {word:'🙂',start:0,end:1},
   {word:'𠮷',start:1,end:2},
   {word:'野家で仕事で',start:2,end:8}
 ])
})

test('number と adjacentSpan で数字表現と同一行の隣接区間を判定する',()=>{
 for(const w of ['12','１２','四月','一日','2026年','十万','〇'])assert.equal(number.test(w),true,w)
 for(const w of ['仕事','12人','年','一月日',''])assert.equal(number.test(w),false,w)
 const spans=[
   {line:0,start:0,end:2,word:'12',reading:'-'},
   {line:0,start:2,end:3,word:'人',reading:'にん'},
   {line:0,start:4,end:5,word:'駅',reading:'えき'},
   {line:1,start:5,end:6,word:'前',reading:'まえ'}
 ]
 assert.equal(adjacentSpan(spans,0),true)
 assert.equal(adjacentSpan(spans,1),false)
 assert.equal(adjacentSpan(spans,2),false)
 assert.equal(adjacentSpan(spans,3),false)
})

test('spanRisk で未知読み・数字と直後の語・保護行直後の先頭語を分類する',()=>{
 const empty=new Set()
 const locked=new Set([0])
 const numSpans=[
   {line:0,start:0,end:2,word:'12',reading:'-'},
   {line:0,start:2,end:3,word:'人',reading:'にん'},
   {line:0,start:4,end:5,word:'人',reading:'にん'}
 ]
 assert.equal(spanRisk(numSpans,0,empty),'number')
 assert.equal(spanRisk(numSpans,1,empty),'number')
 assert.equal(spanRisk(numSpans,2,empty),undefined)

 const fullwidthSpans=[
   {line:0,start:0,end:2,word:'１２',reading:'-'},
   {line:0,start:2,end:3,word:'人',reading:'にん'}
 ]
 assert.equal(spanRisk(fullwidthSpans,1,empty),'number')

 const contextSpans=[
   {line:1,start:0,end:1,word:'駅',reading:'えき'},
   {line:1,start:1,end:2,word:'前',reading:'まえ'},
   {line:2,start:0,end:2,word:'仕事',reading:'しごと'}
 ]
 assert.equal(spanRisk(contextSpans,0,locked),'context')
 assert.equal(spanRisk(contextSpans,1,locked),undefined)
 assert.equal(spanRisk(contextSpans,2,locked),undefined)
 assert.equal(spanRisk(contextSpans,0,empty),undefined)

 // 優先順位は unknown → number → context の順になる。
 assert.equal(spanRisk([{line:1,start:0,end:2,word:'12',reading:'?'}],0,locked),'unknown')
 assert.equal(spanRisk([{line:1,start:0,end:2,word:'四月',reading:'しがつ'}],0,locked),'number')
 assert.equal(spanRisk([{line:0,start:0,end:1,word:'𠮷',reading:'?'}],0,empty),'unknown')
 assert.equal(spanRisk([{line:0,start:0,end:2,word:'仕事',reading:'しごと'}],0,empty),undefined)
})

test('ヶ・ヵをひらがなに変換せず、〆を漢字扱いし、結合濁点だけを合成する',()=>{
 assert.equal(hiragana('ヶ'),'ヶ')
 assert.equal(hiragana('ヵ'),'ヵ')
 assert.equal(hiragana('ヴ'),'ゔ')
 assert.equal(kana.test('ゕ'),false)
 assert.equal(kana.test('ゖ'),false)
 assert.equal(kana.test('ゔー'),true)
 assert.equal(han.test('〆'),true)
 assert.equal(composeKana('か\u3099'),'が')
 assert.equal(composeKana('へ\u3099'),'べ')
 assert.equal(composeKana('は\u309A'),'ぱ')
 assert.equal(composeKana('ウ\u3099'),'ヴ')
 assert.equal(composeKana('あ\u3099'),'あ\u3099')
 assert.equal(composeKana('神'),'神')
})

test('IVS・SVS・単独の異体字セレクタ・NFD 仮名・互換漢字でもコードポイント位置を保つ',()=>{
 const seen=[]
 const ivs=splitSource('葛\u{E0100}飾',s=>{
   seen.push(s)
   return [{surface_form:s,reading:'カツシカ',pronunciation:'カツシカ'}]
 })
 assert.deepEqual(seen,['葛飾'])
 assert.deepEqual(ivs.map(({word,start,end,reading})=>({word,start,end,reading})),[{word:'葛\u{E0100}飾',start:0,end:3,reading:'かつしか'}])

 // 複数トークンに分割されても異体字セレクタが基底字側に残る。
 const splitIvs=splitSource('葛\u{E0100}飾',s=>{
   assert.equal(s,'葛飾')
   return [{surface_form:'葛',reading:'カツ'},{surface_form:'飾',reading:'シカ'}]
 })
 assert.deepEqual(splitIvs.map(({word,start,end})=>({word,start,end})),[
   {word:'葛\u{E0100}',start:0,end:2},
   {word:'飾',start:2,end:3}
 ])

 const svs=splitSource('葛\uFE00飾',s=>{
   assert.equal(s,'葛飾')
   return [{surface_form:s,reading:'カツシカ',pronunciation:'カツシカ'}]
 })
 assert.deepEqual(svs.map(({word,start,end})=>({word,start,end})),[{word:'葛\uFE00飾',start:0,end:3}])

 const lone=splitSource('\u{E0100}駅',s=>[{surface_form:s,reading:'エキ',pronunciation:'エキ'}])
 assert.deepEqual(lone.map(({word,start,end,reading})=>({word,start,end,reading})),[
   {word:'\u{E0100}',start:0,end:1,reading:'?'},
   {word:'駅',start:1,end:2,reading:'えき'}
 ])
 const loneSvs=splitSource('\uFE00駅',s=>[{surface_form:s,reading:'エキ',pronunciation:'エキ'}])
 assert.deepEqual(loneSvs.map(({word,start,end})=>({word,start,end})),[
   {word:'\uFE00',start:0,end:1},
   {word:'駅',start:1,end:2}
 ])

 // 補助面の文字に続く IVS は基底の補助面文字とひとまとまりで扱う。
 const supIvs=splitSource('𠮷\u{E0100}駅',s=>[{surface_form:s,reading:'エキ',pronunciation:'エキ'}])
 assert.deepEqual(supIvs.map(({word,start,end})=>({word,start,end})),[
   {word:'𠮷\u{E0100}',start:0,end:2},
   {word:'駅',start:2,end:3}
 ])

 let received=''
 const nfd=splitSource('食へ\u3099る',s=>{
   received=s
   return [{surface_form:'食べ',reading:'タベ',pronunciation:'タベ'},{surface_form:'る',reading:'ル',pronunciation:'ル'}]
 })
 assert.equal(received,'食べる')
 assert.deepEqual(nfd.map(({word,start,end,reading})=>({word,start,end,reading})),[
   {word:'食へ\u3099',start:0,end:3,reading:'たべ'},
   {word:'る',start:3,end:4,reading:'る'}
 ])

 let compatInput=''
 const compat=splitSource('神社',s=>{compatInput=s;return [{surface_form:s,reading:'ジンジャ',pronunciation:'ジンジャ'}]})
 assert.equal(compatInput,'神社')
 assert.deepEqual(compat.map(({word,start,end})=>({word,start,end})),[{word:'神社',start:0,end:2}])
})
