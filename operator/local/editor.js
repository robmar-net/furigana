import {messages} from './messages.js'
import {setupDictionary} from './dictionary.js'
import {setupDictionaryReview} from './dictionary-review.js'
import {addEntries} from '../../src/local/dictionary.js'
import {extendRange} from '../../src/local/dictionary-matches.js'
import {detectNotation,parseSource,formatRuby,removeGenerated,sourceFile} from '../../src/local/source.js'
import {Session} from '../../src/local/session.js'
import {request,acceptReply} from '../../src/local/exchange.js'
import {hiragana,kana,composeKana} from '../../src/offsets.js'

const el=id=>document.getElementById(id)
const show=(id,on=true)=>{el(id).hidden=!on}
const value=id=>el(id).value
const set=(id,text)=>{el(id).textContent=text}
const click=(id,fn)=>{el(id).onclick=fn}
const tag=(name,text='',cls='')=>{const n=document.createElement(name);if(text)n.textContent=text;if(cls)n.className=cls;return n}
const overlap=(a,b)=>a.line===b.line&&a.start<b.end&&a.end>b.start
const rangeKey=r=>r.line+':'+r.start+':'+r.end
const skipReasonKeys={format:'reasonFormat',range:'reasonRange',overlap:'reasonOverlap',surface:'reasonSurface',reading:'reasonReading',ending:'reasonEnding'}
const confirmBars={
 remove:{bar:'removeConfirm',text:'removeConfirmText',ok:'confirmRemove',cancel:'cancelRemove'},
 replace:{bar:'replaceConfirm',text:'replaceConfirmText',ok:'confirmReplace',cancel:'cancelReplace'},
 dirty:{bar:'dirtyConfirm',text:'dirtyConfirmText',ok:'confirmOverwrite',cancel:'cancelOverwrite'}
}

// textarea は改行を LF に変換するため、手編集されるまでは元の改行を含む出力を別に保つ。
let resultText='',resultDirty=false,hasUnexportedChanges=false
let resultRevision=0
let language='ja',session=null,selected=null,original=null,workingFile=null,modeLocked=false
let engine=null,workerUrl=null,isBusy=false,ticket=0,sourceTicket=0,progress='ipadic'
const aiState={epoch:0,seq:0,applying:false,preparing:false,transfer:null,identity:null,report:null}
let statusState={key:'',args:null,error:false},statusSeq=0,confirmState=null,currentOmissions=[]
const lineButtons=new Map(),pressedButtons=new Set()
let riskButtons=new Set(),prefilled=''

const t=key=>messages[key]?.[language==='ja'?0:1]??key
const format=(key,args)=>args?t(key).replace(/\{(\w+)\}/g,(_,k)=>String(args[k]??'')):t(key)
const sourceText=()=>workingFile??value('source')
const currentExportText=()=>resultDirty?value('result'):resultText
const readingLabel=v=>v==='?'?t('unknown'):v?.includes('?')?t('partialReading'):v==='-'||!v?t('omitLabel'):v
const proposalLabel=i=>i.row[3]==='?'?t('omitLabel'):i.row[3]
const hasPendingAi=()=>!!session&&session.items.some(i=>i.source==='ai'&&i.action==='pending')

function groupByLine(items,keep){
 const map=new Map()
 for(const item of items){
   if(keep&&!keep(item))continue
   const list=map.get(item.line)
   if(list)list.push(item);else map.set(item.line,[item])
 }
 return map
}
// 常設の aria-live 領域を空にしてからマイクロタスクで書き込み、同じ文言の再通知も確実に伝える。
function status(key='',args=null,error=false){
 statusState={key,args,error}
 const seq=++statusSeq,box=el('status')
 box.classList.toggle('error',error&&!!key)
 box.textContent=''
 if(!key)return
 const text=format(key,args)
 queueMicrotask(()=>{if(seq===statusSeq)box.textContent=text})
}
function closeConfirms(restoreFocus=false){
 const target=restoreFocus?confirmState?.returnFocus:null
 for(const {bar} of Object.values(confirmBars))show(bar,false)
 el('remove').setAttribute('aria-expanded','false')
 confirmState=null
 if(target&&!target.disabled&&!target.hidden)target.focus()
}
function renderConfirmText(){
 if(!confirmState)return
 const {bar,keys}=confirmState
 set(bar.text,Array.isArray(keys)?keys.map(t).join(' '):t(keys))
}
function openConfirm(kind,keys,run,returnEl){
 closeConfirms()
 const bar=confirmBars[kind]
 confirmState={kind,bar,keys,run,returnFocus:returnEl||document.activeElement}
 renderConfirmText()
 if(kind==='remove')el('remove').setAttribute('aria-expanded','true')
 show(bar.bar)
 el(bar.ok).focus()
}
for(const {ok,cancel} of Object.values(confirmBars)){
 click(ok,()=>{const fn=confirmState?.run;closeConfirms();fn?.()})
 click(cancel,()=>closeConfirms(true))
}

