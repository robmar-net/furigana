import assert from 'node:assert/strict'
import test from 'node:test'
import {analyzeText} from '../src/analysis-core.js'
import {review} from '../src/review.js'
import {Session,target} from '../src/local/session.js'
import {parseSource,removeGenerated} from '../src/local/source.js'
import {readReview,saveReview} from '../src/local/recovery.js'
test('同じ語の一方を直し、再度追加しても変更せず全解除できる',()=>{
 const raw='日本橋。日本橋。'
 const s=new Session(parseSource(raw),{spans:[0,4].map(start=>({line:0,start,end:start+3,word:'日本橋',reading:'にほんばし'})),guards:[[1,2]],warnings:[],places:[0,1].map(index=>({index,readings:["にほんばし","にっぽんばし"]}))})
 // 旧版の確認件数を変えず、単一ファイル版では地名ごとに確認する。
 assert.equal(review(s.job,[]).length,0)
 assert.equal(s.remaining,2)
 s.proposals(s.snapshot().job,[])
 assert.equal(s.remaining,2)
 s.choose(s.items[0],'keep')
 assert.throws(()=>s.output())
 s.edit(s.ranges[1],'にっぽんばし')
 assert(s.output().includes('にほんばし'))
 assert(s.output().includes('にっぽんばし'))
 const doc=parseSource(s.output())
 const opened=new Session(doc,{spans:[],guards:[],warnings:[]})
 assert.equal(opened.output(),s.output())
 opened.edit(opened.ranges[0],null)
 assert.equal(opened.output().match(/<ruby /g).length,1)
 assert.equal(removeGenerated(parseSource(opened.output())),raw)
})
test('未知語、数字、失敗行は AI を使わなくても確認する',()=>{
 const s=new Session(parseSource('四月。𠮷。\n空'),{spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:3,end:4,word:'𠮷',reading:'?'}],guards:[[1,1]],warnings:[{line:1,kind:'baseline'}]})
 assert.equal(s.remaining,3)
 assert.throws(()=>s.output())
 s.choose(s.items[0],'keep')
 s.edit(s.ranges[1],'よし')
 assert.equal(s.remaining,1)
 s.choose(s.items[2],'ack')
 s.edit({line:1,start:0,end:1,word:'空'},'そら')
 assert(s.output().includes('そら'))
 assert.throws(()=>s.edit(s.ranges[0],'<b>'))
})

test('辞書の照合失敗は現在の読みを保持し、手動ルビの警告も消さない',()=>{
 const s=new Session(parseSource('<ruby>町<rt>まち</rt></ruby>三田'),{
   spans:[{line:1,start:0,end:2,word:'三田',reading:'みた'}],guards:[[1,1]],warnings:[],places:[{index:0,readings:[]}]})
 assert.deepEqual(s.items[0].reasons.sort(),['context','placeLookup'])
 assert.deepEqual(s.items[0].candidates,[])
 assert.throws(()=>s.output())
 s.choose(s.items[0],'keep')
 assert.match(s.output(),/三田<rt>みた/)
})

test('一文字の別読み、助数詞、照合失敗と行警告は残し、同じ箇所は一度だけ聞く',()=>{
 const spans=['一','冊','角','方'].map((word,start)=>({word,start,line:0,end:start+1,reading:['いち','さつ','かど','かた'][start]}))
 const s=new Session(parseSource('一冊角方'),{spans,guards:[[1,2],[4,4]],warnings:[{line:0,kind:'baseline'}],
   common:[{index:2,readings:['かど','つの']},{index:3,readings:[]}]})
 assert.equal(s.remaining,4)
 assert.deepEqual(s.items[1].reasons,['unconfirmed','common'])
 assert.deepEqual(s.items[2].reasons,['commonLookup'])
 assert.deepEqual(s.items[0].reasons,['number'])
 s.choose(s.items[1],'omit')
 assert.equal(s.remaining,3)
 assert.throws(()=>s.output())
})

