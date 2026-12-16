import test from 'node:test'
import assert from 'node:assert/strict'
import {compareOffsets,splitSource,agreements} from '../src/offsets.js'
test('結合文字を変えず、UTF-8 の途中や欠落を拒む',()=>{
 const t='🙂𠮷野家で仕事で'
 const item={surface:'仕事',byteStart:17,byteEnd:23,details:{9:'シゴト'}}
 assert.equal(compareOffsets(t,[item]).get('5:7'),'しごと')
 for(const v of [{...item,byteStart:18},{...item,surface:'別字'}])assert.throws(()=>compareOffsets(t,[v]))
 assert.throws(()=>splitSource('今日',()=>[{surface_form:'今'}]))
 assert.equal(splitSource('が昨日',s=>[{surface_form:s}])[0].end,4)
})

test('分割方向が逆でも、欠落や未確定の境界には合意を付けない',()=>{
 const token=(start,end,pron)=>({start,end,pron})
 const a=token(0,1,'とう'),b=token(1,2,'きょー')
 assert.deepEqual(agreements([a,b],new Map([['0:2','とうきょー']])),[[0,2]])
 const parts=new Map([['0:1','とう'],['1:2','きょー']])
 assert.deepEqual(agreements([token(0,2,'とうきょー')],parts),[[0,1]])
 for(const t of [[a],[a,token(1,2,null)],[a,token(2,3,'きょー')]])
   assert.deepEqual(agreements(t,new Map([['0:2','とうきょー']])),[])
 assert.deepEqual(agreements([token(0,3,'とうきょー')],parts),[])
})

test('単語の境界が一致したときだけ照合用の品詞を参照できる',()=>{
 const details=new Map()
 const t={surface:'映画',byteStart:0,byteEnd:6,isUnknown:false,details:{9:'エーガ'}}
 compareOffsets('映画',[t],details)
 assert.equal(details.get('0:2'),t)
 const split=new Map()
 compareOffsets('映画',[{...t,surface:'映',byteEnd:3},{...t,surface:'画',byteStart:3}],split)
 assert(!split.has('0:2'))
})
