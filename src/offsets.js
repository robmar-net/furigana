export function hiragana(s){
 return s?.replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96))
}
export const han=/[\p{Script=Han}々]/u
export const kana=/^[ぁ-ゖー]+$/u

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

// 補助平面の文字を辞書に渡す前に分け、後続の文字の位置ずれを防ぐ。
export function splitSource(text,tokenize,details){
 const out=[]
 let at=0
 for(const part of text.match(/[^\u{10000}-\u{10ffff}\s]+|[\u{10000}-\u{10ffff}]|\s+/gu)||[]){
   const tokens=/^\s|^[\u{10000}-\u{10ffff}]/u.test(part)?[{surface_form:part}]:tokenize(part)
   if(tokens.map(t=>t.surface_form).join('')!==part)throw Error('alignment')
   for(const t of tokens){
     const word=t.surface_form,end=at+Array.from(word).length
     const v=hiragana(t.reading)
     const p=hiragana(t.pronunciation)
     details?.push(t)
     out.push({word,start:at,end,reading:v&&kana.test(v)?v:'?',pron:p&&kana.test(p)?p:null})
     at=end
   }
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
