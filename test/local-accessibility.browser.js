import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'

const html=pathToFileURL(resolve('out/furigana.html')).href
function contrast(first,second){
 const luminance=color=>color.match(/\d+/g).slice(0,3).map(n=>Number(n)/255)
   .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
   .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0)
 const a=luminance(first),b=luminance(second)
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
}

for(const type of [chromium,webkit]){
 const browser=await type.launch(type===chromium?(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'}):{executablePath:process.env.WEBKIT_EXECUTABLE})
 try{
   const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1100,height:850}})
   page.setDefaultTimeout(45000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(html)
   const el=id=>page.locator('#'+id)
   const key=name=>page.keyboard.press(name)
   const focused=()=>page.evaluate(()=>document.activeElement.id)
   const choices=el('candidates').locator('button')
   async function review(text){
     await el('source').fill(text)
     await el('add').click()
     if(await el('modal').isVisible())await el('confirm').click()
     await el('preview').waitFor()
   }
   async function jump(label,target){
     assert(await page.locator('#work h1:focus').count())
     await key('Tab')
     assert.equal(await focused(),'skipPreview')
     assert.equal(await el('skipPreview').innerText(),label)
     assert(await el('skipPreview').evaluate(b=>{
       const r=b.getBoundingClientRect()
       const clear=[...b.parentElement.children].every(sibling=>{
         const s=sibling.getBoundingClientRect()
         return b===sibling||s.right<=r.left||s.left>=r.right||s.bottom<=r.top||s.top>=r.bottom
       })
       return clear&&r.top>=0&&r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b
     }))
     await key('Enter')
     assert(await page.locator(target+':focus').count(),target)
   }
   async function reply(rows){
     await el('aiOpen').click()
     await el('aiPanel').waitFor()
     const txt=await el('request').inputValue()
     await el('response').fill(JSON.stringify([txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),rows]))
     await el('apply').click()
     await el('aiPanel').waitFor({state:'hidden'})
   }
   async function visibleWord(range){
     const result=await el('preview').evaluate(box=>{
       const b=box.querySelector('button[aria-pressed=true]')
       const rect=b.getBoundingClientRect(),panel=box.getBoundingClientRect()
       return [b.dataset.range,rect.top>=panel.top-1&&rect.bottom<=panel.bottom+1,getComputedStyle(b).borderBottomStyle]
     })
     assert.deepEqual(result,[range,true,'solid'])
   }
   await el('en').click()
   await review('人気のない夜道。\n'.repeat(60))
   assert.equal(await el('preview').locator('button').count(),120)
   await jump('Skip to pending items','#queue')
   for(const width of [1100,320]){
     await page.setViewportSize({width,height:850})
     await el('queue').scrollIntoViewIfNeeded()
     for(const index of [58,0]){
       const y=await page.evaluate(()=>scrollY)
       await el('queue').selectOption({index})
       await visibleWord(index+':0')
       assert.equal(await focused(),'queue')
       assert.equal(await page.evaluate(()=>scrollY),y)
     }
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
   await el('queue').selectOption({index:58})
   await el('pending').press('Enter')
   await visibleWord('59:0')
   await el('keep').press('Enter')
   await visibleWord('0:0')
   assert.equal(await focused(),'reading')
   // 空欄、通常の語、未確認の語、フォーカスの境界および通常テキストを実際の背景と比べる。
   await el('reading').fill('')
   await key('Tab')
   await key('Shift+Tab')
   const {borders,texts}=await page.evaluate(()=>{
     const style=q=>getComputedStyle(document.querySelector(q))
     const card=style('.decisions').backgroundColor,field=style('#reading')
     const previewCard=style('.layout .card').backgroundColor
     const word=style('#preview button:not(.risk)'),pending=style('#preview button.risk')
     const normalStatus=style('#status')
     return {
       borders:[[field.borderColor,card],[field.borderColor,field.backgroundColor],[field.outlineColor,card],
         [word.borderBottomColor,previewCard],[pending.borderBottomColor,pending.backgroundColor]],
       texts:[[style('#kind').color,card],[style('#work > p').color,style('body').backgroundColor],
         [style('#count').color,card],[normalStatus.color,normalStatus.backgroundColor],
         [word.color,previewCard],[pending.color,pending.backgroundColor]]
     }
   })
   assert(await el('reading').evaluate(e=>getComputedStyle(e).outlineStyle!=='none'))
   await el('save').click()
   await el('status').waitFor()
   assert(await el('status').evaluate(e=>e.classList.contains('error')))
   const errorStatus=await el('status').evaluate(e=>{const s=getComputedStyle(e);return [s.color,s.backgroundColor]})
   for(const pair of [...borders,...texts,errorStatus])assert(contrast(...pair)>=4.5,pair.join(' / '))
   console.log(type.name(),'コントラスト比',[...borders,...texts,errorStatus].map(pair=>contrast(...pair).toFixed(2)))
   await el('backSource').click()
   await el('ja').click()
   await review('人気のない夜道。')
   await jump('未確認の項目へ移動','#candidates button')
   await key('Enter')
   assert.equal(await focused(),'next')
   assert(await el('skipPreview').isHidden())
   await el('next').click()
   await el('backReview').click()
   await key('Tab')
   assert.equal(await focused(),'original')
   await key('Tab')
   assert.equal(await focused(),'manual')
   await key('Tab')
   assert(await page.locator('#preview button:focus').count())
   await key('Enter')
   assert.equal(await focused(),'reading')
   await el('backSource').click()
   await el('en').click()
   await review('辛い唐辛子。\n人気のない夜道。')
   await reply([])
   const first=/辛い唐辛子。.*つらい.*multiple readings/
   assert.equal(await page.getByRole('combobox',{description:first}).count(),1)
   await reply([[1,1,'辛い','からい'],[3,3,'人気','ひとけ']])
   await jump('Skip to pending items','#queue')
   await key('Tab')
   assert(await choices.first().evaluate(b=>b===document.activeElement))
   await key('Tab')
   await key('Tab')
   assert.equal(await focused(),'reading')
   await key('Tab')
   assert.equal(await focused(),'use')
   await key('Enter')
   assert.equal(await focused(),'reading')
   const second=/人気のない夜道。.*Current reading.*にんき.*Suggested reading.*ひとけ.*AI proposal.*multiple readings/
   assert.equal(await page.getByRole('textbox',{name:'Reading in hiragana',description:second}).count(),1)
   for(const name of ['にんき','ひとけ','Accept','Save reading','Keep current','Omit here'])
     assert.equal(await page.getByRole('button',{name,description:second}).count(),1,name)
   await el('ja').click()
   assert.equal(await page.getByRole('textbox',{description:/人気のない夜道。.*元の読み.*にんき.*提案の読み.*ひとけ.*複数/}).count(),1)
   await el('use').press('Enter')
   assert.equal(await focused(),'next')
   assert.deepEqual(errors,[])
   console.log(type.name(),'長文の移動・キーボード・確認理由 OK')
 }finally{await browser.close()}
}
