import assert from 'node:assert/strict'
import test from 'node:test'
import {review} from '../src/review.js'
import {Session} from '../src/local/session.js'
import {parseSource,removeGenerated} from '../src/local/source.js'
test('同じ語の一方を直し、再度追加しても変更せず全解除できる',()=>{
 const raw='日本橋。日本橋。'
 const s=new Session(parseSource(raw),{spans:[0,4].map(start=>({line:0,start,end:start+3,word:'日本橋',reading:'にほんばし'})),guards:[[1,2]],warnings:[],places:[0,1].map(index=>({index,readings:["にほんばし","にっぽんばし"]}))})
 // 旧版の確認件数を変えず、単一ファイル版では地名ごとに確認する。
 assert.equal(review(s.job,[]).length,0)
 assert.equal(s.remaining,2)
 s.proposals(s.snapshot().job,[])
 assert.equal(s.remaining,2)
 s.choose(s.items[0],'keep')
 assert.throws(()=>s.output())
 s.edit(s.ranges[1],'にっぽんばし')
 assert(s.output().includes('にほんばし'))
 assert(s.output().includes('にっぽんばし'))
 const doc=parseSource(s.output())
 const opened=new Session(doc,{spans:[],guards:[],warnings:[]})
 assert.equal(opened.output(),s.output())
 opened.edit(opened.ranges[0],null)
 assert.equal(opened.output().match(/<ruby /g).length,1)
 assert.equal(removeGenerated(parseSource(opened.output())),raw)
})
test('未知語、数字、失敗行は AI を使わなくても確認する',()=>{
 const s=new Session(parseSource('四月。𠮷。\n空'),{spans:[{line:0,start:0,end:2,word:'四月',reading:'しがつ'},{line:0,start:3,end:4,word:'𠮷',reading:'?'}],guards:[[1,1]],warnings:[{line:1,kind:'baseline'}]})
 assert.equal(s.remaining,3)
 assert.throws(()=>s.output())
 s.choose(s.items[0],'keep')
 s.edit(s.ranges[1],'よし')
 assert.equal(s.remaining,1)
 s.choose(s.items[2],'ack')
 s.edit({line:1,start:0,end:1,word:'空'},'そら')
 assert(s.output().includes('そら'))
 assert.throws(()=>s.edit(s.ranges[0],'<b>'))
})

test('辞書の照合失敗は現在の読みを保持し、手動ルビの警告も消さない',()=>{
 const s=new Session(parseSource('<ruby>町<rt>まち</rt></ruby>三田'),{
   spans:[{line:1,start:0,end:2,word:'三田',reading:'みた'}],guards:[[1,1]],warnings:[],places:[{index:0,readings:[]}]})
 assert.deepEqual(s.items[0].reasons.sort(),['context','placeLookup'])
 assert.deepEqual(s.items[0].candidates,[])
 assert.throws(()=>s.output())
 s.choose(s.items[0],'keep')
 assert.match(s.output(),/三田<rt>みた/)
})

test('一文字の別読み、助数詞、照合失敗と行警告は残し、同じ箇所は一度だけ聞く',()=>{
 const spans=['一','冊','角','方'].map((word,start)=>({word,start,line:0,end:start+1,reading:['いち','さつ','かど','かた'][start]}))
 const s=new Session(parseSource('一冊角方'),{spans,guards:[[1,2],[4,4]],warnings:[{line:0,kind:'baseline'}],
   common:[{index:2,readings:['かど','つの']},{index:3,readings:[]}]})
 assert.equal(s.remaining,4)
 assert.deepEqual(s.items[1].reasons,['unconfirmed','common'])
 assert.deepEqual(s.items[2].reasons,['commonLookup'])
 assert.deepEqual(s.items[0].reasons,['number'])
 s.choose(s.items[1],'omit')
 assert.equal(s.remaining,3)
 assert.throws(()=>s.output())
})