test('currentJob が guards の位置を保ち、保護語への AI 提案を batch から除外する',()=>{
 const s=new Session(parseSource('東京。映画、雨'),{
  spans:[{line:0,start:3,end:5,word:'映画',reading:'えいが'},{line:0,start:6,end:7,word:'雨',reading:'あめ'}],
  guards:[[1,1]],warnings:[]
 })
 assert.deepEqual(s.currentJob().guards,[[1,1]])
 s.edit({line:0,start:0,end:2,word:'東京'},'とうきょう')
 assert.deepEqual(s.currentJob().guards,[[2,2]])
 s.proposals(s.snapshot().job,[[2,2,'映画','かつどう']])
 assert.equal(s.items[0].flag,true)
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.ranges[1].reading,'えいが')
 // 保護語より前の二範囲を手動で結合しても、保護語の guards 番号が正しく詰まる。
 const merged=new Session(parseSource('日本橋駅。映画'),{
  spans:[['日本',0,2,'にほん'],['橋',2,3,'はし'],['駅',3,4,'えき'],['映画',5,7,'えいが']].map(([word,start,end,reading])=>({line:0,word,start,end,reading})),
  guards:[[3,4]],warnings:[]
 })
 assert.deepEqual(merged.currentJob().guards,[[3,4]])
 merged.edit({line:0,start:0,end:3,word:'日本橋'},'にほんばし')
 assert.deepEqual(merged.currentJob().guards,[[2,3]])
 merged.edit(merged.ranges[1],'うまや')
 assert.deepEqual(merged.currentJob().guards,[[3,3]])
})

test('結合提案は元のリスクを復元し、送り仮名付きの単一案と解決済み範囲は結合扱いにしない',()=>{
 // 未知語を含む結合案は originals を保持し、却下時に未知語確認を復元する。
 const unknown=new Session(parseSource('𠮷駅'),{
  spans:[{line:0,start:0,end:1,word:'𠮷',reading:'?'},{line:0,start:1,end:2,word:'駅',reading:'えき'}],
  guards:[[2,2]],warnings:[]
 })
 unknown.proposals(unknown.snapshot().job,[[1,2,'𠮷駅','よしえき']])
 assert.equal(unknown.items[0].merged,true)
 assert.equal(unknown.items[0].originals.length,1)
 assert.equal(unknown.batchable.length,0)
 assert(unknown.items[0].reasons.includes('unknown'))
 unknown.choose(unknown.items[0],'keep')
 assert.equal(unknown.remaining,1)
 assert.equal(unknown.items[0].row[2],'𠮷')
 // 数字表現と手動ルビ直後の文脈リスクも結合却下時に復元する。
 const num=new Session(parseSource('一冊駅'),{
  spans:[{line:0,start:0,end:1,word:'一',reading:'いち'},{line:0,start:1,end:2,word:'冊',reading:'さつ'},{line:0,start:2,end:3,word:'駅',reading:'えき'}],
  guards:[[1,3]],warnings:[]
 })
 num.proposals(num.snapshot().job,[[1,3,'一冊駅','いっさつえき']])
 assert.equal(num.items[0].merged,true)
 num.choose(num.items[0],'keep')
 assert.equal(num.remaining,1)
 assert.equal(num.items[0].row[2],'一冊')
 const ctx=new Session(parseSource('<ruby>町<rt>まち</rt></ruby>駅空'),{
  spans:[{line:1,start:0,end:1,word:'駅',reading:'えき'},{line:1,start:1,end:2,word:'空',reading:'そら'}],
  guards:[[1,2]],warnings:[]
 })
 ctx.proposals(ctx.snapshot().job,[[1,2,'駅空','うまやそら']])
 assert.equal(ctx.items[0].merged,true)
 ctx.choose(ctx.items[0],'keep')
 assert.equal(ctx.remaining,1)
 assert.equal(ctx.items[0].row[2],'駅')
 // 送り仮名 tail を持つ単一範囲の AI 修正は結合扱いにせず batchable に残す。
 const verb=new Session(parseSource('行った'),{
  spans:[{line:0,start:0,end:2,word:'行っ',reading:'おこなっ'}],guards:[],warnings:[]
 })
 verb.proposals(verb.snapshot().job,[[1,1,'行った','いった']])
 assert.equal(verb.items[0].merged,false)
 assert.equal(verb.batchable.length,1)
 // 元の項目がすべて解決済みなら再提案は merged にならず、omission 理由も消えない。
 const place=new Session(parseSource('日本橋駅'),{
  spans:[{line:0,start:0,end:3,word:'日本橋',reading:'にほんばし'},{line:0,start:3,end:4,word:'駅',reading:'えき'}],
  guards:[[1,2]],warnings:[],places:[{index:0,readings:['にほんばし','にっぽんばし']}]
 })
 place.proposals(place.snapshot().job,[[1,2,'日本橋駅','?']])
 assert.equal(place.items[0].merged,true)
 assert(place.items[0].reasons.includes('omission'))
 assert(place.items[0].reasons.includes('place'))
 place.choose(place.items[0],'keep')
 place.choose(place.items[0],'keep')
 assert.equal(place.remaining,0)
 place.proposals(place.snapshot().job,[[1,2,'日本橋駅','にっぽんばしえき']])
 assert.equal(place.items[0].merged,false)
 assert.equal(place.items[0].originals,undefined)
})

