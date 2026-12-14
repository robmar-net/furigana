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
