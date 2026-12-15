// 本文の選択とハッシュ計算は、校正時と表示時に同じ処理を使う。
const te=new TextEncoder()
export async function digest(value){
 const data=typeof value==='string'?te.encode(value):value
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
}
export const revision=(text,locked=[])=>digest(JSON.stringify(locked.length?[2,text,locked]:[1,text]))
export function address(input,site='hatena'){
 const u=new URL(input)
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('address')
 u.hash=''
 if(site==='hatena'){
   if(!/^\/entry\/[^/]/.test(u.pathname)||u.searchParams.has('preview'))throw Error('address')
   u.search=''
 }else if(site!=='portal')throw Error('site')
 return u.href
}
export const articleKey=(url,site='hatena')=>digest(JSON.stringify([site,address(url,site)]))
const excluded='script,style,noscript,template,code,pre,kbd,samp,textarea,button,select,input,option,output,form,iframe,canvas,object,embed,svg,math,video,audio,aside,nav,footer,[hidden],[inert],[aria-hidden="true" i],[contenteditable]:not([contenteditable="false"]),[data-furi-skip],.hatena-asin-detail,.embed-wrapper,.comment-box,.entry-footer'
// 外部 CSS や画面幅に依存せず、記事側に明記された非表示指定を調べる。
function hiddenInline(element){
 let css=element.style
 if(!css)return false
 // jsdom では大文字のプロパティ名を取りこぼすため、切り離した要素で再解析する。
 const raw=element.getAttribute('style')||''
 if(/[A-Z]/.test(raw)){
   css=element.ownerDocument.createElement('span').style
   css.cssText=raw.toLowerCase()
 }
 return css.display.toLowerCase()==='none'||/^(hidden|collapse)$/i.test(css.visibility)||
   css.getPropertyValue('content-visibility').toLowerCase()==='hidden'
}
export function eligible(element){
 if(element.closest(excluded))return false
 for(let e=element;e;e=e.parentElement){
   if(e.hasAttribute('style')&&hiddenInline(e))return false
 }
 return true
}
// 題名はルビの親文字だけを残す。本文中の手動ルビは全体を保護する。
export function plainText(root){
 const walker=root.ownerDocument.createTreeWalker(root,4)
 const parts=[]
 for(let n=walker.nextNode();n;n=walker.nextNode()){
   if(!n.parentElement.closest('rt,rp,rtc')&&eligible(n.parentElement))parts.push(n.data)
 }
 return parts.join('')
}
export function extractPage(doc,url,site='hatena'){
 const normalized=address(url,site)
 const links=doc.querySelectorAll('link[rel~="canonical"][href]')
 if(links.length>1 || (links.length && address(new URL(links[0].getAttribute('href'),normalized),site)!==normalized))throw Error('canonical')
 const h=site==='hatena'
 if(h&&(!doc.body.matches('.page-entry')||doc.body.matches('.page-index,.page-preview,.page-archive,.page-draft')))throw Error('entry')
 const entries=doc.querySelectorAll(h?'article.entry':'main[data-story]')
 const roots=doc.querySelectorAll(h?'article.entry .entry-content':'main[data-story] .story-body')
 const entry=entries[0],root=roots[0]
 if(entries.length!==1||roots.length!==1||root.closest('ruby,rt,rp')||!eligible(root))throw Error('entry')
 const nodes=[],locked=[]
 const walker=doc.createTreeWalker(root,4)
 for(let n=walker.nextNode();n;n=walker.nextNode()){
   if(!n.data.trim()||n.parentElement.closest('rt,rp,rtc')||!eligible(n.parentElement))continue
   if(n.parentElement.closest('ruby'))locked.push(nodes.length)
   nodes.push(n)
 }
 if(nodes.length===locked.length)throw Error('empty')
 const heading=entry.querySelector('.entry-title,h1')||doc.querySelector('title')
 const title=heading?plainText(heading).trim():''
 return {root,nodes,locked,title,text:nodes.map(n=>n.data),url:normalized,site,uuid:entry.dataset.uuid||''}
}

const check=ok=>{if(!ok)throw Error('invalid')}
export function validateMap(map,key,rev,text,locked=[]){
 check(map?.v===1&&map.key===key&&map.revision===rev&&Array.isArray(map.readings)&&map.readings.length===text.length)
 for(const i of locked)check(Array.isArray(map.readings[i])&&!map.readings[i].length)
 map.readings.forEach((rows,i)=>{
   const chars=Array.from(text[i])
   check(Array.isArray(rows)&&rows.length<=chars.length)
   let last=0
   for(const row of rows){
     check(Array.isArray(row)&&row.length===3)
     const [a,b,k]=row
     check(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=last&&b>a&&b<=chars.length)
     check(/[\p{Script=Han}々]/u.test(chars.slice(a,b).join('')))
     check(typeof k==='string'&&k.length<=Math.max(10,8*(b-a))&&/^[ぁ-ゖー]+$/u.test(k))
     last=b
   }
 })
}

