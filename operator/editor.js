import {message} from './labels.js'
const root=document.querySelector('main')
const status=document.querySelector('#status')
const $=s=>root.querySelector(s)
let language='ja',step='start',url='',paste='',job,requests,items=[],session
let generation=0,busy=false,notice=null
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const t=(ja,en)=>language==='ja'?ja:en
const filename=()=> 'furigana-'+job.id.slice(0,12)+'-corrections.json'
// 作例「雨の駅」の挿絵。外部の画像やフォントは使わない。
const station = `<svg class="scene" viewBox="0 0 226 161" aria-hidden="true">
 <circle cx="117" cy="82" r="73" fill="#eaf2ee"/>
 <circle cx="154" cy="41" r="18" fill="#f3d9ac"/>
 <path d="M22 117Q54 77 91 103T198 93V136H22Z" fill="#b9d6cb"/>
 <g fill="none" stroke="#286357" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
 <path d="M16 132H208M33 140H193M80 149H163"/>
 <path d="M51 130V81H172V130" fill="#fffcf3"/>
 <path d="M69 131V94H113V131M91 96V130M128 121V96H159V121Z" fill="#d9eae4"/>
 <path d="M69 107H113M128 108H159M143 97V121M115 57V34M111 34H119"/>
 <path d="M33 82L58 57H165L190 82Z" fill="#397364"/>
 <path d="M94 82L115 57L136 82Z" fill="#fffdf8"/>
 <circle cx="115" cy="70" r="10" fill="#fffdf8"/><path d="M115 65V70L120 72"/>
 <path d="M187 131V105M179 106H195V95H179Z" fill="#f6e8d2"/>
 <path d="M41 117V127Q36 133 33 126"/><path d="M21 117Q41 81 61 117Q52 112 47 117Q41 112 35 117Q26 112 21 117Z" fill="#d57a52"/>
 <path d="M20 93L23 86M40 66L43 59M65 45L68 38M79 32L82 25M97 46L100 39M14 75L17 68M52 50L55 43M182 50L185 43M204 89L207 82M195 68L198 61" stroke="#78afa0"/>
 </g></svg>`;


