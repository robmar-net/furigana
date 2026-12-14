import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,writeFile,readFile,rename} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {switchRelease} from '../src/release.js'
test('公開先の切り替え失敗時も直前の出力が読める',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'furi-switch-'))
 const current=path.join(dir,'dist'),stage=path.join(dir,'.dist-new')
 for(const d of [current,stage,path.join(dir,'workspace')])await mkdir(d)
 await writeFile(path.join(current,'index.json'),'old')
 await assert.rejects(switchRelease(dir,stage,async(a,b)=>{
   if(a===stage)throw Error('interrupted')
   await rename(a,b)
 }),/interrupted/)
 assert.equal(await readFile(path.join(current,'index.json'),'utf8'),'old')
})
