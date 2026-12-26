/* Conteúdo próprio da ficha: condições, efeitos e contadores criados pela mesa. */
(function(global){
 'use strict';
 const api=global.ARQUIVO_INTERNAL,engine=global.ARQUIVO_CBB_ENGINE;
 if(!api||!engine)return;
 const E=api.esc;
 const low=v=>String(v||'').trim().toLocaleLowerCase('pt-BR');
 const num=v=>Number.isFinite(Number(v))?Number(v):0;
 const int=(v,min,max)=>Math.max(min,Math.min(max,Math.floor(num(v))));
 const txt=(v,max)=>String(v??'').slice(0,max);
 const uid=()=>global.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
 const find=()=>api.db.sheets.find(s=>s.id===api.currentSheet)||null;
 const skills=Object.values(engine.GROUPS).flat();
 const TARGETS=[['todas','Todos os testes'],['Corpo','Perícias de Corpo'],['Mente','Perícias de Mente'],['Espírito','Perícias de Espírito'],['ataque','Ataques'],['defesa','Defesas'],...skills.map(n=>[n,n])];
 const ENDS={manual:'até eu remover',breve:'até um Descanso Breve',completo:'até um Descanso Completo'};
 const RETURNS={nunca:'Não volta sozinho',breve:'No Descanso Breve ou Completo',completo:'Só no Descanso Completo'};
 const RESERVED=['derrubado','agarrado','imobilizado','atordoado','exausto','fragilizado','pressionado','ofuscado','cego','insensível','desorientado','iludido','amedrontado','confuso','provocado','silenciado','suprimido','dominado'];

 function cleanEffect(raw){
  const nome=txt(raw?.nome,60).trim();if(!nome)return null;
  return {id:txt(raw.id,60)||uid(),nome,texto:txt(raw.texto,600),fonte:txt(raw.fonte,60),vinculo:txt(raw.vinculo,120),
   fim:Object.hasOwn(ENDS,raw.fim)?raw.fim:'manual',prot:int(raw.prot,0,99),
   mods:(Array.isArray(raw.mods)?raw.mods:[]).filter(m=>TARGETS.some(t=>t[0]===m?.alvo)&&int(m.passos,-3,3)).slice(0,4).map(m=>({alvo:m.alvo,passos:int(m.passos,-3,3)}))};
 }
 function cleanCounter(raw){
  const nome=txt(raw?.nome,60).trim();if(!nome)return null;
  const max=int(raw.max,1,999);
  return {id:txt(raw.id,60)||uid(),nome,texto:txt(raw.texto,300),fonte:txt(raw.fonte,60),vinculo:txt(raw.vinculo,120),
   max,valor:int(raw.valor??max,0,max),volta:Object.hasOwn(RETURNS,raw.volta)?raw.volta:'nunca',inicio:raw.inicio==='zero'?'zero':'cheio'};
 }
 /* Leitura sem alterar a ficha. */
 function data(s){
  const p=s?.abilityRuntime?.proprio||{};
  return {efeitos:Array.isArray(p.efeitos)?p.efeitos:[],contadores:Array.isArray(p.contadores)?p.contadores:[]};
 }
 function store(s){
  s.abilityRuntime??={};
  const d=data(s);s.abilityRuntime.proprio={...s.abilityRuntime.proprio,efeitos:d.efeitos,contadores:d.contadores};
  return s.abilityRuntime.proprio;
 }
 const active=(s,name)=>(s?.conditions||[]).some(c=>low(c)===low(name));
 const effect=(s,name)=>data(s).efeitos.find(e=>low(e.nome)===low(name))||null;
 const targetText=v=>skills.includes(v)?v:(TARGETS.find(t=>t[0]===v)?.[1]||v).replace(/^./,c=>c.toLocaleLowerCase('pt-BR'));
 function modsLabel(e){
  const parts=e.mods.map(m=>(m.passos>0?'+':'−')+Math.abs(m.passos)+' passo'+(Math.abs(m.passos)>1?'s':'')+' em '+targetText(m.alvo));
  if(e.prot)parts.push('Proteção '+e.prot);
  return parts.join(' · ');
 }
 const describe=e=>[modsLabel(e),e.texto].filter(Boolean).join('. ')||'Sem efeito escrito.';
 function modifiers(s,group,skill,context){
  const out=[];
  for(const e of data(s).efeitos){
   if(!active(s,e.nome))continue;
   const steps=e.mods.filter(m=>m.alvo==='todas'||m.alvo===group||m.alvo===skill||m.alvo===context).reduce((n,m)=>n+m.passos,0);
   if(steps)out.push({name:e.nome,steps});
  }
  return out;
 }
 const protection=s=>data(s).efeitos.filter(e=>active(s,e.nome)).reduce((n,e)=>Math.max(n,num(e.prot)),0);
 /* Descanso: recarrega contadores e informa quais efeitos acabam. */
 function rest(s,kind){
  if(!data(s).efeitos.length&&!data(s).contadores.length)return;
  for(const c of store(s).contadores){
   if(c.volta==='breve'||(c.volta==='completo'&&kind==='completo'))c.valor=c.inicio==='zero'?0:c.max;
  }
  s.conditions=(s.conditions||[]).filter(name=>{const e=effect(s,name);return !e||!(e.fim==='breve'||(e.fim==='completo'&&kind==='completo'))});
 }
 const keepOnRest=(s,name)=>effect(s,name)?.fim==='manual';

 function commit(s){
  if(api.save()===false)return false;
  if(s.abilityRuntime?.proprio)global.ARQUIVO_FICHA_SYNC?.send(s.id,'proprio',{...s.abilityRuntime.proprio,atualizado:0}).then(r=>{
   if(r.reason==='missing'||r.reason==='error')api.toast('Só neste aparelho',global.ARQUIVO_FICHA_SYNC.notice(s.id)||r.message,true);
  });
  const y=global.scrollY;api.render();global.scrollTo?.(0,y);
  return true;
 }
 function mine(){
  const s=find();
  if(!s||!api.canEditSheet(s.id)){api.toast('Somente leitura','Esta ficha não está ligada à sua chave.',true);return null}
  return s;
 }

 /* ---------- Na ficha ---------- */
 function panel(s,ctx){
  const list=data(s).contadores;
  if(!list.length&&!ctx.canEdit)return '';
  return '<section class="ae-own" aria-labelledby="aeOwnTitle"><h2 id="aeOwnTitle">Contadores e efeitos próprios</h2>'+
   (s.automationEnabled===false&&data(s).efeitos.length?'<p class="ae-muted">No modo manual os passos dos efeitos não entram nas rolagens: some você mesmo.</p>':'')+
   (list.length?'<ul class="ae-own-counters">'+list.map(c=>counter(c,ctx)).join('')+'</ul>':
    '<p class="ae-muted">Sua classe ou habilidade criou algo que a ficha não conhece? Crie aqui: uma marca, um estado, uma carga, um bônus.</p>')+
   (ctx.canEdit?'<div class="ae-own-actions"><button type="button" data-own="new-effect">Criar condição ou efeito</button><button type="button" data-own="new-counter">Criar contador</button><button type="button" data-own="manage">Ver e compartilhar</button></div>':'')+
   '</section>';
 }
 function counter(c,ctx){
  const pips=c.max<=12?'<span class="ae-own-pips" aria-hidden="true">'+Array.from({length:c.max},(_,i)=>'<i'+(i<c.valor?' class="is-on"':'')+'></i>').join('')+'</span>':'';
  return '<li><div><strong>'+E(c.nome)+'</strong>'+(c.fonte?'<small>'+E(c.fonte)+'</small>':'')+(c.texto?'<p>'+E(c.texto)+'</p>':'')+pips+'</div>'+
   '<div class="ae-own-step">'+(ctx.canEdit?'<button type="button" data-own="step" data-id="'+E(c.id)+'" data-by="-1" aria-label="Diminuir '+E(c.nome)+'"'+(c.valor<=0?' disabled':'')+'>−</button>':'')+
   '<output>'+c.valor+'<small>/'+c.max+'</small></output>'+
   (ctx.canEdit?'<button type="button" data-own="step" data-id="'+E(c.id)+'" data-by="1" aria-label="Aumentar '+E(c.nome)+'"'+(c.valor>=c.max?' disabled':'')+'>+</button>':'')+'</div></li>';
 }
 function pickGroup(s){
  const list=data(s).efeitos;
  return list.length?'<div><h3>Criadas nesta ficha</h3>'+list.map(e=>'<button type="button" data-assist="cond" data-arg="'+E(e.nome)+'" aria-pressed="'+active(s,e.nome)+'" title="'+E(describe(e))+'">'+E(e.nome)+'</button>').join('')+'</div>':'';
 }
 /* Botões dentro do cartão da habilidade ligada ao efeito ou contador. */
 function cardExtras(s,ab,ctx){
  const d=data(s),name=low(ab?.name);
  const effects=d.efeitos.filter(e=>low(e.vinculo)===name),counters=d.contadores.filter(c=>low(c.vinculo)===name);
  if(!effects.length&&!counters.length)return '';
  return '<div class="ae-own-card">'+effects.map(e=>'<button type="button" data-own="toggle" data-id="'+E(e.id)+'" aria-pressed="'+active(s,e.nome)+'"'+(ctx.canEdit?'':' disabled')+' title="'+E(describe(e))+'">'+(active(s,e.nome)?'Encerrar ':'Aplicar ')+E(e.nome)+'</button>').join('')+
   counters.map(c=>'<span class="ae-own-chip"><span>'+E(c.nome)+'</span>'+(ctx.canEdit?'<button type="button" data-own="step" data-id="'+E(c.id)+'" data-by="-1" aria-label="Diminuir '+E(c.nome)+'">−</button>':'')+'<output>'+c.valor+'/'+c.max+'</output>'+(ctx.canEdit?'<button type="button" data-own="step" data-id="'+E(c.id)+'" data-by="1" aria-label="Aumentar '+E(c.nome)+'">+</button>':'')+'</span>').join('')+'</div>';
 }

 /* ---------- Janelas ---------- */
 let host=null,back=null,sheetId=null;
 function close(){host?.remove();host=null;document.body.classList.remove('ae-assist-open');back?.focus?.();back=null}
 function open(title,body){
  if(!host){back=document.activeElement;host=document.createElement('div');host.className='ae-assist';document.body.appendChild(host);document.body.classList.add('ae-assist-open')}
  host.innerHTML='<div class="ae-assist-box" role="dialog" aria-modal="true" aria-label="'+E(title)+'"><header><h2>'+E(title)+'</h2><button type="button" data-own="close" aria-label="Fechar">✕</button></header><div class="ae-assist-body">'+body+'</div></div>';
  host.querySelector('input,textarea,select')?.focus({preventScroll:true});
 }
 const q=sel=>host?.querySelector(sel);
 const options=(list,sel)=>list.map(([v,t])=>'<option value="'+E(v)+'"'+(String(v)===String(sel)?' selected':'')+'>'+E(t)+'</option>').join('');
 const linkOptions=(s,sel)=>{
  const names=[...new Set((s.abilities||[]).map(a=>String(a?.name||'').trim()).filter(Boolean))];
  if(sel&&!names.includes(sel))names.push(sel);
  return options([['','Nenhuma'],...names.map(n=>[n,n])],sel);
 };
 const modRow=m=>'<div class="ae-own-mod"><label>Afeta<select data-mod="alvo">'+options(TARGETS,m?.alvo||'todas')+'</select></label><label>Passos<select data-mod="passos">'+options([[-3,'−3'],[-2,'−2'],[-1,'−1'],[0,'nada'],[1,'+1'],[2,'+2'],[3,'+3']],m?.passos??0)+'</select></label></div>';
 function editEffect(id,preset){
  const s=mine();if(!s)return;sheetId=s.id;
  const e=data(s).efeitos.find(x=>x.id===id)||{nome:preset||'',mods:[],fim:'manual'};
  open(id?'Editar efeito':'Nova condição ou efeito',
   '<label>Nome<input id="ownName" maxlength="60" value="'+E(e.nome)+'" placeholder="Ex.: Marcado pela Lâmina"></label>'+
   '<label>O que acontece<textarea id="ownText" maxlength="600" rows="4" placeholder="Escreva a regra como o mestre explicou.">'+E(e.texto||'')+'</textarea></label>'+
   '<fieldset><legend>Efeito automático nos testes (opcional)</legend>'+modRow(e.mods[0])+modRow(e.mods[1])+
   '<label>Proteção concedida<input type="number" id="ownProt" min="0" max="99" value="'+num(e.prot)+'"></label></fieldset>'+
   '<div class="ae-assist-row"><label>Dura<select id="ownEnd">'+options(Object.entries(ENDS),e.fim)+'</select></label>'+
   '<label>Vem de (classe, item, inimigo)<input id="ownSource" maxlength="60" value="'+E(e.fonte||'')+'"></label></div>'+
   '<label>Botão no cartão da habilidade<select id="ownLink">'+linkOptions(s,e.vinculo)+'</select></label>'+
   (id?'':'<label class="ae-assist-check"><input type="checkbox" id="ownNow"'+(preset?' checked':'')+'> Já estou sob este efeito</label>')+
   '<button type="button" class="ae-assist-main" data-own="save-effect" data-id="'+E(id||'')+'">Salvar</button>'+
   (id?'<button type="button" data-own="delete" data-kind="efeitos" data-id="'+E(id)+'">Apagar este efeito</button>':''));
 }
 function saveEffect(id){
  const s=mine();if(!s||s.id!==sheetId)return;
  const mods=[...host.querySelectorAll('.ae-own-mod')].map(row=>({alvo:row.querySelector('[data-mod=alvo]').value,passos:num(row.querySelector('[data-mod=passos]').value)}));
  const next=cleanEffect({id,nome:q('#ownName').value,texto:q('#ownText').value,mods,prot:q('#ownProt').value,fim:q('#ownEnd').value,fonte:q('#ownSource').value,vinculo:q('#ownLink').value});
  if(!next){api.toast('Falta o nome','Dê um nome ao efeito.',true);return}
  if(RESERVED.includes(low(next.nome))){api.toast('Nome já usado','Essa condição já existe nos livros. Escolha outro nome.',true);return}
  const d=store(s),other=d.efeitos.find(x=>x.id!==next.id&&low(x.nome)===low(next.nome));
  if(other){api.toast('Nome repetido','Já existe um efeito seu com esse nome.',true);return}
  const i=d.efeitos.findIndex(x=>x.id===next.id);
  if(i<0&&d.efeitos.length>=40){api.toast('Limite','São até 40 efeitos por ficha.',true);return}
  if(i>=0){
   const old=d.efeitos[i].nome;s.conditions=(s.conditions||[]).map(c=>low(c)===low(old)?next.nome:c);d.efeitos[i]=next;
  }else{
   d.efeitos.push(next);
   if(q('#ownNow')?.checked&&!active(s,next.nome))s.conditions=[...(s.conditions||[]),next.nome];
  }
  close();commit(s);
 }
 function editCounter(id){
  const s=mine();if(!s)return;sheetId=s.id;
  const c=data(s).contadores.find(x=>x.id===id)||{nome:'',max:3,valor:3,volta:'completo',inicio:'cheio'};
  open(id?'Editar contador':'Novo contador',
   '<label>Nome<input id="ownName" maxlength="60" value="'+E(c.nome)+'" placeholder="Ex.: Cargas de Fúria"></label>'+
   '<label>Para que serve<textarea id="ownText" maxlength="300" rows="3">'+E(c.texto||'')+'</textarea></label>'+
   '<div class="ae-assist-row"><label>Máximo<input type="number" id="ownMax" min="1" max="999" value="'+c.max+'"></label><label>Valor atual<input type="number" id="ownValue" min="0" max="999" value="'+c.valor+'"></label></div>'+
   '<div class="ae-assist-row"><label>Volta sozinho<select id="ownReturn">'+options(Object.entries(RETURNS),c.volta)+'</select></label><label>Quando volta, fica<select id="ownStart">'+options([['cheio','Cheio'],['zero','Zerado']],c.inicio)+'</select></label></div>'+
   '<div class="ae-assist-row"><label>Vem de<input id="ownSource" maxlength="60" value="'+E(c.fonte||'')+'"></label><label>Mostrar no cartão da habilidade<select id="ownLink">'+linkOptions(s,c.vinculo)+'</select></label></div>'+
   '<button type="button" class="ae-assist-main" data-own="save-counter" data-id="'+E(id||'')+'">Salvar</button>'+
   (id?'<button type="button" data-own="delete" data-kind="contadores" data-id="'+E(id)+'">Apagar este contador</button>':''));
 }
 function saveCounter(id){
  const s=mine();if(!s||s.id!==sheetId)return;
  const next=cleanCounter({id,nome:q('#ownName').value,texto:q('#ownText').value,max:q('#ownMax').value,valor:q('#ownValue').value,volta:q('#ownReturn').value,inicio:q('#ownStart').value,fonte:q('#ownSource').value,vinculo:q('#ownLink').value});
  if(!next){api.toast('Falta o nome','Dê um nome ao contador.',true);return}
  const d=store(s),i=d.contadores.findIndex(x=>x.id===next.id);
  if(i<0&&d.contadores.length>=40){api.toast('Limite','São até 40 contadores por ficha.',true);return}
  if(i>=0)d.contadores[i]=next;else d.contadores.push(next);
  close();commit(s);
 }
 function manage(){
  const s=mine();if(!s)return;sheetId=s.id;
  const d=data(s);
  const rows=(list,kind,info)=>list.map(x=>'<li><div><strong>'+E(x.nome)+'</strong><span>'+E(info(x))+'</span></div><button type="button" data-own="edit-'+kind+'" data-id="'+E(x.id)+'">Editar</button></li>').join('');
  open('Criados nesta ficha',
   (d.efeitos.length||d.contadores.length?'<ul class="ae-own-list">'+rows(d.efeitos,'effect',describe)+rows(d.contadores,'counter',c=>'Contador de 0 a '+c.max+'. '+RETURNS[c.volta])+'</ul>':'<p>Nada criado ainda.</p>')+
   '<h3>Compartilhar entre fichas</h3><p>Copie o código e mande para o mestre ou outro jogador. Quem receber cola abaixo e importa.</p>'+
   '<button type="button" data-own="copy"'+(d.efeitos.length||d.contadores.length?'':' disabled')+'>Copiar código</button>'+
   '<label>Código recebido<textarea id="ownImport" rows="4"></textarea></label><button type="button" class="ae-assist-main" data-own="import">Importar</button>');
 }
 async function copyCode(){
  const s=mine();if(!s)return;
  const d=data(s),code=JSON.stringify({tipo:'cbb-proprio',efeitos:d.efeitos,contadores:d.contadores.map(c=>({...c,valor:c.inicio==='zero'?0:c.max}))});
  try{await global.navigator.clipboard.writeText(code);api.toast('Código copiado','Cole onde quiser enviar.')}
  catch(e){const box=q('#ownImport');box.value=code;box.select();api.toast('Copie manualmente','O código está selecionado na caixa.',true)}
 }
 function importCode(){
  const s=mine();if(!s||s.id!==sheetId)return;
  let raw;try{raw=JSON.parse(q('#ownImport').value.trim())}catch(e){raw=null}
  if(raw?.tipo!=='cbb-proprio'){api.toast('Código não reconhecido','Cole o código inteiro, do começo ao fim.',true);return}
  const d=store(s);let added=0,skipped=0;
  for(const [list,clean] of [['efeitos',cleanEffect],['contadores',cleanCounter]]){
   for(const item of (Array.isArray(raw[list])?raw[list]:[]).slice(0,40)){
    const next=clean(item);
    if(!next||d[list].length>=40||d[list].some(x=>low(x.nome)===low(next.nome))||(list==='efeitos'&&RESERVED.includes(low(next.nome)))){skipped++;continue}
    next.id=uid();d[list].push(next);added++;
   }
  }
  close();commit(s);
  api.toast('Importação concluída',added+' adicionado(s)'+(skipped?', '+skipped+' já existia(m) ou não coube(ram).':'.'));
 }

 document.addEventListener('click',ev=>{
  const b=ev.target.closest?.('[data-own]');
  if(!b){if(host&&ev.target===host)close();return}
  ev.preventDefault();ev.stopPropagation();
  const what=b.dataset.own,id=b.dataset.id;
  if(what==='close')close();
  else if(what==='new-effect')editEffect('',b.dataset.name);
  else if(what==='new-counter')editCounter('');
  else if(what==='manage')manage();
  else if(what==='edit-effect')editEffect(id);
  else if(what==='edit-counter')editCounter(id);
  else if(what==='save-effect')saveEffect(id);
  else if(what==='save-counter')saveCounter(id);
  else if(what==='copy')copyCode();
  else if(what==='import')importCode();
  else if(what==='delete'){
   if(!b.dataset.sure){b.dataset.sure='1';b.textContent='Toque de novo para apagar';return}
   const s=mine();if(!s||s.id!==sheetId)return;
   const d=store(s),list=d[b.dataset.kind],item=list.find(x=>x.id===id);
   d[b.dataset.kind]=list.filter(x=>x.id!==id);
   if(item&&b.dataset.kind==='efeitos')s.conditions=(s.conditions||[]).filter(c=>low(c)!==low(item.nome));
   close();commit(s);
  }else if(what==='step'){
   const s=mine();if(!s)return;
   const c=store(s).contadores.find(x=>x.id===id);if(!c)return;
   c.valor=int(c.valor+num(b.dataset.by),0,c.max);commit(s);
  }else if(what==='toggle'){
   const s=mine();if(!s)return;
   const e=data(s).efeitos.find(x=>x.id===id);if(!e)return;
   s.conditions=active(s,e.nome)?s.conditions.filter(c=>low(c)!==low(e.nome)):[...(s.conditions||[]),e.nome];commit(s);
  }
 },true);
 document.addEventListener('keydown',ev=>{if(host&&ev.key==='Escape'){ev.stopPropagation();close()}},true);

 global.ARQUIVO_FICHA_PROPRIO=Object.freeze({data,effect,describe,modifiers,protection,rest,keepOnRest,panel,pickGroup,cardExtras});
})(window);
