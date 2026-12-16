import {review} from '../review.js'
import {requireValid as check} from '../validation.js'
import {applyEdits} from './source.js'

const overlap=(a,b)=>a.line===b.line&&a.start<b.end&&a.end>b.start
const inside=(a,b)=>a.line===b.line&&a.start>=b.start&&a.end<=b.end
const sort=(a,b)=>a.line-b.line||a.start-b.start
const bare=r=>r.reading==='?'||r.reading==='-'?null:r.reading

function describe(item,ambiguities){
 if(!ambiguities.length)return
 item.ambiguities=ambiguities
 item.merged=ambiguities.length!==1||!inside(item,ambiguities[0])
 item.candidates=item.merged?[]:ambiguities[0].readings
}

export function target(item){
 return JSON.stringify([item.source,item.line,item.start,item.end,item.row,item.kind])
}

export class Session{
 constructor(doc,analysis,operation='add'){
   this.operation=operation
   this.history=[]
   this.doc=doc
   this.job={...analysis,text:doc.text,locked:doc.locked}
   const risks=new Map()
   this.ambiguities=[]
   for(const [entries,kind] of [[analysis.places,'place'],[analysis.common,'common']]){
     for(const {index,readings} of entries||[]){
       const reason=readings.length?kind:kind+'Lookup'
       risks.set(index,reason)
       this.ambiguities.push({...analysis.spans[index],readings,reason})
     }
   }
   this.items=review(this.job,[],undefined,risks)
   const byStart=new Map(this.ambiguities.map(p=>[p.line+':'+p.start,p]))
   for(const item of this.items){
     const match=byStart.get(item.line+':'+item.start)
     if(match)describe(item,[match])
   }
   this.version=0
   this.ranges=analysis.spans.map(r=>({...r,reading:bare(r),digits:r.reading==='-'}))
   doc.lines.forEach((l,line)=>{
     if(l.owned)this.ranges.push({line,word:l.text,start:0,end:Array.from(l.text).length,reading:l.reading,owned:true})
   })
   this.ranges.sort(sort)
 }
 get remaining(){return this.items.filter(x=>x.action==='pending').length}
 get batchable(){
   return this.items.filter(i=>i.action==='pending'&&i.source==='ai'&&i.row[3]!=='?'&&!i.prior&&!i.ambiguities)
 }
 // 確定済みの範囲も依頼に含めるが、後で一括承認に混ぜない。
 currentJob(){
   const spans=this.ranges.filter(r=>!r.owned).map(r=>({...r,reading:r.reading??(r.digits?'-':'?')}))
   return {...this.job,spans,guards:[]}
 }
 snapshot(){
   const job=this.currentJob()
   const identity=JSON.stringify(['L1',this.doc.raw,this.doc.mode,job,this.version,this.ranges,this.items])
   return {job,identity}
 }
 proposals(job,rows){
   check(!this.items.some(i=>i.source==='ai'&&i.action==='pending'),'pending')
   const offered=review(job,rows).filter(i=>i.source==='ai')
   for(const i of offered){
     const suffix=i.row[2].match(/[ぁ-ゖ]+$/u)?.[0]
     if(suffix&&i.row[3]!=='?')check(i.row[3].endsWith(suffix)&&i.row[3].length>suffix.length,'ending')
     const ambiguities=this.ambiguities.filter(p=>overlap(i,p))
     if(ambiguities.length){
       describe(i,ambiguities)
       const originals=this.items.filter(r=>r.source!=='warning'&&inside(r,i))
       const reasons=originals.filter(o=>o.action==='pending').flatMap(o=>o.reasons)
       i.reasons=[...new Set([...reasons,...ambiguities.map(p=>p.reason)])]
       if(i.merged)i.originals=originals
     }
     i.prior=this.ranges.some(r=>r.edited&&overlap(i,r))||
       this.items.some(r=>r.action!=='pending'&&overlap(i,r))
   }
   const retained=this.items.filter(i=>i.source==='warning'||!offered.some(x=>inside(i,x)))
   this.items=[...offered,...retained]
   this.history.push(['reply',rows])
   this.version++
 }
 edit(range,reading){
   this.#applyEdit(range,reading)
   this.history.push(['edit',range.line,range.start,range.end,range.word,reading])
 }
 #applyEdit(range,reading){
   const {line,start,end,word}=range
   const next={line,start,end,word,reading,edited:true}
   check(reading===null||typeof reading==='string','reading')
   const suffix=word.match(/[ぁ-ゖ]+$/u)?.[0]
   if(suffix&&reading!==null)check(reading.endsWith(suffix)&&reading.length>suffix.length,'ending')
   applyEdits(this.doc,[next])
   const others=[]
   for(const old of this.ranges){
     if(!overlap(old,next))others.push(old)
     else{
       check(inside(old,next),'overlap')
       if(old.owned)next.owned=true
     }
   }
   this.ranges=[...others,next].sort(sort)
   // 結合案の一部を手で直したら、古い案を取り下げて元の確認項目に戻す。
   this.items=this.items.flatMap(i=>i.originals&&i.action==='pending'&&overlap(i,next)&&!inside(i,next)?i.originals:[i])
   for(const item of this.items){
     if(item.action==='pending'&&inside(item,next))item.action=reading===null?'omit':'custom:'+reading
     else if(item.action==='pending'&&overlap(item,next))item.prior=true
   }
   this.version++
 }
 choose(item,action){
   check(this.items.includes(item)&&item.action==='pending','pending')
   const record=['choose',this.items.indexOf(item),target(item),action]
   if(item.source==='warning')check(action==='ack')
   else if(action==='keep'&&item.originals){
     this.items.splice(this.items.indexOf(item),1,...item.originals)
   }else if(action!=='keep'){
     check(action==='omit'||action==='use'&&item.source==='ai'||action.startsWith('custom:'))
     const reading=action.startsWith('custom:')?action.slice(7):action==='omit'||item.row[3]==='?'?null:item.row[3]
     if(reading&&item.tail)check(reading.endsWith(item.tail)&&reading.length>item.tail.length,'ending')
     this.#applyEdit({...item,word:item.row[2]},reading)
     delete item.originals
   }
   item.action=action
   this.history.push(record)
   this.version++
 }
 batch(){
   for(const i of this.batchable)this.choose(i,'use')
 }
 output(){
   check(!this.remaining,'pending')
   return applyEdits(this.doc,this.ranges.filter(r=>r.edited||(!r.owned&&r.reading!==null)))
 }
}
