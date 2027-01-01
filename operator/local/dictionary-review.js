const pageSize=12
const key=p=>p.line+':'+p.start+':'+p.end
const overlaps=(a,b)=>a.line===b.line&&a.start<b.end&&a.end>b.start

export function setupDictionaryReview({el,tag,t,format,dictionary,current,confirm,done,reveal,status}){
 let view=null,group=null,page=0,epoch=0
 let blocked=''
 const active=()=>view&&view.groups.length>0&&current(view.session)
 function availability(){
   const visible=!!active()
   el('matches').hidden=el('jumpMatches').hidden=!visible
   el('matchStale').hidden=!view?.groups.length||visible
   const pending=visible?view.groups.reduce((n,g)=>n+(g.closed?0:g.places.length),0):0
   el('matchReminder').hidden=!pending
   el('matchReminder').textContent=pending?format('matchReminder',{n:pending}):''
 }
 function refresh(session){
   const old=view,previous=group
   epoch++
   view=session&&dictionary.list.size?session.dictionaryView(dictionary.list):null
   group=null
   page=0
   if(view){
     const existing=new Map()
     if(old?.session===session){
       for(const g of old.groups)existing.set(g.word,g)
     }
     for(const g of view.groups){
       const prior=existing.get(g.word)
       const previousPlaces=new Map()
       if(prior?.reading===g.reading)for(const p of prior.places)previousPlaces.set(key(p),p)
       g.chosen=new Set(g.places.filter(p=>{
         const prev=previousPlaces.get(key(p))
         if(prev&&prev.risk===p.risk&&prev.other===p.other)return prior.chosen.has(prev)
         return !p.risk&&!p.other&&!p.exception
       }))
       g.closed=g.places.every(p=>p.exception)&&prior?.closed!==false
     }
     group=view.groups.find(g=>!g.closed&&g.word===previous?.word)||view.groups.find(g=>!g.closed)||view.groups[0]
   }
   render()
 }
 function count(){
   el('matchNotice').hidden=!blocked
   el('matchNotice').textContent=blocked?format('matchBlocked',{word:blocked}):''
   const n=group.chosen.size
   el('matchApply').disabled=!n
   el('matchApply').textContent=format(n===1?'matchSingle':'matchApply',{n})
 }
 function choose(place,input){
   blocked=''
   if(input.checked&&place.other){
     for(const g of view.groups)for(const chosen of g.chosen){
       if(!overlaps(place,chosen))continue
       input.checked=false
       blocked=g.word
       count()
       status('matchBlocked',{word:g.word},true)
       return
     }
   }
   if(input.checked)group.chosen.add(place)
   else group.chosen.delete(place)
   epoch++
   count()
 }
 function showPage(){
   const start=page*pageSize,total=group.places.length
   const rows=el('matchRows')
   rows.replaceChildren()
   const lines=new Map()
   for(const [j,p] of group.places.slice(start,start+pageSize).entries()){
     if(!lines.has(p.line))lines.set(p.line,Array.from(view.session.doc.text[p.line]))
     const chars=lines.get(p.line)
     const row=tag('div','','match row'),label=tag('label'),input=tag('input')
     input.type='checkbox'
     input.checked=group.chosen.has(p)
     input.onchange=()=>choose(p,input)
     const info=tag('span'),sentence=tag('span',(start+j+1)+'. ','sentence')
     sentence.lang='ja'
     sentence.append(chars.slice(Math.max(0,p.start-26),p.start).join(''),tag('mark',p.word),chars.slice(p.end,p.end+26).join(''))
     const before=p.before==='?'?t('unknown'):p.before.includes('?')?t('partialReading'):p.before
     info.append(sentence,tag('span',format('matchBefore',{before,after:group.reading}),'hint'))
     const reasons=[p.exception&&t('matchPrior'),p.risk&&t(p.risk),p.other&&format('matchOverlap',{word:p.other})].filter(Boolean)
     if(reasons.length)info.append(tag('span',reasons.join(' · '),'caution'))
     const jump=tag('button',t('matchHere'),'link')
     jump.type='button'
     jump.setAttribute('aria-label',t('matchHere')+' '+sentence.textContent)
     jump.onclick=()=>reveal(p)
     label.append(input,info)
     row.append(label,jump)
     rows.append(row)
   }
   el('matchPages').hidden=total<=pageSize
   el('matchPage').textContent=(start+1)+'–'+Math.min(start+pageSize,total)+' / '+total
   el('matchPrev').disabled=page===0
   el('matchNext').disabled=start+pageSize>=total
   count()
 }
 function render(){
   availability()
   const select=el('matchGroup')
   select.replaceChildren()
   if(!group){
     el('matchRows').replaceChildren()
     el('matchHeading').textContent=''
     return
   }
   const places=view.groups.reduce((n,g)=>n+g.places.length,0)
   el('matchTotal').textContent=format('matchTotal',{words:view.groups.length,places})
   for(const g of view.groups)select.add(new Option(g.word+' · '+g.places.length,g.word))
   select.hidden=view.groups.length===1
   select.value=group.word
   el('matchHeading').textContent=group.word+' → '+group.reading
   el('matchReopen').hidden=!group.closed
   el('matchBody').hidden=group.closed
   showPage()
 }
 function move(step){
   page+=step
   showPage()
   el('matchRows').querySelector('input').focus()
 }
 el('matchPrev').onclick=()=>move(-1)
 el('matchNext').onclick=()=>move(1)
 el('matchGroup').onchange=()=>{
   blocked=''
   group=view.groups.find(g=>g.word===el('matchGroup').value)
   epoch++
   page=0
   render()
 }
 el('matchReopen').onclick=()=>{
   group.closed=false
   epoch++
   render()
   move(0)
 }
 el('jumpMatches').onclick=()=>el('matchTitle').focus()
 function submit(skip){
   blocked=''
   if(!active()||!group||group.closed||(!skip&&!group.chosen.size))return
   const id=epoch
   const apply=()=>{
     if(id!==epoch||!active())return status('dictError_stale',null,true)
     let result
     try{result=view.session.applyDictionary(view,dictionary.list,group,skip?new Set():group.chosen)}
     catch{refresh(view.session);status('dictError_stale',null,true);return}
     group.closed=true
     group.chosen.clear()
     done(result)
     if(group&&!group.closed)el('matchTitle').focus()
     status(skip?'matchSkipped':'matchDone',result)
   }
   if(skip)apply()
   else confirm(apply)
 }
 el('matchApply').onclick=()=>submit(false)
 el('matchSkip').onclick=()=>submit(true)
 return {refresh,render,availability}
}
