import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadAssets,verifyAsset} from '../src/local/assets.js'

test('同梱するファイルと権利表記を限定し、破損を拒む',async()=>{
 const {payload,notices}=await loadAssets()
 assert.equal(payload.zip.length,46359995)
 assert.equal(Object.keys(payload.ipadic).length,12)
 for(const name of ['Robert Maron','UniDic','IPADIC','Apache License','doublearray','fflate','entities','parse5','lindera-wasm','NAIST'])assert(notices.includes(name),name)
 const bad=payload.wasm.slice(0,100)
 assert.throws(()=>verifyAsset('wasm',bad))
 assert.throws(()=>verifyAsset('zip',bad))
 assert.throws(()=>verifyAsset('../workspace/active',bad))
 assert.throws(()=>verifyAsset('constructor',bad))
 assert.deepEqual(Object.keys(payload).sort(),['ipadic','wasm','zip'])
 await assert.rejects(loadAssets(async p=>p.endsWith('NOTICE.md')?Buffer.alloc(0):readFile(p)))
})
test('docs/notices/doublearray-license.txt が空なら読み込みを拒む',async()=>{
 await assert.rejects(loadAssets(async p=>p.endsWith('docs/notices/doublearray-license.txt')?Buffer.alloc(0):readFile(p)),/missing license: doublearray/)
})
