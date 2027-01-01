import assert from 'node:assert/strict'
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {build} from 'esbuild'

const dir=await mkdtemp(join(tmpdir(),'furi-ui-'))
const load=name=>readFile('operator/local/'+name,'utf8')
const template=await load('index.html')
const {outputFiles}=await build({entryPoints:['operator/local/editor.js'],bundle:true,format:'iife',write:false})
// IPADIC 専用エンジンに合わせた決定的なモックワーカーで UI 遷移・保護・競合を検証する。
const worker=`self.onmessage=({data})=>{
 if(data.assets)return postMessage({ready:true})
 const {id,text}=data
 if(text[0]==='解析失敗')return postMessage({id,error:'analysis'})
 if(text.some(line=>line.includes("秘密")))throw Error("保護範囲の混入")
 if(text[0]==='警告だけ')return postMessage({id,value:{spans:[],guards:[],warnings:[{line:0,kind:'baseline'}],analyzers:['test']}})
 if(text[0]==='不明駅')return postMessage({id,value:{
   spans:[{line:0,start:0,end:2,word:'不明',reading:'?'},{line:0,start:2,end:3,word:'駅',reading:'えき'}],
   guards:[[2,2]],warnings:[],analyzers:['test']
 }})
 if(text[0]==='不明駅と空')return postMessage({id,value:{
   spans:[{line:0,start:0,end:2,word:'不明',reading:'?'},{line:0,start:2,end:3,word:'駅',reading:'えき'},{line:0,start:4,end:5,word:'空',reading:'そら'}],
   guards:[[2,3]],warnings:[],analyzers:['test']
 }})
 if(text[0]==='四月一日と駅')return postMessage({id,value:{
   spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:2,end:4,word:'一日',reading:'いちにち'},{line:0,start:5,end:6,word:'駅',reading:'えき'}],
   guards:[[3,3]],warnings:[],analyzers:['test']
 }})
 if(text[0]==='12人と駅')return postMessage({id,value:{
   spans:[{line:0,start:0,end:2,word:'12',reading:'-'},{line:0,start:2,end:3,word:'人',reading:'にん'},{line:0,start:4,end:5,word:'駅',reading:'えき'}],
   guards:[[3,3]],warnings:[],analyzers:['test']
 }})
 if(text[0]==='混在')return postMessage({id,value:{
   spans:[
     {line:0,start:0,end:2,word:'混在',reading:'?'},
     {line:1,start:0,end:2,word:'12',reading:'-'},
     {line:1,start:2,end:3,word:'人',reading:'にん'},
     {line:1,start:4,end:5,word:'駅',reading:'えき'}
   ],
   guards:[[4,4]],warnings:[{line:2,kind:'baseline'}],analyzers:['test']
 }})
 if(text[0]==='長文'){
   const spans=[],guards=[]
   for(let l=0;l<text.length;l++){
     if(text[l]==='不明')spans.push({line:l,start:0,end:2,word:'不明',reading:'?'})
     else{
       spans.push({line:l,start:0,end:text[l].length,word:text[l],reading:'えき'})
       guards.push([spans.length,spans.length])
     }
   }
   return postMessage({id,value:{spans,guards,warnings:[],analyzers:['test']}})
 }
 const spans=text.map((line,l)=>({line:l,start:0,end:1,word:line[0],reading:'えき'}))
 const value={spans,guards:spans.map((_,i)=>[i+1,i+1]),warnings:[],analyzers:['test']}
 setTimeout(()=>postMessage({id,value}),text[0]==='遅'?400:0)
}`
const path=join(dir,'fixture.html')
const awaitedCSS=await load('editor.css')
const html=template
 .replace('/*VERSION*/','v0.5.0')
 .replace('/*STYLE*/',()=>awaitedCSS)
 .replace('/*NOTICES*/','sample notices')
 .replace('/*TOGGLE*/','/* toggle */')
 .replace('/*APP*/',()=>outputFiles[0].text)
 .replace('/*ENGINE*/',()=>worker)
 .replace('/*ASSETS*/','{}')
