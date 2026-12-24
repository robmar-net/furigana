import {parseFragment} from 'parse5'
import {han,kana,rubyWord,composeKana} from '../offsets.js'

const excluded=new Set('script style noscript template code pre kbd samp textarea button select input option output form iframe canvas object embed svg math video audio aside nav footer rt rp rtc head title ruby-text xmp plaintext'.split(' '))
export function protectedNode(node){
 const attrs=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]))
 return excluded.has(node.tagName)||['hidden','inert','contenteditable','data-furi-skip'].some(k=>k in attrs)||
  attrs['aria-hidden']?.toLowerCase()==='true'||/(?:display\s*:\s*none|visibility\s*:\s*(?:collapse|hidden)|content-visibility\s*:\s*hidden)/i.test(attrs.style||'')||
  /(?:^|\s)(?:hatena-asin-detail|embed-wrapper|comment-box|entry-footer)(?:\s|$)/.test(attrs.class||'')
}

function baseText(node){
 const out=[],stack=[node]
 while(stack.length){
   const n=stack.pop()
   if(['rt','rp','rtc'].includes(n.tagName)||protectedNode(n))continue
   if(n.nodeName==='#text')out.push(n.value)
   else if(n.childNodes)for(let i=n.childNodes.length-1;i>=0;i--)stack.push(n.childNodes[i])
 }
 return out.join('')
}
function ensure(ok){if(!ok)throw Error('range')}

