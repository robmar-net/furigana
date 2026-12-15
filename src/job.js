import {articleKey,digest,revision} from './reader.js'
export function requireValid(condition,code='invalid',row){
 if(!condition)throw Object.assign(Error(code),{reason:code,row})
}

export async function createJob(page,baseline){
 const {site,url,title,text,locked=[],uuid=''}=page
 requireValid([title,...text].every(s=>typeof s==='string'&&!/〈\d+\|/u.test(s)),'marker')
 const {spans,guards,warnings,analyzers}=baseline
 requireValid(Array.isArray(locked)&&locked.every((n,i)=>Number.isInteger(n)&&n>=0&&n<text.length&&(!i||n>locked[i-1])),'job')
 const protectedLines=new Set(locked)
 requireValid(!spans.some(t=>protectedLines.has(t.line)),'job')
 const key=await articleKey(url,site)
 const value={v:2,key,site,url,title,uuid,text,locked,revision:await revision(text,locked),spans,guards,warnings,analyzers}
 const id=await digest(JSON.stringify(value))
 return {...value,id,code:'F2-'+id.slice(0,20),end:(await digest('end-'+id)).slice(0,14)}
}
export async function verifyJob(stored){
 // 旧版の既定選択を利用者の判断として再利用しない。
 requireValid(stored?.v===2&&typeof stored.id==='string','job')
 requireValid(Array.isArray(stored.locked),'legacy')
 const expected=await createJob(stored,stored)
 requireValid(JSON.stringify(expected)===JSON.stringify(stored),'job')
 return expected
}
