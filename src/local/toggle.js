// 記事に残る自動ルビだけを切り替える。手動ルビや既設のボタンには触れない。
(()=>{
 const start=()=>{
   if(!document.body.matches('.page-entry:not(.page-index,.page-preview,.page-archive,.page-draft)')||
      document.querySelector('[data-furi-toggle]')||document.querySelectorAll('article.entry').length!==1)return
   const roots=document.querySelectorAll('article.entry .entry-content')
   if(roots.length!==1)return
   const root=roots[0],targets=[]
   for(const ruby of root.querySelectorAll('ruby.furigana-auto')){
     const [base,rt]=ruby.childNodes
     if(ruby.attributes.length!==1||ruby.className!=='furigana-auto'||ruby.childNodes.length!==2||
       base.nodeType!==3||!/^[\p{Script=Han}々ぁ-ゖァ-ヶー0-9０-９]+$/u.test(base.data)||!/[\p{Script=Han}々]/u.test(base.data)||
       rt.nodeName!=='RT'||rt.attributes.length||rt.childNodes.length!==1||rt.firstChild.nodeType!==3||
       !/^[ぁ-ゖー]+$/u.test(rt.textContent)||ruby.parentElement.closest('ruby,code,pre,template,[hidden],[inert],[data-furi-skip]'))continue
     targets.push(rt)
   }
   if(!targets.length)return
   const button=document.createElement('button')
   button.type='button'
   button.lang='ja'
   button.dataset.furiToggle='inline'
   button.style.cssText='font:inherit;min-height:44px;padding:.5em 1em;margin:1em 0;cursor:pointer'
   let shown=true
   function update(){
     button.textContent=shown?'ふりがなを隠す':'ふりがなを表示'
     button.setAttribute('aria-pressed',String(shown))
   }
   button.addEventListener('click',()=>{
     shown=!shown
     for(const rt of targets)rt.hidden=!shown
     update()
   })
   update()
   root.before(button)
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true})
 else start()
})()
