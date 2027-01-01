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
   const page=await browser.newPage({locale:'ja-JP',offline:true,reducedMotion:'reduce',viewport:{width:1100,height:850}})
   page.setDefaultTimeout(45000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(html)
   const el=id=>page.locator('#'+id)
   const key=name=>page.keyboard.press(name)
   const focused=()=>page.evaluate(()=>document.activeElement?.id||'')
   const waitStatus=()=>page.waitForFunction(()=>document.getElementById('status').textContent.trim().length>0)
   async function review(text){
     await el('source').fill(text)
     await el('add').click()
     if(await el('replaceConfirm').isVisible())await el('confirmReplace').click()
     await el('reviewSection').waitFor()
     await page.waitForFunction(()=>document.getElementById('busy').hidden)
   }
   async function jump(label,target){
     assert.equal(await focused(),'reviewTitle')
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
     assert.equal(await focused(),target)
   }
   async function reply(rows){
     if(!await el('aiDetails').evaluate(d=>d.open))await page.locator('#aiDetails > summary').click()
     await page.waitForFunction(()=>document.getElementById('request').value.length>0&&!document.getElementById('copyPrompt').disabled)
     const txt=await el('request').inputValue()
     await el('response').fill(JSON.stringify([txt.match(/L1-[a-f0-9]+/)[0],txt.trim().slice(-20),rows]))
     await el('apply').click()
     await waitStatus()
     await page.waitForFunction(()=>!document.getElementById('aiDetails').open)
   }
   async function visibleWord(range){
     const result=await el('preview').evaluate(box=>{
       const b=box.querySelector('button[aria-pressed=true]')
       const rect=b.getBoundingClientRect(),panel=box.getBoundingClientRect()
       return [b.dataset.range,rect.top>=panel.top-1&&rect.bottom<=panel.bottom+1,getComputedStyle(b).borderBottomStyle]
     })
     assert.deepEqual(result,[range,true,'solid'])
   }

   // 初期言語属性・0 <dialog>・空でも display:none にならない常設 #status を確認する。
   assert.equal(await page.evaluate(()=>document.documentElement.lang),'ja')
   assert.equal(await page.locator('dialog').count(),0)
   assert.equal(await el('status').evaluate(e=>getComputedStyle(e).display!=='none'&&e.textContent.trim()===''),true)

   // 長文の決定的リスク（四月一日）でフォーカス動線・320px / 1100px 横スクロール 0 を検証する。
   await el('en').click()
   assert.equal(await page.evaluate(()=>document.documentElement.lang),'en')
   await review('四月一日、駅へ。\n'.repeat(60))
   assert.equal(await el('preview').locator('button').count(),240)
   await jump('Skip to pending items','queue')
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
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width)
   }
   // 320px で #preview 上端が画面外へかかった状態でも、#queue 選択でページ位置が戻らないことを確認する。
   await page.evaluate(()=>{const top=document.getElementById('preview').getBoundingClientRect().top;scrollTo(0,Math.round(scrollY+top+80))})
   for(const index of [58,0]){
     const y=await page.evaluate(()=>scrollY)
     assert(y>0)
     await el('queue').selectOption({index})
     await visibleWord(index+':0')
     assert.equal(await focused(),'queue')
     assert.equal(await page.evaluate(()=>scrollY),y)
   }
   await page.setViewportSize({width:1100,height:850})
   await el('queue').selectOption({index:58})
   await el('pending').press('Enter')
   await visibleWord('59:0')
   await el('save').press('Enter')
   await visibleWord('0:0')
   assert.equal(await focused(),'reading')

   // 情報 #status を非空にしてから、入力欄・通常語・未確認語・警告バナー・フォーカス枠・通常/エラー #status のコントラスト比 4.5:1 以上を計測する。
   await el('copy').click()
   await waitStatus()
   assert.equal(await el('status').evaluate(e=>!e.classList.contains('error')&&e.textContent.trim().length>0),true)
   await el('reading').fill('')
   await el('queue').focus()
   await key('Tab')
   assert.equal(await focused(),'reading')
   const {borders,texts}=await page.evaluate(()=>{
     const style=q=>getComputedStyle(document.querySelector(q))
     const card=style('.decisions').backgroundColor,field=style('#reading')
     const previewCard=style('.layout .card').backgroundColor
     const word=style('#preview button:not(.risk)'),pending=style('#preview button.risk')
     const normalStatus=style('#status'),warn=style('#pendingWarning')
     return {
       borders:[[field.borderColor,card],[field.borderColor,field.backgroundColor],[field.outlineColor,card],
         [word.borderBottomColor,previewCard],[pending.borderBottomColor,pending.backgroundColor]],
       texts:[[style('#kind').color,card],[style('#reviewSection > p').color,style('body').backgroundColor],
         [style('#count').color,card],[normalStatus.color,normalStatus.backgroundColor],
         [warn.color,warn.backgroundColor],[word.color,previewCard],[pending.color,pending.backgroundColor]]
     }
   })
   assert(await el('reading').evaluate(e=>getComputedStyle(e).outlineStyle!=='none'))
   await el('save').click()
   await waitStatus()
   assert(await el('status').evaluate(e=>e.classList.contains('error')))
   const errorStatus=await el('status').evaluate(e=>{const s=getComputedStyle(e);return [s.color,s.backgroundColor]})
   for(const pair of [...borders,...texts,errorStatus])assert(contrast(...pair)>=4.5,pair.join(' / '))
   console.log(type.name(),'コントラスト比',[...borders,...texts,errorStatus].map(pair=>contrast(...pair).toFixed(2)))

   // キーボードで #acceptRemaining を実行し、全解決後に #copy へフォーカス移動することを確認する。
   await el('acceptRemaining').focus()
   await key('Enter')
   assert.equal(await focused(),'copy')
   assert(await el('skipPreview').isHidden())

   // 単一項目（𠮷駅。）で #reviewTitle -> #skipPreview -> #reading -> #save -> #copy の動線を確認する。
   await el('ja').click()
   assert.equal(await page.evaluate(()=>document.documentElement.lang),'ja')
   await review('𠮷駅。')
   await jump('未確認の項目へ移動','reading')
   await el('reading').fill('よし')
   assert(await page.getByRole('checkbox',{name:'マイ辞書にも登録'}).isVisible())
   assert(!await el('rememberReading').isChecked())
   await key('Tab')
   assert.equal(await focused(),'save')
   await key('Enter')
   assert.equal(await focused(),'copy')
   assert(await el('skipPreview').isHidden())

   // インライン削除確認から確定後に #result へフォーカス移動することを確認する。
   await el('source').fill('<ruby class="furigana-auto">駅<rt>えき</rt></ruby>')
   await el('remove').click()
   assert.equal(await focused(),'confirmRemove')
   await key('Enter')
   assert.equal(await focused(),'result')

   // 決定的な未知語と手動ルビ直後（𠮷駅。＋大阪の日本橋。）で基準確認理由・AI 提案・保護バッジ・支援技術向け説明（EN/JA）を確認する。
   await el('en').click()
   await review('𠮷駅。\n<ruby>大阪<rt>おおさか</rt></ruby>の日本橋。')
   assert.equal(await page.getByRole('combobox',{description:/𠮷駅。.*Current reading is Unknown reading.*Unknown reading/}).count(),1)
   await el('queue').selectOption({index:1})
   assert.equal(await page.getByRole('combobox',{description:/大阪の日本橋。.*Current reading is にほんばし.*Near protected ruby/}).count(),1)
   await reply([[1,1,'𠮷','よし'],[3,3,'日本橋','にっぽんばし']])
   await jump('Skip to pending items','queue')
   assert(await el('guardBadge').isVisible())
   const badgePair=await el('guardBadge').evaluate(e=>{const s=getComputedStyle(e);return [s.color,s.backgroundColor]})
   assert(contrast(...badgePair)>=4.5,badgePair.join(' / '))
   await key('Tab')
   assert.equal(await focused(),'reading')
   await key('Tab')
   assert.equal(await focused(),'use')
   await key('Enter')
   assert.equal(await focused(),'reading')
   const second=/大阪の日本橋。.*Current reading is にほんばし.*Suggested reading is にっぽんばし.*AI proposal/
   assert.equal(await page.getByRole('textbox',{name:'Reading in hiragana',description:second}).count(),1)
   for(const name of ['Accept','Confirm reading','Keep current','Omit here']){
     assert.equal(await page.getByRole('button',{name,description:second}).count(),1,name)
   }
   await el('ja').click()
   assert.equal(await page.getByRole('textbox',{description:/大阪の日本橋。.*元の読みはにほんばし.*提案の読みはにっぽんばし.*AI 提案/}).count(),1)
   await el('use').press('Enter')
   assert.equal(await focused(),'copy')

   // forced-colors: active（ハイコントラストモード）のスタイル適用と 320px/1100px 崩れなしを確認する（F-58）。
   await review('四月一日、駅へ。')
   await page.emulateMedia({forcedColors:'active'})
   const forced=await page.evaluate(()=>{
     const mode=getComputedStyle(document.getElementById('mode'))
     const risk=getComputedStyle(document.querySelector('#preview button.risk'))
     const pressed=getComputedStyle(document.querySelector('#preview button[aria-pressed="true"]'))
     const warn=getComputedStyle(document.getElementById('pendingWarning'))
     return {
       matches:window.matchMedia('(forced-colors: active)').matches,
       selectAppearance:mode.appearance,
       selectBgImage:mode.backgroundImage,
       riskWeight:Number(risk.fontWeight),
       riskBorderStyle:risk.borderTopStyle,
       pressedOutlineStyle:pressed.outlineStyle,
       warnBorderStyle:warn.borderTopStyle
     }
   })
   assert.equal(forced.matches,true)
   assert.notEqual(forced.selectAppearance,'none')
   assert.equal(forced.selectBgImage,'none')
   assert(forced.riskWeight>=700,'riskWeight '+forced.riskWeight)
   assert.equal(forced.riskBorderStyle,'solid')
   assert.equal(forced.pressedOutlineStyle,'solid')
   assert.equal(forced.warnBorderStyle,'solid')
   for(const width of [1100,320]){
     await page.setViewportSize({width,height:850})
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'forced-colors overflow at '+width)
   }
   await page.emulateMedia({forcedColors:'none'})
   assert.equal(await page.locator('dialog').count(),0)
   assert.deepEqual(errors,[])
   console.log(type.name(),'1画面フォーカス・コントラスト・forced-colors・320px OK')
 }finally{await browser.close()}
}
