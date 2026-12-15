import {open,readdir,unlink,link} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {hostname} from 'node:os'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {home} from './setup.js'
import {store,regular} from './workspace.js'
import {limits,settings,requireSite} from './settings.js'
import {requireValid as check} from './job.js'
import {readings} from './review.js'
import {stageRelease,switchRelease,footerTag} from './release.js'

const lockPath=dir=>path.join(dir,'workspace','build.lock')

// 期限だけで作業中と決めつけず、同じ端末で所有者が終了した場合だけ復旧を許す。
async function lockInfo(lock){
 let raw,owner
 try{
   raw=await regular(lock,2048)
   owner=JSON.parse(raw)
 }catch{}
 const {pid,started,host}=owner||{}
 if(!Number.isSafeInteger(pid)||pid<1||pid>2147483647||host!==hostname()||
    typeof started!=='string'||!Number.isFinite(Date.parse(started))||new Date(started).toISOString()!==started){
   throw Error('build.lock · 所有者を確認できません / Unknown owner. See runbook §5.')
 }
 let stale=false
 try{process.kill(pid,0)}catch(e){stale=e.code==='ESRCH'}
 const label='build.lock · PID '+pid+' · '+started
 return {raw,stale,label}
}
export async function recoverLock(dir=home){
 await store(dir).init()
 const lock=lockPath(dir)
 const {raw,stale,label}=await lockInfo(lock)
 if(!stale)throw Error(label+' · 使用中 / In use')
 // 同じ記録の退避先を固定し、同時に二つの復旧操作が進まないようにする。
 const archive=lock+'.'+createHash('sha256').update(raw).digest('hex')+'.bak'
 await link(lock,archive)
 check(await regular(archive,2048)===raw,'build.lock changed')
 await unlink(lock)
 return archive
}
async function acquire(lock){
 try{return await open(lock,'wx',0o600)}
 catch(e){
   if(e.code!=='EEXIST')throw e
   const {stale,label}=await lockInfo(lock)
   throw Error(label+(stale?' · 中断 / Interrupted. npm run build -- --recover':' · 使用中 / In use'))
 }
}

export async function build(dir=home,base){
 const config=await settings(dir)
 const db=store(dir)
 await db.init()
 const lock=lockPath(dir)
 const handle=await acquire(lock)
 try{
   await handle.writeFile(JSON.stringify({pid:process.pid,started:new Date().toISOString(),host:hostname()}))
   const files=(await readdir(db.corrections)).filter(n=>n!=='.DS_Store').sort()
   check(files.length>0,'empty corrections/')
   const articles=new Map()
   for(const name of files){
     const label=JSON.stringify(name)
     try{
       check(name.endsWith('.json'),'expected .json')
       const saved=JSON.parse(await regular(path.join(db.corrections,name),limits.approval))
       check(saved?.approved===true&&saved.v===2,'approval')
       const job=requireSite(await db.read(saved.job),config)
       const rows=readings(job,saved)
       if(articles.has(job.key))throw Error('duplicate '+articles.get(job.key).label+' + '+label)
       articles.set(job.key,{job,label,readings:rows})
     }catch(e){
       if(e.message.startsWith('duplicate '))throw e
       throw Error(label+' · '+(e.reason||'invalid')+(e.row?' #'+e.row:''))
     }
   }
   const entries=Array.from(articles.keys()).sort().map(key=>articles.get(key))
   const {stage,asset}=await stageRelease(dir,entries)
   const tag=base===undefined?null:footerTag(asset,config.site,base)
   for(const {job} of entries)await db.read(job.id)
   const current=await settings(dir)
   check(current.origin===config.origin&&current.site===config.site,'site')
   const paths=await switchRelease(dir,stage)
   return {...paths,asset,tag,accepted:entries.map(x=>x.label)}
 }finally{await handle.close();await unlink(lock)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
   if(process.argv[2]==='--recover'){
     console.log('退避先 / Saved lock',await recoverLock(),'· npm run build')
   }else{
     const args=process.argv.slice(2)
     check(!args.length||(args.length===2&&args[0]==='--base-url'),'--base-url https://…/')
     const {current,backup,accepted,tag}=await build(home,args[1])
     console.log('公開用データ / Built',accepted.length,'→',current)
     for(const label of accepted)console.log('  ✓',label)
     if(backup)console.log('前回の出力 / Previous',backup)
     console.log(tag||'タグを作成 / Generate footer · npm run build -- --base-url https://…/')
   }
 }catch(e){
   console.error('作成中止 / Build stopped ·',e.code||e.message)
   process.exitCode=1
 }
}
