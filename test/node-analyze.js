import {builder} from '@patdx/kuromoji'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {analyzeText} from '../src/analysis-core.js'

let ready
// テスト用に作業ディレクトリへ依存せず IPADIC を初期化する。
async function initialize(){
 const base=await builder({loader:{async loadArrayBuffer(name){
   const bytes=await readFile(new URL('../node_modules/@patdx/kuromoji/dict/'+name,import.meta.url))
   return Uint8Array.from(gunzipSync(bytes)).buffer
 }}}).build()
 return {base}
}
export function readyAnalyzers(){
 return ready??=initialize().catch(e=>{ready=null;throw e})
}

export async function analyze(text,locked=[]){
 return analyzeText(text,locked,await readyAnalyzers())
}
