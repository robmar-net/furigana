import {initialize} from './engine.js'
import {analyzeLocal,confirmVowels} from './reading-evidence.js'

let engine
self.onmessage=async({data})=>{
 const {id,text,locked,assets}=data
 try{
   if(assets){
     engine=await initialize(assets,progress=>postMessage({progress}))
     postMessage({ready:true})
   }else postMessage({id,value:confirmVowels(analyzeLocal(text,locked,engine))})
 }catch{
   postMessage({id,error:assets?'load':'analysis'})
 }
}
