import test from 'node:test'
import assert from 'node:assert/strict'
import {hiragana,han,kana,composeKana,compareOffsets,splitSource,agreements} from '../src/offsets.js'
test('結合文字を変えず、UTF-8 の途中や欠落を拒む',()=>{
 const t='🙂𠮷野家で仕事で'
 const item={surface:'仕事',byteStart:17,byteEnd:23,details:{9:'シゴト'}}
 assert.equal(compareOffsets(t,[item]).get('5:7'),'しごと')
 for(const v of [{...item,byteStart:18},{...item,surface:'別字'}])assert.throws(()=>compareOffsets(t,[v]))
 assert.throws(()=>splitSource('今日',()=>[{surface_form:'今'}]))
 assert.equal(splitSource('が昨日',s=>[{surface_form:s}])[0].end,4)
})

test('分割方向が逆でも、欠落や未確定の境界には合意を付けない',()=>{
 const token=(start,end,pron)=>({start,end,pron})
 const a=token(0,1,'とう'),b=token(1,2,'きょー')
 assert.deepEqual(agreements([a,b],new Map([['0:2','とうきょー']])),[[0,2]])
 const parts=new Map([['0:1','とう'],['1:2','きょー']])
 assert.deepEqual(agreements([token(0,2,'とうきょー')],parts),[[0,1]])
 for(const t of [[a],[a,token(1,2,null)],[a,token(2,3,'きょー')]])
   assert.deepEqual(agreements(t,new Map([['0:2','とうきょー']])),[])
 assert.deepEqual(agreements([token(0,3,'とうきょー')],parts),[])
})

test('単語の境界が一致したときだけ照合用の品詞を参照できる',()=>{
 const details=new Map()
 const t={surface:'映画',byteStart:0,byteEnd:6,isUnknown:false,details:{9:'エーガ'}}
 compareOffsets('映画',[t],details)
 assert.equal(details.get('0:2'),t)
 const split=new Map()
 compareOffsets('映画',[{...t,surface:'映',byteEnd:3},{...t,surface:'画',byteStart:3}],split)
 assert(!split.has('0:2'))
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
