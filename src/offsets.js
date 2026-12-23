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

export const number=/^[0-9０-９〇零一二三四五六七八九十百千万億兆]+(?:年|月|日)?$/u
export function adjacentSpan(spans,i){
 return i+1<spans.length&&spans[i].line===spans[i+1].line&&spans[i].end===spans[i+1].start
}
export function spanRisk(spans,i,locked){
 const t=spans[i]
 if(t.reading==='?')return 'unknown'
 if(number.test(t.word)||(i>0&&adjacentSpan(spans,i-1)&&number.test(spans[i-1].word)))return 'number'
 if(locked.has(t.line-1)&&spans[i-1]?.line!==t.line)return 'context'
}

const vs=/^[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]$/u
const combining=/^[\u3099\u309A]$/u
const segment=/[\u{10000}-\u{E00FF}\u{E01F0}-\u{10FFFF}][\uFE00-\uFE0F\u{E0100}-\u{E01EF}]*|\s+|(?:[^\u{10000}-\u{10ffff}\s\uFE00-\uFE0F][\uFE00-\uFE0F\u{E0100}-\u{E01EF}]*)+|[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu
const rawPart=/^[\s\uFE00-\uFE0F\u{10000}-\u{10ffff}]/u

// 補助平面の文字と単独の異体字セレクタを分け、異体字セレクタや結合仮名の位置ずれを防ぐ。
export function splitSource(text,tokenize){
 const out=[]
 let at=0
 for(const part of text.match(segment)||[]){
   const chars=Array.from(part)
   if(rawPart.test(part)){
     out.push({word:part,start:at,end:at+chars.length,reading:'?'})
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
     out.push({word,start:at+from,end:at+to,reading:v&&kana.test(v)?v:'?'})
     pos+=len
   }
   at+=chars.length
 }
 return out
}
