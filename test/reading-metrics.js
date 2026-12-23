import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {cases} from './fixtures/reading-holdout.js'
import {parseSource} from '../src/local/source.js'
import {Session} from '../src/local/session.js'
import {request,acceptReply} from '../src/local/exchange.js'

const hash=data=>createHash('sha256').update(data).digest('hex')
const digest=hash(readFileSync(new URL('./fixtures/reading-holdout.js',import.meta.url)))
assert.equal(digest,'8a321c21807e43a761ed616e72a67147d73795db0b1f7a19df74b885a0624374')
const commonDigest=hash(readFileSync(new URL('./fixtures/common-holdout.js',import.meta.url)))
assert.equal(commonDigest,'48f20806e8050e1c27daa9f61e8125aa2c0a7a96c2afeac09d8f9130e577536e')
export const newMisses=(before,after)=>after.missed.filter(id=>!before.missed.includes(id))

// 送り仮名を補い、未注釈や境界をまたぐ読みを正解としない。
function initial(chars,line,start,end,ranges){
 let pos=start,reading=''
 for(const r of ranges){
   if(r.line!==line||r.end<=start||r.start>=end)continue
   if(r.start<pos||r.end>end||!r.reading)return null
   reading+=chars.slice(pos,r.start).join('')+r.reading
   pos=r.end
 }
 return pos===start?null:reading+chars.slice(pos,end).join('')
}
export function difference(before,after){
 return {
   newMisses:newMisses(before,after),
   added:after.decisions.filter(key=>!before.decisions.includes(key)),
   correctPrompted:after.correctPending.filter(key=>!before.correctPending.includes(key))
 }
}

export function score(id,labels,{job,ranges,items}){
 const pending=items.filter(i=>i.action==='pending')
 const r={total:labels.length,correct:0,flagged:[],missed:[],sound:0,legitimate:0,other:0,pending:pending.length,correctPending:[],targets:[],
   decisions:pending.map(i=>id+'/'+i.line+':'+(i.source==='warning'?i.kind:i.start+'-'+i.end))}
 for(const [line,start,end,word,accepted,kind] of labels){
   const chars=Array.from(job.text[line])
   assert.equal(chars.slice(start,end).join(''),word,id)
   const key=id+'/'+line+':'+start+'-'+end
   const item=pending.find(i=>i.source!=='warning'&&i.line===line&&i.start<=start&&i.end>=end)
   const observed=initial(chars,line,start,end,ranges)
   r.targets.push({key,word,accepted,observed,prompted:!!item})
   if(!accepted.includes(observed)){
     r[item?'flagged':'missed'].push(key)
     continue
   }
   r.correct++
   if(!item)continue
   r.correctPending.push(key)
   if(['place','context','number'].includes(kind))r.legitimate++
   else if(kind==='sound'&&item.start===start&&item.end===end)r.sound++
   else r.other++
 }
 assert.equal(r.total,r.correct+r.flagged.length+r.missed.length)
 return r
}

export async function measure(analyze,empty,sample=cases){
 const byCase={},outputs=[]
 for(const [id,raw,labels] of sample){
   const doc=parseSource(raw)
   const session=new Session(doc,await analyze(doc.text,doc.locked))
   if(empty){
     const {code,end}=await request(session,'ja')
     await acceptReply(session,JSON.stringify([code,end,[]]))
   }
   assert(!Object.hasOwn(byCase,id))
   byCase[id]=score(id,labels,session)
   session.acceptRemaining()
   outputs.push(session.output())
 }
 const rows=Object.values(byCase)
 const sum=key=>rows.reduce((n,r)=>n+r[key],0)
 const totals=Object.fromEntries(['total','correct','sound','legitimate','other','pending'].map(k=>[k,sum(k)]))
 for(const key of ['flagged','missed','decisions','correctPending'])totals[key]=rows.flatMap(r=>r[key])
 return {digest:sample===cases?digest:hash(JSON.stringify(sample)),...totals,output:hash(JSON.stringify(outputs)),byCase}
}
