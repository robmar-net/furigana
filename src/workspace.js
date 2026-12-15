import {mkdir,readFile,writeFile,rename,link,unlink,lstat} from 'node:fs/promises'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {requireValid as check,verifyJob} from './job.js'
const valid=id=>check(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id),'job')

export async function regular(file,max){
 const s=await lstat(file)
 check(s.isFile()&&s.size<=max,'size')
 return new TextDecoder('utf-8',{fatal:true}).decode(await readFile(file))
}
async function directory(dir){
 await mkdir(dir,{recursive:true,mode:0o700})
 check((await lstat(dir)).isDirectory(),'path')
}
export function store(dir){
 const workspace=path.join(dir,'workspace'),jobs=path.join(workspace,'jobs'),current=path.join(workspace,'active')
 const corrections=path.join(dir,'corrections')
 async function init(){
   for(const p of [workspace,jobs,current,corrections])await directory(p)
 }
 const file=id=>{valid(id);return path.join(jobs,id+'.json')}
 const marker=key=>{valid(key);return path.join(current,key)}
 async function read(id,active=true){
   valid(id)
   try{
     const job=await verifyJob(JSON.parse(await regular(file(id),40000000)))
     check(job.id===id,'job')
     if(active)check(await regular(marker(job.key),64)===id,'stale')
     return job
   }catch(e){if(e.reason==='stale'||e.reason==='legacy')throw e;check(false,'job')}
 }
 // 一時ファイルから確定する。過去のジョブは消さない。
 async function confirm(job){
   await verifyJob(job)
   const tmp=file(job.id)+'.'+randomUUID()+'.tmp'
   await writeFile(tmp,JSON.stringify(job),{mode:0o600,flag:'wx'})
   try{await link(tmp,file(job.id))}
   catch(e){if(e.code!=='EEXIST')throw e;await read(job.id,false)}
   finally{await unlink(tmp)}
   const name=marker(job.key),tmpMarker=name+'.'+randomUUID()+'.tmp'
   await writeFile(tmpMarker,job.id,{flag:'wx',mode:0o600})
   await rename(tmpMarker,name)
   return job
 }
 return {init,confirm,read,corrections}
}
