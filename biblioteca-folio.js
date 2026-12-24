/* Leitor editorial do Arquivo Espiritual. Conteúdo original: biblioteca-livros-atuais.js */
(function(global){
 'use strict';
 const BOOKS=global.ARQUIVO_LIVROS_ATUAIS||[];
 const KEY='aed-leitura-v1';
 const byBook=Object.fromEntries(BOOKS.map(b=>[b.id,b]));
 const defs={
  RT:['RT (Resultado Total)','Soma dos resultados dos dados.'],
  RA:['RA (Rolagem Alta)','Maior resultado individual.'],
  RB:['RB (Rolagem Baixa)','Menor resultado individual.'],
  DT:['DT (Dificuldade do Teste)','Valor mínimo para obter sucesso.'],
  Fortitude:['Fortitude','Suporta dor, esforço prolongado, ferimentos e fadiga.'],
  Determinação:['Determinação','Mantém a vontade diante de medo, dor e pressão.'],
  Integridade:['Integridade','Resiste a interferências na consciência e na identidade espiritual.'],
  Ineficiência:['Ineficiência','Uma perícia reduzida ao grau 0. O personagem falha automaticamente em testes que dependam dela, sem lançar dados, e recupera um Ponto de Perícia para investir no mesmo grupo.'],
  Desfecho:['Desfecho','Resolve efeitos periódicos e encerra a rodada. Ação principal e reação são restauradas, salvo impedimentos.'],
  'Teste-Clash':['Teste-Clash','Quando dois personagens realizam ações diretamente opostas, ambos efetuam seus respectivos testes. O personagem com a maior RA vence o confronto.']
 };
 const terms=Object.keys(defs).sort((a,b)=>b.length-a.length);
 let state;try{state=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{state={}}
 if(!state.chapter||typeof state.chapter!=='object')state.chapter={};
 if(!Array.isArray(state.favorites))state.favorites=[];
 if(typeof state.focusMode!=='boolean')state.focusMode=true;
 let bridge={};
 let search='';
 let currentVolume='book1';
 let enteredFromResume=false;
 let sim={limiar:7,risks:0,inDeath:false,dead:false,returned:false,links:0};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
 const official=id=>BOOKS.flatMap(b=>b.chapters).find(c=>c.id===id)||null;
 const allRules=(volume)=>{
  const book=byBook[volume];if(!book)return [];
  const others=Array.isArray(bridge.custom)?bridge.custom:[];
  const primary=book.chapters.map(c=>{const saved=others.find(x=>x.id===c.id&&x.folioEdited);return saved?{...c,...saved,book:c.book}:c});
  const extra=others.filter(x=>(volume==='book2'?x.book==='book2':x.book!=='book2')&&
   !book.chapters.some(c=>c.id===x.id)&&!/^cap[1-8]$/.test(x.id||''));
  return [...primary,...extra];
 };
 const chosen=(volume)=>{
  const rows=allRules(volume);
  return rows.find(c=>c.id===state.chapter[volume])||rows[0]||null;
 };
 function decorate(text){
  const token=/\b(RT|RA|RB|DT|Fortitude|Determinação|Integridade|Ineficiência|Desfecho|Teste-Clash)\b/g;
  return esc(text).replace(token,(term)=>defs[term]?'<button type="button" class="aed-term" data-folio-action="term:'+encodeURIComponent(term)+'" aria-label="Definição de '+esc(term)+'">'+term+'</button>':term);
 }
 function paragraph(text){return '<p class="aed-paragraph">'+decorate(text)+'</p>'}
 const sectionTitle=s=>/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9\s&–—-]+$/u.test(s)&&/[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(s)&&s.length<85;
 const definition=s=>{const m=/^([^\n—]{1,85}) — ([\s\S]+)$/.exec(s);return m&&m[1].trim()&&m[2].trim()?m:null};
 function defsBlock(list){
  return '<dl class="aed-definitions">'+list.map((x)=>{
   const key=x[1].trim(),value=x[2].trim(),risk=/^(Limiar de Morte|Risco de Morte|Limite de Perícia|Ineficiência)$/i.test(key);
   return '<div class="aed-definition'+(risk?' aed-alert':'')+'"><dt>'+esc(key)+'</dt><dd>'+decorate(value)+'</dd></div>';
  }).join('')+'</dl>';
 }
 const renderParagraphs=(entries)=>{
  let html='',group=[];
  const flush=()=>{if(group.length)html+=defsBlock(group);group=[]};
  for(const s of entries){
   const def=definition(s);
   if(def){group.push(def);continue}
   flush();
   const lines=s.split('\n').map(x=>x.trim()).filter(Boolean);
   if(lines.length>1&&lines.every(x=>/^\d+\s*[—–]/.test(x))){html+='<ol class="aed-numbered">'+lines.map(x=>'<li>'+decorate(x)+'</li>').join('')+'</ol>';continue}
   if(/^[-*] /.test(s)){html+='<ul class="aed-bullets">'+lines.map(x=>'<li>'+decorate(x.replace(/^[-*]\s*/,''))+'</li>').join('')+'</ul>';continue}
   html+=paragraph(s.replace(/\n/g,' '));
  }
  flush();return html;
 };
 function buildSections(c){
  const raw=String(c.text||'').trim().split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
  const intro=raw[0]||'';
  const chapters=[];let current={title:'',items:[]};
  for(const chunk of raw.slice(1)){
   if(!chunk.includes('\n')&&sectionTitle(chunk)){
    if(current.title||current.items.length)chapters.push(current);
    current={title:chunk,items:[]};
   }else current.items.push(chunk);
  }
  if(current.title||current.items.length)chapters.push(current);
  return {intro,sections:chapters};
 }
 const slug=(s,i)=>'aed-sec-'+i;

 function coverTitleClass(title){
  const text=String(title||'').trim();
  const words=text.split(/\s+/).filter(Boolean);
  return [words.length===1?'is-single-word':'',text.length>=14?'is-long-title':'',words.length>=3?'is-stacked-title':''].filter(Boolean).join(' ');
 }
 function coverDecor(chap){
  const chained=/acorrentad/i.test(String(chap?.title||''));
  const chain=chained?'<div class="aed-cover-chain" aria-hidden="true">'+Array.from({length:5},(_,i)=>'<span class="aed-chain-link'+(i===4?' is-open':'')+'"></span>').join('')+'</div>':'';
  return '<div class="aed-cover-ornaments" aria-hidden="true"><span class="aed-cover-slash"></span><span class="aed-cover-grid"></span><span class="aed-cover-ring"></span><span class="aed-cover-lines"></span>'+chain+'</div>';
 }
 function sectionBody(section,chap,i){
  if(chap.id==='aed-book1-1'&&!section.title){
   const rows=section.items.map(definition).filter(Boolean).slice(0,3);
   return '<div class="aed-triptych" id="aed-resources" aria-label="Vida, Estabilidade e Alma">'+
    rows.map((v,ix)=>'<div><h2>'+esc(v[1])+'</h2><p>'+decorate(v[2])+'</p></div>').join('')+'</div>';
  }
  if(chap.id==='aed-book1-1'&&section.title==='INSTABILIDADE'){
   const first=section.items[0]||'';
   return '<section class="aed-instability" id="aed-instability"><h2>'+esc(section.title)+'</h2>'+paragraph(first)+'</section>'+section.items.slice(1).map(x=>'<div class="aed-instability-detail">'+renderParagraphs([x])+'</div>').join('');
  }
  const id=slug(section.title,i);
  const chained=chap.id==='aed-book1-1'&&section.title==='ACORRENTADO';
  let content=renderParagraphs(section.items);
  if(chap.id==='aed-book1-1'&&section.title==='MORTE')content+=deathSimulation();
  if(chap.id==='aed-book1-1'&&section.title==='ACORRENTADO')content+=linksSimulation();
  if(chap.id==='aed-book1-1'&&section.title==='ESGOTAMENTO ESPIRITUAL')content+=almaSimulation();
  return '<section class="aed-section'+(i%2?' aed-section-reverse':'')+(chained?' aed-section-chain':'')+'" id="'+id+'">'+
   '<header><span class="aed-sec-rune" aria-hidden="true">／</span><h2>'+esc(section.title)+'</h2>'+(chained?'<div class="aed-inline-chain" aria-hidden="true"><i></i><i></i><i></i><i></i></div>':'')+'</header>'+
   '<div class="aed-section-text">'+content+'</div></section>';
 }
 function deathSimulation(){return `<div class="aed-sim" id="aed-death-sim" aria-label="Simulação de Morte"><div class="aed-sim-head"><span>Teste de mesa</span><h3>Teste a sua sorte</h3></div>
 <p>Simulação opcional com dados de Grupo e Perícia. Não altera a ficha.</p>
 <div class="aed-sim-controls"><label>Grupo<select id="aed-g"><option value="4">d4</option><option value="6" selected>d6</option><option value="8">d8</option><option value="10">d10</option><option value="12">d12</option></select></label><label>Perícia<select id="aed-p"><option value="4">d4</option><option value="6">d6</option><option value="8" selected>d8</option><option value="10">d10</option><option value="12">d12</option></select></label>
 <button type="button" data-folio-action="roll-death">Rolar</button><button type="button" data-folio-action="heal-death">Receber cura</button><button type="button" data-folio-action="reset-death">Nova cena</button></div><p>Limiar atual: <strong id="aed-lim">7</strong></p><div class="aed-dice" id="aed-dice" aria-hidden="true"></div><div class="aed-lethal" id="aed-lethal" aria-label="Faixa letal do d20"></div><p id="aed-death-out" class="aed-output" role="status">Escolha os dados e role.</p></div>`}
 function linksSimulation(){return `<div class="aed-sim"><div class="aed-sim-head"><h3>Elos Espirituais</h3></div><div id="aed-links" class="aed-links" aria-label="Três elos inteiros"></div><div class="aed-sim-controls"><button type="button" data-folio-action="break-link">Falhar no teste</button><button type="button" data-folio-action="reset-links">Encerrar a cena</button></div><p id="aed-link-out" class="aed-output" role="status">Três Elos inteiros.</p></div>`}
 function almaSimulation(){return `<div class="aed-sim"><div class="aed-sim-head"><h3>Esgotamento</h3></div><button type="button" data-folio-action="roll-alma">Rolar 1d4</button><p id="aed-alma-out" class="aed-output" role="status"></p></div>`}
 function navBlock(volume,rows,c){
  return `<details class="aed-chapter-picker"><summary><span>Capítulos</span><strong>${esc(c.title)}</strong></summary><nav class="aed-chapters" aria-label="Capítulos de ${volume==='book1'?'Livro I':'Livro II'}">`+
   rows.map(x=>`<button type="button" data-folio-action="chapter:${encodeURIComponent(x.id)}" class="${x.id===c.id?'is-active':''}" ${x.id===c.id?'aria-current="page"':''}>${esc(x.title)}</button>`).join('')+'</nav></details>';
 }
 function render(opts){
  bridge={...opts};currentVolume=opts.volume||'book1';
  const rows=allRules(currentVolume),c=chosen(currentVolume);
  if(!c)return '<p>Nenhum capítulo disponível.</p>';
  const data=buildSections(c);const i=rows.findIndex(x=>x.id===c.id);
  const favorite=state.favorites.includes(c.id);
  return (opts.modeToolbar||'')+`<div id="aed-folio" class="aed-folio${state.focusMode?' is-focused':''}" data-volume="${currentVolume}">
  <header class="aed-folio-bar"><div class="aed-books" role="group" aria-label="Volumes"><button type="button" data-library-section="book1" class="${currentVolume==='book1'?'is-active':''}">Livro I</button><button type="button" data-library-section="book2" class="${currentVolume==='book2'?'is-active':''}">Livro II</button><button type="button" data-library-section="warehouse">Armazém</button><button type="button" data-action="libraryMode:glossary" title="Abrir Consulta rápida">Consulta rápida</button><button type="button" data-action="libraryMode:guide" title="Abrir Guia de combate">Guia</button></div><div class="aed-commands"><label class="aed-search-label" for="ruleSearch">Busca</label><input id="ruleSearch" type="search" placeholder="Pesquisar regra ou capítulo" value="${esc(search)}" autocomplete="off" aria-keyshortcuts="/ Control+k Meta+k"><button type="button" data-folio-action="favorite" aria-pressed="${favorite}" title="${favorite?'Desmarcar':'Marcar'} favorito">${favorite?'★':'☆'} <span>Favorito</span></button><button type="button" data-folio-action="resume">Continuar</button><button type="button" class="aed-focus-top" data-folio-action="focus" aria-pressed="${state.focusMode}" aria-label="${state.focusMode?'Sair da tela cheia':'Abrir leitura em tela cheia'}">${state.focusMode?'Sair da tela cheia':'Tela cheia'}</button></div></header>
  <div class="aed-search-results" id="aed-search-results" hidden></div>
  ${navBlock(currentVolume,rows,c)}
  <article class="aed-chapter" id="aed-chapter" data-chapter="${esc(c.id)}">
   <header class="aed-cover" id="aed-intro"><span class="aed-cover-pattern" aria-hidden="true"></span><span class="aed-cover-cut" aria-hidden="true"></span>${coverDecor(c)}
    <div class="aed-cover-main"><div class="aed-cover-meta"><span>${currentVolume==='book1'?'LIVRO I':'LIVRO II'}</span><span>${esc(byBook[currentVolume]?.title||'')}</span></div>
    <h1 class="${coverTitleClass(c.title)}">${esc(c.title)}</h1><p>${decorate(data.intro)}</p><button type="button" data-folio-action="jump:first" class="aed-cover-down">Começar leitura ↓</button></div>
    <span class="aed-cover-vertical" aria-hidden="true">ARQUIVO ESPIRITUAL</span></header>
   <div class="aed-reading-tools"><div><span>${currentVolume==='book1'?'Livro I':'Livro II'}</span><strong>${esc(c.title)}</strong></div><div class="aed-reading-actions"><button type="button" data-folio-action="contents" aria-expanded="false">Sumário</button>${opts.master?'<button type="button" data-action="editRule:'+esc(c.id)+'" class="aed-editor">Editar capítulo</button>':''}</div></div>
   <nav id="aed-toc" class="aed-toc" aria-label="Seções deste capítulo" hidden>${data.sections.map((s,j)=>`<a href="#${slug(s.title,j)}">${esc(s.title)}</a>`).join('')}</nav>
   <div class="aed-chapter-body">${data.sections.map((s,j)=>sectionBody(s,c,j)).join('')}</div>
   <footer class="aed-chapter-bottom"><button type="button" data-folio-action="chapter:${encodeURIComponent(rows[Math.max(0,i-1)].id)}" ${i===0?'disabled':''}>← Anterior</button><div>${esc(c.title)}</div><button type="button" data-folio-action="chapter:${encodeURIComponent(rows[Math.min(rows.length-1,i+1)].id)}" ${i===rows.length-1?'disabled':''}>Próximo →</button></footer>
  </article><div id="aed-definition" class="aed-definition-pop" role="dialog" aria-label="Definição" hidden><button type="button" data-folio-action="close-term" aria-label="Fechar definição">×</button><h3 id="aed-definition-name"></h3><p id="aed-definition-text"></p></div>
 </div>`;
 }
 function navigate(id){let rule=allRules(currentVolume).find(r=>r.id===id);if(!rule){const canonical=official(id);if(!canonical)return;currentVolume=canonical.book;if(global.ARQUIVO_SECOES)global.ARQUIVO_SECOES.active=canonical.book;rule=canonical;}
  state.chapter[currentVolume]=id;store();search='';sim={limiar:7,risks:0,inDeath:false,dead:false,returned:false,links:0};bridge.onNavigate?.();
  requestAnimationFrame(()=>document.getElementById('aed-intro')?.scrollIntoView({behavior:'instant',block:'start'}));}
 function showSearch(value){search=value;const mount=document.getElementById('aed-search-results');if(!mount)return;
  const q=fold(value.trim());if(!q){mount.hidden=true;mount.innerHTML='';return}
  const hits=allRules(currentVolume).filter(c=>fold(c.title+' '+c.text).includes(q)).slice(0,20);
  mount.hidden=false;mount.innerHTML=hits.length?hits.map(c=>{
   const loc=fold(c.text).indexOf(q);const part=loc<0?'':c.text.slice(Math.max(0,loc-50),Math.min(c.text.length,loc+90)).replace(/\n/g,' ');
   return '<button type="button" data-folio-action="chapter:'+encodeURIComponent(c.id)+'"><strong>'+esc(c.title)+'</strong><small>'+esc(part)+'</small></button>';
  }).join(''):'<p>Não há resultados.</p>';
 }
 const dice=n=>1+Math.floor(Math.random()*n);
 function updateSim(){const el=document.getElementById('aed-lim');if(el)el.textContent=sim.limiar;
  const f=document.getElementById('aed-lethal');if(f){const n=[4,8,12,16,19][Math.min(sim.risks,4)];f.innerHTML=Array.from({length:20},(_,i)=>'<i class="'+(i<n?'is-lethal':'')+'">'+(i+1)+'</i>').join('')}}
 function rollDeath(){if(sim.dead)return;
  if(!sim.inDeath&&sim.returned)sim.limiar+=2;
  sim.inDeath=true;sim.returned=false;
  const aa=dice(Number(document.getElementById('aed-g')?.value||6)),bb=dice(Number(document.getElementById('aed-p')?.value||8));
  const maximum=aa===bb&&aa>=6,critical=aa===1&&bb===1;
  const a=maximum?aa*2:aa,b=maximum?bb*2:bb,rt=critical?1:a+b;
  const ok=!critical&&(maximum||rt>=sim.limiar);
  const d=document.getElementById('aed-dice');if(d)d.innerHTML='<span>'+a+'</span><span>'+b+'</span><b>RT '+rt+'</b>';
  const out=document.getElementById('aed-death-out');if(!out)return;
  if(ok){sim.inDeath=false;sim.returned=true;out.textContent=(maximum?'Sucesso Crítico. ':'')+'Retorna com 1 de Vida. Se entrar em Morte novamente nesta cena, o Limiar será '+(sim.limiar+2)+'.';}
  else{const n=[4,8,12,16,19][Math.min(sim.risks,4)],x=dice(20);sim.risks++;
   if(x<=n){sim.dead=true;out.textContent='Risco de Morte: '+x+' (faixa 1 a '+n+'). Morte definitiva.';}
   else out.textContent='Risco de Morte: '+x+' (faixa 1 a '+n+'). Sobrevive com 0 de Vida; repete a verificação no próximo Desfecho.';}
  updateSim();
 }
 function healDeath(){if(!sim.inDeath||sim.dead)return;
  sim.inDeath=false;sim.returned=true;
  const out=document.getElementById('aed-death-out');if(out)out.textContent='A cura encerra Morte. Contadores preservados até o fim da cena.';}
 function resetDeath(){sim.limiar=7;sim.risks=0;sim.inDeath=false;sim.dead=false;sim.returned=false;const out=document.getElementById('aed-death-out');if(out)out.textContent='Nova cena. Escolha os dados e role.';const d=document.getElementById('aed-dice');if(d)d.innerHTML='';updateSim()}
 function updateLinks(){const root=document.getElementById('aed-links');if(root)root.innerHTML=Array.from({length:3},(_,i)=>'<span class="'+(i<sim.links?'is-broken':'')+'"><i></i><i></i></span>').join('');}
 function showTerm(key){const entry=defs[key];if(!entry)return;const w=document.getElementById('aed-definition');if(!w)return;
  w.hidden=false;document.getElementById('aed-definition-name').textContent=entry[0];document.getElementById('aed-definition-text').textContent=entry[1];w.querySelector('button')?.focus();}
 function act(action){if(action.startsWith('chapter:')){navigate(decodeURIComponent(action.slice(8)));return}
  if(action.startsWith('term:')){showTerm(decodeURIComponent(action.slice(5)));return}
  if(action==='close-term'){const w=document.getElementById('aed-definition');if(w)w.hidden=true;return}
  if(action==='favorite'){const c=chosen(currentVolume);if(!c)return;const i=state.favorites.indexOf(c.id);if(i>=0)state.favorites.splice(i,1);else state.favorites.push(c.id);store();bridge.onNavigate?.();return}
  if(action==='resume'){const last=state.last?.[currentVolume];if(last){navigate(last.id);requestAnimationFrame(()=>{const root=document.getElementById('aed-folio');if(root?.classList.contains('is-focused'))root.scrollTop=last.y||0;else window.scrollTo({top:last.y||0,behavior:'instant'})})}return}
  if(action==='contents'){const el=document.getElementById('aed-toc');if(el){el.hidden=!el.hidden;document.querySelector('[data-folio-action="contents"]')?.setAttribute('aria-expanded',String(!el.hidden))}return}
  if(action==='focus'){state.focusMode=!state.focusMode;store();bridge.onNavigate?.();requestAnimationFrame(()=>document.querySelector('.aed-focus-top')?.focus({preventScroll:true}));return}
  if(action==='jump:first'){document.querySelector('.aed-chapter-body')?.scrollIntoView({behavior:'instant',block:'start'});return}
  if(action==='roll-death'){rollDeath();return}
  if(action==='heal-death'){healDeath();return}
  if(action==='reset-death'){resetDeath();return}
  if(action==='break-link'){const out=document.getElementById('aed-link-out');if(sim.links<3){sim.links++;if(out)out.textContent=['Fissura: o primeiro Elo se rompe.','Supressão: o segundo Elo se rompe.','Ruptura: o terceiro Elo se rompe.'][sim.links-1]+(sim.links===3?' d20: '+(()=>{const x=dice(20);return x+(x<=4?' — morte pelo colapso da alma.':' — sobrevive ao colapso.');})():'');}else if(out)out.textContent='Os três Elos já foram rompidos. Uma nova falha provoca outra verificação de morte.';updateLinks();return}
  if(action==='reset-links'){sim.links=0;updateLinks();const out=document.getElementById('aed-link-out');if(out)out.textContent='Os Elos foram restaurados ao término da cena; manifestações destruídas exigem recuperação específica.';return}
  if(action==='roll-alma'){const n=dice(4),out=document.getElementById('aed-alma-out');if(out)out.textContent='1d4: '+n+' — '+['−1 passo em todas as perícias de Corpo.','−1 passo em todas as perícias de Mente.','−1 passo em todas as perícias de Espírito.','Nenhuma penalidade adicional.'][n-1];}
 }
 document.addEventListener('click',event=>{const button=event.target.closest('[data-folio-action]');if(!button||!document.getElementById('aed-folio')?.contains(button))return;event.preventDefault();event.stopPropagation();act(button.dataset.folioAction)},true);
 document.addEventListener('keydown',event=>{const root=document.getElementById('aed-folio');if(!root)return;if(event.key==='Escape'){const w=document.getElementById('aed-definition');if(w&&!w.hidden){w.hidden=true;event.preventDefault();return}if(root.classList.contains('is-focused')){event.preventDefault();act('focus')}}},true);
 let scrollTimer=0;document.addEventListener('scroll',event=>{const root=document.getElementById('aed-folio');if(!root||scrollTimer)return;if(event.target!==document&&event.target!==root)return;scrollTimer=setTimeout(()=>{scrollTimer=0;const current=document.getElementById('aed-folio'),c=chosen(currentVolume);if(!current||!c)return;state.last??={};state.last[currentVolume]={id:c.id,y:current.classList.contains('is-focused')?current.scrollTop:window.scrollY};store();},250)},true);
 global.ARQUIVO_FOLIO={render,search:showSearch,navigate,get:official,has:id=>!!official(id),getFavorite:()=>state.favorites.slice(),onNavigate:null,count:volume=>allRules(volume).length};
})(window);