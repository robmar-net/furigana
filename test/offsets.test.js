import test from 'node:test'
import assert from 'node:assert/strict'
import {compareOffsets,splitSource} from '../src/offsets.js'
test('結合文字を変えず、UTF-8 の途中や欠落を拒む',()=>{
 const t='🙂𠮷野家で仕事で'
 const item={surface:'仕事',byteStart:17,byteEnd:23,details:{9:'シゴト'}}
 assert.equal(compareOffsets(t,[item]).get('5:7'),'しごと')
 for(const v of [{...item,byteStart:18},{...item,surface:'別字'}])assert.throws(()=>compareOffsets(t,[v]))
 assert.throws(()=>splitSource('今日',()=>[{surface_form:'今'}]))
 assert.equal(splitSource('が昨日',s=>[{surface_form:s}])[0].end,4)
})