function omittedLines(lines){
 currentOmissions=lines||[]
 const content=el('skippedContent')
 content.replaceChildren()
 show('skippedDetails',currentOmissions.length>0)
 if(!currentOmissions.length){el('skippedDetails').open=false;set('skippedSummary','');return}
 set('skippedSummary',t('skippedLines')+' ('+currentOmissions.length+')')
 const list=tag('ul'),more=tag('button',t('moreLines'))
 more.type='button';list.tabIndex=0;list.setAttribute('aria-label',t('skippedLines'))
 content.append(list,more)
 let index=0
 function reveal(){
   const first=list.childElementCount
   for(const {number,sample} of currentOmissions.slice(index,index+12)){
     const row=tag('li',format('lineNumber',{n:number}))
     if(sample){const s=tag('span',sample);s.lang='ja';row.append(' · ',s)}
     list.append(row);index++
   }
   more.hidden=index===currentOmissions.length
   if(first){list.focus();list.children[first].scrollIntoView({block:'nearest'})}
 }
 more.onclick=reveal;reveal()
}
function sourceInfo(){
 dictionaryReview.availability()
 if(session){
   dictionary.manualEdits(current(session)?session:null,resultDirty)
   nameTools()
 }
 const n=Array.from(value('source')).length
 set('length',n?format('length',{n:n.toLocaleString(language)}):'')
 set('modeHelp',t(value('mode')==='notation'?'notationHelp':'htmlHelp'))
 show('notationHint',value('mode')==='html'&&detectNotation(sourceText()))
}
function download(text,name,type='text/plain'){
 const link=tag('a')
 link.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}))
 link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
// クリップボード API が使えない環境では閉じている details を一時的に開いて選択コピーを試みる。
async function copy(id,text=value(id)){
 try{
   if(!navigator.clipboard?.writeText)throw Error('clipboard')
   await navigator.clipboard.writeText(text)
   status('done')
   return true
 }catch{
   const area=el(id),prev=document.activeElement,prevValue=area.value,opened=[]
   for(let node=area.closest('details');node;node=node.parentElement?.closest('details')){
     if(!node.open){node.open=true;opened.push(node)}
   }
   const replaced=prevValue!==text.replace(/\r\n?/g,'\n')
   if(replaced)area.value=text
   area.focus({preventScroll:true});area.select()
   let ok=false
   try{ok=Boolean(document.execCommand('copy'))}catch{ok=false}
   if(replaced){area.value=prevValue;if(!ok){area.focus({preventScroll:true});area.select()}}
   if(ok){
     for(const node of opened)node.open=false
     if(prev&&prev!==area&&typeof prev.focus==='function')prev.focus({preventScroll:true})
     status('done');return true
   }
   status('clipboard');return false
 }
}

const syncAiButtons=()=>{const off=isBusy||!aiState.transfer;el('copyPrompt').disabled=off;el('download').disabled=off}
function renderAiReport(){
 const box=el('aiSkippedReport')
 box.replaceChildren()
 if(!aiState.report?.skipped.length){show('aiSkippedReport',false);return}
 const {appliedCount,skipped}=aiState.report
 const list=tag('ul','','skipped-list')
 for(const {row,reason} of skipped)list.append(tag('li',format('aiSkippedRow',{row,reason:t(skipReasonKeys[reason]||'reasonFormat')})))
 box.append(tag('strong',format('aiAppliedSkipped',{applied:appliedCount,skipped:skipped.length})),list)
 show('aiSkippedReport')
}
function resetAI(){
 aiState.epoch++
 aiState.applying=aiState.preparing=false
 aiState.transfer=aiState.identity=aiState.report=null
 el('request').value='';el('response').value=''
 renderAiReport();syncAiButtons()
 if(!isBusy){el('apply').disabled=false;el('openReply').disabled=false}
 el('aiDetails').open=false
}

