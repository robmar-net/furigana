import assert from 'node:assert/strict'
import test from 'node:test'
import {Session} from '../src/local/session.js'
import {request,acceptReply} from '../src/local/exchange.js'
import {parseSource} from '../src/local/source.js'

function session(tag='p'){
 const raw='<'+tag+'>今日、雨、𠮷</'+tag+'><script>秘密</script>'
 return new Session(parseSource(raw),{
   spans:[
     {line:0,start:0,end:2,word:'今日',reading:'きょう'},
     {line:0,start:3,end:4,word:'雨',reading:'あめ'},
     {line:0,start:5,end:6,word:'𠮷',reading:'?'}
   ],
   guards:[[1,1]],warnings:[],analyzers:['a']
 })
}
const answer=(r,rows)=>JSON.stringify([r.code,r.end,rows])

test('言語切替、クリップボード向け指示文、空回答、保護、正規化後の採用を検証する',async()=>{
 const s=session(),en=await request(s,'en'),ja=await request(s,'ja')
 assert.equal(en.code,ja.code)
 assert.deepEqual(en.marker,['〈','〉'])
 assert.deepEqual(ja.marker,['〈','〉'])
 assert.notEqual(en.prompt,ja.prompt)
 assert.doesNotMatch(ja.prompt,/添付ファイル|ダウンロードできる形で/)
 assert.doesNotMatch(en.prompt,/attachment|downloadable corrections file/i)
 assert.match(ja.text,/行った.*辛い.*人気|同形異音語/)
 assert.match(ja.text,/日本橋/)
 assert.match(ja.text,/省略/)
 assert.match(en.text,/homographs/i)
 assert.match(en.text,/日本橋/)
 assert.match(en.text,/omitted/i)
 assert(!en.text.includes('秘密'))
 assert.deepEqual(await acceptReply(s,answer(en,[])),{appliedCount:0,skipped:[]})
 assert.equal(s.remaining,1)

 const r=await request(s,'en')
 const applied=await acceptReply(s,answer(r,[[1,1,' 今日 ',' コンニチ '],[2,2,'雨','?']]))
 assert.deepEqual(applied,{appliedCount:2,skipped:[]})
 assert.equal(s.remaining,3)
 // 保護語「今日」への AI 提案は一括承認できない。
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.remaining,3)
 // カタカナと余白を正規化した提案を use でそのまま確定できる。
 s.choose(s.items[0],'use')
 s.choose(s.items.find(x=>x.row[2]==='雨'),'omit')
 s.choose(s.items.find(x=>x.row[2]==='𠮷'),'keep')
 assert(s.output().includes('今日<rt>こんにち</rt>'))
 assert(!s.output().includes('あめ'))

 // 未保護の「雨」への AI 提案は一括承認できる。
 const open=session()
 await acceptReply(open,answer(await request(open,'en'),[[2,2,'雨','あま']]))
 assert.equal(open.batchable.length,1)
 open.batch()
 assert.equal(open.remaining,1)
 assert(open.output().includes('あま'))
})

test('マーカー衝突時に4組の区切り文字を順に選び、全衝突時のみ marker を投げる',async()=>{
 const make=raw=>new Session(parseSource(raw),{spans:[{line:0,start:0,end:1,word:'駅',reading:'えき'}],guards:[[1,1]],warnings:[]})
 const r1=await request(make('駅〈3|'),'ja')
 assert.deepEqual(r1.marker,['⟪','⟫'])
 assert(r1.text.includes('⟪1|駅|えき⟫'))
 assert(r1.text.includes('⟪番号|表記|読み⟫'))
 const r2=await request(make('駅〈3|⟪1|'),'en')
 assert.deepEqual(r2.marker,['⟦','⟧'])
 assert(r2.text.includes('⟦1|駅|えき⟧'))
 assert(r2.text.includes('⟦ID|surface|reading⟧'))
 const r3=await request(make('駅〈3|⟪1|⟦2|'),'ja')
 assert.deepEqual(r3.marker,['⦃','⦄'])
 assert(r3.text.includes('⦃1|駅|えき⦄'))
 const allCollide=make('駅〈3|⟪1|⟦2|⦃4|')
 await assert.rejects(request(allCollide,'ja'),e=>e.reason==='marker')
 assert(allCollide.output().includes('駅<rt>えき</rt>'))
})

