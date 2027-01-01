import {chromium,webkit} from 'playwright'
import {mkdtemp,copyFile,readdir,readFile,rm,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version
const bundleSize=(await stat('out/furigana.html')).size
assert(bundleSize<=26*1024*1024,'out/furigana.html が 26 MiB 上限を超えています: '+bundleSize)
const dir=await mkdtemp(join(tmpdir(),'furigana-only-'))
const file=join(dir,'furigana.html')
await copyFile('out/furigana.html',file)
assert.deepEqual(await readdir(dir),['furigana.html'])
const raw='<p title="A &amp; B">𠮷 <ruby>澪<rt>みお</rt></ruby>は駅へ行った。<a href="/news?a=1&amp;b=2">東京</a></p>\n<pre>変更禁止</pre>'
const stamp='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
try{
 for(const browserType of [chromium,webkit]){
   const browser=await browserType.launch(browserType===chromium?(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'}):{executablePath:process.env.WEBKIT_EXECUTABLE})
   try{
     const context=await browser.newContext({locale:'ja-JP',offline:true,viewport:{width:1000,height:800}})
     const page=await context.newPage()
     page.setDefaultTimeout(20000)
     const errors=[],hits=[]
     page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
     page.on('console',m=>{if(m.type()==='error')console.warn(m.text().slice(0,200))})
     page.on('request',r=>{if(/^https?:/.test(r.url()))hits.push(r.url())})
     await page.goto(pathToFileURL(file).href)
     const el=id=>page.locator('#'+id)
     const click=id=>el(id).click()
     const put=s=>el('source').fill(s)
     const result=()=>el('result').inputValue()
     const statusText=()=>el('status').evaluate(e=>e.textContent.trim())
     const waitStatus=()=>page.waitForFunction(()=>document.getElementById('status').textContent.trim().length>0)
     const waitIdle=()=>page.waitForFunction(()=>document.getElementById('busy').hidden)
     const beforeUnloadBlocked=()=>page.evaluate(()=>{
       const ev=new Event('beforeunload',{cancelable:true})
       window.dispatchEvent(ev)
       return ev.defaultPrevented
     })
     async function addSource(text,mode){
       if(mode)await el('mode').selectOption(mode)
       if(text!==undefined)await put(text)
       await click('add')
       if(await el('replaceConfirm').isVisible())await click('confirmReplace')
       await el('reviewSection').waitFor({timeout:45000})
       await waitIdle()
     }
     async function removeSource(text,mode){
       if(mode)await el('mode').selectOption(mode)
       if(text!==undefined)await put(text)
       await click('remove')
       await el('removeConfirm').waitFor()
       await click('confirmRemove')
       await el('resultSection').waitFor()
     }
     async function acceptAll(){
       if(await el('acceptRemaining').isVisible())await click('acceptRemaining')
       assert(await el('pendingWarning').isHidden())
     }
     async function saveText(id){
       const saved=page.waitForEvent('download',{timeout:35000})
       await click(id)
       return readFile(await (await saved).path(),'utf8')
     }
     async function upload(text,name='post.html',mimeType='text/html'){
       const expected=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
       const hadSource=(await el('source').inputValue()).length>0
       await el('file').setInputFiles({name,mimeType,buffer:Buffer.from(text)})
       if(hadSource){
         await el('replaceConfirm').waitFor()
         await click('confirmReplace')
       }
       await page.waitForFunction(exp=>document.getElementById('source').value===exp,expected)
     }
     async function openAi(){
       if(!await el('aiDetails').evaluate(d=>d.open))await page.locator('#aiDetails > summary').click()
       await page.waitForFunction(()=>document.getElementById('request').value.length>0&&!document.getElementById('copyPrompt').disabled)
       return el('request').inputValue()
     }
     async function reply(rows){
       const txt=await openAi()
       await el('response').fill(JSON.stringify([txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),rows]))
       await click('apply')
       await waitStatus()
       await page.waitForFunction(()=>!document.getElementById('aiDetails').open)
     }

     // バージョン表記・0 <dialog>・autocomplete="off"・2 モード構成（Public URL / passage / edit なし）を検証する。
     assert.equal(await el('version').innerText(),'v'+version)
     assert.equal(await page.locator('dialog').count(),0)
     for(const id of ['source','reading','response','result']){
       assert.equal(await el(id).getAttribute('autocomplete'),'off',id)
     }
     assert.deepEqual(await el('mode').locator('option').evaluateAll(list=>list.map(o=>o.value)),['html','notation'])
     assert.equal(await page.locator('#openUrl,#edit').count(),0)

     // 1. 実 IPADIC での基本往復（手動ルビ・リンク・<pre> 保護・元の本文保存・コピー・再編集・自動ルビ削除）
     const start=Date.now()
     await addSource(raw,'html')
     const ms=Date.now()-start
     const memory=await page.evaluate(()=>performance.memory?.usedJSHeapSize)
     console.log(browserType.name(),browser.version(),ms,'ms to review, page heap only',memory)
     assert(!(await el('preview').innerText()).includes('変更禁止'))
     assert.equal(await saveText('saveOriginal'),raw)
     await acceptAll()
     const annotated=await result()
     assert(annotated.includes(stamp))
     assert(annotated.includes('<ruby>澪<rt>みお</rt></ruby>'))
     await click('copy')
     await waitStatus()
     assert(['コピーしました。','選択した文字を手動でコピーしてください。'].includes(await statusText()))
     console.log('clipboard:',await statusText())
     await click('en')
     await addSource(annotated,'html')
     await el('preview').locator('button').filter({hasText:'駅'}).first().click()
     await el('reading').fill('えきい')
     await click('save')
     await acceptAll()
     const revised=await result()
     assert(revised.includes('えきい'))
     await addSource(revised,'html')
     await acceptAll()
     assert.equal(await result(),revised)
     await removeSource(revised,'html')
     assert.equal(await result(),raw)
     assert.equal(await page.evaluate(()=>document.activeElement?.id),'result')

     // 2. <html><body> を含む完全な HTML ファイルも pageSource() で遮断せず処理できる（F-37）。
     const fullHtml='<!doctype html><html><body><p>駅へ行った。</p></body></html>'
     await upload(fullHtml,'full.html','text/html')
     await addSource(undefined,'html')
     assert.equal(await statusText(),'')
     assert.match(await el('preview').innerText(),/駅/)
     assert((await result()).includes(stamp))
     assert((await result()).includes('<html><body>'))

     // 3. 不活性 HTML 処理・AI 依頼ダウンロード・折りたたみ <details> のコピーフォールバック（SA-C1）・回答適用
     await addSource('<p>今日</p><img src="https://invalid.example/x"><script>window.leak=1</script>','html')
     const txt=await openAi()
     assert(!txt.includes('leak')&&!txt.includes('invalid.example'))
     assert.equal(await saveText('download'),txt)
     // clipboard API 失敗時、閉じているネスト <details> を一時展開して execCommand('copy') する。
     const fallbackCheck=await page.evaluate(async()=>{
       const origOwn=Object.getOwnPropertyDescriptor(navigator,'clipboard')
       const origExec=document.execCommand
       const nested=document.querySelector('#aiDetails details')
       nested.open=false
       let selected=null,mode='ok'
       Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})
       document.execCommand=cmd=>{
         if(cmd!=='copy')return false
         const active=document.activeElement
         selected=active&&typeof active.value==='string'?active.value.slice(active.selectionStart,active.selectionEnd):null
         return mode==='ok'
       }
       document.getElementById('copyPrompt').click()
       await new Promise(r=>setTimeout(r,20))
       const afterOk={selected,open:nested.open}
       mode='fail'
       document.getElementById('copyPrompt').click()
       await new Promise(r=>setTimeout(r,20))
       const afterFail={open:nested.open,activeId:document.activeElement?.id,fullSel:document.getElementById('request').selectionStart===0&&document.getElementById('request').selectionEnd===document.getElementById('request').value.length}
       nested.open=false
       document.execCommand=origExec
       if(origOwn)Object.defineProperty(navigator,'clipboard',origOwn)
       else delete navigator.clipboard
       return {afterOk,afterFail}
     })
     assert.equal(fallbackCheck.afterOk.selected,txt)
     assert.equal(fallbackCheck.afterOk.open,false)
     assert.equal(fallbackCheck.afterFail.open,true)
     assert.equal(fallbackCheck.afterFail.activeId,'request')
     assert.equal(fallbackCheck.afterFail.fullSel,true)
     const answer=[txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),[[1,1,'今日','こんにち']]]
     await el('response').fill(JSON.stringify(['stale',...answer.slice(1)]))
     await click('apply')
     await waitStatus()
     assert(await el('status').evaluate(e=>e.classList.contains('error')))
     await el('replyFile').setInputFiles({name:'reply.txt',mimeType:'text/plain',buffer:Buffer.from(JSON.stringify(answer))})
     await page.waitForFunction(()=>document.getElementById('response').value.startsWith('["L1-'))
     await click('apply')
     await waitStatus()
     assert(await el('pendingWarning').isVisible())
     await click('use')
     assert((await result()).includes('こんにち'))
     assert.equal(await page.evaluate(()=>window.leak),undefined)
     assert.deepEqual(hits,[])

     // 4. 既知の決定的リスク語が実画面でも未確認項目として浮上することを検証する。
     const cases=['一人で歩いた。','四月一日','四月八日','本を一冊買った。','𠮷野家','<ruby>大阪<rt>おおさか</rt></ruby>の日本橋。']
     for(const source of cases){
       await addSource(source,'html')
       assert(await el('pendingWarning').isVisible(),source)
       assert(await el('acceptRemaining').isVisible(),source)
       await acceptAll()
     }
     await addSource('<ruby>東京<rt>とうきょう</rt></ruby>の日本橋。学校に行った。調査を行った。','html')
     await acceptAll()
     const correct=await result()
     for(const kana of ['にほんばし','い','おこな'])assert(correct.includes('<rt>'+kana+'</rt>'),kana)

     // 5. 本文差し替え前のインライン確認（取り消し時は編集形式も保持）
     await put('下書き')
     await el('mode').selectOption('notation')
     await click('example')
     await el('replaceConfirm').waitFor()
     await click('cancelReplace')
     await el('file').setInputFiles({name:'post.html',mimeType:'text/html',buffer:Buffer.from('別の本文')})
     await el('replaceConfirm').waitFor()
     await click('cancelReplace')
     assert.equal(await el('source').inputValue(),'下書き')
     assert.equal(await el('mode').inputValue(),'notation')
     await click('example')
     await click('confirmReplace')
     assert((await el('source').inputValue()).includes('春の海'))
     assert.equal(await el('mode').inputValue(),'html')

     // 6. 決定的な未保護対象（12人）の一括採用（#batch）と保護語（雨・明日）の除外検証（SA-W4）
     await addSource('12人。雨。明日','html')
     await reply([[1,2,'12人','じゅうににん'],[3,3,'雨','あま'],[4,4,'明日','あす']])
     assert(await el('batch').isVisible())
     assert.match(await el('batch').innerText(),/\(1\)/)
     await click('batch')
     assert(await el('batch').isHidden())
     assert(await el('pendingWarning').isVisible())
     assert(await el('guardBadge').isVisible())
     assert.match(await el('suggestion').innerText(),/あめ.*あま/)
     await acceptAll()
     assert.match(await result(),/12人<rt>じゅうににん.*雨<rt>あめ.*明日<rt>あした/)

     // 7. コードブロック・はてな記法・Fotolife の保護と単一 #skippedDetails
     const block='>|\n秘密\n<ruby>非公開見本<rt>みほん</rt></ruby>\n'+stamp+'\n|<\n~~~html\n<html><script>\n~~~~'
     await addSource('春だ。\n'+block+'\n空だ。','notation')
     assert.doesNotMatch(await el('preview').innerText(),/秘密|非公開見本|駅/)
     for(const language of ['ja','en']){
       await click(language)
       const header=language==='ja'?'ふりがなの校正':'Furigana review'
       if(!await el('aiDetails').evaluate(d=>d.open))await page.locator('#aiDetails > summary').click()
       await page.waitForFunction(prefix=>document.getElementById('request').value.startsWith(prefix),header)
       const dlTxt=await saveText('download')
       assert.equal(dlTxt,await el('request').inputValue())
       assert.doesNotMatch(dlTxt,/秘密|非公開見本|みほん|駅/)
       assert.match(dlTxt,/春/)
     }
     assert((await result()).includes(block))
     const photo='[f:id:sample:20260101000000j:image:w300:right:alt=写真の秘密:title=]'
     const originalPhoto=photo+'駅\r\n<ruby>澪<rt>みお</rt></ruby>\r\n    飛ばした行'
     await upload(originalPhoto,'image.md','text/markdown')
     await page.waitForFunction(()=>document.querySelector('#mode').value==='notation')
     await addSource()
     assert.doesNotMatch(await el('preview').innerText(),/秘密|f:id:/)
     assert(await el('skippedDetails').isVisible())
     await page.locator('#skippedDetails > summary').click()
     assert.match(await el('skippedContent').innerText(),/Line 3/)
     assert.doesNotMatch(await el('skippedContent').innerText(),/写真の秘密|f:id:|飛ばした行/)
     for(const lang of ['ja','en']){
       await click(lang)
       const header=lang==='ja'?'ふりがなの校正':'Furigana review'
       if(!await el('aiDetails').evaluate(d=>d.open))await page.locator('#aiDetails > summary').click()
       await page.waitForFunction(prefix=>document.getElementById('request').value.startsWith(prefix),header)
       const dlTxt=await saveText('download')
       assert.match(dlTxt,/駅/)
       assert.doesNotMatch(dlTxt,/写真の秘密|f:id:|飛ばした行/)
     }
     assert.equal(await saveText('saveResult'),originalPhoto.replace('駅',stamp))
     await el('preview').locator('button').first().click()
     await el('reading').fill('うまや')
     await click('save')
     assert((await result()).includes('うまや'))
     await upload(photo+stamp,'image.md','text/markdown')
     await removeSource()
     assert.equal(await result(),photo+'駅')

     // 8. protectedOnly ショートカット（SA-W5）
     const protectedOnly='>|\r\n<html><pre>\r\n秘密\r\n'+stamp+'\r\n|<'
     for(const action of ['add','remove']){
       const marked=action==='remove'
       const sample=protectedOnly+'\r\n'+(marked?stamp:'駅')
       await upload(sample,'post.md','text/markdown')
       await page.waitForFunction(()=>document.querySelector('#mode').value==='notation')
       if(action==='remove')await removeSource()
       else{await addSource();assert.doesNotMatch(await el('preview').innerText(),/秘密/)}
       assert.equal(await saveText('saveResult'),protectedOnly+'\r\n'+(action==='remove'?'駅':stamp))
       assert.equal(await saveText('saveOriginal'),sample)
     }
     await upload(protectedOnly,'only.md','text/markdown')
     await addSource(undefined,'notation')
     assert(await el('aiDetails').isHidden())
     assert.equal(await saveText('saveResult'),protectedOnly)

     // 9. CRLF/CR/混在改行の二経路ラウンドトリップ（I-07）と手編集後（resultDirty = true）のエクスポート
     await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}}))
     for(const endings of [['\n','\n'],['\r\n','\r\n'],['\r\n','\n'],['\r','\r\n']]){
       const src='<p>駅</p>'+endings[0]+'<p>かな</p>'+endings[1]
       const marked=src.replace('駅',stamp)
       for(const action of ['add','remove']){
         const input=action==='remove'?marked:src
         const expected=action==='add'?marked:src
         await upload(input)
         if(action==='remove')await removeSource(undefined,'html')
         else await addSource(undefined,'html')
         await page.evaluate(()=>{window.copied=null})
         await click('copy')
         await waitStatus()
         assert.equal(await page.evaluate(()=>window.copied),expected)
         assert.equal(await saveText('saveResult'),expected)
         assert.equal(await saveText('saveOriginal'),input)
       }
     }
     // 手編集された #result はそのままコピー・保存され、beforeunload も解除される（I-14）。
     await addSource('<p>駅</p>','html')
     assert.equal(await beforeUnloadBlocked(),true)
     const manualEdited='<p>手編集した本文</p>\n'
     await el('result').fill(manualEdited)
     assert(await el('dirtyBanner').isVisible())
     assert.equal(await beforeUnloadBlocked(),true)
     await page.evaluate(()=>{window.copied=null})
     await click('copy')
     await waitStatus()
     assert.equal(await page.evaluate(()=>window.copied),manualEdited)
     assert.equal(await beforeUnloadBlocked(),false)
     assert.equal(await saveText('saveResult'),manualEdited)
     assert.equal(await beforeUnloadBlocked(),false)

     // 辞書は単独 HTML でも使え、記事以外の語やファイル名はプロンプトにもワーカーにも渡さない。
     await page.evaluate(()=>{
       const post=Worker.prototype.postMessage
       window.articleJobs=[]
       Worker.prototype.postMessage=function(data,...rest){
         if(data.text)window.articleJobs.push(data)
         return post.call(this,data,...rest)
       }
     })
     await click('dictSummary')
     const dictionary='日本橋 にっぽんばし\n月森堂 つきもりどう'
     await el('dictFile').setInputFiles({name:'town-list.txt',mimeType:'text/plain',buffer:Buffer.from(dictionary)})
     await page.waitForFunction(()=>document.querySelector('#dictText').value.includes('月森堂'))
     assert.equal(await saveText('downloadDict'),dictionary)
     await addSource('大阪の日本橋。','html')
     await click('matchApply')
     assert.match(await result(),/にっぽんばし/)
     const prompt=await openAi()
     const jobs=await page.evaluate(()=>window.articleJobs)
     assert.equal(jobs.length,1)
     for(const value of [await result(),prompt,JSON.stringify(jobs)])assert.doesNotMatch(value,/月森堂|つきもりどう|town-list/)
     assert(!JSON.stringify(jobs).includes('にっぽんばし'))
     assert.equal(await saveText('saveResult'),await result())
     assert(!await beforeUnloadBlocked())
     if(await page.evaluate(()=>typeof indexedDB.databases==='function'))assert.deepEqual(await page.evaluate(()=>indexedDB.databases()),[])
     // 10. ブラウザ保存ゼロ・Cookie ゼロ（local-recovery.browser.js から移設、I-09）と安全なタブ閉鎖
     assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
     assert.deepEqual(await context.cookies(),[])
     const dialogs=[]
     page.on('dialog',d=>{dialogs.push(d.type());d.dismiss()})
     await page.goto('about:blank')
     await page.close({runBeforeUnload:true})
     assert.deepEqual(dialogs,[])
     await context.close()

     // 11. タッチ端末想定（hasTouch: true）の 320px / 390px で 44x44px 以上・横スクロール 0 を検証する（SA-W6）。
     const touchContext=await browser.newContext({locale:'ja-JP',offline:true,hasTouch:true,viewport:{width:320,height:820}})
     try{
       const touchPage=await touchContext.newPage()
       touchPage.setDefaultTimeout(20000)
       touchPage.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
       touchPage.on('request',r=>{if(/^https?:/.test(r.url()))hits.push(r.url())})
       await touchPage.goto(pathToFileURL(file).href)
       const tel=id=>touchPage.locator('#'+id)
       async function touchSize(locator,label){
         await locator.scrollIntoViewIfNeeded()
         const box=await locator.boundingBox()
         assert(box&&box.width>=44&&box.height>=44,label+' '+JSON.stringify(box))
       }
       await tel('source').fill('四月一日、駅へ。\n12人。')
       await tel('add').click()
       await tel('reviewSection').waitFor({timeout:45000})
       await touchPage.waitForFunction(()=>document.getElementById('busy').hidden)
       for(const width of [320,390]){
         await touchPage.setViewportSize({width,height:820})
         assert(await touchPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'touch overflow at '+width)
         for(const id of ['mode','add','remove','queue','reading','save','omit','acceptRemaining','copy','saveResult']){
           await touchSize(tel(id),id+'@'+width)
         }
         await touchSize(tel('preview').locator('button.risk').first(),'preview.risk@'+width)
         await touchSize(tel('preview').locator('button:not(.risk)').first(),'preview.word@'+width)
       }
       const dl=touchPage.waitForEvent('download')
       await tel('saveResult').click()
       await dl
       assert.deepEqual(await touchPage.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
       assert.deepEqual(await touchContext.cookies(),[])
       const touchDialogs=[]
       touchPage.on('dialog',d=>{touchDialogs.push(d.type());d.dismiss()})
       await touchPage.goto('about:blank')
       await touchPage.close({runBeforeUnload:true})
       assert.deepEqual(touchDialogs,[])
     }finally{await touchContext.close()}

     assert.deepEqual(hits,[])
     assert.deepEqual(errors,[])
     console.log(browserType.name(),browser.version(),'単一HTML往復・0通信・0保存・タッチ44px・改行保持 OK')
   }finally{await browser.close()}
 }
}finally{await rm(dir,{recursive:true,force:true})}
