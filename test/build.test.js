import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdtemp,readdir,symlink,rename} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {createJob} from '../src/job.js'
import {approve} from '../src/review.js'
import {store} from '../src/workspace.js'
import {build} from '../src/build.js'
import {digest} from '../src/reader.js'

async function sample(){
 const dir=await mkdtemp(path.join(os.tmpdir(),'furi-build-'))
 const db=store(dir)
 await db.init()
 await writeFile(path.join(dir,'site.local.json'),JSON.stringify({site:'hatena',origin:'https://example.org'}))
 const job=await createJob({title:'校正専用の秘密',site:'hatena',url:'https://example.org/entry/private',text:['仕事で駅に']},{
   spans:[{line:0,start:0,end:2,word:'仕事',reading:'しごと'},{line:0,start:3,end:4,word:'駅',reading:'えき'}],
   guards:[[1,1],[2,2]],analyzers:['private-sentinel'],warnings:[]})
 await db.confirm(job)
 const put=(name,data)=>writeFile(path.join(db.corrections,name),JSON.stringify(data))
 return {dir,db,job,put,out:name=>readFile(path.join(dir,'dist',name),'utf8')}
}
test('変更なし、非表示、再構築、公開ファイルの内容',async()=>{
 const {job,dir,put,out}=await sample()
 await put('a.json',approve(job,[],[]))
 await build(dir)
 const first=await out('index.json')
 const hash=JSON.parse(first).entries[job.key]
 const raw=await out('maps/'+hash+'.json')
 assert.equal(await digest(raw),hash)
 assert.deepEqual(JSON.parse(raw).readings,[[[0,2,'しごと'],[3,4,'えき']]])
 const next=await build(dir,'https://cdn.example.org/furi/')
 assert.equal(await out('index.json'),first)
 assert.equal(await readFile(path.join(next.backup,'index.json'),'utf8'),first)
 assert.deepEqual((await readdir(path.join(dir,'dist'))).sort(),['LICENSE','index.json','maps',next.asset.name])
 for(const file of [raw,first,await out(next.asset.name),await out('LICENSE')]){
   for(const secret of [job.code,job.id,job.title,job.text[0],job.url,'private-sentinel','lindera-wasm'])assert(!file.includes(secret))
 }
 await put('a.json',approve(job,[[1,1,'仕事で','しごどで']],['omit']))
 const changed=await build(dir,'https://cdn.example.org/furi/')
 assert.equal(changed.tag,next.tag)
 const stdout=execFileSync(process.execPath,['src/build.js','--base-url','https://cdn.example.org/furi/'],
   {encoding:'utf8',env:{...process.env,FURIGANA_HOME:dir}})
 assert(stdout.split('\n').includes(next.tag))
 const latest=JSON.parse(await out('index.json')).entries[job.key]
 assert.deepEqual(JSON.parse(await out('maps/'+latest+'.json')).readings,[[[3,4,'えき']]])
})
test('不正な入力で前回の公開データを変えない',async()=>{
 const {job,dir,put,out,db}=await sample()
 await assert.rejects(build(dir),/empty/)
 const file=approve(job,[],[])
 await put('a.json',file)
 await build(dir)
 const previous=await out('index.json')
 await put('b.json',file)
 await assert.rejects(build(dir),/a.json.*b.json/)
 for(const bad of [[job.code,job.end,[]],{...file,job:'../x'},{...file,job:'f'.repeat(64)},{...file,edits:[[1]]}]){
   await put('b.json',bad)
   await assert.rejects(build(dir))
 }
 await rename(path.join(db.corrections,'b.json'),path.join(dir,'b.json'))
 await symlink(path.join(dir,'b.json'),path.join(db.corrections,'bad.json'))
 await assert.rejects(build(dir))
 await rename(path.join(db.corrections,'bad.json'),path.join(dir,'link.json'))
 await db.confirm(await createJob({...job,title:'次の版'},job))
 await assert.rejects(build(dir),/stale/)
 await writeFile(path.join(dir,'workspace/jobs',job.id+'.json'),'{}')
 await assert.rejects(build(dir),/job/)
 assert.equal(await out('index.json'),previous)
})

test('使用中のロックを保護し、中断した作業のロックを明示的に退避する',async()=>{
 const {dir,job,put,out}=await sample()
 await put('a.json',approve(job,[],[]))
 await build(dir)
 const old=await out('index.json')
 const lock=path.join(dir,'workspace','build.lock')
 const started=new Date().toISOString()
 const {hostname}=await import('node:os')
 const owner={pid:process.pid,started,host:hostname()}
 const {recoverLock}=await import('../src/build.js')
 await writeFile(lock,JSON.stringify(owner))
 await assert.rejects(build(dir),e=>e.message.includes('PID '+owner.pid)&&e.message.includes(started))
 await assert.rejects(recoverLock(dir),/PID/)
 assert.deepEqual(JSON.parse(await readFile(lock)),owner)
 const stale={...owner,pid:2147483647}
 await writeFile(lock,JSON.stringify(stale))
 await assert.rejects(build(dir),/--recover/)
 const preserved=await recoverLock(dir)
 assert.deepEqual(JSON.parse(await readFile(preserved)),stale)
 await build(dir)
 assert.equal(await out('index.json'),old)
 await writeFile(lock,'')
 await assert.rejects(build(dir),/build.lock/)
 await assert.rejects(recoverLock(dir),/build.lock/)
 assert.equal(await readFile(lock,'utf8'),'')
 assert.equal(await out('index.json'),old)
})

test('別のサイトや旧版の結果が混ざる場合は公開先を切り替えない',async()=>{
 const {job,dir,db,put,out}=await sample()
 await put('a.json',approve(job,[],[]))
 await build(dir)
 const before=await out('index.json')
 for(const spec of [{site:'portal'},{url:'https://other.example.org/entry/private'}]){
   const other=await createJob({...job,...spec},job)
   await db.confirm(other)
   await put('b.json',approve(other,[],[]))
   await assert.rejects(build(dir),/b.json.*site/)
   assert.equal(await out('index.json'),before)
 }
 await rename(path.join(db.corrections,'b.json'),path.join(dir,'b.json'))
 const file=path.join(dir,'workspace/jobs',job.id+'.json')
 const old={...job}
 delete old.locked
 await writeFile(file,JSON.stringify(old))
 await assert.rejects(build(dir),/legacy/)
 await writeFile(path.join(dir,'site.local.json'),JSON.stringify({site:'hatena',origin:'http://example.org'}))
 await assert.rejects(build(dir),/site.local.json/)
 assert.equal(await out('index.json'),before)
})
