import {dictionary} from './assets.js'
import {compareOffsets,splitSource,han,agreements} from './offsets.js'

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
   for(const [i,t] of tokens.entries()){
     const {start,end,word,reading}=t
     if(han.test(word))spans.push({start,end,word,reading,line})
     else if(/^[0-9０-９]+$/u.test(word)&&han.test(tokens[i+1]?.word||''))spans.push({start,end,word,reading:'-',line})
     bounds.push(spans.length)
   }
   inspect?.({tokens,details,bounds,paired})
   for(const [i,j] of agreements(tokens,other)){
     const first=bounds[i]+1,last=bounds[j]
     if(first>last)continue
     guards.push([first,last])
     if(first===last)spans[first-1].supported=true
   }
 }
 return {spans,guards,warnings,analyzers:['@patdx/kuromoji@1.0.4','IPADIC/kuromoji@0.1.2','lindera-wasm@7.4.2',dictionary.sha]}
}
