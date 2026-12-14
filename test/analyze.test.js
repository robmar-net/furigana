import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../src/analyze.js'
test('実際の二つの辞書を同じ位置で照合する',async()=>{
 const input=['🙂𠮷野家で仕事で昨日駅へ行った。','三人と12人',' 仕事で仕事で','駅へ行った。','字のない abc']
 const result=await analyze(input)
 const words=result.spans.filter(x=>x.line===0)
 assert(words.some(x=>x.start===5&&x.end===7&&x.reading==='しごと'&&x.supported))
 assert(words.some(x=>x.start===1&&x.reading==='?'))
 assert(words.some(x=>x.start===2))
 assert(result.spans.filter(x=>x.line===1).some(x=>x.reading==='-'))
 for(const w of result.spans)assert.equal(Array.from(input[w.line]).slice(w.start,w.end).join(''),w.word)
 assert.equal(result.spans.filter(x=>x.line===2&&x.word==='仕事').length,2)
 assert.deepEqual(await analyze(input),result)
})
