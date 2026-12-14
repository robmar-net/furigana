import {open,readdir,unlink} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import {home} from './setup.js'
import {store,regular} from './workspace.js'
import {limits} from './settings.js'
import {requireValid as check} from './job.js'
import {readings} from './review.js'
import {stageRelease,switchRelease} from './release.js'

export async function build(dir=home){
 const db=store(dir)
 await db.init()
 const lock=path.join(dir,'workspace','build.lock')
 const handle=await open(lock,'wx',0o600).catch(()=>{throw Error('build.lock')})
 try{
   const files=(await readdir(db.corrections)).filter(n=>n!=='.DS_Store').sort()
   check(files.length>0,'empty corrections/')
   const articles=new Map()
   for(const name of files){
     const label=JSON.stringify(name)
     try{
       check(name.endsWith('.json'),'expected .json')
       const saved=JSON.parse(await regular(path.join(db.corrections,name),limits.approval))
       check(saved?.approved===true&&saved.v===2,'approval')
       const job=await db.read(saved.job)
       const rows=readings(job,saved)
       if(articles.has(job.key))throw Error('duplicate '+articles.get(job.key).label+' + '+label)
       articles.set(job.key,{job,label,readings:rows})
     }catch(e){
       if(e.message.startsWith('duplicate '))throw e
       throw Error(label+' · '+(e.reason||'invalid')+(e.row?' #'+e.row:''))
     }
   }
   const entries=Array.from(articles.keys()).sort().map(key=>articles.get(key))
   const stage=await stageRelease(dir,entries)
   for(const {job} of entries)await db.read(job.id)
   const paths=await switchRelease(dir,stage)
   return {...paths,accepted:entries.map(x=>x.label)}
 }finally{await handle.close();await unlink(lock)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
   const {current,backup,accepted}=await build()
   console.log('公開用データ / Built',accepted.length,'→',current)
   for(const label of accepted)console.log('  ✓',label)
   if(backup)console.log('前回の出力 / Previous',backup)
 }catch(e){
   console.error('作成中止 / Build stopped ·',e.code||e.message)
   process.exitCode=1
 }
}