function render(focus=true){
 const go=(a,label,style='',attrs='')=>`<button type="button" class="${style}" data-action="${a}" ${attrs}>${label}</button>`
 const actions=(left,right)=>`<div class="actions">${left}${right}</div>`
 const heading=(ja,en)=>`<h1 tabindex="-1">${t(ja,en)}</h1>`
 const sub=(ja,en)=>`<p class="sub">${t(ja,en)}</p>`
 const labels=t(['記事を選ぶ','AI に依頼','読みを確認'],['Article','Ask AI','Review'])
 const active=['start','loading','confirm'].includes(step)?0:step==='request'?1:2
 const back=go('reset',t('記事を選び直す','Change article'),'text')
 const title=job?`<p class="kicker" lang="ja">${escape(job.title||job.url)}</p>`:''
 const save=go('save',t('校正結果を保存','Save corrections'))
 let panel
 if(step==='start'){
   panel=`<div class="split"><div>
     ${heading('記事を選ぶ','Choose an article')}
     <p>${t('日本語の記事を一つ選びます。本文はそのままに、読者が表示を切り替えられるふりがなを用意します。','Prepare optional readings for one Japanese article. Readers can turn them on while the original text stays intact.')}</p>
     </div>${station}</div>
     <label for="entry">${t('記事の URL','Article URL')}</label>
     <input id="entry" type="url" autocomplete="off" value="${escape(url)}" placeholder="${escape(session?.origin||'https://…')}" dir="ltr">
     <input id="source" type="file" accept=".htm,.html,.json" hidden>
     ${actions(go('source',t('HTML または保存した校正結果を開く','Open HTML or saved review'),'secondary'),go('load',t('記事を読み込む','Load article')))}
     ${sub('保存した HTML に URL がなければ、先に記事の URL を入力してください。','If your saved HTML has no canonical link, enter its URL first.')}`
 }else if(step==='loading'){
   panel=`${heading('本文を読み込んでいます','Reading the article')}
     ${sub('記事の本文を取り出し、読みの候補を調べています。','Finding the article body and preparing suggested readings.')}
     <div class="progress" role="progressbar" aria-label="${labels[0]}"></div>
     ${go('reset',t('中止','Cancel'),'text')}`
 }else if(step==='confirm'){
   panel=`<div class="split"><div>
     <p class="kicker">${t('本文の確認','Article preview')}</p>
     <h1 lang="ja" tabindex="-1">${escape(job.title||job.url)}</h1>
     <p class="sub">${escape(job.url)}</p>
     ${sub('既存のふりがなは保持します','Existing ruby will be preserved')}
     </div>${station}</div>
     <div class="sample" tabindex="0" lang="ja">${job.text.map(s=>'<span>'+escape(s)+'</span>').join('')}</div>
     ${job.notes.length?'<p>'+t('親文字だけを依頼に含めます。次の手動の読みは除外します','Only the base text is shared. These manual readings stay local')+' · '+escape(job.notes.join('、'))+'</p>':''}
     ${job.warnings.length?'<p class="warning">'+t('解析が不完全な行','Lines with incomplete analysis')+' · '+job.warnings.map(x=>x.line+1).join(', ')+'</p>':''}
     <h2>${t('この本文を AI に渡せますか？','Can you share this text with your AI chat?')}</h2>
     ${sub('記事の内容と利用条件を確認してください。ご自身で添付するまで AI には送信されません。','Check the text and your right to share it. No article goes to an AI service until you attach it yourself.')}
     ${actions(back,go('confirm',t('共有できるので次へ','I can share this article')))}`
 }else if(step==='request'){
   const r=requests[language]
   panel=`${title}${heading('AI に校正を依頼する','Request a review')}
     ${sub('ファイルを一つ添付し、下の依頼文を貼り付けます。','Attach the file in your usual AI chat, then paste the prompt below.')}
     <div class="file-row"><span class="filename">${escape(r.name)}</span>${go('download',t('依頼ファイルを保存','Download request'),'secondary')}</div>
     <details><summary>${t('ファイルの冒頭と末尾を見る','Preview the file instructions')}</summary>
     <p class="instructions">${escape(r.opening)}\n…\n${escape(r.closing)}</p></details>
     <h2>${t('依頼文','Prompt')}</h2><p id="prompt">${escape(r.prompt)}</p>
     ${go('copy',t('依頼文をコピー','Copy prompt'),'secondary')}
     ${actions(go('preview',t('本文に戻る','Back to article'),'text'),go('reply',t('回答を受け取ったら次へ','I have the reply')))}`
 }else if(step==='reply'){
   panel=`${title}${heading('回答を読み込む','Open the reply')}
     ${sub('AI の回答または保存した校正結果を選んでください。','Choose the reply from your AI chat or a saved review for this article.')}
     <div id="drop"><p>${t('ここにファイルをドロップ（TXT / JSON）','Drop a TXT or JSON file here')}</p>
     <input id="answer" hidden type="file" accept=".txt,.json">
     ${go('answer',t('ファイルを選ぶ','Choose file'))}</div>
     <details><summary>${t('回答がテキストの場合','My chat returned text')}</summary>
     <label for="paste">${t('回答を貼り付ける','Paste the reply')}</label><textarea id="paste" rows="5">${escape(paste)}</textarea>
     ${go('paste',t('内容を確認','Check reply'),'secondary')}</details>
     ${actions(requests?go('request',t('依頼に戻る','Back to request'),'text'):back,sub('まだ公開されません。','Nothing has been published.'))}`
 }else if(step==='review'){
   const reasons={
     unknown:t('読み不明','Unknown reading'),number:t('数・日付・助数詞','Number, date or counter'),
     unconfirmed:t('辞書の一致なし','No dictionary agreement'),context:t('手動ルビに続く語','After manual ruby'),
     omission:t('AI が非表示を提案','AI suggests omission')
   }
   const total=items.filter(x=>x.source==='ai').length
   const cards=items.map(({row,source,kind,line,flag,reasons:why,action,before,left,right,tail},i)=>{
     const choice=(key,label,value)=>go(key,'<span>'+label+'</span><strong lang="ja">'+value+'</strong>','choice','data-index="'+i+'" aria-pressed="'+(key===action)+'"')
     const number=(i+1)+' · '+t('行 '+(line+1),'Line '+(line+1))
     if(source==='warning')return '<div class="review-card"><p class="warning">'+number+' · '+
       (kind==='baseline'?t('解析できず、読みは付きません','Analysis failed. No readings for this line.'):t('辞書の照合ができません','Dictionary comparison failed.'))+
       '</p><div class="context" lang="ja">'+escape(job.text[line])+'</div>'+choice('ack',t('確認しました','Acknowledge'),'')+'</div>'
     const word=escape(row[2]),reading=escape(row[3])
     const info=[source==='ai'?t('AI の提案','AI suggestion'):t('元の読み','Original reading'),...why.map(k=>reasons[k])]
     if(source==='ai'&&flag&&!why.length)info.push(t('辞書が元の発音を支持','Dictionaries support the original'))
     const custom=action.startsWith('custom:')?action.slice(7):''
     return `<div class="review-card">
       <p class="sub">${number} · ${info.join(' · ')}</p>
       <div class="context" lang="ja">${escape(left)}<mark>${word}</mark>${escape(right)}</div>
       <div class="choices" role="group" aria-label="${t(word+'の読み','Reading for '+word)}">
       ${reading==='?'?'':choice('use',t('提案を使う','Use suggestion'),reading)}
       ${choice('keep',t('元のまま','Keep original'),escape(before))}
       ${choice('omit',t('表示しない','Omit reading'),'—')}</div>
       <label for="own-${i}">${t('自分で入力（ひらがな）','Your reading in hiragana')}${tail?' · '+t('語尾は ','End with ')+escape(tail):''}</label>
       <input aria-invalid="${!!custom&&unresolved(items[i])}" id="own-${i}" data-own="${i}" type="text" lang="ja" autocomplete="off" value="${escape(custom)}">
       <span class="warning" ${custom&&unresolved(items[i])?'':'hidden'}>${t('表記と語尾を確認してください。','Check the kana, length and ending.')}</span>
     </div>`
   })
   panel=title+(items.length?
     heading('読みの確認（'+items.length+'件）',items.length+(items.length===1?' reading':' readings')+' to check')+
     sub('AI の提案 '+total+'件。各項目を選ぶか、読みを入力してください。「?」のままなら表示されません。','AI suggestions · '+total+'. Choose or type a reading for each item. A “?” left unchanged has no reading.')+
     '<p id="remaining" role="status"></p>'+go('accept','','secondary')+cards.join(''):
     heading('修正案はありません','No corrections proposed')+sub('確認が必要な箇所は検出されませんでした。保存すると元の読みを使います。','No issues detected. Saving keeps the original readings.'))+
     actions(go('reply',t('回答を選び直す','Change reply'),'text'),save)
 }else{
   panel=`${title}${heading('保存するファイルは一つです','Keep just this file')}
     <div class="file-row"><span class="filename">${filename()}</span>${go('save',t('もう一度ダウンロード','Download again'),'secondary')}</div>
     <h2>${t('次の作業','What happens next')}</h2>
     <p>${t('ダウンロードを確認し、このファイルを手元の corrections/ に入れてください。同じ記事の古いファイルは別の場所に保管してください。','Check your downloads. Move this file to your local corrections/ folder. Keep older files for this article elsewhere.')}</p>
     <p class="notice">${t('記事はまだ公開・更新されていません。','Your published article is unchanged.')}</p>
     ${actions(go('review',t('確認に戻る','Back to review'),'text'),go('reset',t('別の記事を選ぶ','Another article')))}`
 }
 const info=notice?message(notice.error,language,notice.row):''
 const lang=(code,label)=>go(code,label,'',`lang="${code}" aria-pressed="${language===code}"`)
 root.innerHTML=`<div class="editor"><div class="frame"><div class="mast">
   <div class="wordmark"><span class="stamp" lang="ja" aria-hidden="true"><small>じ</small>字</span>${t('ふりがな','Furigana')}</div>
   <div class="lang" role="group" aria-label="${t('表示言語','Language')}">${lang('ja','日本語')}${lang('en','English')}</div></div>
   <div class="steps">${labels.map((label,i)=>`<span ${active===i?'aria-current="step"':''}><b>0${i+1}</b>${label}</span>`).join('')}</div>
   <section class="panel">${info?`<p id="msg" class="notice${notice.info?'':' error'}">${escape(info)}</p>`:''}${panel}</section></div></div>`
 if(step==='review'&&items.length)updateReview()
 document.documentElement.lang=language
 document.title=$('h1').textContent+' · '+t('ふりがな','Furigana')
 status.textContent=info||$('h1').textContent
 if(focus){window.scrollTo(0,0);$('h1').focus({preventScroll:true})}
}

