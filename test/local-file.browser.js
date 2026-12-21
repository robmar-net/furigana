import {chromium,webkit} from 'playwright'
import {mkdtemp,copyFile,readdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version
const dir=await mkdtemp(join(tmpdir(),'furigana-only-'))
const file=join(dir,'furigana.html')
await copyFile('out/furigana.html',file)
assert.deepEqual(await readdir(dir),['furigana.html'])
const raw='<p title="A &amp; B">𠮷 <ruby>澪<rt>みお</rt></ruby>は駅へ行った。<a href="/news?a=1&amp;b=2">東京</a></p>\n<pre>変更禁止</pre>'
const stamp='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
for(const browserType of [chromium,webkit]){
 const browser=await browserType.launch(browserType===chromium?(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'}):{executablePath:process.env.WEBKIT_EXECUTABLE})
 try{
   const page=await browser.newPage({offline:true,viewport:{width:1000,height:800}})
   page.setDefaultTimeout(15000)
   const errors=[],hits=[]
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
   page.on('console',m=>{if(m.type()==='error')console.warn(m.text().slice(0,200))})
   page.on('request',r=>{if(/^https?:/.test(r.url()))hits.push(r.url())})
   await page.goto(pathToFileURL(file).href)
   const el=id=>page.locator('#'+id)
   assert.equal(await el('version').innerText(),'v'+version)
   for(const id of ['source','response','result'])assert.equal(await el(id).getAttribute('autocomplete'),'off',id)
   const click=id=>el(id).click()
   const put=s=>el('source').fill(s)
   const result=()=>el('result').inputValue()
   async function finish(){
     for(let i=0;i<20&&await el('next').isDisabled();i++){
       if(await el('ack').isVisible())await click('ack')
       else await click('keep')
     }
     await click('next')
   }
   await put(raw)
   const start=Date.now()
   await click('add')
   await el('preview').waitFor({timeout:45000})
   const ms=Date.now()-start
   const memory=await page.evaluate(()=>performance.memory?.usedJSHeapSize)
   console.log(browserType.name(),browser.version(),ms,'ms to review, page heap only',memory)
   assert(!(await el('preview').innerText()).includes('変更禁止'))
   await click('original')
   assert.equal(await el('clean').inputValue(),raw)
   const clean=page.waitForEvent('download')
   await click('saveOriginal')
   assert.equal(await readFile(await (await clean).path(),'utf8'),raw)
   await click('close')
   await finish()
   const annotated=await result()
   assert(annotated.includes(stamp))
   assert(annotated.includes('<ruby>澪<rt>みお</rt></ruby>'))
   await click('copy')
   await el('status').waitFor()
   assert(['コピーしました。','選択した文字を手動でコピーしてください。'].includes(await el('status').innerText()))
   console.log('clipboard:',await el('status').innerText())
   await click('again')
   await click('en')
   await put(annotated)
   await click('edit')
   const station=el('preview').locator('button').filter({hasText:'駅'}).first()
   await station.click()
   await el('reading').fill('えきい')
   await click('save')
   await finish()
   const revised=await result()
   assert(revised.includes('えきい'))
   await click('again')
   await put(revised)
   await click('add')
   await el('preview').waitFor()
   await finish()
   assert.equal(await result(),revised)
   await click('again')
   await put(revised)
   await click('remove')
   await click('confirm')
   assert.equal(await result(),raw)
   await click('again')
   await put('<p>今日</p><img src="https://invalid.example/x"><script>window.leak=1</script>')
   await click('add')
   await click('aiOpen')
   await el('aiPanel').waitFor()
   const txt=await el('request').inputValue()
   assert(!txt.includes('leak')&&!txt.includes('invalid.example'))
   const download=page.waitForEvent('download')
   await click('download')
   assert.equal(await readFile(await (await download).path(),'utf8'),txt)
   const answer=[txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),[[1,1,'今日','こんにち']]]
   await el('response').fill(JSON.stringify(['stale',...answer.slice(1)]))
   await click('apply')
   assert(await el('status').isVisible())
   await el('replyFile').setInputFiles({name:'reply.txt',mimeType:'text/plain',buffer:Buffer.from(JSON.stringify(answer))})
   await page.waitForFunction(()=>document.getElementById('response').value.startsWith('["L1-'))
   await click('apply')
   assert(await el('next').isDisabled())
   await click('use')
   await finish()
   assert((await result()).includes('こんにち'))
   assert.equal(await page.evaluate(()=>window.leak),undefined)
   assert.deepEqual(hits,[])
   await click('again')
   // 既知の見逃しを実際の画面でも検査する。
   const cases=['一人で歩いた。','四月一日','四月八日','本を一冊買った。','𠮷野家','<ruby>大阪<rt>おおさか</rt></ruby>の日本橋。']
   for(const source of cases){
     await put(source)
     await click('add')
     await el('preview').waitFor()
     assert(await el('next').isDisabled(),source)
     await finish()
     await click('again')
   }
   await put('<ruby>東京<rt>とうきょう</rt></ruby>の日本橋。学校に行った。調査を行った。')
   await click('add')
   await el('preview').waitFor()
   await finish()
   const correct=await result()
   for(const kana of ['にほんばし','い','おこな'])assert(correct.includes('<rt>'+kana+'</rt>'),kana)
   await click('again')
   async function touchSize(id){
     const box=await el(id).boundingBox()
     assert(box&&box.width>=44&&box.height>=44,id+' '+JSON.stringify(box))
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   async function saveText(id){
     const saved=page.waitForEvent('download',{timeout:35000})
     await click(id)
     return readFile(await (await saved).path(),'utf8')
   }
   async function upload(text){
     await el('file').setInputFiles({name:'post.html',mimeType:'text/html',buffer:Buffer.from(text)})
   }
   // 本文の差し替え前に確認し、取り消した場合は編集形式も守る。
   await put('下書き')
   await el('mode').selectOption('notation')
   await click('example')
   await el('modal').waitFor()
   await click('close')
   await upload('別の本文')
   await el('modal').waitFor()
   await page.keyboard.press('Escape')
   assert.equal(await el('source').inputValue(),'下書き')
   assert.equal(await el('mode').inputValue(),'notation')
   await click('example')
   await click('confirm')
   assert((await el('source').inputValue()).includes('春の海'))
   for(const width of [390,1000]){
     await page.setViewportSize({width,height:844})
     await touchSize('mode')
   }
   // 辞書が一致しても、同じ表記の地名は出現箇所ごとに確認する。
   await page.setViewportSize({width:390,height:844})
   await put('東京の日本橋。大阪の日本橋。')
   await click('add')
   await el('preview').waitFor()
   await touchSize('queue')
   assert.equal(await el('queue').locator('option').count(),2)
   const choices=el('candidates').locator('button')
   assert.equal(await choices.count(),2)
   for(const lang of ['en','ja']){
     await click(lang)
     assert.match(await el('kind').innerText(),lang==='ja'?/地名/:/place name/i)
     assert.equal(await el('reading').inputValue(),'にほんばし')
     for(const button of await choices.all()){
       const box=await button.boundingBox()
       assert(box.width>=44&&box.height>=44)
     }
   }
   await click('manual')
   await touchSize('line')
   await click('close')
   await click('keep')
   await click('en')
   const choice=choices.filter({hasText:'にっぽんばし'})
   await choice.focus()
   await choice.press('Enter')
   assert(await el('next').evaluate(e=>e===document.activeElement))
   assert.match(await el('count').innerText(),/0 \/ 2/)
   await finish()
   assert.match(await result(),/日本橋<rt>にほんばし.*日本橋<rt>にっぽんばし/)
   await click('again')
   async function reply(rows){
     await click('aiOpen')
     await el('aiPanel').waitFor()
     const txt=await el('request').inputValue()
     await el('response').fill(JSON.stringify([txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),rows]))
     await click('apply')
     await el('aiPanel').waitFor({state:'hidden'})
   }
   await page.setViewportSize({width:320,height:820})
   await put('辛い唐辛子。\n仕事が辛い。\n人気のない夜道。\n人気のある歌手。')
   await click('add')
   await el('preview').waitFor()
   assert.equal(await el('queue').locator('option').count(),4)
   assert.match(await el('kind').innerText(),/multiple readings/i)
   await reply([])
   await el('preview').locator('button').filter({hasText:'人気'}).first().click()
   assert((await choices.allTextContents()).includes('ひとけ'))
   await click('ja')
   assert.match(await el('kind').innerText(),/複数/)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await reply([[1,1,'辛い','からい'],[5,5,'人気','ひとけ']])
   assert(await el('batch').isHidden())
   await click('use')
   await click('use')
   assert(await el('next').isDisabled())
   await finish()
   assert.match(await result(),/辛<rt>から.*\n.*辛<rt>つら.*\n.*人気<rt>ひとけ.*\n.*人気<rt>にんき/)
   await click('again')
   await click('en')
   await put('東京都の三田駅。兵庫県の三田駅。')
   await click('add')
   await el('preview').waitFor()
   await reply([])
   await touchSize('queue')
   assert.equal(await el('queue').locator('option').count(),2)
   assert((await choices.allTextContents()).includes('みた'))
   await click('keep')
   await click('ja')
   await choices.filter({hasText:'さんだ'}).click()
   await finish()
   assert.match(await result(),/三田<rt>みた.*三田<rt>さんだ/)
   await click('again')
   await page.setViewportSize({width:1000,height:820})
   await put('東京の日本橋駅。雨。明日')
   await click('add')
   await el('preview').waitFor()
   await reply([[2,3,'日本橋駅','にっぽんばしえき'],[4,4,'雨','あま'],[5,5,'明日','あす']])
   await click('en')
   assert.match(await el('kind').innerText(),/日本橋/)
   assert.equal(await choices.count(),0)
   // 保護語「雨」は一括承認に含めず、未保護の「明日」だけを一括承認する。
   assert.match(await el('batch').innerText(),/\(1\)/)
   await click('batch')
   assert(await el('batch').isHidden())
   assert(await el('next').isDisabled())
   await click('keep')
   assert.equal(await choices.count(),2)
   assert(await el('next').isDisabled())
   await click('keep')
   assert(await el('next').isDisabled())
   assert.match(await el('suggestion').innerText(),/あめ.*あま/)
   await finish()
   assert.match(await result(),/にほんばし.*雨<rt>あめ.*明日<rt>あす/)
   await click('again')
   // コード中のルビは、原稿には残し、依頼ファイルとプレビューには含めない。
   const block='>|\n秘密\n<ruby>非公開見本<rt>みほん</rt></ruby>\n'+stamp+'\n|<\n~~~html\n<html><script>\n~~~~'
   await put('春だ。\n'+block+'\n空だ。')
   await el('mode').selectOption('notation')
   await click('add')
   await el('preview').waitFor()
   assert.doesNotMatch(await el('preview').innerText(),/秘密|非公開見本|駅/)
   for(const language of ['ja','en']){
     await click(language)
     await click('aiOpen')
     const header=language==='ja'?'ふりがなの校正':'Furigana review'
     await page.waitForFunction(prefix=>document.getElementById('request').value.startsWith(prefix),header)
     const txt=await saveText('download')
     assert.equal(txt,await el('request').inputValue())
     assert.doesNotMatch(txt,/秘密|非公開見本|みほん|駅/)
     assert.match(txt,/春/)
   }
   await finish()
   assert((await result()).includes(block))
   await click('again')
   const photo='[f:id:sample:20260101000000j:image:w300:right:alt=写真の秘密:title=]'
   const originalPhoto=photo+'駅\r\n<ruby>澪<rt>みお</rt></ruby>\r\n    飛ばした行'
   for(const [action,input,expected] of [
     ['add',originalPhoto,photo+stamp],['add',photo+stamp,photo+stamp],
     ['edit',photo+stamp,photo+stamp.replace('えき','うまや')],['remove',photo+stamp,photo+'駅']
   ]){
     await el('file').setInputFiles({name:'image.md',mimeType:'text/markdown',buffer:Buffer.from(input)})
     await page.waitForFunction(()=>document.querySelector('#mode').value==='notation')
     await click(action)
     if(action==='remove')await click('confirm')
     else{
       await el('preview').waitFor()
       assert.doesNotMatch(await el('preview').innerText(),/秘密|f:id:/)
       if(action==='edit'){
         await el('preview').locator('button').first().click()
         await el('reading').fill('うまや')
         await click('save')
       }
       if(input===originalPhoto){
         assert.match(await el('workSkipped').innerText(),/Line 3/)
         assert.doesNotMatch(await el('workSkipped').innerText(),/写真の秘密|f:id:|飛ばした行/)
       }
       if(input===originalPhoto)for(const lang of ['ja','en']){
         await click(lang)
         await click('aiOpen')
         await page.waitForFunction(prefix=>document.getElementById('request').value.startsWith(prefix),lang==='ja'?'ふりがなの校正':'Furigana review')
         const txt=await saveText('download')
         assert.match(txt,/駅/)
         assert.doesNotMatch(txt,/写真の秘密|f:id:|飛ばした行/)
       }
       await finish()
     }
     if(input===originalPhoto)assert.equal(await saveText('saveResult'),originalPhoto.replace('駅',stamp))
     else assert.equal(await result(),expected)
     if(input===originalPhoto){
       assert.match(await el('doneSkipped').innerText(),/Line 3/)
       assert.doesNotMatch(await el('doneSkipped').innerText(),/写真の秘密|f:id:|飛ばした行/)
     }
     await click('again')
   }
   const protectedOnly='>|\r\n<html><pre>\r\n秘密\r\n'+stamp+'\r\n|<'
   for(const action of ['add','edit','remove']){
     const marked=action!=='add'
     const raw=protectedOnly+'\r\n'+(marked?stamp:'駅')
     await el('file').setInputFiles({name:'post.md',mimeType:'text/markdown',buffer:Buffer.from(raw)})
     await page.waitForFunction(()=>document.querySelector('#mode').value==='notation')
     await click(action)
     if(action==='remove')await click('confirm')
     else{await el('preview').waitFor();assert.doesNotMatch(await el('preview').innerText(),/秘密/);await finish()}
     assert.equal(await saveText('saveResult'),protectedOnly+'\r\n'+(action==='remove'?'駅':stamp))
     await click('doneOriginal')
     assert.equal(await saveText('saveOriginal'),raw)
     await click('close')
     await click('again')
   }
   await put(protectedOnly)
   await el('mode').selectOption('notation')
   await click('add')
   await el('work').waitFor()
   assert(await el('aiOpen').isHidden())
   await finish()
   await click('again')
   // OS で変換される前の文字列と、ダウンロードされた UTF-8 を照合する。
   await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}))
   for(const endings of [['\n','\n'],['\r\n','\r\n'],['\r\n','\n'],['\r','\r\n']]){
     const raw='<p>駅</p>'+endings[0]+'<p>かな</p>'+endings[1]
     const marked=raw.replace('駅',stamp)
     for(const action of ['edit','add','remove']){
       const source=action==='remove'?marked:raw
       const expected=action==='add'?marked:raw
       await upload(source)
       await page.waitForFunction(()=>!!document.querySelector('#source').value)
       await click(action)
       if(action==='remove')await click('confirm')
       else{await el('preview').waitFor();await finish()}
       await page.evaluate(()=>window.copied=null)
       await click('copy')
       assert.equal(await page.evaluate(()=>window.copied),expected)
       assert.equal(await saveText('saveResult'),expected)
       await click('doneOriginal')
       assert.equal(await saveText('saveOriginal'),source)
       await click('close')
       await click('again')
     }
   }
   await put('段落を挿入する前の本文')
   await click('openUrl')
   await el('url').fill('https://example.hatenablog.com/entry/test')
   await page.route('https://example.hatenablog.com/**',r=>r.fulfill({contentType:'text/html;charset=utf-8',headers:{'Access-Control-Allow-Origin':'*'},body:'<body class="page-entry"><article class="entry"><div class="entry-content"><p>青い海</p></div></article>'}))
   await click('fetch')
   await el('insert').waitFor()
   await touchSize('passages')
   await click('insert')
   await click('close')
   assert.equal(await el('source').inputValue(),'段落を挿入する前の本文')
   await click('insert')
   await click('confirm')
   assert.equal(await el('source').inputValue(),'青い海')
   assert.equal(await el('mode').inputValue(),'passage')
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
   assert.deepEqual(hits,['https://example.hatenablog.com/entry/test'])
   assert.deepEqual(errors,[])
   console.log('オフラインの往復・校正・許可した取得 OK')
 }finally{await browser.close()}
}
