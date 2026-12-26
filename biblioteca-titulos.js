/* Títulos do livro nunca quebram no meio da palavra: se não couberem, diminuem. */
(function(){
 'use strict';
 const page=document.getElementById('page');if(!page)return;
 const SELECTOR='.ae-lib-app h1,.ae-lib-app h2,.ae-lib-app h3';
 let frame=0;
 function fit(el){
  el.style.removeProperty('font-size');
  if(!el.clientWidth)return;
  const overflows=()=>el.scrollWidth>el.clientWidth+1;
  if(!overflows())return;
  let size=parseFloat(getComputedStyle(el).fontSize);
  for(let i=0;i<30&&size>14&&overflows();i++){
   size=Math.max(14,Math.floor(size*Math.max(.8,Math.min(.95,el.clientWidth/el.scrollWidth))));
   el.style.setProperty('font-size',size+'px','important');
  }
 }
 function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>page.querySelectorAll(SELECTOR).forEach(fit))}
 new MutationObserver(schedule).observe(page,{childList:true,subtree:true});
 page.addEventListener('toggle',schedule,true);
 window.addEventListener('resize',schedule);
 document.addEventListener('fullscreenchange',schedule);
 document.fonts?.ready.then(schedule);
 document.fonts?.addEventListener?.('loadingdone',schedule);
 schedule();
})();
