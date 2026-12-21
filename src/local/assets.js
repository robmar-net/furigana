import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {unzipSync} from 'fflate'
import {dictionary} from '../assets.js'
import {cache} from '../setup.js'

// 配布物に含めるバイナリは固定したものだけを読み込む。
const checksums={
  "base.dat.gz": "0803327762e1c93ca731e4319ab8343340f2806bb84941207782cde9d2d5a8eb",
  "cc.dat.gz": "02b7631be0d4de3a1a75cd9f9cc51536e4f94c9e6b389b813e06ba0f6e7de765",
  "check.dat.gz": "193ae0035fff6fe812b58d9ee730e7a7d7ee601d918481ce51075c58114f6cc9",
  "tid.dat.gz": "d43d831cb6fb0f0a411739cd287a6d5e998e121a8daca614df14a81a0dcac586",
  "tid_map.dat.gz": "33efd5ffd87a70f669add093fa39dee44341d58f940844ef107c8fd98bb795b2",
  "tid_pos.dat.gz": "60dbfc99a6ab993f30c5dab648bec6ad7f9aaefa5c14e1843837d95e509f8895",
  "unk.dat.gz": "f7f991cdeb9bfd3e9c0e4577cc50ee0815a11c508cccd444a9d3ab3c81521100",
  "unk_char.dat.gz": "9a8e86fd9aff32d323fbb59f5a7006f05927a11f8173c90712cc56293aeb3225",
  "unk_compat.dat.gz": "50f60aa29bc2e86c2903ab8c825bb6fa604d2b294d96941c1d3924259791899d",
  "unk_invoke.dat.gz": "6b210889548457c3006913afd12c8b525562255f2709e404604be9614a25e94c",
  "unk_map.dat.gz": "6df12460e5477230bb6fd9641def918b699fc0a8868016b6c9f794488630509b",
  "unk_pos.dat.gz": "5b183a29f281acc7e0542beca47b83f7985047c0a2d27e78a66f32276be5ad11",
  "wasm": "69ab7aa76843b94fa8581da41691ff553198ccf988e9981ec7e0bad24f8a59a7"
}
export function verifyAsset(name,bytes){
 const expected=name==='zip'?dictionary.sha:checksums[name]
 if(!Object.hasOwn(checksums,name)&&name!=='zip'||createHash('sha256').update(bytes).digest('hex')!==expected)
   throw Error('asset mismatch: '+name)
 return bytes
}

export async function loadAssets(read=readFile){
 const ipadic={}
 for(const name of Object.keys(checksums)){
   if(name!=='wasm')ipadic[name]=verifyAsset(name,await read('node_modules/@patdx/kuromoji/dict/'+name))
 }
 const wasm=verifyAsset('wasm',await read('node_modules/lindera-wasm/lindera_wasm_bg.wasm'))
 const zip=verifyAsset('zip',await read(join(cache,dictionary.name)))
 const names=new Set(Object.keys(dictionary.members))
 const entries=unzipSync(zip,{filter({name,originalSize}){
   if(!names.delete(name)||dictionary.members[name]!==originalSize)throw Error('archive')
   return name.endsWith('/NOTICE.txt')
 }})
 if(names.size)throw Error('incomplete')
 const unidic=new TextDecoder().decode(entries['lindera-unidic/NOTICE.txt'])
 if(!unidic.includes('UniDic Consortium'))throw Error('notice')
 const version=async pkg=>{
   const raw=JSON.parse((await read('node_modules/'+pkg+'/package.json')).toString('utf8'))?.version
   if(typeof raw!=='string'||!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(raw))throw Error('invalid version: '+pkg)
   return raw
 }
 const v={}
 for(const pkg of ['@patdx/kuromoji','fflate','lindera-wasm','parse5','entities'])v[pkg]=await version(pkg)
 const licenses=[
   ['Furigana • robmar / Robert Maron','LICENSE'],
   ['@patdx/kuromoji '+v['@patdx/kuromoji']+' • Takuya Asano and contributors • bundled and adapted for inline loading','node_modules/@patdx/kuromoji/LICENSE-2.0.txt'],
   ['doublearray 0.0.2 (vendored in @patdx/kuromoji) • Takuya Asano','docs/notices/doublearray-license.txt'],
   ['MeCab-IPADIC 2.7.0-20070801 via @patdx/kuromoji '+v['@patdx/kuromoji']+' • NAIST','docs/notices/ipadic-notice.txt'],
   ['fflate '+v.fflate,'node_modules/fflate/LICENSE'],
   ['lindera-wasm '+v['lindera-wasm'],'node_modules/lindera-wasm/LICENSE'],
   ['parse5 '+v.parse5,'node_modules/parse5/LICENSE'],
   ['entities '+v.entities,'node_modules/entities/LICENSE']
 ]
 const parts=['Bundled JavaScript has been repackaged for offline use. Third-party components retain their own terms.']
 for(const [label,path] of licenses){
   const text=(await read(path)).toString('utf8')
   if(text.trim().length<100)throw Error('missing license: '+label)
   parts.push(label+'\n'+text)
 }
 parts.push('UniDic 2.1.2 • Lindera '+v['lindera-wasm']+'\n'+unidic)
 return {payload:{ipadic,wasm,zip},notices:parts.join('\n\n')}
}
