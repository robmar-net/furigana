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
 const file=await (await call({op:'save',id:draft.id,proposals:[],choices:[]})).json()
 assert.equal((await call({op:'open',raw:JSON.stringify(file)})).status,200)
})
