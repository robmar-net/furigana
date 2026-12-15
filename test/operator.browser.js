import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {serve} from '../src/server.js'

export const chrome=()=>chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'})
export async function operator(test,site='hatena'){
 const dir=await mkdtemp(path.join(os.tmpdir(),'furi-ui-'))
 const origin='https://example.org'
 const config={site,origin}
 await writeFile(path.join(dir,'site.local.json'),JSON.stringify(config))
 const browser=await chrome()
 let app=await serve({dir,config})
 const page=await browser.newPage()
 const errors=[]
 page.setDefaultTimeout(7500)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
   const u=r.request().url()
   if(u.startsWith(app.url+'/')||u.startsWith('blob:'))return r.continue()
   errors.push(u);return r.abort()
 })
 const action=a=>page.locator('[data-action="'+a+'"]')
 const click=a=>action(a).click()
 const download=async a=>{
   const [file]=await Promise.all([page.waitForEvent('download'),click(a)])
   const text=await readFile(await file.path(),'utf8')
   return {name:file.suggestedFilename(),text}
 }
 const url=origin+(site==='hatena'?'/entry/story':'/novel?a=2')
 const select=async()=>{
   await page.fill('#entry',url)
   await page.setInputFiles('#source','test/fixtures/'+site+'.html')
 }
 const prepare=async()=>{
   await select()
   await action('confirm').waitFor()
   if(site==='hatena'){
     assert.match(await page.innerText('body'),/澪（みお）/)
     assert.doesNotMatch(await page.innerText('body'),/内緒|非公開/)
   }
   await click('confirm')
   await action('download').waitFor()
 }
 async function restart(){
   await new Promise(resolve=>{app.server.close(resolve);app.server.closeAllConnections()})
   app=await serve({dir,config})
   await page.goto(app.url)
   await page.waitForSelector('#entry')
 }
 const open=async file=>page.setInputFiles('#source',{name:file.name,mimeType:'application/json',buffer:Buffer.from(file.text)})
 try{
   await page.goto(app.url)
   await page.waitForSelector('#entry')
   await test({dir,page,click,action,download,select,prepare,restart,open,url})
   assert.deepEqual(errors,[])
   return {dir,url}
 }finally{await browser.close();app.server.close()}
}
export function reply(text,rows){
 return JSON.stringify([text.match(/"(F2-[a-f0-9]+)","END_CODE"/)[1],text.trim().slice(-14),rows])
}
export async function widths(page){
 for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:820})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'幅 '+width+' '+await page.innerText('h1'))
 }
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 await operator(async({page,click,action,select,prepare,download,open,restart})=>{
   assert.equal(await page.locator('html').getAttribute('lang'),'ja')
   await widths(page)
   await page.evaluate(()=>{
     const original=File.prototype.arrayBuffer
     File.prototype.arrayBuffer=async function(){await new Promise(r=>setTimeout(r,350));return original.call(this)}
   })
   await select()
   await click('reset')
   await page.waitForTimeout(500)
   assert(await page.locator('#entry').isVisible())
   await prepare()
   const ja=await download('download')
   assert.match(ja.text,/本文ここまで。/)
   assert.match(await page.innerText('#prompt'),/添付ファイル/)
   await widths(page)
   await click('en')
   const en=await download('download')
   assert.match(en.text,/End of article/)
   assert.equal(reply(ja.text,[]),reply(en.text,[]))
   assert.match(await page.innerText('#prompt'),/Follow the instructions/)
   await widths(page)
   await click('reply')
   await page.setInputFiles('#answer',{name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('[1]')})
   await page.waitForSelector('#msg.error')
   assert.equal(await action('save').count(),0)
   await click('ja')
   assert.match(await page.innerText('#msg'),/JSON/)
   await page.click('details summary')
   await page.fill('#paste',reply(en.text,[]))
   await click('paste')
   await action('save').waitFor()
   await widths(page)
   assert(await action('save').isDisabled())
   assert.equal(await action('keep').count(),3)
   assert.match(await page.innerText('body'),/澪は傘/)
   for(const button of await action('keep').all())await button.click()
   const file=await download('save')
   assert.deepEqual(JSON.parse(file.text).edits,[])
   await restart()
   await open(file)
   await action('save').waitFor()
   await click('en')
   assert.equal(await page.innerText('#remaining'),'Pending · 0')
   assert.equal(await page.locator('[data-action="keep"][aria-pressed=true]').count(),3)
   await widths(page)
 })
 await operator(async({page,click,action,download,open,restart,url})=>{
   const html='<body class="page-entry"><article class="entry"><h1>雨<span hidden>題名予備</span><ruby>駅<rt>えき</rt></ruby></h1><div class="entry-content"><p>仕事で駅に行った。</p><p>𠮷野家</p><p style="display:none">冬</p><span style="visibility:hidden">夏</span></div></article>'
   await page.fill('#entry',url)
   await page.setInputFiles('#source',{name:'entry.html',mimeType:'text/html',buffer:Buffer.from(html)})
   await action('confirm').waitFor()
   assert.equal(await page.innerText('h1'),'雨駅')
   await click('confirm')
   for(const lang of ['ja','en']){
     await click(lang)
     const {text}=await download('download')
     assert.match(text,/雨駅/)
     assert.doesNotMatch(text,/題名予備|駅えき|冬|夏/)
     if(lang==='en'){
       await click('reply')
       await page.click('details summary')
       await page.fill('#paste',reply(text,[[1,2,'仕事で駅','しごどでえき'],[4,4,'𠮷','よし']]))
       await click('paste')
     }
   }
   await action('save').waitFor()
   assert.equal(await page.innerText('h1'),'3 readings to check')
   assert.equal(await page.locator('mark:visible').count(),3)
   await action('keep').first().click()
   await action('omit').nth(1).click()
   await action('keep').last().click()
   await click('ja')
   const saved=await download('save')
   assert.deepEqual(JSON.parse(saved.text).choices,['keep','omit','keep'])
   await restart()
   await open(saved)
   await action('save').waitFor()
   assert.equal(await action('keep').first().getAttribute('aria-pressed'),'true')
   assert.equal(await action('omit').nth(1).getAttribute('aria-pressed'),'true')
 })
 await operator(async({page,click,action,download,open,restart,url,dir})=>{
   const html='<body class="page-entry"><article class="entry"><div class="entry-content"><p>資料を利用する。</p><p>仕事で駅に行った。</p><p>一人で歩いた。</p></div></article>'
   await page.fill('#entry',url)
   await page.setInputFiles('#source',{name:'entry.html',mimeType:'text/html',buffer:Buffer.from(html)})
   await click('confirm')
   const request=await download('download')
   await click('reply')
   await page.click('details summary')
   await page.fill('#paste',reply(request.text,[[2,2,'利用','りゆう'],[3,3,'仕事','しごど'],[4,4,'駅','えい']]))
   await click('paste')
   await action('save').waitFor()
   assert(await action('save').isDisabled())
   assert.equal(await page.locator('.choice[aria-pressed=true]').count(),0)
   await action('keep').first().click()
   await action('omit').nth(1).click()
   await click('en')
   assert.match(await action('accept').innerText(),/\(1\)/)
   await click('accept')
   assert(await action('save').isDisabled())
   const input=page.locator('input[data-own]').last()
   await input.fill('一人')
   assert(await action('save').isDisabled())
   await input.fill('ひとり')
   await click('ja')
   assert.equal(await input.inputValue(),'ひとり')
   const file=await download('save')
   assert.deepEqual(JSON.parse(file.text).choices,['keep','omit','use','custom:ひとり'])
   await restart()
   await open(file)
   await action('save').waitFor()
   assert.equal(await input.inputValue(),'ひとり')
   const saved=await download('save')
   await writeFile(path.join(dir,'corrections',saved.name),saved.text)
   const {build}=await import('../src/build.js')
   const {current}=await build(dir)
   const index=JSON.parse(await readFile(path.join(current,'index.json')))
   const map=JSON.parse(await readFile(path.join(current,'maps',Object.values(index.entries)[0]+'.json')))
   assert.equal(map.readings[0][1][2],'りよう')
   assert.deepEqual(map.readings[2][0],[0,2,'ひとり'])
 })
 console.log('操作画面 · 2 言語、3 画面幅、再起動、変更なし、結合案、非表示部分 OK')
}
