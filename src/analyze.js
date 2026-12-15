import {builder} from '@patdx/kuromoji'
import * as lindera from 'lindera-wasm'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {ensureDictionary} from './setup.js'
import {dictionary} from './assets.js'
import {compareOffsets,splitSource,han,agreements} from './offsets.js'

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

export async function analyze(text,locked=[]){
 const {base,comparison}=await readyAnalyzers()
 const spans=[],guards=[],warnings=[]
 const protectedLines=new Set(locked)
 for(const [line,s] of text.entries()){
   if(protectedLines.has(line)||!han.test(s))continue
   let tokens,other
   try{tokens=splitSource(s,part=>base.tokenize(part))}
   catch{warnings.push({line,kind:'baseline'});continue}
   try{other=compareOffsets(s,comparison.tokenize(s))}
   catch{warnings.push({line,kind:'comparison'});other=new Map()}
   const bounds=[spans.length]
   for(const [i,t] of tokens.entries()){
     const {start,end,word,reading}=t
     if(han.test(word))spans.push({start,end,word,reading,line})
     else if(/^[0-9０-９]+$/u.test(word)&&han.test(tokens[i+1]?.word||''))spans.push({start,end,word,reading:'-',line})
     bounds.push(spans.length)
   }
   for(const [i,j] of agreements(tokens,other)){
     const first=bounds[i]+1,last=bounds[j]
     if(first>last)continue
     guards.push([first,last])
     if(first===last)spans[first-1].supported=true
   }
 }
 return {spans,guards,warnings,analyzers:['@patdx/kuromoji@1.0.4','IPADIC/kuromoji@0.1.2','lindera-wasm@7.4.2',dictionary.sha]}
}
