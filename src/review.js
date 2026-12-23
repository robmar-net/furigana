import {requireValid as check} from './validation.js'
import {han,kana,rubyWord,composeKana,hiragana,number,adjacentSpan,spanRisk} from './offsets.js'

const gapKana=/^[ぁ-ゔァ-ヶー\u3099\u309A]*$/u
const suffixKana=/[ぁ-ゔー\u3099\u309A]+$/u
const validReading=(k,size,tail)=>typeof k==='string'&&kana.test(k)&&k.length<=Math.max(10,8*size)&&k.length>tail.length&&k.endsWith(tail)
const spanReading=span=>span.reading==='-'?(han.test(span.word)?'-':span.word):span.reading

// AI の提案を正規化しつつ行単位で検証し、確認が必要な基準項目と警告をまとめる。
export function review(job,rows,choices){
 const {spans,warnings}=job
 check(Array.isArray(rows)&&rows.length<=Math.max(spans.length*2,1000),'row')
 const text=job.text.map(s=>Array.from(s)),locked=new Set(job.locked)
 const guarded=new Uint8Array(spans.length),covered=new Uint8Array(spans.length)
 for(const [first,last] of job.guards)guarded.fill(1,first-1,last)
 const risks=spans.map((_,i)=>spanRisk(spans,i,locked))
 const items=[],skipped=[],candidates=[]
 const leftContext=(line,start)=>(locked.has(line-1)?text[line-1].slice(-28).join(''):'')+text[line].slice(Math.max(start-28,0),start).join('')

 rows.forEach((rawRow,index)=>{
   const rowNum=index+1
   if(!Array.isArray(rawRow)||rawRow.length!==4){skipped.push({row:rowNum,reason:'format'});return}
   const [a,b,rawWord,rawK]=rawRow
   if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||a>b||b>spans.length){skipped.push({row:rowNum,reason:'range'});return}
   if(typeof rawWord!=='string'||typeof rawK!=='string'){skipped.push({row:rowNum,reason:'format'});return}
   const word=rawWord.trim()
   const kTrim=rawK.trim()
   const k=kTrim==='?'?'?':hiragana(kTrim)
   candidates.push({rowNum,a,b,word,k})
 })
 candidates.sort((x,y)=>x.a-y.a||x.b-y.b||x.rowNum-y.rowNum)

 let last=0
 for(const {rowNum,a,b,word,k} of candidates){
   if(a<=last){skipped.push({row:rowNum,reason:'overlap'});continue}
   const first=spans[a-1],final=spans[b-1],next=spans[b]
   const {line,start}=first,s=text[line]
   if(line!==final.line){skipped.push({row:rowNum,reason:'range'});continue}
   if(!han.test(word)||!rubyWord.test(word)){skipped.push({row:rowNum,reason:'surface'});continue}
   const end=start+Array.from(word).length
   if(end<final.end||end>s.length||(next&&next.line===line&&end>next.start)){skipped.push({row:rowNum,reason:'range'});continue}
   if(s.slice(start,end).join('')!==word){skipped.push({row:rowNum,reason:'surface'});continue}
   const tail=composeKana(s.slice(final.end,end).join(''))
   if(tail&&!kana.test(tail)){skipped.push({row:rowNum,reason:'surface'});continue}
   let at=start,before='',flag=k==='?',badGap=false
   const reasons=new Set()
   for(let j=a-1;j<b;j++){
     const span=spans[j]
     if(guarded[j]||span.reading==='?')flag=true
     if(risks[j])reasons.add(risks[j])
     const gap=s.slice(at,span.start).join('')
     if(!gapKana.test(gap)){badGap=true;break}
     before+=composeKana(gap)+spanReading(span)
     at=span.end
   }
   if(badGap){skipped.push({row:rowNum,reason:'surface'});continue}
   before+=tail
   if(k!=='?'&&(!kana.test(k)||k.length>Math.max(10,8*(end-start)))){skipped.push({row:rowNum,reason:'reading'});continue}
   const suffix=composeKana(word.match(suffixKana)?.[0]||'')
   const reqEnd=suffix.length>=tail.length?suffix:tail
   if(k!=='?'&&reqEnd&&!(k.endsWith(reqEnd)&&k.length>reqEnd.length)){skipped.push({row:rowNum,reason:'ending'});continue}
   if(k!=='?'&&k===before)continue
   if(k==='?')reasons.add('omission')
   items.push({row:[a,b,word,k],source:'ai',flag,reasons:[...reasons],before,line,start,end,tail,left:leftContext(line,start),right:s.slice(end,end+28).join('')})
   covered.fill(1,a-1,b)
   last=b
 }
 skipped.sort((x,y)=>x.row-y.row)

 // 助数詞や日付は一まとまりで直せるようにする。既存の提案とは重ねない。
 for(let i=0;i<spans.length;i++){
   if(covered[i]||!risks[i])continue
   const first=spans[i]
   let j=i
   while(number.test(spans[j].word)&&adjacentSpan(spans,j)&&!covered[j+1])j++
   const line=first.line,start=first.start,end=spans[j].end,s=text[line]
   const word=s.slice(start,end).join('')
   if(han.test(word)){
     let at=start,before=''
     const reasons=new Set()
     for(let m=i;m<=j;m++){
       const span=spans[m]
       if(risks[m])reasons.add(risks[m])
       before+=composeKana(s.slice(at,span.start).join(''))+spanReading(span)
       at=span.end
     }
     items.push({row:[i+1,j+1,word,'?'],source:'baseline',flag:true,reasons:[...reasons],before,line,start,end,tail:'',left:leftContext(line,start),right:s.slice(end,end+28).join('')})
   }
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
 return {items,skipped}
}