test('Omit 後の部分編集・複数範囲数字の分割・大きな文書での検証を正しく扱う',async()=>{
 // Omit 済みの非生成範囲は部分編集できるが、未編集の未知語範囲は overlap のまま拒む。
 const omitted=new Session(parseSource('日本橋'),{
  spans:[{line:0,start:0,end:3,word:'日本橋',reading:'にほんばし'}],guards:[],warnings:[]
 })
 omitted.choose(omitted.items[0],'omit')
 assert.doesNotThrow(()=>omitted.edit({line:0,start:0,end:2,word:'日本'},'にほん'))
 assert.equal(omitted.output(),'<ruby class="furigana-auto">日本<rt>にほん</rt></ruby>橋')
 const untouched=new Session(parseSource('𠮷橋'),{
  spans:[{line:0,start:0,end:2,word:'𠮷橋',reading:'?'}],guards:[],warnings:[]
 })
 assert.throws(()=>untouched.edit({line:0,start:0,end:1,word:'𠮷'},'よし'),e=>e.reason==='overlap')
 // 複数範囲の数字表現を部分編集すると、残りの漢字部分が pending として置き換わる。
 const dateAnalysis={
  spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:2,end:4,word:'一日',reading:'いちにち'}],
  guards:[[1,2]],warnings:[]
 }
 const date=new Session(parseSource('四月一日'),dateAnalysis)
 date.edit(date.ranges[0],'よんがつ')
 assert.equal(date.items.length,1)
 assert.equal(date.remaining,1)
 const rest=date.items[0]
 assert.equal(rest.source,'baseline')
 assert.equal(rest.action,'pending')
 assert.equal(rest.start,2)
 assert.equal(rest.end,4)
 assert.equal(rest.row[2],'一日')
 assert.equal(rest.before,'いちにち')
 assert.equal(rest.left,'四月')
 assert.equal(rest.right,'')
 assert.equal(target(rest),JSON.stringify(['baseline',0,2,4,[1,2,'一日','?'],undefined]))
 const saved=await saveReview(date,'v0.4.0')
 const restored=await readReview(saved,'v0.4.0').restore(dateAnalysis)
 restored.choose(restored.items[0],'custom:ついたち')
 assert.equal(restored.output(),'<ruby class="furigana-auto">四月<rt>よんがつ</rt></ruby><ruby class="furigana-auto">一日<rt>ついたち</rt></ruby>')
 // 残りに漢字がない数字表現は、漢字側の手動編集で完了する。
 const count=new Session(parseSource('12人'),{
  spans:[{line:0,start:0,end:2,word:'12',reading:'-'},{line:0,start:2,end:3,word:'人',reading:'にん'}],
  guards:[[1,2]],warnings:[]
 })
 count.edit(count.ranges[1],'じん')
 assert.equal(count.remaining,0)
 assert.equal(count.output(),'12<ruby class="furigana-auto">人<rt>じん</rt></ruby>')
 // 大きな原文でも各編集が全文字列を再生成せずに完了する。
 const largeRaw='<p>'+'駅'.repeat(200)+'</p><div hidden>'+'x'.repeat(3000000)+'</div>'
 const largeDoc=parseSource(largeRaw)
 const large=new Session(largeDoc,{
  spans:Array.from({length:200},(_,i)=>({line:0,start:i,end:i+1,word:'駅',reading:'えき'})),
  guards:[[1,200]],warnings:[]
 })
 const started=Date.now()
 for(let i=0;i<200;i++)large.edit({line:0,start:i,end:i+1,word:'駅'},'うまや')
 assert(Date.now()-started<2000)
 assert.equal(large.output().match(/うまや/g).length,200)
})

