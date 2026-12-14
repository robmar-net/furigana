import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,stat} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {createJob} from '../src/job.js'
import {store} from '../src/workspace.js'
test('確定済みの記事の版を再起動後も保ち、古い版への誤適用を防ぐ',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'furi-ws-'))
 const one=await createJob({url:'https://example.org/entry/a',title:'雨',site:'hatena',text:['雨']},{spans:[],guards:[],warnings:[],analyzers:[]})
 const two=await createJob({...one,text:['雪']},one)
 const a=store(dir)
 await a.init()
 await a.confirm(one);await a.confirm(one)
 assert.equal((await stat(path.join(dir,'workspace/jobs',one.id+'.json'))).mode&0o077,0)
 const b=store(dir)
 assert.equal((await b.read(one.id)).id,one.id)
 await assert.rejects(b.read('../no'))
 await b.confirm(two)
 await assert.rejects(b.read(one.id))
 assert.equal((await b.read(one.id,false)).id,one.id)
 await writeFile(path.join(dir,'workspace/jobs',two.id+'.json'),'{}')
 await assert.rejects(b.read(two.id))
})
