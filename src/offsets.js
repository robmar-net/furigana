export function hiragana(s){
 return s?.replace(/[ァ-ヴ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96))
}
export const han=/[\p{Script=Han}々〆]/u
export const kana=/^[ぁ-ゔー]+$/u
export const rubyWord=/^[\p{Script=Han}々〆ぁ-ゔァ-ヶー0-9０-９\u3099\u309A\uFE00-\uFE0F\u{E0100}-\u{E01EF}]+$/u
export const composeKana=s=>s.replace(/[ぁ-ゔァ-ヴ][\u3099\u309A]/gu,pair=>{
 const c=pair.normalize('NFC')
 return c.length===1?c:pair
})

// UTF-8 バイト位置は、元の文字列の境界と表記が一致するときだけ使う。
const utf8=new TextEncoder()
export function compareOffsets(text,tokens,details){
 const chars=Array.from(text),offsets=new Map([[0,0]]),out=new Map()
 let bytes=0,last=0
 chars.forEach((s,i)=>{bytes+=utf8.encode(s).length;offsets.set(bytes,i+1)})
 for(const t of tokens){
   const start=offsets.get(t.byteStart),end=offsets.get(t.byteEnd)
   if(!(start>=last && end>start) || chars.slice(start,end).join('')!==t.surface)throw Error('alignment')
   const alt=hiragana(t.details?.[9])
   if(!t.isUnknown&&alt&&kana.test(alt)){
     out.set(start+':'+end,alt)
     details?.set(start+':'+end,t)
   }
   last=end
 }
 return out
}

const vs=/^[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]$/u
const combining=/^[\u3099\u309A]$/u
const segment=/[\u{10000}-\u{E00FF}\u{E01F0}-\u{10FFFF}][\uFE00-\uFE0F\u{E0100}-\u{E01EF}]*|\s+|(?:[^\u{10000}-\u{10ffff}\s\uFE00-\uFE0F][\uFE00-\uFE0F\u{E0100}-\u{E01EF}]*)+|[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu
const rawPart=/^[\s\uFE00-\uFE0F\u{10000}-\u{10ffff}]/u

// 補助平面の文字と単独の異体字セレクタを分け、異体字セレクタや結合仮名の位置ずれを防ぐ。
export function splitSource(text,tokenize,details){
 const out=[]
 let at=0
 for(const part of text.match(segment)||[]){
   const chars=Array.from(part)
   if(rawPart.test(part)){
     const t={surface_form:part}
     details?.push(t)
     out.push({word:part,start:at,end:at+chars.length,reading:'?',pron:null})
     at+=chars.length
     continue
   }
   let norm=''
   const starts=[]
   for(let i=0;i<chars.length;i++){
     const c=chars[i]
     if(vs.test(c))continue
     starts.push(i)
     if(i+1<chars.length&&combining.test(chars[i+1])){
       const composed=composeKana(c+chars[i+1])
       if(composed.length===1){norm+=composed;i++;continue}
     }
     norm+=c
   }
   starts.push(chars.length)
   const tokens=tokenize(norm)
   if(tokens.map(t=>t.surface_form).join('')!==norm)throw Error('alignment')
   let pos=0
   for(const t of tokens){
     const len=Array.from(t.surface_form).length
     const from=starts[pos],to=starts[pos+len]
     const word=chars.slice(from,to).join('')
     const v=hiragana(t.reading)
     const p=hiragana(t.pronunciation)
     details?.push(t)
     out.push({word,start:at+from,end:at+to,reading:v&&kana.test(v)?v:'?',pron:p&&kana.test(p)?p:null})
     pos+=len
   }
   at+=chars.length
 }
 return out
}

// 両方の辞書に共通する最小の区間で比較する。途中の欠落や未知語は飛ばさない。
export function agreements(tokens,other){
 const byStart=new Map()
 for(const [range,pron] of other){
   const [start,end]=range.split(':').map(Number)
   byStart.set(start,{end,pron})
 }
 const matches=[]
 for(let i=0;i<tokens.length;i++){
   let left=tokens[i].start,right=left,a='',b='',j=i
   if(!byStart.has(left))continue
   do{
     if(left<=right){
       const t=tokens[j]
       if(!t?.pron||t.start!==left||t.end<=left)break
       a+=t.pron;left=t.end;j++
     }
     if(right<left){
       const t=byStart.get(right)
       if(!t)break
       b+=t.pron;right=t.end
     }
     if(left===right&&a===b)matches.push([i,j])
   }while(left!==right)
   i=Math.max(i,j-1)
 }
 return matches
}
