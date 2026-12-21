import {dictionary} from './assets.js'
import {compareOffsets,splitSource,han,agreements} from './offsets.js'

const digits=/^[0-9０-９]+$/u

// 解析器の読み込み方だけを環境ごとに変える。
export function analyzeText(text,locked,{base,comparison},inspect){
 const spans=[],guards=[],warnings=[]
 const protectedLines=new Set(locked)
 for(const [line,s] of text.entries()){
   if(protectedLines.has(line)||!han.test(s))continue
   const details=inspect?[]:undefined
   const paired=inspect?new Map():undefined
   let tokens,other
   try{tokens=splitSource(s,part=>base.tokenize(part),details)}
   catch{warnings.push({line,kind:'baseline'});continue}
   try{other=compareOffsets(s,comparison.tokenize(s),paired)}
   catch{paired?.clear();warnings.push({line,kind:'comparison'});other=new Map()}
   const bounds=[spans.length]
   for(let i=0;i<tokens.length;i++){
     const t=tokens[i]
     if(han.test(t.word)){
       spans.push({start:t.start,end:t.end,word:t.word,reading:t.reading,line})
       bounds.push(spans.length)
     }else if(digits.test(t.word)){
       let k=i+1
       while(k<tokens.length&&digits.test(tokens[k].word)&&tokens[k].start===tokens[k-1].end)k++
       if(k<tokens.length&&tokens[k].start===tokens[k-1].end&&han.test(tokens[k].word)){
         spans.push({start:t.start,end:tokens[k-1].end,word:tokens.slice(i,k).map(x=>x.word).join(''),reading:'-',line})
       }
       for(let m=i;m<k;m++)bounds.push(spans.length)
       i=k-1
     }else bounds.push(spans.length)
   }
   inspect?.({tokens,details,bounds,paired})
   for(const [i,j] of agreements(tokens,other)){
     const first=bounds[i]+1,last=bounds[j]
     if(first>last)continue
     guards.push([first,last])
     if(first===last)spans[first-1].supported=true
   }
 }
 return {spans,guards,warnings,analyzers:['@patdx/kuromoji@1.0.4','IPADIC/2.7.0-20070801','lindera-wasm@7.4.2',dictionary.sha]}
}
