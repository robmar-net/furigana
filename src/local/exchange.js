import * as en from './instructions-en.js'
import * as ja from './instructions-ja.js'
import {requireValid as check} from '../validation.js'

const utf8=new TextEncoder()
async function identify(identity){
 const bytes=await crypto.subtle.digest('SHA-256',utf8.encode(identity))
 const hex=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
 return {code:'L1-'+hex.slice(0,24),end:hex.slice(-20)}
}
export async function request(session,lang){
 const {job,identity}=session.snapshot()
 const {header,prompt,endLabel}=lang==='ja'?ja:en
 check(!job.text.some(s=>/〈\d+\|/u.test(s)),'marker')
 const {code,end}=await identify(identity)
 const lines=job.text.map(s=>({chars:Array.from(s),p:0,parts:[]}))
 for(const [i,t] of job.spans.entries()){
   const l=lines[t.line]
   l.parts.push(l.chars.slice(l.p,t.start).join(''),'〈'+(i+1)+'|'+t.word+'|'+t.reading+'〉')
   l.p=t.end
 }
 const locked=new Set(job.locked)
 const body=lines.map((l,i)=>(i+1)+' '+(locked.has(i)?'[context] ':'')+JSON.stringify(l.parts.join('')+l.chars.slice(l.p).join('')))
 const text=[header,JSON.stringify([code,'END_CODE',[]]),'',...body,'',endLabel+' · '+end].join('\n')
 return {code,end,text,prompt,name:'furigana-'+code+'-'+lang+'.txt'}
}
export async function acceptReply(session,input){
 check(typeof input==='string'&&utf8.encode(input).length<=2000000,'size')
 let data
 try{data=JSON.parse(input.trim().replace(/^\x60{3}(?:json|txt|text)?\s*\n([\s\S]*?)\n\x60{3}$/i,'$1'))}
 catch{check(false,'json')}
 check(Array.isArray(data)&&data.length===3&&Array.isArray(data[2]),'json')
 const {job,identity}=session.snapshot()
 const {code,end}=await identify(identity)
 check(identity===session.snapshot().identity&&data[0]===code&&data[1]===end,'mismatch')
 session.proposals(job,data[2])
}
