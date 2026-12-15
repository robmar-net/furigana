import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
import {JSDOM} from 'jsdom'
import {extractPage,revision,articleKey,digest} from '../src/reader.js'

const file=f=>readFileSync(f,'utf8')
const fixture=n=>file('test/fixtures/'+n+'.html')
const launch=async handler=>{
 const s=createServer(handler)
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve))
 return {url:'http://127.0.0.1:'+s.address().port,close:()=>s.close()}
}
let mode='ok',hits=[],index,raw,manualPage
const assets=await launch(async(req,res)=>{
 hits.push(req.url)
 res.setHeader('Access-Control-Allow-Origin','*')
 if(req.url.startsWith('/reader.js')){res.setHeader('Content-Type','text/javascript');return res.end(file('src/reader.js'))}
 res.setHeader('Content-Type','application/json')
 if(req.url==='/index.json')return res.end(JSON.stringify(index))
 if(mode==='retry')res.statusCode=503
 if(mode==='slow')await new Promise(r=>setTimeout(r,200))
 res.end(mode==='damaged'?'{}':raw)
})
const posts=await launch((req,res)=>{
 res.setHeader('Content-Type','text/html;charset=utf-8')
 const tag='<script type="module" src="'+assets.url+'/reader.js"></script>'
 res.end((manualPage||fixture(req.url==='/'?'list':'hatena'))+tag+tag.replace('.js','.js?duplicate'))
})
const url=posts.url+'/entry/ame'
const {text,locked}=extractPage(new JSDOM(fixture('hatena')).window.document,url)
const key=await articleKey(url)
raw=JSON.stringify({v:1,key,revision:await revision(text,locked),readings:[[[0,2,'きのう']],[[0,1,'あめ']],[],[],[],[[5,7,'しごと']]]})
index={v:1,entries:{[key]:await digest(raw)}}
const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'})
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(4000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(posts.url)
 assert(!hits.includes('/index.json'))
 await page.goto(posts.url+'/entry/unprepared')
 await page.waitForTimeout(120)
 assert.equal(await page.locator('[data-furi-toggle]').count(),0)
 await page.goto(url)
 await page.locator('.entry-content').evaluate(root=>{
   const extra=document.createElement('span')
   extra.setAttribute('style','DISPLAY: NONE !important')
   extra.textContent='表示対象外'
   root.append(extra)
 })
 const toggle=page.locator('[data-furi-toggle]')
 await toggle.waitFor()
 assert.equal(await toggle.count(),1)
 assert(!hits.some(x=>x.startsWith('/maps/')))
 const before=await page.locator('.entry-content').innerHTML()
 await page.evaluate(()=>{window.first=document.querySelector('p').firstChild;window.manual=document.querySelector('ruby');document.querySelector('a').onclick=()=>{window.clicked=true}})
 mode='retry';await toggle.click();await page.getByText('もう一度試す').waitFor()
 mode='ok'
 for(let i=0;i<2;i++){
  await toggle.click();await page.waitForSelector('button[aria-pressed=true]')
  assert.equal(await page.locator('ruby').count(),4)
  await toggle.click()
  assert.equal(await page.locator('.entry-content').innerHTML(),before)
  assert(await page.evaluate(()=>first===document.querySelector('p').firstChild && manual===document.querySelector('ruby')))
 }
 await page.click('a')
 assert(await page.evaluate(()=>window.clicked))
 await toggle.click();await page.waitForSelector('button[aria-pressed=true]')
 await page.evaluate(()=>document.querySelector('p').textContent='別の文章')
 await page.waitForSelector('button[aria-pressed=false]')
 assert.equal(await page.locator('ruby').count(),1)
 assert.equal(await page.locator('p').first().textContent(),'別の文章')
 await page.goto(url);await toggle.waitFor()
 mode='slow';await toggle.click();await toggle.click();await page.waitForTimeout(300)
 assert.equal(await page.locator('ruby').count(),1)
 await toggle.click();await page.evaluate(()=>document.querySelector('p').textContent='更新')
 await page.waitForTimeout(350)
 assert.equal(await page.locator('ruby').count(),1)
 assert.equal(await page.locator('p').first().textContent(),'更新')
 mode='damaged';await page.reload();await toggle.click();await page.waitForTimeout(150)
 assert.equal(await page.locator('ruby').count(),1)
 assert(!hits.some(x=>/wasm|dict|\\.gz/.test(x)))
 mode='ok'
 for(const [city,kana,reading] of [['東京','とうきょう','にほんばし'],['大阪','おおさか','にっぽんばし']]){
   const author='<ruby>'+city+'<rt>'+kana+'</rt></ruby>'
   manualPage='<body class="page-entry"><article class="entry"><div class="entry-content">'+author+'の日本橋。</div></article>'
   const pageData=extractPage(new JSDOM(manualPage).window.document,url)
   const rev=await revision(pageData.text,pageData.locked)
   const data={v:1,key,revision:rev,readings:[[],[[1,4,reading]]]}
   raw=JSON.stringify(data)
   index.entries[key]=await digest(raw)
   await page.goto(url);await toggle.click()
   await page.waitForSelector('button[aria-pressed=true]')
   assert.equal(await page.locator('ruby').first().evaluate(n=>n.outerHTML),author)
   assert.equal(await page.locator('ruby rt').last().textContent(),reading)
   await toggle.click()
   assert.equal(await page.locator('.entry-content').innerHTML(),author+'の日本橋。')
   data.readings[0]=[[0,2,'よみ']]
   raw=JSON.stringify(data)
   index.entries[key]=await digest(raw)
   await page.reload();await toggle.click()
   await page.getByText('もう一度試す').waitFor()
   assert.equal(await page.locator('.entry-content').innerHTML(),author+'の日本橋。')
 }
 assert.deepEqual(errors,[])
 console.log('Reader OK · list, retry, restoration, cancellation, stale and damaged data')
}finally{await browser.close();posts.close();assets.close()}
