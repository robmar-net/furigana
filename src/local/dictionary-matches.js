import {han,kana,rubyWord,hiragana,composeKana,spanRisk} from '../offsets.js'
import {wordLimit} from './dictionary.js'

const gapKana=/^[ぁ-ゔァ-ヶー\u3099\u309a]*$/u
const decided=r=>r.edited||r.confirmed||r.owned
const sameLine=(r,line)=>r&&r.line===line

// 解析器が範囲として返さない中間の仮名と送り仮名を元の位置から補う。
function phrase(ranges,index,chars,end,locked){
 const {line,start}=ranges[index]
 let at=start,before='',risk=''
 for(let i=index;sameLine(ranges[i],line)&&ranges[i].start<end;i++){
   const r=ranges[i]
   if(decided(r)||r.end>end)return null
   const gap=chars.slice(at,r.start).join('')
   if(!gapKana.test(gap))return null
   before+=hiragana(composeKana(gap))+(r.reading??(r.digits?r.word:'?'))
   if(!r.reading&&!r.digits)risk='unknown'
   else risk||=spanRisk(ranges,i,locked)||''
   at=r.end
 }
 const tail=composeKana(chars.slice(at,end).join(''))
 if(tail&&!kana.test(tail))return null
 // 位置は原文のまま、直前の異体字セレクタを飛ばして基底文字を調べる。
 let left=start-1
 while(left>=0&&/[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u.test(chars[left]))left--
 if(!risk&&(han.test(chars[left]||'')||han.test(chars[end]||'')))risk='adjacent'
 return {line,start,end,word:chars.slice(start,end).join(''),before:before+tail,risk,other:''}
}

export function extendRange(session,range,direction){
 const {line,start,end}=range,{doc,ranges}=session
 if(doc.lines[line].locked)return null
 const first=ranges.findIndex(r=>r.line===line&&r.start===start)
 if(first<0)return null
 let last=first
 while(sameLine(ranges[last+1],line)&&ranges[last+1].start<end)last++
 const a=direction<0?first-1:first,b=direction<0?last:last+1
 if(!sameLine(ranges[a],line)||!sameLine(ranges[b],line))return null
 const limit=Math.max(end,ranges[b].end)
 if(limit-ranges[a].start>wordLimit)return null
 const next=phrase(ranges,a,Array.from(doc.text[line]),limit,new Set(doc.locked))
 return next&&han.test(next.word)&&rubyWord.test(next.word)?next:null
}

export function dictionaryMatches(session,list){
 if(!list.size)return []
 const {doc,ranges}=session,locked=new Set(doc.locked)
 const lengths=new Map(),groups=new Map()
 for(const word of list.keys()){
   const chars=Array.from(word)
   if(!lengths.has(chars[0]))lengths.set(chars[0],new Set())
   lengths.get(chars[0]).add(chars.length)
 }
 for(const [key,set] of lengths)lengths.set(key,[...set].sort((a,b)=>a-b))
 let line=-1,chars,furthest
 for(const [i,r] of ranges.entries()){
   if(locked.has(r.line)||decided(r))continue
   if(line!==r.line){
     line=r.line
     chars=Array.from(doc.text[line])
     furthest=null
   }
   const sizes=lengths.get(chars[r.start])
   if(!sizes)continue
   for(const size of sizes){
     const end=r.start+size
     if(end<r.end||end>chars.length)continue
     const word=chars.slice(r.start,end).join(''),reading=list.get(word)
     if(!reading)continue
     const place=phrase(ranges,i,chars,end,locked)
     if(!place||place.before===reading)continue
     // 開始位置の順に調べる。最も右まで届いた候補と重なるものは双方を選択待ちにする。
     if(furthest&&furthest.end>place.start){
       place.other=furthest.word
       furthest.other||=word
     }
     if(!furthest||place.end>furthest.end)furthest=place
     if(!groups.has(word))groups.set(word,{word,reading,places:[]})
     groups.get(word).places.push(place)
   }
 }
 return [...groups.values()]
}
