import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'

const html=pathToFileURL(resolve('out/furigana.html')).href
const owned='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
const cases=[
 ['html','add','\uFEFF<p>辛い唐辛子。仕事が辛い。明日</p>\r\n<pre>秘密</pre>\r'],
 ['notation','add','# 見出し\n[f:id:sample:20260101000000j:plain]人気のない夜道。人気のある歌手。'],
 ['passage','add','人気。'.repeat(291)],
 ['html','edit','<ruby>澪<rt>みお</rt></ruby>'+owned]
]
for(const type of [chromium,webkit]){
 const browser=await type.launch(type===chromium?(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'}):{executablePath:process.env.WEBKIT_EXECUTABLE})
 const saved=[],errors=[],hits=[]
 try{
   for(const restoring of [false,true]){
     const context=await browser.newContext({offline:true,viewport:{width:restoring?320:1024,height:840}})
     const page=await context.newPage()
     page.setDefaultTimeout(45000)
     page.on('request',r=>{if(/^https?:/.test(r.url()))hits.push(r.url())})
     page.on('pageerror',e=>errors.push(e.message))
     await page.goto(html)
     const el=id=>page.locator('#'+id)
     const click=id=>el(id).click()
     if(restoring)await click('en')
     async function download(id,name){
       const event=page.waitForEvent('download')
       await el(id).press('Enter')
       const file=await event
       assert.equal(file.suggestedFilename(),name)
       return readFile(await file.path())
     }
     const save=()=>download('saveReview','furigana-private-review.json')
     for(const [index,[mode,action,raw]] of cases.entries()){
       if(!restoring){
         const file={name:mode==='notation'?'post.md':'post.html',mimeType:'text/plain',buffer:Buffer.from(raw)}
         await el('file').setInputFiles(file)
         await page.waitForFunction(()=>document.querySelector('#source').value.length>0)
         await el('mode').selectOption(mode)
         await click(action)
         await el('preview').waitFor()
         if(index===0){
           await el('reading').fill('からい')
           await click('save')
           await click('aiOpen')
           await el('aiPanel').waitFor()
           const txt=await el('request').inputValue()
           assert.doesNotMatch(txt,/秘密|private-review/)
           // 保護語「仕事」は除外され、未保護の「明日」だけが一括承認の対象になる。
           const rows=[[3,3,'仕事','おしごと'],[4,4,'辛い','からい'],[5,5,'明日','あす']]
           await el('response').fill(JSON.stringify([txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),rows]))
           await click('apply')
           await el('aiPanel').waitFor({state:'hidden'})
           assert(await el('batch').isVisible())
           assert.match(await el('batch').innerText(),/\(1\)/)
         }
         if(index===1)await click('omit')
         if(index===2){
           assert.equal(await el('queue').locator('option').count(),291)
           await click('keep')
         }
         if(index===3){
           await el('preview').locator('button').first().click()
           await el('reading').fill('うまや')
           await click('save')
         }
         if(index!==3)await el('reading').fill('みかくてい')
         assert.match(await el('privateInfo').innerText(),/暗号化/)
       }else{
         const picker=page.waitForEvent('filechooser')
         await el('openReview').press('Enter')
         await (await picker).setFiles({name:'review.json',mimeType:'application/json',buffer:saved[index].data})
         await el('preview').waitFor()
         assert.equal(await page.evaluate(()=>document.activeElement.id),index===3?'next':'reading')
         assert.match(await el('privateInfo').innerText(),/unencrypted/i)
         assert.equal(await el('mode').inputValue(),mode)
         assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
       }
       const data=await save()
       assert.equal(JSON.parse(data)[4],raw.replace(/^\uFEFF/,''))
       assert(!data.includes('みかくてい'))
       const state=[await el('queue').locator('option').allTextContents(),await el('batch').isVisible(),await el('next').isDisabled()]
       if(restoring){
         assert(data.equals(saved[index].data))
         assert.deepEqual(state,saved[index].state)
       }else saved.push({state,data})
       if(await el('batch').isVisible())await click('batch')
       await page.evaluate(()=>{
         const get=id=>document.getElementById(id)
         for(let j=0;j<300&&get('next').disabled;j++)get(get('ack').hidden?'keep':'ack').click()
       })
       assert(await el('next').isEnabled())
       await click('next')
       const result=await download('saveResult','furigana.txt')
       if(restoring)assert(result.equals(saved[index].result))
       else saved[index].result=result
       console.log(type.name(),restoring?'復元':'保存',index+1,mode,result.length)
       await click('again')
     }
     assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0])
     assert.deepEqual(await context.cookies(),[])
     await context.close()
   }
   assert.deepEqual(hits,[])
   assert.deepEqual(errors,[])
   console.log(type.name(),browser.version(),'再起動後も4件の判断と結果が一致、291件の確認、通信なし')
 }finally{await browser.close()}
}
