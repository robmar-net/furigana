import {mkdir,mkdtemp,rename,lstat,writeFile,readFile,readdir} from 'node:fs/promises'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {digest,validateMap} from './reader.js'
import {requireValid as check} from './job.js'

export function readerAsset(bytes){
 return {name:'reader.'+createHash('sha256').update(bytes).digest('hex')+'.js',
   integrity:'sha384-'+createHash('sha384').update(bytes).digest('base64')}
}
export function footerTag(asset,site,base){
 const url=new URL(base)
 check(['portal','hatena'].includes(site)&&url.protocol==='https:'&&!url.username&&!url.password&&
   url.href.endsWith('/')&&!/[?#&"<>]/.test(url.href),'base-url')
 const src=new URL(asset.name,url)
 if(site==='portal')src.searchParams.set('site',site)
 return '<script type="module" integrity="'+asset.integrity+'" crossorigin="anonymous" referrerpolicy="no-referrer" src="'+src.href+'"></script>'
}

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
 const reader=await readFile(new URL('reader.js',import.meta.url))
 const asset=readerAsset(reader)
 await emit(asset.name,reader)
 await emit('LICENSE',await readFile(new URL('../LICENSE',import.meta.url)))
 for(const {job,readings} of entries){
   const data=Buffer.from(JSON.stringify({v:1,key:job.key,revision:job.revision,readings}))
   check(data.length<=8000000,'size')
   const hash=await digest(data)
   const written=await emit('maps/'+hash+'.json',data)
   check(await digest(written)===hash,'hash')
   validateMap(JSON.parse(written),job.key,job.revision,job.text,job.locked)
   index.entries[job.key]=hash
 }
 const bytes=Buffer.from(JSON.stringify(index))
 check(bytes.length<=4000000,'size')
 await emit('index.json',bytes)
 check((await readdir(path.join(stage,'maps'))).length===entries.length,'count')
 return {stage,asset}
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