test('AI 省略への use を拒否し、歴史的仮名の手動編集と NFD 送り仮名を受け入れる',()=>{
 const omit=new Session(parseSource('駅'),{
  spans:[{line:0,start:0,end:1,word:'駅',reading:'えき'}],guards:[],warnings:[]
 })
 omit.proposals(omit.snapshot().job,[[1,1,'駅','?']])
 assert.throws(()=>omit.choose(omit.items[0],'use'),e=>e.reason==='invalid')
 assert.equal(omit.items[0].action,'pending')
 const classic=new Session(parseSource('思ふ'),{
  spans:[{line:0,start:0,end:2,word:'思ふ',reading:'おもふ'}],guards:[[1,1]],warnings:[]
 })
 assert.doesNotThrow(()=>classic.edit(classic.ranges[0],'おもう'))
 assert.equal(classic.output(),'<ruby class="furigana-auto">思ふ<rt>おもう</rt></ruby>')
 // 範囲内の NFD 送り仮名でも proposals の suffix 検証と choose の tail 検証が機能する。
 const nfdSuffix=new Session(parseSource('食へ\u3099る'),{
  spans:[{line:0,start:0,end:4,word:'食へ\u3099る',reading:'くべる'}],guards:[],warnings:[]
 })
 assert.throws(()=>nfdSuffix.proposals(nfdSuffix.snapshot().job,[[1,1,'食へ\u3099る','たべ']]),e=>e.reason==='ending')
 nfdSuffix.proposals(nfdSuffix.snapshot().job,[[1,1,'食へ\u3099る','たべる']])
 nfdSuffix.choose(nfdSuffix.items[0],'use')
 assert.equal(nfdSuffix.output(),'<ruby class="furigana-auto">食<rt>た</rt></ruby>へ\u3099る')
 const nfd=new Session(parseSource('食へ\u3099る'),{
  spans:[{line:0,start:0,end:1,word:'食',reading:'しょく'}],guards:[],warnings:[]
 })
 nfd.proposals(nfd.snapshot().job,[[1,1,'食へ\u3099る','たべる']])
 nfd.items[0].tail='へ\u3099る'
 assert.throws(()=>nfd.choose(nfd.items[0],'custom:たべ'),e=>e.reason==='ending')
 nfd.choose(nfd.items[0],'use')
 assert.equal(nfd.output(),'<ruby class="furigana-auto">食<rt>た</rt></ruby>へ\u3099る')
})