function blockEnd(line){
 const hatena=line.trim()
 if(hatena==='>|')return s=>/(?:^|[^|])\|<[ \t]*$/.test(s)
 if(/^>\|[a-z0-9_+#.-]*\|$/i.test(hatena))return s=>/\|\|<[ \t]*$/.test(s)
 const mark=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
 if(!mark||mark[2].includes(mark[1][0]))return
 return s=>{
   const close=s.match(/^ {0,3}(`+|~+)[ \t]*$/)?.[1]
   return close?.[0]===mark[1][0]&&close.length>=mark[1].length
 }
}

const tagHead=/<\/?[a-z][a-z0-9:-]*(?=[\s/>])/iy
const looseTagHead=/<\/?[a-z][^\s/>]*(?=[\s/>])/iy

// HTML タグとコメントの範囲を線形時間で拾う（パック検査の禁止並びを避けて -- を分けて照合する）。
function htmlTags(text,loose=false){
 const lastGt=text.lastIndexOf('>')
 if(lastGt===-1)return []
 const tags=[],head=loose?looseTagHead:tagHead
 let noCommentEnd=false
 for(let i=0;i<lastGt;i++){
   if(text[i]!=='<')continue
   if(text[i+1]==='!'){
     if(text.startsWith('--',i+2)){
       if(text[i+4]==='>'){tags.push([i,i+5]);i+=4;continue}
       if(text.startsWith('->',i+4)){tags.push([i,i+6]);i+=5;continue}
       if(noCommentEnd)continue
       const end=text.indexOf('-->',i+4)
       if(end!==-1){tags.push([i,end+3]);i=end+2}
       else noCommentEnd=true
       continue
     }
     if(loose){
       const end=text.indexOf('>',i+2)
       tags.push([i,end+1])
       i=end
     }
     continue
   }
   if(loose&&text[i+1]==='/'&&text[i+2]==='>'){tags.push([i,i+3]);i+=2;continue}
   head.lastIndex=i
   const m=head.exec(text)
   if(!m)continue
   let j=m.index+m[0].length,afterEq=false,unquoted=false
   while(j<=lastGt){
     const ch=text[j]
     if(ch==='>'){tags.push([i,j+1]);break}
     if(afterEq){
       if(ch==='"'||ch==="'"){
         const close=text.indexOf(ch,j+1)
         if(close===-1)break
         j=close
         afterEq=false
       }else if(!/\s/.test(ch)){afterEq=false;unquoted=true}
     }else if(unquoted){
       if(/\s/.test(ch))unquoted=false
     }else if(ch==='=')afterEq=true
     j++
   }
   i=j
 }
 return tags
}
function inTag(pos,tags){
 let lo=0,hi=tags.length-1
 while(lo<=hi){
   const mid=(lo+hi)>>1,[a,b]=tags[mid]
   if(pos<a)hi=mid-1
   else if(pos>=b)lo=mid+1
   else return true
 }
 return false
}

const fIdHead=/\[f:id:[\w-]+:/y

function maskMacros(view,index,tags,ranges,allowQuote){
 if(!view.includes('[')||!view.includes(']'))return view
 const parts=[]
 let outPos=0,from=0,close=-1,nextQuote=allowQuote?Infinity:-1
 while(from<view.length){
   const open=view.indexOf('[',from)
   if(open===-1)break
   if(close<=open){
     close=view.indexOf(']',open+1)
     if(close===-1)break
   }
   if(nextQuote<open){
     nextQuote=view.indexOf('"',open+1)
     if(nextQuote===-1)nextQuote=Infinity
   }
   if(nextQuote<close){
     from=nextQuote+1
     continue
   }
   let pos=open
   while(pos<close){
     const nextOpen=view.indexOf('[',pos+1)
     const limit=nextOpen===-1?Infinity:nextOpen
     if(!inTag(pos,tags)){
       let matched=false
       const p=view.slice(pos,pos+11).toLowerCase()
       if(p.startsWith('[f:id:')){
         fIdHead.lastIndex=pos
         const fm=fIdHead.exec(view)
         if(fm&&pos+fm[0].length<close&&limit>close)matched=true
       }else if(p.startsWith('[tex:')&&pos+5<close)matched=true
       else if(p==='[url:title='&&pos+11<close)matched=true
       else{
         const len=p.startsWith('[https://')?9:p.startsWith('[http://')?8:0
         if(len&&pos+len<close&&!/[\s:]/.test(view[pos+len])){
           let k=pos+len+1
           while(k<close&&view[k]!==':'&&!/\s/.test(view[k]))k++
           if(k===close||view[k]===':')matched=true
         }
       }
       if(matched){
         parts.push(view.slice(outPos,pos),' '.repeat(close+1-pos))
         ranges.push([index+pos,index+close+1])
         outPos=close+1
         break
       }
     }
     pos=limit
   }
   from=close+1
 }
 return parts.length?parts.join('')+view.slice(outPos):view
}

// HTML モードでもタグ外の一行はてなマクロを空白で隠し、UTF-16 位置を保つ。
export function hatenaView(raw,ranges=[]){
 return raw.replace(/[^\r\n]+|\r\n?|\n/g,(line,index)=>{
   if(line[0]==='\r'||line[0]==='\n'||!line.includes('['))return line
   return maskMacros(line,index,htmlTags(line),ranges,false)
 })
}

const structuralLine=/^(?: {0,3}(?:[-*_][ \t]*){3,}|\|?(?:[ \t]*:?-{2,}:?[ \t]*\|)+[ \t]*:?-{2,}:?[ \t]*\|?[ \t]*| {0,3}\[[^\]]+\]:[ \t]+\S.*)$/
const hatenaHead=/^\*{1,3}(?!\*)(?:[a-z0-9_-]+\*)?(?:\[[^\]\r\n]+\](?!\())*[ \t]*/i
const hatenaList=/^[-+]{1,3}(?![0-9０-９-+>])[ \t]*/
const mdPrefix=/^(?: {0,3}>[ \t]?)*(?: {0,3}(?:#{1,6}[ \t]+|(?:[-+*]|\d+[.)])[ \t]+))?/
const inlineCode=/(`+)[^\r\n]*?\1/y

// インラインコードとバックスラッシュ脱出（\< や \` など）を線形時間で空白化する。
function maskCodeAndEscapes(view,index,ranges){
 if(!view.includes('`')&&!view.includes('\\'))return view
 const parts=[]
 let outPos=0,i=0,noMoreTicks=false
 while(i<view.length){
   const ch=view[i]
   if(ch==='\\'){
     const next=view[i+1]
     if(next==='\\'){i+=2;continue}
     if(next==='<'||next==='`'||next==='['||next===']'||next==='*'){
       parts.push(view.slice(outPos,i),'  ')
       ranges.push([index+i,index+i+2])
       outPos=i+=2
       continue
     }
     i++
     continue
   }
   if(ch==='`'&&!noMoreTicks){
     if(view.indexOf('`',i+1)===-1){noMoreTicks=true;i++;continue}
     inlineCode.lastIndex=i
     const m=inlineCode.exec(view)
     if(m){
       const close=i+m[0].length
       parts.push(view.slice(outPos,i),' '.repeat(m[0].length))
       ranges.push([index+i,index+close])
       outPos=i=close
       continue
     }
     while(view[i]==='`')i++
     continue
   }
   i++
 }
 return parts.length?parts.join('')+view.slice(outPos):view
}

function maskLinks(view,index,tags,ranges,image){
 if(!view.includes('](')||!view.includes(')'))return view
 const parts=[]
 let outPos=0,cursor=0,nextClose=-1
 while(cursor<view.length){
   const mid=view.indexOf('](',cursor)
   if(mid===-1)break
   if(nextClose<mid+2)nextClose=view.indexOf(')',mid+2)
   if(nextClose===-1)break
   let open=-1
   for(let k=mid-1;k>=cursor;k--){
     if(view[k]==='['){open=k;break}
     if(view[k]===']')break
   }
   const end=nextClose
   if(open!==-1&&end>mid+2){
     if(image){
       if(open>outPos&&view[open-1]==='!'&&!inTag(open-1,tags)&&!inTag(end,tags)){
         const start=open-1
         parts.push(view.slice(outPos,start),' '.repeat(end+1-start))
         ranges.push([index+start,index+end+1])
         outPos=cursor=end+1
         continue
       }
     }else if(open+1<mid&&!inTag(open,tags)&&!inTag(mid,tags)&&!inTag(end,tags)){
       parts.push(view.slice(outPos,open),' ',view.slice(open+1,mid),' '.repeat(end+1-mid))
       ranges.push([index+open,index+open+1],[index+mid,index+end+1])
       outPos=cursor=end+1
       continue
     }
   }
   cursor=mid+2
 }
 return parts.length?parts.join('')+view.slice(outPos):view
}

// 記法やコードの装飾だけを空白に置き換え、改行と UTF-16 位置を崩さず本文を残す。
export function notationView(raw,ranges=[]){
 let end,open,openLine=0,number=1
 const out=raw.replace(/[^\r\n]+|\r\n?|\n/g,(line,index)=>{
   if(line[0]==='\r'||line[0]==='\n'){number++;return line}
   const inside=!!end
   if(!inside)end=blockEnd(line)
   if(inside||end){
     const entry=[index,index+line.length]
     ranges.push(entry)
     if(!inside){open=entry;openLine=number}
     else if(end(line)){end=null;open=null}
     return ' '.repeat(line.length)
   }
   if(/^(?: {4}|\t)/.test(line)&&line.trim()){
     ranges.push([index,index+line.length,number])
     return ' '.repeat(line.length)
   }
   if(structuralLine.test(line)){
     ranges.push([index,index+line.length])
     return ' '.repeat(line.length)
   }
   let view=line
   const mask=(from,to,num)=>{
     if(to<=from)return
     view=view.slice(0,from)+' '.repeat(to-from)+view.slice(to)
     ranges.push(num?[index+from,index+to,num]:[index+from,index+to])
   }
   const prefix=(line.match(hatenaHead)?.[0]||line.match(hatenaList)?.[0]||line.match(mdPrefix)?.[0])||''
   if(prefix)mask(0,prefix.length)
   view=maskCodeAndEscapes(view,index,ranges)
   let tags=htmlTags(view)
   const before=view
   view=maskMacros(view,index,tags,ranges,true)
   if(view.includes('[f:id:'))for(const m of view.matchAll(/\[f:id:/g)){
     if(inTag(m.index,tags))continue
     mask(m.index,view.length,number)
     break
   }
   if(view!==before)tags=htmlTags(view)
   view=maskLinks(view,index,tags,ranges,true)
   view=maskLinks(view,index,tags,ranges,false)
   if(view.includes('://'))view=view.replace(/https?:\/\/[^\s<>"'()[\]]+/gi,(value,offset)=>{
     if(inTag(offset,tags))return value
     ranges.push([index+offset,index+offset+value.length])
     return ' '.repeat(value.length)
   })
   const pipes=[]
   if(view.includes('|'))for(let i=0;i<view.length;i++)if(view[i]==='|'&&!inTag(i,tags))pipes.push(i)
   if(pipes.length&&(/^ {0,3}\|/.test(line)||pipes.length>=2)){
     const parts=[]
     let pos=0
     for(const p of pipes){
       parts.push(view.slice(pos,p),' ')
       ranges.push([index+p,index+p+1])
       pos=p+1
     }
     view=parts.join('')+view.slice(pos)
   }
   return view
 })
 if(end&&open)open.push(openLine)
 return out
}

const strongNotationSigns=[
 /^ {0,3}(?:`{3,}[^`\r\n]*|~{3,}[^~\r\n]*)$/m,
 /^[ \t]*>\|(?:[a-z0-9_+#.-]*\|)?[ \t]*$/im,
 /^ {0,3}#{1,6}[ \t]+\S/m,
 /^\*{1,3}(?!\*)(?:[a-z0-9_-]+\*)?(?:\[[^\]\r\n]+\](?!\())*[^\s*]/im
]
const htmlCodeOpen=/<(?:!|(pre|code|script|style|textarea)(?=[\s/>]))/gi
const htmlBlockTag=/<(?:p|div|article|section|blockquote|ul|ol|table|h[1-6])(?=[\s/>])/i
const texStart=/\[tex:/gi
const mdLinkMid=/\]\(https?:\/\//gi

// HTML のコード要素・スクリプト・コメント内にある記号を記法と誤認しないよう空白に置き換える（禁止並びを避けて -- を分ける）。
function stripHtmlCode(raw){
 if(!raw.includes('<'))return raw
 htmlCodeOpen.lastIndex=0
 const parts=[]
 let outPos=0,m
 while((m=htmlCodeOpen.exec(raw))){
   const start=m.index,tag=m[1]?.toLowerCase()
   let end=-1
   if(!tag){
     if(!raw.startsWith('--',start+2))continue
     if(raw[start+4]==='>')end=start+5
     else if(raw.startsWith('->',start+4))end=start+6
     else{
       const c=raw.indexOf('--'+'>',start+4)
       end=c===-1?raw.length:c+3
     }
   }else{
     const gt=raw.indexOf('>',start+tag.length+1)
     if(gt===-1)break
     const closeRe=new RegExp('</'+tag+'(?=[\\s>])','gi')
     closeRe.lastIndex=gt+1
     const cm=closeRe.exec(raw)
     if(!cm)end=raw.length
     else{
       const cgt=raw.indexOf('>',cm.index+tag.length+2)
       end=cgt===-1?raw.length:cgt+1
     }
   }
   parts.push(raw.slice(outPos,start),' ')
   outPos=htmlCodeOpen.lastIndex=end
 }
 return parts.length?parts.join('')+raw.slice(outPos):raw
}
function hasTex(raw){
 texStart.lastIndex=0
 let m
 while((m=texStart.exec(raw))){
   const start=m.index+5
   if(start>=raw.length)return false
   if(raw[start]===']'||raw[start]==='\r'||raw[start]==='\n')continue
   let j=start+1
   while(j<raw.length&&raw[j]!==']'&&raw[j]!=='\r'&&raw[j]!=='\n')j++
   if(j<raw.length&&raw[j]===']')return true
   texStart.lastIndex=j
 }
 return false
}
function hasMdLink(raw){
 mdLinkMid.lastIndex=0
 let m,knownClose=-1
 while((m=mdLinkMid.exec(raw))){
   const mid=m.index,urlStart=mid+m[0].length
   let j=urlStart
   if(urlStart<knownClose)j=knownClose
   else{
     while(j<raw.length&&!/[\s)\r\n]/.test(raw[j]))j++
     knownClose=j<raw.length&&raw[j]===')'?j:-1
   }
   if(j>urlStart&&j<raw.length&&raw[j]===')'){
     let k=mid-1
     while(k>=0&&raw[k]!=='['&&raw[k]!==']'&&raw[k]!=='\r'&&raw[k]!=='\n')k--
     if(k>=0&&raw[k]==='['&&k+1<mid)return true
   }else if(j>mdLinkMid.lastIndex)mdLinkMid.lastIndex=j
 }
 return false
}
export function detectNotation(raw){
 if(typeof raw!=='string'||!raw)return false
 const clean=stripHtmlCode(raw)
 if(strongNotationSigns.some(re=>re.test(clean))||hasMdLink(clean))return true
 return !htmlBlockTag.test(clean)&&(/\[f:id:[\w-]+:/.test(clean)||hasTex(clean))
}

function ownedRuby(node){
 const cls=(node.attrs||[]).find(a=>a.name==='class')?.value||''
 if(!cls.split(/\s+/).includes('furigana-auto')||!node.sourceCodeLocation?.endTag)return null
 let base='',rt=null,afterMeta=false
 for(const child of node.childNodes||[]){
   if(child.nodeName==='#text'){
     if(afterMeta){if(child.value.trim())return null}
     else base+=child.value
   }else if(child.tagName==='rt'){
     if(rt||!child.sourceCodeLocation?.endTag)return null
     rt=child
     afterMeta=true
   }else if(child.tagName==='rp'){
     if((child.childNodes||[]).some(c=>c.nodeName!=='#text'))return null
     afterMeta=true
   }else return null
 }
 if(!rt||(rt.childNodes||[]).some(c=>c.nodeName!=='#text'))return null
 base=base.trim()
 const reading=(rt.childNodes||[]).map(c=>c.value).join('').trim()
 if(!han.test(base)||!rubyWord.test(base)||!kana.test(reading)||reading.length>Math.max(10,8*Array.from(base).length))return null
 return {base,reading}
}

const textToken=/&(?:#(?:x[\da-f]+|\d+)|[a-z][\da-z]*);|[^&\r\n<>\0]+|[&<>\0]/gi
const utf8=new TextEncoder()

export async function sourceFile(file,max=4000000){
 if(!file||file.size>max)throw Error('size')
 const bytes=await file.arrayBuffer()
 if(bytes.byteLength>max)throw Error('size')
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
}

// 文字参照の展開や改行の正規化が起きても、元の文字列を再直列化しない。
export function parseSource(raw,mode='html'){
 ensure(typeof raw==='string'&&['html','notation'].includes(mode))
 if(raw.length>4000000||utf8.encode(raw).length>4000000)throw Error('size')
 const lines=[],locked=[],protectedRanges=[],omissions=[]
 let skipped=0
 const view=mode==='notation'?notationView(raw,protectedRanges):hatenaView(raw,protectedRanges)
 protectedRanges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]||(b[2]||0)-(a[2]||0))
 let kept=0
 for(const r of protectedRanges){
   if(kept&&r[0]<protectedRanges[kept-1][1]){
     protectedRanges[kept-1][1]=Math.max(protectedRanges[kept-1][1],r[1])
     if(!protectedRanges[kept-1][2]&&r[2])protectedRanges[kept-1][2]=r[2]
   }else protectedRanges[kept++]=r
 }
 protectedRanges.length=kept
 let next=0
 function overlapsNotation(start,end){
   while(next<protectedRanges.length&&protectedRanges[next][1]<=start)next++
   return next<protectedRanges.length&&protectedRanges[next][0]<end
 }
 function add(line){
   if(line.locked)locked.push(lines.length)
   lines.push(line)
 }
 const seenOmissions=new Set()
 function omitted(range){
   const number=range[2]
   if(!number||seenOmissions.has(number))return
   seenOmissions.add(number)
   omissions.push({number,sample:''})
 }
 function emitText(base,part){
   for(const m of part.matchAll(textToken)){
     const start=base+m.index,text=m[0]
     if(!text.trim())continue
     if(text.startsWith('&')||/[<>\0]/.test(text)){skipped++;continue}
     add({start,end:start+text.length,text})
   }
 }
 function emitRange(start,end){
   while(start<end&&overlapsNotation(start,end)){
     const [a,b]=protectedRanges[next]
     if(start<a)emitText(start,raw.slice(start,a))
     skipped++
     start=b
   }
   if(start<end)emitText(start,raw.slice(start,end))
 }
 // 深い入れ子や table での foster parenting に対応するため、非再帰で集めて開始位置順に処理する。
 const items=[],nodeStarts=[],excludedRanges=[]
 const stack=[parseFragment(view,{sourceCodeLocationInfo:true})]
 while(stack.length){
   const n=stack.pop()
   const loc=n.sourceCodeLocation
   if(n.nodeName==='#text'){
     if(loc)items.push({kind:'text',start:loc.startOffset,end:loc.endOffset})
     continue
   }
   if(loc){
     nodeStarts.push(loc.startOffset)
     if(loc.endTag)nodeStarts.push(loc.endTag.startOffset)
   }
   if(n.nodeName==='#comment'){
     if(loc)excludedRanges.push([loc.startOffset,loc.endOffset])
     continue
   }
   if(protectedNode(n)){
     if(loc)excludedRanges.push([loc.startOffset,loc.endOffset])
     skipped++
     continue
   }
   if(n.tagName==='ruby'){
     if(loc)items.push({kind:'ruby',start:loc.startOffset,end:loc.endOffset,node:n})
     continue
   }
   if(n.childNodes)for(let i=n.childNodes.length-1;i>=0;i--)stack.push(n.childNodes[i])
 }
 nodeStarts.sort((a,b)=>a-b)
 function firstNodeAfter(pos){
   let lo=0,hi=nodeStarts.length
   while(lo<hi){
     const mid=(lo+hi)>>1
     if(nodeStarts[mid]<=pos)lo=mid+1
     else hi=mid
   }
   return lo<nodeStarts.length?nodeStarts[lo]:Infinity
 }
 items.sort((a,b)=>a.start-b.start||a.end-b.end)
 let cursor=0
 for(const item of items){
   if(item.kind==='text'){
     let start=item.start,end=item.end
     // foster parenting で後続の文字列が結合され他要素をまたいだ場合は、要素手前で切る。
     const cut=firstNodeAfter(start)
     if(cut<end){end=cut;skipped++}
     if(end<=cursor)continue
     if(start<cursor)start=cursor
     // parse5 が無視タグを #text に結合した場合は、記法保護で分断する前に view 全体からタグを除く。
     const chunk=view.slice(start,end)
     const tags=chunk.includes('<')?htmlTags(chunk,true):[]
     if(!tags.length)emitRange(start,end)
     else{
       let pos=0
       for(const [a,b] of tags){
         if(a>pos)emitRange(start+pos,start+a)
         skipped++
         pos=b
       }
       if(pos<chunk.length)emitRange(start+pos,end)
     }
     cursor=Math.max(cursor,end)
     continue
   }
   const {start,end,node}=item
   if(start<cursor){skipped++;continue}
   if(overlapsNotation(start,end)){
     skipped++
     cursor=end
     continue
   }
   const owned=ownedRuby(node)
   if(owned){
     add({start,end,text:owned.base,locked:true,owned:true,reading:owned.reading})
   }else{
     const text=baseText(node)
     if(!text.trim())skipped++
     else add({start,end,text,locked:true,owned:false,reading:null})
   }
   cursor=end
 }
 excludedRanges.sort((a,b)=>a[0]-b[0]||b[1]-a[1])
 let exKept=0
 for(const r of excludedRanges){
   if(exKept&&r[1]<=excludedRanges[exKept-1][1])continue
   excludedRanges[exKept++]=r
 }
 excludedRanges.length=exKept
 let ex=0
 for(const range of protectedRanges){
   if(!range[2])continue
   while(ex<excludedRanges.length&&excludedRanges[ex][1]<range[1])ex++
   if(ex<excludedRanges.length&&excludedRanges[ex][0]<=range[0])continue
   omitted(range)
 }
 omissions.sort((a,b)=>a.number-b.number)
 let end=0
 for(const line of lines){
   ensure(line.start>=end&&line.end<=raw.length)
   end=line.end
 }
 if(lines.reduce((sum,l)=>sum+l.text.length,0)>100000)throw Error('size')
 return {raw,mode,lines,text:lines.map(l=>l.text),locked,skipped,omissions}
}

export function formatRuby(word,reading){
 if(reading===null)return {base:word,tail:'',html:word}
 ensure(typeof word==='string'&&han.test(word)&&rubyWord.test(word)&&typeof reading==='string'&&kana.test(reading)&&reading.length<=Math.max(10,8*Array.from(word).length))
 let base=word,k=reading
 while(k.length>1){
   const pair=base.match(/([ぁ-ゔ])([\u3099\u309A])$/u)
   if(pair){
     const composed=composeKana(pair[0])
     if(composed.length===1&&k.endsWith(composed)){base=base.slice(0,-pair[0].length);k=k.slice(0,-1);continue}
     break
   }
   if(/[ぁ-ゔー]$/u.test(base)&&k.endsWith(base.at(-1))){
     base=base.slice(0,-1)
     k=k.slice(0,-1)
     continue
   }
   break
 }
 const tail=word.slice(base.length)
 return {base,reading:k,tail,html:'<ruby class="furigana-auto">'+base+'<rt>'+k+'</rt></ruby>'+tail}
}
export function checkEdit(doc,edit,maps=new Map()){
 ensure(edit&&typeof edit==='object')
 const {line,start,end,word,reading}=edit
 const l=Number.isSafeInteger(line)?doc.lines[line]:null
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
 ensure(l.owned||doc.raw.slice(a,b)===word)
 return {a,b,html:formatRuby(word,reading).html}
}
export function applyEdits(doc,edits){
 const parts=[]
 let cursor=0
 const maps=new Map()
 for(const edit of edits){
   const {a,b,html}=checkEdit(doc,edit,maps)
   ensure(a>=cursor)
   parts.push(doc.raw.slice(cursor,a),html)
   cursor=b
 }
 return parts.join('')+doc.raw.slice(cursor)
}
export function removeGenerated(doc){
 return applyEdits(doc,doc.lines.flatMap((l,line)=>l.owned?[{line,start:0,end:Array.from(l.text).length,word:l.text,reading:null}]:[]))
}
