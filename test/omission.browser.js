import assert from 'node:assert/strict'
import {operator,reply,widths} from './operator.browser.js'

await operator(async({page,click,action,prepare,download,restart,open})=>{
 await prepare()
 const {text}=await download('download')
 const id=Number(text.match(/〈(\d+)\|仕事\|しごと〉/)[1])
 await click('reply')
 const raw=reply(text,[[id,id,'仕事で','しごどで']])
 await page.setInputFiles('#answer',{name:'reply.txt',mimeType:'text/plain',buffer:Buffer.from(raw)})
 await action('save').waitFor()
 assert.equal(await page.innerText('mark'),'仕事で')
 assert(await action('save').isDisabled())
 for(const button of (await action('keep').all()).slice(1))await button.click()
 for(const choice of ['omit','keep','use']){
   await action(choice).first().focus()
   await page.keyboard.press('Space')
   await click('en')
   await widths(page)
   assert.equal(await action(choice).first().getAttribute('aria-pressed'),'true')
   const file=await download('save')
   const saved=JSON.parse(file.text)
   assert.deepEqual(saved.choices,[choice,'keep','keep','keep'])
   if(choice==='omit')assert.deepEqual(saved.edits,[[id,id,'仕事で','?']])
   await restart()
   await open(file)
   await action('save').waitFor()
   await widths(page)
   assert.equal(await action(choice).first().getAttribute('aria-pressed'),'true')
 }
})
console.log('仕事で · 非表示、元の読み、提案の再読み込み OK')