const releaseWorkerUrl=()=>{if(workerUrl){URL.revokeObjectURL(workerUrl);workerUrl=null}}
const stopWorker=()=>{releaseWorkerUrl();engine?.terminate();engine=null;busy(false)}
function busy(on){
 isBusy=on
 if(on)closeConfirms()
 show('busy',on)
 for(const id of ['sourceSection','reviewSection','resultSection']){
   for(const ctl of el(id).querySelectorAll('button,input,select,textarea'))if(ctl.id!=='cancel')ctl.disabled=on
 }
 el('cancel').disabled=false
 if(!on){
   syncAiButtons()
   el('apply').disabled=aiState.applying
   el('openReply').disabled=aiState.applying
   dictionaryReview.render()
   dictionary.manualEdits(session&&current(session)?session:null,resultDirty)
   nameTools()
 }
}
function run(doc,id,ready){
 const send=()=>{progress='analyzing';set('progress',t(progress));engine.postMessage({id,text:doc.text,locked:doc.locked})}
 const failed=()=>{stopWorker();status('loadError',null,true)}
 try{
   if(!engine){
     workerUrl=URL.createObjectURL(new Blob([el('engine').textContent],{type:'text/javascript'}))
     engine=new Worker(workerUrl)
     engine.postMessage({assets:JSON.parse(el('assets').textContent)})
   }else send()
   engine.onerror=()=>{releaseWorkerUrl();if(id===ticket)failed()}
   engine.onmessage=({data})=>{
     releaseWorkerUrl()
     if(id!==ticket)return
     if(data.progress){progress=data.progress;set('progress',t(progress))}
     else if(data.error==='analysis'){busy(false);status('analysisError',null,true)}
     else if(data.error)failed()
     else if(data.ready)send()
     else if(data.id===id){try{ready(data.value)}catch{failed()}}
   }
 }catch{failed()}
}
click('cancel',()=>{sourceTicket++;ticket++;stopWorker();status()})
function analyze(doc,id,ready){
 if(doc.locked.length===doc.text.length)return ready({spans:[],guards:[],warnings:[],analyzers:[]})
 busy(true);progress='ipadic';set('progress',t(progress));run(doc,id,ready)
}

function place(text,mode,lock=false){modeLocked=lock;workingFile=text;el('source').value=text;el('mode').value=mode;status();sourceInfo()}
function offerSource(text,mode,returnEl,lock=false){
 const current=sourceText()
 if(current&&(current!==text||value('mode')!==mode))openConfirm('replace',['replaceSource','replaceSourceInfo'],()=>place(text,mode,lock),returnEl)
 else place(text,mode,lock)
}
const dropSourceConfirm=()=>{if(confirmState?.kind==='remove'||confirmState?.kind==='replace')closeConfirms()}
el('source').oninput=()=>{
 workingFile=null;sourceTicket++;dropSourceConfirm()
 const raw=value('source')
 if(!raw.trim())modeLocked=false
 if(!modeLocked)el('mode').value=detectNotation(raw)?'notation':'html'
 sourceInfo()
}
el('mode').onchange=()=>{modeLocked=true;sourceTicket++;dropSourceConfirm();sourceInfo()}
click('switchNotation',()=>{modeLocked=true;sourceTicket++;dropSourceConfirm();el('mode').value='notation';sourceInfo();el('mode').focus()})
click('example',()=>{sourceTicket++;offerSource('<p>春の海を見に、駅から歩いた。</p>\n<p>四月八日、<ruby>澪<rt>みお</rt></ruby>は東京の日本橋を渡った。</p>','html',el('example'))})
click('openFile',()=>el('file').click())
el('file').onchange=async()=>{
 const id=++sourceTicket,file=el('file').files[0]
 el('file').value=''
 if(!file)return
 try{
   const text=await sourceFile(file)
   if(id!==sourceTicket)return
   const isMd=/\.md$/i.test(file.name),isHtml=/\.html?$/i.test(file.name)
   const notation=isMd||(!isHtml&&(modeLocked?value('mode')==='notation':detectNotation(text)))
   offerSource(text,notation?'notation':'html',el('openFile'),isMd||isHtml?false:modeLocked)
 }catch(e){if(id===sourceTicket)status(e.message==='size'?'size':'badSource',null,true)}
}

