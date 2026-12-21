import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile,mkdtemp,mkdir,copyFile,readdir,stat} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import os from 'node:os'

// Git 管理下の自作ファイルのみを、未使用のフォルダーへコピーする。
const cwd=await mkdtemp(join(os.tmpdir(),'furi-clean-'))
const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)
for(const name of files){
 assert(/^(?:\.gitignore|\.github\/workflows\/(?:ci|pages)\.yml|README(?:\.en)?\.md|LICENSE|SECURITY\.md|package(?:-lock)?\.json|docs\/images\/(?:(?:article|request|review|saved)-(?:ja|en)|reader-(?:off|on))\.png|docs\/notices\/[\w.-]+\.txt|(?:test|docs|operator|examples|preview|src)\/[\w./-]+\.(?:js|md|html|css|example))$/.test(name),name)
 assert(!/(?:^|\/)(?:vendor|workspace|corrections|node_modules|out|dist|\.maister)\//.test(name),name)
 assert(!name.endsWith('/furigana.html')&&name!=='furigana.html',name)
 const target=join(cwd,name)
 await mkdir(dirname(target),{recursive:true})
 await copyFile(name,target)
}
const env={...process.env,FURIGANA_HOME:cwd}
const run=(program,...args)=>execFileSync(program,args,{cwd,env,stdio:'inherit'})
run('npm','ci','--no-fund','--no-audit')
run('npm','run','setup')
run(process.execPath,'--input-type=module','-e',[
 "globalThis.fetch=()=>{throw Error('offline')}",
 "const {analyze}=await import('./src/analyze.js')",
 "if(!(await analyze(['仕事で'])).spans[0]?.supported)throw Error('offline analysis')"
].join(';'))
run(process.execPath,'--test','test/distribution.test.js')
run(process.execPath,'test/publishing.browser.js')
run(process.execPath,'src/local/build.js')
assert.deepEqual((await readdir(join(cwd,'out'))).sort(),['SHA256SUMS','furigana.html'])
const sha=createHash('sha256').update(await readFile(join(cwd,'out','furigana.html'))).digest('hex')
assert.equal(await readFile(join(cwd,'out','SHA256SUMS'),'utf8'),sha+'  furigana.html\n')
run(process.execPath,'test/local-file.browser.js')
async function measure(dir){
 let bytes=0
 for(const file of await readdir(dir,{withFileTypes:true})){
   const f=join(dir,file.name)
   if(file.isDirectory())bytes+=await measure(f)
   if(file.isFile())bytes+=(await stat(f)).size
 }
 return bytes
}
for(const name of ['node_modules','workspace/assets'])console.log(name,await measure(join(cwd,name)),'bytes')
console.log('新規インストール OK ·',files.length,'files')
