import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pack,writeEditor,checkInput,parseBuildArgs} from '../src/local/build.js'

test('単一 HTML の不足、外部参照、閉じタグ、私的ファイルと廃止モジュールを拒む',()=>{
 const fields={VERSION:'v0.4.0',APP:'abc',NOTICES:'copyright',ENGINE:'x',STYLE:'css',TOGGLE:'y',ASSETS:'{}'}
 const template=Object.keys(fields).map(k=>'/*'+k+'*/').join(' ')
 assert.equal(pack(template,fields),Object.values(fields).join(' '))
 assert.throws(()=>pack(template,{...fields,VERSION:'v0.4.0<'}),/invalid VERSION/)
 assert.throws(()=>pack(template,{...fields,NOTICES:''}))
 assert.throws(()=>pack(template,{...fields,ENGINE:'</ScRiPt>'}))
 assert.throws(()=>pack('<!--empty-->',fields))
 assert.throws(()=>pack(template+'<script src="remote.js"></script>',fields))
 assert.throws(()=>checkInput('workspace/jobs/private.js'))
 assert.throws(()=>checkInput('node_modules/unknown/index.js'))
 assert.throws(()=>checkInput('node_modules/lindera-wasm/index.js'))
 assert.throws(()=>checkInput('src/assets.js'))
 assert.throws(()=>checkInput('src/setup.js'))
 assert.throws(()=>checkInput('src/local/import.js'))
 assert.throws(()=>checkInput('src/local/reading-evidence.js'))
 assert.throws(()=>checkInput('src/local/recovery.js'))
 assert.throws(()=>checkInput('src/local/recovery.json'))
 assert.throws(()=>checkInput('src/../src/offsets.js'))
 assert.throws(()=>checkInput('test/reading-metrics.js'))
 assert.doesNotThrow(()=>checkInput('operator/local/editor.js'))
 assert.doesNotThrow(()=>checkInput('src/local/source.js'))
 assert.doesNotThrow(()=>checkInput('src/local/session.js'))
 assert.doesNotThrow(()=>checkInput('operator/local/dictionary-review.js'))
 assert.doesNotThrow(()=>checkInput('operator/local/dictionary.js'))
 assert.doesNotThrow(()=>checkInput('src/local/dictionary-matches.js'))
 assert.doesNotThrow(()=>checkInput('src/local/dictionary.js'))
 assert.doesNotThrow(()=>checkInput('node_modules/@patdx/kuromoji/dist/kuromoji.js'))
})
test('生成の失敗で前の成果物を壊さない',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furi-output-'))
 try{
   const file=join(dir,'furigana.html')
   await writeFile(file,'old')
   await assert.rejects(writeEditor(dir,async()=>{throw Error('missing')}))
   assert.equal(await readFile(file,'utf8'),'old')
   assert.deepEqual(await readdir(dir),['furigana.html'])
 }finally{
   await rm(dir,{recursive:true,force:true})
 }
})
test('pack が STYLE 逸脱・コメント開始・危険タグ・CSP 欠落や緩い CSP・タグ数の不一致を拒む',()=>{
 const fields={VERSION:'v0.4.0',APP:'abc',NOTICES:'copyright',ENGINE:'x',STYLE:'body{color:#000}',TOGGLE:'y',ASSETS:'{}'}
 const csp="default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'"
 const html='<!doctype html><html lang="ja"><head><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>/*STYLE*/</style></head><body><span>/*VERSION*/</span><script>/*APP*/</script><script>/*ENGINE*/</script><script>/*ASSETS*/</script><script>/*TOGGLE*/</script><script>/*NOTICES*/</script></body></html>'
 assert.doesNotThrow(()=>pack(html,fields))
 assert.doesNotThrow(()=>pack(html,{...fields,STYLE:'svg{fill:url(#grad);clip-path:url("#clip");mask:url(\'#m\')}'}))
 assert.throws(()=>pack(html,{...fields,STYLE:'</style><p>x</p>'}),/invalid STYLE/)
 assert.throws(()=>pack(html,{...fields,STYLE:'body{background:url(https://evil.example/a.png)}'}),/invalid STYLE/)
 assert.throws(()=>pack(html,{...fields,STYLE:'body{background:url("https://evil.example/a.png")}'}),/invalid STYLE/)
 for(const field of ['APP','ENGINE','ASSETS','TOGGLE','NOTICES']){
   assert.throws(()=>pack(html,{...fields,[field]:'<!-- x'}),new RegExp('invalid '+field))
 }
 for(const tag of ['<object data="x"></object>','<embed src="x">','<video src="x"></video>','<audio src="x"></audio>','<base href="https://evil.example/">','<form action="https://evil.example/"></form>','<meta http-equiv="refresh" content="0;url=https://evil.example/">']){
   assert.throws(()=>pack(html.replace('</body>',tag+'</body>'),fields),/external tag/)
 }
 assert.throws(()=>pack(html.replace(/<meta[^>]+>/,''),fields),/missing csp/)
 assert.throws(()=>pack(html.replace(csp,''),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src 'none'; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src 'none'; connect-src https://example.com; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'none'; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src 'none'; img-src *; connect-src 'none'; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src; connect-src 'none'; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace(csp,"default-src 'none'; script-src 'unsafe-inline'; script-src 'wasm-unsafe-eval'; connect-src 'none'; base-uri 'none'; form-action 'none'"),fields),/invalid csp/)
 assert.throws(()=>pack(html.replace('</head>','<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src https://example.com; base-uri \'none\'; form-action \'none\'"></head>'),fields),/invalid csp/)
 assert.doesNotThrow(()=>pack(html.replace(csp,"default-src 'none'; default-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"),fields))
 for(const leaky of [
   "default-src 'none'; img-src evil.example; connect-src 'none'; base-uri 'none'; form-action 'none'",
   "default-src 'none'; script-src 'unsafe-inline' cdn.example.com; connect-src 'none'; base-uri 'none'; form-action 'none'",
   "default-src 'none'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'",
   "default-src 'none'; report-uri /exfil; connect-src 'none'; base-uri 'none'; form-action 'none'"
 ]){
   assert.throws(()=>pack(html.replace(csp,leaky),fields),/invalid csp/)
 }
 assert.throws(()=>pack(html.replace('</head>','<style>a{}</style></head>'),fields),/tag mismatch/)
 assert.throws(()=>pack(html.replace('</body>','<script>1</script></body>'),fields),/tag mismatch/)
 const plain=Object.keys(fields).map(k=>'/*'+k+'*/').join(' ')
 assert.throws(()=>pack(plain,{...fields,APP:'<script>x'}),/tag mismatch/)
 assert.throws(()=>pack(plain,{...fields,STYLE:'<style>x'}),/tag mismatch/)
})
test('pack が AST 検査で属性内 >・文字参照 refresh・template 内外部要素を拒み、STYLE の @import・image-set・CSS エスケープも拒む',async()=>{
 const fields={VERSION:'v0.4.0',APP:'abc',NOTICES:'copyright',ENGINE:'x',STYLE:'body{color:#000}',TOGGLE:'y',ASSETS:'{}'}
 const csp="default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'"
 const html='<!doctype html><html lang="ja"><head><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>/*STYLE*/</style></head><body><span>/*VERSION*/</span><script>/*APP*/</script><script>/*ENGINE*/</script><script>/*ASSETS*/</script><script>/*TOGGLE*/</script><script>/*NOTICES*/</script></body></html>'
 for(const tag of [
   '<script data-x=">" src="https://evil.example/a.js"></script>',
   '<meta http-equiv="re&#102;resh" content="0;url=https://evil.example">',
   '<template><img src="https://evil.example/a.png"></template>'
 ]){
   assert.throws(()=>pack(html.replace('</body>',tag+'</body>'),fields),/external tag/)
 }
 assert.throws(()=>pack(html.replace('<script>/*APP*/</script>','<script data-x=">" SRC="https://evil.example/a.js">/*APP*/</script>'),fields),/external tag/)
 const plain=Object.keys(fields).map(k=>'/*'+k+'*/').join(' ')
 assert.throws(()=>pack(plain,{...fields,APP:'<img src="https://evil.example/a.png">'}),/external tag/)
 for(const style of [
   '@import "https://evil.example/a.css"',
   'body{background:image-set("https://evil.example/a.png")}',
   'body{background:\\75rl(https://evil.example/a.png)}'
 ]){
   assert.throws(()=>pack(html,{...fields,STYLE:style}),/invalid STYLE/)
 }
 const realTemplate=await readFile('operator/local/index.html','utf8')
 const realStyle=await readFile('operator/local/editor.css','utf8')
 assert.doesNotThrow(()=>pack(realTemplate,{...fields,STYLE:realStyle}))
 assert(!/<dialog\b/i.test(realTemplate))
 assert(realTemplate.includes('<small id="version">/*VERSION*/</small>'))
 for(const id of ['source','reading','response','result']){
   assert.match(realTemplate,new RegExp('<(?:textarea|input)\\b[^>]*\\bid="'+id+'"[^>]*\\bautocomplete="off"'))
 }
})
test('writeEditor が異なる内容を上書きしても previous ファイルを作らない',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furi-overwrite-'))
 try{
   await writeEditor(dir,async()=>'<html>first</html>')
   await writeEditor(dir,async()=>'<html>second</html>')
   assert.equal(await readFile(join(dir,'furigana.html'),'utf8'),'<html>second</html>')
   assert.deepEqual(await readdir(dir),['furigana.html'])
 }finally{
   await rm(dir,{recursive:true,force:true})
 }
})
test('writeEditor は一時ファイル作成後の失敗で .tmp を残さず元の成果物を保つ',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furi-cleanup-'))
 try{
   const file=join(dir,'furigana.html')
   await writeFile(file,'old')
   let stagedSeen=false
   await assert.rejects(writeEditor(dir,async()=>'<html>new</html>',async staged=>{
     // 一時ファイルが実際に作成された後に失敗した経路を再現する。
     stagedSeen=(await readdir(dir)).some(n=>n.endsWith('.tmp'))&&staged.endsWith('.tmp')
     throw Error('rename failed')
   }),/rename failed/)
   assert.equal(stagedSeen,true)
   assert.equal(await readFile(file,'utf8'),'old')
   assert.deepEqual(await readdir(dir),['furigana.html'])
 }finally{
   await rm(dir,{recursive:true,force:true})
 }
})
test('parseBuildArgs が既定値と --out 指定を受け入れ、不正な引数を拒む',()=>{
 assert.equal(parseBuildArgs([]),'out')
 assert.equal(parseBuildArgs(['--out','/tmp/x']),'/tmp/x')
 for(const bad of [['--out'],['--out','--other'],['--unknown'],['--out','a','b'],['--out',''],['--out','   ']]){
   assert.throws(()=>parseBuildArgs(bad),/usage/)
 }
})
test('CLI の --out 指定で furigana.html と SHA256SUMS だけを生成し、上書き時も不要ファイルや不正引数を防ぐ',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furi-cli-out-'))
 try{
   await writeFile(join(dir,'furigana.html'),'<html>stale</html>')
   execFileSync(process.execPath,['src/local/build.js','--out',dir],{stdio:'pipe'})
   assert.deepEqual((await readdir(dir)).sort(),['SHA256SUMS','furigana.html'])
   const html=await readFile(join(dir,'furigana.html'))
   const sha=createHash('sha256').update(html).digest('hex')
   assert.equal(await readFile(join(dir,'SHA256SUMS'),'utf8'),sha+'  furigana.html\n')
   const text=html.toString('utf8')
   assert(text.includes('Takuya Asano'))
   assert(text.includes('NAIST'))
   assert(text.includes('ICOT'))
   assert(!text.includes('kuromoji 0.1.2'))
   assert(!text.includes('UniDic'))
   assert(!text.includes('lindera-wasm'))
   assert(!/<dialog\b/i.test(text))
   assert(text.includes('<small id="version">v0.5.0</small>'))
   assert(text.includes('autocomplete="off"'))
   assert.throws(()=>execFileSync(process.execPath,['src/local/build.js','--unknown'],{stdio:'pipe'}))
 }finally{
   await rm(dir,{recursive:true,force:true})
 }
})
