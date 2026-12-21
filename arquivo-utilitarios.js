/* Utilitários básicos da aplicação. */
(function(){
 'use strict';
 const clone=value=>JSON.parse(JSON.stringify(value));
 const el=id=>document.getElementById(id);
 const uid=()=>('arquivo-'+Math.random().toString(36).slice(2,10));
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 window.ARQUIVO_UTILS=Object.freeze({clone,el,uid,clamp});
})();
