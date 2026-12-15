import assert from 'node:assert/strict'
import {articleKey,digest,revision} from '../src/reader.js'
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
const source=await readFile('src/local/toggle.js','utf8')
const manual='<ruby>澪<rt>みお</rt></ruby>'
const generated='<ruby class="furigana-auto">駅<rt>えき</rt></ruby>'
const pageHTML=(text,cls='page-entry')=>'<body class="'+cls+'"><article class="entry"><div class="entry-content"><a href="#x">次</a>'+text+'</div></article>'
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'})
try{
 const page=await browser.newPage({hasTouch:true})
 const requests=[]
 page.on('request',req=>requests.push(req.url()))
 const mount=()=>page.addScriptTag({content:source})
 const count=()=>page.locator('[data-furi-toggle]').count()
 for(const html of [pageHTML(manual),pageHTML(generated,'page-index'),pageHTML(generated)+pageHTML(generated),pageHTML(generated.replace('駅','<b>駅</b>')),pageHTML(generated.replace('えき','abc'))]){
   await page.setContent(html)
   await mount()
   assert.equal(await count(),0)
 }
 for(const width of [390,1000]){
   await page.setViewportSize({width,height:750})
   await page.setContent(pageHTML(manual+generated))
   await mount();await mount()
   assert.equal(await count(),1)
   const btn=page.locator('button')
   await btn.press('Enter')
   assert(await page.locator('ruby:first-of-type rt').isVisible())
   assert(await page.locator('ruby.furigana-auto rt').isHidden())
   await btn.press('Space')
   assert(await page.locator('ruby.furigana-auto rt').isVisible())
   await btn.tap()
   assert(await page.locator('ruby.furigana-auto rt').isHidden())
   await page.setContent(pageHTML(manual+generated))
   assert(await page.locator('ruby.furigana-auto rt').isVisible())
 }
 await page.setContent(pageHTML(generated)+'<button data-furi-toggle>old</button>')
 await mount()
 assert.equal(await count(),1)
 assert.equal(await page.locator('button').innerText(),'old')
 assert.deepEqual(requests,[])
 const disabled=await browser.newPage({javaScriptEnabled:false})
 await disabled.setContent(pageHTML(generated)+'<script>'+source+'</script>')
 assert(await disabled.locator('rt').isVisible())
 // 旧版のインデックスが遅れてもボタンを二重にしない。
 const url='https://example.hatenablog.com/entry/test',key=await articleKey(url)
 const map=JSON.stringify({v:1,key,revision:await revision(['駅へ']),readings:[[[0,1,'えき']]]})
 const hash=await digest(map)
 const reader=await readFile('src/reader.js','utf8')
 for(const mode of ['first','last','absent']){
   const p=await browser.newPage()
   await p.route('**/*',async route=>{
     const path=new URL(route.request().url()).pathname
     if(path==='/entry/test')return route.fulfill({contentType:'text/html;charset=utf-8',body:pageHTML(generated+'へ')})
     if(path==='/reader.js')return route.fulfill({contentType:'text/javascript',body:reader})
     if(path==='/index.json'){
       if(mode==='first')await new Promise(r=>setTimeout(r,150))
       return route.fulfill({json:{v:1,entries:mode==='absent'?{}:{[key]:hash}}})
     }
     if(path==='/maps/'+hash+'.json')return route.fulfill({contentType:'application/json',body:map})
     return route.abort()
   })
   await p.goto(url)
   const loaded=p.waitForResponse('**/index.json')
   await p.addScriptTag({type:'module',url:'/reader.js'})
   if(mode==='last')await p.locator('[data-furi-toggle]').waitFor({timeout:3000})
   await p.addScriptTag({content:source})
   await loaded
   await p.waitForTimeout(100)
   assert.equal(await p.locator('[data-furi-toggle]').count(),1,mode+' '+await p.locator('body').innerText())
   if(mode==='last'){
     await p.locator('[data-furi-toggle]').click()
     await p.getByText('記事が更新された',{exact:false}).waitFor({timeout:3000})
   }
   assert(await p.locator('ruby.furigana-auto rt').isVisible())
   assert.equal(await p.locator('a').getAttribute('href'),'#x')
   await p.close()
 }
 console.log('読者ボタンのテスト OK')
}finally{await browser.close()}
