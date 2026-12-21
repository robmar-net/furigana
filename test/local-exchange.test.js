import assert from 'node:assert/strict'
import test from 'node:test'
import {Session} from '../src/local/session.js'
import {request,acceptReply} from '../src/local/exchange.js'
import {parseSource} from '../src/local/source.js'
function session(tag='p'){
 const raw='<'+tag+'>今日、雨</'+tag+'><script>秘密</script>'
 return new Session(parseSource(raw),{spans:[{line:0,start:0,end:2,word:'今日',reading:'きょう'},{line:0,start:3,end:4,word:'雨',reading:'あめ'}],guards:[[1,1]],warnings:[],analyzers:['a']})
}
const answer=(r,rows)=>JSON.stringify([r.code,r.end,rows])
test('言語切替、空回答、保護、提案の選択と省略を分ける',async()=>{
 const s=session(),en=await request(s,'en'),ja=await request(s,'ja')
 assert.equal(en.code,ja.code)
 assert.notEqual(en.prompt,ja.prompt)
 assert(!en.text.includes('秘密'))
 await acceptReply(s,answer(en,[]))
 assert.equal(s.remaining,1)
 const r=await request(s,'en')
 await acceptReply(s,answer(r,[[1,1,'今日','こんにち'],[2,2,'雨','?']]))
 assert.equal(s.remaining,2)
 // 保護語「今日」への AI 提案は一括承認できない。
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.remaining,2)
 s.choose(s.items[0],'use')
 s.choose(s.items.find(x=>x.action==='pending'),'omit')
 assert(s.output().includes('こんにち'))
 assert(!s.output().includes('あめ'))
 // 未保護の「雨」への AI 提案は一括承認できる。
 const open=session()
 await acceptReply(open,answer(await request(open,'en'),[[2,2,'雨','あま']]))
 assert.equal(open.batchable.length,1)
 open.batch()
 assert.equal(open.remaining,0)
 assert(open.output().includes('あま'))
})
test('古い回答、重複、部分不正、別の版を一括拒否し、判断を保つ',async()=>{
 const s=session(),r=await request(s,'ja')
 const row=[1,1,'今日','こんにち']
 for(const raw of ['[]','x'.repeat(2000001),answer(r,[row,row]),answer(r,[row,[2,2,'雪','ゆき']]),answer(r,[[1,1,'今日','abc']]),answer({...r,end:'wrong'},[])]){
  await assert.rejects(acceptReply(s,raw))
  assert.equal(s.remaining,1)
 }
 await assert.rejects(acceptReply(session('b'),answer(r,[])))
 s.edit(s.ranges[0],'こんにち')
 await assert.rejects(acceptReply(s,answer(r,[row])))
 const revised=await request(s,'en')
 await acceptReply(s,answer(revised,[[1,1,'今日','きょう']]))
 s.batch()
 assert.equal(s.remaining,2)
 assert.equal(s.ranges[0].reading,'こんにち')
})

test('AI が表記内の送り仮名を落としたら拒む。区切り文字があっても手動操作は続く',async()=>{
 const make=raw=>new Session(parseSource(raw),{spans:[{line:0,start:0,end:3,word:'行った',reading:'いった'}],guards:[[1,1]],warnings:[]})
 const s=make('行った')
 const r=await request(s,'en')
 await assert.rejects(acceptReply(s,answer(r,[[1,1,'行った','おこな'] ])))
 // 送り仮名 tail を含む未保護の単一 AI 案は一括承認の対象に残る。
 const verb=new Session(parseSource('行った'),{spans:[{line:0,start:0,end:2,word:'行っ',reading:'おこなっ'}],guards:[],warnings:[]})
 await acceptReply(verb,answer(await request(verb,'en'),[[1,1,'行った','いった']]))
 assert.equal(verb.items[0].merged,false)
 assert.equal(verb.batchable.length,1)
 verb.batch()
 assert.equal(verb.remaining,0)
 const collision=make('行った〈3|')
 await assert.rejects(request(collision,'ja'))
 assert(collision.output().includes('</ruby>った'))
})

test('通常の pre 内の親文字とルビを両言語の依頼から除く',async()=>{
 const raw='駅\n>|\n秘密\n<ruby>澪<rt>みお</rt></ruby>\n<ruby class="furigana-auto">雷<rt>かみなり</rt></ruby>\n|<\n空'
 const doc=parseSource(raw,'notation')
 const session=new Session(doc,{spans:[],guards:[],warnings:[]})
 for(const lang of ['ja','en']){
   const {text}=await request(session,lang)
   assert.doesNotMatch(text,/秘密|澪|雷|かみなり|みお/)
   assert.match(text,/駅[\s\S]*空/)
 }
 assert.equal(session.output(),raw)
})

