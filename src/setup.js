import {mkdir,readFile,writeFile,rename,stat} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {join,resolve} from 'node:path'
import {unzipSync} from 'fflate'
import {dictionary} from './assets.js'

export const home=resolve(process.env.FURIGANA_HOME || '.')
export const cache=join(home,'workspace','assets')

async function fetchArchive(asset) {
  console.error('辞書をダウンロード中 / Downloading dictionary · '+asset.bytes+' bytes')
  const options={headers:{Accept:'application/octet-stream'},signal:AbortSignal.timeout(180000)}
  let response=await fetch(asset.url,options)
  // API の制限・一時障害時も同じ版の公開 ZIP を同じ検証に通す。
  const transient=[500,502,503,504]
  if(asset===dictionary&&[403,429,...transient].includes(response.status)){
    const release='https://github.com/lindera/lindera/releases/download/v7.4.2/'+asset.name
    // 配布先でも一時障害が起きたときだけ、全体の制限時間内で再試行する。
    for(const wait of [0,1000,2000]){
      await response.body?.cancel()
      if(wait)await delay(wait,undefined,{signal:options.signal})
      response=await fetch(release,options)
      if(!transient.includes(response.status))break
    }
  }
  if(!response.ok || !response.url.startsWith('https://'))throw Error('dictionary HTTP '+response.status)
  const data=new Uint8Array(asset.bytes)
  let length=0
  for await (const chunk of response.body) {
    if(length+chunk.length>data.length)throw Error('archive too large')
    data.set(chunk,length)
    length+=chunk.length
  }
  return data.subarray(0,length)
}

// ZIP をディスクに展開せず、許可したファイルだけを検証後にメモリで使う。
function verified(bytes,asset) {
  if(bytes.length!==asset.bytes || createHash('sha256').update(bytes).digest('hex')!==asset.sha)
    throw Error('dictionary digest mismatch')
  const seen=new Set()
  const entries=unzipSync(bytes,{filter:({name,originalSize})=>{
    if(!Object.hasOwn(asset.members,name)||seen.has(name)||asset.members[name]!==originalSize)
      throw Error('unexpected ZIP member')
    seen.add(name)
    return true
  }})
  if(Object.keys(asset.members).some(n=>entries[n]?.length!==asset.members[n]))
    throw Error('missing ZIP member')
  return entries
}

export async function ensureDictionary(dir=cache,asset=dictionary,download=fetchArchive){
  await mkdir(dir,{recursive:true,mode:0o700})
  const file=join(dir,asset.name)
  try {
    if((await stat(file)).size===asset.bytes)return verified(await readFile(file),asset)
  } catch(e) {
    if(e.code && e.code!=='ENOENT')throw e
  }
  const bytes=await download(asset)
  const entries=verified(bytes,asset)
  const temp=file+'.'+randomUUID()+'.tmp'
  await writeFile(temp,bytes,{flag:'wx',mode:0o600})
  await rename(temp,file)
  return entries
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    const data=await ensureDictionary()
    console.log('辞書を確認しました / Verified',dictionary.name,dictionary.bytes,'bytes,',Object.keys(data).length,'members')
  }catch(e){
    console.error('辞書を確認できません / Setup failed ·',e.cause?.code||e.message,'· npm run setup')
    process.exitCode=1
  }
}
