import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile,mkdtemp,mkdir,copyFile,readdir,stat,rm} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import os from 'node:os'

// Git 管理下の自作ファイルのみを、未使用のフォルダーへコピーする。
const cwd=await mkdtemp(join(os.tmpdir(),'furi-clean-'))
try{
 const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)
 // 機密情報・生成物・バイナリ・廃止済み経路の混入を検出する。
 const forbidden=[
  /(?:^|\/)(?:vendor|workspace|corrections|node_modules|out|dist|\.maister|private|articles|maps|dict|dictionaries|coverage|test-results|playwright-report|\.venv|__pycache__|examples|preview)\//i,
  /(?:^|\/)docs\/images\//i,
  /(?:^|\/)(?:AGENTS\.md|CLAUDE\.md|furigana\.html|SHA256SUMS|site\.local\.json|\.dist-[^/]+|\.env(?:\.[^/]+)?|\.DS_Store|furigana-private-review[^/]*\.json)$/i,
  /(?:-request\.txt|-corrections\.(?:txt|json)|-map\.json|\.(?:pem|key|p12|pfx|wasm|zip|dat|dat\.gz|gz|tmp|log))$/i
 ]
 for(const name of files){
  assert(!name.startsWith('/')&&!name.split('/').includes('..'),name)
  for(const rule of forbidden)assert(!rule.test(name),name)
  const target=join(cwd,name)
  await mkdir(dirname(target),{recursive:true})
  await copyFile(name,target)
 }
 const env={...process.env,FURIGANA_HOME:cwd}
 const run=(program,...args)=>execFileSync(program,args,{cwd,env,stdio:'inherit'})
 run('npm','ci','--no-fund','--no-audit')
 run(process.execPath,'--input-type=module','-e',[
  "globalThis.fetch=()=>{throw Error('offline')}",
  "const {analyze}=await import('./test/node-analyze.js')",
  "if((await analyze(['仕事で'])).spans[0]?.reading!=='しごと')throw Error('offline analysis')"
 ].join(';'))
 run(process.execPath,'--test','test/distribution.test.js')
 run('npm','run','build')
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
 for(const name of ['node_modules'])console.log(name,await measure(join(cwd,name)),'bytes')
 console.log('新規インストール OK ·',files.length,'files')
}finally{
 await rm(cwd,{recursive:true,force:true})
}