function station(guards=[[1,3]]){
 const spans=[['日本橋',0,3,'にほんばし'],['駅',3,4,'えき'],['雨',5,6,'あめ']].map(([word,start,end,reading])=>({line:0,word,start,end,reading}))
 return new Session(parseSource('日本橋駅。雨'),{spans,guards,warnings:[],places:[{index:0,readings:['にほんばし','にっぽんばし']}]})
}
const merged=[1,2,'日本橋駅','にっぽんばしえき']
async function send(s,rows){
 const r=await request(s,'ja')
 assert.equal(r.code,(await request(s,'en')).code)
 await acceptReply(s,answer(r,rows))
}
test('空回答、別の語、地名単独、結合提案でも地名の選択は個別に保つ',async()=>{
 // guards に含まれる「雨」への変更は一括承認できない。
 const guarded=station()
 await send(guarded,[[3,3,'雨','あま']])
 assert.equal(guarded.batchable.length,0)
 const s=station([[1,2]])
 await send(s,[])
 assert.equal(s.remaining,2)
 await send(s,[[3,3,'雨','あま']])
 assert.equal(s.batchable.length,1)
 s.batch()
 assert.equal(s.remaining,1)
 await send(s,[merged,[3,3,'雨','あめ']])
 assert.equal(s.batchable.length,0)
 const i=s.items[0]
 assert(i.merged)
 assert.deepEqual(i.candidates,[])
 assert.deepEqual(i.ambiguities.map(p=>p.word),['日本橋'])
 s.batch()
 assert.equal(s.remaining,2)
 s.choose(s.items[1],'keep')
 s.choose(i,'keep')
 assert.throws(()=>s.output())
 const place=s.items.find(x=>x.action==='pending')
 assert.deepEqual(place.candidates,['にほんばし','にっぽんばし'])
 await send(s,[[1,1,'日本橋','にっぽんばし']])
 assert(s.items[0].reasons.includes('place'))
 assert.deepEqual(s.items[0].candidates,place.candidates)
 assert.equal(s.batchable.length,0)
 s.choose(s.items[0],'custom:にっぽんばし')
 assert.match(s.output(),/日本橋<rt>にっぽんばし/)
 await send(s,[merged.map((v,i)=>i===3?'にほんばしえき':v)])
 assert.equal(s.batchable.length,0)
 s.choose(s.items[0],'keep')
 assert.match(s.output(),/にっぽんばし/)
})
test('結合の承認、手入力、省略は全範囲の判断。部分修正時は元の項目に戻す',async()=>{
 for(const action of ['use','custom:にほんばしえき','omit']){
   const s=station()
   await send(s,[merged])
   assert.equal(s.batchable.length,0)
   s.choose(s.items[0],action)
   assert.equal(s.remaining,0)
   assert.equal(s.output().includes('日本橋駅<rt>'),action!=='omit')
 }
 const s=station()
 await send(s,[merged])
 s.edit(s.ranges[1],'えき')
 assert.equal(s.remaining,1)
 assert.equal(s.items.find(i=>i.action==='pending').row[2],'日本橋')
})

test('結合案を断った後も、以前に維持した駅の読みを一括変更しない',async()=>{
 const s=station()
 const other=[2,2,'駅','うまや']
 await send(s,[other])
 s.choose(s.items[0],'keep')
 await send(s,[merged])
 s.choose(s.items[0],'keep')
 await send(s,[other])
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.remaining,2)
})

test('画像の前後は依頼に含め、画像をまたぐ提案は拒む',async()=>{
 const raw='雪[f:id:sample:20260101000000j:plain:alt=非公開:title=秘密]駅'
 const s=new Session(parseSource(raw,'notation'),{spans:['雪','駅'].map((word,line)=>({word,line,start:0,end:1,reading:line?'えき':'ゆき'})),guards:[[1,2]],warnings:[]})
 for(const lang of ['en','ja']){
   const r=await request(s,lang)
   assert.match(r.text,/雪[\s\S]*駅/)
   assert.doesNotMatch(r.text,/非公開|秘密|f:id:/)
   await assert.rejects(acceptReply(s,answer(r,[[1,2,'雪駅','ゆきのえき']])))
 }
})

test('辛いと人気の四例では空回答でも四箇所を確認し、選んだ二箇所だけ直す',async()=>{
 const {analyzeLocal,confirmVowels}=await import('../src/local/reading-evidence.js')
 const {readyAnalyzers}=await import('./node-analyze.js')
 const doc=parseSource('辛い唐辛子。\n仕事が辛い。\n人気のない夜道。\n人気のある歌手。')
 const s=new Session(doc,confirmVowels(analyzeLocal(doc.text,doc.locked,await readyAnalyzers())))
 assert.equal(s.remaining,4)
 await send(s,[])
 assert.equal(s.remaining,4)
 await send(s,[[1,2,'辛い唐辛子','からいとうがらし'],[5,5,'人気','?'],[8,8,'歌手','うたいて']])
 // 保護語「歌手」への変更は一括承認に含めない。
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.remaining,5)
 for(const i of s.items.filter(x=>x.source==='ai'&&x.action==='pending'))s.choose(i,'keep')
 await send(s,[[1,1,'辛い','からい'],[5,5,'人気','ひとけ']])
 assert.equal(s.remaining,4)
 assert.equal(s.batchable.length,0)
 for(const i of s.items.filter(i=>i.action==='pending')){
   assert(i.reasons.includes('common'))
   assert.equal(i.candidates.length,2)
   s.choose(i,i.source==='ai'?'use':'keep')
 }
 assert.match(s.output(),/辛<rt>から.*\n.*辛<rt>つら.*\n.*人気<rt>ひとけ.*\n.*人気<rt>にんき/)
})
