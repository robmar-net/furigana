import * as ja from './instructions-ja.js'
import * as en from './instructions-en.js'
import {requireValid as check} from './job.js'

export const replyLimit=2_000_000
export function request(job,language){
 check(language==='ja'||language==='en')
 const {header,prompt,labels:l}=language==='ja'?ja:en
 const lines=job.text.map(s=>({chars:Array.from(s),p:0,parts:[]}))
 for(const [i,t] of job.spans.entries()){
   const line=lines[t.line]
   line.parts.push(line.chars.slice(line.p,t.start).join(''),'〈'+(i+1)+'|'+t.word+'|'+t.reading+'〉')
   line.p=t.end
 }
 const locked=new Set(job.locked)
 const body=lines.map((line,i)=>(i+1)+' '+(locked.has(i)?l.context+' ':'')+JSON.stringify(line.parts.join('')+line.chars.slice(line.p).join(''))).join('\n')
 const name='furigana-'+job.id.slice(0,12)
 const opening=[header,l.file+' · '+name+'-reply.txt',JSON.stringify([job.code,'END_CODE',[]]),l.summary,l.start+' · '+lines.length,l.title+' · '+JSON.stringify(job.title)].join('\n')
 const closing=l.end+' · '+job.end
 return {name:name+'-'+language+'.txt',text:opening+'\n'+body+'\n'+closing+'\n',prompt,opening,closing}
}
export function parseReply(job,input){
 check(typeof input==='string'&&Buffer.byteLength(input)<=replyLimit,'size')
 let data
 try{data=JSON.parse(input.trim().replace(/^\x60{3}(?:json|txt|text)?\s*\n([\s\S]*?)\n\x60{3}$/i,'$1'))}
 catch{check(false,'json')}
 check(Array.isArray(data)&&data.length===3&&Array.isArray(data[2]),'json')
 check(!String(data[0]).startsWith('F1-'),'legacy')
 check(data[0]===job.code&&data[1]===job.end,'mismatch')
 return data[2]
}
