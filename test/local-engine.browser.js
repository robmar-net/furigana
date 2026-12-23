import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {chromium,webkit} from 'playwright'
import {loadAssets} from '../src/local/assets.js'
import {analyze} from './node-analyze.js'

const text=['一人で歩いた。','四月一日','四月八日','本を一冊買った。','𠮷野家','東京','の日本橋。','大阪','の日本橋。','学校に行った。','調査を行った。','雪が降る。','今日の空は青い。','駅から学校へ。','東京の日本橋。大阪の日本橋。','東京都の三田駅。兵庫県の三田駅。','映画','説明','性','可能性','成員','私','何','辛い唐辛子。','仕事が辛い。','人気のない夜道。','人気のある歌手。','名は秘密。']
const locked=[5,7]
const reference=await analyze(text,locked)
const {payload}=await loadAssets()
const {outputFiles}=await build({entryPoints:['src/local/worker.js'],bundle:true,format:'iife',write:false,platform:'browser',define:{'import.meta.url':'"file:///worker.js"'}})
const dir=await mkdtemp(join(tmpdir(),'furi-engine-')),file=join(dir,'offline.html')
const encode=b=>b.toString('base64')
const encoded=JSON.stringify({ipadic:Object.fromEntries(Object.entries(payload.ipadic).map(([k,b])=>[k,encode(b)]))})
// ワーカー単体で IPADIC 資産だけを読み込み、Node 版解析と 1:1 で一致するか検証する。
await writeFile(file,'<!doctype html><meta charset=utf-8><script type="text/plain" id="worker">'+outputFiles[0].text.replaceAll('</script','<\\/script')+'</script><script type="application/json" id="assets">'+encoded+'</script>')
try{
 for(const browserType of [chromium,webkit]){
   const browser=await browserType.launch(browserType===chromium?(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{channel:'chrome'}):{executablePath:process.env.WEBKIT_EXECUTABLE})
   try{
     const page=await browser.newPage({offline:true})
     const hits=[]
     page.on('request',req=>{if(/^https?:/.test(req.url()))hits.push(req.url())})
     await page.goto(pathToFileURL(file).href)
     const result=await page.evaluate(async({text,locked})=>{
       const src=document.getElementById('worker').textContent
       const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})))
       const start=performance.now()
       const stages=[]
       const result=await new Promise((resolve,reject)=>{
         const timer=setTimeout(()=>reject(Error('timeout')),40000)
         w.onerror=()=>reject(Error('worker'))
         w.onmessage=({data})=>{
           if(data.progress)stages.push(data.progress)
           if(data.error)reject(Error(data.error))
           if(data.ready)w.postMessage({id:42,text,locked})
           if(data.value){clearTimeout(timer);resolve(data)}
         }
         w.postMessage({assets:JSON.parse(document.getElementById('assets').textContent)})
       })
       w.terminate()
       return {...result,stages,ms:performance.now()-start,heap:performance.memory?.usedJSHeapSize}
     },{text,locked})
     assert.equal(result.id,42)
     assert.deepEqual(Object.keys(result.value).sort(),['analyzers','guards','spans','warnings'])
     assert.deepEqual(result.value,reference)
     assert(result.stages.includes('ipadic'))
     assert(!result.stages.includes('unidic'))
     assert.deepEqual(hits,[])
     console.log(browserType.name(),browser.version(),result.ms,'ms',result.heap,'page heap only, IPADIC 1:1 一致',text.length)
   }finally{await browser.close()}
 }
}finally{await rm(dir,{recursive:true,force:true})}
