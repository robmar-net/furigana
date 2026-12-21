import {composeKana,han} from '../offsets.js'
import {review} from '../review.js'
import {requireValid as check} from '../validation.js'
import {applyEdits,checkEdit} from './source.js'

const overlap=(a,b)=>a.line===b.line&&a.start<b.end&&a.end>b.start
const inside=(a,b)=>a.line===b.line&&a.start>=b.start&&a.end<=b.end
const same=(a,b)=>a.line===b.line&&a.start===b.start&&a.end===b.end
const sort=(a,b)=>a.line-b.line||a.start-b.start
const bare=r=>r.reading==='?'||r.reading==='-'?null:r.reading

function describe(item,ambiguities,merged){
 if(!ambiguities.length)return
 item.ambiguities=ambiguities
 const exact=ambiguities.length===1&&same(item,ambiguities[0])
 item.merged=merged??!exact
 item.candidates=!item.merged&&exact?ambiguities[0].readings:[]
}

export function target(item){
 return JSON.stringify([item.source,item.line,item.start,item.end,item.row,item.kind])
}

export class Session{
 #offsets=new Map()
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
   return this.items.filter(i=>i.action==='pending'&&i.source==='ai'&&i.row[3]!=='?'&&!i.flag&&!i.prior&&!i.ambiguities&&!i.merged)
 }
 // 確定済みの範囲も依頼に含め、現在位置から保護区間の番号を組み直す。
 currentJob(){
   const active=this.ranges.filter(r=>!r.owned)
   const spans=active.map(r=>({...r,reading:r.reading??(r.digits?'-':'?')}))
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
   const identity=JSON.stringify(['L1',this.doc.raw,this.doc.mode,job,this.version,this.ranges,this.items])
   return {job,identity}
 }
 proposals(job,rows){
   check(!this.items.some(i=>i.source==='ai'&&i.action==='pending'),'pending')
   const offered=review(job,rows).filter(i=>i.source==='ai')
   for(const i of offered){
     const suffix=composeKana(i.row[2].match(/[ぁ-ゔー\u3099\u309A]+$/u)?.[0]||'')
     if(suffix&&i.row[3]!=='?')check(i.row[3].endsWith(suffix)&&i.row[3].length>suffix.length,'ending')
     const originals=this.items.filter(r=>r.source!=='warning'&&inside(r,i))
     const pendingOriginals=originals.filter(o=>o.action==='pending')
     const ambiguities=this.ambiguities.filter(p=>overlap(i,p))
     const exact=ambiguities.length===1&&same(i,ambiguities[0])
     const isMerged=pendingOriginals.length>0&&(
       pendingOriginals.length>1||
       (i.row[0]!==i.row[1]&&!inside(i,pendingOriginals[0]))||
       (ambiguities.length>0&&!exact)
     )
     if(ambiguities.length)describe(i,ambiguities,isMerged)
     else i.merged=isMerged
     if(isMerged||ambiguities.length){
       const reasons=pendingOriginals.flatMap(o=>o.reasons)
       i.reasons=[...new Set([...i.reasons,...reasons,...ambiguities.map(p=>p.reason)])]
     }
     if(isMerged)i.originals=originals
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
       before+=r.reading??(r.digits?r.word:'?')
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
 #applyEdit(range,reading){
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
   this.ranges=[...others,next].sort(sort)
   // 結合案の一部を手で直したら、古い案を取り下げて元の確認項目に戻す。
   this.items=this.items.flatMap(i=>i.originals&&i.action==='pending'&&overlap(i,next)&&!inside(i,next)?i.originals:[i])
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
   this.version++
 }
 choose(item,action){
   check(this.items.includes(item)&&item.action==='pending','pending')
   const record=['choose',this.items.indexOf(item),target(item),action]
   if(item.source==='warning')check(action==='ack')
   else if(action==='keep'&&item.originals){
     this.items.splice(this.items.indexOf(item),1,...item.originals)
   }else if(action!=='keep'){
     check(action==='omit'||action==='use'&&item.source==='ai'&&item.row[3]!=='?'||action.startsWith('custom:'))
     const reading=action.startsWith('custom:')?action.slice(7):action==='omit'?null:item.row[3]
     const tail=composeKana(item.tail||'')
     if(reading&&tail)check(reading.endsWith(tail)&&reading.length>tail.length,'ending')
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
