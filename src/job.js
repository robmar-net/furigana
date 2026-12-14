import {articleKey,digest,revision} from './reader.js'
export function requireValid(condition,code='invalid',row){
 if(!condition)throw Object.assign(Error(code),{reason:code,row})
}

export async function createJob(page,baseline){
 const {site,url,title,text,uuid=''}=page
 requireValid([title,...text].every(s=>typeof s==='string'&&!/〈\d+\|/u.test(s)),'marker')
 const {spans,guards,warnings,analyzers}=baseline
 const key=await articleKey(url,site)
 const value={v:2,key,site,url,title,uuid,text,revision:await revision(text),spans,guards,warnings,analyzers}
 const id=await digest(JSON.stringify(value))
 return {...value,id,code:'F2-'+id.slice(0,20),end:(await digest('end-'+id)).slice(0,14)}
}
export async function verifyJob(stored){
 const expected=await createJob(stored,stored)
 requireValid(JSON.stringify(expected)===JSON.stringify(stored),'job')
 return expected
}
