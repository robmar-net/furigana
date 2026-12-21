import {messages} from './messages.js'
import {detectNotation,hatenaView,notationView,parseSource,formatRuby,removeGenerated} from '../../src/local/source.js'
import {sourceFile,passages,fetchPost} from '../../src/local/import.js'
import {isReview,needsAnalysis,readReview,reviewLimit,saveReview} from '../../src/local/recovery.js'
import {Session} from '../../src/local/session.js'
import {request,acceptReply} from '../../src/local/exchange.js'
import {hiragana} from '../../src/offsets.js'

const el=id=>document.getElementById(id)
const show=(id,on=true)=>{el(id).hidden=!on}
const value=id=>el(id).value
const set=(id,text)=>{el(id).textContent=text}
const click=(id,fn)=>{el(id).onclick=fn}
// textarea は改行を LF に変換するため、出力の原文を別に保つ。
let resultText=''
let language='ja',screen='start',session,selected,original,workingFile,engine,transfer
let ticket=0,sourceTicket=0,ask=0,notice='',issue=false,progress='ipadic'
const t=key=>messages[key]?.[language==='ja'?0:1]??key
function status(key='',error=false){
 notice=key
 issue=error
 set('status',t(key))
 show('status',!!key)
 el('status').classList.toggle('error',error)
}
function step(id){
 screen=id
 for(const [i,name] of ['start','work','done'].entries()){
   show(name,name===id)
   const tab=document.querySelectorAll('.steps li')[i]
   if(name===id)tab.setAttribute('aria-current','step')
   else tab.removeAttribute('aria-current')
 }
 status()
 show('resume',!!session)
 el(id).querySelector('h1').focus({preventScroll:true})
 scrollTo(0,0)
}
let skippedOnStart=[]
function omittedLines(id,lines){
 const box=el(id)
 box.replaceChildren()
 show(id,lines.length>0)
 if(!lines.length)return
 const list=document.createElement('ul'),more=document.createElement('button')
 more.textContent=t('moreLines')
 list.tabIndex=0
 list.setAttribute('aria-label',t('skippedLines'))
 box.append(t('skippedLines')+' ('+lines.length+')',list,more)
 let index=0
 function reveal(){
   const first=list.childElementCount
   for(const {number,sample} of lines.slice(index,index+12)){
     const row=document.createElement('li')
     row.textContent=t('lineNumber').replace('{n}',number)
     if(sample){
       const text=document.createElement('span')
       text.lang='ja'
       text.textContent=sample
       row.append(' · ',text)
     }
     list.append(row)
     index++
   }
   more.hidden=index===lines.length
   if(first){
     list.focus()
     list.children[first].scrollIntoView({block:'nearest'})
   }
 }
 more.onclick=reveal
 reveal()
}
function sourceInfo(changed=true){
 if(changed)skippedOnStart=[]
 omittedLines('startSkipped',skippedOnStart)
 set('length',Array.from(value('source')).length.toLocaleString(language))
 set('modeHelp',t(value('mode')+'Help'))
 show('notationHint',value('mode')==='html'&&detectNotation(sourceText()))
}
function localize(lang){
 language=lang
 document.documentElement.lang=lang
 for(const key of ['ja','en'])el(key).setAttribute('aria-pressed',String(key===lang))
 for(const node of document.querySelectorAll('[data-t]'))node.textContent=t(node.dataset.t)
 for(const node of document.querySelectorAll('[data-ph]'))node.placeholder=t(node.dataset.ph)
 for(const node of document.querySelectorAll('[data-label]'))node.setAttribute('aria-label',t(node.dataset.label))
 set('progress',t(progress))
 sourceInfo(false)
 status(notice,issue)
 if(screen==='work'){
   omittedLines('workSkipped',session.doc.omissions)
   info()
   inspect(selected,true)
   if(transfer)prepare()
 }
 if(screen==='done')destination()
}
for(const lang of ['en','ja'])click(lang,()=>localize(lang))
function download(text,name,type='text/plain'){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}))
 link.download=name
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
async function copy(id,text=value(id)){
 try{await navigator.clipboard.writeText(text);status('done')}
 catch{el(id).focus();el(id).select();status('clipboard')}
}
function modal(title,info,action,run){
 set('modalTitle',t(title))
 set('modalInfo',t(info))
 set('modalError','')
 show('manualFields',title==='manual')
 show('clean',title==='original'||title==='credits')
 show('saveOriginal',title==='original')
 show('confirm',!!run)
 set('confirm',t(action))
 click('confirm',()=>{
   try{run();el('modal').close()}
   catch{set('modalError',t('invalid'))}
 })
 el('modal').showModal()
}
click('close',()=>el('modal').close())
function clean(){
 el('clean').value=original.raw
 modal('original','downloadHelp','')
}
click('original',clean)
click('doneOriginal',clean)
click('saveOriginal',()=>download(original.raw,'original.txt'))
click('credits',()=>{
 el('clean').value=el('notice').textContent
 modal('credits','','')
})
el('snippet').value='<script>\n'+el('footerScript').textContent+'\n</script>'
click('copySnippet',()=>copy('snippet'))
function sourceText(){return workingFile??value('source')}
function offerSource(text,mode){
 const current=sourceText()
 if(current&&(current!==text||value('mode')!==mode)){
   modal('replaceSource','replaceSourceInfo','proceed',()=>place(text,mode))
 }else place(text,mode)
}
function place(text,mode){
 workingFile=text
 el('source').value=text
 el('mode').value=mode
 show('selection',false)
 show('urlPanel',false)
 status()
 sourceInfo()
}
el('source').oninput=()=>{workingFile=null;sourceTicket++;sourceInfo()}
el('mode').onchange=()=>{sourceTicket++;sourceInfo()}
click('switchNotation',()=>{sourceTicket++;el('mode').value='notation';sourceInfo();el('mode').focus()})
click('example',()=>{sourceTicket++;offerSource('<p>春の海を見に、駅から歩いた。</p>\n<p>四月八日、<ruby>澪<rt>みお</rt></ruby>は東京の日本橋を渡った。</p>','html')})
click('openUrl',()=>show('urlPanel',el('urlPanel').hidden))
click('openFile',()=>el('file').click())
function pick(list){
 el('passages').replaceChildren()
 for(const s of list)el('passages').add(new Option(s.slice(0,100),s))
 show('selection')
 el('passages').focus()
}
click('fetch',async()=>{
 const id=++sourceTicket
 status()
 show('selection',false)
 try{
   const list=await fetchPost(value('url'))
   if(id===sourceTicket)pick(list)
 }catch{if(id===sourceTicket)status('page',true)}
})
click('insert',()=>{sourceTicket++;offerSource(value('passages'),'passage')})
el('file').onchange=async()=>{
 const id=++sourceTicket,file=el('file').files[0]
 if(!file)return
 el('file').value=''
 try{
   const text=await sourceFile(file)
   if(id!==sourceTicket)return
   if(isReview(text))return status('privateOnly',true)
   const notation=/\.md$/i.test(file.name)||(/\.txt$/i.test(file.name)&&value('mode')==='notation')
   const mode=notation?'notation':'html'
   if(pageSource(text,mode))pick(passages(text))
   else offerSource(text,mode)
 }catch(e){if(id===sourceTicket)status(e.message==='size'?'size':'badSource',true)}
}
function pageSource(text,mode){
 const view=mode==='notation'?notationView(text):mode==='html'?hatenaView(text):text
 return /<(?:!doctype\s+html|html\b|body\b|article\b[^>]*class\s*=\s*["'][^"']*\bentry\b)/i.test(view)
}
function busy(on){
 show('busy',on)
 for(const id of ['source','mode','switchNotation','example','openFile','openUrl','add','edit','remove','fetch','insert','resume','openReview'])el(id).disabled=on
}
function run(doc,id,ready){
 const send=()=>{
   progress='analyzing'
   set('progress',t(progress))
   engine.postMessage({id,text:doc.text,locked:doc.locked})
 }
 function failed(){
   engine?.terminate()
   engine=null
   busy(false)
   status('loadError',true)
 }
 try{
   if(!engine){
     const url=URL.createObjectURL(new Blob([el('engine').textContent],{type:'text/javascript'}))
     engine=new Worker(url)
     URL.revokeObjectURL(url)
     engine.postMessage({assets:JSON.parse(el('assets').textContent)})
   }else send()
   engine.onerror=()=>{if(id===ticket)failed()}
   engine.onmessage=({data})=>{
     if(id!==ticket)return
     if(data.progress){progress=data.progress;set('progress',t(progress))}
     else if(data.error==='analysis'){busy(false);status('analysisError',true)}
     else if(data.error)failed()
     else if(data.ready)send()
     else if(data.id===id){
       try{ready(data.value)}
       catch{failed()}
     }
   }
 }catch{failed()}
}
click('cancel',()=>{
 sourceTicket++
 ticket++
 engine?.terminate()
 engine=null
 busy(false)
 status()
})
const emptyAnalysis=()=>({spans:[],guards:[],warnings:[],analyzers:[]})
function analyze(doc,operation,id,ready){
 if(!needsAnalysis(doc,operation))return ready(emptyAnalysis())
 busy(true)
 progress='ipadic'
 set('progress',t(progress))
 run(doc,id,ready)
}
const editorVersion=el('version').textContent
click('saveReview',async()=>{
 const current=session
 const id=sourceTicket
 try{
   const text=await saveReview(current,editorVersion)
   if(current===session&&id===sourceTicket&&screen==='work'){
     download(text,'furigana-private-review.json','application/json')
     status()
   }
 }catch(e){
   if(current===session&&id===sourceTicket&&screen==='work')status(e.message==='size'?'privateSize':'privateSaveError',true)
 }
})
click('openReview',()=>el('reviewFile').click())
el('reviewFile').onchange=async()=>{
 const file=el('reviewFile').files[0]
 el('reviewFile').value=''
 if(!file)return
 const source=++sourceTicket,id=++ticket
 const current=()=>source===sourceTicket&&id===ticket&&screen==='start'
 function failed(e){
   if(!current())return
   busy(false)
   status(e.message==='size'?'privateSize':'privateError',true)
 }
 busy(true)
 status()
 progress='restoring'
 set('progress',t(progress))
 try{
   const text=await sourceFile(file,reviewLimit)
   if(!current())return
   const saved=readReview(text,editorVersion)
   const {doc,operation}=saved
   if(pageSource(doc.raw,doc.mode))throw Error('page')
   analyze(doc,operation,id,async analysis=>{
     try{
       const candidate=await saved.restore(analysis)
       if(!current())return
       busy(false)
       // 本文が同じでも別の判断を上書きするため、確認後に初めて置き換える。
       function replace(){
         if(!current())return
         if(el('modal').open)el('modal').close()
         sourceTicket++
         place(doc.raw,doc.mode)
         resultText=''
         for(const field of ['result','clean','custom','url'])el(field).value=''
         el('passages').replaceChildren()
         openReview(candidate)
         focusDecision()
       }
       if(session||sourceText())modal('replaceReview','replaceReviewInfo','proceed',replace)
       else replace()
     }catch(e){failed(e)}
   })
 }catch(e){failed(e)}
}
function begin(action){
 const raw=sourceText()
 if(!raw.trim())return status('empty',true)
 if(isReview(raw))return status('privateOnly',true)
 sourceTicket++
 status()
 try{
   if(pageSource(raw,value('mode'))){pick(passages(raw));return}
   const doc=parseSource(raw,value('mode'))
   if(action==='remove'){
     const output=removeGenerated(doc)
     if(output===doc.raw){
       skippedOnStart=doc.omissions
       omittedLines('startSkipped',skippedOnStart)
       return status('noAuto',true)
     }
     modal('removing','confirmRemove','remove',()=>{
       original=doc
       session=null
       finish(output)
     })
     return
   }
   function start(){
     analyze(doc,action,++ticket,analysis=>openReview(new Session(doc,analysis,action)))
   }
   if(session)modal('replace','replaceInfo','proceed',start)
   else start()
 }catch(e){status(e.message==='size'?'size':'badSource',true)}
}
for(const action of ['add','remove','edit'])click(action,()=>begin(action))
function resetAI(){
 ask++
 transfer=null
 show('aiPanel',false)
 for(const id of ['prompt','request','response'])el(id).value=''
}
function openReview(next){
 const doc=next.doc
 busy(false)
 original=doc
 session=next
 resetAI()
 step('work')
 omittedLines('workSkipped',doc.omissions)
 draw()
}
click('backSource',()=>step('start'))
click('resume',()=>{sourceTicket++;step('work');omittedLines('workSkipped',session.doc.omissions);draw()})
function preview(){
 const box=el('preview')
 box.replaceChildren()
 const pending=new Set(session.items.filter(i=>i.action==='pending').map(i=>i.line+':'+i.start))
 let pos=0
 for(const [line,l] of session.doc.lines.entries()){
   const p=document.createElement('div')
   const chars=Array.from(l.text)
   let cursor=0
   if(l.locked&&!l.owned)p.className='locked'
   while(session.ranges[pos]?.line===line){
     const r=session.ranges[pos++]
     p.append(chars.slice(cursor,r.start).join(''))
     const b=document.createElement('button')
     b.type='button'
     b.setAttribute('aria-pressed','false')
     b.dataset.range=line+':'+r.start
     b.classList.toggle('risk',pending.has(b.dataset.range))
     if(r.reading){
       const {base,reading,tail}=formatRuby(r.word,r.reading)
       const ruby=document.createElement('ruby'),rt=document.createElement('rt')
       rt.textContent=reading
       ruby.append(base,rt)
       b.append(ruby,tail)
     }else b.textContent=r.word
     b.onclick=()=>{
       const pendingChoice=session.items.find(i=>i.ambiguities&&!i.merged&&i.action==='pending'&&i.line===r.line&&i.start===r.start&&i.end===r.end)
       inspect(pendingChoice||r)
       el('reading').focus()
     }
     p.append(b)
     cursor=r.end
   }
   p.append(chars.slice(cursor).join(''))
   box.append(p)
 }
 if(!session.doc.lines.length)box.textContent=t('noText')
}
function warnings(doc){
 return [doc.skipped&&t('skipped')+' '+doc.skipped,doc.lines.some(l=>l.locked&&!l.owned)&&t('locked')].filter(Boolean).join(' · ')
}
function info(){
 set('warnings',warnings(session.doc))
 set('count',t('count')+' '+session.remaining+' / '+session.items.length)
 el('next').disabled=!!session.remaining
 show('batch',session.batchable.length>0)
 set('batch',t('batch')+' ('+session.batchable.length+')')
 const list=el('queue')
 list.replaceChildren()
 for(const [index,i] of session.items.entries()){
   if(i.action!=='pending')continue
   const label=i.source==='warning'?t('warning'):i.row[2]+' · '+i.before+(i.source==='ai'?' → '+i.row[3]:'')
   list.add(new Option((index+1)+'. '+label,String(index)))
 }
 show('skipPreview',session.remaining>0)
 show('queue',session.remaining>1)
 show('pending',session.remaining>1||session.remaining===1&&!selected?.row)
 show('aiOpen',session.job.spans.length>0)
}
function highlight(item){
 const box=el('preview')
 box.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
 if(!item||item.source==='warning')return
 const word=box.querySelector('button[data-range="'+item.line+':'+item.start+'"]')
 if(!word)return
 word.setAttribute('aria-pressed','true')
 // ページ全体や入力欄を動かさず、プレビュー内だけで対象を表示する。
 const panel=box.getBoundingClientRect(),rect=word.getBoundingClientRect()
 if(rect.top<panel.top||rect.bottom>panel.bottom)
   box.scrollTop+=rect.top-panel.top+(rect.height-panel.height)/2
}
function inspect(item,preserve=false){
 selected=item
 el('queue').value=String(session.items.indexOf(item))
 show('inspector',!!item)
 show('resolved',!item)
 highlight(item)
 show('pending',session.remaining>1||session.remaining===1&&!session.items.includes(item))
 if(!item)return
 const warning=item.source==='warning',ai=item.source==='ai'
 const chars=Array.from(session.doc.text[item.line])
 const context=el('context')
 context.replaceChildren()
 if(warning)context.textContent=chars.slice(0,100).join('')
 else{
   const mark=document.createElement('mark')
   mark.textContent=item.row?.[2]??item.word
   context.append(item.left??chars.slice(Math.max(0,item.start-26),item.start).join(''),mark,item.right??chars.slice(item.end,item.end+26).join(''))
 }
 const reasons=ai&&!item.ambiguities&&!item.merged?[]:(item.reasons||[]).map(t)
 if(ai)reasons.unshift(t('aiLabel'))
 if(item.merged){
   const names=[...new Set([...(item.originals||[]).filter(o=>o.action==='pending').map(o=>o.row[2]),...(item.ambiguities||[]).map(p=>p.word)])]
   reasons.push(t('merged'))
   if(names.length)reasons.push(names.join('、'))
 }
 set('kind',warning?t('warning'):reasons.join(' · ')||t('current'))
 set('keep',t(item.merged?'split':'keep'))
 const proposal=ai?(item.row[3]==='?'?t('omitLabel'):item.row[3]):''
 set('suggestion',ai?item.before+' → '+proposal:item.ambiguities?item.before:'')
 // 矢印を読み上げない環境でも、元の読みと提案を区別できるようにする。
 const before=item.before??item.reading
 const current=before==='?'?t('unknown'):before||t('omitLabel')
 const detail=[t('beforeReading').replace('{reading}',current)]
 if(ai)detail.push(t('proposedReading').replace('{reading}',proposal))
 set('readingInfo',warning?'':detail.join(' '))
 const choices=el('candidates')
 choices.replaceChildren()
 for(const reading of item.candidates||[]){
   const button=document.createElement('button')
   button.type='button'
   button.lang='ja'
   button.setAttribute('aria-describedby',el('reading').getAttribute('aria-describedby'))
   button.textContent=reading
   button.onclick=()=>{
     try{session.choose(item,'custom:'+reading);changed()}
     catch{status('invalid',true)}
   }
   choices.append(button)
 }
 show('candidates',choices.childElementCount>0)
 if(!preserve)el('reading').value=ai&&item.row[3]!=='?'?item.row[3]:item.reading||(!item.before?.includes('?')&&item.before)||''
 show('fields',!warning)
 show('ack',warning)
 show('save',!warning)
 show('omit',!warning)
 show('keep',!!item.row)
 show('use',ai&&item.row[3]!=='?')
}
function draw(){
 preview()
 info()
 inspect(session.items.find(i=>i.action==='pending'))
}
el('queue').onchange=()=>inspect(session.items[Number(value('queue'))])
click('skipPreview',()=>{
 const first=session.items.find(i=>i.action==='pending')
 inspect(first,selected===first)
 if(!el('queue').hidden)el('queue').focus()
 else if(!el('candidates').hidden)el('candidates').firstElementChild.focus()
 else focusDecision()
})
click('pending',()=>{
 const pending=session.items.filter(i=>i.action==='pending')
 inspect(pending[(pending.indexOf(selected)+1)%pending.length])
 focusDecision()
})
function changed(){
 const wasOpen=!!transfer
 resetAI()
 status(wasOpen?'changed':'')
 draw()
 focusDecision()
}
function focusDecision(){
 if(selected)el(selected.source==='warning'?'ack':'reading').focus()
 else el('next').focus()
}
for(const id of ['save','use','ack','keep','omit'])click(id,()=>{
 try{
   const reading=hiragana(value('reading').trim())
   if(selected.row||selected.source==='warning')session.choose(selected,id==='save'?'custom:'+reading:id)
   else session.edit(selected,id==='omit'?null:reading)
   changed()
 }catch{status('invalid',true)}
})
click('batch',()=>{session.batch();changed()})
click('manual',()=>{
 const select=el('line')
 select.replaceChildren()
 session.doc.lines.forEach((l,i)=>{if(!l.locked)select.add(new Option(l.text.slice(0,50),String(i)))})
 if(!select.options.length)return status('noText',true)
 select.onchange=()=>{el('segment').value=session.doc.text[select.value]}
 select.onchange()
 el('custom').value=''
 modal('manual','manualHelp','save',()=>{
   const area=el('segment'),line=Number(select.value)
   const start=Array.from(area.value.slice(0,area.selectionStart)).length
   const word=area.value.slice(area.selectionStart,area.selectionEnd)
   session.edit({line,start,end:start+Array.from(word).length,word},hiragana(value('custom').trim()))
   changed()
 })
})
async function prepare(){
 if(session.items.some(i=>i.source==='ai'&&i.action==='pending'))return status('outstanding',true)
 const id=++ask
 try{
   const next=await request(session,language)
   if(id!==ask)return
   transfer=next
   el('prompt').value=next.prompt
   el('request').value=next.text
   show('aiPanel')
   status()
 }catch{status('marker',true)}
}
click('aiOpen',prepare)
click('copyPrompt',()=>copy('prompt'))
click('download',()=>download(transfer.text,transfer.name))
click('openReply',()=>el('replyFile').click())
el('replyFile').onchange=async()=>{
 const id=ask,file=el('replyFile').files[0]
 el('replyFile').value=''
 if(!file)return
 try{
   const raw=await sourceFile(file,2000000)
   if(id===ask)el('response').value=raw
 }catch{status('badReply',true)}
}
click('apply',async()=>{
 const id=ask
 try{
   await acceptReply(session,value('response'))
   if(id!==ask)return
   resetAI()
   status()
   draw()
   el('work').querySelector('h1').focus()
 }catch{status('badReply',true)}
})
function destination(){
 const mode=original.mode
 set('outputTitle',t(mode==='passage'?'only':'outputTitle'))
 set('resultLabel',t(mode==='passage'?'only':mode==='notation'?'outputNotation':'outputHtml'))
 set('destination',t(mode==='passage'?'passageHelp':mode==='notation'?'destNotation':'destHtml'))
 set('finalWarning',warnings(original))
 omittedLines('doneSkipped',original.omissions)
}
function finish(output){
 resultText=output
 el('result').value=output
 destination()
 step('done')
}
click('next',()=>{
 try{finish(session.output())}catch{status('invalid',true)}
})
click('copy',()=>copy('result',resultText))
click('saveResult',()=>download(resultText,'furigana.txt'))
click('backReview',()=>step(session?'work':'start'))
function newArticle(){
 sourceTicket++
 resultText=''
 session=null
 original=null
 resetAI()
 place('','html')
 el('result').value=''
 el('url').value=''
 el('preview').replaceChildren()
 el('clean').value=''
 step('start')
}
click('again',()=>{
 if(sourceText()&&sourceText()!==original.raw)modal('replaceSource','replaceSourceInfo','proceed',newArticle)
 else newArticle()
})
localize('ja')
step('start')
