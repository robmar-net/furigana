import {composeKana,han} from '../offsets.js'
import {review} from '../review.js'
import {requireValid as check} from '../validation.js'
import {applyEdits,checkEdit} from './source.js'
import {entry} from './dictionary.js'
import {dictionaryMatches} from './dictionary-matches.js'

const overlap=(a,b)=>a.line===b.line&&a.start<b.end&&a.end>b.start
const inside=(a,b)=>a.line===b.line&&a.start>=b.start&&a.end<=b.end
const sort=(a,b)=>a.line-b.line||a.start-b.start
const bare=r=>r.reading==='?'||r.reading==='-'?null:r.reading
const key=r=>r.line+':'+r.start+':'+r.end
const render=(doc,ranges)=>applyEdits(doc,ranges.filter(r=>r.edited||(!r.owned&&r.reading!==null)))

// 互いに重ならない位置順の区間から、対象に触れる先頭を求める。
function firstOverlap(sorted,r){
 let lo=0,hi=sorted.length
 while(lo<hi){
   const mid=(lo+hi)>>>1,x=sorted[mid]
   if(x.line<r.line||x.line===r.line&&x.end<=r.start)lo=mid+1
   else hi=mid
 }
 return lo
}

function originalReading(job,next){
 let at=next.start,before=''
 const chars=Array.from(next.word)
 const gap=end=>composeKana(chars.slice(at-next.start,end-next.start).join(''))
 for(let i=firstOverlap(job.spans,next);i<job.spans.length&&overlap(job.spans[i],next);i++){
   const r=job.spans[i]
   before+=gap(r.start)+(r.reading==='-'?r.word:r.reading)
   at=r.end
 }
 return before+gap(next.end)
}

