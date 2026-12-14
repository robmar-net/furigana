import {requireValid as check} from './job.js'
import {han,kana} from './offsets.js'

// すべての操作で同じ検査を使い、保存した判断を再現する。
export function review(job,rows,choices){
 check(Array.isArray(rows)&&rows.length<=job.spans.length)
 if(choices!==undefined)check(Array.isArray(choices)&&choices.length===rows.length)
 const text=job.text.map(s=>Array.from(s))
 // 結合・分割した候補でも、辞書で確認済みの範囲との重なりを見落とさない。
 const guarded=new Uint8Array(job.spans.length)
 for(const [first,last] of job.guards)guarded.fill(1,first-1,last)
 let last=0
 return rows.map((row,i)=>{
   const valid=condition=>check(condition,'row',i+1)
   valid(Array.isArray(row)&&row.length===4)
   const [a,b,word,k]=row
   valid(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>last&&a<=b&&b<=job.spans.length)
   const first=job.spans[a-1],final=job.spans[b-1],next=job.spans[b]
   const {line,start}=first,s=text[line]
   valid(line===final.line&&typeof word==='string'&&typeof k==='string'&&han.test(word))
   valid(/^[\p{Script=Han}々ぁ-ゖァ-ヶー0-9０-９]+$/u.test(word))
   const end=start+Array.from(word).length
   valid(end>=final.end&&end<=s.length&&(!next||next.line!==line||end<=next.start))
   valid(s.slice(start,end).join('')===word)
   const tail=s.slice(final.end,end).join('')
   valid(!tail||kana.test(tail))
   valid(k==='?'||(kana.test(k)&&k.length<=Math.max(10,8*(end-start))&&k.length>tail.length&&k.endsWith(tail)))
   let at=start,before='',flag=k==='?'
   for(let j=a-1;j<b;j++){
     const span=job.spans[j]
     if(guarded[j]||span.reading==='?')flag=true
     const gap=s.slice(at,span.start).join('')
     valid(/^[ぁ-ゖァ-ヶー]*$/u.test(gap))
     before+=gap+(span.reading==='-'?span.word:span.reading)
     at=span.end
   }
   before+=tail
   valid(k==='?'||k!==before)
   const action=choices?choices[i]:k==='?'?'omit':'use'
   valid(['use','keep','omit'].includes(action)&&!(action==='use'&&k==='?'))
   last=b
   return {row,action,flag,before,line,start,end,left:s.slice(Math.max(start-28,0),start).join(''),right:s.slice(end,end+28).join('')}
 })
}
export function approve(job,proposals,choices){
 const items=review(job,proposals,choices)
 const edits=items.filter(x=>x.action!=='keep').map(({row,action})=>action==='omit'?[...row.slice(0,3),'?']:row)
 return {v:2,approved:true,job:job.id,article:job.key,revision:job.revision,proposals,choices:items.map(x=>x.action),edits}
}
export function reopen(job,approval){
 check(approval?.v===2&&approval.approved===true&&approval.job===job.id&&approval.article===job.key&&approval.revision===job.revision,'mismatch')
 check(Array.isArray(approval.choices))
 const expected=approve(job,approval.proposals,approval.choices)
 check(JSON.stringify(approval.edits)===JSON.stringify(expected.edits),'invalid')
 return review(job,approval.proposals,approval.choices)
}
export function readings(job,approval){
 const edits=new Map(reopen(job,approval).map(item=>[item.row[0],item]))
 const output=job.text.map(()=>[])
 for(let id=1;id<=job.spans.length;id++){
   const t=job.spans[id-1],x=edits.get(id)
   if(x&&x.action!=='keep'){
     if(x.action==='use')output[t.line].push([x.start,x.end,x.row[3]])
     id=x.row[1]
   }else if(!['-','?'].includes(t.reading))output[t.line].push([t.start,t.end,t.reading])
 }
 return output
}