test('NFD 仮名・IVS・〆・全角複数桁数字を解析から AI 提案・手動確定・出力往復まで一貫して扱う',()=>{
 const raw='<p>食へ\u3099ると葛\u{E0100}飾と〆切と１２人</p>'
 const doc=parseSource(raw,'html')
 const base={tokenize:s=>{
   assert.equal(s,'食べると葛飾と〆切と１２人')
   return [
     {surface_form:'食',reading:'ショク',pronunciation:'ショク'},
     {surface_form:'べ',reading:'ベ',pronunciation:'ベ'},
     {surface_form:'る',reading:'ル',pronunciation:'ル'},
     {surface_form:'と',reading:'ト',pronunciation:'ト'},
     {surface_form:'葛飾',reading:'クズカザリ',pronunciation:'クズカザリ'},
     {surface_form:'と',reading:'ト',pronunciation:'ト'},
     {surface_form:'〆切',reading:'シメキリ',pronunciation:'シメキリ'},
     {surface_form:'と',reading:'ト',pronunciation:'ト'},
     {surface_form:'１',reading:'イチ',pronunciation:'イチ'},
     {surface_form:'２',reading:'ニ',pronunciation:'ニ'},
     {surface_form:'人',reading:'ニン',pronunciation:'ニン'}
   ]
 }}
 const analysis=analyzeText(doc.text,doc.locked,{base,comparison:{tokenize:()=>[]}})
 const s=new Session(doc,analysis)
 // analyzeText が全角数字「１２」をまとめ、review/Session が助数詞「１２人」を生成する。
 assert(s.items.some(i=>i.row[2]==='１２人'&&i.reasons.includes('number')))
 assert.throws(()=>s.proposals(s.snapshot().job,[[1,1,'食へ\u3099る','しょくべる']]))
 s.proposals(s.snapshot().job,[
   [1,1,'食へ\u3099る','たべる'],
   [2,2,'葛\u{E0100}飾','かつしか'],
   [3,3,'〆切','しめぎり']
 ])
 assert.equal(s.items[0].merged,false)
 assert.equal(s.batchable.length,3)
 assert.throws(()=>s.choose(s.items[0],'custom:たべ'),e=>e.reason==='ending')
 s.batch()
 const num=s.items.find(i=>i.action==='pending')
 assert.equal(num.row[2],'１２人')
 s.choose(num,'custom:じゅうににん')
 const out=s.output()
 assert(out.includes('<ruby class="furigana-auto">食<rt>た</rt></ruby>へ\u3099る'))
 assert(out.includes('<ruby class="furigana-auto">葛\u{E0100}飾<rt>かつしか</rt></ruby>'))
 assert(out.includes('<ruby class="furigana-auto">〆切<rt>しめぎり</rt></ruby>'))
 assert(out.includes('<ruby class="furigana-auto">１２人<rt>じゅうににん</rt></ruby>'))
 assert.equal(removeGenerated(parseSource(out,'html')),raw)
})

