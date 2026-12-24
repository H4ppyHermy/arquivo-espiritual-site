/* Arquivo Espiritual — Biblioteca. Interface nova baseada no HTML anexado;
   regras lidas exclusivamente dos Livros I e II; dados persistidos pelo aplicativo. */
(function(global){
 'use strict';
 const books=Array.isArray(global.ARQUIVO_LIVROS_ATUAIS)?global.ARQUIVO_LIVROS_ATUAIS:[];
 const byBook=Object.fromEntries(books.map(b=>[b.id,b]));
 const STORAGE='ae-biblioteca-leitura-v6';
 let settings={chosen:{},favorites:[],last:{}},bridge={},volume='book1',searchText='',focusSearch=false,chainBroken=0,deathState={limiar:7,risk:0,inside:false,dead:false,returned:false};
 try{const saved=JSON.parse(localStorage.getItem(STORAGE)||'null');if(saved&&typeof saved==='object'){settings.chosen=saved.chosen||{};settings.favorites=Array.isArray(saved.favorites)?saved.favorites:[];settings.last=saved.last||{}}}catch{}
 const persist=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(settings))}catch{}};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 const lines=s=>String(s??'').replace(/\r\n?/g,'\n').split('\n');
 const sectionRe=/^[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9\s&/.,:()—–-]*$/u;
 const specialTitles=new Set(['INSTABILIDADE','MORTE','ACORRENTADO','ESGOTAMENTO ESPIRITUAL']);
 const effectiveRules=book=>{
  const listed=byBook[book]?.chapters||[];
  const modified=(bridge.custom||[]).filter(r=>(r.book===book||book==='book1'&&!r.book)&&!/^cap[1-8]$/.test(String(r.id||'')));
  return listed.map(r=>{const changed=modified.find(c=>c.id===r.id&&c.folioEdited===true);return changed?{...r,title:changed.title||r.title,text:String(changed.text??r.text),book}:({...r,book})})
   .concat(modified.filter(r=>!listed.some(x=>x.id===r.id)).map(r=>({...r,book})));
 };
 const official=id=>{const legacy=/^cap([1-8])$/.exec(id||'');if(legacy)id='aed-book1-'+legacy[1];return books.flatMap(b=>b.chapters.map(c=>({...c,book:b.id}))).find(x=>x.id===id)||null};
 const allRules=book=>effectiveRules(book||volume);
 function current(){const items=allRules(volume);return items.find(x=>x.id===settings.chosen[volume])||items[0]||null}
 function parse(chapter){
  const parts=[],text=lines(chapter?.text||''),head={title:'',blocks:[]};let sec=head,buffer=[];
  const flush=()=>{if(buffer.length){sec.blocks.push(buffer.join('\n').trim());buffer=[]}};
  for(const line of text){const trimmed=line.trim();
   const isSection=trimmed&&trimmed.length<=76&&sectionRe.test(trimmed)&&trimmed!==chapter.title&&/\p{L}/u.test(trimmed);
   if(isSection){flush();sec={title:trimmed,blocks:[]};parts.push(sec);continue}
   if(!trimmed){flush();continue}
   buffer.push(line);
  }flush();return {intro:head.blocks,sections:parts};
 }
 function definitions(){
  const source=books.flatMap(b=>b.chapters.map(c=>c.text)).join('\n');
  const dict={};
  for(const line of lines(source)){
    const match=line.match(/^(.{2,65}?)\s+—\s+(.{4,240})$/);
    if(!match)continue;
    const label=match[1].trim(),body=match[2].trim();
    if(!/^(?:RT|RA|RB|DT)(?: \(|$)/.test(label)&&!/^(?:Fortitude|Determinação|Integridade|Ineficiência|Reação|Desfecho|Teste-Clash|Pressionado)$/.test(label))continue;
    dict[label.split(' ')[0]]=body;
  }
  // Cabeçalhos mantidos como aparecem na fonte; sem inventar definições.
  return dict;
 }
 const defs=definitions();
 const relatedTerms=Object.keys(defs).sort((a,b)=>b.length-a.length);
 const safeWords=t=>{
  let source=esc(t);
  const toks=[];
  for(const term of relatedTerms){
   const re=new RegExp('(^|[^\\p{L}\\p{N}])('+term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')(?=$|[^\\p{L}\\p{N}])','giu');
   source=source.replace(re,(_,prefix,body)=>{const mark='@@AE_TERM_'+toks.length+'@@';toks.push('<button type="button" class="termo" data-lib-term="'+esc(term)+'" title="Definição de '+esc(term)+'">'+body+'</button>');return prefix+mark})
  }
  return source.replace(/@@AE_TERM_(\d+)@@/g,(_,n)=>toks[+n]);
 };
 const segment=(raw,opts={})=>{
  const text=String(raw||'').trim();if(!text)return '';
  const items=text.split('\n').filter(Boolean);
  if(opts.highlight||items.length===1&&/^(?:Limiar de Morte|Risco de Morte|Ação Completa)\s+—/.test(items[0])){
   const [title,rest]=items[0].split(/\s+—\s+(.+)/s);
   return '<div class="destaque"><h3>'+esc(title)+'</h3><p>'+safeWords(rest||'')+'</p></div>';
  }
  if(items.length>1&&items.every(s=>/^[^—]{1,75} — /.test(s))){
   return '<dl>'+items.map(line=>{const idx=line.indexOf(' — ');return '<div><dt>'+safeWords(line.slice(0,idx))+'</dt><dd>'+safeWords(line.slice(idx+3))+'</dd></div>'}).join('')+'</dl>';
  }
  if(items.length>1&&items.every(s=>/^[-•]\s/.test(s))){return '<ul>'+items.map(x=>'<li>'+safeWords(x.replace(/^[-•]\s/,''))+'</li>').join('')+'</ul>'}
  return items.map(s=>'<p>'+safeWords(s)+'</p>').join('');
 };
 const artChain=`<svg class="pendente" viewBox="0 0 60 580" aria-hidden="true"><rect x="12" y="0" width="36" height="78" rx="18"/><path d="M30 68v66"/><rect x="12" y="124" width="36" height="78" rx="18"/><path d="M30 192v66"/><rect x="12" y="248" width="36" height="78" rx="18"/><path d="M30 316v66"/><rect x="12" y="372" width="36" height="78" rx="18"/><path d="M30 440v66"/><rect x="12" y="496" width="36" height="78" rx="18"/></svg>`;
 const artIcons=[
 `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4c8 11 14 18 14 26a14 14 0 0 1-28 0c0-8 6-15 14-26z"/><path class="v" d="M5 40 43 14"/></svg>`,
 `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5v34M9 12h30M9 12 3 27h12zM39 12l-6 15h12zM14 43h20"/></svg>`,
 `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3c3 10 14 15 14 27a14 14 0 0 1-28 0c0-6 3-9 6-12 0 5 2 7 4 8-1-9 1-16 4-23z"/><path class="v" d="M24 28v10"/></svg>`];
 function heading(title){
  const t=String(title||'').replace(/\s+/g,' ').trim(),a=t.split(/\s+&\s+/);
  if(a.length===2)return '<span class="corte" data-t="'+esc(a[0])+'">'+esc(a[0])+'</span><span class="corte" data-t="&amp; '+esc(a[1])+'">&amp; '+esc(a[1])+'</span>';
  return '<span class="corte" data-t="'+esc(t)+'">'+esc(t)+'</span>';
 }
 function cover(chapter,parsed){
  const intro=parsed.intro[0]||'';
  const title=chapter.title||'';const cls=title.length>23?'is-very-long':title.length>14?'is-long':'';
  return '<header class="capa escuro" id="ae-lib-start"><span class="reticula" aria-hidden="true"></span>'+artChain+'<span class="lamina" aria-hidden="true"></span><div class="ae-lib-cover-inner"><small class="ae-lib-cover-book">'+(volume==='book1'?'LIVRO I — SISTEMA-BASE':'LIVRO II — CRIAÇÃO')+'</small><h1 class="'+cls+'" aria-label="'+esc(title)+'">'+heading(title)+'</h1>'+(intro?'<p>'+safeWords(intro)+'</p>':'')+'</div></header>';
 }
 function resources(parsed){
  const trio=['Vida','Estabilidade','Alma'];
  const intro=parsed.intro.flatMap(x=>x.split('\n'));
  const inst=parsed.sections.find(x=>x.title==='INSTABILIDADE');
  const instData=inst?.blocks.flatMap(x=>x.split('\n'))||[];
  const rows=trio.map((title,i)=>{
   const def=intro.find(l=>l.startsWith(title+' — '))||'';
   const state=instData.find(l=>l.startsWith(title+' — '))||'';
   return '<div class="'+(i===1?'meio':'')+'">'+artIcons[i]+'<div><h2>'+title+'</h2><p>'+safeWords(def.slice(title.length+3))+'</p><p class="fim">'+(state?safeWords(state):'')+'</p></div></div>';
  });
  return '<section class="recursos" aria-label="Vida, Estabilidade e Alma">'+rows.join('')+'</section>';
 }
 const chainGlyph=()=>[...'Acorrentado'].map((ch,i)=>{const brokenIndex=[2,5,8].indexOf(i);return '<span aria-hidden="true">'+esc(ch)+'</span>'+(i<10?'<i class="'+(brokenIndex>=0&&brokenIndex<chainBroken?'aberto':'')+'" aria-hidden="true"></i>':'')}).join('');
 function chainSVG(){
  const make=(x,i)=>i<chainBroken?'<g class="quebrado"><path transform="translate(-4 7) rotate(-9 '+(x+30)+' 65)" d="M'+(x+50)+' 32H'+(x+35)+'a33 33 0 0 0 0 66h15"/><path transform="translate(4 -7) rotate(-9 '+(x+90)+' 65)" d="M'+(x+70)+' 32H'+(x+85)+'a33 33 0 0 1 0 66h-15"/></g>':'<rect x="'+(x+2)+'" y="32" width="116" height="66" rx="33"/>';
  return '<svg class="elos el-list" viewBox="0 0 450 130" role="img" aria-label="Três Elos Espirituais, '+chainBroken+' rompidos" id="ae-lib-chain">'+[10,165,320].map(make).join('')+'<path d="M116 65h66M271 65h66"/></svg>';
 }
 function chainSim(){return '<div class="mesa ae-lib-sim" aria-label="Exemplo de Elos Espirituais"><h3>Elos Espirituais</h3>'+chainSVG()+'<div class="controles"><button type="button" class="principal" data-lib-action="break-chain">Falhar no teste</button><button type="button" data-lib-action="reset-chain">Encerrar cena</button></div><p id="ae-lib-chain-result" class="saida ae-lib-status" role="status">Três Elos inteiros.</p></div>'}
 function deathSim(){return '<div class="mesa ae-lib-sim" aria-label="Simulação de Morte"><h3>Teste de Morte</h3><div class="controles"><label>Dado do grupo<select id="ae-lib-group">'+[4,6,8,10,12].map(n=>'<option value="'+n+'"'+(n===6?' selected':'')+'>d'+n+'</option>').join('')+'</select></label><label>Dado da perícia<select id="ae-lib-skill">'+[4,6,8,10,12].map(n=>'<option value="'+n+'"'+(n===8?' selected':'')+'>d'+n+'</option>').join('')+'</select></label><button type="button" class="principal" data-lib-action="roll-death">Cair a 0 de Vida</button><button type="button" data-lib-action="heal-death" hidden>Receber cura</button><button type="button" data-lib-action="reset-death">Nova cena</button></div><p>Limiar atual: <b id="ae-lib-limit">7</b></p><div class="dados" id="ae-lib-dice" aria-hidden="true"></div><div class="faixa" id="ae-lib-risk" aria-label="Faixa letal no d20">'+riskBar(4,0)+'</div><p class="saida ae-lib-status" id="ae-lib-death-result" role="status">Escolha os dados e role.</p></div>'}
 const riskBar=(max,selected)=>Array.from({length:20},(_,i)=>'<i class="'+(i<max?'letal ':'')+(i+1===selected?'caiu':'')+'">'+(i+1)+'</i>').join('');
 function sectionMarkup(section,i,first){
  let title=section.title,body=section.blocks;
  if(title==='INSTABILIDADE'&&first){return '<div class="instavel" id="ae-lib-sec-'+i+'"><h2 aria-label="Instabilidade">'+[...'Instabilidade'].map(x=>'<span aria-hidden="true">'+esc(x)+'</span>').join('')+'</h2>'+(body[0]?segment(body[0]):'')+'</div>'}
  const isChain=title==='ACORRENTADO';
  let h=isChain?'<h2 class="preso" aria-label="Acorrentado" id="ae-lib-presence">'+chainGlyph()+'</h2>':title==='MORTE'?'<h2 class="corte" data-t="MORTE">MORTE</h2>':'<h2 class="'+(title.length>18?'nome ':'')+(title.length>12?'is-long-heading':'')+'">'+esc(title)+'</h2>';
  let result='',extras=[];
  for(const block of body){
   if(first&&title==='MORTE'&&block.startsWith('Limiar de Morte —')){result+=segment(block,{highlight:true});continue}
   if(first&&title==='MORTE'&&block.startsWith('Risco de Morte —')){result+=segment(block,{highlight:true});continue}
   if(first&&title==='MORTE'&&block.startsWith('Primeiro lançamento —')){
    const rows=block.split('\n');if(rows.length>=5){result+='<dl class="barras">'+rows.map((t,j)=>{const k=t.indexOf(' — ');return '<div><dt>'+esc(t.slice(0,k))+'</dt><dd><i style="--n:'+([4,8,12,16,19][j])+'"></i>'+esc(t.slice(k+3))+'</dd></div>'}).join('')+'</dl>';continue}
   }
   if(first&&isChain&&block.startsWith('FISSURA —')){result+=segment(block);continue}
   if(first&&title==='ESGOTAMENTO ESPIRITUAL'&&block.startsWith('1 —')){result+='<div id="ae-lib-exhaustion">'+segment(block)+'</div>';continue}
   result+=segment(block);
  }
  if(first&&title==='MORTE')result+=deathSim();
  if(first&&isChain)result+=chainSim();
  if(first&&title==='ESGOTAMENTO ESPIRITUAL')result+='<div class="controles"><button type="button" class="principal" data-lib-action="roll-d4">Rolar 1d4</button></div><p id="ae-lib-d4-result" class="saida ae-lib-status" role="status"></p>';
  return '<section class="sec'+(isChain?' escuro':'')+'" id="ae-lib-sec-'+i+'"><header>'+h+'</header><div class="txt">'+result+'</div></section>';
 }
 function pageBody(chapter,parsed){
  const first=chapter.id==='aed-book1-1'&&!((bridge.custom||[]).find(x=>x.id===chapter.id)?.folioEdited);
  let start='';
  if(first){start=resources(parsed)}
  else {
   const bookIntro=chapter.id==='aed-book2-1'?String(byBook.book2?.intro||'').split(/\n\s*\n/).filter(Boolean):[];
   start=[...bookIntro,...parsed.intro.slice(1)].map(x=>'<section class="sec ae-lib-preface"><header><h2>'+esc(chapter.id==='aed-book2-1'?'Apresentação':'Leitura')+'</h2></header><div class="txt">'+segment(x)+'</div></section>').join('')
  }
  return '<main class="ae-lib-text">'+start+parsed.sections.map((s,i)=>sectionMarkup(s,i,first)).join('')+'</main>';
 }
 function previousNext(chapter){const rows=allRules(volume),i=rows.findIndex(x=>x.id===chapter.id),prev=rows[i-1],next=rows[i+1];return '<nav class="ae-lib-back-next" aria-label="Capítulo anterior e próximo">'+(prev?'<button type="button" data-lib-open="'+esc(prev.id)+'">Anterior<br><strong>'+esc(prev.title)+'</strong></button>':'<span></span>')+(next?'<button type="button" data-lib-open="'+esc(next.id)+'">Próximo<br><strong>'+esc(next.title)+'</strong></button>':'<span></span>')+'</nav>'}
 function toolbar(mode){
  const vol=mode==='warehouse'?'warehouse':volume;
  const modes=[['chapters','Livros'],['glossary','Consulta'],['guide','Guia']];
  return '<nav class="ae-lib-toolbar" aria-label="Biblioteca"><span class="ae-lib-logo">ARQUIVO ESPIRITUAL</span><div class="ae-lib-modes">'+
   modes.map(([k,t])=>'<button type="button" data-action="libraryMode:'+k+'" aria-pressed="'+(mode===k)+'">'+t+'</button>').join('')+
   '<button type="button" data-library-section="warehouse" aria-pressed="'+(mode==='warehouse')+'">Armazém</button></div><button class="ae-lib-exit" type="button" data-page="home" aria-label="Fechar Biblioteca">Fechar</button></nav>';
 }
 function render(opts={}){
  bridge=opts;volume=opts.volume==='book2'?'book2':'book1';
  let chapter=current();if(!chapter)return shell('chapters','Nenhum capítulo disponível.');
  const parsed=parse(chapter),favorite=settings.favorites.includes(chapter.id),rows=allRules(volume);
  const index='<details class="ae-lib-index"><summary>Capítulos · '+rows.length+'</summary><nav class="ae-lib-index-list" aria-label="Índice do livro">'+rows.map(c=>'<button type="button" data-lib-open="'+esc(c.id)+'" class="'+(c.id===chapter.id?'is-current':'')+'">'+esc(c.title)+'</button>').join('')+'</nav></details>';
  const tools='<div class="ae-lib-read-tools"><div class="ae-lib-book-select"><button type="button" data-library-section="book1" aria-current="'+(volume==='book1'?'page':'false')+'">Livro I</button><button type="button" data-library-section="book2" aria-current="'+(volume==='book2'?'page':'false')+'">Livro II</button></div><div class="ae-lib-util"><input type="search" id="ruleSearch" value="'+esc(searchText)+'" aria-label="Pesquisar nos livros" placeholder="Pesquisar regra ou capítulo" aria-keyshortcuts="/ Control+k Meta+k"><button type="button" data-lib-action="favorite" aria-pressed="'+favorite+'">'+(favorite?'★ Marcado':'☆ Favorito')+'</button><button type="button" data-lib-action="resume">Continuar</button>'+(opts.master?'<button type="button" data-action="newRule">Novo capítulo</button><button type="button" data-action="editRule:'+esc(chapter.id)+'">Editar capítulo</button>':'')+'</div></div>';
  const searches='<div id="ae-lib-results" class="ae-lib-results" hidden role="region" aria-label="Resultados de pesquisa"></div>';
  return '<div id="aed-folio" class="ae-lib-app ae-lib-reader" data-volume="'+volume+'">'+toolbar('chapters')+tools+searches+index+cover(chapter,parsed)+pageBody(chapter,parsed)+previousNext(chapter)+'<div class="def" id="ae-lib-definition" role="status" hidden><button type="button" data-lib-action="close-def" aria-label="Fechar definição">×</button><b id="ae-lib-term-name" class="min"></b><p id="ae-lib-term-description"></p></div></div>';
 }
 function shell(mode,body='',opts={}){const headings={warehouse:'ARMAZÉM',guide:'GUIA DE COMBATE',glossary:'CONSULTA RÁPIDA',chapters:'LIVROS'};
  const top='<header class="ae-lib-mode-cover"><span class="reticula" aria-hidden="true"></span><span class="lamina" aria-hidden="true"></span><h1>'+headings[mode]+'</h1></header>';
  return '<div id="aed-folio-shell" class="ae-lib-app ae-lib-other-mode">'+toolbar(mode)+top+'<div class="ae-lib-other ae-lib-'+mode+'">'+body+'</div></div>';
 }

 // Consulta de combate: somente trechos do texto oficial dos livros.
 // Não reaproveita os resumos antigos, que poderiam ficar desatualizados.
 let guideSelected='';
 const guideTopics=()=>{
  const refs=[['book1',4],['book1',5],['book1',6],['book1',7],['book1',2],['book2',7]];
  return refs.flatMap(([book,i])=>{
   const chapter=byBook[book]?.chapters[i];if(!chapter)return [];
   return parse(chapter).sections.map((section,j)=>({id:chapter.id+':'+j,book,chapter,section}));
  });
 };
 function guideDetail(topic){if(!topic)return '<p>Selecione um assunto.</p>';
  return '<article class="ae-lib-guide-article"><p class="ae-lib-guide-caption">'+esc(topic.chapter.title)+'</p><h2>'+esc(topic.section.title)+'</h2><div class="txt">'+topic.section.blocks.map(b=>segment(b)).join('')+'</div><button type="button" data-action="openChapter:'+esc(topic.chapter.id)+'">Abrir capítulo completo</button></article>';
 }
 function guide(master=false,custom=[]){
  const topics=guideTopics();if(!topics.length)return '<p>Guia indisponível.</p>';
  const selected=topics.find(x=>x.id===guideSelected)||topics.find(x=>x.section.title==='FASES DE COMBATE')||topics[0];guideSelected=selected.id;
  const oldNotes=Array.isArray(custom)?custom:[];
  return '<div class="ae-lib-guide"><div class="ae-lib-guide-toolbar"><label for="ae-lib-guide-search">Pesquisar nas regras</label><input type="search" id="ae-lib-guide-search" placeholder="Testes, reação, defesa, condições..." autocomplete="off"></div><div class="ae-lib-guide-grid"><nav class="ae-lib-guide-list" id="ae-lib-guide-list" aria-label="Assuntos do sistema">'+topics.map(x=>'<button type="button" data-lib-guide="'+esc(x.id)+'"'+(x.id===selected.id?' aria-current="true"':'')+'><small>'+esc(x.chapter.title)+'</small><strong>'+esc(x.section.title)+'</strong></button>').join('')+'</nav><div id="ae-lib-guide-detail">'+guideDetail(selected)+'</div></div>'+ (oldNotes.length?'<details class="ae-lib-guide-notes"><summary>Notas personalizadas do mestre</summary>'+oldNotes.map(x=>'<p><strong>'+esc(x.title||'Nota')+'</strong> '+esc(x.lead||'')+'</p>').join('')+'</details>':'')+'</div>';
 }
 function selectGuide(id){const topic=guideTopics().find(x=>x.id===id);if(!topic)return;guideSelected=id;const detail=document.getElementById('ae-lib-guide-detail');if(detail)detail.innerHTML=guideDetail(topic);document.querySelectorAll('[data-lib-guide]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.libGuide===id)));}
 function filterGuide(value){const q=fold(value),topics=guideTopics();document.querySelectorAll('[data-lib-guide]').forEach(el=>{const item=topics.find(x=>x.id===el.dataset.libGuide);el.hidden=!!q&&!fold(item?.section.title+' '+item?.section.blocks.join(' ')+' '+item?.chapter.title).includes(q)});}
 function showSearch(value){searchText=String(value??'').trim().slice(0,150);const el=document.getElementById('ae-lib-results');if(!el)return;
  const searched=fold(searchText);if(!searched){el.hidden=true;el.innerHTML='';return}
  const items=books.flatMap(b=>effectiveRules(b.id));
  const all=items.flatMap(ch=>{
   const secs=parse(ch),hits=[{ch,text:ch.title},...secs.intro.map(text=>({ch,text}))];
   for(const section of secs.sections){hits.push({ch,text:section.title});for(const text of section.blocks)hits.push({ch,text})}
   return hits;
  });
  const hits=all.filter(x=>fold(x.text).includes(searched)).slice(0,18);
  el.hidden=false;el.innerHTML=hits.length?hits.map(({ch,text})=>'<button type="button" data-lib-open="'+esc(ch.id)+'"><strong>'+esc(ch.title)+'</strong><small>'+esc(text.replace(/\s+/g,' ').slice(0,135))+'</small></button>').join(''):'<p>Nenhum trecho encontrado.</p>';
 }
 function navigate(id){
  const item=official(id)||books.flatMap(b=>effectiveRules(b.id)).find(x=>x.id===id);if(!item)return;
  volume=item.book;if(global.ARQUIVO_SECOES)global.ARQUIVO_SECOES.active=volume;
  settings.chosen[volume]=item.id;persist();searchText='';chainBroken=0;deathState={limiar:7,risk:0,inside:false,dead:false,returned:false};
  bridge.onNavigate?.();requestAnimationFrame(()=>{const root=document.querySelector('.ae-lib-app');if(root)root.scrollTop=0});
 }
 function applyTerm(term){const desc=defs[term],root=document.getElementById('ae-lib-definition');if(!root||!desc)return;document.getElementById('ae-lib-term-name').textContent=term;document.getElementById('ae-lib-term-description').textContent=desc;root.hidden=false;}
 function updateChain(msg){const c=document.getElementById('ae-lib-chain'),h=document.getElementById('ae-lib-presence');if(c)c.outerHTML=chainSVG();if(h)h.innerHTML=chainGlyph();const out=document.getElementById('ae-lib-chain-result');if(out)out.textContent=msg;}
 const die=n=>1+Math.floor(Math.random()*n);
 const nextRisk=()=>[4,8,12,16,19][Math.min(deathState.risk,4)];
 function updateDeath(text='',selected=0,applied=nextRisk()){
  const d=deathState,limit=document.getElementById('ae-lib-limit'),risk=document.getElementById('ae-lib-risk'),out=document.getElementById('ae-lib-death-result'),roll=document.querySelector('[data-lib-action="roll-death"]'),heal=document.querySelector('[data-lib-action="heal-death"]');
  if(limit)limit.textContent=d.limiar;
  if(risk)risk.innerHTML=riskBar(applied,selected);
  if(out)out.textContent=text;
  if(roll){roll.disabled=d.dead;roll.textContent=d.dead?'Morte definitiva':d.inside?'Repetir no Desfecho':'Cair a 0 de Vida'}
  if(heal)heal.hidden=!d.inside||d.dead;
 }
 function simulateDeath(){const d=deathState;if(d.dead)return;
  if(!d.inside&&d.returned)d.limiar+=2;d.inside=true;d.returned=false;
  const a=die(+document.getElementById('ae-lib-group')?.value||6),b=die(+document.getElementById('ae-lib-skill')?.value||8),failure=a===1&&b===1,critical=a===b&&a>=6;
  const va=critical?a*2:a,vb=critical?b*2:b,rt=failure?1:va+vb,success=!failure&&(critical||rt>=d.limiar);
  const dice=document.getElementById('ae-lib-dice');if(dice)dice.innerHTML='<span class="dado'+(critical?' crit':'')+'"><b>'+va+'</b></span><span class="dado'+(critical?' crit':'')+'"><b>'+vb+'</b></span><span class="total">RT '+rt+'</span>';
  let text=(critical?'Sucesso Crítico. ':failure?'Falha Crítica. ':'');let selected=0,max=nextRisk();
  if(success){d.inside=false;d.returned=true;text+='Volta com 1 de Vida. Nova entrada em Morte nesta cena: Limiar '+(d.limiar+2)+'.'}
  else{selected=die(20);d.risk++;if(selected<=max){d.dead=true;text+='Risco de Morte: '+selected+' dentro de 1 a '+max+'. Morte definitiva.'}
  else text+='Risco de Morte: '+selected+' fora de 1 a '+max+'. Continua com 0 de Vida.'}
  updateDeath(text,selected,max);
 }
 function use(action){const c=current();
  if(action==='favorite'){if(!c)return;const i=settings.favorites.indexOf(c.id);if(i>=0)settings.favorites.splice(i,1);else settings.favorites.push(c.id);persist();bridge.onNavigate?.();return}
  if(action==='resume'){const last=settings.last[volume];if(last?.id){navigate(last.id);requestAnimationFrame(()=>{const root=document.querySelector('.ae-lib-app');if(root)root.scrollTop=last.y||0})}return}
  if(action==='close-def'){const def=document.getElementById('ae-lib-definition');if(def)def.hidden=true;return}
  if(action==='break-chain'){chainBroken=Math.min(3,chainBroken+1);let message=['Fissura: primeiro Elo rompido.','Supressão: segundo Elo rompido.','Ruptura: terceiro Elo rompido.'][chainBroken-1]||'Os três Elos estão rompidos.';if(chainBroken===3){const roll=die(20);message+=' d20: '+roll+'. '+(roll<=4?'Morte pelo colapso da alma.':'A alma resiste.')}updateChain(message);return}
  if(action==='reset-chain'){chainBroken=0;updateChain('Elos restaurados ao término da cena.');return}
  if(action==='roll-d4'){const roll=die(4);const out=document.getElementById('ae-lib-d4-result');if(out)out.textContent='Resultado do d4: '+roll+'.';document.querySelectorAll('#ae-lib-exhaustion dl>div').forEach((el,i)=>el.classList.toggle('ativo',i===roll-1));return}
  if(action==='roll-death'){simulateDeath();return}
  if(action==='heal-death'){deathState.inside=false;deathState.returned=true;updateDeath('Cura devolve Vida. Limiar e Risco não são reiniciados.');return}
  if(action==='reset-death'){deathState={limiar:7,risk:0,inside:false,dead:false,returned:false};const dice=document.getElementById('ae-lib-dice');if(dice)dice.innerHTML='';updateDeath('Nova cena. Limiar reiniciado.');return}
 }
 document.addEventListener('click',event=>{
  const el=event.target.closest?.('.ae-lib-app');if(!el)return;
  const term=event.target.closest('[data-lib-term]');if(term){event.preventDefault();applyTerm(term.dataset.libTerm);return}
  const open=event.target.closest('[data-lib-open]');if(open){event.preventDefault();navigate(open.dataset.libOpen);return}
  const topic=event.target.closest('[data-lib-guide]');if(topic){event.preventDefault();selectGuide(topic.dataset.libGuide);return}
  const btn=event.target.closest('[data-lib-action]');if(btn){event.preventDefault();use(btn.dataset.libAction);return}
 },true);
 document.addEventListener('input',event=>{if(!event.target?.closest('.ae-lib-app'))return;if(event.target.id==='ruleSearch')showSearch(event.target.value);if(event.target.id==='ae-lib-guide-search')filterGuide(event.target.value)},true);
 document.addEventListener('keydown',event=>{
  const root=document.querySelector('.ae-lib-app');if(!root)return;
  if(event.key==='Escape'){
   const def=document.getElementById('ae-lib-definition');if(def&&!def.hidden){def.hidden=true;event.preventDefault();return}
   if(searchText){searchText='';const field=document.getElementById('ruleSearch');if(field)field.value='';showSearch('');event.preventDefault()}
  }
  if((event.key==='/'||((event.ctrlKey||event.metaKey)&&event.key==='k'))&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){
   const input=document.getElementById('ruleSearch');if(input){event.preventDefault();input.focus()}
  }
 },true);
 let scrollTimeout=0;document.addEventListener('scroll',e=>{
  const root=e.target;if(root?.id!=='aed-folio')return;if(scrollTimeout)return;
  scrollTimeout=setTimeout(()=>{scrollTimeout=0;const cur=current();if(cur){settings.last[volume]={id:cur.id,y:root.scrollTop};persist()}},300);
 },true);
 global.ARQUIVO_FOLIO={render,search:showSearch,navigate,get:official,has:id=>!!official(id),count:v=>allRules(v).length,getFavorite:()=>settings.favorites.slice()};
 global.ARQUIVO_BIBLIOTECA_NOVA={wrap:shell,guide};
})(window);
