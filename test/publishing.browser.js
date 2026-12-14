import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {operator,chrome,reply} from './operator.browser.js'
import {build} from '../src/build.js'

const text=p=>readFile(p,'utf8')
for(const site of ['hatena','portal']){
 const hatena=site==='hatena'
 const snippet=await text(hatena?'examples/hatena-footer.html':'examples/portal.html')
 const {dir,url}=await operator(async({dir,click,prepare,download,page})=>{
   await prepare()
   if(!hatena)await click('en')
   const request=await download('download')
   const rows=[]
   if(hatena){
     const n=Number(request.text.match(/〈(\d+)\|仕事\|しごと〉/)[1])
     rows.push([n,n,'仕事で','しごどで'])
   }
   await click('reply')
   await page.click('details summary')
   await page.fill('#paste',reply(request.text,rows))
   await click('paste')
   if(hatena)await click('omit')
   const saved=await download('save')
   await writeFile(path.join(dir,'corrections',saved.name),saved.text)
 },site)
 const initial=await build(dir)
 const current=await build(dir)
 const browser=await chrome()
 try{
   const page=await browser.newPage()
   page.setDefaultTimeout(5000)
   const errors=[],hits=[]
   page.on('pageerror',e=>errors.push(e.message))
   const origin=new URL(url).origin
   const asset=hatena?'https://static.example.org':origin
   const html=hatena?(await text('test/fixtures/hatena.html'))+snippet:snippet
   let withdrawn=false,restored=false,updated=false
   await page.route('**/*',async r=>{
     const u=new URL(r.request().url())
     if(u.origin===asset&&u.pathname.startsWith('/furigana/')){
       const name=u.pathname.slice(10)
       hits.push(name)
       if(!/^(reader\.js|index\.json|maps\/[0-9a-f]{64}\.json)$/.test(name))return r.abort()
       const body=withdrawn&&name==='index.json'?'{"v":1,"entries":{}}':await readFile(path.join(restored?current.backup:initial.current,name))
       return r.fulfill({body,contentType:name==='reader.js'?'text/javascript':'application/json',
         headers:hatena?{'Access-Control-Allow-Origin':origin}:{}})
     }
     if(u.origin!==origin){errors.push(u.origin);return r.abort()}
     const list=u.pathname==='/'||u.pathname==='/archive'
     const body=list?(await text('test/fixtures/list.html'))+snippet:updated?html.replace('昨日','明日').replace('風が','雨が'):html
     return r.fulfill({body,contentType:'text/html; charset=utf-8'})
   })
   const toggle=page.locator('[data-furi-toggle]')
   if(hatena){
     for(const p of ['/','/archive']){await page.goto(origin+p);assert.equal(await toggle.count(),0)}
     assert(!hits.includes('index.json'))
   }
   await page.goto(url+'x')
   await page.waitForTimeout(150)
   assert.equal(await toggle.count(),0)
   await page.goto(url)
   await toggle.waitFor()
   assert(!hits.some(x=>x.startsWith('maps/')))
   const article=page.locator(hatena?'.entry-content':'.story-body')
   const before=await article.innerHTML()
   await toggle.click()
   await page.waitForSelector('[aria-pressed=true]')
   assert(await article.locator('ruby').count()>(hatena?1:0))
   if(hatena){
     assert.equal(await article.locator('ruby').filter({hasText:'仕事'}).count(),0)
     assert.match(await article.innerText(),/仕事で/)
   }
   await toggle.click()
   assert.equal(await article.innerHTML(),before)
   updated=true
   await page.reload();await toggle.click()
   await page.getByText('記事が更新されたため',{exact:false}).waitFor()
   updated=false;withdrawn=true
   await page.reload();await page.waitForTimeout(200)
   assert.equal(await toggle.count(),0)
   withdrawn=false;restored=true
   await page.reload();await toggle.click()
   await page.waitForSelector('[aria-pressed=true]')
   assert.deepEqual(errors,[])
   console.log(site,'· 校正から表示、更新、取り下げ、復旧 OK')
 }finally{await browser.close()}
}