const clearPreviewMaps=()=>{lineButtons.clear();riskButtons.clear();pressedButtons.clear()}
function renderRangeButton(b,r){
 b.dataset.reading=r.reading??''
 if(!r.reading){b.textContent=r.word;return}
 const {base,reading,tail}=formatRuby(r.word,r.reading),ruby=tag('ruby')
 ruby.append(base,tag('rt',reading))
 b.replaceChildren(ruby,tail)
}
function buildLineNode(line,ranges){
 const l=session.doc.lines[line],p=tag('div','',l.locked&&!l.owned?'locked':''),buttons=new Map()
 p.dataset.line=String(line)
 const chars=Array.from(l.text)
 let cursor=0
 for(const r of ranges){
   if(r.start>cursor)p.append(chars.slice(cursor,r.start).join(''))
   const b=tag('button'),key=rangeKey(r)
   b.type='button';b.setAttribute('aria-pressed','false')
   b.dataset.key=key;b.dataset.range=r.line+':'+r.start;b.disabled=isBusy
   renderRangeButton(b,r)
   p.append(b);buttons.set(key,b);cursor=r.end
 }
 if(cursor<chars.length)p.append(chars.slice(cursor).join(''))
 lineButtons.set(line,buttons)
 return p
}
// プレビューのクリックは委譲で受け、毎回 session.ranges から最新の範囲を引く。
el('preview').onclick=e=>{
 if(isBusy||!session)return
 const b=e.target.closest?.('button[data-key]')
 if(!b)return
 const [lNum,sNum,eNum]=b.dataset.key.split(':').map(Number)
 const live=session.ranges.find(x=>x.line===lNum&&x.start===sNum&&x.end===eNum)
 if(!live)return
 inspect(session.items.find(i=>i.action==='pending'&&i.source!=='warning'&&overlap(i,live))||live)
 el('reading').focus()
}
function syncRiskClasses(){
 const next=new Set(),pending=groupByLine(session.items,i=>i.action==='pending'&&i.source!=='warning')
 for(const r of session.ranges){
   const btn=pending.get(r.line)?.some(i=>overlap(i,r))&&lineButtons.get(r.line)?.get(rangeKey(r))
   if(btn)next.add(btn)
 }
 for(const b of riskButtons)if(!next.has(b))b.classList.remove('risk')
 for(const b of next)if(!riskButtons.has(b))b.classList.add('risk')
 riskButtons=next
}
function buildPreview(){
 const box=el('preview')
 box.replaceChildren();clearPreviewMaps()
 if(!session.doc.lines.length){box.textContent=t('noText');return}
 const byLine=groupByLine(session.ranges),frag=document.createDocumentFragment()
 for(let line=0;line<session.doc.lines.length;line++)frag.append(buildLineNode(line,byLine.get(line)||[]))
 box.append(frag);syncRiskClasses()
}
function syncPreview(affectedLines){
 const box=el('preview'),lines=affectedLines?[...new Set(affectedLines)]:[...lineButtons.keys()]
 if(lines.length){
   const lineSet=new Set(lines),byLine=groupByLine(session.ranges,r=>lineSet.has(r.line))
   for(const line of lines){
     const btns=lineButtons.get(line),div=box.children[line]
     if(!btns||!div)continue
     const ranges=byLine.get(line)||[]
     if(ranges.length===btns.size&&ranges.every(r=>btns.has(rangeKey(r)))){
       for(const r of ranges){
         const b=btns.get(rangeKey(r))
         if(b&&b.dataset.reading!==(r.reading??''))renderRangeButton(b,r)
       }
     }else{
       // 行内の範囲構造が変わったときだけ、古いボタン参照を片付けてその 1 行を再構築する。
       for(const b of btns.values()){riskButtons.delete(b);pressedButtons.delete(b)}
       div.replaceWith(buildLineNode(line,ranges))
     }
   }
 }
 syncRiskClasses()
}
function previewButtons(item){
 const btns=item&&item.source!=='warning'&&lineButtons.get(item.line)
 const buttons=[]
 if(!btns)return buttons
 for(const r of session.ranges){
   if(r.line!==item.line||!overlap(item,r))continue
   const b=btns.get(rangeKey(r))
   if(b)buttons.push(b)
 }
 return buttons
}
function highlight(item){
 for(const b of pressedButtons)b.setAttribute('aria-pressed','false')
 pressedButtons.clear()
 const buttons=previewButtons(item)
 for(const b of buttons){b.setAttribute('aria-pressed','true');pressedButtons.add(b)}
 const first=buttons[0]
 if(!first)return
 // ページ全体や入力欄を動かさず、プレビュー内だけで対象を表示する。
 const box=el('preview'),panel=box.getBoundingClientRect(),rect=first.getBoundingClientRect()
 if(rect.top<panel.top||rect.bottom>panel.bottom)box.scrollTop+=rect.top-panel.top+(rect.height-panel.height)/2
}

