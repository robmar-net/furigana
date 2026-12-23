import {splitSource,han,spanRisk} from './offsets.js'

const digits=/^[0-9０-９]+$/u

// 解析器の読み込み方だけを環境ごとに変える。
export function analyzeText(text,locked,{base}){
 const spans=[],guards=[],warnings=[]
 const protectedLines=new Set(locked)
 for(const [line,s] of text.entries()){
   if(protectedLines.has(line)||!han.test(s))continue
   let tokens
   try{tokens=splitSource(s,part=>base.tokenize(part))}
   catch{warnings.push({line,kind:'baseline'});continue}
   for(let i=0;i<tokens.length;i++){
     const t=tokens[i]
     if(han.test(t.word)){
       spans.push({start:t.start,end:t.end,word:t.word,reading:t.reading,line})
     }else if(digits.test(t.word)){
       let k=i+1
       while(k<tokens.length&&digits.test(tokens[k].word)&&tokens[k].start===tokens[k-1].end)k++
       if(k<tokens.length&&tokens[k].start===tokens[k-1].end&&han.test(tokens[k].word)){
         spans.push({start:t.start,end:tokens[k-1].end,word:tokens.slice(i,k).map(x=>x.word).join(''),reading:'-',line})
       }
       i=k-1
     }
   }
 }
 const safe=i=>spans[i].reading!=='?'&&spans[i].reading!=='-'&&!spanRisk(spans,i,protectedLines)
 for(let i=0;i<spans.length;i++){
   if(!safe(i))continue
   const first=i+1
   while(i+1<spans.length&&safe(i+1))i++
   guards.push([first,i+1])
 }
 return {spans,guards,warnings,analyzers:['@patdx/kuromoji@1.0.4','IPADIC/2.7.0-20070801']}
}
