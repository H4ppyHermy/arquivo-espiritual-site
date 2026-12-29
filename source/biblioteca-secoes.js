/* Arquivo Espiritual — Livros e Armazém.
   Os capítulos antigos continuam em db.rules; o Armazém usa db.site.warehouse.
   Nenhum dado de conteúdo é alterado ao trocar de seção. */
(function(){
 'use strict';
 const api=window.ARQUIVO_INTERNAL;
 if(!api)return;
 const BASE_CATEGORIES=['Raças','Classes','Habilidades','Técnicas','Hadō','Bakudō','Itens','Outros'];
 const PAGE=40;let limit=PAGE;
 const tipos=()=>window.ARQUIVO_CRIADOR;
 let active='book1',selectedCategory='Todas',selectedTag='',search='',openedPost=null,statusFilter='all',bulkMode=false;
 const bulkSelected=new Set();
 const text=x=>String(x??'');
 const esc=x=>api.esc(x);
 const action=(label,key,style='small')=>'<button type="button" class="btn '+style+'" data-warehouse-action="'+key+'">'+label+'</button>';
 const posts=()=>warehouse().posts;
 // Compatibilidade com cópias antigas publicadas ou sincronizadas desta classe.
 // Corrige apenas trechos conhecidos; preserva edições personalizadas e não grava dados.
 function alignLegacyPortaVoz(post){
  if(post.id!=='classe-porta-voz')return post;
  let content=text(post.content);
  const original=content;
  const changes=[
   ['escolha dois aliados com quem tenha pelo menos Afinidade',
    'escolha dois aliados com os quais possua um Vínculo de grau I ou superior'],
   ['conforme o grau de relação com o Porta-voz',
    'conforme o grau de Vínculo de cada aliado com o Porta-voz (I: 1d6; II: 1d8; III: 1d12)'],
   ['O dado tem −1 passo e seu resultado',
    'O dado correspondente ao grau de Vínculo de cada aliado tem −1 passo e seu resultado'],
   ['Os aliados recebem um dado adicional na próxima defesa contra ataque inimigo.',
    'Os aliados recebem um dado adicional correspondente ao seu grau de Vínculo com o Porta-voz na próxima defesa contra ataque inimigo.'],
   ['\n\n> O valor do dado por grau de Afinidade depende das regras de criação de personagem ainda em desenvolvimento.','']
  ];
  for(const [from,to] of changes)content=content.replace(from,to);
  const staleLabel=post.damage?.label==='Dado de Afinidade (valor não definido)';
  if(content===original&&!staleLabel)return post;
  return {...post,content,...(staleLabel?
   {damage:{...post.damage,label:'Dado de Vínculo (grau I: d6; II: d8; III: d12)'}}:{})};
 }
 function warehouse(){
  const w=api.db.site?.warehouse;
  const defaults=[...(Array.isArray(window.ARQUIVO_RACAS_CBB)?window.ARQUIVO_RACAS_CBB:[]),
   ...(Array.isArray(window.ARQUIVO_CLASSES_CBB)?window.ARQUIVO_CLASSES_CBB:[]),
   ...(Array.isArray(window.ARQUIVO_HABILIDADES_CBB)?window.ARQUIVO_HABILIDADES_CBB:[])];
  const custom=Array.isArray(w?.posts)?w.posts.filter(p=>p&&typeof p==='object'&&!Array.isArray(p)):[];
  const hidden=new Set(Array.isArray(w?.hiddenPosts)?w.hiddenPosts:[]);
  const merged=new Map(defaults.filter(p=>p&&p.id&&!hidden.has(p.id)).map(p=>[p.id,p]));
  for(const post of custom)if(post.id)merged.set(post.id,post);
  const result=[...custom,...merged.values()].filter((p,i,arr)=>arr.findIndex(x=>x.id===p.id)===i&&!hidden.has(p.id)).map(alignLegacyPortaVoz);
  const categories=Array.isArray(w?.categories)&&w.categories.length?w.categories.filter(x=>typeof x==='string'&&x.trim()):BASE_CATEGORIES.slice();
  for(const category of BASE_CATEGORIES)if(!categories.includes(category))categories.push(category);
  for(const post of result)if(post.category&&!categories.includes(post.category))categories.push(post.category);
  return {categories,posts:result};
 }
 function writable(){
  api.db.site??={};
  let w=api.db.site.warehouse;
  if(!w||typeof w!=='object'||Array.isArray(w))w=api.db.site.warehouse={};
  if(!Array.isArray(w.categories)||!w.categories.length)w.categories=[...BASE_CATEGORIES];
  else for(const category of BASE_CATEGORIES)
   if(!w.categories.includes(category))w.categories.push(category);
  if(!Array.isArray(w.posts))w.posts=[];
  if(!Array.isArray(w.hiddenPosts))w.hiddenPosts=[];
  return w;
 }
 function isPublished(p){return p.published!==false||api.master()}
 function isVisibleStatus(p){return !api.master()||statusFilter==='all'||(statusFilter==='draft'?p.published===false:p.published!==false)}
 function safeImage(v){
  v=text(v).trim();
  return ((v.length<=1200&&/^https:\/\/[^\s"'<>]+$/i.test(v))||
   (v.length<=340000&&/^data:image\/(?:gif|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v)))?v:'';
 }

 const fold=x=>text(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
 function parseTags(raw){
  const seen=new Set(),items=Array.isArray(raw)?raw:text(raw).split(/[,;\n]/);
  return items.map(t=>text(t).trim().replace(/\s+/g,' ').slice(0,28)).filter(t=>{
   const key=fold(t);if(!key||seen.has(key))return false;seen.add(key);return true;
  }).slice(0,8);
 }
 function hiddenTagSet(post){return new Set((Array.isArray(post?.hiddenTags)?post.hiddenTags:[]).map(fold))}
 function visibleTags(post){
  const tags=parseTags(post?.tags);
  if(api.master())return tags;
  const hidden=hiddenTagSet(post);
  return tags.filter(tag=>!hidden.has(fold(tag)));
 }
 function tagIsHidden(post,tag){return hiddenTagSet(post).has(fold(tag))}
 function popularTags(){
  const map=new Map();
  for(const p of posts().filter(isPublished))for(const tag of visibleTags(p)){
   const key=fold(tag),value=map.get(key)||{tag,count:0};value.count++;map.set(key,value);
  }
  return [...map.values()].sort((a,b)=>b.count-a.count||a.tag.localeCompare(b.tag,'pt-BR')).slice(0,12);
 }
 function tagFilters(){
  const tags=popularTags(),hasFilter=!!search.trim()||!!selectedTag||selectedCategory!=='Todas';
  return '<div class="ae-wh-tag-filter"><div class="ae-wh-tag-filter-heading"><span>TAGS EM DESTAQUE</span>'+
   (hasFilter?'<button type="button" class="ae-wh-clear" data-warehouse-action="clear-filters">LIMPAR FILTROS</button>':'')+'</div>'+
   (tags.length?'<div class="ae-wh-tag-options" aria-label="Filtrar por tags">'+tags.map(({tag,count})=>
   '<button type="button" class="ae-wh-tag-option'+(fold(selectedTag)===fold(tag)?' is-active':'')+
   '" aria-pressed="'+(fold(selectedTag)===fold(tag))+'" data-warehouse-action="tag:'+encodeURIComponent(tag)+'">#'+esc(tag)+
   '<small>'+count+'</small></button>').join('')+'</div>':'<p class="ae-wh-tags-help">As tags das publicações aparecerão aqui.</p>')+'</div>';
 }
 function bodyMarkup(post){
  const format=body=>api.formatBook(body,post.title||'Registro'),content=post.content||'';
  // Publicações salvas pelo criador aparecem exatamente como foram escritas.
  if(post.literal)return format(content);
  if(['Classes','Raças'].includes(post.category)&&window.ARQUIVO_CBB_PRESENTATION?.renderRuleSections)
   return window.ARQUIVO_CBB_PRESENTATION.renderRuleSections(content,format);
  return format(post.category==='Itens'?(window.ARQUIVO_CBB_PRESENTATION?.standardizeItem?.(content)||content):content);
 }
 function abilityBody(post){
  const presenter=window.ARQUIVO_CBB_PRESENTATION,display=presenter?.model?.(post,{warehouse:true});
  const format=body=>api.formatBook(body,post.title||'Registro'),source=text(post.content);
  if(!display)return format(source);
  const meta=presenter.meta(display,{warehouse:true})+presenter.dice(display);
  if(post.literal)return meta+format(source);
  let shown=text(display.description);
  if(display.pool?.kind==='dano'){
   // Evita repetir o dano que já aparece em destaque.
   const roll=Number(display.pool.count)+'d'+Number(display.pool.faces);
   const alone=new RegExp('^\\s*>?\\s*(?:\\*\\*)?Dano(?:\\*\\*)?\\s*:\\s*\\+?\\s*'+roll+'\\.?\\s*$','i');
   shown=shown.split(/\r?\n/).filter(line=>!alone.test(line)).join('\n');
  }
  return meta+presenter.resourceInfo(display)+(shown.trim()?format(shown):'')+presenter.extrasPanel(display,format);
 }
 function previewMarkup(post){
  return isAbilityPost(post)?abilityBody({...post,literal:true}):bodyMarkup({...post,literal:true});
 }
 function visible(){
  const terms=fold(search).split(/\s+/).filter(Boolean);
  return posts().filter(p=>isPublished(p)&&isVisibleStatus(p)&&(selectedCategory==='Todas'||p.category===selectedCategory)&&
   (!selectedTag||visibleTags(p).some(t=>fold(t)===fold(selectedTag)))&&
   (!terms.length||terms.every(term=>fold([p.title,p.summary,p.content,p.category,...visibleTags(p)].join(' ')).includes(term))));
 }
 function shelf(){
  const volumes=[
   ['book1','LIVRO 1','Fundamentos do sistema',(window.ARQUIVO_FOLIO?.count('book1')??api.db.rules.filter(r=>r.book!=='book2').length)+' capítulos'],
   ['book2','LIVRO 2','Criação de personagem',(window.ARQUIVO_FOLIO?.count('book2')??api.db.rules.filter(r=>r.book==='book2').length)+' capítulos'],
   ['warehouse','ARMAZÉM','Classes, habilidades e arquivos',posts().filter(isPublished).length+' publicações']
  ];
  return '<aside class="ae-library-shelf panel" aria-labelledby="aeShelfTitle">'+
   '<div class="ae-shelf-heading"><span class="ae-library-kicker">ACERVO</span><h2 id="aeShelfTitle">ESCOLHA UMA SEÇÃO</h2>'+
   '</div>'+
   '<nav class="ae-shelf-options" aria-label="Livros e Armazém">'+volumes.map(([id,name,description,total])=>
   '<button type="button" data-library-section="'+id+'" class="ae-shelf-option'+(active===id?' is-active':'')+'"'+
   (active===id?' aria-current="page"':'')+' aria-label="'+name+' — '+description+'">'+
   '<span class="ae-shelf-copy"><strong>'+name+'</strong>'+
   '<em>'+total+'</em></span><span class="ae-shelf-arrow" aria-hidden="true">›</span></button>').join('')+
   '</nav></aside>';
 }
 function select(section){
  if(!['book1','book2','warehouse'].includes(section)||active===section)return;
  active=section;search='';selectedCategory='Todas';selectedTag='';openedPost=null;statusFilter='all';
  bulkMode=false;bulkSelected.clear();
  api.resetLibraryState();
  api.render();
 }
 function categoryMarkup(){
  const w=warehouse();
  return ['Todas',...w.categories].map(name=>{
   const n=w.posts.filter(p=>isPublished(p)&&(name==='Todas'||p.category===name)).length;
   return '<button type="button" class="ae-warehouse-category'+(selectedCategory===name?' is-active':'')+'"'+
    (name==='Todas'?'':' data-drop-warehouse-category="'+esc(name)+'"')+
    ' data-warehouse-action="category:'+encodeURIComponent(name)+'"'+
    (selectedCategory===name?' aria-current="true"':'')+'><span>'+esc(name)+'</span><small>'+n+'</small></button>';
  }).join('');
 }
 function dragPostButton(post){
  if(!api.master()||!api.db.site?.warehouse?.posts?.some(p=>p.id===post.id))return '';
  return '<button type="button" class="btn small ae-wh-drag-handle" data-drag-handle="warehouse"'+
   ' title="Segure e arraste para mudar categoria ou posição"'+
   ' aria-label="Arrastar publicação '+esc(post.title||'sem título')+'">⠿</button>';
 }
 function dragPostAttrs(post){
  if(!api.master()||!api.db.site?.warehouse?.posts?.some(p=>p.id===post.id))return '';
  return ' data-drag-warehouse-id="'+esc(post.id)+'" data-drop-warehouse-id="'+esc(post.id)+
   '" data-drop-warehouse-category="'+esc(post.category||'Outros')+'"';
 }
 function isAbilityPost(post){return !!tipos()?.isAbility(post.category)}
 function selectionButton(post){
  if(!api.master()||!bulkMode)return '';
  const checked=bulkSelected.has(post.id);
  return '<button type="button" class="ae-wh-select'+(checked?' is-selected':'')+
   '" data-warehouse-action="select:'+encodeURIComponent(post.id)+'" aria-pressed="'+checked+
   '" aria-label="'+(checked?'Remover ':'Selecionar ')+esc(post.title||'registro')+
   '" title="'+(checked?'Remover da seleção':'Selecionar publicação')+'">'+
   '<span class="ae-wh-select-box" aria-hidden="true">'+(checked?'✓':'')+'</span>'+
   '<span>'+(checked?'SELECIONADO':'SELECIONAR')+'</span></button>';
 }
 function bulkToolbar(){
  if(!api.master())return '';
  const inView=visible(),selected=[...bulkSelected].filter(id=>posts().some(p=>p.id===id));
  const allVisible=inView.length>0&&inView.every(p=>bulkSelected.has(p.id));
  const all=posts(),published=all.filter(p=>p.published!==false).length,drafts=all.length-published;
  const filter=([id,label,count])=>'<button type="button" data-warehouse-action="status:'+id+
   '" class="ae-wh-status-filter'+(statusFilter===id?' is-active':'')+'" aria-pressed="'+(statusFilter===id)+
   '">'+label+' <small>'+count+'</small></button>';
  return '<div class="ae-wh-management" aria-label="Manutenção do acervo">'+
   '<div class="ae-wh-status-heading"><span>VISIBILIDADE</span><span>Selecione uma situação para filtrar</span></div>'+
   '<div class="ae-wh-status-filters" role="group" aria-label="Filtrar visibilidade">'+
   [['all','TODOS',all.length],['published','PÚBLICOS',published],['draft','RASCUNHOS',drafts]].map(filter).join('')+'</div>'+
   (bulkMode?'<div class="ae-wh-bulk-panel"><div class="ae-wh-bulk-top"><strong>'+selected.length+' '+(selected.length===1?'ITEM SELECIONADO':'ITENS SELECIONADOS')+'</strong>'+
    '<div><button type="button" data-warehouse-action="bulk-visible">'+(allVisible?'DESMARCAR VISÍVEIS':'SELECIONAR VISÍVEIS')+'</button>'+
    '<button type="button" data-warehouse-action="bulk-clear">LIMPAR SELEÇÃO</button></div></div>'+
    '<p>Seleção inclui itens de outras categorias e filtros. Nenhuma alteração ocorre antes da confirmação.</p>'+
    '<div class="ae-wh-bulk-actions">'+
    '<button type="button" data-warehouse-action="bulk-publish"'+(!selected.length?' disabled':'')+'>TORNAR PÚBLICOS</button>'+
    '<button type="button" data-warehouse-action="bulk-draft"'+(!selected.length?' disabled':'')+'>TORNAR RASCUNHOS</button>'+
    '<button type="button" class="ae-wh-bulk-danger" data-warehouse-action="bulk-delete"'+(!selected.length?' disabled':'')+'>EXCLUIR SELECIONADOS</button>'+
    '<button type="button" data-warehouse-action="bulk-mode">SAIR DA SELEÇÃO</button></div></div>':'')+
   '</div>';
 }
 function runBulk(actionType){
  if(!api.master()||!bulkMode||!['publish','draft','delete'].includes(actionType))return;
  const current=posts(),entries=current.filter(p=>bulkSelected.has(p.id));
  if(!entries.length){api.toast('Nenhum item selecionado','Selecione as publicações antes de continuar.',true);return}
  const title=actionType==='delete'?'EXCLUIR PUBLICAÇÕES':actionType==='draft'?'TORNAR RASCUNHOS':'PUBLICAR ITENS';
  const message=(actionType==='delete'?'Excluir permanentemente ou ocultar do acervo padrão ':'Alterar a visibilidade de ')+
   entries.length+' '+(entries.length===1?'publicação':'publicações')+'? '+entries.slice(0,5).map(p=>p.title).join(', ')+
   (entries.length>5?' e mais '+(entries.length-5)+'.':'.')+
   (actionType==='draft'?' Os jogadores deixarão de vê-las.':actionType==='publish'?' Os jogadores poderão consultá-las.':' A exclusão não poderá ser desfeita.');
  api.confirmSite(title,message,()=>{
   if(!api.master())return;
   const target=entries.filter(p=>bulkSelected.has(p.id)),w=writable();
   const ids=new Set(target.map(p=>p.id));
   if(actionType==='delete'){
    const defaults=[...(window.ARQUIVO_RACAS_CBB||[]),...(window.ARQUIVO_CLASSES_CBB||[]),...(window.ARQUIVO_HABILIDADES_CBB||[])];
    const original=new Set(defaults.map(p=>p.id));
    w.posts=w.posts.filter(p=>!ids.has(p.id));
    w.hiddenPosts=[...new Set([...w.hiddenPosts,...[...ids].filter(id=>original.has(id))])];
   }else{
    // Materialize defaults only as overrides: never mutate the source registry.
    const overrides=new Map(w.posts.map(p=>[p.id,p]));
    for(const post of target){
     const previous=overrides.get(post.id)||post;
     overrides.set(post.id,{...previous,published:actionType==='publish'});
    }
    w.posts=[...overrides.values()];
   }
   if(openedPost&&ids.has(openedPost)&&actionType==='delete')openedPost=null;
   bulkSelected.clear();
   api.save();api.render();
   api.toast('Armazém atualizado',target.length+' '+(target.length===1?'publicação atualizada':'publicações atualizadas')+'.');
  });
 }
 function tagButtons(post){
  const tags=visibleTags(post);
  return tags.length?'<div class="ae-warehouse-tags wh-tags" aria-label="Tags">'+tags.map(tag=>
   '<button type="button" class="'+(tagIsHidden(post,tag)?'is-hidden-tag':'')+'" data-warehouse-action="tag:'+encodeURIComponent(tag)+'" title="'+(tagIsHidden(post,tag)?'Tag oculta para jogadores':'Filtrar por '+esc(tag))+'">'+esc(tag)+(tagIsHidden(post,tag)?' <small>(só mestre)</small>':'')+'</button>').join('')+'</div>':'';
 }
 function record(p){
  const id=text(p.id||''),ability=isAbilityPost(p),opened=ability||openedPost===id,photo=safeImage(p.image);
  const summary=text(p.summary).trim(),cost=text(p.cost).trim(),title=p.title||'Sem título';
  const shape=['1x1','3x4'].includes(p.imageShape)?' data-shape="'+p.imageShape+'"':'';
  const move=(dir,arrow,name)=>'<button type="button" class="btn small" data-warehouse-action="move:'+encodeURIComponent(id)+':'+dir+'" aria-label="Mover '+esc(title)+' para '+name+'" title="Mover para '+name+'">'+arrow+'</button>';
  return '<article class="ae-warehouse-post ae-wh-record'+(opened?' is-open':'')+'" id="warehousePost-'+esc(id)+'"'+dragPostAttrs(p)+'>'+
   selectionButton(p)+
   '<header class="wh-head">'+
    (photo?'<figure class="wh-pic"'+shape+'><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(photo)+'" alt="'+esc(title)+'"></figure>':'')+
    '<div><h3>'+esc(title)+'</h3><p class="wh-meta">'+esc(p.category||'Outros')+(cost&&!ability?', '+esc(cost):'')+'</p>'+tagButtons(p)+'</div></header>'+
   '<div class="wh-body">'+
    (summary&&!ability?'<p class="wh-summary">'+esc(summary)+'</p>':'')+
    (p.published===false&&api.master()?'<p class="ae-warehouse-draft">Rascunho, oculto para jogadores</p>':'')+
    '<section id="warehouseBody-'+esc(id)+'" class="book-text ae-library-reading wh-text" aria-label="Detalhes de '+esc(title)+'"'+(opened?'':' hidden')+'>'+
     (opened?(ability?abilityBody(p):bodyMarkup(p)):'')+'</section>'+
    '<div class="wh-actions">'+
     (ability?'':'<button type="button" class="btn small" data-warehouse-action="open:'+encodeURIComponent(id)+'" aria-expanded="'+opened+'" aria-controls="warehouseBody-'+esc(id)+'">'+(opened?'Recolher':'Ler completo')+'</button>')+
     (api.master()?action('Editar','edit:'+encodeURIComponent(id))+dragPostButton(p)+move(-1,'↑','cima')+move(1,'↓','baixo'):'')+
    '</div></div></article>';
 }
 function cards(){
  const found=visible();
  if(!found.length){
   const empty=!search.trim()&&selectedCategory==='Todas'&&!selectedTag;
   return '<div class="ae-warehouse-empty" role="status"><strong>'+
    (empty?'O Armazém ainda não possui publicações.':'Nenhuma publicação encontrada.')+'</strong><p>'+
    (empty&&api.master()?'Crie a primeira publicação.':'Experimente outra tag, categoria ou pesquisa.')+'</p>'+
    (empty&&api.master()?action('Nova publicação','edit:new','main'):'')+
    (!empty?action('Limpar filtros','clear-filters','small'):'')+'</div>';
  }
  // A publicação aberta continua na lista mesmo que esteja além do primeiro lote.
  const open=found.findIndex(p=>p.id===openedPost);if(open>=limit)limit=open+1;
  return found.slice(0,limit).map(record).join('')+
   (found.length>limit?'<div class="wh-more">'+action('Mostrar mais ('+(found.length-limit)+')','more')+'</div>':'');
 }
 function warehousePage(){
  const count=visible().length,w=warehouse();
  return '<div class="ae-lib-warehouse-actions">'+
    (api.master()?action('NOVA PUBLICAÇÃO','edit:new','main')+action('ORGANIZAR PUBLICAÇÕES','bulk-mode','small')+action('IMPORTAR PACOTE','import-pack','small'):'')+
   '</div><div class="ae-warehouse-studio" aria-label="Catálogo do Armazém">'+
    '<div class="ae-warehouse-controls">'+
     '<div class="ae-warehouse-search" role="search">'+
      '<div class="ae-library-search-header"><label for="warehouseSearch">Pesquisar publicações</label></div>'+
      '<input id="warehouseSearch" type="search" autocomplete="off" spellcheck="false" placeholder="Classe, habilidade, item ou palavra..." value="'+esc(search)+'" aria-describedby="warehouseMatches">'+
     '</div><p id="warehouseMatches" role="status">'+count+' '+(count===1?'publicação encontrada':'publicações encontradas')+'</p></div>'+
    '<nav id="warehouseCategoryList" class="ae-warehouse-categories" aria-label="Categorias do Armazém">'+categoryMarkup()+'</nav>'+
    '<details class="ae-warehouse-extras"><summary>Tags e filtros adicionais</summary>'+
      '<div id="warehouseTagFilters">'+tagFilters()+'</div>'+
      '<div id="warehouseBulkMount">'+bulkToolbar()+'</div>'+
      (api.master()?'<div class="ae-lib-warehouse-actions">'+action('EDITAR CATEGORIAS','categories')+'</div>':'')+
    '</details>'+
    '<section class="ae-warehouse-main" aria-label="Publicações">'+
     '<div class="ae-warehouse-posts" id="warehousePosts">'+cards()+'</div>'+
    '</section></div>';
 }
 function refresh(){
  const root=document.getElementById('warehousePosts');if(root)root.innerHTML=cards();
  const nav=document.getElementById('warehouseCategoryList');if(nav)nav.innerHTML=categoryMarkup();
  const count=document.getElementById('warehouseMatches');if(count){const n=visible().length;count.textContent=n+' '+(n===1?'publicação encontrada':'publicações encontradas')}
  const select=document.getElementById('warehouseCategorySelect');if(select)select.value=selectedCategory;
  const tags=document.getElementById('warehouseTagFilters');if(tags)tags.innerHTML=tagFilters();
  const bulk=document.getElementById('warehouseBulkMount');if(bulk)bulk.innerHTML=bulkToolbar();
 }

 function editorTagSuggestions(current){
  const used=new Set(parseTags(current).map(fold));
  const suggestions=popularTags().filter(({tag})=>!used.has(fold(tag))).slice(0,8);
  return '<div class="ae-wh-editor-suggest"><span>ADICIONAR RAPIDAMENTE</span><div>'+
   (suggestions.length?suggestions.map(({tag})=>
    '<button type="button" data-warehouse-editor="add-tag:'+encodeURIComponent(tag)+'">+ '+esc(tag)+'</button>').join(''):
    '<small>Digite as tags separadas por vírgulas.</small>')+'</div></div>';
 }

 // Acrescenta ou atualiza publicações a partir de um arquivo; não toca em fichas nem chaves.
 function importPack(){
  if(!api.master())return;
  const input=document.createElement('input');input.type='file';input.accept='application/json,.json';
  input.onchange=async()=>{
   let list;
   try{list=JSON.parse(await input.files[0].text()).posts}catch{list=null}
   const ok=p=>p&&typeof p.id==='string'&&p.id&&typeof p.title==='string'&&p.title.trim()&&p.title.length<=100&&
    typeof p.category==='string'&&p.category.trim()&&p.category.length<=30&&!/["<>&]/.test(p.category)&&typeof p.content==='string'&&p.content.length<=60000;
   if(!Array.isArray(list)||!list.length||!list.every(ok)){api.toast('Arquivo não reconhecido','Escolha o pacote do Armazém (.json).',true);return}
   const known=new Set(posts().map(p=>p.id)),fresh=list.filter(p=>!known.has(p.id)).length;
   api.confirmSite('IMPORTAR PACOTE',fresh+' novas (entram como rascunho) e '+(list.length-fresh)+' que substituem o texto, a categoria, o custo e as tags das atuais. Imagens e visibilidade continuam como estão.',()=>{
    if(!api.master())return;
    const current=new Map(posts().map(p=>[p.id,p])),w=writable();
    for(const item of list){
     const index=w.posts.findIndex(p=>p.id===item.id),base=index>=0?w.posts[index]:current.get(item.id);
     const entry={...(base||{image:'',summary:''}),id:item.id,title:item.title,category:item.category,content:item.content,
      cost:text(item.cost).slice(0,45),tags:text(item.tags).slice(0,200),literal:true,
      published:base?base.published!==false:false};
     if(item.grants&&!base?.grants)entry.grants=item.grants;
     delete entry.bars;delete entry.damage;
     if(index>=0)w.posts[index]=entry;else w.posts.push(entry);
     w.hiddenPosts=w.hiddenPosts.filter(id=>id!==item.id);
     if(!w.categories.includes(item.category))w.categories.push(item.category);
    }
    api.save();refresh();api.toast('Pacote importado',list.length+' publicações no Armazém.');
   });
  };
  input.click();
 }
 const RACE_RULES=[['move','Pontos que trocam de grupo'],['overCap','Perícias acima do limite'],['skill','Pontos de perícia extras'],['vitality','Vitalidade extra'],['abilities','Vagas de habilidade extras'],['techniques','Vagas de técnica extras'],['resist','Passos na resistência']];
 function edit(raw){
  if(!api.master())return;
  let id='';try{id=raw==='new'?'':decodeURIComponent(raw)}catch{return}
  const w=warehouse(),found=w.posts.find(p=>p.id===id);
  if(id&&!found)return;
  const start=selectedCategory!=='Todas'?selectedCategory:'Habilidades';
  const p=found||{title:'',category:start,summary:'',content:'',image:'',cost:'',tags:'',published:true};
  const grants=window.ARQUIVO_ORIGENS?.requirements?.(p)||p.grants||{};
  const option=(value,label,current)=>'<option value="'+value+'"'+(current===value?' selected':'')+'>'+label+'</option>';
  api.modal(id?'EDITAR PUBLICAÇÃO':'NOVA PUBLICAÇÃO',
   '<div class="ae-warehouse-editor wh-maker">'+
   '<div class="wh-types" role="group" aria-label="O que você vai criar">'+w.categories.map(c=>
     '<button type="button" data-wh-type="'+esc(c)+'" aria-pressed="'+(c===p.category)+'">'+esc(c)+'</button>').join('')+
     '<button type="button" class="wh-new-type" data-warehouse-action="new-type">Nova categoria</button></div>'+
   '<div class="wh-new" id="whNewType" hidden><label>Nome<input id="whNewName" maxlength="30" placeholder="Ex.: Zanpakutō"></label>'+
     '<label>Funciona como<select id="whNewKind">'+Object.entries(tipos().KINDS).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('')+'</select></label>'+
     '<button type="button" class="btn small" data-warehouse-action="add-type">Criar</button></div>'+
   '<select id="warehouseCategoryInput" hidden>'+w.categories.map(c=>option(esc(c),esc(c),esc(p.category))).join('')+'</select>'+
   '<div class="wh-cols"><div class="wh-form">'+
    '<label>Nome<input id="warehouseTitleInput" maxlength="100" required autofocus value="'+esc(p.title||'')+'"></label>'+
    '<div class="wh-row"><label>Custo<input id="warehouseCostInput" maxlength="45" value="'+esc(p.cost||'')+'" placeholder="Ex.: 2 ALMA"></label>'+
     '<label>Visibilidade<select id="warehouseVisibilityInput">'+option('published','Publicado',p.published===false?'draft':'published')+option('draft','Rascunho',p.published===false?'draft':'published')+'</select></label>'+
     '<label id="warehousePhaseField">Fase<select id="warehousePhaseInput">'+option('','Automática',p.phase||'')+
      [['preparacao','Preparação'],['distancia','Distância'],['duelo','Duelo'],['desfecho','Desfecho']].map(([v,n])=>option(v,n,p.phase||'')).join('')+'</select></label></div>'+
    '<div class="wh-modes" role="group" aria-label="Como escrever"><button type="button" data-wh-mode="fields">Preencher campos</button><button type="button" data-wh-mode="free">Texto livre</button></div>'+
    '<p class="wh-note" id="whModeNote" role="status"></p>'+
    '<div id="whFields"></div>'+
    '<div id="whFree" hidden><div class="ae-warehouse-editor-toolbar" role="toolbar" aria-label="Formatar">'+
      [['h1','Título'],['heading','Subtítulo'],['h3','Seção menor'],['bold','Negrito'],['italic','Itálico'],['field','Campo'],['list','Lista'],['table','Tabela'],['quote','Citação']].map(([k,n])=>
       '<button type="button" data-warehouse-editor="format:'+k+'">'+n+'</button>').join('')+
      '<label>Cor <input id="warehouseEditorColor" type="color" value="#FF6B6B"></label><button type="button" data-warehouse-editor="format:color">Colorir</button></div>'+
     '<label>Texto<textarea id="warehouseContentInput" rows="16" maxlength="60000">'+esc(p.content||'')+'</textarea></label></div>'+
    '<details class="wh-block"><summary>Dados e recursos no texto</summary><div class="wh-inserts">'+
     '<label>Dado<select id="warehouseEditorDie">'+[4,6,8,10,12,14,16,18,20].map(n=>'<option value="'+n+'">d'+n+'</option>').join('')+'</select></label>'+
     '<button type="button" class="btn small" data-warehouse-editor="insert-die">Inserir dado</button>'+
     '<label>Recurso<select id="warehouseEditorResourceKind"><option value="barra">Barra</option><option value="marca">Marca</option><option value="contador">Contador</option><option value="sequencia">Sequência</option></select></label>'+
     '<label>Preenchidas<input id="warehouseEditorBarFilled" type="number" min="0" max="20" value="1"></label>'+
     '<label>De<input id="warehouseEditorBarTotal" type="number" min="1" max="20" value="3"></label>'+
     '<button type="button" class="btn small" data-warehouse-editor="insert-bar">Inserir recurso</button></div>'+
     '<p class="wh-note">Entra no texto livre, onde estiver o cursor.</p></details>'+
    '<fieldset class="wh-block"><legend>Imagem</legend><div class="wh-image"><div class="wh-pic" id="warehouseImagePreview" aria-live="polite"></div><div>'+
     '<label>Proporção<select id="warehouseShapeInput">'+option('1x1','Quadrada (1:1)',p.imageShape||'1x1')+option('3x4','Retrato (3:4)',p.imageShape||'1x1')+'</select></label>'+
     '<label>Arquivo<input id="warehouseImageFile" type="file" accept="image/gif,image/png,image/jpeg,image/webp"></label>'+
     '<label>Enquadramento<input id="warehouseImageFocus" type="range" min="0" max="100" value="50"></label>'+
     '<label>Ou um endereço HTTPS<input id="warehouseImageInput" type="url" maxlength="1200" value="'+esc(/^https:\/\//.test(p.image||'')?p.image:'')+'"></label>'+
     '<button type="button" class="btn small" data-warehouse-editor="remove-image">Remover imagem</button></div></div></fieldset>'+
    '<label id="warehouseSummaryField">Resumo que aparece na lista<input id="warehouseSummaryInput" maxlength="280" value="'+esc(p.summary||'')+'"></label>'+
    '<fieldset class="wh-block" id="warehouseRaceRules" hidden><legend>Regras no criador de ficha</legend>'+
     '<p class="wh-note">Em branco, o site lê do texto da raça. Os pontos de Corpo, Mente e Espírito vêm sempre do texto.</p><div class="wh-row">'+
     RACE_RULES.map(([k,n])=>'<label>'+n+'<input type="number" step="1" min="'+(k==='resist'?-5:0)+'" max="'+(k==='resist'?5:20)+'" id="warehouseRule-'+k+'" value="'+esc(Number.isInteger(p.rules?.[k])?p.rules[k]:'')+'"></label>').join('')+'</div></fieldset>'+
    '<div id="warehouseGrantFields" class="wh-row"><label>Raças que recebem<input id="warehouseGrantRaces" maxlength="300" value="'+esc((grants.race||[]).join(', '))+'"></label>'+
     '<label>Classes que recebem<input id="warehouseGrantClasses" maxlength="300" value="'+esc((grants.class||[]).join(', '))+'"></label></div>'+
    '<label>Tags, separadas por vírgula<input id="warehouseTagsInput" maxlength="220" value="'+esc(p.tags||'')+'"></label>'+
    '<div id="warehouseTagPreview" class="ae-wh-editor-tag-preview"></div>'+editorTagSuggestions(p.tags)+
   '</div><div class="wh-preview"><p class="wh-note">Prévia</p><div class="book-text ae-library-reading wh-text" id="aeWarehouseEditorPreview" aria-live="polite"></div>'+
     '<p class="wh-note" id="warehouseEditorStats" role="status"></p></div></div></div>',
   [['SALVAR PUBLICAÇÃO','warehouse-save','main'],...(found?[['EXCLUIR','warehouse-delete','danger']]:[]),['CANCELAR','closeModal','small']]);
  const root=document.getElementById('dialogRoot');
  root.dataset.warehouseId=id;
  root.querySelector('.dialog')?.classList.add('wh-dialog');
  window.ARQUIVO_EDITOR_ARMAZEM?.beginEdit?.(p);
  tipos().begin(p.category);
 }
 function newType(){
  const box=document.getElementById('whNewType');if(!box)return;
  box.hidden=!box.hidden;if(!box.hidden)document.getElementById('whNewName').focus();
 }
 function addType(){
  if(!api.master())return;
  const name=text(document.getElementById('whNewName')?.value).trim().replace(/\s+/g,' ');
  const kind=document.getElementById('whNewKind')?.value;
  if(!name||name.length>30||/["<>&]/.test(name)||fold(name)==='todas'||warehouse().categories.some(c=>fold(c)===fold(name))){
   api.toast('Nome inválido','Use um nome novo, com até 30 caracteres.',true);return;
  }
  const w=writable();w.categories.push(name);(w.categoryKinds??={})[name]=kind;api.save();
  const select=document.getElementById('warehouseCategoryInput');
  select.add(new Option(name,name));
  const button=document.createElement('button');button.type='button';button.dataset.whType=name;button.textContent=name;
  document.querySelector('.wh-new-type').before(button);
  document.getElementById('whNewType').hidden=true;
  button.click();
 }
 let saving=false;
 async function savePost(){
  if(!api.master()||saving)return;
  const root=document.getElementById('dialogRoot'),id=root.dataset.warehouseId||'';
  const get=id=>text(document.getElementById(id)?.value).trim();
  const title=get('warehouseTitleInput'),content=get('warehouseContentInput'),category=get('warehouseCategoryInput');
  const tags=parseTags(get('warehouseTagsInput')),joinedTags=tags.join(', ');
  let image=window.ARQUIVO_EDITOR_ARMAZEM?.imageValue?.();
  if(image===null){api.toast('Imagem em processamento','Aguarde um instante e salve de novo.',true);return}
  if(!title||title.length>100){api.toast('Título obrigatório','Informe até 100 caracteres.',true);return}
  if(!content){api.toast('Conteúdo obrigatório','Preencha ao menos um campo.',true);return}
  if(!warehouse().categories.includes(category)){api.toast('Categoria inválida','Selecione uma categoria.',true);return}
  if(joinedTags.length>200){api.toast('Tags extensas','Reduza os nomes ou o número de tags.',true);return}
  const newPhase=get('warehousePhaseInput'),shape=get('warehouseShapeInput'),summary=get('warehouseSummaryInput').slice(0,280);
  const cost=get('warehouseCostInput').slice(0,45),published=get('warehouseVisibilityInput')!=='draft';
  const hidden=window.ARQUIVO_EDITOR_ARMAZEM?.readHiddenTags?.(tags);
  const parseGrants=value=>value.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean).slice(0,15);
  const grants={race:parseGrants(get('warehouseGrantRaces')),class:parseGrants(get('warehouseGrantClasses'))};
  if(image&&!safeImage(image)){api.toast('Imagem inválida','Use um endereço HTTPS ou um arquivo menor.',true);return}
  if(image&&image.startsWith('data:')){
   saving=true;
   try{image=await window.ARQUIVO_EDITOR_ARMAZEM.publishImage(image)}finally{saving=false}
   // O formulário pode ter sido fechado durante o envio.
   if(!document.getElementById('warehouseTitleInput')||(root.dataset.warehouseId||'')!==id)return;
  }
  const w=writable(),previous=w.posts.find(p=>p.id===id),defaultPost=warehouse().posts.find(p=>p.id===id);
  if(id&&!previous&&!defaultPost)return;
  let entry={...(defaultPost||{}),...(previous||{}),id:previous?.id||defaultPost?.id||api.uid(),title,category,
   summary,image:image||'',imageShape:shape,cost,tags:joinedTags,
   hiddenTags:hidden||(previous?.hiddenTags||[]).filter(x=>tags.some(t=>fold(t)===fold(x))),
   content:content.slice(0,60000),published,literal:true};
  if(isAbilityPost(entry)){entry.phase=newPhase;entry.grants=grants}
  else{delete entry.grants;delete entry.phase}
  entry=alignLegacyPortaVoz(entry);
  delete entry.rules;
  if(tipos().kindOf(category)==='raca'){
   for(const [k] of RACE_RULES){const v=get('warehouseRule-'+k);if(v!==''&&Number.isInteger(Number(v)))(entry.rules??={})[k]=Number(v)}
  }
  delete entry.bars;
  // Recursos de classe já publicados continuam valendo se o texto não mudou.
  const oldBars=(previous||defaultPost)?.bars;
  if(oldBars&&(previous||defaultPost).content===entry.content)entry.bars=oldBars;
  if(previous){Object.assign(previous,entry);if(!entry.bars)delete previous.bars}
  else w.posts.unshift(entry);
  w.hiddenPosts=w.hiddenPosts.filter(key=>key!==entry.id);
  openedPost=entry.id;selectedCategory='Todas';selectedTag='';search='';
  if(api.save()===false)return;
  api.closeModal();api.render();api.toast('Publicação salva',title);
 }
 function removePost(){
  if(!api.master())return;
  const id=document.getElementById('dialogRoot').dataset.warehouseId||'',found=posts().find(p=>p.id===id);if(!found)return;
  api.confirmSite('EXCLUIR PUBLICAÇÃO','Remover "'+found.title+'" do Armazém? A exclusão não pode ser desfeita.',()=>{
   const w=writable();w.posts=w.posts.filter(p=>p.id!==id);
   if([...(window.ARQUIVO_RACAS_CBB||[]),...(window.ARQUIVO_CLASSES_CBB||[]),...(window.ARQUIVO_HABILIDADES_CBB||[])].some(p=>p.id===id)&&!w.hiddenPosts.includes(id))w.hiddenPosts.push(id);
   if(openedPost===id)openedPost=null;
   api.save();api.render();api.toast('Publicação excluída');
  });
 }
 function move(raw,direction){
  if(!api.master()||![-1,1].includes(direction))return;
  let id='';try{id=decodeURIComponent(raw)}catch{return}
  const w=writable();if(!w.posts.some(p=>p.id===id))w.posts=warehouse().posts.map(x=>({...x}));
  const i=w.posts.findIndex(p=>p.id===id),j=i+direction;
  if(i<0||j<0||j>=w.posts.length)return;
  [w.posts[i],w.posts[j]]=[w.posts[j],w.posts[i]];
  api.save();refresh();
 }
 function categories(){
  if(!api.master())return;
  api.modal('CATEGORIAS DO ARMAZÉM','<div class="ae-warehouse-editor">'+
   '<p class="subtitle">Uma categoria por linha. Para excluir uma categoria, primeiro reclassifique suas publicações.</p>'+
   '<label>Categorias<textarea id="warehouseCategoriesInput" rows="12">'+esc(warehouse().categories.join('\n'))+'</textarea></label></div>',
   [['SALVAR CATEGORIAS','warehouse-save-categories','main'],['CANCELAR','closeModal','small']]);
 }
 function saveCategories(){
  if(!api.master())return;
  const items=text(document.getElementById('warehouseCategoriesInput')?.value).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!items.length||items.some(x=>x.length>30||/["<>&]/.test(x))){
   api.toast('Categorias inválidas','Até 30 caracteres cada, sem aspas ou sinais de código.',true);return;
  }
  if(new Set(items.map(s=>s.toLocaleLowerCase('pt-BR'))).size!==items.length||items.some(x=>x.toLocaleLowerCase('pt-BR')==='todas')){
   api.toast('Nome duplicado','Não repita nomes nem use "Todas".',true);return;
  }
  const used=new Set(posts().map(p=>p.category).filter(Boolean));
  const blocked=[...used].filter(name=>!items.includes(name));
  if(blocked.length){api.toast('Categorias em uso','Reclassifique antes de remover: '+blocked.join(', '),true);return}
  writable().categories=items;selectedCategory='Todas';
  api.save();api.closeModal();api.render();api.toast('Categorias atualizadas');
 }
 function use(action){
  const [type,...parts]=action.split(':');
  if(type==='bulk-mode'){
   if(!api.master())return;
   bulkMode=!bulkMode;if(!bulkMode)bulkSelected.clear();refresh();return;
  }
  if(type==='status'){
   if(!api.master()||!['all','published','draft'].includes(parts[0]))return;
   statusFilter=parts[0];openedPost=null;refresh();return;
  }
  if(type==='select'){
   if(!api.master()||!bulkMode)return;
   let id='';try{id=decodeURIComponent(parts.join(':'))}catch{return}
   if(!posts().some(p=>p.id===id))return;
   if(bulkSelected.has(id))bulkSelected.delete(id);else bulkSelected.add(id);
   refresh();return;
  }
  if(type==='bulk-visible'){
   if(!api.master()||!bulkMode)return;
   const items=visible(),all=items.length&&items.every(p=>bulkSelected.has(p.id));
   for(const p of items){if(all)bulkSelected.delete(p.id);else bulkSelected.add(p.id)}
   refresh();return;
  }
  if(type==='bulk-clear'){if(!api.master())return;bulkSelected.clear();refresh();return}
  if(type==='bulk-publish'||type==='bulk-draft'||type==='bulk-delete'){
   runBulk(type.slice(5));return;
  }
  if(type==='more'){limit+=PAGE;refresh();return}
  if(type==='import-pack'){importPack();return}
  if(type==='new-type'){newType();return}
  if(type==='add-type'){addType();return}
  if(['tag','category','clear-filters','status'].includes(type))limit=PAGE;
  if(type==='edit')edit(parts.join(':'));
  if(type==='save')savePost();
  if(type==='delete')removePost();
  if(type==='move')move(parts[0],Number(parts[1]));
  if(type==='categories')categories();
  if(type==='save-categories')saveCategories();
  if(type==='clear-filters'){
   selectedCategory='Todas';selectedTag='';search='';openedPost=null;statusFilter='all';api.render();return;
  }
  if(type==='tag'){
   let value='';try{value=decodeURIComponent(parts.join(':'))}catch{return}
   selectedTag=fold(selectedTag)===fold(value)?'':value;openedPost=null;refresh();return;
  }
  if(type==='category'){
   let value='';try{value=decodeURIComponent(parts.join(':'))}catch{return}
   if(value!=='Todas'&&!warehouse().categories.includes(value))return;
   selectedCategory=value;openedPost=null;refresh();
  }
  if(type==='open'){
   let value='';try{value=decodeURIComponent(parts.join(':'))}catch{return}
   if(!visible().some(p=>p.id===value))return;
   openedPost=openedPost===value?null:value;refresh();
   if(openedPost)requestAnimationFrame(()=>document.getElementById('warehousePost-'+value)?.scrollIntoView({block:'nearest',behavior:'smooth'}));
  }
 }
 document.addEventListener('click',event=>{
  const shelf=event.target.closest('[data-library-section]');
  if(shelf){event.preventDefault();select(shelf.dataset.librarySection);return}
  const button=event.target.closest('[data-warehouse-action]');
  if(button){event.preventDefault();use(button.dataset.warehouseAction);return}
 },true);
 /* Os modais do aplicativo despacham data-action e precisam ser interceptados antes do tratamento genérico. */
 document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]');
  if(!button)return;
  if(button.dataset.action==='warehouse-save'||button.dataset.action==='warehouse-delete'||button.dataset.action==='warehouse-save-categories'){
   event.preventDefault();event.stopImmediatePropagation();
   use(button.dataset.action.replace(/^warehouse-/,'')); // save, delete ou save-categories
  }
 },true);
 document.addEventListener('input',event=>{
  if(event.target.id==='warehouseSearch'){search=event.target.value;limit=PAGE;openedPost=null;refresh()}
 });
 document.addEventListener('change',event=>{
  if(event.target.id==='warehouseCategorySelect'){
   selectedCategory=event.target.value;openedPost=null;refresh();
  }
 });
 window.ARQUIVO_SECOES={get active(){return active},set active(value){if(['book1','book2','warehouse'].includes(value))active=value},shelf,warehousePage,select,warehouse,getPost:id=>posts().find(p=>p.id===id),refresh,parseTags,previewMarkup};
})();