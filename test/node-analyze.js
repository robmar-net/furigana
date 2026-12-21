import {builder} from '@patdx/kuromoji'
import * as lindera from 'lindera-wasm'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {ensureDictionary} from '../src/setup.js'
import {analyzeText} from '../src/analysis-core.js'

let ready
// テスト用に作業ディレクトリへ依存せず IPADIC と UniDic を初期化する。
async function initialize(){
 const dir=process.env.FURIGANA_HOME?undefined:fileURLToPath(new URL('../workspace/assets',import.meta.url))
 const data=await ensureDictionary(dir)
 const base=await builder({loader:{async loadArrayBuffer(name){
   const bytes=await readFile(new URL('../node_modules/@patdx/kuromoji/dict/'+name,import.meta.url))
   return Uint8Array.from(gunzipSync(bytes)).buffer
 }}}).build()
 const wasm=await readFile(new URL('../node_modules/lindera-wasm/lindera_wasm_bg.wasm',import.meta.url))
 lindera.initSync({module:wasm})
 const members=['metadata.json','dict.trie','dict.valsidx','dict.vals','dict.wordsidx','dict.words','matrix.mtx','char_def.bin','unk.bin']
 const dictionaryData=lindera.loadDictionaryFromBytes(...members.map(n=>data['lindera-unidic/'+n]))
 const config=new lindera.TokenizerBuilder()
 let comparison
 try{
   config.setDictionaryInstance(dictionaryData)
   config.setMode(lindera.Mode.normal())
   comparison=config.build()
 }finally{
   config.free()
 }
 return {base,comparison}
}
export function readyAnalyzers(){
 return ready??=initialize().catch(e=>{ready=null;throw e})
}

export async function analyze(text,locked=[]){
 return analyzeText(text,locked,await readyAnalyzers())
}
