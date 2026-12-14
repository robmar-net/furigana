import https from 'node:https'
import {lookup} from 'node:dns/promises'
import ipaddr from 'ipaddr.js'
import {JSDOM,VirtualConsole} from 'jsdom'
import {limits} from './settings.js'
import {address,extractPage} from './reader.js'
import {requireValid as check} from './job.js'

export function publicIP(ip){
 try{return ipaddr.process(ip).range()==='unicast'}catch{return false}
}
function allowed(raw,config){
 let u
 try{u=new URL(raw)}catch{check(false,'address')}
 check(u.origin===config.origin&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port,'address')
 try{return address(u,config.site)}catch{check(false,'address')}
}
// 検証済みの接続先を固定し、転送のたびに検査し直す。
async function retrieve(url,signal){
 const u=new URL(url)
 const peers=await lookup(u.hostname,{all:true,signal})
 check(peers.length>0&&peers.every(p=>publicIP(p.address)),'address')
 const peer=peers.find(x=>x.family===4)||peers[0]
 return new Promise((resolve,reject)=>{
   const req=https.get(u,{signal,agent:false,family:peer.family,
     lookup:(_name,_opts,cb)=>cb(null,peer.address,peer.family),
     headers:{Accept:'text/html','Accept-Encoding':'identity','User-Agent':'Furigana/0.1 (author review)'}},res=>{
     res.on('error',reject)
     if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
       resolve({location:res.headers.location});res.destroy();return
     }
     if(res.statusCode!==200||!/^text\/html\b/i.test(res.headers['content-type']||'')){
       reject(Error('http'));res.destroy();return
     }
     let size=0
     const chunks=[]
     res.on('data',chunk=>{
       size+=chunk.length
       if(size>limits.html){reject(Error('size'));res.destroy();return}
       chunks.push(chunk)
     })
     res.on('end',()=>resolve({bytes:Buffer.concat(chunks)}))
   })
   req.on('error',reject)
 })
}
export async function fetchPage(input,config,get=retrieve){
 let url=allowed(input,config)
 const signal=AbortSignal.timeout(limits.timeout)
 try{
   for(let i=0;i<=limits.redirects;i++){
     const out=await Promise.race([get(url,signal),new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('timeout')),{once:true}))])
     if(!out.location)return {url,html:new TextDecoder('utf-8',{fatal:true}).decode(out.bytes)}
     url=allowed(new URL(out.location,url),config)
   }
 }catch(e){if(e.reason)throw e}
 check(false,'network')
}
export async function importPage(input,config,load=fetchPage){
 let {url,html}=input
 if(html===undefined)({url,html}=await load(allowed(url,config),config))
 check(typeof html==='string'&&Buffer.byteLength(html)<=limits.html,'size')
 // jsdom の既定値でスクリプトも外部リソースも読み込まない。
 const dom=new JSDOM(html,{virtualConsole:new VirtualConsole()})
 try{
   const doc=dom.window.document
   const canonical=doc.querySelector('link[rel~="canonical"]')?.getAttribute('href')
   url=allowed(url||canonical,config)
   const {title,uuid,text,root}=extractPage(doc,url,config.site)
   check(title.length<=1024&&text.length<=10000&&text.reduce((n,t)=>n+t.length,0)<=limits.article,'size')
   const notes=Array.from(root.querySelectorAll('ruby')).filter(r=>!r.closest('[hidden],[aria-hidden=true],pre,code')).map(r=>{
     const copy=r.cloneNode(true)
     for(const rt of copy.querySelectorAll('rt,rp'))rt.remove()
     return copy.textContent+'（'+Array.from(r.querySelectorAll('rt'),x=>x.textContent).join('')+'）'
   })
   return {title,uuid,url,text,site:config.site,notes}
 }catch(e){if(e.reason)throw e;check(false,'entry')}
 finally{dom.window.close()}
}
