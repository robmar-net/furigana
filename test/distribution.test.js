import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {parse} from 'parse5'

const text=p=>readFileSync(p,'utf8')
const pkg=JSON.parse(text('package.json'))
const lock=JSON.parse(text('package-lock.json'))

// YAML の run: ブロック（単一行とブロックスカラー）を抽出する。
function runBlocks(yml){
 const lines=yml.split('\n'),blocks=[]
 for(let i=0;i<lines.length;i++){
   const m=lines[i].match(/^(\s*(?:-\s+)?)run:\s*(.*)$/)
   if(!m)continue
   const head=m[2].trim()
   if(/^[|>]/.test(head)){
     const indent=lines[i].indexOf('run:')
     const body=[]
     while(i+1<lines.length){
       const next=lines[i+1]
       if(next.trim()!==''&&next.search(/\S/)<=indent)break
       body.push(next)
       i++
     }
     blocks.push(body.join('\n'))
   }else blocks.push(head)
 }
 return blocks
}

// YAML の jobs: 内から指定ジョブの定義を順序に依存せず切り出す。
function jobSection(yml,name){
 const iJobs=yml.search(/^jobs:/m)
 assert(iJobs>0,'jobs:')
 const m=yml.slice(iJobs).match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [A-Za-z0-9_-]+:|$(?!\\n))`,'m'))
 assert(m,'job '+name)
 return m[0]
}

test('ライセンス、マニフェスト、旧版ファイルの削除を確認する',()=>{
 assert.equal(pkg.license,'MIT')
 assert(text('LICENSE').includes('2026 robmar / Robert Maron'))
 assert.equal(pkg.version,'0.5.0')
 assert.equal(pkg.version,lock.version)
 assert.equal(pkg.version,lock.packages[''].version)
 assert.equal(pkg.engines?.node,'^22.13.0 || >=24')
 assert.deepEqual(Object.keys(pkg.dependencies).sort(),['@patdx/kuromoji','fflate','parse5'])
 const prodPackages=Object.entries(lock.packages).filter(([k,v])=>k&&!v.dev).map(([k])=>k).sort()
 assert.deepEqual(prodPackages,['node_modules/@patdx/kuromoji','node_modules/entities','node_modules/fflate','node_modules/parse5'])
 assert.deepEqual(Object.keys(pkg.scripts).sort(),['build','test','test:browser','test:clean','test:corpus'])
 assert.equal(pkg.scripts.build,'node src/local/build.js')
 assert.equal(pkg.scripts['test:browser'],'node test/local-browser.js')
 for(const p of [
   'examples','preview','docs/images','docs/guide-ja.md','docs/guide-en.md',
   'src/server.js','src/reader.js','src/analyze.js','src/job.js','src/build.js',
   'operator/editor.js','test/publishing.browser.js','test/analyze.test.js',
   'src/assets.js','src/setup.js','src/local/reading-evidence.js','src/local/import.js','src/local/recovery.js',
   'test/setup.test.js','test/local-import.test.js','test/local-recovery.test.js','test/local-recovery.browser.js'
 ]){
   assert(!existsSync(p),p)
 }
 for(const p of ['docs/notices/doublearray-license.txt','docs/notices/ipadic-notice.txt']){
   assert(existsSync(p),p)
 }
})

test('公開文書の相対リンク、権利表記、セキュリティポリシーを確認する',()=>{
 const docs=['README.md','README.en.md','docs/runbook-ja.md','docs/runbook-en.md','docs/maintainer-ja.md','docs/maintainer-en.md','docs/credits.md','SECURITY.md']
 for(const page of docs){
   const doc=text(page)
   assert(!doc.includes('](out/furigana.html)'),page)
   for(const ref of doc.matchAll(/\]\(([^)]+)\)/g)){
     const local=ref[1].split('#')[0]
     if(local&&!local.startsWith('https://'))assert(existsSync(join(dirname(page),local)),page+' -> '+local)
   }
 }
 const entities=lock.packages['node_modules/entities']?.version
 assert(entities,'entities version')
 const credits=text('docs/credits.md')
 for(const [name,v] of Object.entries({...pkg.dependencies,...pkg.devDependencies,entities,doublearray:'0.0.2'})){
   assert(credits.includes(name+' '+v),name)
 }
 for(const phrase of ['notices/ipadic-notice.txt','notices/doublearray-license.txt','../src/local/assets.js','out of Git and shared files']){
   assert(credits.includes(phrase),phrase)
 }
 for(const forbidden of ['kuromoji 0.1.2','ipaddr.js','jsdom','配信用','hosted tools','The reader runs without those packages','out of the public folder','lindera-wasm','UniDic','Lindera','../src/assets.js']){
   assert(!credits.includes(forbidden),forbidden)
 }
 const security=text('SECURITY.md')
 for(const phrase of ['## 脆弱性を見つけたら','## Report a vulnerability privately',"connect-src 'none'",'SHA256SUMS','robmar-net.github.io','legacy']){
   assert(security.includes(phrase),phrase)
 }
 for(const forbidden of ['127.0.0.1','corrections/','dist/',"'wasm-unsafe-eval'",'Public URL','公開 URL','furigana-private-review']){
   assert(!security.includes(forbidden),forbidden)
 }
})

test('マイ辞書の対応バージョン、記入例、記事とは別のコピーを両言語で案内する',()=>{
 for(const [readme,runbook,title,copy] of [
   ['README.md','docs/runbook-ja.md','マイ辞書','辞書のコピーをダウンロード'],
   ['README.en.md','docs/runbook-en.md','My dictionary','Download a copy of the dictionary']
 ]){
   for(const page of [readme,runbook]){
     for(const term of [title,'日本橋 にっぽんばし','0.5.0','TXT'])assert(text(page).includes(term),page+' '+term)
   }
   for(const term of [copy,'小鳥遊','1 MB','5,000','32','12'])assert(text(runbook).includes(term),runbook+' '+term)
 }
})

test('README、手順書、保守手順の役割分担と旧版記述の除去を確認する',()=>{
 const releaseLinks=[
   'https://robmar-net.github.io/furigana/',
   'https://github.com/robmar-net/furigana/releases/latest/download/furigana.html',
   'https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS'
 ]
 for(const page of ['README.md','README.en.md']){
   const doc=text(page),ja=page==='README.md'
   const top=doc.split('\n').slice(0,10).join('\n')
   assert(doc.indexOf('furigana.html')>=0&&doc.indexOf('furigana.html')<doc.indexOf('npm ci'),page)
   for(const link of releaseLinks)assert(top.includes(']('+link+')'),page+' '+link)
   assert(top.includes('/wiki/Quick-Start-'+(ja?'ja':'en')+')'),page)
   for(const phrase of [
     'npm run build','24 MB',
     ja?'docs/runbook-ja.md#保存したファイルを確認する':'docs/runbook-en.md#check-the-download',
     ja?'(docs/runbook-ja.md)':'(docs/runbook-en.md)',
     ja?'(docs/maintainer-ja.md)':'(docs/maintainer-en.md)',
     '/wiki/Legacy)','MIT','Robert Maron'
   ])assert(doc.includes(phrase),page+' '+phrase)
   for(const forbidden of [
     'npm start','npm run setup','test:local','node src/local/build.js','v0.1.1',
     'corrections/','site.local.json','furigana-private-review.json','32 MB','10,000',
     'Public URL','公開 URL','Lindera','UniDic','lindera-wasm'
   ]){
     assert(!doc.includes(forbidden),page+' '+forbidden)
   }
 }
 for(const page of ['docs/runbook-ja.md','docs/runbook-en.md']){
   const doc=text(page),ja=page.endsWith('-ja.md')
   const top=doc.split('\n').slice(0,10).join('\n')
   for(const link of releaseLinks)assert(top.includes(']('+link+')'),page+' '+link)
   assert(top.includes('/wiki/Quick-Start-'+(ja?'ja':'en')+')'),page)
   assert(doc.includes(ja?'### 保存したファイルを確認する':'### Check the download'),page)
   const maintLink=ja?'(maintainer-ja.md)':'(maintainer-en.md)'
   assert(top.includes(maintLink),page+' top '+maintLink)
   assert(doc.lastIndexOf(maintLink)>top.length,page+' footer '+maintLink)
   for(const phrase of [
     '24 MB','4 MB','2 MB',
     '[f:id:','HTML編集','編集','furigana-auto','MIT','Robert Maron'
   ])assert(doc.includes(phrase),page+' '+phrase)
   for(const forbidden of [
     'npm ci','npm start','npm run setup','npm run build','npm run ','npm test','node src/',
     'test:local','corrections/','site.local.json','reader.<hash>.js','--base-url',
     'v0.1.1','v0.2.0','v0.2.1','v0.3.0','guide-ja.md','guide-en.md','examples/','preview/',
     'furigana-private-review.json','32 MB','10,000','Public URL','公開 URL','Lindera','UniDic','lindera-wasm'
   ])assert(!doc.includes(forbidden),page+' '+forbidden)
 }
 for(const page of ['docs/maintainer-ja.md','docs/maintainer-en.md']){
   const doc=text(page),ja=page.endsWith('-ja.md')
   for(const phrase of [
     ja?'(maintainer-en.md)':'(maintainer-ja.md)',
     'npm ci','npm run build','npm test','npm run test:corpus','npm run test:browser','npm run test:clean',
     'npm audit --omit=dev --audit-level=high','CHROMIUM_EXECUTABLE','WEBKIT_EXECUTABLE',
     '24 MB','26 MiB',"connect-src 'none'",
     'actions/workflows/pages.yml','Run workflow','curl','--compressed','v0.2.1','legacy','MIT','Robert Maron'
   ])assert(doc.includes(phrase),page+' '+phrase)
   for(const forbidden of [
     'npm start','npm run setup','test:local','v0.1.1','v0.2.0','guide-ja.md','guide-en.md',
     'site.local.json','corrections/','furigana-private-review.json','32 MB','10,000',
     'Public URL','公開 URL','Lindera','UniDic','lindera-wasm'
   ]){
     assert(!doc.includes(forbidden),page+' '+forbidden)
   }
 }
})

test('開発ノートの目次と挿絵が有効で、公開と切り戻しの両方で配信される',()=>{
 const slug='how-furigana-reads'
 const url='https://robmar-net.github.io/furigana/'+slug+'/'
 for(const file of ['README.md','README.en.md'])assert(text(file).includes(']('+url+')'),file)
 const errors=[],ids=new Set(),links=[],images=[]
 const doc=parse(text('docs/'+slug+'/index.html'),{onParseError:e=>errors.push(e.code)})
 assert.deepEqual(errors,[])
 function visit(node){
   const attrs=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]))
   if(attrs.id){
     assert(!ids.has(attrs.id),attrs.id)
     ids.add(attrs.id)
   }
   if(node.tagName==='html')assert.equal(attrs.lang,'ja')
   if(node.tagName==='a')links.push(attrs.href)
   if(node.tagName==='img'){
     assert(attrs.alt)
     images.push(attrs.src)
   }
   assert.notEqual(node.tagName,'script')
   for(const child of node.childNodes||[])visit(child)
 }
 visit(doc)
 assert(links.includes('../'))
 for(const href of links)if(href.startsWith('#'))assert(ids.has(href.slice(1)),href)
 assert.deepEqual(images,['monaka.webp'])
 assert(existsSync('docs/'+slug+'/monaka.webp'))

 const pages=text('.github/workflows/pages.yml')
 for(const job of ['build','verify-rollback']){
   const section=jobSection(pages,job)
   assert(section.includes('cp docs/'+slug+'/{index.html,monaka.webp} site/'+slug+'/'),job)
   for(const file of ['index.html','monaka.webp'])assert(section.includes('sha256sum site/'+slug+'/'+file),job)
 }
 assert(!jobSection(pages,'release').includes(slug))
 const deploy=jobSection(pages,'deploy')
 for(const path of ['',slug+'/',slug+'/monaka.webp'])assert(deploy.includes('verify_live "'+path+'"'),path)
})

test('CI と Pages ワークフローの権限分離・ピン留め・安全性を確認する',()=>{
 const ci=text('.github/workflows/ci.yml')
 const pages=text('.github/workflows/pages.yml')
 for(const [name,wf] of [['ci.yml',ci],['pages.yml',pages]]){
   const uses=[...wf.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)].map(m=>m[1])
   assert(uses.length>0,name)
   for(const u of uses)assert.match(u,/@[0-9a-f]{40}$/,name+' '+u)
   assert(!wf.includes('ubuntu-latest'),name)
   assert(wf.includes('ubuntu-24.04'),name)
   assert(wf.includes('timeout-minutes:'),name)
   assert.doesNotMatch(wf,/pull_request_target|continue-on-error/,name)
   assert(!wf.includes('steps.dictionary.outputs.sha'),name+' steps.dictionary.outputs.sha')
   assert(!wf.includes('npm run setup'),name+' npm run setup')
 }
 assert.match(ci,/node: \['22\.13\.0', '24\.x'\]/)
 for(const phrase of [
   'npm ci --engine-strict --no-audit','npm audit --omit=dev --audit-level=high',
   'npm test','npm run test:corpus',
   'npm run build','cmp ','npm run test:browser','npm run test:clean',
   'chromium.executablePath()','webkit.executablePath()','.cache/ms-playwright'
 ])assert(ci.includes(phrase),'ci.yml '+phrase)
 assert(ci.indexOf('npm run build')<ci.indexOf('npm run test:browser'))
 assert(ci.indexOf('cmp ')<ci.indexOf('npm run test:browser'))
 assert(!ci.includes('npm run test:local'))
 assert(!ci.includes('contents: write'))

 // 行頭アンカーでヘッダーと 4 ジョブを順序に依存せず切り出して検証する。
 const iJobs=pages.search(/^jobs:/m)
 assert(iJobs>0)
 const header=pages.slice(0,iJobs)
 const [buildJob,releaseJob,rollbackJob,deployJob]=['build','release','verify-rollback','deploy'].map(n=>jobSection(pages,n))

 assert.match(header,/^permissions:\s*\{\}/m)
 assert.match(header,/^  push:/m)
 assert(header.includes("'v[0-9]+.[0-9]+.[0-9]+'"))
 assert.match(header,/^  workflow_dispatch:/m)
 assert.doesNotMatch(header,/^\s+release:/m)

 for(const [name,wf,min] of [['ci.yml',ci,1],['pages.yml',pages,4]]){
   const blocks=runBlocks(wf)
   assert(blocks.length>=min,name)
   for(const block of blocks)assert.doesNotMatch(block,/\$\{\{/,name)
 }
 assert(rollbackJob.includes('TAG: ${{ inputs.tag }}'))

 for(const [label,section] of [['build',buildJob],['release',releaseJob],['verify-rollback',rollbackJob]]){
   assert(section.includes('GH_TOKEN: ${{ github.token }}'),label)
   assert(section.includes('cmp '),label+' cmp')
   assert(section.includes('<small id=\\"version\\">$TAG</small>'),label+' version')
 }
 assert(buildJob.includes('compare/main...$GITHUB_SHA'))
 assert(buildJob.includes('retention-days: 1'))

 assert(releaseJob.includes('contents: write'))
 assert(releaseJob.includes('working-directory: release-assets'))
 assert(releaseJob.includes('gh release create'))
 assert(!releaseJob.includes('actions/checkout'))
 assert(!releaseJob.includes('npm '))

 assert(rollbackJob.includes('select(.draft == false and .prerelease == false)'))
 assert(!pages.includes('v0.2.0'))
 assert(!pages.includes('3357091a7d5f69eb6f6418f4b6b3598189bbfd9927b9d4ad7eaf3bcb11176840'))

 assert(deployJob.includes('always() && !cancelled()'))
 assert(deployJob.includes('curl -fsSL --compressed'))
})
