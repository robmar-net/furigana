import {analyzeText} from '../src/analysis-core.js'
import {compareOffsets} from '../src/offsets.js'
import test from 'node:test'
import assert from 'node:assert/strict'
test('補助面の後の UTF-8 境界を照合し、ずれは拒む',()=>{
 const details=Array(10).fill('エキ')
 assert.equal(compareOffsets('𠮷駅',[{byteStart:4,byteEnd:7,surface:'駅',details}]).get('1:2'),'えき')
 assert.throws(()=>compareOffsets('𠮷駅',[{byteStart:3,byteEnd:7,surface:'駅',details}]))
})
test('解析の失敗を同意とは扱わず、保護範囲を除外する',()=>{
 const error=()=>{throw Error('failed')}
 const ok={tokenize:surface_form=>[{surface_form,reading:'エキ',pronunciation:'エキ'}]}
 const value=analyzeText(['駅','駅'],[0],{base:ok,comparison:{tokenize:error}})
 assert.deepEqual(value.guards,[])
 assert.deepEqual(value.warnings,[{line:1,kind:'comparison'}])
 assert.equal(value.spans.length,1)
 assert.deepEqual(analyzeText(['駅'],[],{base:{tokenize:error}}).warnings,[{line:0,kind:'baseline'}])
})
