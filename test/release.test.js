import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,writeFile,readFile,rename} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {switchRelease,readerAsset,footerTag} from '../src/release.js'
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

test('実際のバイト列を固定し、公開先に合ったタグを出す',async()=>{
 const bytes=await readFile('src/reader.js')
 const original=readerAsset(bytes),altered=readerAsset(Buffer.concat([bytes,Buffer.from([10])]))
 assert.notEqual(original.name,altered.name)
 assert.notEqual(original.integrity,altered.integrity)
 const tag=footerTag(original,'hatena','https://static.example.org/furigana/')
 assert.equal(tag,(await readFile('examples/hatena-footer.html','utf8')).trim())
 const portal=footerTag(original,'portal','https://example.org/furigana/')
 assert(portal.includes('.js?site=portal'))
 assert((await readFile('examples/portal.html','utf8')).includes(portal))
 for(const bad of ['http://a/','https://a/b','https://a/?x/','https://a/#/','https://user@a/','https://a/&quot;/'])
   assert.throws(()=>footerTag(original,'hatena',bad))
})
