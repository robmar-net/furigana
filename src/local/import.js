import {parse} from 'parse5'
import {protectedNode} from './source.js'
const limit=4000000
function decode(bytes,max=limit){
 if(bytes.byteLength>max)throw Error('size')
 return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
}
export async function sourceFile(file,max=limit){
 if(!file||file.size>max)throw Error('size')
 return decode(await file.arrayBuffer(),max)
}
function listed(node,name){
 return node.attrs?.find(x=>x.name===name)?.value||''
}
const has=(n,cls)=>listed(n,'class').split(/\s+/).includes(cls)
function urlOf(value){
 let u
 try{u=new URL(value)}catch{throw Error('url')}
 if(u.protocol!=='https:'||u.port||u.username||u.password||!/^([\w-]+\.)+(hatenablog\.(com|jp)|hatenadiary\.(com|jp|org)|hateblo\.jp)$/i.test(u.hostname)||
   !/^\/entry\/[^/]/.test(u.pathname)||u.searchParams.has('preview'))throw Error('url')
 u.hash='';u.search=''
 return u.href
}
export function passages(raw,url){
 if(new TextEncoder().encode(raw).length>limit)throw Error('size')
 const posts=[],roots=[],paragraphs=[],canonical=[]
 let valid=false
 function walk(node,post,body){
   if(node.tagName==='link'&&listed(node,'rel').toLowerCase()==='canonical')canonical.push(listed(node,'href'))
   if(node.tagName==='body')valid=has(node,'page-entry')&&!['page-index','page-preview','page-archive','page-draft'].some(c=>has(node,c))
   if(node.tagName!=='head'&&protectedNode(node))return
   if(node.tagName==='article'&&has(node,'entry')){posts.push(node);post=true}
   if(post&&has(node,'entry-content')){roots.push(node);body=true}
   if(body&&node.tagName==='p'&&node.childNodes.length===1&&node.childNodes[0].nodeName==='#text'){
     const text=node.childNodes[0].value
     if(text.trim())paragraphs.push(text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'))
   }
   for(const child of node.childNodes||[])walk(child,post,body)
 }
 walk(parse(raw),false,false)
 if(!valid||posts.length!==1||roots.length!==1||!paragraphs.length||canonical.length>1||
   (url&&canonical.length&&urlOf(new URL(canonical[0],url).href)!==url))throw Error('page')
 return paragraphs
}
export async function fetchPost(input,get=fetch){
 const url=urlOf(input)
 const response=await get(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!response.ok||!/^text\/html\b/i.test(response.headers.get('content-type'))||Number(response.headers.get('content-length'))>limit)throw Error('page')
 const stream=response.body.getReader(),parts=[]
 let total=0
 for(;;){
   const {done,value}=await stream.read()
   if(done)break
   total+=value.byteLength
   if(total>limit){await stream.cancel();throw Error('size')}
   parts.push(value)
 }
 return passages(decode(await new Blob(parts).arrayBuffer()),url)
}