test('送り仮名付き単一案の一括出力・Omit 往復と生成ルビ保護・複数範囲数字の左側分割・歴史的仮名の custom 確定を守る',async()=>{
 // 未保護の送り仮名付き単一案は batch() で適用でき、保護語なら batchable から外れる。
 const openVerb=new Session(parseSource('行った'),{
   spans:[{line:0,start:0,end:2,word:'行っ',reading:'おこなっ'}],guards:[],warnings:[]
 })
 openVerb.proposals(openVerb.snapshot().job,[[1,1,'行った','いった']])
 assert.equal(openVerb.items[0].merged,false)
 assert.equal(openVerb.batchable.length,1)
 openVerb.batch()
 assert.equal(openVerb.output(),'<ruby class="furigana-auto">行<rt>い</rt></ruby>った')
 const guardedVerb=new Session(parseSource('行った'),{
   spans:[{line:0,start:0,end:2,word:'行っ',reading:'おこなっ'}],guards:[[1,1]],warnings:[]
 })
 guardedVerb.proposals(guardedVerb.snapshot().job,[[1,1,'行った','いった']])
 assert.equal(guardedVerb.items[0].merged,false)
 assert.equal(guardedVerb.batchable.length,0)
 // 非生成範囲の Omit→部分編集は recovery 往復でき、生成ルビは Omit 後も部分編集を拒む。
 const omitAnalysis={spans:[{line:0,start:0,end:3,word:'日本橋',reading:'にほんばし'}],guards:[],warnings:[]}
 const omitted=new Session(parseSource('日本橋'),omitAnalysis)
 omitted.choose(omitted.items[0],'omit')
 omitted.edit({line:0,start:0,end:2,word:'日本'},'にほん')
 const restoredOmit=await readReview(await saveReview(omitted,'v0.4.0'),'v0.4.0').restore(omitAnalysis)
 assert.equal(restoredOmit.output(),'<ruby class="furigana-auto">日本<rt>にほん</rt></ruby>橋')
 const ownedDoc=parseSource('<ruby class="furigana-auto">日本橋<rt>にほんばし</rt></ruby>')
 const ownedSession=new Session(ownedDoc,{spans:[],guards:[],warnings:[]},'edit')
 ownedSession.edit(ownedSession.ranges[0],null)
 assert.throws(()=>ownedSession.edit({line:0,start:0,end:2,word:'日本'},'にほん'))
 ownedSession.edit({line:0,start:0,end:3,word:'日本橋'},'にっぽんばし')
 assert.equal(ownedSession.output(),'<ruby class="furigana-auto">日本橋<rt>にっぽんばし</rt></ruby>')
 // 右側や中央を部分編集すると左側の未決部分も残る。
 const dateRight=new Session(parseSource('四月一日'),{
   spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:2,end:4,word:'一日',reading:'いちにち'}],
   guards:[[1,2]],warnings:[]
 })
 dateRight.edit(dateRight.ranges[1],'ついたち')
 assert.deepEqual(dateRight.items.map(i=>[i.row[2],i.start,i.end,i.action]),[['四月',0,2,'pending']])
 const threePart=new Session(parseSource('一年二月三日'),{
   spans:[
     {line:0,start:0,end:2,word:'一年',reading:'いちねん'},
     {line:0,start:2,end:4,word:'二月',reading:'にがつ'},
     {line:0,start:4,end:6,word:'三日',reading:'みっか'}
   ],
   guards:[[1,3]],warnings:[]
 })
 threePart.edit(threePart.ranges[1],'ふたつき')
 assert.deepEqual(threePart.items.map(i=>[i.row[2],i.start,i.end,i.action]),[['一年',0,2,'pending'],['三日',4,6,'pending']])
 // tail を持たない基準項目では custom: でも歴史的仮名遣いを確定できる。
 const classic=new Session(parseSource('思ふ'),{
   spans:[{line:0,start:0,end:2,word:'思ふ',reading:'おもふ'}],guards:[],warnings:[]
 })
 classic.choose(classic.items[0],'custom:おもう')
 assert.equal(classic.output(),'<ruby class="furigana-auto">思ふ<rt>おもう</rt></ruby>')
})

test('Omit 後に部分編集した子範囲への AI 提案には元の地名候補を付けない',()=>{
 const s=new Session(parseSource('日本橋'),{
   spans:[{line:0,start:0,end:3,word:'日本橋',reading:'にほんばし'}],
   guards:[[1,1]],warnings:[],places:[{index:0,readings:['にほんばし','にっぽんばし']}]
 })
 s.choose(s.items[0],'omit')
 s.edit({line:0,start:0,end:2,word:'日本'},'にほん')
 s.proposals(s.snapshot().job,[[1,1,'日本','にっぽん']])
 const item=s.items[0]
 assert.equal(item.merged,false)
 assert.deepEqual(item.candidates,[])
 assert(item.reasons.includes('place'))
 assert.equal(s.batchable.length,0)
})
