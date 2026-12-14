import {readFile} from 'node:fs/promises'
import path from 'node:path'
export async function settings(dir){
 let value={origin:'https://robmar.hatenablog.com',site:'hatena'}
 try{value=JSON.parse(await readFile(path.join(dir,'site.local.json'),'utf8'))}
 catch(e){if(e.code!=='ENOENT')throw e}
 const u=new URL(value.origin)
 if(!['hatena','portal'].includes(value.site)||u.origin!==value.origin||u.protocol!=='https:'||u.port)throw Error('site.local.json')
 return value
}
export const limits={html:4_000_000,approval:12_000_000,api:30_000_000,redirects:3,timeout:15_000,article:100_000}
