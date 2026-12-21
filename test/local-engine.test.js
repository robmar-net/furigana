import {analyzeText} from '../src/analysis-core.js'
import {compareOffsets} from '../src/offsets.js'
import test from 'node:test'
import assert from 'node:assert/strict'
test('補助面の後の UTF-8 境界を照合し、ずれは拒む',()=>{
 const details=Array(10).fill('エキ')
 assert.equal(compareOffsets('𠮷駅',[{byteStart:4,byteEnd:7,surface:'駅',details}]).get('1:2'),'えき')
 assert.throws(()=>compareOffsets('𠮷駅',[{byteStart:3,byteEnd:7,surface:'駅',details}]))
})
test('解析の失敗を同意とは扱わず、保護範囲を除外する',()=>{
 const error=()=>{throw Error('failed')}
 const ok={tokenize:surface_form=>[{surface_form,reading:'エキ',pronunciation:'エキ'}]}
 const value=analyzeText(['駅','駅'],[0],{base:ok,comparison:{tokenize:error}})
 assert.deepEqual(value.guards,[])
 assert.deepEqual(value.warnings,[{line:1,kind:'comparison'}])
 assert.equal(value.spans.length,1)
 assert.deepEqual(analyzeText(['駅'],[],{base:{tokenize:error}}).warnings,[{line:0,kind:'baseline'}])
})

import {analyzeLocal,placeEvidence,vowelMatch,confirmVowels} from '../src/local/reading-evidence.js'
import {analyze,readyAnalyzers} from './node-analyze.js'

test('地名の完全一致だけを採用し、辞書の欠落や不正な読みを区別する',()=>{
 const token={surface_form:'川原',pos:'名詞',pos_detail_1:'固有名詞',pos_detail_2:'地域'}
 const valid='川原,名詞,固有名詞,地域,一般,*,*,川原,カワラ,カワラ'
 const mock=rows=>({viterbi_builder:{trie:{lookup:s=>s==='川原'?2:-1}},
   token_info_dictionary:{target_map:{2:rows.map((_,i)=>i)},getFeatures:i=>rows[i]}})
 const next=valid.replaceAll('カワラ','カワハラ')
 assert.deepEqual(placeEvidence(token,mock([valid,valid,next,valid.replace('地域','人名')])),['かわら','かわはら'])
 for(const pos_detail_1 of ['一般','接尾'])assert.equal(placeEvidence({...token,pos_detail_1},{}),undefined)
 for(const engine of [{},mock([]),mock([valid.replaceAll('川原','川原町')]),mock([valid,'不正']),mock([valid.replace('カワラ','?')])]){
   assert.deepEqual(placeEvidence(token,engine),[])
 }
})
test('補助面の後の地名を出現位置ごとに確認し、接尾辞や普通名詞を除く',async()=>{
 const engine=await readyAnalyzers()
 const text=['𠮷 東京の日本橋。大阪の日本橋。','東京都の三田駅。兵庫県の三田駅。','山の上で本を読む。','日本橋']
 const {places,common,vowels,...strict}=analyzeLocal(text,[3],engine)
 assert.deepEqual(strict,analyzeText(text,[3],engine))
 assert.deepEqual(places.map(x=>strict.spans[x.index].word),['日本橋','日本橋','三田','三田'])
 assert.deepEqual(places.map(x=>strict.spans[x.index].start),[5,12,4,12])
 for(const {index,readings} of places){
   assert.equal(new Set(readings).size,readings.length)
   for(const v of strict.spans[index].word==='三田'?['みた','さんだ']:['にほんばし','にっぽんばし'])assert(readings.includes(v))
 }
})

import {Session} from '../src/local/session.js'
import {parseSource} from '../src/local/source.js'

