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
 s.batch()
 assert.equal(s.remaining,1)
 s.choose(s.items.find(x=>x.action==='pending'),'omit')
 assert(s.output().includes('こんにち'))
 assert(!s.output().includes('あめ'))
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