test('前後の説明文、3/4 バッククォート、全角括弧、引用テンプレートから安全に JSON を抽出する',async()=>{
 const variants=[
   (r,rows)=>'確認しました。以下が修正です。\n'+answer(r,rows)+'\n以上です。',
   (r,rows)=>'```json\r\n'+answer(r,rows)+'\r\n```',
   (r,rows)=>'```json'+answer(r,rows)+'```',
   (r,rows)=>'````json\n'+answer(r,rows)+'\n````',
   (r,rows)=>'````json'+answer(r,rows)+'````',
   (r,rows)=>'````text\n```json\nメモ\n```\n'+answer(r,rows)+'\n````',
   (r,rows)=>'結果:\r\n［'+JSON.stringify(r.code)+','+JSON.stringify(r.end)+',［［2,2,"雨","あま"］］］',
   (r,rows)=>'24" display で確認し [context を読みました。\n'+answer(r,rows),
   (r,rows)=>'テンプレート: '+JSON.stringify([r.code,'END_CODE',[]])+'\n返答:\n```json\n'+answer(r,rows)+'\n```',
   (r,rows)=>answer(r,rows)+'\n再掲:\n'+answer(r,rows)
 ]
 for(const [idx,format] of variants.entries()){
   const s=session(),r=await request(s,'ja')
   const res=await acceptReply(s,format(r,[[2,2,'雨','あま']]))
   assert.deepEqual(res,{appliedCount:1,skipped:[]},'variant '+idx)
   assert.equal(s.items[0].row[3],'あま','variant '+idx)
 }
 // 文字列内の ]・全角括弧・エスケープ済み引用符を括弧対応と誤認せずそのまま保つ。
 const quoted=session(),qr=await request(quoted,'ja')
 const withEscaped=await acceptReply(quoted,'前置き ［'+JSON.stringify(qr.code)+','+JSON.stringify(qr.end)+',［［2,2,"雨］]\\\"\\\\","あま"］,［2,2,"雨","あま"］］］ 後置き')
 assert.deepEqual(withEscaped,{appliedCount:1,skipped:[{row:1,reason:'surface'}]})
 assert.equal(quoted.items[0].row[3],'あま')
})

test('形式不正、サイズ超過、不一致、競合する二重回答を原子的に拒否する',async()=>{
 const s=session(),r=await request(s,'ja')
 await assert.rejects(acceptReply(s,'x'.repeat(2000001)),e=>e.reason==='size')
 for(const badJson of ['','[]','["only", "two"]','["L1-x","e","not-array"]','["'+r.code+'","'+r.end+'",[[1,1,"今日"']){
   await assert.rejects(acceptReply(s,badJson),e=>e.reason==='json')
   assert.equal(s.remaining,1)
 }
 const conflict=answer(r,[[2,2,'雨','あま']])+'\n'+answer(r,[[2,2,'雨','う']])
 for(const badMatch of [
   answer({...r,end:'wrong'},[]),
   answer({...r,code:'L1-wrong'},[]),
   JSON.stringify([123,r.end,[]]),
   JSON.stringify([r.code,'END_CODE',[]]),
   conflict
 ]){
   await assert.rejects(acceptReply(s,badMatch),e=>e.reason==='mismatch')
   assert.equal(s.remaining,1)
 }
 await assert.rejects(acceptReply(session('b'),answer(r,[])),e=>e.reason==='mismatch')
 await assert.rejects(acceptReply(s,'あ'.repeat(666667)),e=>e.reason==='size')
})

test('多数の未閉配列と長大な文字列を含む約 2 MB の敵対的回答でも線形時間内で json エラーとして拒否する',async()=>{
 const s=session()
 await request(s,'ja')
 const core='["\\"'.repeat(256)+'a'.repeat(1_990_000)
 for(const payload of ['```json\n'+core+'\n```',core]){
   const t0=performance.now()
   await assert.rejects(acceptReply(s,payload),e=>e.reason==='json')
   const elapsed=performance.now()-t0
   assert(elapsed<500,'elapsed '+Math.round(elapsed)+'ms')
 }
})

test('keep・ack 後も identity を保ち、edit・omit 後は無効化して手動省略を - で送る',async()=>{
 const raw='<p>今日、雨、𠮷</p>\n失敗行'
 const s=new Session(parseSource(raw),{
   spans:[
     {line:0,start:0,end:2,word:'今日',reading:'きょう'},
     {line:0,start:3,end:4,word:'雨',reading:'あめ'},
     {line:0,start:5,end:6,word:'𠮷',reading:'?'}
   ],
   guards:[[1,1]],warnings:[{line:1,kind:'baseline'}]
 })
 const r=await request(s,'ja')
 s.choose(s.items[0],'keep')
 s.choose(s.items[1],'ack')
 assert.equal(s.remaining,0)
 // keep / ack だけでは identity が変わらず、待機中の返答を受け入れられる。
 const afterKeep=await acceptReply(s,answer(r,[[2,2,'雨','あま']]))
 assert.deepEqual(afterKeep,{appliedCount:1,skipped:[]})
 s.choose(s.items[0],'keep')

 // 手動 edit 後は古い返答を mismatch で拒否する。
 const r2=await request(s,'ja')
 s.edit(s.ranges[0],'こんにち')
 await assert.rejects(acceptReply(s,answer(r2,[[1,1,'今日','きょう']])),e=>e.reason==='mismatch')

 // 手動 Omit は依頼本文で '-' として符号化され、再提案の before も '-' になる。
 const r3=await request(s,'ja')
 s.edit(s.ranges[0],null)
 await assert.rejects(acceptReply(s,answer(r3,[])),e=>e.reason==='mismatch')
 const r4=await request(s,'ja')
 assert(r4.text.includes('〈1|今日|-〉'))
 const afterOmit=await acceptReply(s,answer(r4,[[1,1,'今日','きょう']]))
 assert.deepEqual(afterOmit,{appliedCount:1,skipped:[]})
 assert.equal(s.items[0].before,'-')
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.ranges[0].reading,null)
})

