import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {dirname,join} from 'node:path'
const text=p=>readFileSync(p,'utf8')
test('手順書、表示例、権利表記を確認する',()=>{
 const pkg=JSON.parse(text('package.json'))
 assert.equal(pkg.license,'MIT')
 assert(text('LICENSE').includes('2026 robmar / Robert Maron'))
 for(const page of ['docs/runbook-ja.md','docs/runbook-en.md','README.md','README.en.md']){
   const doc=text(page)
   for(const phrase of ['MIT','Robert Maron'])assert(doc.includes(phrase),page+' '+phrase)
   for(const ref of doc.matchAll(/\]\(([^)]+)\)/g)){
     const local=ref[1].split('#')[0]
     if(local&&!local.startsWith('https://'))assert(existsSync(join(dirname(page),local)),local)
   }
   if(page.startsWith('docs/'))for(const phrase of ['npm ci','npm start','corrections/','npm run build','dist/','?site=portal','workspace/','site.local.json','reader.<hash>.js','--base-url','integrity','index.json','フッタ','Access-Control-Allow-Origin'])assert(doc.includes(phrase),phrase)
 }
 const credits=text('docs/credits.md')
 for(const [name,v] of Object.entries({...pkg.dependencies,...pkg.devDependencies}))assert(credits.includes(name+' '+v),name)
 for(const p of ['examples/hatena-footer.html','examples/portal.html']){
   assert.match(text(p),/reader\.[a-f0-9]{64}\.js/)
   for(const required of ['integrity="sha384-','crossorigin="anonymous"','referrerpolicy="no-referrer"'])assert(text(p).includes(required))
 }
 assert.equal(text('examples/hatena-footer.html').match(/<script/g).length,1)
 assert(text('examples/hosting.conf.example').includes('immutable'))
})

test('単一ファイル版から案内し、旧版と配布手順を区別する',()=>{
 for(const page of ['docs/runbook-ja.md','docs/runbook-en.md','README.md','README.en.md']){
   const doc=text(page)
   assert(doc.indexOf('furigana.html')>=0&&doc.indexOf('furigana.html')<doc.indexOf('npm ci'),page)
   for(const phrase of ['HTML編集','編集','AI','legacy','furigana-auto','node src/local/build.js'])assert(doc.includes(phrase),page+' '+phrase)
   assert(!doc.includes('](out/furigana.html)'))
   const ja=page.endsWith('-ja.md')||page==='README.md'
   const top=doc.split('\n').slice(0,10).join('\n')
   for(const link of ['https://robmar-net.github.io/furigana/','https://github.com/robmar-net/furigana/releases/latest/download/furigana.html','https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS']){
     assert(top.includes(']('+link+')'),page+' '+link)
   }
   assert(doc.includes('SHA-256')&&doc.includes(ja?'未公開':'non-public'),page)
   assert(top.includes('/wiki/Quick-Start-'+(ja?'ja':'en')+')'))
   if(page.startsWith('docs/')){
     assert(doc.includes('actions/workflows/pages.yml')&&doc.includes('Run workflow'))
     assert(doc.includes('三田')&&doc.includes('にっぽんばし'))
     assert(doc.includes(ja?'提案を断って個別に確認':'Decline and review separately'))
   }
   if(page.startsWith('README')){
     assert(top.includes(ja?'記事にふりがなを付け':'Add furigana to'))
     assert(top.includes(ja?'(README.en.md)':'(README.md)'))
     assert(doc.includes(ja?'(docs/runbook-ja.md)':'(docs/runbook-en.md)'))
     assert(doc.includes('/wiki/Legacy)'))
     assert.doesNotMatch(doc,/npm start|npm run build|corrections\//)
   }
   assert(doc.includes('v0.1.1')&&doc.includes('>|')&&doc.includes('TXT'))
 }
})
