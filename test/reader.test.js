import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {readFileSync} from 'node:fs'
import {extractPage,revision,validateMap,address} from '../src/reader.js'

const url='https://example.org/entry/mokuji'
const page=name=>new JSDOM(readFileSync('test/fixtures/'+name+'.html','utf8'),{url}).window.document
test('個別記事だけを読み、本文の境界を保存する',async()=>{
 const doc=page('hatena')
 const entry=extractPage(doc,url)
 assert.equal(entry.uuid,'12345678901234567890')
 assert.deepEqual(entry.text,['昨日、駅へ行った。','雨','がやむと、','澪','は傘を開いた。','🙂𠮷野家で仕事で'])
 assert.deepEqual(entry.locked,[3])
 assert.notEqual(await revision(entry.text,entry.locked),await revision(entry.text))
 assert.throws(()=>validateMap({v:1,key:'k',revision:'r',readings:[[[0,1,'みお']]]},'k','r',['澪'],[0]))
 assert.equal(address(url+'?utm_source=x#y'),url)
 assert.equal(address('https://example.org/entry/2026/01/02/120000').endsWith('120000'),true)
 for(const path of ['/','/archive','/draft/preview','/entry/'])assert.throws(()=>address('https://example.org'+path))
 assert.notEqual(await revision(['今','日']),await revision(['今日']))
 assert.throws(()=>extractPage(page('list'),url))
 doc.querySelector('.entry').after(doc.querySelector('.entry').cloneNode(true))
 assert.throws(()=>extractPage(doc,url))
 assert.equal(extractPage(page('portal'),'https://example.org/story?id=12','portal').text[1],'また明日。')
})
test('文字位置と読みを全件検査する',()=>{
 const m={v:1,key:'k',revision:'r',readings:[[[5,7,'しごと']]]}
 const check=rows=>validateMap({...m,readings:rows},'k','r',['🙂𠮷野家で仕事で'])
 check(m.readings)
 for(const x of [[],[[[5,7,'<b>']]],[[[5,7,'し'],[6,8,'ご']]],[[[5,9,'ご']]],[[[0,1,'あ']]],[[[5,7,'?']]]])
   assert.throws(()=>check(x))
})

test('非表示の祖先を除外し、旧版の本文と区別する',async()=>{
 const doc=page('hatena')
 const root=doc.querySelector('.entry-content')
 const before=extractPage(doc,url)
 const paragraph=root.querySelector('p')
 paragraph.setAttribute('style','visibility: collapse')
 const after=extractPage(doc,url)
 assert.deepEqual(after.text,before.text.slice(1))
 assert.notEqual(await revision(before.text),await revision(after.text))
 root.parentElement.setAttribute('style','display: none')
 assert.throws(()=>extractPage(doc,url))
})
