import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parseSource,removeGenerated,formatRuby,sourceFile} from '../src/local/source.js'
import {hiragana,han,kana} from '../src/offsets.js'
import {analyzeText} from '../src/analysis-core.js'
import {review} from '../src/review.js'
import {Session} from '../src/local/session.js'
import {pack,writeEditor} from '../src/local/build.js'
import {analyze} from './node-analyze.js'

test('記法モードで見出し・強調・リンク本文を残し、インラインコード内のタグを保護する',()=>{
 const raw='# 見出し\n**雨**と[駅](https://example.com)と`<pre>`の続き\n'
 const doc=parseSource(raw,'notation')
 const joined=doc.text.join('')
 assert(joined.includes('見出し'))
 assert(joined.includes('雨'))
 assert(joined.includes('駅'))
 assert(joined.includes('の続き'))
 assert(!joined.includes('<pre>'))
})

test('HTML モードでもはてな記法の角括弧マクロを保護する',()=>{
 const raw='<p>[f:id:user:20260101000000p:plain:alt=白い雲]駅と[tex:x+漢字]と[https://example.com:title=東京]</p>'
 const doc=parseSource(raw,'html')
 const joined=doc.text.join('')
 assert(joined.includes('駅'))
 assert(!joined.includes('白い雲'))
 assert(!joined.includes('漢字'))
 assert(!joined.includes('東京'))
})

test('先頭の UTF-8 BOM を読み込み時に除去し、1 行目のコードブロック境界を壊さない',async()=>{
 const body='```js\n秘密\n```\n本文'
 const bytes=new Uint8Array([0xef,0xbb,0xbf,...new TextEncoder().encode(body)])
 const raw=await sourceFile(new Blob([bytes]))
 assert(!raw.startsWith('\uFEFF'))
 assert.deepEqual(parseSource(raw,'notation').text,['本文'])
})

test('不等号や参照のないアンパサンドで周辺の本文を落とさない',()=>{
 const doc=parseSource('<p>東京 -> 大阪、R&D部門</p>','html')
 const joined=doc.text.join('')
 assert(joined.includes('東京'))
 assert(joined.includes('大阪'))
 assert(joined.includes('部門'))
})

test('foster parenting と深い入れ子でも例外を起こさず本文を抽出する',()=>{
 const foster=parseSource('<table><tr><td>前</td>駅</tr></table>','html')
 assert.deepEqual(foster.text,['前','駅'])
 const deep=parseSource('<div>'.repeat(12000)+'駅'+'</div>'.repeat(12000),'html')
 assert.deepEqual(deep.text,['駅'])
})

test('生成ルビの AST 判定で正規化後の形式を受け入れ、空ルビと active 判定を排除する',()=>{
 const normalized='<ruby data-x="1" class="ext furigana-auto">駅<rp>(</rp><rt>えき</rt><rp>)</rp></ruby>'
 const doc=parseSource(normalized,'html')
 assert.equal(doc.lines.filter(x=>x.owned).length,1)
 assert.equal(removeGenerated(doc),'駅')
 const empty=parseSource('<ruby></ruby>駅','html')
 assert.deepEqual(empty.locked,[])
 assert.equal(empty.active,undefined)
})

test('IVS・全角複数桁数字・〆・ヶ・サロゲート境界を正しく扱う',()=>{
 assert.equal(han.test('〆'),true)
 assert.equal(hiragana('ヶ'),'ヶ')
 assert.equal(kana.test('ゖ'),false)
 assert.equal(formatRuby('〆切','しめきり').html,'<ruby class="furigana-auto">〆切<rt>しめきり</rt></ruby>')
 assert.equal(formatRuby('葛\u{E0100}飾','かつしか').html,'<ruby class="furigana-auto">葛\u{E0100}飾<rt>かつしか</rt></ruby>')
 const base={tokenize:()=>[{surface_form:'１',reading:'イチ',pronunciation:'イチ'},{surface_form:'２',reading:'ニ',pronunciation:'ニ'},{surface_form:'人',reading:'ニン',pronunciation:'ニン'}]}
 const analyzed=analyzeText(['１２人'],[],{base})
 assert(analyzed.spans.some(s=>s.word.includes('１')))
 // サロゲートペアが UTF-16 の 28 文字境界をまたぐ保護行の末尾でも不正な単独サロゲートを出さない。
 const prefix='あ'.repeat(10)+'𠮷'+'あ'.repeat(27)
 const {items}=review({text:[prefix,'駅'],locked:[0],spans:[{line:1,start:0,end:1,word:'駅',reading:'?'}],guards:[],warnings:[]},[])
 assert.equal(items.length,1)
 assert.equal(items[0].left,'𠮷'+'あ'.repeat(27))
 assert(!/[\uD800-\uDFFF]/.test(items[0].left.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g,'')))
})