const warnings=doc=>[doc.skipped&&format('skipped',{n:doc.skipped}),doc.lines.some(l=>l.locked&&!l.owned)&&t('locked')].filter(Boolean).join(' ')
function info(){
 const n=session.remaining
 set('warnings',warnings(session.doc))
 set('count',t('count')+' '+n+' / '+session.items.length)
 show('batch',session.batchable.length>0);set('batch',t('batch')+' ('+session.batchable.length+')')
 show('acceptRemaining',n>0);set('acceptRemaining',t('acceptRemaining')+' ('+n+')')
 const list=el('queue')
 list.replaceChildren()
 for(const [index,i] of session.items.entries()){
   if(i.action!=='pending')continue
   const label=i.source==='warning'?t('warning'):i.row[2]+' · '+readingLabel(i.before)+(i.source==='ai'?' → '+proposalLabel(i):'')
   const option=new Option((index+1)+'. '+label,String(index))
   if(i.source!=='warning')option.lang='ja'
   list.add(option)
 }
 show('skipPreview',n>0);show('queue',n>1);show('pending',n>1||n===1&&!selected?.row)
 show('aiDetails',session.job.spans.length>0)
 show('pendingWarning',n>0)
 if(n>0)set('pendingWarningText',format('pendingWarning',{n}))
}
let rangeAnchor=null,saveChoice=null
const enteredReading=()=>hiragana(composeKana(value('reading').trim()))
function readingPair(){
 if(!selected||selected.source==='warning')return
 const reading=enteredReading()
 const before=selected.before??selected.reading
 const off=!reading||reading===before||selected.source==='ai'&&reading===selected.row[3]
 el('rememberReading').disabled=off||isBusy
 if(off)el('rememberReading').checked=false
 set('readingPair',el('rememberReading').checked?(selected.row?.[2]??selected.word)+' → '+reading:'')
}
function nameTools(){
 const visible=selected&&selected.source!=='warning'&&session&&current(session)
 show('nameTools',!!visible)
 if(!visible)return
 for(const [id,direction] of [['extendLeft',-1],['extendRight',1]]){
   const next=extendRange(session,selected,direction)
   show(id,!!next)
   if(next)set(id,t(id)+' · '+next.word)
   click(id,()=>{
     if(!next||!current(session))return
     inspect({...next,expanded:true})
     el('reading').focus()
   })
 }
 show('restoreRange',!!selected.expanded)
 readingPair()
 if(saveChoice)set('saveQuestion',saveChoice.message())
}
function closeChoice(){
 saveChoice=null
 show('saveChoice',false)
}
click('restoreRange',()=>{inspect(rangeAnchor);el('reading').focus()})
click('onlyHere',()=>saveChoice?.run(null))
click('saveBoth',()=>saveChoice?.run(saveChoice.next))
click('cancelSave',()=>{closeChoice();el('reading').focus()})
el('reading').oninput=el('rememberReading').onchange=()=>{closeChoice();readingPair()}
function inspect(item,preserve=false){
 if(item!==selected&&confirmState?.kind==='dirty')closeConfirms()
 if(!preserve){
   closeChoice()
   el('rememberReading').checked=false
   if(!item?.expanded)rangeAnchor=item
 }
 selected=item||null
 const idx=item?session.items.indexOf(item):-1
 el('queue').value=idx>=0?String(idx):''
 show('inspector',!!item);show('resolved',!item);highlight(item)
 show('pending',!!session&&(session.remaining>1||session.remaining===1&&!session.items.includes(item)))
 if(!item)return
 const warning=item.source==='warning',isAi=item.source==='ai'
 show('guardBadge',isAi&&!!item.flag)
 const chars=Array.from(session.doc.text[item.line]),context=el('context')
 context.replaceChildren()
 if(warning)context.textContent=chars.slice(0,100).join('')
 else context.append(item.left??chars.slice(Math.max(0,item.start-26),item.start).join(''),tag('mark',item.row?.[2]??item.word),item.right??chars.slice(item.end,item.end+26).join(''))
 // item.reasons の各値（'unknown'・'number'・'context'・'omission'）は messages のキーと 1 対 1 で対応する。
 const reasons=(item.reasons||[]).map(t)
 if(isAi)reasons.unshift(t('aiLabel'))
 if(item.merged){
   const names=[...new Set((item.originals||[]).filter(o=>o.action==='pending').map(o=>o.row[2]))]
   reasons.push(t('merged'))
   if(names.length)reasons.push(names.join('、'))
 }
 set('kind',warning?t('warning'):reasons.join(' · ')||t('current'))
 set('keep',t(item.merged?'split':'keep'))
 const proposal=isAi?proposalLabel(item):'',current=readingLabel(item.before??item.reading)
 set('suggestion',isAi?current+' → '+proposal:warning?'':format('beforeReading',{reading:current}))
 // 矢印を読み上げない環境でも、元の読みと提案を区別できるようにする。
 const detail=[format('beforeReading',{reading:current})]
 if(isAi)detail.push(format('proposedReading',{reading:proposal}))
 set('readingInfo',warning?'':detail.join(' '))
 if(!preserve){
   el('reading').value=item.expanded?'':isAi&&item.row[3]!=='?'?item.row[3]:(item.reading||(item.before&&kana.test(item.before)?item.before:''))
   prefilled=hiragana(value('reading').trim())
 }
 // AI 以外の確認項目では「そのまま」を出さず、入力欄を変えずに確定すると現在の読みを保つ。
 show('fields',!warning);show('ack',warning);show('save',!warning);show('omit',!warning);show('keep',!!item.row&&(isAi||!!item.merged))
 const showUse=isAi&&item.row[3]!=='?'
 show('use',showUse);el('save').classList.toggle('primary',!showUse)
 nameTools()
}

