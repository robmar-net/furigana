import {analyzeText} from '../analysis-core.js'
import {han,hiragana,kana} from '../offsets.js'

// undefined は対象外、空配列は辞書の照合失敗。接尾辞の「都」などを地名にしない。
export function placeEvidence(token,base){
 if(token.pos!=='名詞'||token.pos_detail_1!=='固有名詞'||token.pos_detail_2!=='地域')return
 return lookup(token,base,f=>f[1]==='名詞'&&f[2]==='固有名詞'&&f[3]==='地域')
}

export function commonEvidence(token,base){
 const noun=token.pos==='名詞'&&token.pos_detail_1==='一般'
 const adjective=token.pos==='形容詞'&&token.pos_detail_1==='自立'
 if(!noun&&!adjective||token.word_type!=='KNOWN'||!han.test(token.surface_form))return
 const form=[token.pos,token.pos_detail_1,token.pos_detail_2,token.pos_detail_3,
   token.conjugated_type,token.conjugated_form,token.basic_form]
 const suffix=token.surface_form.match(/[ぁ-ゖ]+$/u)?.[0]||''
 return lookup(token,base,f=>form.every((field,i)=>field===f[i+1]),suffix)
}

function lookup(token,base,matches,suffix=''){
 try{
   const word=token.surface_form
   const key=base.viterbi_builder.trie.lookup(word)
   const dict=base.token_info_dictionary
   if(!Number.isSafeInteger(key)||key<0)return []
   const readings=new Set()
   for(const id of dict.target_map[key]){
     const fields=dict.getFeatures(String(id)).split(',')
     if(fields[0]!==word||fields.length<10)return []
     if(!matches(fields))continue
     const value=hiragana(fields[8])
     if(!kana.test(value)||!value.endsWith(suffix)||value.length<=suffix.length||value.length>Math.max(10,8*Array.from(word).length))return []
     readings.add(value)
   }
   return [...readings]
 }catch{return []}
}

// 辞書の内部情報はワーカーに残し、本文中の位置に対応する候補だけを返す。
export function analyzeLocal(text,locked,engine){
 const places=[],common=[],vowels=[]
 const strict=analyzeText(text,locked,engine,({tokens,details,bounds,paired})=>{
   for(const [i,t] of details.entries()){
     if(bounds[i]===bounds[i+1])continue
     const {start,end}=tokens[i]
     if(vowelMatch(t,paired.get(start+':'+end)))vowels.push([bounds[i]+1,bounds[i]+1])
     const readings=placeEvidence(t,engine.base)
     if(readings&&readings.length!==1)places.push({index:bounds[i],readings})
     const alternatives=commonEvidence(t,engine.base)
     if(alternatives&&alternatives.length!==1)common.push({index:bounds[i],readings:alternatives})
   }
 })
 return {...strict,places,common,vowels}
}

// 表記と語彙素読みを変えず、漢語一語の発音表記だけを比較する。
export function vowelMatch(a,b){
 if(!b||b.isUnknown!==false||a.word_type!=='KNOWN'||a.pos!=='名詞')return false
 const d=b.details,word=a.surface_form
 if(!Array.isArray(d)||!word||word!==a.basic_form||word!==b.surface||word!==d[8]||word!==d[10])return false
 if(a.conjugated_type!=='*'||a.conjugated_form!=='*'||d[4]!=='*'||d[5]!=='*'||d[12]!=='漢')return false
 const noun=a.pos_detail_2==='*'&&d[0]==='名詞'&&d[1]==='普通名詞'&&(
   a.pos_detail_1==='一般'&&d[2]==='一般'||a.pos_detail_1==='サ変接続'&&d[2]==='サ変可能')
 const suffix=a.pos_detail_1==='接尾'&&a.pos_detail_2==='一般'&&d[0]==='接尾辞'&&d[1]==='名詞的'&&d[2]==='一般'
 if(!noun&&!suffix||a.pos_detail_3!=='*'||d[3]!=='*')return false
 const left=a.pronunciation,right=d[9]
 if(typeof left!=='string'||typeof right!=='string'||left===right||left.length!==right.length)return false
 if(a.reading!==d[6]||typeof a.reading!=='string'||!/[ァ-ヶ]/u.test(a.reading))return false
 if(![left,right,a.reading].every(s=>/^[ァ-ヶー]+$/u.test(s)))return false
 for(let i=0;i<left.length;i++){
   if(left[i]===right[i]&&left[i]===a.reading[i])continue
   if(!i||!/[エケゲセゼテデネヘベペメレ]/u.test(left[i-1])||a.reading[i]!=='イ')return false
   if(!['イー','ーイ'].includes(left[i]+right[i]))return false
 }
 return true
}

export function confirmVowels(analysis){
 return {...analysis,guards:[...analysis.guards,...analysis.vowels]}
}