test('Session の currentJob が guards を保持し、保護語の変更を batch から除外する',()=>{
 const doc=parseSource('映画を見る','html')
 const s=new Session(doc,{spans:[{line:0,start:0,end:2,word:'映画',reading:'えいが'}],guards:[[1,1]],warnings:[]})
 const {job}=s.snapshot()
 assert.deepEqual(job.guards,[[1,1]])
 s.proposals(job,[[1,1,'映画','ばか']])
 assert.equal(s.batchable.length,0)
})

test('Session がマージ却下時の元リスク復元・Omit 後編集・AI 省略の use 拒否・歴史的仮名の手動編集を守る',()=>{
 // 未知語を含むマージ提案を却下しても元の未知語確認が消えない。
 const s1=new Session(parseSource('𠮷駅','html'),{
  spans:[{line:0,start:0,end:1,word:'𠮷',reading:'?'},{line:0,start:1,end:2,word:'駅',reading:'えき'}],
  guards:[[2,2]],warnings:[]
 })
 s1.proposals(s1.snapshot().job,[[1,2,'𠮷駅','よしえき']])
 assert.equal(s1.items.length,1)
 s1.choose(s1.items[0],'keep')
 assert.equal(s1.remaining,1)
 // Omit 済みの範囲の一部を再編集しても overlap で失敗しない。
 const s2=new Session(parseSource('日本橋','html'),{
  spans:[{line:0,start:0,end:3,word:'日本橋',reading:'にほんばし'}],
  guards:[],warnings:[]
 })
 s2.edit(s2.ranges[0],null)
 assert.doesNotThrow(()=>s2.edit({line:0,start:0,end:2,word:'日本'},'にほん'))
 // AI 提案の読みが '?' のとき use を受け付けない。
 const s3=new Session(parseSource('駅','html'),{
  spans:[{line:0,start:0,end:1,word:'駅',reading:'えき'}],
  guards:[],warnings:[]
 })
 s3.proposals(s3.snapshot().job,[[1,1,'駅','?']])
 assert.throws(()=>s3.choose(s3.items[0],'use'))
 // 手動編集では歴史的仮名遣いの送り仮名を許容する。
 const s4=new Session(parseSource('思ふ','html'),{
  spans:[{line:0,start:0,end:2,word:'思ふ',reading:'おもふ'}],
  guards:[[1,1]],warnings:[]
 })
 assert.doesNotThrow(()=>s4.edit(s4.ranges[0],'おもう'))
})

test('pack が危険な閉じタグや外部 URL を拒み、writeEditor が previous ファイルを作らない',async()=>{
 const fields={VERSION:'v0.4.0',APP:'abc',NOTICES:'copyright',ENGINE:'x',STYLE:'css',TOGGLE:'y',ASSETS:'{}'}
 const csp="default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'"
 const template='<!doctype html><head><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>/*STYLE*/</style></head><body><small id="version">/*VERSION*/</small><script>/*APP*/</script><script>/*ENGINE*/</script><script>/*ASSETS*/</script><script>/*TOGGLE*/</script><script>/*NOTICES*/</script></body>'
 assert.throws(()=>pack(template,{...fields,STYLE:'</style><p>x</p>'}))
 assert.throws(()=>pack(template,{...fields,STYLE:'</style><script>alert(1)</script>'}))
 assert.throws(()=>pack(template,{...fields,NOTICES:'<!-- <script>'}))
 assert.throws(()=>pack(template,{...fields,STYLE:'body{background:url(https://evil.example/a.png)}'}))
 assert.throws(()=>pack(template+'<object data="x"></object>',fields))
 const dir=await mkdtemp(join(tmpdir(),'furi-pr1-build-'))
 try{
   await writeEditor(dir,async()=>'<html>first</html>')
   await writeEditor(dir,async()=>'<html>second</html>')
   assert.deepEqual(await readdir(dir),['furigana.html'])
 }finally{
   await rm(dir,{recursive:true,force:true})
 }
})

test('はてな記法の見出し・リスト・脱出星印で先頭漢字「雨」が「あめ」と読まれる',async()=>{
 for(const raw of ['*雨の駅','**雨の駅','***雨の駅','*t1234*雨の駅','*[日記]雨の駅','-雨の駅','+雨の駅','\\*雨の駅']){
   const doc=parseSource(raw,'notation')
   const analysis=await analyze(doc.text,doc.locked)
   const session=new Session(doc,analysis)
   const out=session.output()
   assert(out.includes('<ruby class="furigana-auto">雨<rt>あめ</rt></ruby>'),raw+' -> '+out)
   assert(!out.includes('日記<rt>'),raw+' -> '+out)
   assert.equal(removeGenerated(parseSource(out,'notation')),raw)
 }
})
