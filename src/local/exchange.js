import * as en from './instructions-en.js'
import * as ja from './instructions-ja.js'
import {requireValid as check} from '../validation.js'

const utf8=new TextEncoder()
const markers=[['〈','〉'],['⟪','⟫'],['⟦','⟧'],['⦃','⦄']]
const isTuple=d=>Array.isArray(d)&&d.length===3&&Array.isArray(d[2])

async function identify(identity){
 const bytes=await crypto.subtle.digest('SHA-256',utf8.encode(identity))
 const hex=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
 return {code:'L1-'+hex.slice(0,24),end:hex.slice(-20)}
}

// 3 または 4 個のバッククォートで囲まれたブロックを同じ長さの閉じフェンスだけで線形抽出する。
function extractFences(text){
 const blocks=[],closed={3:true,4:true}
 let i=0,coversAll=false
 while(i<text.length){
   const tick=text.indexOf('```',i)
   if(tick===-1)break
   let runEnd=tick+3
   while(runEnd<text.length&&text[runEnd]==='`')runEnd++
   const n=runEnd-tick
   if((n!==3&&n!==4)||!closed[n]){i=runEnd;continue}
   let bodyStart=runEnd
   while(bodyStart<text.length&&(text[bodyStart]===' '||text[bodyStart]==='\t'))bodyStart++
   const tag=text.slice(bodyStart,bodyStart+16).match(/^(?:json|txt|text)(?=[\s\[［])/i)
   if(tag){
     bodyStart+=tag[0].length
     while(bodyStart<text.length&&(text[bodyStart]===' '||text[bodyStart]==='\t'))bodyStart++
   }
   if(text[bodyStart]==='\n')bodyStart++
   const needle='`'.repeat(n)
   let search=bodyStart,close=-1
   while(search<text.length){
     const pos=text.indexOf(needle,search)
     if(pos===-1)break
     let end=pos+n
     while(end<text.length&&text[end]==='`')end++
     if(end-pos===n){close=pos;break}
     search=end
   }
   if(close===-1){closed[n]=false;i=runEnd;continue}
   blocks.push(text.slice(bodyStart,close))
   if(tick===0&&close+n===text.length)coversAll=true
   i=close+n
 }
 return {blocks,coversAll}
}

// 文字列外だけの全角角括弧を半角へ正規化しつつ、対応する配列末尾まで共有予算内で線形に走査する。
function scanArray(src,start,budget){
 const parts=[]
 let chunk=start,inString=false,escaped=false,depth=0
 for(let i=start;i<src.length;i++){
   if(budget.left<=0)return null
   budget.left--
   const ch=src[i]
   if(inString){
     if(escaped)escaped=false
     else if(ch==='\\')escaped=true
     else if(ch==='"')inString=false
     continue
   }
   if(ch==='"'){inString=true;continue}
   if(ch==='['||ch==='［'){
     if(++depth>8)return null
     if(ch==='［'){parts.push(src.slice(chunk,i),'[');chunk=i+1}
     continue
   }
   if(ch===']'||ch==='］'){
     depth--
     if(ch==='］'){parts.push(src.slice(chunk,i),']');chunk=i+1}
     if(depth===0){
       const slice=parts.length?parts.join('')+src.slice(chunk,i+1):src.slice(start,i+1)
       return {slice,end:i+1}
     }
     if(depth<0)return null
   }
 }
 return null
}

function extractReply(input,code,end){
 const normalized=input.replace(/\r\n?/g,'\n').trim()
 const {blocks,coversAll}=extractFences(normalized)
 const sources=coversAll?blocks:[...blocks,normalized]
 const budget={left:Math.max(normalized.length*4,262144)}
 const seen=new Map()
 const collect=slice=>{
   try{
     const d=JSON.parse(slice)
     if(!isTuple(d))return false
     const key=JSON.stringify(d)
     if(!seen.has(key))seen.set(key,d)
     return true
   }catch{return false}
 }
 for(const raw of sources){
   if(budget.left<=0)break
   const src=raw.trim()
   if(!src)continue
   let parsedUntil=0,triedZero=false
   if(src[0]==='['||src[0]==='［'){
     triedZero=true
     const direct=scanArray(src,0,budget)
     if(direct&&collect(direct.slice))parsedUntil=direct.end
   }
   if(parsedUntil>=src.length)continue
   const startRe=/[[［]\s*"/gu
   let attempts=0,m
   while(budget.left>0&&attempts<256&&(m=startRe.exec(src))){
     if(m.index<parsedUntil||(triedZero&&m.index===0))continue
     attempts++
     const res=scanArray(src,m.index,budget)
     if(res&&collect(res.slice))parsedUntil=res.end
   }
 }
 const unique=[...seen.values()]
 const exact=unique.filter(d=>d[0]===code&&d[1]===end)
 if(exact.length===1)return exact[0]
 check(false,unique.length?'mismatch':'json')
}

export async function request(session,lang){
 const {job,identity}=session.snapshot()
 const {header,prompt,endLabel}=lang==='ja'?ja:en
 const pair=markers.find(([open])=>!job.text.some(s=>new RegExp(open+'\\d+\\|','u').test(s)))
 check(pair,'marker')
 const [open,close]=pair
 const {code,end}=await identify(identity)
 const lines=job.text.map(s=>({chars:Array.from(s),p:0,parts:[]}))
 for(const [i,t] of job.spans.entries()){
   const l=lines[t.line]
   l.parts.push(l.chars.slice(l.p,t.start).join(''),open+(i+1)+'|'+t.word+'|'+t.reading+close)
   l.p=t.end
 }
 const locked=new Set(job.locked)
 const body=lines.map((l,i)=>(i+1)+' '+(locked.has(i)?'[context] ':'')+JSON.stringify(l.parts.join('')+l.chars.slice(l.p).join('')))
 const text=[header(open,close),JSON.stringify([code,'END_CODE',[]]),'',...body,'',endLabel+' · '+end].join('\n')
 return {code,end,text,prompt,name:'furigana-'+code+'-'+lang+'.txt',marker:[open,close]}
}

export async function acceptReply(session,input){
 check(typeof input==='string'&&input.length<=2000000&&utf8.encode(input).length<=2000000,'size')
 const {job,identity}=session.snapshot()
 const {code,end}=await identify(identity)
 check(identity===session.snapshot().identity,'mismatch')
 const data=extractReply(input,code,end)
 return session.proposals(job,data[2])
}
