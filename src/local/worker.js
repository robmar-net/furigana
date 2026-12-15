import {initialize} from './engine.js'
import {analyzeText} from '../analysis-core.js'

let engine
self.onmessage=async({data})=>{
 const {id,text,locked,assets}=data
 try{
   if(assets){
     engine=await initialize(assets,progress=>postMessage({progress}))
     postMessage({ready:true})
   }else postMessage({id,value:analyzeText(text,locked,engine)})
 }catch{
   postMessage({id,error:assets?'load':'analysis'})
 }
}
