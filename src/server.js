import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {home} from './setup.js'
import {settings,limits,requireSite} from './settings.js'
import {importPage} from './import.js'
import {store} from './workspace.js'
import {analyze,readyAnalyzers} from './analyze.js'
import {createJob,requireValid as check} from './job.js'
import {request,parseReply} from './exchange.js'
import {approve,reopen,review} from './review.js'

const files=new Map([['/','text/html'],['/editor.css','text/css'],['/editor.js','text/javascript'],['/labels.js','text/javascript']])
const describe=({id,title,url,text,warnings},notes=[])=>({id,title,url,text,warnings,notes})
async function body(req){
 const parts=[]
 let size=0
 for await(const part of req){
   size+=part.length
   check(size<=limits.api,'size')
   parts.push(part)
 }
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)))
}
export async function serve({dir=home,config,port=0}={}){
 config??=await settings(dir)
 const jobs=store(dir),drafts=new Map()
 await jobs.init()
 const token=randomBytes(32).toString('hex')
 async function execute(data){
   const {op,id,raw}=data
   if(op==='prepare'){
     const page=await importPage(data,config)
     let baseline
     try{baseline=await analyze(page.text,page.locked)}catch{check(false,'setup')}
     const job=await createJob(page,baseline)
     if(drafts.size>=8)drafts.delete(drafts.keys().next().value)
     drafts.set(job.id,job)
     return describe(job,page.notes)
   }
   if(op==='cancel'){drafts.delete(id);return {}}
   if(op==='confirm'){
     const draft=drafts.get(id)
     check(draft,'expired')
     drafts.delete(id)
     return describe(await jobs.confirm(draft))
   }
   if(op==='open'){
     check(typeof raw==='string'&&Buffer.byteLength(raw)<=limits.approval,'size')
     let file
     try{file=JSON.parse(raw)}catch{check(false,'json')}
     check(file?.v===2&&file.approved===true,'legacy')
     check(!id||id===file.job,'mismatch')
     const job=requireSite(await jobs.read(file.job),config)
     return {job:describe(job),items:reopen(job,file)}
   }
   const job=requireSite(await jobs.read(id),config)
   if(op==='request')return request(job,data.lang)
   if(op==='reply')return {job:describe(job),items:review(job,parseReply(job,raw))}
   check(op==='save'&&Array.isArray(data.choices))
   const file=approve(job,data.proposals,data.choices)
   check(Buffer.byteLength(JSON.stringify(file))<=limits.approval,'size')
   return file
 }

 // 本文、応答、秘密情報をログに残さない。静的ファイルは個別に許可する。
 const server=createServer(async(req,res)=>{
   const send=(status,value,type='application/json')=>{
     res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
       'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
       'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
     res.end(type==='application/json'?JSON.stringify(value):value)
   }
   const h=req.headers
   if('http://'+h.host!==url||(h.origin&&h.origin!==url)||
      (h['sec-fetch-site']&&!['none','same-origin'].includes(h['sec-fetch-site'])))return send(403,{error:'access'})
   try{
     if(req.method==='GET'){
       if(req.url==='/favicon.ico')return send(204,'','image/x-icon')
       if(req.url==='/session')return send(200,{token,origin:config.origin,site:config.site})
       if(files.has(req.url)){
         const file=req.url==='/'?'/index.html':req.url
         return send(200,await readFile(new URL('../operator'+file,import.meta.url)),files.get(req.url))
       }
     }
     if(req.url!=='/api'||req.method!=='POST')return send(404,{error:'route'})
     if(h.origin!==url||h['x-furigana']!==token||h['content-type']!=='application/json')return send(403,{error:'access'})
     check(Number(h['content-length']||0)<=limits.api,'size')
     send(200,await execute(await body(req)))
   }catch(e){send(400,{error:e.reason||'invalid',row:e.row})}
 })
 await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok))
 const url='http://127.0.0.1:'+server.address().port
 return {url,server}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const app=await serve({port:Number(process.env.PORT||0)})
 console.log('ふりがな · Furigana  '+app.url+'/')
 readyAnalyzers().catch(()=>console.error('辞書を確認してください · Retry with npm run setup'))
}
