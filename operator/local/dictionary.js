import {addEntries,dictionaryText,entry,parseDictionary,readDictionary} from '../../src/local/dictionary.js'

export function setupDictionary({el,tag,t,format,copy,download,changed,current}){
 let list=new Map(),filename='',origin='dictLocal',dirty=false,ticket=0
 let pending=null,notice=null,shown=12
 const selected=new Map()
 const label=(name,n)=>format(n===1?'dictOne':'dictCount',{name,n})
 const active=()=>label(filename||t(origin),list.size)
 const feedback=()=>{
   const box=el('dictFeedback')
   const issues=notice?.error?.issues||[]
   el('dictMore').hidden=issues.length<=shown
   box.classList.toggle('error-banner',!!notice?.error)
   if(!notice){box.textContent='';return}
   const {error,key,args}=notice
   if(!error){box.textContent=format(key,args);return}
   const rows=issues.slice(0,shown).map(i=>format('dictIssue',{n:i.line,reason:format('dictError_'+i.reason,i)}))
   if(!rows.length)rows.push(t('dictError_'+(error.reason||'stale')))
   box.textContent=[...rows,t('dictIntact')].join('\n')
 }
 function notify(key,args=null,error=null){
   notice={key,args,error}
   shown=12
   feedback()
 }
 function render(){
   el('dictSource').textContent=list.size?active():''
   el('dictTools').hidden=!list.size
   el('dictChanged').hidden=el('dictReminder').hidden=!dirty
   el('dictConfirm').hidden=!pending
   if(pending){
     el('dictConfirmText').textContent=pending.message()+(pending.loss&&dirty?' '+t('dictFirstCopy'):'')
     el('dictYes').textContent=t(pending.action)
   }
   feedback()
 }
 function cancel(){
   ticket++
   pending=null
   el('dictConfirm').hidden=true
 }
 function confirm(message,action,run,focus,loss=false){
   pending={message,action,run,focus,loss}
   notice=null
   render()
   el('dictNo').focus()
 }
 el('dictNo').onclick=()=>{
   const target=pending?.focus
   cancel()
   target?.focus()
 }
 el('dictYes').onclick=()=>{
   const action=pending?.run
   cancel()
   action?.()
 }
 function commit(next,imported=null){
   cancel()
   if(next===list){notify('dictUnchanged');return}
   const old=el('dictEntries').value
   list=next
   const replaced=!!imported||!list.size
   if(replaced){
     selected.clear()
     filename=imported?.filename||''
     origin=imported?'dictPasted':'dictLocal'
     el('dictPaste').value=''
     el('dictPasteBox').hidden=true
     el('dictPasteToggle').setAttribute('aria-expanded','false')
     el('dictWord').value=el('dictReading').value=''
   }
   dirty=!!list.size&&!imported
   const select=el('dictEntries')
   const options=document.createDocumentFragment()
   for(const [word,reading] of list)options.append(new Option(word+' · '+reading,word))
   select.replaceChildren(options)
   if(list.has(old))select.value=old
   el('dictText').value=dictionaryText(list)
   notify(!list.size?'dictDetached':imported?'dictActive':'dictUpdated',{n:list.size})
   render()
   changed(replaced)
 }
 function offer(next,name,target){
   const accept=()=>{
     commit(next,{filename:name})
     el('dictSummary').focus()
   }
   if(!list.size)return accept()
   confirm(()=>format('dictReplace',{old:active(),next:label(name||t('dictPasted'),next.size)}),'proceed',accept,target,true)
 }
 function detach(target){
   cancel()
   confirm(()=>format('dictClear',{old:active()}),'dictDetach',()=>{
     commit(new Map())
     el('dictSummary').focus()
   },target,true)
 }
 el('dictDetach').onclick=()=>detach(el('dictDetach'))
 el('dictDelete').onclick=()=>{
   const word=el('dictEntries').value
   if(list.size===1)return detach(el('dictDelete'))
   cancel()
   confirm(()=>format('dictRemove',{word}),'dictDelete',()=>{
     const next=new Map(list)
     next.delete(word)
     commit(next)
     el('dictEntries').focus()
   },el('dictDelete'))
 }
 el('dictEdit').onclick=()=>{
   cancel()
   const word=el('dictEntries').value
   el('dictWord').value=word
   el('dictReading').value=list.get(word)
   el('dictReading').select()
 }
 el('dictAdd').onclick=()=>{
   cancel()
   try{
     const [word,reading]=entry(el('dictWord').value,el('dictReading').value)
     const next=addEntries(list,[[word,reading]],true)
     const accept=()=>{
       commit(next)
       el('dictEntries').value=word
       el('dictWord').value=el('dictReading').value=''
       el('dictWord').focus()
     }
     if(list.has(word)&&list.get(word)!==reading){
       confirm(()=>format('dictConflict',{word,old:list.get(word),next:reading}),'dictEdit',accept,el('dictReading'))
     }else accept()
   }catch(e){notify('',null,e)}
 }
 for(const id of ['dictWord','dictReading','dictPaste','dictEntries'])el(id).oninput=cancel
 el('dictReading').onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();el('dictAdd').click()}
 }
 el('dictOpen').onclick=()=>{cancel();el('dictFile').click()}
 el('dictFile').onchange=async()=>{
   const file=el('dictFile').files[0]
   el('dictFile').value=''
   if(!file)return
   cancel()
   const id=ticket
   try{
     const next=await readDictionary(file)
     if(id===ticket)offer(next,file.name,el('dictOpen'))
   }catch(e){if(id===ticket)notify('',null,e)}
 }
 el('dictPasteToggle').onclick=()=>{
   cancel()
   const box=el('dictPasteBox')
   box.hidden=!box.hidden
   el('dictPasteToggle').setAttribute('aria-expanded',String(!box.hidden))
   if(!box.hidden)el('dictPaste').focus()
 }
 el('dictImport').onclick=()=>{
   cancel()
   try{offer(parseDictionary(el('dictPaste').value),'',el('dictPaste'))}
   catch(e){notify('',null,e)}
 }
 el('dictMore').onclick=()=>{shown+=12;feedback()}
 el('dictJump').onclick=()=>{
   el('dictionary').open=true
   el('downloadDict').focus()
 }
 el('downloadDict').onclick=()=>{
   try{
     download(dictionaryText(list),'furigana-dictionary.txt')
     dirty=false
     notify('dictDownloaded')
     render()
   }catch{notify('',null,{reason:'download'})}
 }
 el('copyDict').onclick=async()=>{
   const current=list
   const ok=await copy('dictText',dictionaryText(current))
   if(current!==list)return
   if(ok)dirty=false
   notify(ok?'dictCopied':'clipboard')
   render()
 }
 let activeSession=null
 function manualEdits(session,resultDirty){
   if(session!==activeSession)selected.clear()
   activeSession=session
   const edits=session?.manualEdits(list)||[]
   const box=el('editChoices')
   const lines=new Map(),inputs=new Map()
   box.replaceChildren()
   el('manualList').hidden=el('editListJump').hidden=!edits.length
   el('editScope').hidden=!resultDirty
   if(!edits.length)el('manualList').open=false
   const live=new Set(edits)
   for(const [word,r] of selected)if(!live.has(r))selected.delete(word)
   for(const r of edits){
     const {word,reading,line,start,end}=r
     if(!lines.has(line))lines.set(line,Array.from(session.doc.text[line]))
     const chars=lines.get(line)
     const label=tag('label','','check-row'),input=tag('input')
     input.type='checkbox'
     input.checked=selected.get(word)===r
     inputs.set(r,input)
     input.onchange=()=>{
       cancel()
       const old=selected.get(word)
       if(old&&old!==r)inputs.get(old).checked=false
       if(input.checked)selected.set(word,r)
       else selected.delete(word)
       el('addChosen').disabled=!selected.size
     }
     const pair=tag('span',word+' → '+reading),context=tag('span','','hint')
     pair.lang='ja'
     context.append(chars.slice(Math.max(start-18,0),start).join(''),tag('mark',word),chars.slice(end,end+18).join(''))
     pair.append(context)
     if(list.has(word)){
       const saved=tag('span',format('editExisting',{reading:list.get(word)}),'caution')
       saved.lang=document.documentElement.lang
       pair.append(saved)
     }
     label.append(input,pair)
     box.append(label)
   }
   el('addChosen').disabled=!selected.size
 }
 el('editListJump').onclick=()=>{
   el('dictionary').open=el('manualList').open=true
   el('editChoices').querySelector('input')?.focus()
 }
 el('editReturn').onclick=()=>el('copy').focus()
 el('addChosen').onclick=()=>{
   cancel()
   const session=activeSession,revision=session?.revision,chosen=[...selected.values()]
   if(!session||!current(session)||!chosen.length)return
   try{
     const pairs=chosen.map(r=>[r.word,r.reading])
     const next=addEntries(list,pairs,true)
     const conflicts=chosen.filter(r=>list.has(r.word))
     const accept=()=>{
       const live=new Set(session.manualEdits(list))
       if(!current(session)||session.revision!==revision||chosen.some(r=>!live.has(r))){
         notify('',null,{reason:'stale'})
         return
       }
       selected.clear()
       commit(next)
       el('downloadDict').focus()
     }
     if(conflicts.length){
       const message=()=>conflicts.map(r=>format('dictConflict',{word:r.word,old:list.get(r.word),next:r.reading})).join(' ')
       confirm(message,'dictEdit',accept,el('addChosen'))
     }else accept()
   }catch(e){notify('',null,e)}
 }
 return {get list(){return list},get dirty(){return dirty},commit,render,manualEdits}
}