test('漢語の単語と接尾辞でエ段＋イだけを照合し、表示の読みや独立した警告は保持する',async()=>{
 const engine=await readyAnalyzers()
 const text=['映画','説明','性','可能性','成員','私','何']
 const result=analyzeLocal(text,[],engine)
 assert.deepEqual(result.vowels.map(([first])=>result.spans[first-1].word),['映画','説明','性','性','成員'])
 const local=confirmVowels(result)
 assert.deepEqual(local.spans,analyzeText(text,[],engine).spans)
 for(const word of ['私','何']){
   const i=local.spans.findIndex(t=>t.word===word)+1
   assert(!local.guards.some(([a,b])=>a<=i&&i<=b))
 }
 const doc=parseSource('<ruby>短<rt>たん</rt></ruby>映画')
 const s=new Session(doc,confirmVowels(analyzeLocal(doc.text,doc.locked,engine)))
 assert(s.items[0].reasons.includes('context'))
 s.choose(s.items[0],'keep')
 assert.match(s.output(),/映画<rt>えいが/)
})
test('証拠の欠落、活用、固有名詞、数詞、異なる語形や音は厳密な判定に戻す',async()=>{
 const {base,comparison}=await readyAnalyzers()
 const a=base.tokenize('映画')[0]
 const b={surface:'映画',isUnknown:false,details:comparison.tokenize('映画')[0].details}
 assert(vowelMatch(a,b))
 for(const change of [{word_type:'UNKNOWN'},{basic_form:'映'},{pos:'動詞'},{pos_detail_1:'固有名詞'},
   {pos_detail_1:'数'},{pos_detail_1:'接尾',pos_detail_2:'助数詞'},{conjugated_type:'一段'},
   {conjugated_form:'連用形'},{reading:'エガ'},{pronunciation:'エイカ'},{pronunciation:undefined}]){
   assert(!vowelMatch({...a,...change},b))
 }
 for(const change of [{0:'接頭辞'},{1:'固有名詞'},{2:'助数詞可能'},{4:'五段'},{5:'終止形'},
   {6:'エーガ'},{8:'映画館'},{9:'イーガ'},{9:'エーゴ'},{10:'映'},{12:'和'},{12:undefined}]){
   assert(!vowelMatch(a,{...b,details:Object.assign([...b.details],change)}))
 }
 for(const invalid of [undefined,{}, {...b,isUnknown:true},{...b,surface:'別字'}])assert(!vowelMatch(a,invalid))
 const split=[{...b,surface:'映',byteStart:0,byteEnd:3},{...b,surface:'画',byteStart:3,byteEnd:6}]
 for(const tokens of [split,[{...b,byteStart:0,byteEnd:6},...split],[]]){
   const result=analyzeLocal(['映画'],[],{base,comparison:{tokenize:()=>tokens}})
   assert.deepEqual(result.vowels,[])
 }
 const negative=analyzeLocal(['四月一日','12人','𠮷','東京都の三田駅。','走った'],[],{base,comparison})
 assert.deepEqual(negative.vowels,[])
})

test('品詞と活用形と原形の一致する普通名詞と形容詞だけを調べる',async()=>{
 const {commonEvidence}=await import('../src/local/reading-evidence.js')
 const engine=await readyAnalyzers()
 const text=['𠮷 辛い唐辛子。','仕事が辛い。','人気のない夜道。','人気のある歌手。','名は秘密。','人気','東京の三田駅。','電車']
 const {spans,common}=analyzeLocal(text,[5],engine)
 const words=common.map(({index})=>spans[index])
 assert.deepEqual(words.filter(s=>['辛い','人気','名'].includes(s.word)).map(s=>[s.line,s.start]),[[0,2],[1,3],[2,0],[3,0],[4,0]])
 assert(!words.some(t=>['電車','東京','三田'].includes(t.word)))
 const token=engine.base.tokenize('辛い')[0]
 const ok='辛い,形容詞,自立,*,*,形容詞・アウオ段,基本形,辛い,カライ,カライ'
 const alt=ok.replaceAll('カライ','ツライ')
 const mock=rows=>({viterbi_builder:{trie:{lookup:()=>1}},token_info_dictionary:{target_map:{1:rows.map((_,i)=>i)},getFeatures:i=>rows[i]}})
 const noise=['自立','形容詞・アウオ段','基本形',',辛い,'].map(s=>alt.replace(s,',辛い,'===s?',別,':'別'))
 assert.deepEqual(commonEvidence(token,mock([ok,ok,alt,...noise])),['からい','つらい'])
 assert.deepEqual(commonEvidence(token,mock([ok,...noise])),['からい'])
 for(const bad of [{},mock([]),mock([ok,'誤']),mock([ok,alt.replace('ツライ','ツラ')])]){
   assert.deepEqual(commonEvidence(token,bad),[])
 }
 for(const pos_detail_1 of ['固有名詞','接尾','数'])assert.equal(commonEvidence({...token,pos:'名詞',pos_detail_1},{}),undefined)
})

