export function requireValid(condition,code='invalid',row){
 if(!condition)throw Object.assign(Error(code),{reason:code,row})
}
