import assert from 'node:assert/strict'
import test from 'node:test'
import {analyzeText} from '../src/analysis-core.js'
import {review} from '../src/review.js'
import {Session} from '../src/local/session.js'
import {parseSource,removeGenerated} from '../src/local/source.js'

test('結合案を断ると元の語が辞書の選択対象に戻り、個別の keep 後には除外される',()=>{
 const s=new Session(parseSource('小鳥遊'),{spans:[
   {line:0,start:0,end:2,word:'小鳥',reading:'ことり'},
   {line:0,start:2,end:3,word:'遊',reading:'?'}
 ],guards:[[1,1]],warnings:[]})
 const dict=new Map([['小鳥遊','たかなし']])
 s.proposals(s.snapshot().job,[[1,2,'小鳥遊','たかなし']])
 s.choose(s.items[0],'keep')
 assert.equal(s.dictionaryView(dict).groups.length,1)
 s.choose(s.items[0],'keep')
 assert.equal(s.dictionaryView(dict).groups.length,0)
})

test('同じ語の一方を直し、再度開いて生成ルビを編集・全解除できる',()=>{
 const raw='日本橋。日本橋。'
 const s=new Session(parseSource(raw),{spans:[0,4].map(start=>({line:0,start,end:start+3,word:'日本橋',reading:'にほんばし'})),guards:[[1,2]],warnings:[]})
 assert.equal(review(s.job,[]).items.length,0)
 assert.equal(s.remaining,0)
 assert.deepEqual(s.proposals(s.snapshot().job,[]),{appliedCount:0,skipped:[]})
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

test('未知語、数字、文脈境界、失敗行は確認対象になり、未確定のままでも output できる',()=>{
 const s=new Session(parseSource('<ruby>前<rt>まえ</rt></ruby>駅。四月。𠮷。\n空'),{
   spans:[
     {line:1,start:0,end:1,word:'駅',reading:'えき'},
     {line:1,start:2,end:4,word:'四月',reading:'しがつ'},
     {line:1,start:5,end:6,word:'𠮷',reading:'?'}
   ],
   guards:[],warnings:[{line:2,kind:'baseline'}]
 })
 assert.equal(s.remaining,4)
 assert.deepEqual(s.items.map(i=>i.kind||i.reasons[0]),['context','number','unknown','baseline'])
 // 未確認が残っていても output() は例外を投げず、未知語「𠮷」と失敗行は素の文字列で出す。
 const draft=s.output()
 assert(draft.includes('<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'))
 assert(draft.includes('<ruby class="furigana-auto">四月<rt>しがつ</rt></ruby>'))
 assert(draft.includes('。𠮷。\n空'))
 s.choose(s.items[0],'keep')
 s.choose(s.items[1],'keep')
 s.edit(s.ranges[2],'よし')
 assert.equal(s.remaining,1)
 s.choose(s.items[3],'ack')
 s.edit({line:2,start:0,end:1,word:'空'},'そら')
 assert(s.output().includes('𠮷<rt>よし</rt>'))
 assert(s.output().includes('空<rt>そら</rt>'))
 assert.throws(()=>s.edit(s.ranges[0],'<b>'))
})

test('acceptRemaining が結合案の originals を展開しつつ全未決を安全に確定し、AI 変更を適用しない',()=>{
 const raw='仕事。𠮷駅。一冊空\n失敗行'
 const s=new Session(parseSource(raw),{
   spans:[
     {line:0,start:0,end:2,word:'仕事',reading:'しごと'},
     {line:0,start:3,end:4,word:'𠮷',reading:'?'},
     {line:0,start:4,end:5,word:'駅',reading:'えき'},
     {line:0,start:6,end:7,word:'一',reading:'いち'},
     {line:0,start:7,end:8,word:'冊',reading:'さつ'},
     {line:0,start:8,end:9,word:'空',reading:'そら'}
   ],
   guards:[[1,1],[3,3],[6,6]],
   warnings:[{line:1,kind:'baseline'}]
 })
 const res=s.proposals(s.snapshot().job,[
   [1,1,'仕事','ばか'],
   [2,3,'𠮷駅','よしえき'],
   [4,6,'一冊空','いっさつそら']
 ])
 assert.deepEqual(res,{appliedCount:3,skipped:[]})
 assert.equal(s.items[1].merged,true)
 assert.equal(s.items[2].merged,true)
 s.acceptRemaining()
 assert.equal(s.remaining,0)
 const out=s.output()
 assert(out.includes('仕事<rt>しごと</rt>'))
 assert(!out.includes('ばか'))
 assert(!out.includes('よしえき'))
 assert(!out.includes('いっさつそら'))
 assert(out.includes('。𠮷<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'))
 assert(out.endsWith('\n失敗行'))
})

test('currentJob が guards と省略符号を保ち、snapshot の identity を keep/ack で崩さない',()=>{
 const s=new Session(parseSource('東京。映画、𠮷\n雨'),{
   spans:[
     {line:0,start:3,end:5,word:'映画',reading:'えいが'},
     {line:0,start:6,end:7,word:'𠮷',reading:'?'}
   ],
   guards:[[1,1]],warnings:[{line:1,kind:'baseline'}]
 })
 const beforeId=s.snapshot().identity
 s.choose(s.items[0],'keep')
 s.choose(s.items[1],'ack')
 assert.equal(s.snapshot().identity,beforeId)

 assert.deepEqual(s.currentJob().guards,[[1,1]])
 s.edit({line:0,start:0,end:2,word:'東京'},'とうきょう')
 assert.notEqual(s.snapshot().identity,beforeId)
 assert.deepEqual(s.currentJob().guards,[[2,2]])
 s.proposals(s.snapshot().job,[[2,2,'映画','かつどう']])
 assert.equal(s.items[0].flag,true)
 assert.equal(s.batchable.length,0)
 s.batch()
 assert.equal(s.ranges[1].reading,'えいが')

 // 手動で省略した漢字は '-'、未編集の未知語は '?' として currentJob に渡す。
 s.edit(s.ranges[1],null)
 assert.deepEqual(s.currentJob().spans.map(x=>[x.word,x.reading]),[['東京','とうきょう'],['映画','-'],['𠮷','?']])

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
 ctx.proposals(ctx.snapshot().job,[[1,2,'駅空','?']])
 assert.equal(ctx.items[0].merged,true)
 assert(ctx.items[0].reasons.includes('omission'))
 assert(ctx.items[0].reasons.includes('context'))
 ctx.choose(ctx.items[0],'keep')
 assert.equal(ctx.remaining,1)
 assert.equal(ctx.items[0].row[2],'駅')
 // 元の項目がすべて解決済みなら再提案は merged にならない。
 ctx.choose(ctx.items[0],'keep')
 assert.equal(ctx.remaining,0)
 ctx.proposals(ctx.snapshot().job,[[1,2,'駅空','うまやそら']])
 assert.equal(ctx.items[0].merged,false)
 assert.equal(ctx.items[0].originals,undefined)
 // 送り仮名 tail を持つ単一範囲の AI 修正は結合扱いにせず batchable に残す。
 const verb=new Session(parseSource('行った'),{
   spans:[{line:0,start:0,end:2,word:'行っ',reading:'おこなっ'}],guards:[],warnings:[]
 })
 verb.proposals(verb.snapshot().job,[[1,1,'行った','いった']])
 assert.equal(verb.items[0].merged,false)
 assert.equal(verb.batchable.length,1)
})

test('Omit 後の部分編集・複数範囲数字の分割・大きな文書での検証を正しく扱う',()=>{
 // Omit 済みの非生成範囲は部分編集できるが、未編集の未知語範囲は overlap のまま拒む。
 const omitted=new Session(parseSource('日本橋'),{
   spans:[{line:0,start:0,end:3,word:'日本橋',reading:'にほんばし'}],guards:[[1,1]],warnings:[]
 })
 omitted.edit(omitted.ranges[0],null)
 assert.doesNotThrow(()=>omitted.edit({line:0,start:0,end:2,word:'日本'},'にほん'))
 assert.equal(omitted.output(),'<ruby class="furigana-auto">日本<rt>にほん</rt></ruby>橋')
 const untouched=new Session(parseSource('𠮷橋'),{
   spans:[{line:0,start:0,end:2,word:'𠮷橋',reading:'?'}],guards:[],warnings:[]
 })
 assert.throws(()=>untouched.edit({line:0,start:0,end:1,word:'𠮷'},'よし'),e=>e.reason==='overlap')
 // 複数範囲の数字表現を部分編集すると、残りの漢字部分が pending として置き換わる。
 const date=new Session(parseSource('四月一日'),{
   spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:2,end:4,word:'一日',reading:'いちにち'}],
   guards:[],warnings:[]
 })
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
 date.choose(rest,'custom:ついたち')
 assert.equal(date.output(),'<ruby class="furigana-auto">四月<rt>よんがつ</rt></ruby><ruby class="furigana-auto">一日<rt>ついたち</rt></ruby>')
 // 残りに漢字がない数字表現は、漢字側の手動編集で完了する。
 const count=new Session(parseSource('12人'),{
   spans:[{line:0,start:0,end:2,word:'12',reading:'-'},{line:0,start:2,end:3,word:'人',reading:'にん'}],
   guards:[],warnings:[]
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

test('AI 省略への use 拒否、ending スキップ、正規化後の use、歴史的仮名と NFD 送り仮名を検証する',()=>{
 const omit=new Session(parseSource('駅'),{
   spans:[{line:0,start:0,end:1,word:'駅',reading:'えき'}],guards:[],warnings:[]
 })
 omit.proposals(omit.snapshot().job,[[1,1,'駅','?']])
 assert.throws(()=>omit.choose(omit.items[0],'use'),e=>e.reason==='invalid')
 assert.equal(omit.items[0].action,'pending')

 // review() で正規化されたカタカナ・余白付き提案を choose(..., 'use') でそのまま適用できる。
 const norm=new Session(parseSource('仕事'),{
   spans:[{line:0,start:0,end:2,word:'仕事',reading:'しごと'}],guards:[],warnings:[]
 })
 assert.deepEqual(norm.proposals(norm.snapshot().job,[[1,1,' 仕事 ',' オシゴト ']]),{appliedCount:1,skipped:[]})
 norm.choose(norm.items[0],'use')
 assert.equal(norm.output(),'<ruby class="furigana-auto">仕事<rt>おしごと</rt></ruby>')

 const classic=new Session(parseSource('<ruby>前<rt>まえ</rt></ruby>思ふ'),{
   spans:[{line:1,start:0,end:2,word:'思ふ',reading:'おもふ'}],guards:[],warnings:[]
 })
 classic.choose(classic.items[0],'custom:おもう')
 assert.equal(classic.output(),'<ruby>前<rt>まえ</rt></ruby><ruby class="furigana-auto">思ふ<rt>おもう</rt></ruby>')

 // proposals() の語尾不一致は例外ではなく skipped で返し、choose() の custom: は引き続き ending を投げる。
 const nfdSuffix=new Session(parseSource('食へ\u3099る'),{
   spans:[{line:0,start:0,end:4,word:'食へ\u3099る',reading:'くべる'}],guards:[],warnings:[]
 })
 assert.deepEqual(nfdSuffix.proposals(nfdSuffix.snapshot().job,[[1,1,'食へ\u3099る','たべ']]),{appliedCount:0,skipped:[{row:1,reason:'ending'}]})
 assert.deepEqual(nfdSuffix.proposals(nfdSuffix.snapshot().job,[[1,1,'食へ\u3099る','たべる']]),{appliedCount:1,skipped:[]})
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

test('NFD 仮名・IVS・〆・全角複数桁数字を決定論的 guards と出力往復まで一貫して扱う',()=>{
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
 const analysis=analyzeText(doc.text,doc.locked,{base})
 assert.deepEqual(analysis.guards,[[1,3]])
 const s=new Session(doc,analysis)
 // analyzeText が全角数字「１２」をまとめ、review/Session が助数詞「１２人」を生成する。
 assert(s.items.some(i=>i.row[2]==='１２人'&&i.reasons.includes('number')))
 assert.deepEqual(s.proposals(s.snapshot().job,[[1,1,'食へ\u3099る','しょくべる']]),{appliedCount:0,skipped:[]})
 s.proposals(s.snapshot().job,[
   [1,1,'食へ\u3099る','たべる'],
   [2,2,'葛\u{E0100}飾','かつしか'],
   [3,3,'〆切','しめぎり'],
   [4,5,'１２人','じゅうににん']
 ])
 // 保護された「食」「葛飾」「〆切」は一括採用から外れ、非保護の「１２人」だけ batchable になる。
 assert.equal(s.items[0].merged,false)
 assert.deepEqual(s.batchable.map(i=>i.row[2]),['１２人'])
 assert.throws(()=>s.choose(s.items[0],'custom:たべ'),e=>e.reason==='ending')
 s.batch()
 assert.equal(s.remaining,3)
 for(const item of s.items.filter(i=>i.action==='pending'))s.choose(item,'use')
 const out=s.output()
 assert(out.includes('<ruby class="furigana-auto">食<rt>た</rt></ruby>へ\u3099る'))
 assert(out.includes('<ruby class="furigana-auto">葛\u{E0100}飾<rt>かつしか</rt></ruby>'))
 assert(out.includes('<ruby class="furigana-auto">〆切<rt>しめぎり</rt></ruby>'))
 assert(out.includes('<ruby class="furigana-auto">１２人<rt>じゅうににん</rt></ruby>'))
 assert.equal(removeGenerated(parseSource(out,'html')),raw)

 // 明示的に guards を空にした場合は三語とも batchable になり一括適用できる。
 const unguarded=new Session(doc,{...analysis,guards:[]})
 unguarded.proposals(unguarded.snapshot().job,[
   [1,1,'食へ\u3099る','たべる'],
   [2,2,'葛\u{E0100}飾','かつしか'],
   [3,3,'〆切','しめぎり']
 ])
 assert.equal(unguarded.batchable.length,3)
 unguarded.batch()
 assert.equal(unguarded.remaining,1)
})

test('送り仮名付き単一案の一括出力・生成ルビ保護・複数範囲数字の左側と両側の分割を守る',()=>{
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
 // 生成ルビは Omit 後も部分編集を拒み、元の範囲全体での再編集だけを受け入れる。
 const ownedDoc=parseSource('<ruby class="furigana-auto">日本橋<rt>にほんばし</rt></ruby>')
 const ownedSession=new Session(ownedDoc,{spans:[],guards:[],warnings:[]})
 ownedSession.edit(ownedSession.ranges[0],null)
 assert.throws(()=>ownedSession.edit({line:0,start:0,end:2,word:'日本'},'にほん'))
 ownedSession.edit({line:0,start:0,end:3,word:'日本橋'},'にっぽんばし')
 assert.equal(ownedSession.output(),'<ruby class="furigana-auto">日本橋<rt>にっぽんばし</rt></ruby>')
 // 右側や中央を部分編集すると左側の未決部分も残る。
 const dateRight=new Session(parseSource('四月一日'),{
   spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:2,end:4,word:'一日',reading:'いちにち'}],
   guards:[],warnings:[]
 })
 dateRight.edit(dateRight.ranges[1],'ついたち')
 assert.deepEqual(dateRight.items.map(i=>[i.row[2],i.start,i.end,i.action]),[['四月',0,2,'pending']])
 const threePart=new Session(parseSource('一年二月三日'),{
   spans:[
     {line:0,start:0,end:2,word:'一年',reading:'いちねん'},
     {line:0,start:2,end:4,word:'二月',reading:'にがつ'},
     {line:0,start:4,end:6,word:'三日',reading:'みっか'}
   ],
   guards:[],warnings:[]
 })
 threePart.edit(threePart.ranges[1],'ふたつき')
 assert.deepEqual(threePart.items.map(i=>[i.row[2],i.start,i.end,i.action]),[['一年',0,2,'pending'],['三日',4,6,'pending']])
})
