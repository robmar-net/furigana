import {builder} from '@patdx/kuromoji'
import * as lindera from 'lindera-wasm'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {ensureDictionary} from './setup.js'
import {dictionary} from './assets.js'
import {compareOffsets,splitSource,han,hiragana} from './offsets.js'

let ready
async function initialize(){
 const data=await ensureDictionary()
 const base=await builder({loader:{async loadArrayBuffer(name){
   const bytes=await readFile(new URL('../node_modules/kuromoji/dict/'+name,import.meta.url))
   return Uint8Array.from(gunzipSync(bytes)).buffer
 }}}).build()
 const wasm=await readFile(new URL('../node_modules/lindera-wasm/lindera_wasm_bg.wasm',import.meta.url))
 lindera.initSync({module:wasm})
 const members=['metadata.json','dict.trie','dict.valsidx','dict.vals','dict.wordsidx','dict.words','matrix.mtx','char_def.bin','unk.bin']
 const dictionaryData=lindera.loadDictionaryFromBytes(...members.map(n=>data['lindera-unidic/'+n]))
 const config=new lindera.TokenizerBuilder()
 config.setDictionaryInstance(dictionaryData)
 config.setMode(lindera.Mode.normal())
 const comparison=config.build()
 config.free()
 return {base,comparison}
}
export function readyAnalyzers(){
 return ready??=initialize().catch(e=>{ready=null;throw e})
}

export async function analyze(text){
 const {base,comparison}=await readyAnalyzers()
 const spans=[],guards=[],warnings=[]
 for(const [line,s] of text.entries()){
   if(!han.test(s))continue
   let tokens,other
   try{tokens=splitSource(s,part=>base.tokenize(part))}
   catch{warnings.push({line,kind:'baseline'});continue}
   try{other=compareOffsets(s,comparison.tokenize(s))}
   catch{warnings.push({line,kind:'comparison'});other=new Map()}
   const units=[]
   for(const [i,t] of tokens.entries()){
     if(han.test(t.word))units.push({...t})
     else if(/^[0-9０-９]+$/u.test(t.word)&&han.test(tokens[i+1]?.word||''))units.push({...t,reading:'-'})
   }
   const ends=new Map(units.map((t,i)=>[t.end,i]))
   const starts=new Map(units.map((t,i)=>[t.start,i]))
   const chars=Array.from(s)
   for(const [range,pron] of other){
     const [a,b]=range.split(':').map(Number),i=starts.get(a),j=ends.get(b)
     if(i===undefined||j===undefined||j<i)continue
     let original='',at=a
     for(let k=i;k<=j;k++){
       const t=units[k]
       original+=chars.slice(at,t.start).join('')+(t.reading==='-'?t.word:t.reading)
       at=t.end
     }
     if(hiragana(original)===pron){
       guards.push([spans.length+i+1,spans.length+j+1])
       if(i===j)units[i].supported=true
     }
   }
   for(const t of units)spans.push({...t,line})
 }
 return {spans,guards,warnings,analyzers:['@patdx/kuromoji@1.0.4','IPADIC/kuromoji@0.1.2','lindera-wasm@7.4.2',dictionary.sha]}
}
