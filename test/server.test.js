import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'
import {mkdtemp,readFile} from 'node:fs/promises'
import {serve} from '../src/server.js'
test('別のサイトから操作できず、確認しないと保存されない',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'furi-server-'))
 const html=await readFile('test/fixtures/hatena.html','utf8')
 const config={site:'hatena',origin:'https://example.org'}
 const app=await serve({dir,config})
 t.after(()=>app.server.close())
 const url=app.url
 const start=await fetch(url+'/')
 assert.doesNotMatch(await start.text(),/href="data:/)
 assert.equal((await fetch(url+'/favicon.ico')).status,204)
 const session=await (await fetch(url+'/session')).json()
 const headers={origin:url,'content-type':'application/json','x-furigana':session.token}
 const call=(data,changes={})=>fetch(url+'/api',{method:'POST',headers:{...headers,...changes},body:JSON.stringify(data)})
 assert.equal((await call({},{origin:'https://bad.example'})).status,403)
 assert.equal((await call({},{'x-furigana':'invalid'})).status,403)
 assert.equal((await fetch(url+'/workspace/jobs/abc')).status,404)
 const prepare=async()=>await (await call({op:'prepare',html,url:config.origin+'/entry/a'})).json()
 const draft=await prepare()
 assert.match(draft.id,/^[a-f0-9]{64}$/)
 assert.equal((await call({op:'request',id:draft.id,lang:'ja'})).status,400)
 assert.equal((await call({op:'confirm',id:draft.id})).status,200)
 assert.equal((await call({op:'request',id:draft.id,lang:'ja'})).status,200)
 const later=await (await call({op:'prepare',html:html.replace('昨日','明日'),url:config.origin+'/entry/a'})).json()
 assert.notEqual(later.id,draft.id)
 assert.equal((await call({op:'cancel',id:later.id})).status,200)
 assert.equal((await call({op:'confirm',id:later.id})).status,400)
 const error=await call({op:'reply',id:draft.id,raw:'昨日/no-json'})
 assert.equal(error.status,400)
 assert(!(await error.text()).includes('昨日'))
 const save={op:'save',id:draft.id,proposals:[]}
 for(const choices of [[],['pending','keep','keep'],['custom:夏','keep','keep']])
   assert.equal((await call({...save,choices})).status,400)
 const file=await (await call({...save,choices:['keep','custom:よし','keep']})).json()
 assert.equal((await call({op:'open',raw:JSON.stringify(file)})).status,200)
})

test('同じ作業場所でも、別の設定での開き直しと直接保存は拒む',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'furi-site-'))
 const origin='https://example.org'
 async function start(site,host){
   const app=await serve({dir,config:{site,origin:host}})
   t.after(()=>app.server.close())
   const session=await (await fetch(app.url+'/session')).json()
   return data=>fetch(app.url+'/api',{method:'POST',headers:{origin:app.url,'content-type':'application/json','x-furigana':session.token},body:JSON.stringify(data)})
 }
 const call=await start('hatena',origin)
 const html='<body class="page-entry"><article class="entry"><div class="entry-content">資料を利用する。</div></article>'
 const {id}=await (await call({op:'prepare',url:origin+'/entry/a',html})).json()
 await call({op:'confirm',id})
 const save={op:'save',id,proposals:[[2,2,'利用','りゆう']],choices:['keep']}
 assert.equal((await call({...save,choices:['pending']})).status,400)
 const raw=await (await call(save)).text()
 assert.deepEqual(JSON.parse(raw).edits,[])
 for(const other of [await start('portal',origin),await start('hatena','https://other.example')]){
   for(const op of [save,{op:'open',raw},{op:'request',id,lang:'ja'}])
     assert.equal((await (await other(op)).json()).error,'site')
 }
})