function destination(){
 if(!original)return
 const notation=original.mode==='notation'
 set('outputTitle',t('outputTitle'))
 set('resultLabel',t(notation?'outputNotation':'outputHtml'))
 set('destination',t(notation?'destNotation':'destHtml'))
}
function syncResult(output){
 resultRevision++
 resultText=output
 resultDirty=false
 hasUnexportedChanges=true
 show('dirtyBanner',false)
 el('result').value=output
 show('editScope',false)
}
function resetView(doc,nextSession,output){
 closeConfirms()
 original=doc;session=nextSession;selected=null
 refreshDictionary()
 resetAI()
 el('skippedDetails').open=false
 omittedLines(doc.omissions)
 show('reviewSection',!!nextSession)
 show('resultSection')
 syncResult(output)
 destination()
 status()
}
function openReview(next){
 busy(false)
 resetView(next.doc,next,next.output())
 buildPreview();info()
 inspect(session.items.find(i=>i.action==='pending'))
 el('reviewTitle').focus()
 if(el('reviewTitle').getBoundingClientRect().top>innerHeight/2)el('reviewTitle').scrollIntoView({block:'start'})
}
function applyRemove(doc,output){
 resetView(doc,null,output)
 inspect(null)
 clearPreviewMaps();el('preview').replaceChildren()
 show('pendingWarning',false)
 el('result').focus()
}
function begin(action){
 if(action==='remove'&&confirmState?.kind==='remove'){closeConfirms(true);return}
 const raw=sourceText()
 if(!raw.trim())return status('empty',null,true)
 sourceTicket++;status()
 try{
   const doc=parseSource(raw,value('mode'))
   if(action==='remove'){
     const output=removeGenerated(doc)
     if(output===doc.raw){if(!session||doc.omissions.length)omittedLines(doc.omissions);return status('noAuto',null,true)}
     openConfirm('remove',session||resultDirty?'confirmRemoveSession':'confirmRemove',()=>applyRemove(doc,output),el('remove'))
     return
   }
   const start=()=>analyze(doc,++ticket,analysis=>openReview(new Session(doc,analysis)))
   if(session||resultDirty)openConfirm('replace',['replace','replaceInfo'],start,el('add'))
   else start()
 }catch(e){status(e.message==='size'?'size':'badSource',null,true)}
}
click('add',()=>begin('add'))
click('remove',()=>begin('remove'))