// 元のテキストノードを保持し、自分で挿入した読みだけを戻す。
function annotate({nodes,text},rows){
 const changes=[]
 const undo=()=>{
   for(const {old,parts,parent,values,rubies} of changes.reverse()){
     const unchanged=parts.every((el,j)=>el.parentNode===parent&&(!j||parts[j-1].nextSibling===el)&&
        (el.nodeType===3?el.data:el.outerHTML)===values[j])
     if(unchanged){
       parent.insertBefore(old,parts[0])
       for(const el of parts)el.remove()
     }else{
       for(const [el,rt] of rubies){
         if(el.parentNode===parent){
           if(rt.parentNode===el)rt.remove()
           el.replaceWith(...el.childNodes)
         }
       }
     }
   }
 }
 try{
   for(let i=0;i<nodes.length;i++){
     if(!rows[i].length)continue
     const old=nodes[i],chars=Array.from(text[i]),parts=[],rubies=[]
     const add=s=>{if(s)parts.push(document.createTextNode(s))}
     let cursor=0
     for(const [a,b,read] of rows[i]){
       add(chars.slice(cursor,a).join(''))
       let end=b,k=read
       while(end>a+1&&k.length>1&&/[ぁ-ゖー]/u.test(chars[end-1])&&k.endsWith(chars[end-1])){
         k=k.slice(0,-1);end--
       }
       const ruby=document.createElement('ruby'),rt=document.createElement('rt')
       rt.textContent=k
       ruby.append(chars.slice(a,end).join(''),rt)
       rubies.push([ruby,rt]);parts.push(ruby)
       add(chars.slice(end,b).join(''));cursor=b
     }
     add(chars.slice(cursor).join(''))
     const parent=old.parentNode
     check(old.data===text[i]&&parent)
     const values=parts.map(el=>el.nodeType===3?el.data:el.outerHTML)
     old.replaceWith(...parts)
     changes.push({old,parts,parent,values,rubies})
   }
   return undo
 }catch(e){undo();throw e}
}

async function remote(base,name,max,signal,hash){
 const res=await fetch(new URL(name,base),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal})
 check(res.ok&&res.body&&Number(res.headers.get('content-length'))<=max)
 const reader=res.body.getReader(),blocks=[]
 let total=0
 for(;;){
   const {done,value}=await reader.read()
   if(done)break
   total+=value.length
   if(total>max){await reader.cancel();throw Error('size')}
   blocks.push(value)
 }
 const bytes=new Uint8Array(await new Blob(blocks).arrayBuffer())
 if(hash)check(await digest(bytes)===hash)
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
}
const disclosure='自動解析と AI による校正を利用しています。読みが誤っている場合があります。'
async function mount(){
 const base=new URL(import.meta.url),site=base.searchParams.get('site')||'hatena'
 const page=()=>extractPage(document,location.href,site)
 const first=page()
 const key=await articleKey(first.url,site)
 const index=await remote(base,'index.json',4000000,AbortSignal.timeout(12000))
 const hash=index?.entries?.[key]
 if(index?.v!==1||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))return
 if(!first.root.isConnected||document.querySelector('[data-furi-toggle]'))return
 const bar=document.createElement('div'),button=document.createElement('button'),status=document.createElement('span')
 button.type='button';button.dataset.furiToggle=''
 bar.lang='ja';status.setAttribute('role','status')
 bar.style.cssText='display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:22px 0 30px;background:var(--robmar-surface,#f5f8f8);padding:12px 16px;border-radius:7px'
 button.style.cssText='cursor:pointer;min-height:44px;font:600 15px/1.5 system-ui,sans-serif;padding:9px 18px;border:1px solid var(--robmar-link,#246b73);border-radius:7px'
 status.style.cssText='flex:1 1 240px;color:var(--robmar-muted,#58666d);font:14px/1.65 system-ui,sans-serif'
 bar.append(button,status);first.root.before(bar)
 let mode,controller,undo,serial=0
 const observer=new MutationObserver(records=>{
   if(mode==='on'&&records.some(r=>r.attributeName!=='style'||hiddenInline(r.target)))reset('stale')
 })
 function show(name,label,info){
   mode=name;button.textContent=label;status.textContent=info
   button.setAttribute('aria-pressed',String(name==='on'))
   button.style.background=name==='on'?'white':'var(--robmar-link,#246b73)'
   button.style.color=name==='on'?'var(--robmar-link,#246b73)':'white'
 }
 function reset(reason){
   ++serial;controller?.abort();observer.disconnect();undo?.();undo=null
   if(reason==='stale')show('stale','閉じる','記事が更新されたため、ふりがなを表示できません。')
   else if(reason==='retry')show('retry','もう一度試す','ふりがなを読み込めませんでした。本文はそのままお読みいただけます。')
   else show('off','ふりがなを表示',disclosure)
 }
 reset()
 button.onclick=async()=>{
   if(mode==='stale'){bar.remove();return}
   if(mode==='on'||mode==='loading'){reset();return}
   const ticket=++serial
   controller=new AbortController()
   show('loading','読み込みを中止','本文に合うふりがなを確認しています。')
   try{
     const map=await remote(base,'maps/'+hash+'.json',8000000,AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),hash)
     if(serial!==ticket)return
     const current=page(),rev=await revision(current.text,current.locked)
     if(serial!==ticket)return
     const live=page()
     if(map.revision!==rev||live.url!==first.url||live.root!==first.root||live.uuid!==first.uuid||
       String(live.locked)!==String(current.locked)||live.nodes.length!==current.nodes.length||live.nodes.some((n,i)=>n!==current.nodes[i]||n.data!==current.text[i])){
       reset('stale');return
     }
     validateMap(map,key,rev,live.text,live.locked)
     undo=annotate(live,map.readings)
     observer.observe(live.root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','contenteditable','aria-hidden','inert','data-furi-skip','style']})
     show('on','ふりがなを隠す',disclosure)
   }catch{if(serial===ticket)reset('retry')}
 }
}
if(typeof document!=='undefined'&&typeof window!=='undefined')mount().catch(()=>{})