test('部分受け入れで語尾落ちや重複だけを skipped に返し、結合案の復元と履歴保護を守る',async()=>{
 const s=session(),r=await request(s,'ja')
 const partial=await acceptReply(s,answer(r,[
   [1,1,'今日','こんにち'],
   [1,1,'今日','こんにち'],
   [2,2,'雪','ゆき'],
   [2,2,'雨','abc']
 ]))
 assert.deepEqual(partial,{
   appliedCount:1,
   skipped:[{row:2,reason:'overlap'},{row:3,reason:'surface'},{row:4,reason:'reading'}]
 })
 assert.equal(s.items[0].row[3],'こんにち')

 // 送り仮名落ちは例外ではなく skipped(ending) に返し、正しい送り仮名単一案は batchable に残す。
 const verb=new Session(parseSource('行った'),{spans:[{line:0,start:0,end:2,word:'行っ',reading:'おこなっ'}],guards:[],warnings:[]})
 const vr=await request(verb,'en')
 assert.deepEqual(await acceptReply(verb,answer(vr,[[1,1,'行った','おこな']])),{appliedCount:0,skipped:[{row:1,reason:'ending'}]})
 assert.deepEqual(await acceptReply(verb,answer(vr,[[1,1,'行った','いった']])),{appliedCount:1,skipped:[]})
 assert.equal(verb.items[0].merged,false)
 assert.equal(verb.batchable.length,1)
 verb.batch()
 assert.equal(verb.remaining,0)

 // 結合案を断った後も元の確認項目を復元し、以前に維持した語を一括変更しない。
 const ctxDoc=parseSource('<ruby>町<rt>まち</rt></ruby>駅空')
 const ctx=new Session(ctxDoc,{
   spans:[{line:1,start:0,end:1,word:'駅',reading:'えき'},{line:1,start:1,end:2,word:'空',reading:'そら'}],
   guards:[[2,2]],warnings:[]
 })
 const other=[2,2,'空','から']
 const merged=[1,2,'駅空','うまやそら']
 await acceptReply(ctx,answer(await request(ctx,'ja'),[other]))
 ctx.choose(ctx.items[0],'keep')
 await acceptReply(ctx,answer(await request(ctx,'ja'),[merged]))
 assert.equal(ctx.items[0].merged,true)
 ctx.choose(ctx.items[0],'keep')
 assert.equal(ctx.items.find(x=>x.action==='pending').row[2],'駅')
 await acceptReply(ctx,answer(await request(ctx,'ja'),[other]))
 assert.equal(ctx.batchable.length,0)
 ctx.batch()
 assert.equal(ctx.remaining,2)
})

test('通常の pre と画像の保護範囲を依頼から除き、画像をまたぐ提案は range でスキップする',async()=>{
 const rawPre='駅\n>|\n秘密\n<ruby>澪<rt>みお</rt></ruby>\n<ruby class="furigana-auto">雷<rt>かみなり</rt></ruby>\n|<\n空'
 const preSession=new Session(parseSource(rawPre,'notation'),{spans:[],guards:[],warnings:[]})
 for(const lang of ['ja','en']){
   const {text}=await request(preSession,lang)
   assert.doesNotMatch(text,/秘密|澪|雷|かみなり|みお/)
   assert.match(text,/駅[\s\S]*空/)
 }
 assert.equal(preSession.output(),rawPre)

 const rawImg='雪[f:id:sample:20260101000000j:plain:alt=非公開:title=秘密]駅'
 const imgSession=new Session(parseSource(rawImg,'notation'),{
   spans:['雪','駅'].map((word,line)=>({word,line,start:0,end:1,reading:line?'えき':'ゆき'})),
   guards:[[1,2]],warnings:[]
 })
 for(const lang of ['en','ja']){
   const r=await request(imgSession,lang)
   assert.match(r.text,/雪[\s\S]*駅/)
   assert.doesNotMatch(r.text,/非公開|秘密|f:id:/)
   assert.deepEqual(await acceptReply(imgSession,answer(r,[[1,2,'雪駅','ゆきのえき']])),{
     appliedCount:0,
     skipped:[{row:1,reason:'range'}]
   })
 }
})

test('辞書の未使用語を依頼に含めず、適用した読みだけを反映する',async()=>{
 const s=session(),list=new Map([['今日','こんにち'],['小鳥遊','たかなし']])
 const before=await request(s,'en')
 const v=s.dictionaryView(list),g=v.groups[0]
 assert.deepEqual(await request(s,'en'),before)
 s.applyDictionary(v,list,g,new Set(g.places))
 const after=await request(s,'en')
 assert.notEqual(after.code,before.code)
 assert.match(after.text,/今日\|こんにち/)
 assert.doesNotMatch(after.text,/小鳥遊|たかなし/)
})
