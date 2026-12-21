import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceFile,passages,fetchPost} from '../src/local/import.js'
const url='https://example.hatenablog.com/entry/one'
const post='<article class="entry"><div class="entry-content"><p>空 &amp; 雨</p><p><img src="//localhost/x">広告</p></div></article>'
const page='<body class="page-entry">'+post
test('公開ページから明示的に本文段落だけを選ぶ',async()=>{
 const options=[]
 assert.deepEqual(await fetchPost(url,async(u,o)=>{options.push(o);return new Response(page,{headers:{'Content-Type':'text/html'}})}),['空 &amp; 雨'])
 assert.equal(options[0].credentials,'omit')
 assert.equal(options[0].redirect,'error')
 assert.equal(options[0].referrerPolicy,'no-referrer')
 assert.throws(()=>passages(page+post))
 for(const u of ['https://localhost/entry/a',url+'?preview=1','https://hatenablog.com.evil.example/entry/abc'])await assert.rejects(fetchPost(u,()=>{throw Error('fetch')}),/url/)
 await assert.rejects(fetchPost(url,()=>Promise.reject(Error('offline'))))
})
test('不正な UTF-8、大きいファイル、キャンセルを拒む',async()=>{
 for(const file of [new Blob([new Uint8Array([255])]),new Blob(['x'.repeat(4000001)]),null])await assert.rejects(sourceFile(file))
 assert.equal(await sourceFile(new Blob(['駅\r\n'])),'駅\r\n')
})

test('指定上限はファイル表示サイズと実バイト数の双方に適用する',async()=>{
 const actual=new Blob(['x'.repeat(4000001)])
 assert.equal((await sourceFile(actual,4000001)).length,4000001)
 await assert.rejects(sourceFile({size:1,arrayBuffer:()=>actual.arrayBuffer()},4000000),/size/)
 await assert.rejects(sourceFile({size:1,arrayBuffer:()=>new Blob(['駅']).arrayBuffer()},2),/size/)
})

test('先頭の UTF-8 BOM を除去しつつサイズ上限と厳密な UTF-8 検証を維持する',async()=>{
 const body='```js\n秘密\n```\n本文'
 const withBom=new Uint8Array([0xef,0xbb,0xbf,...new TextEncoder().encode(body)])
 assert.equal(await sourceFile(new Blob([withBom])),body)
 await assert.rejects(sourceFile(new Blob([withBom]),withBom.byteLength-1),/size/)
 await assert.rejects(sourceFile(new Blob([new Uint8Array([0xef,0xbb,0xbf,0xff])])))
})