function canAccept(item){
 return item.source==='ai'&&item.action==='pending'&&item.row[3]!=='?'
}
function unresolved(item){
 if(!item.action.startsWith('custom:'))return item.action==='pending'
 const k=item.action.slice(7)
 return !/^[ぁ-ゖー]+$/u.test(k)||k.length>Math.max(10,8*(item.end-item.start))||k.length<=item.tail.length||!k.endsWith(item.tail)
}
function updateReview(){
 const pending=items.filter(unresolved).length,available=items.filter(canAccept).length
 $('#remaining').textContent=t('未確認 '+pending+'件','Pending · '+pending)
 $('[data-action="save"]').disabled=!!pending
 const batch=$('[data-action="accept"]')
 batch.hidden=!available
 batch.textContent=t('未選択の AI の読みをすべて採用（'+available+'件）','Accept all remaining AI readings ('+available+')')
}
function choose(index,action){
 const input=$('#own-'+index)
 const group=(input||$('[data-index="'+index+'"]')).closest('.review-card')
 items[index].action=action
 for(const b of group.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.action===action))
 if(input){
   if(!action.startsWith('custom:'))input.value=''
   const invalid=action.startsWith('custom:')&&unresolved(items[index])
   input.setAttribute('aria-invalid',String(invalid))
   input.nextElementSibling.hidden=!invalid
 }
 updateReview()
}

