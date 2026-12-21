// 記事の自動ルビを CSS で切り替える。手動ルビ、保護領域、既設ボタンには触れない。
(()=>{
 const skip='code,pre,template,[hidden],[inert],[data-furi-skip]'
 const start=()=>{
   if(!document.body?.matches('.page-entry:not(.page-index,.page-preview,.page-archive,.page-draft)')||document.querySelector('[data-furi-toggle]'))return
   const roots=[...document.querySelectorAll('.entry-content')].filter(root=>
     [...root.querySelectorAll('ruby.furigana-auto > rt')].some(rt=>!rt.closest(skip)&&!rt.parentElement.parentElement?.closest('ruby'))
   )
   if(!roots.length)return
   const style=document.createElement('style')
   style.textContent='[data-furi-hidden] ruby.furigana-auto:not('+skip+',:is('+skip+',ruby) *) > :is(rt,rp){display:none!important}'
   const button=document.createElement('button')
   button.type='button'
   button.lang='ja'
   button.dataset.furiToggle='inline'
   button.style.cssText='font:inherit;min-height:44px;padding:.5em 1em;margin:1em 0;cursor:pointer;border:1px solid currentColor;background:transparent;color:inherit;border-radius:.3em'
   let shown=true
   button.textContent='ふりがなを隠す'
   button.addEventListener('click',()=>{
     shown=!shown
     for(const root of roots)root.toggleAttribute('data-furi-hidden',!shown)
     button.textContent=shown?'ふりがなを隠す':'ふりがなを表示'
   })
   roots[0].before(style,button)
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true})
 else start()
})()
