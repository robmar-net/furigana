import {createHash,randomUUID} from 'node:crypto'
import {constants} from 'node:fs'
import {mkdir,readFile,writeFile,rename,copyFile,lstat} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {loadAssets} from './assets.js'

const digest=data=>createHash('sha256').update(data).digest('hex')
const text=file=>readFile(file,'utf8')
const fields=['VERSION','APP','STYLE','ENGINE','ASSETS','TOGGLE','NOTICES']

// バンドルに含められるソースを制限し、旧版の自動起動を防ぐ。
export function checkInput(path){
 const local=/^(?:operator\/local\/(?:editor|messages)|src\/(?:analysis-core|assets|offsets|review|validation|local\/(?:engine|exchange|import|instructions-en|instructions-ja|reading-evidence|recovery|session|source|worker)))\.js$/
 const library=/^node_modules\/(?:@patdx\/kuromoji|fflate|lindera-wasm|parse5|entities)\/[\w./-]+\.m?js$/
 if(path.includes('..')||(!local.test(path)&&!library.test(path)))throw Error('unexpected input '+path)
}
async function bundle(entry){
 const {metafile,outputFiles}=await build({
   entryPoints:[entry],write:false,bundle:true,metafile:true,platform:'browser',format:'iife',
   define:{'import.meta.url':'"file:///worker.js"'},legalComments:'inline',charset:'utf8'
 })
 Object.keys(metafile.inputs).forEach(checkInput)
 if(outputFiles.length!==1||Object.values(metafile.outputs).some(o=>o.imports.length))throw Error('external module')
 return outputFiles[0].text
}

export function pack(template,content){
 if(/<(?:script\b[^>]*\bsrc\s*=|link\b|iframe\b|img\b)/i.test(template))throw Error('external tag')
 if(!/^v\d+\.\d+\.\d+$/.test(content.VERSION))throw Error('invalid VERSION')
 for(const field of fields){
   if(!content[field]?.trim()||/<\/script/i.test(content[field])||template.split('/*'+field+'*/').length!==2)throw Error('invalid '+field)
 }
 return template.replace(/\/\*([A-Z]+)\*\//g,(match,key)=>content[key]??match)
}
export async function assemble(){
 const {payload,notices}=await loadAssets()
 const encode=b=>b.toString('base64')
 const ipadic=Object.fromEntries(Object.entries(payload.ipadic).map(([k,b])=>[k,encode(b)]))
 return pack(await text('operator/local/index.html'),{
   VERSION:'v'+JSON.parse(await text('package.json')).version,
   APP:await bundle('operator/local/editor.js'),
   ENGINE:await bundle('src/local/worker.js'),
   STYLE:await text('operator/local/editor.css'),
   TOGGLE:await text('src/local/toggle.js'),
   NOTICES:notices,
   ASSETS:JSON.stringify({ipadic,wasm:encode(payload.wasm),zip:encode(payload.zip)})
 })
}

// 検証後に切り替え、以前のバージョンがあれば別ファイルに保つ。
export async function writeEditor(dir='out',make=assemble){
 const html=Buffer.from(await make(),'utf8')
 const sha=digest(html)
 await mkdir(dir,{recursive:true})
 if(!(await lstat(dir)).isDirectory())throw Error('output directory')
 const path=join(dir,'furigana.html')
 const info={path,bytes:html.length,sha}
 let old
 try{old=await lstat(path)}catch(e){if(e.code!=='ENOENT')throw e}
 if(old){
   if(!old.isFile())throw Error('output file')
   if(digest(await readFile(path))===sha)return info
   await copyFile(path,join(dir,'previous-'+randomUUID()+'.html'),constants.COPYFILE_EXCL)
 }
 const staged=path+'.'+randomUUID()+'.tmp'
 await writeFile(staged,html,{flag:'wx'})
 if(digest(await readFile(staged))!==sha)throw Error('write')
 await rename(staged,path)
 return info
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const info=await writeEditor()
 const sums=join('out','SHA256SUMS')
 const staged=sums+'.'+randomUUID()+'.tmp'
 await writeFile(staged,info.sha+'  furigana.html\n',{flag:'wx'})
 await rename(staged,sums)
 console.log(info)
}
