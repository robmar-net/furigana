import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {requireValid as check} from './job.js'
export async function settings(dir){
 let value={origin:'https://robmar.hatenablog.com',site:'hatena'}
 try{value=JSON.parse(await readFile(path.join(dir,'site.local.json'),'utf8'))}
 catch(e){if(e.code!=='ENOENT')throw e}
 const u=new URL(value.origin)
 if(!['hatena','portal'].includes(value.site)||u.origin!==value.origin||u.protocol!=='https:'||u.port)throw Error('site.local.json')
 return value
}
// 校正結果が参照する検証済みの作業データを、公開先の設定と照合する。
export function requireSite(job,config){
 const url=new URL(job.url)
 check(job.site===config.site&&url.protocol==='https:'&&url.origin===config.origin&&!url.username&&!url.password,'site')
 return job
}
export const limits={html:4_000_000,approval:12_000_000,api:30_000_000,redirects:3,timeout:15_000,article:100_000}
