/* História do personagem: leitura em formato de livro e um espaço próprio para escrever. */
(function(global){
 'use strict';
 const api=global.ARQUIVO_INTERNAL;
 if(!api)return;
 const E=api.esc;
 const uid=()=>global.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
 const find=id=>api.db.sheets.find(s=>s.id===id)||null;
 const LIMIT=120000;
 const PROFILE=[['aparencia','Como é visto','Aparência, jeito de se vestir, a marca que as pessoas lembram.'],
  ['jeito','Como age','Temperamento, manias, o modo de falar.'],
  ['quer','O que busca','O objetivo que faz o personagem levantar.'],
  ['teme','O que teme','Aquilo que ele evita encarar.'],
  ['limite','O que nunca faria','A linha que não cruza, ou que jura não cruzar.']];
 /* [chave, título, rótulo do botão de adicionar, explicação, campos] */
 const LISTS=[
  ['capitulos','Capítulos','Novo capítulo','A história contada do seu jeito, em partes.',[['titulo','Título do capítulo',80],['texto','Texto',20000,14]]],
  ['marcos','Linha da vida','Novo marco','Os acontecimentos em ordem. Marque os que mudaram tudo.',[['quando','Quando',40],['titulo','O que aconteceu',80],['texto','Detalhes',1500,3],['virada','Mudou tudo','check']]],
  ['pessoas','Pessoas','Nova pessoa','Quem importa, quem deve algo e quem cobra.',[['nome','Nome',60],['laco','O que é para você',80],['texto','O que há entre vocês',2000,4]]],
  ['fios','Fios soltos','Novo fio','Perguntas sem resposta, dívidas e promessas. Bom material para o mestre puxar.',[['titulo','O que está em aberto',100],['texto','Detalhes',1500,3],['fechado','Já foi resolvido','check']]],
  ['diario','Diário','Nova entrada','O que o personagem viveu em cada sessão.',[['data','Sessão ou data',40],['titulo','Título',80],['texto','O que ficou dessa sessão',6000,8]]]];
 const STARTS=['Antes de tudo','O dia em que tudo mudou','O que ficou para trás','Agora'];

 const str=(v,max)=>String(v??'').slice(0,max);
 function read(s){
  const h=s?.abilityRuntime?.historia||{};
  const out={epigrafe:str(h.epigrafe,300),perfil:{},atualizado:Number(h.atualizado)||0};
  for(const [k] of PROFILE)out.perfil[k]=str(h.perfil?.[k],2000);
  for(const [key,,,,fields] of LISTS)out[key]=(Array.isArray(h[key])?h[key]:[]).map(item=>{
   const next={id:str(item?.id,60)||uid()};
   for(const [f,,max] of fields)next[f]=max==='check'?!!item?.[f]:str(item?.[f],max);
   return next;
  });
  return out;
 }
 const itemFilled=item=>Object.entries(item).some(([k,v])=>k!=='id'&&v);
 const filled=h=>!!(h.epigrafe.trim()||Object.values(h.perfil).some(v=>v.trim())||LISTS.some(([k])=>h[k].some(itemFilled)));

 /* Texto simples com **negrito**, *itálico* e linhas iniciadas por > como fala ou citação. */
 const inline=v=>E(v).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
 const prose=v=>String(v||'').trim().split(/\n{2,}/).filter(Boolean).map(block=>{
  const lines=block.split('\n');
  return lines.every(l=>/^\s*>/.test(l))?'<blockquote>'+lines.map(l=>inline(l.replace(/^\s*>\s?/,''))).join('<br>')+'</blockquote>':'<p>'+lines.map(inline).join('<br>')+'</p>';
 }).join('');

 function book(s,h){
  const parts=[];
  const section=(id,title,body)=>parts.push([id,title,'<section class="ae-story-part" data-part="'+id+'"><h3>'+title+'</h3>'+body+'</section>']);
  const profile=PROFILE.filter(([k])=>h.perfil[k].trim());
  if(profile.length)section('perfil','Quem é','<dl>'+profile.map(([k,name])=>'<div><dt>'+name+'</dt><dd>'+prose(h.perfil[k])+'</dd></div>').join('')+'</dl>');
  const chapters=h.capitulos.filter(itemFilled);
  if(chapters.length)section('capitulos','Capítulos',chapters.map(c=>'<article class="ae-story-chapter"><h4>'+E(c.titulo||'Sem título')+'</h4>'+prose(c.texto)+'</article>').join(''));
  const marks=h.marcos.filter(itemFilled);
  if(marks.length)section('marcos','Linha da vida','<ol class="ae-story-line">'+marks.map(m=>'<li'+(m.virada?' class="is-turn"':'')+'>'+(m.quando?'<span>'+E(m.quando)+'</span>':'')+'<h4>'+E(m.titulo||'Sem título')+'</h4>'+prose(m.texto)+'</li>').join('')+'</ol>');
  const people=h.pessoas.filter(itemFilled);
  if(people.length)section('pessoas','Pessoas','<ul class="ae-story-people">'+people.map(p=>'<li><h4>'+E(p.nome||'Sem nome')+'</h4>'+(p.laco?'<span>'+E(p.laco)+'</span>':'')+prose(p.texto)+'</li>').join('')+'</ul>');
  const threads=h.fios.filter(itemFilled);
  if(threads.length)section('fios','Fios soltos','<ul class="ae-story-threads">'+[...threads].sort((a,b)=>a.fechado-b.fechado).map(f=>'<li'+(f.fechado?' class="is-closed"':'')+'><h4>'+E(f.titulo||'Sem título')+'</h4><span>'+(f.fechado?'Resolvido':'Em aberto')+'</span>'+prose(f.texto)+'</li>').join('')+'</ul>');
  const diary=h.diario.filter(itemFilled);
  if(diary.length)section('diario','Diário',[...diary].reverse().map(d=>'<article class="ae-story-entry">'+(d.data?'<span>'+E(d.data)+'</span>':'')+'<h4>'+E(d.titulo||'Sem título')+'</h4>'+prose(d.texto)+'</article>').join(''));
  return (h.epigrafe.trim()?'<p class="ae-story-epigraph">'+inline(h.epigrafe.trim())+'</p>':'')+
   (parts.length>1?'<nav class="ae-story-index" aria-label="Partes da história">'+parts.map(([id,title])=>'<button type="button" data-story="jump" data-arg="'+id+'">'+title+'</button>').join('')+'</nav>':'')+
   parts.map(p=>p[2]).join('');
 }
 function render(s,ctx){
  const h=read(s),has=filled(h);
  const head='<div class="ae-story-head"><h2>A história de '+E(s.name)+'</h2><div>'+
   (ctx.canEdit?'<button type="button" class="is-main" data-story="write">Escrever</button>':'')+
   (has?'<button type="button" data-story="full">Ler em tela cheia</button><button type="button" data-story="download">Baixar texto</button>':'')+'</div></div>';
  if(!has)return '<section class="ae-story">'+head+'<div class="ae-story-empty"><p>Ainda não há nada escrito.</p>'+
   (ctx.canEdit?'<p>Comece por onde for mais fácil: uma frase que resume o personagem, o dia em que tudo mudou ou alguém de quem ele não se esquece.</p><div><button type="button" data-story="write" data-arg="abertura">Uma frase e quem ele é</button><button type="button" data-story="write" data-arg="marcos">A linha da vida</button><button type="button" data-story="write" data-arg="pessoas">As pessoas</button></div>':'')+'</div></section>';
  return '<section class="ae-story">'+head+'<div class="ae-story-book">'+book(s,h)+'</div></section>';
 }

 /* ---------- Janela de leitura e escrita ---------- */
 let host=null,back=null,draft=null,sheetId=null,part='abertura',timer=null,dirty=false,status='';
 const backupKey=id=>'ae_historia_rascunho:'+id;
 const backup={
  get(id){try{return JSON.parse(global.localStorage.getItem(backupKey(id))||'null')}catch(e){return null}},
  set(id,v){try{global.localStorage.setItem(backupKey(id),JSON.stringify(v))}catch(e){}},
  drop(id){try{global.localStorage.removeItem(backupKey(id))}catch(e){}}
 };
 function mount(cls){
  if(!host){back=document.activeElement;host=document.createElement('div');document.body.appendChild(host);document.body.classList.add('ae-assist-open')}
  host.className='ae-study '+cls;
 }
 async function close(){
  const writing=!!draft;
  if(writing&&dirty)await flush();
  if(writing&&dirty&&!global.confirm('A última alteração não foi salva no servidor. Fechar mesmo assim? Uma cópia fica guardada neste aparelho.'))return;
  host?.remove();host=null;draft=null;document.body.classList.remove('ae-assist-open');back=null;
  if(writing){const y=global.scrollY;api.render();global.scrollTo?.(0,y)}
 }
 function reader(){
  const s=find(api.currentSheet);if(!s)return;
  draft=null;mount('is-reading');
  host.innerHTML='<div class="ae-study-bar"><strong>'+E(s.name)+'</strong><button type="button" data-story="close">Fechar</button></div><div class="ae-study-scroll" role="dialog" aria-modal="true" aria-label="História de '+E(s.name)+'" tabindex="-1"><div class="ae-story-book">'+book(s,read(s))+'</div></div>';
  host.querySelector('.ae-study-scroll').focus();
 }
 function write(start){
  const s=find(api.currentSheet);
  if(!s||!api.canEditSheet(s.id)){api.toast('Somente leitura','Esta ficha não está ligada à sua chave.',true);return}
  sheetId=s.id;draft=read(s);part=start||part||'abertura';dirty=false;status='';
  const saved=backup.get(s.id);
  const newer=saved&&saved.data&&Number(saved.time)>draft.atualizado&&JSON.stringify(read({abilityRuntime:{historia:saved.data}}))!==JSON.stringify(draft);
  mount('is-writing');paint();
  if(newer){
   const note=document.createElement('div');note.className='ae-study-restore';
   note.innerHTML='<span>Há um rascunho neste aparelho que não chegou a ser salvo.</span><button type="button" data-story="restore">Recuperar</button><button type="button" data-story="discard">Descartar</button>';
   host.querySelector('.ae-study-scroll').prepend(note);
  }
 }
 const field=(path,label,value,max,rows,hint)=>'<label class="ae-study-field"><span>'+E(label)+'</span>'+(hint?'<small>'+E(hint)+'</small>':'')+
  (rows?'<textarea data-path="'+path+'" rows="'+rows+'" maxlength="'+max+'">'+E(value)+'</textarea>':'<input data-path="'+path+'" maxlength="'+max+'" value="'+E(value)+'">')+'</label>';
 function words(){
  const all=[draft.epigrafe,...Object.values(draft.perfil),...LISTS.flatMap(([k])=>draft[k].flatMap(i=>Object.entries(i).filter(([f,v])=>f!=='id'&&typeof v==='string').map(x=>x[1])))];
  return (all.join(' ').match(/\S+/g)||[]).length;
 }
 function paint(){
  const s=find(sheetId);
  const tabs=[['abertura','Abertura'],...LISTS.map(([k,t])=>[k,t])];
  let body;
  if(part==='abertura'){
   body='<h3>Abertura</h3>'+field('epigrafe','Uma frase que resume o personagem',draft.epigrafe,300,2,'Pode ser algo que ele diz, ou que dizem sobre ele.')+
    PROFILE.map(([k,name,hint])=>field('perfil.'+k,name,draft.perfil[k],2000,3,hint)).join('');
  }else{
   const [key,title,add,hint,fields]=LISTS.find(l=>l[0]===part);
   body='<h3>'+title+'</h3><p class="ae-study-hint">'+hint+'</p>'+
    draft[key].map((item,i)=>'<article class="ae-study-item">'+fields.map(([f,label,max,rows])=>max==='check'?
      '<label class="ae-study-check"><input type="checkbox" data-path="'+key+'.'+i+'.'+f+'"'+(item[f]?' checked':'')+'> '+label+'</label>':
      field(key+'.'+i+'.'+f,label,item[f],max,rows)).join('')+
     '<div class="ae-study-item-tools"><button type="button" data-story="up" data-index="'+i+'"'+(i?'':' disabled')+'>Subir</button><button type="button" data-story="down" data-index="'+i+'"'+(i<draft[key].length-1?'':' disabled')+'>Descer</button><button type="button" data-story="remove" data-index="'+i+'">Apagar</button></div></article>').join('')+
    (key==='capitulos'&&!draft[key].length?'<p class="ae-study-hint">Sugestões para começar:</p><div class="ae-study-starts">'+STARTS.map(t=>'<button type="button" data-story="add" data-arg="'+t+'">'+t+'</button>').join('')+'</div>':'')+
    '<button type="button" class="ae-study-add" data-story="add">'+add+'</button>';
  }
  host.innerHTML='<div class="ae-study-bar"><strong>'+E(s?.name||'História')+'</strong><span class="ae-study-status" role="status">'+E(status)+'</span><span class="ae-study-count">'+words()+' palavras</span><button type="button" data-story="close">Concluir</button></div>'+
   '<nav class="ae-study-tabs" aria-label="Partes da história">'+tabs.map(([k,t])=>'<button type="button" data-story="part" data-arg="'+k+'" aria-pressed="'+(k===part)+'">'+t+'</button>').join('')+'</nav>'+
   '<div class="ae-study-scroll" role="dialog" aria-modal="true" aria-label="Escrever a história"><div class="ae-study-page">'+body+
   '<p class="ae-study-hint">Salva sozinho. Para destacar: **negrito**, *itálico*, e comece a linha com &gt; para uma fala. Quem pode abrir a ficha, incluindo o mestre, lê o que está aqui.</p></div></div>';
  host.querySelectorAll('textarea').forEach(grow);
 }
 function grow(node){node.style.height='auto';node.style.height=node.scrollHeight+2+'px'}
 function setStatus(t){status=t;const n=host?.querySelector('.ae-study-status');if(n)n.textContent=t}
 function changed(){
  dirty=true;setStatus('Escrevendo…');
  draft.atualizado=Date.now();backup.set(sheetId,{time:draft.atualizado,data:draft});
  clearTimeout(timer);timer=setTimeout(flush,api.master()?5000:2000);
 }
 async function flush(){
  clearTimeout(timer);
  if(!draft||!dirty)return;
  const s=find(sheetId);if(!s)return;
  if(JSON.stringify(draft).length>LIMIT){setStatus('Texto grande demais para salvar. Encurte um pouco.');return}
  const stamp=draft.atualizado;
  s.abilityRuntime??={};s.abilityRuntime.historia=JSON.parse(JSON.stringify(draft));
  setStatus('Salvando…');
  if(api.save()===false){setStatus('Não foi salvo');return}
  const sync=global.ARQUIVO_SYNC;
  try{await sync?.state?.pending}catch(e){}
  if(sync?.state?.enabled&&sync.state.lastPushError){setStatus('Não salvou no servidor. A cópia está neste aparelho.');return}
  if(draft&&draft.atualizado===stamp){dirty=false;backup.drop(sheetId);setStatus('Salvo')}
 }
 function download(){
  const s=find(api.currentSheet);if(!s)return;
  const h=read(s),out=['# '+s.name];
  if(h.epigrafe.trim())out.push('> '+h.epigrafe.trim());
  const profile=PROFILE.filter(([k])=>h.perfil[k].trim());
  if(profile.length)out.push('## Quem é',...profile.map(([k,n])=>'### '+n+'\n\n'+h.perfil[k]));
  for(const [key,title] of LISTS){
   const items=h[key].filter(itemFilled);if(!items.length)continue;
   out.push('## '+title,...items.map(i=>'### '+[i.quando||i.data,i.titulo||i.nome].filter(Boolean).join(' · ')+(i.laco?'\n\n'+i.laco:'')+(i.texto?'\n\n'+i.texto:'')+(i.fechado?'\n\n(Resolvido)':'')));
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([out.join('\n\n')+'\n'],{type:'text/markdown;charset=utf-8'}));
  link.download='historia-'+(s.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]+/g,'-').toLowerCase()||'personagem')+'.md';
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }

 document.addEventListener('click',ev=>{
  const b=ev.target.closest?.('[data-story]');if(!b)return;
  ev.preventDefault();ev.stopPropagation();
  const what=b.dataset.story,arg=b.dataset.arg,index=Number(b.dataset.index);
  if(what==='write')write(arg);
  else if(what==='full')reader();
  else if(what==='download')download();
  else if(what==='jump')b.closest('.ae-story-book').querySelector('[data-part="'+arg+'"]')?.scrollIntoView({block:'start'});
  else if(what==='close')close();
  else if(!draft)return;
  else if(what==='part'){part=arg;paint()}
  else if(what==='restore'){const saved=backup.get(sheetId);draft=read({abilityRuntime:{historia:saved.data}});paint();changed()}
  else if(what==='discard'){backup.drop(sheetId);b.parentElement.remove()}
  else{
   const list=draft[part],y=host.querySelector('.ae-study-scroll').scrollTop;
   if(what==='add'){
    if(list.length>=60){api.toast('Limite','São até 60 entradas em cada parte.',true);return}
    const fields=LISTS.find(l=>l[0]===part)[4],item={id:uid()};
    for(const [f,,max] of fields)item[f]=max==='check'?false:'';
    if(arg)item.titulo=arg;
    list.push(item);paint();changed();
    const last=host.querySelector('.ae-study-item:last-of-type');
    last?.scrollIntoView({block:'nearest'});last?.querySelector('input,textarea')?.focus({preventScroll:true});
    return;
   }
   if(what==='remove'){
    if(itemFilled(list[index])&&!b.dataset.sure){b.dataset.sure='1';b.textContent='Toque de novo para apagar';return}
    list.splice(index,1);
   }else{const to=index+(what==='up'?-1:1);[list[index],list[to]]=[list[to],list[index]]}
   paint();host.querySelector('.ae-study-scroll').scrollTop=y;changed();
  }
 },true);
 document.addEventListener('input',ev=>{
  const path=ev.target?.dataset?.path;if(!draft||!path||!host?.contains(ev.target))return;
  const keys=path.split('.');let node=draft;
  for(const k of keys.slice(0,-1))node=node[k];
  node[keys.at(-1)]=ev.target.type==='checkbox'?ev.target.checked:ev.target.value;
  if(ev.target.tagName==='TEXTAREA')grow(ev.target);
  const count=host.querySelector('.ae-study-count');if(count)count.textContent=words()+' palavras';
  changed();
 });
 document.addEventListener('keydown',ev=>{if(host&&ev.key==='Escape'){ev.stopPropagation();close()}},true);
 global.addEventListener('beforeunload',ev=>{if(draft&&dirty){ev.preventDefault();ev.returnValue=''}});

 global.ARQUIVO_FICHA_HISTORIA=Object.freeze({render,read});
})(window);
