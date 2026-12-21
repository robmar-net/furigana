import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadAssets,verifyAsset} from '../src/local/assets.js'

test('同梱するファイルと権利表記を限定し、破損を拒む',async()=>{
 const {payload,notices}=await loadAssets()
 assert.equal(payload.zip.length,46359995)
 assert.equal(Object.keys(payload.ipadic).length,12)
 for(const name of ['Robert Maron','UniDic','IPADIC','Apache License','doublearray','fflate','entities','parse5','lindera-wasm','NAIST','ICOT','via @patdx/kuromoji 1.0.4'])assert(notices.includes(name),name)
 assert(!notices.includes('kuromoji 0.1.2'))
 assert(!notices.includes('˜˜'))
 const bad=payload.wasm.slice(0,100)
 assert.throws(()=>verifyAsset('wasm',bad))
 assert.throws(()=>verifyAsset('zip',bad))
 assert.throws(()=>verifyAsset('../workspace/active',bad))
 assert.throws(()=>verifyAsset('constructor',bad))
 assert.deepEqual(Object.keys(payload).sort(),['ipadic','wasm','zip'])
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
