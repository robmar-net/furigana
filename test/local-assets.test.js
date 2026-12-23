import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadAssets,verifyAsset} from '../src/local/assets.js'

test('同梱するファイルと権利表記を IPADIC 構成に限定し、破損を拒む',async()=>{
 const {payload,notices}=await loadAssets()
 assert.deepEqual(Object.keys(payload),['ipadic'])
 assert.equal(Object.keys(payload.ipadic).length,12)
 for(const name of [
   'Furigana • robmar / Robert Maron',
   '@patdx/kuromoji 1.0.4 • Takuya Asano and contributors • bundled and adapted for inline loading',
   'doublearray 0.0.2 (vendored in @patdx/kuromoji) • Takuya Asano',
   'MeCab-IPADIC 2.7.0-20070801 via @patdx/kuromoji 1.0.4 • NAIST',
   'fflate 0.8.3',
   'parse5 8.1.1',
   'entities 9.0.0',
   'Apache License',
   'ICOT'
 ])assert(notices.includes(name),name)
 for(const removed of ['UniDic','lindera-wasm','kuromoji 0.1.2','˜˜'])assert(!notices.includes(removed),removed)

 const sample=payload.ipadic['base.dat.gz']
 assert.equal(verifyAsset('base.dat.gz',sample),sample)
 const bad=sample.slice(0,100)
 assert.throws(()=>verifyAsset('base.dat.gz',bad))
 assert.throws(()=>verifyAsset('wasm',bad))
 assert.throws(()=>verifyAsset('zip',bad))
 assert.throws(()=>verifyAsset('../workspace/active',bad))
 assert.throws(()=>verifyAsset('constructor',bad))
 await assert.rejects(loadAssets(async p=>p.endsWith('docs/notices/ipadic-notice.txt')?Buffer.alloc(0):readFile(p)),/missing license: MeCab-IPADIC/)
})

test('docs/notices/doublearray-license.txt が空なら読み込みを拒む',async()=>{
 await assert.rejects(loadAssets(async p=>p.endsWith('docs/notices/doublearray-license.txt')?Buffer.alloc(0):readFile(p)),/missing license: doublearray/)
})

test('package.json の版表記を動的に読み込み、不正な形式を拒む',async()=>{
 const {notices}=await loadAssets(async p=>p==='node_modules/fflate/package.json'?Buffer.from('{"version":"9.9.9"}'):readFile(p))
 assert(notices.includes('fflate 9.9.9'))
 for(const bad of ['{"version":"9.9.9</script>"}','{}','null']){
   await assert.rejects(loadAssets(async p=>p==='node_modules/fflate/package.json'?Buffer.from(bad):readFile(p)),/invalid version: fflate/)
 }
})
