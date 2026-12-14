import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {zipSync} from 'fflate'
import {ensureDictionary} from '../src/setup.js'

test('辞書の検証・中断からの再試行・オフライン再利用',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'furi-data-'))
  const data=zipSync({'dict/file.bin':new Uint8Array([5,6,7])})
  const meta={name:'fixture.zip',bytes:data.length,sha:createHash('sha256').update(data).digest('hex'),members:{'dict/file.bin':3}}
  await assert.rejects(ensureDictionary(dir,meta,async()=>{throw Error('offline')}),/offline/)
  await assert.rejects(ensureDictionary(dir,meta,async()=>new Uint8Array(data.length)),/digest/)
  const entry=await ensureDictionary(dir,meta,async()=>data)
  assert.deepEqual([...entry['dict/file.bin']],[5,6,7])
  const fail=async()=>{throw Error('no internet')}
  await ensureDictionary(dir,meta,fail)
  await writeFile(path.join(dir,meta.name),'bad')
  await assert.rejects(ensureDictionary(dir,meta,fail),/internet/)
  assert.equal(await readFile(path.join(dir,meta.name),'utf8'),'bad')
  await ensureDictionary(dir,meta,async()=>data)
  const invalid=zipSync({'../file.bin':new Uint8Array(3)})
  const bad={...meta,bytes:invalid.length,sha:createHash('sha256').update(invalid).digest('hex')}
  await assert.rejects(ensureDictionary(dir,bad,async()=>invalid),/member/)
  await ensureDictionary(dir,meta,fail)
})
