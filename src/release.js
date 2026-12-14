import {mkdir,mkdtemp,rename,lstat,writeFile,readFile,readdir} from 'node:fs/promises'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {digest,validateMap} from './reader.js'
import {requireValid as check} from './job.js'

// 書き込み後のバイト列も検証し、作業用データを公開先に含めない。
export async function stageRelease(dir,entries){
 const stage=await mkdtemp(path.join(dir,'.dist-'))
 await mkdir(path.join(stage,'maps'))
 const index={v:1,entries:{}}
 async function emit(name,bytes){
   const file=path.join(stage,name)
   await writeFile(file,bytes,{flag:'wx'})
   const written=await readFile(file)
   check(written.equals(bytes),'write')
   return written
 }
 for(const [name,source] of [['reader.js','reader.js'],['LICENSE','../LICENSE']]){
   await emit(name,await readFile(new URL(source,import.meta.url)))
 }
 for(const {job,readings} of entries){
   const data=Buffer.from(JSON.stringify({v:1,key:job.key,revision:job.revision,readings}))
   check(data.length<=8000000,'size')
   const hash=await digest(data)
   const written=await emit('maps/'+hash+'.json',data)
   check(await digest(written)===hash,'hash')
   validateMap(JSON.parse(written),job.key,job.revision,job.text)
   index.entries[job.key]=hash
 }
 const bytes=Buffer.from(JSON.stringify(index))
 check(bytes.length<=4000000,'size')
 await emit('index.json',bytes)
 check((await readdir(path.join(stage,'maps'))).length===entries.length,'count')
 return stage
}
export async function switchRelease(dir,stage,move=rename){
 const current=path.join(dir,'dist')
 let backup
 const previous=await lstat(current).catch(e=>{if(e.code!=='ENOENT')throw e})
 if(previous){
   check(previous.isDirectory(),'path')
   backup=path.join(dir,'workspace','dist-'+randomUUID())
   await move(current,backup)
 }
 try{await move(stage,current)}
 catch(e){
   // 切り替え未完了なら同じディレクトリを元の位置に保つ。
   if(backup)await move(backup,current)
   throw e
 }
 return {current,backup}
}
