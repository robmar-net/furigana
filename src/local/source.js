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

// 一行で閉じ、属性の境界を判断できる写真だけを扱う。
const photo=/\[f:id:[\w-]+:\d{14}[a-z]?(?::(?:image|plain|left|right|[wh]\d+|(?:alt|title)=[^:[\]\\\r\n]*))*\]/g

// 例示した HTML が後続の本文に影響しないよう、改行と UTF-16 の位置だけを保つ。
export function notationView(raw,ranges=[]){
 let end,number=1
 return raw.replace(/[^\r\n]+|\r\n?|\n/g,(line,index)=>{
   if(line[0]==='\r'||line[0]==='\n'){number++;return line}
   const inside=!!end
   if(!inside)end=blockEnd(line)
   if(inside||end){
     if(inside&&end(line))end=null
     ranges.push([index,index+line.length])
     return ' '.repeat(line.length)
   }
   const images=[]
   const view=line.replace(photo,(value,offset)=>{
     images.push([index+offset,index+offset+value.length])
     return 'x'.repeat(value.length)
   })
   if(/^(?:\s{4}|\t)|[`#*_[\]{}|\\]|https?:|^[-+>!]|<(?!(?:\/?ruby|\/?rt)\b)/i.test(view))
     ranges.push([index,index+line.length,number])
   else for(const image of images)ranges.push(image)
   return view
 })
}

// 文字参照の展開や改行の正規化が起きても、元の文字列を再直列化しない。
export function parseSource(raw,mode='html'){
 ensure(typeof raw==='string'&&['html','notation','passage'].includes(mode))
 if(new TextEncoder().encode(raw).length>4000000)throw Error('size')
 const lines=[],locked=[],protectedRanges=[],omissions=[]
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
 function omitted(range){
   const [start,end,number]=range
   if(!number||omissions.at(-1)?.number===number)return
   // 安全に切り分けられる見出しやリンクの後の本文だけを抜粋する。
   const value=raw.slice(start,end)
   const visible=value.match(/^(?:#{1,6}\s|[-+]\s|\[f:id:[^\[\]<>\\]+\]|\[[^[\]]*\]\(https?:\/\/[^\s()]+\))([^<>&`[\]{}|\\*]+)$/)?.[1]
   const sample=visible?Array.from(visible.trim().slice(0,160)).slice(0,64).join(''):''
   omissions.push({number,sample})
 }
 function addText(offset,end){
   const chunk=raw.slice(offset,end)
   for(const m of chunk.matchAll(/&(?:#(?:x[\da-f]+|\d+)|[a-z][\da-z]*);?|[^&\r\n]+|&/gi)){
     const start=offset+m.index,text=m[0]
     if(!text.trim())continue
     if(text.startsWith('&')||/[<>\0]/.test(text)){skipped++;continue}
     add({start,end:start+text.length,text})
   }
 }
 function visit(n){
   const loc=n.sourceCodeLocation
   if(n.nodeName==='#text'&&loc){
     // 一つのテキストノードでも、写真の前後は別々の編集範囲にする。
     let start=loc.startOffset
     while(start<loc.endOffset&&overlapsNotation(start,loc.endOffset)){
       const [a,b]=protectedRanges[next]
       omitted(protectedRanges[next])
       if(start<a)addText(start,a)
       skipped++
       start=b
     }
     if(start<loc.endOffset)addText(start,loc.endOffset)
     return
   }
   if(n.tagName==='ruby'&&loc){
     const start=loc.startOffset,end=loc.endOffset
     // 除外範囲のルビは、親文字も校正依頼やプレビューに渡さない。
     if(protectedNode(n)){skipped++;return}
     if(overlapsNotation(start,end)){omitted(protectedRanges[next]);skipped++;return}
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
 return {raw,mode,lines,text:lines.map(l=>l.text),locked,skipped,omissions,active:active||/\son[a-z]+\s*=|javascript\s*:/i.test(view)}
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