const focusDecision=()=>{el(selected?(selected.source==='warning'?'ack':'reading'):'copy').focus()}
function afterDecision(mutatesOutput,affectedLines=[],preparedOutput=null){
 if(mutatesOutput)syncResult(preparedOutput??session.output());else{hasUnexportedChanges=true;resultRevision++}
 refreshDictionary()
 if(aiState.transfer&&aiState.identity!==session.snapshot().identity){resetAI();status('changed')}else status()
 syncPreview(affectedLines);info()
 inspect(session.items.find(i=>i.action==='pending'))
 if(el('aiDetails').open&&!aiState.transfer&&!aiState.applying&&!hasPendingAi())prepare(true,Boolean(aiState.report?.skipped.length))
 focusDecision()
}
el('queue').onchange=()=>inspect(session.items[Number(value('queue'))])
click('skipPreview',()=>{
 const first=session.items.find(i=>i.action==='pending')
 inspect(first,selected===first)
 if(!el('queue').hidden)el('queue').focus();else focusDecision()
})
click('pending',()=>{
 const pending=session?.items.filter(i=>i.action==='pending')||[]
 if(!pending.length)return
 inspect(pending[(pending.indexOf(selected)+1)%pending.length]);focusDecision()
})
el('reading').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();el('save').click()}}
for(const id of ['save','use','ack','keep','omit'])click(id,()=>{
 if(!session||!selected)return
 const item=selected
 const reading=id==='save'?enteredReading():null
 const action=id==='save'&&item.row&&item.source!=='ai'&&!item.merged&&reading===prefilled?'keep':id
 const mutates=action==='save'||action==='use'||action==='omit'
 const previous=dictionary.list,revision=session.revision,article=session,result=resultRevision
 const remember=action==='save'&&el('rememberReading').checked
 const word=item.row?.[2]??item.word
 const execute=next=>{
   if(session!==article||session.revision!==revision||selected!==item||resultRevision!==result||
      id==='save'&&reading!==enteredReading()||
      (remember||item.expanded)&&(!current(article)||dictionary.list!==previous||remember&&!el('rememberReading').checked)){
     return status('dictError_stale',null,true)
   }
   try{
     if(item.row||item.source==='warning')session.choose(item,action==='save'?'custom:'+reading:action)
     else session.edit(item,action==='omit'?null:reading)
     if(next)dictionary.commit(next)
     afterDecision(mutates,mutates?[item.line]:[])
     if(next)status('registered',{word})
   }catch{status('invalid',null,true)}
 }
 const run=next=>{
   closeChoice()
   if(mutates&&resultDirty){
     if(action==='save'&&(!reading||!kana.test(reading)))return status('invalid',null,true)
     openConfirm('dirty','dirtyConfirm',()=>execute(next),el(id))
   }else execute(next)
 }
 if(!remember)return run(null)
 let next,message
 try{
   next=addEntries(previous,[[word,reading]],true)
   if(!previous.has(word)||next===previous)return run(next)
   message=()=>format('dictConflict',{word,old:previous.get(word),next:reading})
 }catch(e){message=()=>t('dictError_'+e.reason)}
 saveChoice={message,run,next}
 set('saveQuestion',message())
 show('saveBoth',!!next)
 show('saveChoice')
 el('onlyHere').focus()
})
const acceptAllRemaining=()=>{if(!session?.remaining)return;session.acceptRemaining();afterDecision(false,[])}
click('acceptRemaining',acceptAllRemaining)
click('acceptRemainingResult',acceptAllRemaining)
click('batch',()=>{
 if(!session?.batchable.length)return
 const runBatch=()=>{const lines=session.batchable.map(i=>i.line);session.batch();afterDecision(true,lines)}
 if(resultDirty)openConfirm('dirty','dirtyConfirm',runBatch,el('batch'));else runBatch()
})

async function prepare(silent=false,keepReport=false){
 if(!session||!session.job.spans.length||aiState.applying)return
 if(hasPendingAi()){syncAiButtons();if(!silent)status('outstanding',null,true);return}
 const epoch=aiState.epoch,seq=++aiState.seq,snap=session.snapshot()
 aiState.preparing=true;syncAiButtons()
 try{
   const next=await request(session,language)
   if(epoch!==aiState.epoch||seq!==aiState.seq||aiState.applying||!session||hasPendingAi()||snap.identity!==session.snapshot().identity)return
   aiState.transfer=next;aiState.identity=snap.identity
   el('request').value=next.text
   if(!keepReport){aiState.report=null;renderAiReport()}
   syncAiButtons();if(!silent)status()
 }catch{
   if(epoch!==aiState.epoch||seq!==aiState.seq||aiState.applying)return
   syncAiButtons();if(!silent)status('marker',null,true)
 }finally{
   if(epoch===aiState.epoch&&seq===aiState.seq)aiState.preparing=false
 }
}
el('aiDetails').ontoggle=()=>{if(!isBusy&&el('aiDetails').open&&session&&!aiState.transfer&&!aiState.preparing&&!aiState.applying)prepare()}
click('copyPrompt',()=>{if(aiState.transfer)copy('request',aiState.transfer.text)})
click('download',()=>{if(aiState.transfer)download(aiState.transfer.text,aiState.transfer.name)})
click('openReply',()=>el('replyFile').click())
el('replyFile').onchange=async()=>{
 const epoch=aiState.epoch,file=el('replyFile').files[0]
 el('replyFile').value=''
 if(!file)return
 try{
   const raw=await sourceFile(file,2000000)
   if(epoch===aiState.epoch)el('response').value=raw
 }catch(e){if(epoch===aiState.epoch)status(e.message==='size'?'size':'badReply',null,true)}
}
click('apply',async()=>{
 if(aiState.applying||isBusy||!session)return
 aiState.applying=true;aiState.seq++;aiState.preparing=false;el('apply').disabled=true;el('openReply').disabled=true
 const epoch=aiState.epoch
 let ok=false
 try{
   const report=await acceptReply(session,value('response'))
   if(epoch!==aiState.epoch)return
   ok=true
   aiState.transfer=aiState.identity=null
   el('request').value='';el('response').value=''
   syncAiButtons()
   aiState.report=report;renderAiReport()
   el('aiDetails').open=report.skipped.length>0
   hasUnexportedChanges=true
   resultRevision++
   refreshDictionary()
   if(report.skipped.length>0)status('aiAppliedSkipped',{applied:report.appliedCount,skipped:report.skipped.length})
   else if(report.appliedCount>0)status('aiApplied',{applied:report.appliedCount})
   else status('aiNoChanges')
   syncRiskClasses();info()
   inspect(session.items.find(i=>i.action==='pending'))
   el(report.skipped.length>0?'aiSkippedReport':'reviewTitle').focus()
 }catch(e){
   if(epoch!==aiState.epoch)return
   status(e.reason==='pending'?'outstanding':e.reason==='size'||e.message==='size'?'size':'badReply',null,true)
 }finally{
   if(epoch===aiState.epoch){
     aiState.applying=false
     if(!isBusy){
       el('apply').disabled=false
       el('openReply').disabled=false
       if(ok&&el('aiDetails').open&&!hasPendingAi())prepare(true,true)
     }
   }
 }
})

