import test from 'node:test'
import assert from 'node:assert/strict'
import {parseSource,sourceFile,applyEdits,removeGenerated,formatRuby,checkEdit,notationView,hatenaView,detectNotation} from '../src/local/source.js'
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
test('AST で正規化後の生成ルビを受け入れ、不明な所有者や壊れたタグは保護する',()=>{
 const normalized=[
   station,
   station.replace('class','style="x" class'),
   station.replace('class','data-x="1" class'),
   '<ruby class="ext furigana-auto">駅<rt>えき</rt></ruby>',
   '<ruby class="furigana-auto">駅<rp>(</rp><rt>えき</rt><rp>)</rp></ruby>',
   '<ruby class="furigana-auto">\n  駅\n  <rt> えき </rt>\n</ruby>',
   '<RUBY CLASS="furigana-auto">駅<RT>えき</RT></RUBY>',
   '<ruby data-x="1" class=\'ext furigana-auto\'> 駅 <rp>(</rp><rt>えき</rt><rp>)</rp> </ruby>'
 ]
 for(const ok of normalized){
   const doc=parseSource(ok)
   assert.equal(doc.lines.filter(x=>x.owned).length,1,ok)
   assert.equal(removeGenerated(doc),'駅',ok)
 }
 for(const bad of [
   station.replace(' class="furigana-auto"',''),
   station.replace('駅','<b>駅</b>'),
   station.replace('駅','駅&amp;'),
   station.replace('</rt>',''),
   station.replace('</ruby>',''),
   station.replace('class','class="other" class'),
   '<ruby class="furigana-auto">東京<rt>とう</rt>駅</ruby>',
   '<ruby class="furigana-auto">東京<rp>(</rp>駅<rt>とう</rt><rp>)</rp></ruby>'
 ])assert.equal(removeGenerated(parseSource(bad)),bad,bad)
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
test('コード、非表示、埋め込み、記法を保護し、空ルビと active 判定を省いて送り仮名を外に出す',()=>{
 const doc=parseSource('<code>秘密</code><script>秘密</script><div hidden>秘密</div><iframe>秘密</iframe><span style="display:none">秘密</span><p>行った</p>')
 assert.deepEqual(doc.text,['行った'])
 assert.equal(doc.active,undefined)
 assert(applyEdits(doc,[{line:0,start:0,end:3,word:'行った',reading:'いった'}]).endsWith('行<rt>い</rt></ruby>った</p>'))
 const empty=parseSource('<ruby></ruby><ruby><rt>えき</rt></ruby>駅')
 assert.deepEqual(empty.text,['駅'])
 assert.deepEqual(empty.locked,[])
 assert.equal(empty.skipped,2)
 const md=parseSource('# 見出し\r\n本文\r\n~~~\n秘密\n~~~\n[リンク](https://example.com)\n','notation')
 assert.deepEqual(md.text,['見出し','本文','リンク'])
})

test('はてなと Markdown のブロック内は解析せず、閉じた直後に再開する',()=>{
 for(const nl of ['\n','\r\n'])for(const [open,close,inside] of [
   ['>|','|<','||<'],['>|','kod|<','kod||<'],['>||','||<','|<'],['>|js|','||<','|<'],['>|c++|','kod||<','kod|<'],
   ['~~~html','~~~~','    ~~~'],['````js','   `````\t','```'],['~~~','~~~','~~~x'],['~~~','~~~','```']
 ]){
   const block=[open,'<html><script>','<pre>',inside,'秘密',manual,station,close].join(nl)
   const raw=['𠮷野',block,block,'続き',station].join(nl)
   const doc=parseSource(raw,'notation')
   assert.deepEqual(doc.text,['𠮷野','続き','駅'],open)
   assert.equal(removeGenerated(doc),raw.slice(0,-station.length)+'駅')
   assert.deepEqual(parseSource(open+nl+'秘密'+nl+station,'notation').text,[])
 }
 for(const invalid of ['>|??|\n本文\n||<','~~~a~b\n本文\n~~~']){
   assert(parseSource(invalid,'notation').text.includes('本文'),invalid)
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
 for(const s of ['[f:id:x:123:alt=秘密','[f:id:x:20260101000000p:alt=[秘密]]']){
   const raw=s+station
   const doc=parseSource(raw,'notation')
   assert.deepEqual(doc.text,[])
   assert.equal(removeGenerated(doc),raw)
 }
 const linked=parseSource('[リンク](https://example.org)'+station,'notation')
 assert.deepEqual(linked.text,['リンク','駅'])
 assert.equal(removeGenerated(linked),'[リンク](https://example.org)駅')
 const coded=parseSource('`秘密`'+station,'notation')
 assert.deepEqual(coded.text,['駅'])
 assert.equal(removeGenerated(coded),'`秘密`駅')
})

test('除外した行番号だけを空の抜粋で記録し、非表示やコメント内の構造は報告しない',()=>{
 const image='[f:id:sample:20260101000000j:plain:alt=画像の秘密]'
 const raw=[
   '# 最初の見出し',
   '',
   '[リンク](https://example.org)駅で待つ。',
   image,
   '<div hidden>',
   '    隠れたインデント秘密',
   '[f:id:x:123:alt=秘密',
   '</div>',
   '<!--',
   '\tコメント内の秘密',
   '[f:id:y:456:alt=秘密',
   '-->',
   '>|',
   '# 秘密',
   '|<',
   '    表のインデント秘密',
   '[f:id:x:123:alt=秘密',
   '```js',
   '未閉鎖の秘密'
 ].join('\r\n')
 const doc=parseSource(raw,'notation')
 assert.deepEqual(doc.omissions,[
   {number:16,sample:''},
   {number:17,sample:''},
   {number:18,sample:''}
 ])
 assert.doesNotMatch(JSON.stringify(doc.omissions),/秘密|澪|えき|example/)
 assert.deepEqual(parseSource(image,'notation').omissions,[])
})

test('notationView と hatenaView が行頭順序・HTML 属性・表・HTML モードのマクロ保護を両立する',()=>{
 const inlineFirst='`x`# 見出し\n`x`---\n'
 assert.equal(notationView(inlineFirst).length,inlineFirst.length)
 assert.deepEqual(parseSource(inlineFirst,'notation').text,['# 見出し','---'])
 const rubyAttr='<ruby data-url="https://example.com" data-x="[tex:a]" class="furigana-auto">駅<rt>えき</rt></ruby>'
 for(const mode of ['notation','html']){
   const doc=parseSource(rubyAttr,mode)
   assert.equal(doc.lines.filter(x=>x.owned).length,1,mode)
   assert.equal(removeGenerated(doc),'駅',mode)
 }
 const table='| 東京 | 大阪 |\n| --- | --- |\n| 雨 | 風 |\n'
 assert.deepEqual(parseSource(table,'notation').text.map(s=>s.trim()),['東京','大阪','雨','風'])
 const htmlMacros='<p>[f:id:user:20260101000000p:plain:alt=<html>秘密]駅と[tex:x+漢字]と[https://example.com:title=東京]</p>'
 const hView=hatenaView(htmlMacros)
 assert.equal(hView.length,htmlMacros.length)
 assert(!hView.includes('<html>'))
 const hDoc=parseSource(htmlMacros,'html')
 assert.deepEqual(hDoc.text,['駅と','と'])
 assert.deepEqual(hDoc.omissions,[])
})

test('detectNotation が記法だけを線形時間で判定し、通常の HTML や散文で誤検知しない',()=>{
 for(const yes of [
   '```js\ncode\n```',
   '~~~\ncode\n~~~',
   '>|\ncode\n|<',
   '>|c++|\ncode\n||<',
   '[f:id:user:20260101000000p:plain]',
   '[tex:x^2]',
   '# 見出し',
   '*雨の駅',
   '**雨の駅',
   '*t1234*雨の駅',
   '*[日記]雨の駅',
   '<div>メモ</div>\n```js\nconst 駅 = 1;\n```',
   '本文 [リンク](https://example.com) 続き'
 ])assert.equal(detectNotation(yes),true,yes)
 for(const no of [
   '',
   null,
   undefined,
   '<p>東京の駅です。</p>',
   '<a href="https://example.com">東京</a>',
   '<p>本文</p>\n<pre><code>\n# 設定ファイル\n```js\nconst x=1\n```\n</code></pre>',
   '<p><!-- # 見出し --></p>',
   '<p><code>x</code>*強調*</p>',
   '<p>式は [tex:x^2+1] です。</p>',
   '<p>[f:id:user:20260101000000p:plain] 駅</p>',
   '今日は雨が降った。[注] 参照。- 項目 *強調*'
 ])assert.equal(detectNotation(no),false,String(no))
 const start=performance.now()
 assert.equal(detectNotation('['.repeat(20000)),false)
 assert(performance.now()-start<500)
})

test('foster parenting・深い入れ子・不等号と単独アンパサンドで例外や情報漏洩を起こさない',()=>{
 const foster=parseSource('<table><tr><td>前</td>駅</tr></table>','html')
 assert.deepEqual(foster.text,['前','駅'])
 const fosterProtected=parseSource('<table><tr><td>`秘密`前</td>駅</tr></table>','notation')
 assert.deepEqual(fosterProtected.text,['前','駅'])
 const merged=parseSource('駅<table><script>秘密</script><tr><td>雨</td>空</tr></table>','html')
 assert.deepEqual(merged.text,['駅','雨'])
 assert(!merged.text.join('').includes('秘密'))
 assert(!merged.text.join('').includes('table'))
 const deep=parseSource('<div>'.repeat(12000)+'駅'+'</div>'.repeat(12000),'html')
 assert.deepEqual(deep.text,['駅'])
 const deepRuby=parseSource('<ruby>'+'<span>'.repeat(12000)+'駅'+'</span>'.repeat(12000)+'<rt>えき</rt></ruby>','html')
 assert.deepEqual(deepRuby.text,['駅'])
 assert.deepEqual(deepRuby.locked,[0])
 const symbols=parseSource('<p>東京 -> 大阪、R&D部門</p>','html')
 assert.deepEqual(symbols.text,['東京 -',' 大阪、R','D部門'])
})

test('formatRuby が NFD 送り仮名・〆・IVS を扱い、checkEdit が O(1) 検証と拒否を行う',()=>{
 assert.deepEqual(formatRuby('食へ\u3099る','たべる'),{
   base:'食',reading:'た',tail:'へ\u3099る',
   html:'<ruby class="furigana-auto">食<rt>た</rt></ruby>へ\u3099る'
 })
 assert.equal(formatRuby('〆切','しめきり').html,'<ruby class="furigana-auto">〆切<rt>しめきり</rt></ruby>')
 assert.equal(formatRuby('葛\u{E0100}飾','かつしか').html,'<ruby class="furigana-auto">葛\u{E0100}飾<rt>かつしか</rt></ruby>')
 assert.throws(()=>formatRuby('一ゖ月','いっかげつ'))
 const ownedTwo='<ruby class="furigana-auto">東京<rt>とうきょう</rt></ruby>'
 const doc=parseSource('<p>𠮷駅</p>'+ownedTwo+manual)
 const maps=new Map()
 assert.deepEqual(checkEdit(doc,{line:0,start:1,end:2,word:'駅',reading:'えき'},maps),{a:5,b:6,html:station})
 assert(maps.has(0))
 assert.deepEqual(checkEdit(doc,{line:1,start:0,end:2,word:'東京',reading:null},maps),{a:10,b:10+ownedTwo.length,html:'東京'})
 assert.throws(()=>checkEdit(doc,{line:2,start:0,end:1,word:'澪',reading:'みお'},maps))
 assert.throws(()=>checkEdit(doc,{line:0,start:1,end:2,word:'誤',reading:'えき'},maps))
 assert.throws(()=>checkEdit(doc,{line:1,start:0,end:1,word:'東',reading:'とう'},maps))
 assert.throws(()=>checkEdit(doc,{line:0,start:1,end:2,word:'駅',reading:'エキ'},maps))
 assert.throws(()=>checkEdit(doc,{line:'0',start:1,end:2,word:'駅',reading:'えき'},maps))
})

test('記法の画像・引用・箇条書き・参照リンク・裸 URL・foster parenting の非表示要素と NUL 境界を正しく扱う',()=>{
 const hiddenFoster=parseSource('駅<table><div hidden>秘密</div><tr><td>雨</td>空</tr></table>','html')
 assert.deepEqual(hiddenFoster.text,['駅','雨','空'])
 assert(!hiddenFoster.text.join('').includes('秘密'))
 const mergedHidden=parseSource('駅<table><tr><td><div hidden>秘密</div>雨</td>空</tr></table>','html')
 assert.deepEqual(mergedHidden.text,['駅','雨'])
 assert(!mergedHidden.text.join('').includes('秘密'))
 const fosterNotation=parseSource('<table><tr><td>前</td>`秘密`駅</tr></table>','notation')
 assert.deepEqual(fosterNotation.text,['前','駅'])
 assert.equal(applyEdits(fosterNotation,[{line:1,start:0,end:1,word:'駅',reading:'えき'}]),'<table><tr><td>前</td>`秘密`'+station+'</tr></table>')
 const mdRaw=[
   '> - 駅と `` `秘密` ``',
   '1. 雨と ![秘密画像](https://example.com/a.png) と https://example.com/x',
   '[ref]: https://example.com/ref',
   '```a`b',
   '風'
 ].join('\n')
 const mdDoc=parseSource(mdRaw,'notation')
 // バッククォートを含む info string はコードブロックを開始せず、次行の本文「風」を残す。
 assert.deepEqual(mdDoc.text.map(s=>s.trim()),['駅と','雨と','と','b','風'])
 assert(!mdDoc.text.join('').includes('秘密'))
 assert(!mdDoc.text.join('').includes('example.com'))
 const mdOut=applyEdits(mdDoc,[{line:0,start:0,end:1,word:'駅',reading:'えき'}])
 assert.equal(mdOut,mdRaw.replace('駅',station))
 assert.equal(removeGenerated(parseSource(mdOut,'notation')),mdRaw)
 const nulRaw='<p>東京 -> 大阪、R&D\0部門</p>'
 const nulDoc=parseSource(nulRaw,'html')
 assert.deepEqual(nulDoc.text,['東京 -',' 大阪、R','D','部門'])
 assert.equal(applyEdits(nulDoc,[{line:3,start:0,end:2,word:'部門',reading:'ぶもん'}]),nulRaw.replace('部門','<ruby class="furigana-auto">部門<rt>ぶもん</rt></ruby>'))
})

test('parse5 がテキストに結合した無視タグや宣言を除き、属性破壊や漏洩を防ぐ',()=>{
 assert.deepEqual(parseSource('<p>前</div>後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前</span data-secret="秘密">後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前</div\n title="秘密">後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前</a東京>後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前<td title="a>b">後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前<!DOCTYPE html>後</p>','html').text,['前','後'])
 const tdRaw='<p>前<td title="東京">後</p>'
 const tdDoc=parseSource(tdRaw,'html')
 assert.deepEqual(tdDoc.text,['前','後'])
 assert(!tdDoc.text.join('').includes('東京'))
 assert.equal(applyEdits(tdDoc,[{line:1,start:0,end:1,word:'後',reading:'あと'}]),'<p>前<td title="東京"><ruby class="furigana-auto">後<rt>あと</rt></ruby></p>')
 const multiRow=parseSource('<table><tr><td>前</td>駅</tr><tr><td>雨</td>空</tr></table>','html')
 assert.deepEqual(multiRow.text,['前','駅','雨'])
 assert(!multiRow.text.join('').includes('/tr'))
 assert.equal(applyEdits(multiRow,[{line:1,start:0,end:1,word:'駅',reading:'えき'}]),'<table><tr><td>前</td>'+station+'</tr><tr><td>雨</td>空</tr></table>')
 assert.deepEqual(parseSource('<p>東京 -> 大阪、R&D部門</p>','html').text,['東京 -',' 大阪、R','D部門'])
 assert.deepEqual(parseSource('<p>東京 < 大阪 > 京都</p>','html').text,['東京 ',' 大阪 ',' 京都'])
 const multilineTd='<p>前<td\n    title="秘密"\n data-x="東京">後</p>'
 const multilineTdDoc=parseSource(multilineTd,'notation')
 assert.deepEqual(multilineTdDoc.text,['前','後'])
 assert.equal(applyEdits(multilineTdDoc,[{line:1,start:0,end:1,word:'後',reading:'あと'}]),multilineTd.replace('後','<ruby class="furigana-auto">後<rt>あと</rt></ruby>'))
 assert.deepEqual(parseSource('<p>前<td title="a`x`b" data-secret="秘密">後</p>','notation').text,['前','後'])
 assert.deepEqual(parseSource('<p>前<!DOCTYPE html [f:id:user:123] 秘密>後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前<!DOCTYPE [f:id:user:1:alt=a>b] 秘密>後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前</a東京 title="[f:id:user:123]東京" data-secret="秘密">後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>[f:id:user:1:alt=<span] 駅 -> 東京</p>','html').text,[' 駅 -',' 東京'])
 assert.deepEqual(parseSource('<p>`<span` 駅 -> 東京</p>','notation').text,[' 駅 -',' 東京'])
})

test('HTML 属性内の [f:id: の後にある壊れた [f:id: を記法モードで正しく除外する',()=>{
 const raw='<span data-x="[f:id:ok]"></span> [f:id:broken'
 const doc=parseSource(raw,'notation')
 assert.deepEqual(doc.text,[])
 assert.deepEqual(doc.omissions,[{number:1,sample:''}])
})

test('htmlTags の引用と境界判定およびリンクのタグ保護を守り、大きな不正記法でも線形時間で終わる',()=>{
 for(const mode of ['html','notation']){
   assert.deepEqual(parseSource('<p>[tex:a<b] 駅 [tex:c>d]</p>',mode).text.map(s=>s.trim()),['駅'],mode)
   assert.deepEqual(parseSource("<div title=a'b>[f:id:user:20260101000000p:alt=秘密]駅</div>",mode).text,['駅'],mode)
 }
 assert.deepEqual(parseSource('<p><!--> [f:id:user:123:alt=秘密] <!-- end -->駅</p>','html').text,['駅'])
 assert.deepEqual(parseSource('<p><!---> [f:id:user:123:alt=秘密] <!-- end -->駅</p>','html').text,['駅'])
 assert.deepEqual(parseSource('<p>前<td data-a=1=" data-b="a>b" data-s="秘密">後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('<p>前</>後</p>','html').text,['前','後'])
 assert.deepEqual(parseSource('前 [駅](<span hidden title=")">秘密</span>','notation').text,['前 [駅]('])
 assert.deepEqual(parseSource('前 ![駅](<span hidden title=")">秘密</span>','notation').text,['前 ![駅]('])
 assert.deepEqual(parseSource('<p>[[tex:秘密]] [url:title=秘密] 駅</p>','html').text.map(s=>s.trim()),['[',']','駅'])
 assert.deepEqual(parseSource('<p>[tex:a"b] [tex:秘密] 駅</p>','html').text.map(s=>s.trim()),['[tex:a"b]','駅'])
 const t0=performance.now()
 assert.equal(detectNotation('[tex:'.repeat(30000)),false)
 assert.equal(detectNotation('[a](https://'.repeat(10000)),false)
 assert.equal(hatenaView(('<!'+'--').repeat(30000)).length,120000)
 assert.equal(hatenaView('<a'.repeat(30000)).length,60000)
 assert.equal(hatenaView('[https://'+':'.repeat(30000)).length,30009)
 assert.equal(hatenaView(']'.repeat(200000)+'[').length,200001)
 assert.equal(hatenaView('["'.repeat(100000)+']').length,200001)
 assert.deepEqual(parseSource('<div hidden>'+']'.repeat(200000)+'[</div><p>駅</p>','html').text,['駅'])
 assert.deepEqual(parseSource('<div hidden>'+'["'.repeat(100000)+']</div><p>駅</p>','html').text,['駅'])
 assert.equal(notationView('![a]('.repeat(20000)).length,100000)
 assert.equal(notationView('[a]('.repeat(30000)).length,120000)
 assert.equal(notationView('<a>|'.repeat(20000)).length,80000)
 const omittedDoc=parseSource(('<!'+'--a-->').repeat(10000)+'\n'+'    x\n'.repeat(10000),'notation')
 assert.equal(omittedDoc.omissions.length,10000)
 assert(performance.now()-t0<500)
})

test('sourceFile が UTF-8 BOM を除き、不正な UTF-8 と上限超過を拒否する',async()=>{
 const bom=new Blob([new Uint8Array([0xef,0xbb,0xbf]),'<p>東京</p>\r\n'])
 assert.equal(await sourceFile(bom),'<p>東京</p>\r\n')
 await assert.rejects(sourceFile(new Blob([new Uint8Array([0xff,0xfe])])))
 await assert.rejects(sourceFile(null),{message:'size'})
 await assert.rejects(sourceFile({size:4000001,async arrayBuffer(){return new ArrayBuffer(0)}}),{message:'size'})
 await assert.rejects(sourceFile({size:1,async arrayBuffer(){return new ArrayBuffer(6)}},5),{message:'size'})
 assert.equal(await sourceFile(new Blob(['駅']),3),'駅')
})

test('parseSource が未対応の passage モードを range として拒否する',()=>{
 assert.throws(()=>parseSource('a','passage'),{message:'range'})
 assert.throws(()=>parseSource('a','other'),{message:'range'})
 assert.throws(()=>parseSource(null,'html'),{message:'range'})
})

test('はてな見出し・箇条書きおよびバックスラッシュ脱出タグの後続行を保護して往復を保つ',()=>{
 for(const [raw,expected] of [
   ['*雨の駅',['雨の駅']],
   ['**雨の駅',['雨の駅']],
   ['***雨の駅',['雨の駅']],
   ['*t1234*雨の駅',['雨の駅']],
   ['*[日記][旅]雨の駅',['雨の駅']],
   ['*[東京](https://example.com)*',['東京','*']],
   ['-雨の駅',['雨の駅']],
   ['--雨の駅',['雨の駅']],
   ['+雨の駅',['雨の駅']],
   ['-10度の雨',['-10度の雨']]
 ])assert.deepEqual(parseSource(raw,'notation').text,expected,raw)
 for(const escaped of ['\\<textarea>','\\<script>','\\<style>','\\<!--','記号 \\` と `<textarea>` の説明']){
   const raw=['一段目の東京',escaped+' 二段目の大阪','三段目の京都','四段目の奈良'].join('\n')
   const doc=parseSource(raw,'notation')
   const joined=doc.text.join(' ')
   for(const city of ['東京','大阪','京都','奈良'])assert(joined.includes(city),escaped+' '+city)
   assert.deepEqual(doc.omissions,[])
   const idx=doc.lines.findIndex(l=>l.text.includes('奈良'))
   const start=Array.from(doc.lines[idx].text.slice(0,doc.lines[idx].text.indexOf('奈良'))).length
   const marked=applyEdits(doc,[{line:idx,start,end:start+2,word:'奈良',reading:'なら'}])
   assert(marked.includes(escaped))
   assert.equal(removeGenerated(parseSource(marked,'notation')),raw)
 }
 // 二重バックスラッシュ直後の実タグは通常どおり保護要素として扱う。
 assert.deepEqual(parseSource('\\\\<textarea>秘密</textarea>駅','notation').text,['\\\\','駅'])
})
