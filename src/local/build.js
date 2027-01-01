import {createHash,randomUUID} from 'node:crypto'
import {mkdir,readFile,writeFile,rename,lstat,unlink} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {parse} from 'parse5'
import {loadAssets} from './assets.js'

const digest=data=>createHash('sha256').update(data).digest('hex')
const text=file=>readFile(file,'utf8')
const fields=['VERSION','APP','STYLE','ENGINE','ASSETS','TOGGLE','NOTICES']
const scriptFields=new Set(['APP','ENGINE','ASSETS','TOGGLE','NOTICES'])
const externalTags=new Set(['link','iframe','img','object','embed','video','audio','base','form'])

const requiredCsp=['default-src','connect-src','base-uri','form-action']
const allowedCsp=new Map([
 ['default-src',["'none'"]],
 ['connect-src',["'none'"]],
 ['base-uri',["'none'"]],
 ['form-action',["'none'"]],
 ['script-src',["'unsafe-inline'"]],
 ['style-src',["'unsafe-inline'"]],
 ['worker-src',['blob:']]
])
const forbiddenCsp=new Set(["'wasm-unsafe-eval'","'unsafe-eval'",'*'])

// バンドルに含められるソースを限定し、廃止モジュールや外部パッケージの混入を防ぐ。
export function checkInput(path){
 const local=/^(?:operator\/local\/(?:editor|messages|dictionary|dictionary-review)|src\/(?:analysis-core|offsets|review|validation|local\/(?:dictionary|dictionary-matches|engine|exchange|instructions-en|instructions-ja|session|source|worker)))\.js$/
 const library=/^node_modules\/(?:@patdx\/kuromoji|fflate|parse5|entities)\/[\w./-]+\.m?js$/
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

// 単独 HTML の CSP を許可リストで検証し、通信遮断と不要・危険ディレクティブの混入を防ぐ。
function validCsp(value){
 if(typeof value!=='string')return false
 const directives=new Map()
 for(const raw of value.split(';')){
   const part=raw.trim()
   if(!part)continue
   const parts=part.split(/\s+/).map(s=>s.toLowerCase())
   const name=parts[0],tokens=parts.slice(1)
   if(!tokens.length)return false
   if(tokens.some(t=>forbiddenCsp.has(t)||/^https?:/i.test(t)))return false
   if(!directives.has(name)){
     const allowed=allowedCsp.get(name)
     if(!allowed||tokens.length!==allowed.length||tokens.some((t,i)=>t!==allowed[i]))return false
     directives.set(name,tokens)
   }
 }
 return requiredCsp.every(name=>directives.has(name))
}

function inspectTree(root){
 let styles=0,scripts=0
 const cspValues=[]
 const stack=[root]
 while(stack.length){
   const node=stack.pop()
   const tag=node.tagName?.toLowerCase()
   const attrs=node.attrs||[]
   if(externalTags.has(tag))throw Error('external tag')
   if(tag==='script'){
     if(attrs.some(a=>a.name.toLowerCase()==='src'))throw Error('external tag')
     scripts++
   }
   if(tag==='meta'&&attrs.some(a=>a.name.toLowerCase()==='http-equiv'&&a.value?.trim().toLowerCase()==='refresh'))throw Error('external tag')
   if(tag==='style')styles++
   if(tag==='head'){
     for(const child of node.childNodes||[]){
       if(child.tagName?.toLowerCase()==='meta'){
         const metaAttrs=child.attrs||[]
         const equiv=metaAttrs.find(a=>a.name.toLowerCase()==='http-equiv')?.value?.trim().toLowerCase()
         if(equiv==='content-security-policy'){
           cspValues.push(metaAttrs.find(a=>a.name.toLowerCase()==='content')?.value??'')
         }
       }
     }
   }
   for(const child of node.childNodes||[])stack.push(child)
   if(node.content)stack.push(node.content)
 }
 return {styles,scripts,cspValues}
}
export function pack(template,content){
 const tpl=inspectTree(parse(template))
 if(!/^v\d+\.\d+\.\d+$/.test(content.VERSION))throw Error('invalid VERSION')
 for(const field of fields){
   const value=content[field]
   if(typeof value!=='string'||!value.trim()||/<\/script/i.test(value)||template.split('/*'+field+'*/').length!==2)throw Error('invalid '+field)
   if(field==='STYLE'&&(/<\/style/i.test(value)||/\burl\s*\((?!\s*["']?#)/i.test(value)||/@import\b/i.test(value)||/\bimage-set\s*\(/i.test(value)||/\\/.test(value)))throw Error('invalid STYLE')
   if(scriptFields.has(field)&&value.includes('<!'+'--'))throw Error('invalid '+field)
 }
 const output=template.replace(/\/\*([A-Z]+)\*\//g,(match,key)=>fields.includes(key)?content[key]:match)
 const out=inspectTree(parse(output))
 if(out.styles!==tpl.styles||out.scripts!==tpl.scripts)throw Error('tag mismatch')
 if(/<!doctype\s+html|<html\b|<head\b/i.test(template)){
   if(out.styles!==1||out.scripts!==5)throw Error('tag mismatch')
   if(out.cspValues.length===0)throw Error('missing csp')
   if(!out.cspValues.every(validCsp))throw Error('invalid csp')
 }
 return output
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
   ASSETS:JSON.stringify({ipadic})
 })
}

// 一時ファイルへ書き出して検証後に切り替え、失敗時は一時ファイルを削除する。
export async function writeEditor(dir='out',make=assemble,move=rename){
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
 }
 const staged=path+'.'+randomUUID()+'.tmp'
 try{
   await writeFile(staged,html,{flag:'wx'})
   if(digest(await readFile(staged))!==sha)throw Error('write')
   await move(staged,path)
 }catch(e){
   await unlink(staged).catch(()=>{})
   throw e
 }
 return info
}
export function parseBuildArgs(argv=process.argv.slice(2)){
 if(!argv.length)return 'out'
 if(argv.length===2&&argv[0]==='--out'&&typeof argv[1]==='string'&&argv[1].trim()&&!argv[1].startsWith('-'))return argv[1]
 throw Error('usage')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=parseBuildArgs()
 const info=await writeEditor(dir)
 const sums=join(dir,'SHA256SUMS')
 const staged=sums+'.'+randomUUID()+'.tmp'
 try{
   await writeFile(staged,info.sha+'  furigana.html\n',{flag:'wx'})
   await rename(staged,sums)
 }catch(e){
   await unlink(staged).catch(()=>{})
   throw e
 }
 console.log(info)
}
