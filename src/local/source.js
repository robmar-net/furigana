import {parseFragment} from 'parse5'
import {han,kana} from '../offsets.js'

const excluded=new Set('script style noscript template code pre kbd samp textarea button select input option output form iframe canvas object embed svg math video audio aside nav footer rt rp rtc head title ruby-text xmp plaintext'.split(' '))
export function protectedNode(node){
 const attrs=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]))
 return excluded.has(node.tagName)||['hidden','inert','contenteditable','data-furi-skip'].some(k=>k in attrs)||
  attrs['aria-hidden']?.toLowerCase()==='true'||/(?:display\s*:\s*none|visibility\s*:\s*(?:collapse|hidden)|content-visibility\s*:\s*hidden)/i.test(attrs.style||'')||
  /(?:^|\s)(?:hatena-asin-detail|embed-wrapper|comment-box|entry-footer)(?:\s|$)/.test(attrs.class||'')
}

function baseText(node){
 if(['rt','rp','rtc'].includes(node.tagName)||protectedNode(node))return ''
 return node.nodeName==='#text'?node.value:(node.childNodes||[]).map(baseText).join('')
}
function ensure(ok){if(!ok)throw Error('range')}

function blockEnd(line){
 const hatena=line.trim()
 if(hatena==='>|')return s=>s.trim()==='|<'
 if(/^>\|[^|]*\|$/.test(hatena))return s=>s.trim()==='||<'
 const mark=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
 if(!mark||mark[1][0]==='`'&&mark[2].includes('`'))return
 return s=>{
   const close=s.match(/^ {0,3}(`+|~+)[ \t]*$/)?.[1]
   return close?.[0]===mark[1][0]&&close.length>=mark[1].length
 }
}

// 例示した HTML が後続の本文に影響しないよう、改行と UTF-16 の位置だけを保つ。
export function notationView(raw,ranges=[]){
 let end
 return raw.replace(/[^\r\n]+/g,(line,index)=>{
   const inside=!!end
   if(!inside)end=blockEnd(line)
   if(inside||end){
     if(inside&&end(line))end=null
     ranges.push([index,index+line.length])
     return ' '.repeat(line.length)
   }
   if(/^(?:\s{4}|\t)|[`#*_[\]{}|\\]|https?:|^[-+>!]|<(?!(?:\/?ruby|\/?rt)\b)/i.test(line))
     ranges.push([index,index+line.length])
   return line
 })
}

// 文字参照の展開や改行の正規化が起きても、元の文字列を再直列化しない。
export function parseSource(raw,mode='html'){
 ensure(typeof raw==='string'&&['html','notation','passage'].includes(mode))
 if(new TextEncoder().encode(raw).length>4000000)throw Error('size')
 const lines=[],locked=[],protectedRanges=[]
 let skipped=0,active=false
 const view=mode==='notation'?notationView(raw,protectedRanges):raw
 let next=0
 function overlapsNotation(start,end){
   while(next<protectedRanges.length&&protectedRanges[next][1]<=start)next++
   return next<protectedRanges.length&&protectedRanges[next][0]<end
 }
 function add(line){
   if(line.locked)locked.push(lines.length)
   lines.push(line)
 }
 function visit(n){
   const loc=n.sourceCodeLocation
   if(n.nodeName==='#text'&&loc){
     const chunk=raw.slice(loc.startOffset,loc.endOffset)
     if(!chunk.trim())return
     for(const m of chunk.matchAll(/&(?:#(?:x[\da-f]+|\d+)|[a-z][\da-z]*);?|[^&\r\n]+|&/gi)){
       const start=loc.startOffset+m.index,text=m[0]
       if(!text.trim())continue
       if(text.startsWith('&')||overlapsNotation(start,start+text.length)||/[<>\0]/.test(text)){skipped++;continue}
       add({start,end:start+text.length,text})
     }
     return
   }
   if(n.tagName==='ruby'&&loc){
     const start=loc.startOffset,end=loc.endOffset
     // 除外範囲のルビは、親文字も校正依頼やプレビューに渡さない。
     if(protectedNode(n)||overlapsNotation(start,end)){skipped++;return}
     const value=raw.slice(start,end)
     const match=value.match(/^<ruby class="furigana-auto">([\p{Script=Han}々ぁ-ゖァ-ヶー0-9０-９]+)<rt>([ぁ-ゖー]+)<\/rt><\/ruby>$/u)
     const owned=!!(match&&han.test(match[1])&&loc.endTag)
     add({start,end,text:owned?match[1]:baseText(n),locked:true,owned,reading:owned?match[2]:null})
     return
   }
   if(protectedNode(n)){
     if(['script','iframe','object','embed','style'].includes(n.tagName))active=true
     skipped++
     return
   }
   for(const child of n.childNodes||[])visit(child)
 }
 visit(parseFragment(view,{sourceCodeLocationInfo:true}))
 let end=0
 for(const line of lines){
   ensure(line.start>=end&&line.end<=raw.length)
   end=line.end
 }
 if(lines.reduce((sum,l)=>sum+l.text.length,0)>100000)throw Error('size')
 return {raw,mode,lines,text:lines.map(l=>l.text),locked,skipped,active:active||/\son[a-z]+\s*=|javascript\s*:/i.test(view)}
}

export function formatRuby(word,reading){
 if(reading===null)return {base:word,tail:'',html:word}
 ensure(han.test(word)&&/^[\p{Script=Han}々ぁ-ゖァ-ヶー0-9０-９]+$/u.test(word)&&typeof reading==='string'&&kana.test(reading)&&reading.length<=Math.max(10,8*Array.from(word).length))
 let base=word,k=reading
 while(k.length>1&&/[ぁ-ゖー]$/u.test(base)&&k.endsWith(base.at(-1))){
   base=base.slice(0,-1)
   k=k.slice(0,-1)
 }
 const tail=word.slice(base.length)
 return {base,reading:k,tail,html:'<ruby class="furigana-auto">'+base+'<rt>'+k+'</rt></ruby>'+tail}
}
export function applyEdits(doc,edits){
 const parts=[]
 let cursor=0
 const maps=new Map()
 for(const {line,start,end,word,reading} of edits){
   const l=doc.lines[line]
   ensure(l&&(!l.locked||l.owned)&&Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>start)
   if(!maps.has(line)){
     const bounds=[0]
     for(const c of l.text)bounds.push(bounds.at(-1)+c.length)
     maps.set(line,bounds)
   }
   const offsets=maps.get(line)
   ensure(end<offsets.length&&l.text.slice(offsets[start],offsets[end])===word)
   if(l.owned)ensure(start===0&&word===l.text)
   const a=l.start+offsets[start],b=l.owned?l.end:l.start+offsets[end]
   ensure(a>=cursor&&(l.owned||doc.raw.slice(a,b)===word))
   parts.push(doc.raw.slice(cursor,a),formatRuby(word,reading).html)
   cursor=b
 }
 return parts.join('')+doc.raw.slice(cursor)
}
export function removeGenerated(doc){
 return applyEdits(doc,doc.lines.flatMap((l,line)=>l.owned?[{line,start:0,end:Array.from(l.text).length,word:l.text,reading:null}]:[]))
}