test('漢字の直前に連続する数字トークンを 1 つにまとめ、bounds と agreements の整合を保つ',()=>{
 const digitSplit=s=>Array.from(s).map(ch=>({
   surface_form:ch,
   reading:{'１':'イチ','２':'ニ','1':'イチ','2':'ニ','人':'ニン','駅':'エキ'}[ch]||'ノ',
   pronunciation:{'１':'イチ','２':'ニ','1':'イチ','2':'ニ','人':'ニン','駅':'エキ'}[ch]||'ノ'
 }))
 const comparison={tokenize:s=>{
   if(s==='１２人')return [{byteStart:0,byteEnd:6,surface:'１２',isUnknown:false,details:{9:'イチニ'}},{byteStart:6,byteEnd:9,surface:'人',isUnknown:false,details:{9:'ニン'}}]
   if(s==='12人')return [{byteStart:0,byteEnd:2,surface:'12',isUnknown:false,details:{9:'イチニ'}},{byteStart:2,byteEnd:5,surface:'人',isUnknown:false,details:{9:'ニン'}}]
   return []
 }}
 const inspected=[]
 const full=analyzeText(['１２人'],[],{base:{tokenize:digitSplit},comparison},info=>inspected.push(info))
 assert.deepEqual(full.spans,[
   {start:0,end:2,word:'１２',reading:'-',line:0,supported:true},
   {start:2,end:3,word:'人',reading:'にん',line:0,supported:true}
 ])
 assert.deepEqual(full.guards,[[1,1],[2,2]])
 assert.equal(inspected.length,1)
 assert.equal(inspected[0].bounds.length,inspected[0].tokens.length+1)

 const ascii=analyzeText(['12人'],[],{base:{tokenize:digitSplit},comparison},info=>{
   assert.equal(info.bounds.length,info.tokens.length+1)
 })
 assert.deepEqual(ascii.spans,[
   {start:0,end:2,word:'12',reading:'-',line:0,supported:true},
   {start:2,end:3,word:'人',reading:'にん',line:0,supported:true}
 ])
 assert.deepEqual(ascii.guards,[[1,1],[2,2]])

 const none=analyzeText(['１２のみ'],[],{base:{tokenize:digitSplit},comparison:{tokenize:()=>[]}})
 assert.deepEqual(none.spans,[])

 // 漢字に隣接しない数字や空白を挟んだ数字は span にしない。
 const separated=analyzeText(['１ ２人','１２ 人','１２のみ駅'],[],{base:{tokenize:digitSplit},comparison:{tokenize:()=>[]}},info=>{
   assert.equal(info.bounds.length,info.tokens.length+1)
 })
 assert.deepEqual(separated.spans,[
   {start:2,end:3,word:'２',reading:'-',line:0},
   {start:3,end:4,word:'人',reading:'にん',line:0},
   {start:3,end:4,word:'人',reading:'にん',line:1},
   {start:4,end:5,word:'駅',reading:'えき',line:2}
 ])
})

test('実際の二つの辞書を同じ位置で照合する',async()=>{
 const input=['🙂𠮷野家で仕事で昨日駅へ行った。','三人と12人',' 仕事で仕事で','駅へ行った。','字のない abc']
 const result=await analyze(input)
 const words=result.spans.filter(x=>x.line===0)
 assert(words.some(x=>x.start===5&&x.end===7&&x.reading==='しごと'&&x.supported))
 assert(words.some(x=>x.start===1&&x.reading==='?'))
 assert(words.some(x=>x.start===2))
 assert(result.spans.filter(x=>x.line===1).some(x=>x.reading==='-'))
 for(const w of result.spans)assert.equal(Array.from(input[w.line]).slice(w.start,w.end).join(''),w.word)
 assert.equal(result.spans.filter(x=>x.line===2&&x.word==='仕事').length,2)
 assert.equal(result.analyzers[1],'IPADIC/2.7.0-20070801')
 assert.deepEqual(await analyze(input),result)
})

test('長音は発音同士で照合し、表示には元の読みを残す',async()=>{
 const {spans}=await analyze(['東京','今日','学校','利用','仕事','先生'])
 assert.deepEqual(spans.map(t=>t.reading),['とうきょう','きょう','がっこう','りよう','しごと','せんせい'])
 assert.deepEqual(spans.map(t=>!!t.supported),[true,true,true,true,true,false])
})