const current=s=>s===session&&s.doc.raw===sourceText()&&s.doc.mode===value('mode')
function refreshDictionary(){
 dictionaryReview.refresh(session)
 dictionary.manualEdits(session&&current(session)?session:null,resultDirty)
}
const dictionary=setupDictionary({
 el,tag,t,format,copy,download,current,
 changed(replaced){
   closeChoice()
   if(replaced){
     // 辞書を替えたら、入力中の読みは残し、旧辞書への登録の同意だけを取り消す。
     const target=confirmState?.returnFocus
     if(target===el('matchApply')||target===el('save')&&el('rememberReading').checked)closeConfirms()
     el('rememberReading').checked=false
     set('readingPair','')
   }
   refreshDictionary()
 }
})
const dictionaryReview=setupDictionaryReview({
 el,tag,t,format,dictionary,current,status,
 reveal(place){
   const buttons=previewButtons(place),first=buttons[0]
   if(!first)return
   first.focus()
   for(const b of buttons)b.classList.add('located')
   first.addEventListener('blur',()=>{
     for(const b of buttons)b.classList.remove('located')
   },{once:true})
 },
 confirm(run){
   if(!resultDirty)return run()
   const revision=resultRevision,source=sourceTicket
   openConfirm('dirty','dirtyConfirm',()=>{
     if(revision!==resultRevision||source!==sourceTicket)return status('dictError_stale',null,true)
     run()
   },el('matchApply'))
 },
 done({output,lines}){
   if(output!==null)afterDecision(true,lines,output)
   else{
     refreshDictionary()
     info()
     focusDecision()
   }
 }
})
el('result').oninput=()=>{
 resultRevision++
 resultDirty=true
 hasUnexportedChanges=true
 show('dirtyBanner')
 show('editScope')
}
click('saveOriginal',()=>{if(original)download(original.raw,'original.txt')})
click('saveResult',()=>{download(currentExportText(),'furigana.txt');hasUnexportedChanges=false})
click('copy',async()=>{
 const revision=resultRevision
 if(await copy('result',currentExportText())&&revision===resultRevision)hasUnexportedChanges=false
})
el('snippet').value='<script>\n'+el('footerScript').textContent+'\n<'+'/script>'
el('creditsText').textContent=el('notice').textContent
click('copySnippet',()=>copy('snippet'))
window.addEventListener('beforeunload',e=>{if(!hasUnexportedChanges&&!dictionary.dirty)return;e.preventDefault();e.returnValue=''})

function localize(lang){
 language=lang
 document.documentElement.lang=lang
 for(const key of ['ja','en'])el(key).setAttribute('aria-pressed',String(key===lang))
 for(const node of document.querySelectorAll('[data-t]'))node.textContent=t(node.dataset.t)
 for(const node of document.querySelectorAll('[data-ph]'))node.placeholder=t(node.dataset.ph)
 for(const node of document.querySelectorAll('[data-label]'))node.setAttribute('aria-label',t(node.dataset.label))
 set('progress',t(progress));sourceInfo();renderConfirmText()
 dictionary.render()
 dictionaryReview.render()
 statusSeq++
 set('status',statusState.key?format(statusState.key,statusState.args):'')
 el('status').classList.toggle('error',statusState.error&&!!statusState.key)
 if(currentOmissions.length)omittedLines(currentOmissions)
 if(session){
   info();inspect(selected,true)
   if(!session.doc.lines.length)el('preview').textContent=t('noText')
   renderAiReport()
   if(!aiState.applying&&(aiState.transfer||el('aiDetails').open))prepare(true,Boolean(aiState.report?.skipped.length))
 }
 if(original)destination()
}
for(const lang of ['en','ja'])click(lang,()=>localize(lang))
// ブラウザーの第一言語が日本語なら日本語、それ以外は英語で開く。
localize(/^ja\b/i.test(navigator.languages?.[0]||navigator.language||'ja')?'ja':'en')
