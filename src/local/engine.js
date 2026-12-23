import {builder} from '@patdx/kuromoji'
import {gunzipSync} from 'fflate'

function decode(s){
 if(typeof s!=='string')throw Error('asset')
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
 const raw=atob(s),bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes
}

// 辞書はワーカー内だけで展開し、使い終えた文字列を順に解放する。
export async function initialize(assets,progress){
 if(!assets||typeof assets.ipadic!=='object'||!assets.ipadic)throw Error('asset')
 progress?.('ipadic')
 const base=await builder({loader:{async loadArrayBuffer(name){
   const raw=Object.hasOwn(assets.ipadic,name)?assets.ipadic[name]:undefined
   const data=gunzipSync(decode(raw))
   delete assets.ipadic[name]
   return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
 }}}).build()
 return {base}
}
