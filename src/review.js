import {requireValid as check} from './validation.js'
import {han,kana,rubyWord,composeKana} from './offsets.js'

const number=/^[0-9０-９〇零一二三四五六七八九十百千万億兆]+(?:年|月|日)?$/u
const validReading=(k,size,tail)=>typeof k==='string'&&kana.test(k)&&k.length<=Math.max(10,8*size)&&k.length>tail.length&&k.endsWith(tail)

// AI の提案と、返信の有無にかかわらず確認が必要な箇所を分けて組み立てる。
export function review(job,rows,choices,extraRisks){
 const {spans,warnings}=job
 check(Array.isArray(rows)&&rows.length<=spans.length)
 const text=job.text.map(s=>Array.from(s)),locked=new Set(job.locked)
 const guarded=new Uint8Array(spans.length),covered=new Uint8Array(spans.length)
 for(const [first,last] of job.guards)guarded.fill(1,first-1,last)
 const adjacent=i=>i+1<spans.length&&spans[i].line===spans[i+1].line&&spans[i].end===spans[i+1].start
 const risks=spans.map((t,i)=>{
   if(t.reading==='?')return 'unknown'
   if(number.test(t.word)||(i&&adjacent(i-1)&&number.test(spans[i-1].word)))return 'number'
   if(!guarded[i])return 'unconfirmed'
   if(locked.has(t.line-1)&&spans[i-1]?.line!==t.line)return 'context'
 })
 const items=[]
 function add(row,source){
   const valid=condition=>check(condition,'row',items.length+1)
   const [a,b,word,k]=row
   const first=spans[a-1],final=spans[b-1],next=spans[b]
   const {line,start}=first,s=text[line]
   valid(line===final.line&&typeof word==='string'&&typeof k==='string'&&han.test(word))
   if(source==='ai')valid(rubyWord.test(word))
   const end=start+Array.from(word).length
   valid(end>=final.end&&end<=s.length&&(!next||next.line!==line||end<=next.start))
   valid(s.slice(start,end).join('')===word)
   const tail=composeKana(s.slice(final.end,end).join(''))
   valid(!tail||kana.test(tail))
   valid(k==='?'||validReading(k,end-start,tail))
   let at=start,before='',flag=k==='?'
   const reasons=new Set()
   for(let j=a-1;j<b;j++){
     const span=spans[j]
     if(guarded[j]||span.reading==='?')flag=true
     if(risks[j])reasons.add(risks[j])
     if(extraRisks?.has(j))reasons.add(extraRisks.get(j))
     const gap=s.slice(at,span.start).join('')
     valid(/^[ぁ-ゔァ-ヶー\u3099\u309A]*$/u.test(gap))
     before+=composeKana(gap)+(span.reading==='-'?span.word:span.reading)
     at=span.end
   }
   before+=tail
   valid(k==='?'||k!==before)
   if(source==='ai'&&k==='?')reasons.add('omission')
   const left=(locked.has(line-1)?text[line-1].slice(-28).join(''):'')+s.slice(Math.max(start-28,0),start).join('')
   items.push({row,source,flag,reasons:[...reasons],before,line,start,end,tail,left,right:s.slice(end,end+28).join('')})
 }
 let last=0
 rows.forEach((row,i)=>{
   check(Array.isArray(row)&&row.length===4,'row',i+1)
   const [a,b]=row
   check(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>last&&a<=b&&b<=spans.length,'row',i+1)
   add(row,'ai')
   covered.fill(1,a-1,b)
   last=b
 })
 // 助数詞や日付は一まとまりで直せるようにする。既存の提案とは重ねない。
 for(let i=0;i<spans.length;i++){
   if(covered[i]||(!risks[i]&&!extraRisks?.has(i)))continue
   const first=spans[i]
   let j=i
   while(number.test(spans[j].word)&&adjacent(j)&&!covered[j+1]&&!extraRisks?.has(j+1))j++
   const word=text[first.line].slice(first.start,spans[j].end).join('')
   if(han.test(word))add([i+1,j+1,word,'?'],'baseline')
   i=j
 }
 for(const {line,kind} of warnings)items.push({source:'warning',line,kind})
 if(choices!==undefined)check(Array.isArray(choices)&&choices.length===items.length,'pending')
 items.forEach((item,i)=>{
   const action=choices===undefined?'pending':choices[i]
   if(choices!==undefined){
     check(typeof action==='string'&&action!=='pending','pending',i+1)
     if(item.source==='warning')check(action==='ack','pending',i+1)
     else if(action.startsWith('custom:'))check(validReading(action.slice(7),item.end-item.start,item.tail),'custom',i+1)
     else check(action==='omit'||action==='keep'||(action==='use'&&item.row[3]!=='?'),'row',i+1)
   }
   item.action=action
 })
 return items
}
