import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {importPage,publicIP,fetchPage} from '../src/import.js'
import {limits} from '../src/settings.js'
const html=readFileSync('test/fixtures/hatena.html','utf8')
const url='https://example.org/entry/rain'
const settings={site:'hatena',origin:'https://example.org'}
test('保存した HTML と指定サイトを同じ規則で扱う',async()=>{
 const x=await importPage({url},settings,async u=>({url:u,html}))
 const y=await importPage({html:html+'<script>throw 1</script><img src="https://invalid.example/path">',url},settings)
 assert.deepEqual(x.text,y.text)
 assert.equal(y.notes[0],'澪（みお）')
 await assert.rejects(importPage({html},settings))
 await assert.rejects(importPage({html:html+html,url},settings))
 await assert.rejects(importPage({html,url:'https://example.net/entry/x'},settings))
})
test('内部ネットワーク、別の接続先、過剰な転送を拒否する',async()=>{
 for(const a of ['127.0.0.1','10.0.0.1','::1','::ffff:192.168.0.1','169.254.169.254','fe80::a','bad'])assert(!publicIP(a))
 assert(publicIP('1.1.1.1'))
 const previous=limits.timeout
 limits.timeout=15
 try{await assert.rejects(fetchPage(url,settings,()=>new Promise(resolve=>setTimeout(resolve,80))),e=>e.reason==='network')}
 finally{limits.timeout=previous}
 for(const u of ['http://example.org/entry/x','https://user@example.org/entry/x','https://localhost/entry/x'])
   await assert.rejects(fetchPage(u,settings))
 await assert.rejects(fetchPage(url,settings,async()=>({location:'https://evil.example/'})))
 await assert.rejects(fetchPage(url,settings,async()=>({location:url})))
 await assert.rejects(importPage({html:'字'.repeat(1400000),url},settings))
})

test('手動ルビの親文字と公開部分だけを両言語の依頼に含める',async()=>{
 const {request}=await import('../src/exchange.js')
 const {createJob}=await import('../src/job.js')
 const source=html.replace('class="entry-title">雨の駅','class="entry-title">雨<span hidden>題名予備</span><ruby>駅<rp>(</rp><rt>えき</rt><rp>)</rp></ruby><i style="visibility:hidden">隠し題</i>')
   .replace('昨日、','<b style="DISPLAY: NONE !important"><i>作文予備</i></b><span style="visibility: hidden">隠し本文</span><span style="content-visibility:hidden">隠し領域</span>昨日、')
   .replace('<ruby>澪','<span style="display:none"><ruby>海<rt>うみ</rt></ruby></span><ruby>澪')
 const page=await importPage({url,html:source},settings)
 assert.equal(page.title,'雨駅')
 assert.deepEqual(page.notes,['澪（みお）'])
 assert.deepEqual(page.text,(await importPage({url,html},settings)).text)
 const task=await createJob(page,{spans:[],guards:[],warnings:[],analyzers:[]})
 for(const lang of ['en','ja']){
   const txt=request(task,lang).text
   assert.match(txt,/雨駅/)
   assert.doesNotMatch(txt,/題名予備|えき|隠し題|作文予備|隠し本文|隠し領域|海|うみ|みお/)
   assert.equal(txt.split('澪').length,2)
 }
})

test('親文字を変えると依頼と版が変わり、編集番号は付かない',async()=>{
 const {analyze}=await import('../src/analyze.js')
 const {createJob}=await import('../src/job.js')
 const {request}=await import('../src/exchange.js')
 const jobs=[]
 for(const city of ['東京','大阪']){
   const html='<body class="page-entry"><article class="entry"><div class="entry-content"><ruby>'+city+'<rp>注</rp><rt>秘密</rt></ruby>の日本橋。</div></article>'
   const page=await importPage({url,html},settings)
   const baseline=await analyze(page.text,page.locked)
   const job=await createJob(page,baseline)
   jobs.push(job)
   assert.deepEqual(job.locked,[0])
   assert.deepEqual(job.spans.map(t=>t.word),['日本橋'])
   for(const lang of ['en','ja']){
     const {text}=request(job,lang)
     assert(text.includes('"'+city+'"\n2 "の〈1|日本橋|にほんばし〉。"'))
     assert.doesNotMatch(text,/秘密|注〈|<rp>|"注"/)
   }
   await assert.rejects(createJob(page,{...baseline,spans:[{line:0}]}))
 }
 assert.notEqual(jobs[0].revision,jobs[1].revision)
 assert.notEqual(jobs[0].id,jobs[1].id)
})
