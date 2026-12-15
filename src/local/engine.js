import {builder} from '@patdx/kuromoji'
import * as lindera from 'lindera-wasm'
import {gunzipSync,unzipSync} from 'fflate'
import {dictionary} from '../assets.js'

function decode(s){
 if(typeof s!=='string')throw Error('asset')
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
 const raw=atob(s),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes
}

// 大きい辞書はワーカー内だけで展開し、使い終えた文字列を順に解放する。
export async function initialize(assets,progress){
 progress('ipadic')
 const base=await builder({loader:{async loadArrayBuffer(name){
   const data=gunzipSync(decode(assets.ipadic[name]))
   delete assets.ipadic[name]
   return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
 }}}).build()
 progress('unidic')
 lindera.initSync({module:decode(assets.wasm)})
 delete assets.wasm
 const zip=decode(assets.zip)
 delete assets.zip
 if(zip.length!==dictionary.bytes)throw Error('zip')
 const data=unzipSync(zip)
 const members=['metadata.json','dict.trie','dict.valsidx','dict.vals','dict.wordsidx','dict.words','matrix.mtx','char_def.bin','unk.bin']
 const dict=lindera.loadDictionaryFromBytes(...members.map(n=>{
   const name='lindera-unidic/'+n
   if(data[name]?.length!==dictionary.members[name])throw Error('entry')
   return data[name]
 }))
 const config=new lindera.TokenizerBuilder()
 config.setDictionaryInstance(dict)
 config.setMode(lindera.Mode.normal())
 const comparison=config.build()
 config.free()
 return {base,comparison}
}
