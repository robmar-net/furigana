import {han,kana,rubyWord,composeKana,hiragana} from '../offsets.js'
import {requireValid as check} from '../validation.js'
import {formatRuby,sourceFile} from './source.js'

const bytes=1000000,capacity=5000
export const wordLimit=32
const utf8=new TextEncoder()
function trim(s){
 let start=0,end=s.length
 while(start<end&&/[ \t　]/u.test(s[start]))start++
 while(start<end&&/[ \t　]/u.test(s[end-1]))end--
 return s.slice(start,end)
}
const sizeOK=text=>text.length<=bytes&&utf8.encode(text).byteLength<=bytes
const marks=/[\u3099\u309a\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/u

export function entry(surface,value){
 check(typeof surface==='string'&&typeof value==='string','fields')
 const word=trim(surface),reading=hiragana(composeKana(trim(value)))
 const chars=Array.from(word)
 check(chars.length<=wordLimit&&han.test(word)&&rubyWord.test(word),'word')
 for(const [i,c] of chars.entries()){
   if(!marks.test(c))continue
   const prev=chars[i-1]
   check(prev&&(/[\u3099\u309a]/u.test(c)?composeKana(prev+c).length===1:han.test(prev)),'word')
 }
 check(kana.test(reading)&&reading.length<=Math.max(10,8*chars.length),'reading')
 const tail=composeKana(word.match(/[ぁ-ゔー\u3099\u309A]+$/u)?.[0]||'')
 check(reading.endsWith(tail)&&reading.length>tail.length,'ending')
 // 送り仮名を外した後も、既存の自動ルビとして再認識できる長さに限る。
 const ruby=formatRuby(word,reading)
 check(ruby.reading.length<=Math.max(10,8*Array.from(ruby.base).length),'reading')
 return [word,reading]
}

export function dictionaryText(list){
 return Array.from(list,([word,reading])=>word+' '+reading).join('\n')
}

function checked(list){
 check(list.size<=capacity,'count')
 check(sizeOK(dictionaryText(list)),'size')
 return list
}

export function addEntries(list,pairs,replace=false){
 const next=new Map(list)
 let changed=false
 for(const pair of pairs){
   const [word,reading]=entry(...pair)
   if(next.get(word)===reading)continue
   check(!next.has(word)||(replace&&next.get(word)===list.get(word)),'conflict')
   next.set(word,reading)
   changed=true
 }
 return changed?checked(next):list
}

export function parseDictionary(text,decoded=false){
 check(typeof text==='string'&&sizeOK(text),'size')
 // sourceFile の TextDecoder は既に先頭の BOM を一つ消費している。
 if(!decoded&&text.startsWith('\uFEFF'))text=text.slice(1)
 const list=new Map(),lines=new Map(),issues=[]
 let line=0
 for(const raw of text.split(/\r\n?|\n/u)){
   line++
   const row=trim(raw)
   if(!row)continue
   const fields=row.split(/[ \t　]+/u)
   if(fields.length!==2){issues.push({line,reason:'fields'});continue}
   try{
     const [word,reading]=entry(...fields)
     if(list.has(word)){
       if(list.get(word)!==reading)issues.push({line,reason:'conflict',first:lines.get(word)})
     }else{
       check(list.size<capacity,'count')
       list.set(word,reading)
       lines.set(word,line)
     }
   }catch(e){
     if(!e.reason)throw e
     issues.push({line,reason:e.reason})
   }
 }
 if(issues.length)throw Object.assign(Error('rows'),{reason:'rows',issues})
 check(list.size,'empty')
 return checked(list)
}

export async function readDictionary(file){
 let text
 try{text=await sourceFile(file,bytes)}
 catch(e){check(false,e.message==='size'?'size':'encoding')}
 return parseDictionary(text,true)
}
