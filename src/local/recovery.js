import {requireValid as check} from '../validation.js'
import {parseSource} from './source.js'
import {Session,target} from './session.js'

const format='furigana-private-review-v1'
export const reviewLimit=32000000
const utf8=new TextEncoder()
const bytes=s=>utf8.encode(s).length
const integer=n=>Number.isSafeInteger(n)&&n>=0
const string=s=>typeof s==='string'
export const needsAnalysis=(doc,operation)=>operation==='add'&&doc.locked.length<doc.text.length
export const isReview=s=>/^\s*\[\s*"furigana-private-review-/.test(s)

async function checksum(body,identity){
 const data=utf8.encode(JSON.stringify([body,identity]))
 const hash=await crypto.subtle.digest('SHA-256',data)
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

// 返信に原文やモデルの出力全体は残さず、検査済みの行だけを再生する。
function validate(records){
 check(Array.isArray(records))
 check(records.length<=10000,'size')
 let rows=0
 for(const event of records){
   check(Array.isArray(event))
   const [kind,a,b,c,d,e]=event
   if(kind==='choose'){
     check(event.length===4&&integer(a)&&string(b)&&string(c))
   }else if(kind==='edit'){
     check(event.length===6&&integer(a)&&integer(b)&&integer(c)&&string(d)&&(e===null||string(e)))
   }else{
     check(kind==='reply'&&event.length===2&&Array.isArray(a))
     for(const row of a)check(Array.isArray(row)&&row.length===4&&integer(row[0])&&integer(row[1])&&string(row[2])&&string(row[3]))
     check(bytes(JSON.stringify(['L1-'+'0'.repeat(24),'0'.repeat(20),a]))<=2000000,'size')
     rows+=a.length
   }
 }
 return rows
}

// 操作の反復と結合案の照合に上限を設け、保存時と復元時に同じ条件を使う。
function budget(doc,analysis,records,rows){
 const text=doc.text.reduce((sum,s)=>sum+s.length,0)
 const n=records.length
 const work=(n+rows)*(analysis.spans.length+doc.lines.length+n)+n*text
 check(work<=25000000,'size')
}

function replay(s,event){
 const [kind,a,b,c,d,e]=event
 if(kind==='choose'){
   const item=s.items[a]
   check(item&&target(item)===b)
   check(c!=='use'||item.source==='ai'&&item.row[3]!=='?')
   s.choose(item,c)
 }else if(kind==='edit'){
   if(e===null)check(s.ranges.some(r=>r.line===a&&r.start===b&&r.end===c&&r.word===d))
   s.edit({line:a,start:b,end:c,word:d},e)
 }else{
   check(s.job.spans.length&&!s.doc.text.some(line=>/〈\d+\|/u.test(line)))
   s.proposals(s.currentJob(),a)
 }
}

export async function saveReview(session,version){
 const {doc,operation,history}=session
 budget(doc,session.job,history,validate(history))
 // 非同期の計算中に別の操作があっても、この瞬間の状態だけを保存する。
 const body=[format,version,doc.mode,operation,doc.raw,history.slice()]
 const digest=await checksum(body,session.snapshot().identity)
 const text=JSON.stringify([...body,digest])
 check(bytes(text)<=reviewLimit,'size')
 return text
}

export function readReview(text,version){
 check(string(text)&&bytes(text)<=reviewLimit,'size')
 const data=JSON.parse(text)
 check(Array.isArray(data)&&data.length===7)
 const [tag,editor,mode,operation,raw,records,digest]=data
 check(tag===format&&editor===version,'version')
 check(['add','edit'].includes(operation)&&string(raw)&&raw.trim()&&!isReview(raw))
 check(string(digest)&&/^[0-9a-f]{64}$/.test(digest))
 const rows=validate(records)
 const doc=parseSource(raw,mode)
 // 保存された結果や判断済みフラグは信用せず、新しい解析に対して操作を検証する。
 return {doc,operation,async restore(analysis){
   budget(doc,analysis,records,rows)
   const s=new Session(doc,analysis,operation)
   for(const event of records)replay(s,event)
   check(await checksum(data.slice(0,6),s.snapshot().identity)===digest,'checksum')
   return s
 }}
}
