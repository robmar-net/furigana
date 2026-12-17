import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {zipSync} from 'fflate'
import {dictionary} from '../src/assets.js'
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

test('辞書 API の制限や一時障害で同じ配布ファイルを試し、内容の検証は省略しない',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'furi-mirror-'))
  const release='https://github.com/lindera/lindera/releases/download/v7.4.2/'+dictionary.name
  const calls=[]
  let status
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url)
    if(url===dictionary.url)return new Response('',{status})
    assert.equal(url,release)
    return {ok:true,url,body:new Response('invalid').body}
  })
  for(status of [403,429,500,502,503,504]){
    calls.length=0
    await assert.rejects(ensureDictionary(dir),/digest mismatch/)
    assert.deepEqual(calls,[dictionary.url,release])
    await assert.rejects(readFile(path.join(dir,dictionary.name)),{code:'ENOENT'})
  }
  status=404
  calls.length=0
  await assert.rejects(ensureDictionary(dir),/HTTP 404/)
  assert.deepEqual(calls,[dictionary.url])
})

test('配布先の一時障害が続けば再試行を打ち切り、辞書を保存しない',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'furi-unavailable-'))
  const calls=[]
  t.mock.method(globalThis,'fetch',async (url,{signal})=>{
    calls.push({url,signal})
    return new Response('',{status:url===dictionary.url?403:504})
  })
  await assert.rejects(ensureDictionary(dir),/HTTP 504/)
  assert.equal(calls.length,4)
  assert.equal(new Set(calls.map(c=>c.signal)).size,1)
  assert.ok(calls.slice(1).every(c=>c.url==='https://github.com/lindera/lindera/releases/download/v7.4.2/'+dictionary.name))
  await assert.rejects(readFile(path.join(dir,dictionary.name)),{code:'ENOENT'})
})
