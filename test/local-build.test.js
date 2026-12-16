import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pack,writeEditor,checkInput} from '../src/local/build.js'

test('単一 HTML の不足、外部参照、閉じタグ、私的ファイルを拒む',()=>{
 const fields={VERSION:'v0.2.1',APP:'abc',NOTICES:'copyright',ENGINE:'x',STYLE:'css',TOGGLE:'y',ASSETS:'{}'}
 const template=Object.keys(fields).map(k=>'/*'+k+'*/').join(' ')
 assert.equal(pack(template,fields),Object.values(fields).join(' '))
 assert.throws(()=>pack(template,{...fields,VERSION:'v0.2.1<'}),/invalid VERSION/)
 assert.throws(()=>pack(template,{...fields,NOTICES:''}))
 assert.throws(()=>pack(template,{...fields,ENGINE:'</ScRiPt>'}))
 assert.throws(()=>pack('<!--empty-->',fields))
 assert.throws(()=>pack(template+'<script src="remote.js"></script>',fields))
 assert.throws(()=>checkInput('workspace/jobs/private.js'))
 assert.throws(()=>checkInput('node_modules/unknown/index.js'))
 assert.throws(()=>checkInput('src/reader.js'))
 assert.doesNotThrow(()=>checkInput('src/local/reading-evidence.js'))
 assert.doesNotThrow(()=>checkInput('src/local/recovery.js'))
 assert.throws(()=>checkInput('src/local/recovery.json'))
 assert.throws(()=>checkInput('test/reading-metrics.js'))
})
test('生成の失敗で前の成果物を壊さない',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'furi-output-'))
 const file=join(dir,'furigana.html')
 await writeFile(file,'old')
 await assert.rejects(writeEditor(dir,async()=>{throw Error('missing')}))
 assert.equal(await readFile(file,'utf8'),'old')
 assert.deepEqual(await readdir(dir),['furigana.html'])
})