export class Session{
 #offsets=new Map()
 #exceptions=new Map()
 revision=0
 constructor(doc,analysis){
   this.doc=doc
   this.job={...analysis,text:doc.text,locked:doc.locked}
   this.items=review(this.job,[]).items
   const guarded=new Uint8Array(analysis.spans.length)
   for(const [first,last] of analysis.guards||[])guarded.fill(1,first-1,last)
   this.ranges=analysis.spans.map((r,i)=>({...r,reading:bare(r),digits:r.reading==='-',guarded:Boolean(guarded[i])}))
   doc.lines.forEach((l,line)=>{
     if(l.owned)this.ranges.push({line,word:l.text,start:0,end:Array.from(l.text).length,reading:l.reading,owned:true})
   })
   this.ranges.sort(sort)
 }
 get remaining(){return this.items.filter(x=>x.action==='pending').length}
 get batchable(){
   return this.items.filter(i=>i.action==='pending'&&i.source==='ai'&&i.row[3]!=='?'&&!i.flag&&!i.prior&&!i.merged&&!this.#excepted(i))
 }
 #excepted(item){
   for(const r of this.#exceptions.values())if(overlap(r,item))return true
   return false
 }
 manualEdits(list){
   const pairs=new Map()
   for(const r of this.ranges){
     if(!r.manual||list.get(r.word)===r.reading)continue
     try{entry(r.word,r.reading)}catch{continue}
     const id=r.word+' '+r.reading
     if(!pairs.has(id))pairs.set(id,r)
   }
   return [...pairs.values()]
 }
 dictionaryView(list){
   const groups=dictionaryMatches(this,list)
   for(const group of groups){
     for(const p of group.places)p.exception=this.#exceptions.has(key(p))
   }
   return {session:this,revision:this.revision,list,groups}
 }
 applyDictionary(view,list,group,selected){
   check(view.session===this&&view.revision===this.revision&&view.list===list&&view.groups.includes(group),'stale')
   const live=dictionaryMatches(this,list).find(g=>g.word===group.word)
   check(live&&live.reading===group.reading&&live.places.length===group.places.length,'stale')
   entry(live.word,live.reading)
   const changes=[],exceptions=new Map(this.#exceptions)
   for(const [i,p] of live.places.entries()){
     const old=group.places[i]
     check(key(old)===key(p)&&old.word===p.word&&old.before===p.before&&old.risk===p.risk&&old.other===p.other,'stale')
     const {line,start,end,word}=p
     if(selected.has(old)){
       check(!changes.length||!overlap(changes.at(-1),p),'overlap')
       changes.push({line,start,end,word,reading:live.reading,initial:p.before,edited:true})
       exceptions.delete(key(p))
     }else exceptions.set(key(p),{line,start,end})
   }
   check(selected.size===changes.length,'stale')
   // 全箇所と出力を検証し終えるまで、現在の範囲、確認項目、例外は書き換えない。
   let output=null
   if(changes.length){
     let at=0
     const ranges=[]
     for(const r of this.ranges){
       while(at<changes.length&&sort(changes[at],r)<=0)ranges.push(changes[at++])
       if(!at||!overlap(changes[at-1],r))ranges.push(r)
     }
     check(at===changes.length,'stale')
     const items=this.#afterChanges(changes)
     output=render(this.doc,ranges)
     this.ranges=ranges
     this.items=items
   }
   this.#exceptions=exceptions
   this.revision++
   return {output,lines:[...new Set(changes.map(r=>r.line))],count:changes.length,kept:live.places.length-changes.length}
 }
 #afterChanges(changes){
   const remaining=item=>{
     if(item.source==='warning'||item.action!=='pending')return [item]
     let i=firstOverlap(changes,item)
     if(!changes[i]||!overlap(changes[i],item))return [item]
     if(item.source==='ai')return (item.originals||[]).flatMap(remaining)
     let parts=[item]
     for(;i<changes.length&&overlap(changes[i],item);i++){
       const next=changes[i]
       parts=parts.flatMap(p=>!overlap(p,next)?[p]:inside(p,next)?[]:this.#splitBaseline(p,next))
     }
     return parts
   }
   return this.items.flatMap(remaining)
 }
 // 確定済みの範囲も依頼に含め、手動省略は '-' として保護区間の番号を組み直す。
 currentJob(){
   const active=this.ranges.filter(r=>!r.owned)
   const spans=active.map(r=>({...r,reading:r.reading??(r.digits||r.edited?'-':'?')}))
   const guards=[]
   for(let i=0;i<active.length;i++){
     if(!active[i].guarded)continue
     const first=i+1
     while(i+1<active.length&&active[i+1].guarded)i++
     guards.push([first,i+1])
   }
   return {...this.job,spans,guards}
 }
 snapshot(){
   const job=this.currentJob()
   const spans=job.spans.map(({line,start,end,word,reading})=>[line,start,end,word,reading])
   const identity=JSON.stringify(['L1',this.doc.raw,this.doc.mode,job.text,job.locked,spans])
   return {job,identity}
 }
 proposals(job,rows){
   check(!this.items.some(i=>i.source==='ai'&&i.action==='pending'),'pending')
   const {items,skipped}=review(job,rows)
   const offered=items.filter(i=>i.source==='ai')
   for(const i of offered){
     const originals=this.items.filter(r=>r.source!=='warning'&&inside(r,i))
     const pendingOriginals=originals.filter(o=>o.action==='pending')
     const isMerged=pendingOriginals.length>0&&(
       pendingOriginals.length>1||
       (i.row[0]!==i.row[1]&&!inside(i,pendingOriginals[0]))
     )
     i.merged=isMerged
     if(isMerged){
       const reasons=pendingOriginals.flatMap(o=>o.reasons)
       i.reasons=[...new Set([...i.reasons,...reasons])]
       i.originals=originals
     }
     i.prior=this.ranges.some(r=>(r.edited||r.confirmed)&&overlap(i,r))||
       this.items.some(r=>r.action!=='pending'&&overlap(i,r))
   }
   const retained=this.items.filter(i=>i.source==='warning'||!offered.some(x=>inside(i,x)))
   this.items=[...offered,...retained]
   this.revision++
   return {appliedCount:offered.length,skipped}
 }
 #splitBaseline(item,next){
   const chars=Array.from(this.doc.text[item.line])
   const prev=this.doc.locked.includes(item.line-1)?Array.from(this.doc.text[item.line-1]).slice(-28).join(''):''
   const parts=[]
   for(const [a,b] of [[item.start,next.start],[next.end,item.end]]){
     if(b<=a)continue
     const partWord=chars.slice(a,b).join('')
     if(!han.test(partWord))continue
     let at=a,before=''
     for(const r of this.ranges){
       if(r.line<item.line||r.line===item.line&&r.end<=a)continue
       if(r.line>item.line||r.start>=b)break
       if(r.start>at)before+=composeKana(chars.slice(at,r.start).join(''))
       before+=r.reading??(r.digits?r.word:r.edited?'-':'?')
       at=r.end
     }
     if(at<b)before+=composeKana(chars.slice(at,b).join(''))
     parts.push({
       row:[item.row[0],item.row[1],partWord,'?'],source:'baseline',flag:true,reasons:[...item.reasons],
       before,line:item.line,start:a,end:b,tail:'',
       left:prev+chars.slice(Math.max(a-28,0),a).join(''),right:chars.slice(b,b+28).join(''),action:'pending'
     })
   }
   return parts
 }
 edit(range,reading,manual=true){
   const {line,start,end,word}=range
   const next={line,start,end,word,reading,edited:true}
   check(reading===null||typeof reading==='string','reading')
   checkEdit(this.doc,next,this.#offsets)
   const others=[]
   for(const old of this.ranges){
     if(!overlap(old,next))others.push(old)
     else if(old.edited&&old.reading===null&&!old.owned)continue
     else{
       check(inside(old,next),'overlap')
       if(old.owned)next.owned=true
     }
   }
   const hit=this.ranges[firstOverlap(this.ranges,next)]
   const current=hit&&key(hit)===key(next)?hit:null
   next.initial=current?('initial' in current?current.initial:current.reading):originalReading(this.job,next)
   next.manual=!!reading&&(current?.reading===reading?!!current.manual:manual&&reading!==next.initial)
   this.ranges=[...others,next].sort(sort)
   this.revision++
   // 結合案の一部を手で直したら、古い案を取り下げて元の確認項目に戻す。
   this.items=this.items.flatMap(i=>i.source==='ai'&&i.action==='pending'&&overlap(i,next)&&!inside(i,next)?i.originals||[]:[i])
   // 複数範囲の数字表現を部分編集したら、残る漢字部分だけを未決項目として引き継ぐ。
   this.items=this.items.flatMap(item=>{
     if(item.action!=='pending'||item.source!=='baseline'||!overlap(item,next)||inside(item,next))return [item]
     const parts=this.#splitBaseline(item,next)
     if(parts.length)return parts
     item.action=reading===null?'omit':'custom:'+reading
     return [item]
   })
   for(const item of this.items){
     if(item.action==='pending'&&inside(item,next))item.action=reading===null?'omit':'custom:'+reading
     else if(item.action==='pending'&&overlap(item,next))item.prior=true
   }
 }
 choose(item,action){
   check(this.items.includes(item)&&item.action==='pending','pending')
   if(item.source==='warning')check(action==='ack')
   else if(action==='keep'&&item.originals){
     this.items.splice(this.items.indexOf(item),1,...item.originals)
   }else if(action==='keep'){
     for(const r of this.ranges)if(overlap(item,r))r.confirmed=true
   }else{
     check(action==='omit'||action==='use'&&item.source==='ai'&&item.row[3]!=='?'||action.startsWith('custom:'))
     const reading=action.startsWith('custom:')?action.slice(7):action==='omit'?null:item.row[3]
     const tail=composeKana(item.tail||'')
     if(reading&&tail)check(reading.endsWith(tail)&&reading.length>tail.length,'ending')
     this.edit({...item,word:item.row[2]},reading,item.source!=='ai'||reading!==item.row[3])
     delete item.originals
   }
   item.action=action
   this.revision++
 }
 acceptRemaining(){
   let limit=this.items.length+this.ranges.length+64
   for(;;){
     const next=this.items.find(i=>i.action==='pending')
     if(!next)break
     check(--limit>=0,'loop')
     this.choose(next,next.source==='warning'?'ack':'keep')
   }
 }
 batch(){
   for(const i of this.batchable)this.choose(i,'use')
 }
 output(){
   return render(this.doc,this.ranges)
 }
}