await writeFile(path,html)
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'})
try{
 const page=await browser.newPage({locale:'ja-JP',viewport:{width:1000,height:850}})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await page.addInitScript(()=>{
   window.__clipboardMode='ok'
   window.__copiedText=null
   window.__execMode='ok'
   window.__execSelected=null
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
     writeText:async text=>{
       if(window.__clipboardMode!=='ok')throw Error('denied')
       window.__copiedText=text
     }
   }})
   document.execCommand=cmd=>{
     if(cmd!=='copy')return false
     const active=document.activeElement
     window.__execSelected=active&&typeof active.value==='string'?active.value.slice(active.selectionStart,active.selectionEnd):null
     return window.__execMode==='ok'
   }
   window.__assetInits=0
   window.__workerCalls=0
   const post=Worker.prototype.postMessage
   Worker.prototype.postMessage=function(msg,...rest){
     if(msg&&typeof msg==='object'){
       if('assets' in msg)window.__assetInits++
       if('text' in msg)window.__workerCalls++
     }
     return post.call(this,msg,...rest)
   }
 })
 await page.goto(pathToFileURL(path).href)
 const el=id=>page.locator('#'+id)
 const click=id=>el(id).click()
 const focused=()=>page.evaluate(()=>document.activeElement?.id||'')
 const statusText=()=>el('status').evaluate(e=>e.textContent.trim())
 const waitStatus=()=>page.waitForFunction(()=>document.getElementById('status').textContent.trim().length>0)
 const waitStatusMatch=re=>page.waitForFunction(pat=>new RegExp(pat,'i').test(document.getElementById('status').textContent),re.source)
 const waitIdle=()=>page.waitForFunction(()=>document.getElementById('busy').hidden)
 const beforeUnloadBlocked=()=>page.evaluate(()=>{
   const ev=new Event('beforeunload',{cancelable:true})
   window.dispatchEvent(ev)
   return ev.defaultPrevented
 })
 async function openSession(text,mode='html'){
   await el('mode').selectOption(mode)
   await el('source').fill(text)
   await click('add')
   if(await el('replaceConfirm').isVisible())await click('confirmReplace')
   await el('reviewSection').waitFor()
   await waitIdle()
 }
 async function openAiAndRead(){
   if(!await el('aiDetails').evaluate(d=>d.open))await page.locator('#aiDetails > summary').click()
   await page.waitForFunction(()=>document.getElementById('request').value.length>0&&!document.getElementById('copyPrompt').disabled)
   const req=await el('request').inputValue()
   return {req,code:req.match(/L1-[a-f0-9]+/)[0],end:req.trim().slice(-20)}
 }
 // crypto.subtle.digest の一時差し替えは例外時も含め finally で必ず元に戻す。
 async function withPausedDigest(fn,count=1){
   await page.evaluate(limit=>{
     window.__origDigest=crypto.subtle.digest.bind(crypto.subtle)
     window.releaseApply=null
     window.releaseDigests=[]
     let remaining=limit
     crypto.subtle.digest=async(...args)=>{
       if(remaining<=0)return window.__origDigest(...args)
       remaining--
       const res=await window.__origDigest(...args)
       await new Promise(resolve=>{
         window.releaseDigests.push(resolve)
         if(!window.releaseApply)window.releaseApply=resolve
       })
       return res
     }
   },count)
   try{await fn()}finally{
     await page.evaluate(()=>{
       for(const release of window.releaseDigests||[])release()
       if(window.__origDigest){crypto.subtle.digest=window.__origDigest;delete window.__origDigest}
       delete window.releaseApply
       delete window.releaseDigests
     })
   }
 }

 // 1. 初期画面・0 <dialog>・常設 #status と statusSeq・フッター <details>
 assert.equal(await page.locator('dialog').count(),0)
 assert.equal(await el('version').innerText(),'v0.5.0')
 assert.deepEqual(await el('mode').locator('option').evaluateAll(list=>list.map(o=>o.value)),['html','notation'])
 assert.equal(await el('status').evaluate(e=>getComputedStyle(e).display!=='none'),true)
 assert.equal(await statusText(),'')
 await page.locator('#creditsDetails > summary').click()
 assert.equal(await el('creditsText').innerText(),'sample notices')
 await page.locator('#creditsDetails > summary').click()
 assert.equal(await beforeUnloadBlocked(),false)
 // 同一ティック内で status(error) 直後に status('') が呼ばれたとき古いマイクロタスクが上書きしない（statusSeq）。
 await page.evaluate(()=>{
   document.getElementById('add').click()
   document.getElementById('example').click()
 })
 await page.evaluate(()=>new Promise(r=>setTimeout(r,0)))
 assert.equal(await statusText(),'')
 assert.equal(await el('status').evaluate(e=>e.classList.contains('error')),false)
 // 空本文エラーの #status が言語切替で維持・翻訳される。
 await el('source').fill('')
 await click('add')
 await waitStatus()
 assert(await el('status').evaluate(e=>e.classList.contains('error')))
 assert.match(await statusText(),/本文を入力/)
 await click('en')
 assert.match(await statusText(),/Enter article text/i)
 await click('ja')
 assert.match(await statusText(),/本文を入力/)

 // 2. 記法の自動選択（Option A）と手動 HTML 固定時の #notationHint、保護行・単一 #skippedDetails、ファイル競合
 await el('source').fill('<p>駅</p>\n<pre><code>\n# 設定\n</code></pre>')
 assert.equal(await el('mode').inputValue(),'html')
 assert(await el('notationHint').isHidden())
 await el('source').fill('*雨の駅')
 assert.equal(await el('mode').inputValue(),'notation')
 assert(await el('notationHint').isHidden())
 await el('source').fill('<p>駅</p>')
 assert.equal(await el('mode').inputValue(),'html')
 // 例文読み込み後でも手動で mode を固定していなければ記法貼り付けで自動選択される。
 await click('example')
 await click('confirmReplace')
 assert.equal(await el('mode').inputValue(),'html')
 await el('source').fill('駅\n# 見出し')
 assert.equal(await el('mode').inputValue(),'notation')
 assert(await el('notationHint').isHidden())
 // 手動で HTML に切り替えた場合は選択を尊重し、#notationHint で案内する。
 await el('mode').selectOption('html')
 assert(await el('notationHint').isVisible())
 await el('source').fill('駅\n```js\nconst 秘密 = 1;\n```')
 assert.equal(await el('mode').inputValue(),'html')
 assert(await el('notationHint').isVisible())
 await click('en')
 assert.match(await el('notationHint').innerText(),/Markdown|Hatena/i)
 await click('switchNotation')
 assert.equal(await el('mode').inputValue(),'notation')
 assert(await el('notationHint').isHidden())
 assert.equal(await focused(),'mode')
 // .txt ファイルでも未固定時は記法を自動判定する。
 await el('source').fill('')
 await el('file').setInputFiles({name:'hatena.txt',mimeType:'text/plain',buffer:Buffer.from('*雨の駅\n>|\n秘密\n|<')})
 await page.waitForFunction(()=>document.getElementById('source').value.includes('*雨の駅'))
 assert.equal(await el('mode').inputValue(),'notation')

 // インデントコードとスーパーpre・はてな記法の保護と単一 #skippedDetails（main 直下）
 await el('source').fill('    秘密\n[f:id:sample:20260101000000j:plain:alt=<html>秘密]駅\n>|\n# 秘密\n|<')
 await click('remove')
 await waitStatus()
 assert(await el('skippedDetails').evaluate(e=>e.parentElement?.tagName==='MAIN'))
 assert(await el('skippedDetails').isVisible())
 await page.locator('#skippedDetails > summary').click()
 assert.match(await el('skippedContent').innerText(),/Line 1/)
 assert.doesNotMatch(await el('skippedContent').innerText(),/秘密|f:id/)
 await click('ja')
 assert.match(await el('skippedContent').innerText(),/第1行/)
 await click('add')
 await el('reviewSection').waitFor()
 assert.equal(await focused(),'reviewTitle')
 assert.match(await el('preview').innerText(),/駅/)
 assert.doesNotMatch(await el('preview').innerText(),/秘密/)
 // HTML モードでははてなマクロ内の <html> を誤認しない。
 await openSession('[f:id:sample:20260101000000j:plain:alt=<html>秘密]駅','html')
 assert.equal(await statusText(),'')
 assert.match(await el('preview').innerText(),/駅/)
 assert.doesNotMatch(await el('preview').innerText(),/秘密/)

 // 不正 UTF-8 と本文差し替えインライン確認・遅延ファイル読み込み競合
 await el('file').setInputFiles({name:'bad.html',mimeType:'text/html',buffer:Buffer.from([255])})
 await waitStatus()
 assert(await el('status').evaluate(e=>e.classList.contains('error')))
 await el('source').fill('途中の修正')
 await click('example')
 await el('replaceConfirm').waitFor()
 assert.equal(await focused(),'confirmReplace')
 await click('en')
 assert.match(await el('replaceConfirmText').innerText(),/Replace the current text/i)
 await click('ja')
 assert.match(await el('replaceConfirmText').innerText(),/本文を置き換えますか/)
 await click('cancelReplace')
 assert(await el('replaceConfirm').isHidden())
 assert.equal(await focused(),'example')
 assert.equal(await el('source').inputValue(),'途中の修正')
 await page.evaluate(()=>{
   const read=File.prototype.arrayBuffer
   File.prototype.arrayBuffer=async function(){
     File.prototype.arrayBuffer=read
     const bytes=await read.call(this)
     await new Promise(resolve=>{window.releaseFile=resolve})
     return bytes
   }
 })
 await el('file').setInputFiles({name:'slow.html',mimeType:'text/html',buffer:Buffer.from('古い本文')})
 await page.waitForFunction(()=>!!window.releaseFile)
 await el('source').fill('新しい追記')
 await page.evaluate(()=>window.releaseFile())
 assert(await el('replaceConfirm').isHidden())
 assert.equal(await el('source').inputValue(),'新しい追記')

 // 3. 全行ロック時（doc.locked.length === doc.text.length）のワーカー省略ショートカット
 const callsBeforeLocked=await page.evaluate(()=>window.__workerCalls)
 await openSession('<ruby>澪<rt>みお</rt></ruby>','html')
 assert.equal(await page.evaluate(()=>window.__workerCalls),callsBeforeLocked)
 assert(await el('aiDetails').isHidden())
 assert.match(await el('preview').innerText(),/澪/)
 const origDownload=page.waitForEvent('download')
 await click('saveOriginal')
 assert.equal(await readFile(await (await origDownload).path(),'utf8'),'<ruby>澪<rt>みお</rt></ruby>')

 // 4. O(1) プレビュー部分更新（未変更行の <div> 同一参照 === と scrollTop 維持）
 const longText=['長文',...Array(22).fill('駅'),'不明','不明'].join('\n')
 await openSession(longText,'html')
 await el('preview').evaluate(box=>{
   box.scrollTop=box.scrollHeight
   window.__line5Node=box.querySelector('[data-line="5"]')
   window.__scrollBefore=box.scrollTop
 })
 assert(await page.evaluate(()=>window.__scrollBefore>0&&!!window.__line5Node))
 await el('preview').locator('[data-line="23"] button').click()
 await el('reading').fill('ふめい')
 await click('save')
 const previewCheck=await el('preview').evaluate(box=>({
   sameNode:box.querySelector('[data-line="5"]')===window.__line5Node,
   scrollDiff:Math.abs(box.scrollTop-window.__scrollBefore),
   updated:box.querySelector('[data-line="23"] button').textContent
 }))
 assert.equal(previewCheck.sameNode,true)
 assert(previewCheck.scrollDiff<2,'scrollTop drift: '+previewCheck.scrollDiff)
 assert(previewCheck.updated.includes('ふめい'))

 // 5. 古いクロージャ r の排除（SA-C4）と漢字 Omit 後の安全な空欄プリフィル（SA-W2）
 await openSession('不明駅','html')
 await el('reading').fill('ふめい')
 await el('rememberReading').check()
 await click('save')
 await el('preview').locator('button').nth(1).click()
 assert.equal(await el('reading').inputValue(),'えき')
 await el('preview').locator('button').nth(0).click()
 assert.equal(await el('reading').inputValue(),'ふめい')
 await click('omit')
 await el('preview').locator('button').nth(1).click()
 await el('preview').locator('button').nth(0).click()
 assert.match(await el('suggestion').innerText(),/読みなし/)
 assert.equal(await el('reading').inputValue(),'')
 // 既存の読みがあった漢字語「駅」を Omit して再選択しても漢字や '-' が入らない。
 await el('preview').locator('button').nth(1).click()
 await click('omit')
 await el('preview').locator('button').nth(0).click()
 await el('preview').locator('button').nth(1).click()
 assert.match(await el('suggestion').innerText(),/読みなし/)
 assert.equal(await el('reading').inputValue(),'')

 // 6. 複数スパン .risk の両側クリックとハイライト（四月一日, F-27）
 await openSession('四月一日と駅','html')
 const riskStates=await el('preview').locator('button').evaluateAll(list=>list.map(b=>[b.classList.contains('risk'),b.getAttribute('aria-pressed')]))
 assert.deepEqual(riskStates,[[true,'true'],[true,'true'],[false,'false']])
 // AI 以外の項目では「そのまま」を出さず、「読みを確定」だけで現在の読みを保てる。
 await el('preview').locator('button').nth(2).click()
 assert(await el('keep').isHidden())
 await el('preview').locator('button').nth(0).click()
 assert(await el('keep').isHidden())
 assert(await el('save').isVisible())
 assert.equal(await el('context').locator('mark').innerText(),'四月一日')
 assert.equal(await focused(),'reading')
 await el('preview').locator('button').nth(2).click()
 assert(await el('keep').isHidden())
 await el('preview').locator('button').nth(1).click()
 assert(await el('save').isVisible())
 assert.equal(await el('context').locator('mark').innerText(),'四月一日')
 assert.equal(await focused(),'reading')
 // 入力欄を変えずに確定すると現在の読みのまま確定し、結果は変わらず未確認が減る。
 const beforeKeep=await el('result').inputValue(),countBefore=await el('count').innerText()
 await click('save')
 assert.equal(await el('result').inputValue(),beforeKeep)
 assert.notEqual(await el('count').innerText(),countBefore)
 assert(await el('status').evaluate(e=>!e.classList.contains('error')))

 // 7. busy(true) の競合防止（セクション 1/2/3 無効・#cancel のみ有効）と中止後の遅延結果無視
 await el('source').fill('遅')
 await click('add')
 await el('replaceConfirm').waitFor()
 await click('confirmReplace')
 await el('busy').waitFor()
 assert(await el('cancel').isEnabled())
 for(const id of ['source','mode','add','remove','example','openFile','reading','save','keep','omit','acceptRemaining','result','copy','saveResult','saveOriginal']){
   assert(await el(id).isDisabled(),id+' should be disabled while busy')
 }
 assert.deepEqual(await el('preview').locator('button').evaluateAll(list=>list.map(b=>b.disabled)),[true,true,true])
 await click('cancel')
 await waitIdle()
 await page.waitForTimeout(500)
 assert.match(await el('preview').innerText(),/四月/)
 assert(await el('add').isEnabled())

 // 8. 警告のみの行（警告だけ）と #ack 完了時の #copy フォーカス
 await click('en')
 await openSession('警告だけ','html')
 await el('ack').waitFor()
 assert(await el('fields').isHidden())
 assert.equal(await page.getByRole('button',{name:'Acknowledge',description:/警告だけ.*Analysis was incomplete/}).count(),1)
 await el('ack').press('Enter')
 assert.equal(await focused(),'copy')
 await click('ja')

 // 9. マージ AI 提案の分割（keep）と acceptRemaining() による originals 復元＋保護語維持（I-06）
 await click('en')
 await openSession('不明駅と空','html')
 let ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[1,2,'不明駅','ふめいえき']]]))
 await click('apply')
 assert.equal(await focused(),'reviewTitle')
 assert.match(await el('kind').innerText(),/Unknown reading[\s\S]*不明/)
 assert.equal(await el('keep').innerText(),'Decline and review separately')
 await click('keep')
 assert.match(await el('context').innerText(),/不明/)
 await openSession('不明駅と空','html')
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[1,2,'不明駅','ふめいえき'],[3,3,'空','くう']]]))
 await click('apply')
 assert(await el('guardBadge').isVisible())
 await click('acceptRemaining')
 assert.equal(await focused(),'copy')
 assert(await el('resolved').isVisible())
 assert(await el('pendingWarning').isHidden())
 assert(await el('acceptRemaining').isHidden())
 const acceptedOut=await el('result').inputValue()
 assert(!acceptedOut.includes('ふめいえき'))
 assert(!acceptedOut.includes('くう'))
 assert(acceptedOut.includes('えき'))
 assert(acceptedOut.includes('そら'))
 assert(acceptedOut.includes('不明<ruby class="furigana-auto">駅'))
 await click('ja')

 // 10. インライン #removeConfirm（キャンセル復元・確定後 #result フォーカス・言語切替）
 await click('en')
 const generatedStation='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
 await el('source').fill(generatedStation)
 await click('remove')
 await el('removeConfirm').waitFor()
 assert.equal(await el('remove').getAttribute('aria-expanded'),'true')
 assert.equal(await focused(),'confirmRemove')
 assert.match(await el('removeConfirmText').innerText(),/current review/i)
 await click('ja')
 assert.match(await el('removeConfirmText').innerText(),/現在の確認作業/)
 await click('cancelRemove')
 assert(await el('removeConfirm').isHidden())
 assert.equal(await el('remove').getAttribute('aria-expanded'),'false')
 assert(await el('reviewSection').isVisible())
 assert.equal(await focused(),'remove')
 await click('remove')
 await click('confirmRemove')
 assert(await el('reviewSection').isHidden())
 assert(await el('resultSection').isVisible())
 assert.equal(await el('result').inputValue(),'駅')
 assert.equal(await focused(),'result')

 // 11. 編集可能な #result と resultDirty（非変更操作は保持、変更操作は #dirtyConfirm で保護）
 await click('ja')
 await openSession('混在\n12人と駅\n警告行','html')
 const manualNote='\n【手編集済み】'
 await el('result').fill((await el('result').inputValue())+manualNote)
 assert(await el('dirtyBanner').isVisible())
 // 入力欄を変えずに確定すると keep と同じく #dirtyConfirm を開かず手編集を維持する。
 await click('save')
 assert(await el('dirtyConfirm').isHidden())
 assert((await el('result').inputValue()).includes('【手編集済み】'))
 // ack は #dirtyConfirm を開かず手編集を維持し、準備済み AI 依頼も破棄しない。
 ai=await openAiAndRead()
 const warningOption=await el('queue').locator('option').evaluateAll(opts=>opts.find(o=>o.textContent.includes('解析に失敗'))?.value)
 await el('queue').selectOption(warningOption)
 await click('ack')
 assert(await el('dirtyConfirm').isHidden())
 assert((await el('result').inputValue()).includes('【手編集済み】'))
 assert.equal(await el('copyPrompt').isEnabled(),true)
 assert((await el('request').inputValue()).includes(ai.code))
 // apply は #dirtyConfirm を開かず手編集を維持する。
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[2,3,'12人','じゅうににん'],[4,4,'駅','うまや']]]))
 await click('apply')
 assert(await el('dirtyConfirm').isHidden())
 assert((await el('result').inputValue()).includes('【手編集済み】'))
 // acceptRemaining も #dirtyConfirm を開かず手編集を維持する。
 await click('acceptRemaining')
 assert(await el('dirtyConfirm').isHidden())
 assert((await el('result').inputValue()).includes('【手編集済み】'))

 // save（不正読みは確認なしエラー、正当読みは確認バー）・omit・batch・use は #dirtyConfirm を開く。
 await openSession('12人と駅','html')
 await el('result').fill((await el('result').inputValue())+'\n【手編集A】')
 await el('reading').fill('abc')
 await click('save')
 await waitStatus()
 assert(await el('dirtyConfirm').isHidden())
 assert(await el('status').evaluate(e=>e.classList.contains('error')))
 await el('reading').fill('じゅうににん')
 await click('save')
 await el('dirtyConfirm').waitFor()
 assert.equal(await focused(),'confirmOverwrite')
 await click('en')
 assert.match(await el('dirtyConfirmText').innerText(),/overwrite your manual edits/i)
 await click('ja')
 assert.match(await el('dirtyConfirmText').innerText(),/手編集が上書き/)
 await click('cancelOverwrite')
 assert(await el('dirtyConfirm').isHidden())
 assert.equal(await focused(),'save')
 assert((await el('result').inputValue()).includes('【手編集A】'))
 await click('save')
 await click('confirmOverwrite')
 assert(await el('dirtyBanner').isHidden())
 assert((await el('result').inputValue()).includes('じゅうににん'))
 assert(!(await el('result').inputValue()).includes('【手編集A】'))
 // omit での #dirtyConfirm
 await el('preview').locator('button').last().click()
 await el('result').fill((await el('result').inputValue())+'\n【手編集B】')
 await click('omit')
 await el('dirtyConfirm').waitFor()
 await click('cancelOverwrite')
 assert((await el('result').inputValue()).includes('【手編集B】'))
 await click('omit')
 await click('confirmOverwrite')
 assert(await el('dirtyBanner').isHidden())
 assert(!(await el('result').inputValue()).includes('えき'))
 // batch と use での #dirtyConfirm
 await openSession('12人と駅','html')
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[1,2,'12人','じゅうににん'],[3,3,'駅','うまや']]]))
 await click('apply')
 await el('result').fill((await el('result').inputValue())+'\n【手編集C】')
 await click('batch')
 await el('dirtyConfirm').waitFor()
 await click('cancelOverwrite')
 assert((await el('result').inputValue()).includes('【手編集C】'))
 await click('batch')
 await click('confirmOverwrite')
 assert((await el('result').inputValue()).includes('じゅうににん'))
 await el('result').fill((await el('result').inputValue())+'\n【手編集D】')
 await click('use')
 await el('dirtyConfirm').waitFor()
 await click('cancelOverwrite')
 assert((await el('result').inputValue()).includes('【手編集D】'))
 await click('use')
 await click('confirmOverwrite')
 assert((await el('result').inputValue()).includes('うまや'))

 // 12. クリップボード優先 AI パネル、execCommand フォールバック（SA-C1）、4連バッククォート、スキップ報告（SA-W3）、aiEpoch 競合防止
 await openSession('不明駅','html')
 ai=await openAiAndRead()
 await page.evaluate(()=>{window.__clipboardMode='ok';window.__copiedText=null})
 await click('copyPrompt')
 await waitStatus()
 assert.equal(await page.evaluate(()=>window.__copiedText),ai.req)
 // 折りたたみ済みネスト <details> に対する execCommand('copy') フォールバック（成功時は再折りたたみ、失敗時は開いたまま選択）。
 const nestedDetails=page.locator('#aiDetails details')
 assert.equal(await nestedDetails.evaluate(d=>d.open),false)
 await page.evaluate(()=>{window.__clipboardMode='deny';window.__execMode='ok';window.__execSelected=null})
 await click('copyPrompt')
 await waitStatus()
 assert.equal(await page.evaluate(()=>window.__execSelected),ai.req)
 assert.equal(await nestedDetails.evaluate(d=>d.open),false)
 assert.equal(await focused(),'copyPrompt')
 assert.match(await statusText(),/コピーしました/)
 await page.evaluate(()=>{window.__execMode='fail';window.__execSelected=null})
 await click('copyPrompt')
 await waitStatus()
 assert.equal(await nestedDetails.evaluate(d=>d.open),true)
 assert.equal(await focused(),'request')
 assert.equal(await el('request').evaluate(e=>e.selectionStart===0&&e.selectionEnd===e.value.length),true)
 assert.match(await statusText(),/手動でコピー/)
 await nestedDetails.evaluate(d=>{d.open=false})
 await page.evaluate(()=>{window.__clipboardMode='ok';window.__execMode='ok'})
 // 入力欄を変えずに「読みを確定」しても（keep 扱い）AI 依頼は破棄されない。
 await click('save')
 assert.equal(await el('copyPrompt').isEnabled(),true)
 assert((await el('request').inputValue()).includes(ai.code))
 // 前後の説明文＋4連バッククォートの寛容 JSON とスキップ報告（aiDetails 開いたまま・ボタン無効・言語切替対応）。
 const fence='````'
 await el('response').fill('こちらが回答です。\n'+fence+'json\n'+JSON.stringify([ai.code,ai.end,[[2,2,'駅','うまや'],[99,99,'存在しない','そんざいしない']]])+'\n'+fence+'\n以上です。')
 await click('apply')
 await waitStatus()
 assert.equal(await el('aiDetails').evaluate(d=>d.open),true)
 assert(await el('aiSkippedReport').isVisible())
 assert.equal(await focused(),'aiSkippedReport')
 assert(await el('copyPrompt').isDisabled())
 assert(await el('download').isDisabled())
 assert.match(await el('aiSkippedReport').innerText(),/#2.*範囲が本文と一致しません/)
 await click('en')
 assert.match(await statusText(),/Applied 1.*skipped 1/i)
 assert.match(await el('aiSkippedReport').innerText(),/#2.*Span range out of bounds/i)
 await click('ja')
 assert.match(await statusText(),/1 件反映し、1 件をスキップ/)
 assert.match(await el('aiSkippedReport').innerText(),/#2.*範囲が本文と一致しません/)
 // 保留中の AI 提案を解決すると開いたままの #aiDetails で依頼ボタンが自動復帰する（W-04）。
 await click('keep')
 await page.waitForFunction(()=>!document.getElementById('copyPrompt').disabled&&!document.getElementById('download').disabled&&document.getElementById('request').value.length>0)
 ai=await openAiAndRead()
 // replyFile.onchange 中の判断変更（resetAI）では古い応答を捨て、#aiSkippedReport も消去する（W-01）。
 await page.evaluate(()=>{
   const read=File.prototype.arrayBuffer
   File.prototype.arrayBuffer=async function(){
     File.prototype.arrayBuffer=read
     const bytes=await read.call(this)
     await new Promise(resolve=>{window.releaseReplyFile=resolve})
     return bytes
   }
 })
 await el('replyFile').setInputFiles({name:'reply.txt',mimeType:'text/plain',buffer:Buffer.from('["stale"]')})
 await page.waitForFunction(()=>!!window.releaseReplyFile)
 await el('preview').locator('button').nth(1).click()
 await el('reading').fill('えきい')
 await click('save')
 assert(await el('aiSkippedReport').isHidden())
 await page.evaluate(()=>window.releaseReplyFile())
 await page.evaluate(()=>new Promise(r=>setTimeout(r,0)))
 assert.equal(await el('response').inputValue(),'')
 assert.equal(await el('status').evaluate(e=>e.classList.contains('error')),false)
 // replyFile.onchange 中の言語切替では読み込み中のファイルを破棄しない（C-01）。
 ai=await openAiAndRead()
 await page.evaluate(()=>{
   const read=File.prototype.arrayBuffer
   window.releaseReplyFile=null
   File.prototype.arrayBuffer=async function(){
     File.prototype.arrayBuffer=read
     const bytes=await read.call(this)
     await new Promise(resolve=>{window.releaseReplyFile=resolve})
     return bytes
   }
 })
 await el('replyFile').setInputFiles({name:'reply-lang.txt',mimeType:'text/plain',buffer:Buffer.from('["kept"]')})
 await page.waitForFunction(()=>!!window.releaseReplyFile)
 await click('en')
 await page.evaluate(()=>window.releaseReplyFile())
 await page.waitForFunction(()=>document.getElementById('response').value==='["kept"]')
 await click('ja')
 await page.waitForFunction(()=>document.getElementById('request').value.startsWith('ふりがなの校正'))
 ai=await openAiAndRead()
 // #apply の非同期処理中に判断が変わったら古い応答を無視しボタンを復帰させる（W-09）。
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[2,2,'駅','うまや']]]))
 await withPausedDigest(async()=>{
   const applyingClick=click('apply')
   await page.waitForFunction(()=>!!window.releaseApply)
   assert(await el('apply').isDisabled())
   assert(await el('openReply').isDisabled())
   await el('preview').locator('button').nth(1).click()
   await el('reading').fill('えき')
   await click('save')
   await page.evaluate(()=>window.releaseApply())
   await applyingClick
 })
 assert(await el('apply').isEnabled())
 assert(await el('openReply').isEnabled())
 assert.equal(await el('queue').locator('option').count(),0)
 // スキップ 0 件の空回答では aiDetails を閉じて #reviewTitle へフォーカスする。
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[]]))
 await click('apply')
 await waitStatus()
 assert.equal(await el('aiDetails').evaluate(d=>d.open),false)
 assert(await el('aiSkippedReport').isHidden())
 assert.equal(await focused(),'reviewTitle')
 assert.match(await statusText(),/新しい変更提案はありません/)
 // #apply の非同期処理中に言語切替しても完走し、DOM とインスペクターを更新してボタンを復帰させる（C-01・I-03）。
 await click('ja')
 await openSession('不明駅','html')
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[2,2,'駅','うまや']]]))
 await withPausedDigest(async()=>{
   const applyingClick=click('apply')
   await page.waitForFunction(()=>!!window.releaseApply)
   assert(await el('apply').isDisabled())
   assert(await el('openReply').isDisabled())
   await click('en')
   await page.evaluate(()=>window.releaseApply())
   await applyingClick
 })
 await waitStatusMatch(/Applied 1 AI proposal/)
 assert(await el('apply').isEnabled())
 assert(await el('openReply').isEnabled())
 assert.match(await el('count').innerText(),/Pending 2 \/ 2/)
 assert.match(await el('suggestion').innerText(),/えき → うまや/)
 assert.equal(await el('suggestion').getAttribute('lang'),null)
 await click('ja')
 // prepare() の開始後に #apply が先に完了し、遅れて古い prepare() が返ってもボタン無効とスキップ報告を保つ（RV-01・SA-W3）。
 await openSession('不明駅','html')
 ai=await openAiAndRead()
 await openSession('不明駅','html')
 await withPausedDigest(async()=>{
   await page.locator('#aiDetails > summary').click()
   await page.waitForFunction(()=>window.releaseDigests.length===1)
   await el('response').fill(JSON.stringify([ai.code,ai.end,[[2,2,'駅','うまや'],[99,99,'存在しない','そんざいしない']]]))
   const applyingClick=click('apply')
   await page.waitForFunction(()=>window.releaseDigests.length===2)
   await page.evaluate(()=>window.releaseDigests[1]())
   await applyingClick
   await waitStatusMatch(/1 件反映し、1 件をスキップ/)
   await page.waitForFunction(()=>!document.getElementById('apply').disabled)
   assert(await el('aiSkippedReport').isVisible())
   assert(await el('copyPrompt').isDisabled())
   assert(await el('download').isDisabled())
   await page.evaluate(()=>window.releaseDigests[0]())
   await page.evaluate(()=>new Promise(r=>setTimeout(r,0)))
 },2)
 assert(await el('copyPrompt').isDisabled())
 assert(await el('download').isDisabled())
 assert(await el('aiSkippedReport').isVisible())
 assert.equal(await el('request').inputValue(),'')
 assert.match(await statusText(),/1 件反映し、1 件をスキップ/)
 // appliedCount === 0 かつ skipped.length > 0 では #aiDetails と #aiSkippedReport を保ったまま依頼ボタンが自動復帰し、新規 prepare() でレポートが消える（W-04・W-01）。
 await openSession('不明駅','html')
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[99,99,'存在しない','そんざいしない']]]))
 await click('apply')
 await waitStatusMatch(/0 件反映し、1 件をスキップ/)
 assert.equal(await el('aiDetails').evaluate(d=>d.open),true)
 assert(await el('aiSkippedReport').isVisible())
 await page.waitForFunction(()=>!document.getElementById('copyPrompt').disabled&&!document.getElementById('download').disabled&&document.getElementById('request').value.length>0)
 assert(await el('aiSkippedReport').isVisible())
 // 1 件反映＋1 件スキップ後に #aiDetails を閉じて解決し、新規に開いた prepare() で #aiSkippedReport が消える（W-01）。
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[2,2,'駅','うまや'],[99,99,'存在しない','そんざいしない']]]))
 await click('apply')
 await waitStatusMatch(/1 件反映し、1 件をスキップ/)
 assert(await el('aiSkippedReport').isVisible())
 assert(await el('copyPrompt').isDisabled())
 assert(await el('download').isDisabled())
 await page.locator('#aiDetails > summary').click()
 assert.equal(await el('aiDetails').evaluate(d=>d.open),false)
 await click('keep')
 ai=await openAiAndRead()
 assert(await el('aiSkippedReport').isHidden())
 // 非マージ AI 提案でも省略提案（omission）と基準リスク（number / unknown）が #kind に表示される（W-05）。
 await click('ja')
 await openSession('12人と駅','html')
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[1,2,'12人','じゅうににん'],[3,3,'駅','?']]]))
 await click('apply')
 await waitStatus()
 assert.match(await el('kind').innerText(),/AI 提案.*数・助数詞/)
 await click('en')
 assert.match(await el('kind').innerText(),/AI proposal.*Number or counter/)
 await click('ja')
 await click('keep')
 assert.match(await el('kind').innerText(),/AI 提案.*省略の提案/)
 await click('en')
 assert.match(await el('kind').innerText(),/AI proposal.*Suggested omission/)
 await click('ja')
 await openSession('不明駅','html')
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[1,1,'不明','ふめい']]]))
 await click('apply')
 await waitStatus()
 assert.match(await el('kind').innerText(),/AI 提案.*読みが不明です/)
 await click('en')
 assert.match(await el('kind').innerText(),/AI proposal.*Unknown reading/)
 await click('ja')

 // 13. #reading の IME 変換中 Enter 保護（F-56）
 await openSession('不明駅','html')
 await el('reading').fill('ふめい')
 await el('reading').evaluate(input=>{
   input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}))
   const ev=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})
   Object.defineProperty(ev,'keyCode',{value:229})
   input.dispatchEvent(ev)
 })
 assert.match(await el('count').innerText(),/1 \/ 1/)
 await el('reading').press('Enter')
 assert.match(await el('count').innerText(),/0 \/ 1/)
 assert((await el('result').inputValue()).includes('ふめい'))
 assert((await el('dictText').inputValue()).includes('ふめい'))
 await click('dictSummary')
 await click('dictDetach')
 await click('dictYes')
 await click('dictSummary')

 // 14. 解析失敗（error: 'analysis'）で正常なワーカーを破棄せず再利用する。
 await el('source').fill('遅')
 await click('add')
 await click('confirmReplace')
 await click('cancel')
 await page.evaluate(()=>{window.__assetInits=0})
 await openSession('駅','html')
 assert.equal(await page.evaluate(()=>window.__assetInits),1)
 await el('source').fill('解析失敗')
 await click('add')
 await click('confirmReplace')
 await waitStatus()
 assert(await el('status').evaluate(e=>e.classList.contains('error')))
 assert.match(await statusText(),/解析に失敗/)
 await click('en')
 assert.match(await statusText(),/Analysis failed/i)
 assert(await el('add').isEnabled())
 assert.equal(await page.evaluate(()=>window.__assetInits),1)
 await openSession('駅','html')
 assert.equal(await page.evaluate(()=>window.__assetInits),1)
 await click('ja')

 // 15. beforeunload の有効化と #copy / #saveResult での解除、確定（keep 扱い）/ #apply / acceptRemaining での再有効化（I-14・W-02）
 await openSession('不明駅と空','html')
 assert.equal(await beforeUnloadBlocked(),true)
 const dl=page.waitForEvent('download')
 await click('saveResult')
 await dl
 assert.equal(await beforeUnloadBlocked(),false)
 await el('result').fill('手編集')
 assert.equal(await beforeUnloadBlocked(),true)
 await page.evaluate(()=>{window.__clipboardMode='deny';window.__execMode='fail'})
 await click('copy')
 await waitStatus()
 assert.equal(await beforeUnloadBlocked(),true)
 await page.evaluate(()=>{window.__clipboardMode='ok';window.__execMode='ok'})
 await click('copy')
 await waitStatusMatch(/コピーしました/)
 assert.equal(await beforeUnloadBlocked(),false)
 await click('save')
 assert.equal(await beforeUnloadBlocked(),true)
 await click('copy')
 await waitStatusMatch(/コピーしました/)
 assert.equal(await beforeUnloadBlocked(),false)
 ai=await openAiAndRead()
 await el('response').fill(JSON.stringify([ai.code,ai.end,[[2,2,'駅','うまや']]]))
 await click('apply')
 await waitStatusMatch(/1 件反映/)
 assert.equal(await beforeUnloadBlocked(),true)
 await click('copy')
 await waitStatusMatch(/コピーしました/)
 assert.equal(await beforeUnloadBlocked(),false)
 await click('acceptRemaining')
 assert.equal(await beforeUnloadBlocked(),true)
 await click('copy')
 await waitStatusMatch(/コピーしました/)
 assert.equal(await beforeUnloadBlocked(),false)

 // 16. 狭い画面での横スクロール 0 と 0 <dialog>・0 pageerror
 for(const width of [320,390,1000]){
   await page.setViewportSize({width,height:800})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width)
 }
 assert.equal(await page.locator('dialog').count(),0)
 // ブラウザーの第一言語が日本語以外なら英語で開き、文字数には単位が付き、空欄では表示しない。
 const enPage=await browser.newPage({locale:'en-US'})
 await enPage.goto(pathToFileURL(path).href)
 assert.equal(await enPage.evaluate(()=>document.documentElement.lang),'en')
 assert.equal(await enPage.locator('#en').getAttribute('aria-pressed'),'true')
 assert.equal(await enPage.locator('#add').innerText(),'Add furigana')
 assert.equal(await enPage.locator('#length').innerText(),'')
 await enPage.locator('#source').fill('春の海')
 assert.equal(await enPage.locator('#length').innerText(),'3 characters')
 await enPage.close()
 // 実ナビゲーションで未保存時は beforeunload ダイアログが出て、コピー後は出ずに遷移・終了できることを検証する。
 const guardPage=await browser.newPage({locale:'ja-JP'})
 await guardPage.goto(pathToFileURL(path).href)
 await guardPage.locator('#source').fill('駅')
 await guardPage.locator('#add').click()
 await guardPage.locator('#reviewSection').waitFor()
 const dialogs=[]
 guardPage.on('dialog',d=>{dialogs.push(d.type());d.dismiss()})
 await guardPage.goto('about:blank').catch(()=>{})
 assert.deepEqual(dialogs,['beforeunload'])
 assert(guardPage.url().endsWith('fixture.html'))
 await guardPage.close()
 const cleanDialogs=[]
 page.on('dialog',d=>{cleanDialogs.push(d.type());d.dismiss()})
 await page.goto('about:blank')
 await page.close({runBeforeUnload:true})
 assert.deepEqual(cleanDialogs,[])
 assert.deepEqual(errors,[])
 console.log('1画面エディター・O(1)更新・インライン確認・AI・IME・beforeunload OK')
}finally{
 await browser.close()
 await rm(dir,{recursive:true,force:true})
}