async function api(data){
 try{
   const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Furigana':session.token},body:JSON.stringify(data)})
   const value=await response.json()
   if(!response.ok)throw value
   return value
 }catch(e){throw e.error?e:{error:'access'}}
}
function download(name,text){
 const a=document.createElement('a')
 a.download=name
 a.href=URL.createObjectURL(new Blob([text],{type:name.endsWith('.json')?'application/json':'text/plain;charset=utf-8'}))
 document.body.append(a)
 a.click()
 a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function read(file,max){
 if(file.size>max)throw {error:'size'}
 try{return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
 catch{throw {error:'encoding'}}
}
// 取り消したファイルの読み込みが後から完了しても、現在の画面には反映しない。
async function run(action,file){
 if(['ja','en'].includes(action)){
   const expanded=!!$('details')?.open
   language=action
   render(false)
   if(expanded&&$('details'))$('details').open=true
   $('.lang [aria-pressed=true]').focus()
   return
 }
 if(action==='reset'){
   if(step==='confirm'&&job&&!requests)api({op:'cancel',id:job.id}).catch(()=>{})
   generation++;busy=false;job=requests=notice=null;url=paste='';items=[];step='start';render()
   return
 }
 if(busy)return
 if(action==='source'||action==='answer'){
   const picker=$('#'+action)
   picker.value=''
   return picker.click()
 }
 const epoch=++generation
 const current=()=>epoch===generation
 const original=step
 busy=true
 notice=null
 try{
   if(action==='load'||action==='savedFile'){
     step='loading';render()
     if(file&&/\.json$/i.test(file.name)){
       const raw=await read(file,12_000_000)
       if(!current())return
       const result=await api({op:'open',raw})
       if(!current())return
       job=result.job;items=result.items;step='review'
     }else{
       const html=file?await read(file,4_000_000):undefined
       if(!current())return
       const result=await api({op:'prepare',url:url.trim(),html})
       if(!current())return
       job=result;step='confirm'
     }
   }else if(action==='confirm'){
     if(!requests){
       const id=job.id
       await api({op:'confirm',id})
       if(!current())return
       const [ja,en]=await Promise.all(['ja','en'].map(lang=>api({op:'request',id,lang})))
       if(!current())return
       requests={ja,en}
     }
     step='request'
   }else if(action==='preview')step='confirm'
   else if(action==='download'){
     const r=requests[language]
     download(r.name,r.text)
     return
   }else if(action==='copy'){
     try{await navigator.clipboard.writeText(requests[language].prompt);notice={info:true,error:'copied'}}
     catch{notice={info:true,error:'manual'}}
   }else if(action==='readReply'||action==='paste'){
     items=[]
     const raw=file?await read(file,/\.json$/i.test(file.name)?12_000_000:2_000_000):paste
     if(!current())return
     const op=file&&raw.trimStart().startsWith('{')?'open':'reply'
     const result=await api({op,id:job.id,raw})
     if(!current())return
     items=result.items;step='review'
   }else if(action==='accept'){
     for(const item of items)if(canAccept(item))item.action='use'
   }else if(action==='save'){
     if(items.some(unresolved))return
     const file=await api({op:'save',id:job.id,proposals:items.filter(x=>x.source==='ai').map(x=>x.row),choices:items.map(x=>x.action)})
     if(!current())return
     download(filename(),JSON.stringify(file))
     step='saved'
   }else if(['request','reply','review'].includes(action)){
     if(action==='reply'){items=[];paste=''}
     step=action
   }
 }catch(e){
   if(!current())return
   notice=e.error?e:{error:'download'}
   step=e.error==='expired'?'start':original
   if(step==='start')job=requests=null
 }finally{if(current())busy=false}
 if(current())render()
}
root.addEventListener('input',e=>{
 if(!busy&&e.target.dataset.own!==undefined)choose(e.target.dataset.own,e.target.value?'custom:'+e.target.value:'pending')
 if(e.target.id==='entry')url=e.target.value
 if(e.target.id==='paste')paste=e.target.value
})
root.addEventListener('change',e=>{
 const file=e.target.files?.[0]
 if(file)run(e.target.id==='source'?'savedFile':'readReply',file)
})
root.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button)return
 const {index,action}=button.dataset
 if(index!==undefined){
   if(busy)return
   choose(index,action)
 }else run(action)
})
root.addEventListener('keydown',e=>{if(e.target.id==='entry'&&e.key==='Enter'&&!e.isComposing)run('load')})
for(const event of ['dragover','drop'])document.addEventListener(event,e=>{
 e.preventDefault()
 if(event==='drop'&&step==='reply'&&e.dataTransfer.files.length===1)run('readReply',e.dataTransfer.files[0])
})
try{
 session=await (await fetch('/session')).json()
 if(!session.token)throw Error()
}catch{notice={error:'access'}}
render(false)
