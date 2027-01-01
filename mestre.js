/* Mesa do mestre: painel, busca, caderno, combate, ficha de boss e arquivos. */
(function(){
'use strict';
const A=()=>window.ARQUIVO_INTERNAL, SYNC=()=>window.ARQUIVO_SYNC;
const esc=v=>A().esc(String(v??''));
const uid=()=>crypto.randomUUID();
const clone=v=>JSON.parse(JSON.stringify(v));
const DICE=[4,6,8,10,12,20];
const GROUPS={Corpo:['Vigor','Fortitude','Destreza','Atenção','Sigilo','Precisão'],Mente:['Cultura','Determinação','Raciocínio','Tática','Instinto','Lábia'],Espírito:['Presença','Sensibilidade','Integridade','Disciplina','Manipulação','Liberação']};
const BARS=[['vida','Vida'],['estabilidade','Estabilidade'],['alma','Alma']];
const fold=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const online=()=>!!(SYNC()?.state.enabled&&SYNC().state.identity?.kind==='master');
const sheets=()=>A().db.sheets;
const find=id=>sheets().find(s=>s.id===id);
const isMaster=()=>A().master();
const b=(label,act,cls='')=>`<button type="button" class="btn ${cls}" data-mestre="${esc(act)}">${esc(label)}</button>`;
const options=(list,sel)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(sel)?'selected':''}>${esc(n)}</option>`).join('');
const dieOptions=(sel,zero)=>options((zero?[[0,'Ineficiente']]:[]).concat(DICE.map(d=>[d,'d'+d])),sel);
const $=s=>document.querySelector(s);
const toast=(t,m,e)=>A().toast(t,m,e);

/* ---------- Memória privada do mestre ---------- */
const LOCAL='arquivo_mesa_mestre';
const desk={data:{caderno:{pages:[],current:''},combate:{round:1,turn:0,list:[]}},dirty:{},state:'local',loaded:false,timer:null};
try{const saved=JSON.parse(localStorage.getItem(LOCAL)||'null');if(saved){Object.assign(desk.data,saved.data);desk.dirty=saved.dirty||{}}}catch(_){}
const store=()=>{try{localStorage.setItem(LOCAL,JSON.stringify({data:desk.data,dirty:desk.dirty}))}catch(_){toast('Memória cheia','Exporte o caderno: este navegador não tem mais espaço.',true)}};
const missing=e=>/could not find|schema cache|does not exist|PGRST202/i.test(e?.message||'');
function deskStatus(){return{online:'Salvo no servidor, visível só para mestres.',saving:'Salvando...',sql:'Salvo só neste aparelho. Rode ae_mesa_mestre.sql no Supabase para sincronizar.',error:'Salvo só neste aparelho. O servidor não respondeu.',local:'Salvo neste aparelho.'}[desk.state]}
function setState(s){desk.state=s;document.querySelectorAll('[data-desk-status]').forEach(el=>el.textContent=deskStatus())}
async function loadDesk(){
 if(desk.loaded||!online())return;desk.loaded=true;
 try{
  const remote=await SYNC().deskGet();
  for(const key of Object.keys(desk.data)){
   if(remote?.[key]&&!desk.dirty[key])desk.data[key]=remote[key];
   else if(!remote?.[key]&&(desk.data[key].pages?.length||desk.data[key].creatures?.length||desk.data[key].list?.length))desk.dirty[key]=true;
  }
  setState('online');store();flush();rerender();
 }catch(e){desk.loaded=false;setState(missing(e)?'sql':'error')}
}
async function flush(){
 clearTimeout(desk.timer);if(!online())return;
 for(const key of Object.keys(desk.dirty)){
  const sent=JSON.stringify(desk.data[key]);
  try{await SYNC().deskSet(key,JSON.parse(sent));if(JSON.stringify(desk.data[key])===sent)delete desk.dirty[key];setState('online')}
  catch(e){setState(missing(e)?'sql':'error')}
 }
 store();
}
function touch(key){desk.dirty[key]=true;store();if(online())setState('saving');clearTimeout(desk.timer);desk.timer=setTimeout(flush,1200)}
window.addEventListener('pagehide',()=>{store();flush()});

const rerender=()=>{if(A().page==='admin'||A().page==='sheets')A().render()};

/* ---------- Painel ---------- */
const TABS=[['mesa','MESA'],['fichas','FICHAS'],['bestiario','BESTIÁRIO'],['caderno','CADERNO'],['dados','DADOS'],['rolls','ROLAGENS'],['keys','CHAVES'],['music','MÚSICA'],['publish','CAMPANHA E BACKUP']];
function section(id){
 loadDesk();
 if(id==='fichas')return fichasTab();
 if(id==='bestiario')return bestiarioTab();
 if(id==='caderno')return cadernoTab();
 if(id==='dados'){setTimeout(loadForced,0);return dadosTab()}
 return mesaTab();
}
const meter=(s,k,n)=>{const r=s.resources?.[k]||{current:0,max:0};const p=r.max?Math.min(100,r.current/r.max*100):0;return `<span class="mm-meter ${k}"><i style="width:${p}%"></i><em>${n} ${esc(r.current)}/${esc(r.max)}</em></span>`};

function search(q){
 const term=fold(q).trim();if(!term)return [];
 const out=[];
 for(const s of sheets()){
  const fields=[['Nome',s.name,100],['Título',s.subtitle,60],['Raça',s.race,50],['Classe',s.className,50],...(s.abilities||[]).flatMap(a=>[['Poder',a.name,40],['Descrição de '+a.name,a.description,15]]),['Condição',(s.conditions||[]).join(', '),30],['Anotações',s.notes,10],['Táticas',s.boss?.tactics,10],...(s.inventory?.items||[]).map(i=>['Item',i.name,20])];
  let score=0,hit='';
  for(const [label,text,weight] of fields){const at=fold(text).indexOf(term);if(at<0||weight<=score)continue;score=weight;hit=label==='Nome'?'':label+': '+String(text).slice(Math.max(0,at-30),at+60)}
  if(score)out.push({s,score,hit});
 }
 return out.sort((x,y)=>y.score-x.score||x.s.name.localeCompare(y.s.name)).slice(0,12);
}
const results=q=>{if(!q.trim())return '';const list=search(q);return list.length?list.map(({s,hit})=>`<button type="button" class="mm-hit" data-mestre="open:${esc(s.id)}"><strong>${esc(s.name)}</strong><span>${s.boss?'Boss':s.masterOnly?'Do mestre':'Jogador'}, nível ${esc(s.level)}${s.className?', '+esc(s.className):''}</span>${hit?`<small>${esc(hit)}</small>`:''}</button>`).join(''):'<p>Nada encontrado.</p>'};
const searchBox=id=>`<div class="field mm-search"><label for="${id}">Abrir ficha por termo</label><input id="${id}" type="search" autocomplete="off" placeholder="Nome, classe, poder, item, anotação..." data-mestre-search><div class="mm-results"></div></div>`;

function hordeLine(x){const alive=Math.max(0,Math.min(x.horde.size,Math.ceil((Number(x.hp)||0)/x.horde.per)));return `<span>${alive} de ${x.horde.size} de pé, ${Math.min(3,Math.ceil(alive/3))} ataque(s) por rodada. Área causa dano em dobro, até metade da Vida restante.</span>`}
function combatHtml(){
 const c=desk.data.combate;
 const rows=c.list.map((x,i)=>{const s=x.sheetId&&find(x.sheetId);return `<li class="${i===c.turn?'turn':''}">
  <input class="mm-init" type="number" value="${esc(x.init)}" data-combat="init:${x.id}" aria-label="Iniciativa de ${esc(x.name)}">
  <div class="mm-who">${s?`<button type="button" data-mestre="open:${esc(s.id)}">${esc(x.name)}</button>`:`<strong>${esc(x.name)}</strong>`}
  ${s?meter(s,'vida','Vida'):''}${x.horde?hordeLine(x):''}${x.stats?`<div class="mm-bar">${b('Atacar','quick:atk:'+x.id,'small')}${b('Defender','quick:def:'+x.id,'small')}${b('Resistir','quick:res:'+x.id,'small')}</div>${x.last?`<b>${esc(x.last)}</b>`:''}`:''}<input value="${esc(x.note||'')}" data-combat="note:${x.id}" placeholder="Condições, efeitos, contagem" aria-label="Nota de ${esc(x.name)}"></div>
  ${s?'':`<label class="mm-hp">Vida<input type="number" value="${esc(x.hp??'')}" data-combat="hp:${x.id}"></label>`}
  ${b('Tirar','combatRemove:'+x.id,'small quiet')}</li>`}).join('');
 const opts=sheets().map(s=>[s.id,s.name+(s.boss?' (boss)':'')]);
 return `<section class="panel"><h2>COMBATE</h2><div class="mm-bar"><strong>Rodada ${c.round}</strong>${b('Próximo turno','combatNext','main')}${b('Ordenar iniciativa','combatSort')}${b('Encerrar','combatClear','quiet')}</div>
 <ol class="mm-combat">${rows||'<li class="empty">Adicione quem está na cena.</li>'}</ol>
 <div class="mm-bar"><select id="mmAddSheet" aria-label="Ficha para o combate">${options([['','Escolher ficha']].concat(opts))}</select>${b('Adicionar','combatAdd')}${b('Todos os jogadores','combatParty')}</div>
 <div class="mm-bar"><input id="mmAddName" placeholder="Figurante sem ficha" aria-label="Nome do figurante">${b('Adicionar figurante','combatExtra')}</div></section>`;
}
function mesaTab(){
 const party=sheets().filter(s=>!s.masterOnly&&!s.redacted);
 const cad=desk.data.caderno,pinned=cad.pages.filter(p=>p.pinned);
 return `<section class="panel">${searchBox('mmQuick')}<p class="subtitle">Atalho em qualquer tela: Ctrl + K.</p></section>
 <div class="mm-cols"><div>
 <section class="panel"><h2>GRUPO</h2><div class="mm-party">${party.map(s=>`<button type="button" data-mestre="open:${esc(s.id)}"><strong>${esc(s.name)}</strong><span>Nível ${esc(s.level)}${s.className?', '+esc(s.className):''}</span>${BARS.map(([k,n])=>meter(s,k,n)).join('')}${s.conditions?.length?`<small>${esc(s.conditions.join(', '))}</small>`:''}</button>`).join('')||'<p>Nenhuma ficha de jogador ainda.</p>'}</div></section>
 <section class="panel"><h2>ROLAGEM DO MESTRE</h2><div class="mm-bar"><input id="mmExpr" value="1d20" aria-label="Dados, por exemplo 3d8+2" size="8">${b('Rolar em segredo','roll:hidden','main')}${b('Rolar aberto','roll:open')}</div><output id="mmRollOut" class="mm-out"></output></section>
 <section class="panel"><h2>ANOTAÇÕES FIXADAS</h2>${pinned.map(p=>`<details open><summary>${esc(p.title||'Sem título')}</summary><div class="mm-read">${markdown(p)}</div></details>`).join('')||'<p>Fixe o roteiro da sessão no Caderno e ele aparece aqui.</p>'}<div class="mm-bar">${b('Abrir caderno','tab:caderno')}</div></section>
 </div><div>${combatHtml()}</div></div>`;
}
function fichasTab(){
 const mine=sheets().filter(s=>s.masterOnly).sort((x,y)=>x.name.localeCompare(y.name));
 return `<div class="mm-cols"><section class="panel"><h2>CRIAR</h2>
 <div class="mm-choice"><h3>Ficha completa</h3><p>O mesmo criador dos jogadores, seguindo os Livros I e II. Para NPCs importantes.</p>${b('Criar ficha completa','full','main')}</div>
 <div class="mm-choice"><h3>Ficha de boss</h3><p>Barras, dados e poderes livres, fases e ações por rodada, sem os limites de criação.</p>${b('Criar boss','boss','main')}</div></section>
 <section class="panel"><h2>IMPORTAR E EXPORTAR</h2><div class="mm-choice"><p>Traga várias fichas de uma vez, de arquivos ou texto colado. Nada é substituído sem você escolher.</p>${b('Importar fichas','import','main')}</div><div class="mm-choice"><p>Baixe as fichas escolhidas em um único arquivo, sem chaves de acesso.</p>${b('Exportar fichas','export')}</div></section></div>
 <section class="panel"><h2>FICHAS DO MESTRE</h2><ul class="mm-list">${mine.map(s=>`<li><button type="button" data-mestre="open:${esc(s.id)}"><strong>${esc(s.name)}</strong><span>${s.boss?'Boss, ':''}nível ${esc(s.level)}${s.subtitle?', '+esc(s.subtitle):''}</span></button>${b('Duplicar','dup:'+s.id,'small')}</li>`).join('')||'<li>Nenhuma ainda.</li>'}</ul></section>`;
}

/* ---------- Caderno ---------- */
const TYPES=[['sessao','Roteiro de sessão'],['npc','NPC'],['local','Local'],['trama','Trama'],['nota','Nota']];
const TEMPLATES={
 sessao:'## Antes de começar\n- [ ] Recapitular a última sessão\n- [ ] Fichas e músicas prontas\n\n## Abertura\n\n\n## Cena 1\nObjetivo:\nQuem está:\nSe os jogadores falharem:\n\n## Cena 2\nObjetivo:\nQuem está:\nSe os jogadores falharem:\n\n## Confronto\n\n\n## Ganchos para a próxima\n- ',
 npc:'## Quem é\n\n\n## O que quer\n\n\n## Como fala\n\n\n## Segredo\n\n',
 local:'## O que se vê e ouve\n\n\n## Quem está aqui\n\n\n## O que pode ser descoberto\n- ',
 trama:'## Situação\n\n\n## Se ninguém interferir\n\n\n## Pistas\n- [ ] ',
 nota:''};
function markdown(page){
 let box=0;
 return String(page.body||'').split('\n').map(line=>{
  const inline=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>');
  let m;
  if(m=line.match(/^(#{1,3}) (.*)/))return `<h${m[1].length+2}>${inline(m[2])}</h${m[1].length+2}>`;
  if(m=line.match(/^\s*- \[( |x)\] ?(.*)/i))return `<label class="mm-check"><input type="checkbox" data-check="${page.id}:${box++}" ${m[1]===' '?'':'checked'}><span>${inline(m[2])}</span></label>`;
  if(m=line.match(/^\s*- (.*)/))return `<p class="mm-li">${inline(m[1])}</p>`;
  if(line.startsWith('> '))return `<blockquote>${inline(line.slice(2))}</blockquote>`;
  return line.trim()?`<p>${inline(line)}</p>`:'';
 }).join('');
}
let reading=false,noteFilter='';
const pageById=id=>desk.data.caderno.pages.find(p=>p.id===id);
const noteList=()=>{const c=desk.data.caderno,q=fold(noteFilter);return c.pages.filter(p=>!q||fold(p.title+' '+p.body).includes(q)).sort((x,y)=>(y.pinned?1:0)-(x.pinned?1:0)||y.updated-x.updated).map(p=>`<button type="button" class="${p.id===c.current?'active':''}" data-mestre="note:${p.id}"><strong>${esc(p.title||'Sem título')}</strong><span>${esc((TYPES.find(t=>t[0]===p.type)||TYPES[4])[1])}${p.pinned?', fixada':''}</span></button>`).join('')||'<p>Nenhuma página.</p>'};
function cadernoTab(){
 const c=desk.data.caderno,p=pageById(c.current);
 return `<section class="panel mm-book"><aside><div class="mm-new"><select id="mmNewType" aria-label="Tipo da nova página">${options(TYPES,'sessao')}</select>${b('Nova página','noteNew','main')}</div><input type="search" id="mmNoteSearch" value="${esc(noteFilter)}" placeholder="Buscar no caderno" aria-label="Buscar no caderno"><div class="mm-pages">${noteList()}</div><div class="mm-bar">${b('Exportar','noteExport','small')}<label class="btn small">Importar<input type="file" id="mmNoteFile" accept=".json,.md,.txt" multiple hidden></label></div></aside>
 <article>${p?`<input id="mmNoteTitle" class="mm-title" value="${esc(p.title)}" placeholder="Título" aria-label="Título">
 <div class="mm-bar">${reading?b('Editar','noteMode','main'):b('Ler','noteMode','main')+b('Título','md:## ','small')+b('Negrito','md:**','small')+b('Lista','md:- ','small')+b('Tarefa','md:- [ ] ','small')+b('Fala para ler','md:> ','small')}${b(p.pinned?'Desafixar':'Fixar na mesa','notePin','small')}${b('Duplicar','noteDup','small quiet')}${b('Apagar','noteDelete','small quiet')}</div>
 ${reading?`<div class="mm-read">${markdown(p)||'<p>Página vazia.</p>'}</div>`:`<textarea id="mmNoteBody" spellcheck="true" aria-label="Texto da página">${esc(p.body)}</textarea>`}
 <p class="subtitle" data-desk-status>${esc(deskStatus())}</p>`:`<p>Crie um roteiro, um NPC ou um local. Só mestres enxergam o caderno.</p><p class="subtitle" data-desk-status>${esc(deskStatus())}</p>`}</article></section>`;
}
function newPage(data){const p=Object.assign({id:uid(),type:'nota',title:'',body:'',pinned:false,updated:Date.now()},data);desk.data.caderno.pages.push(p);desk.data.caderno.current=p.id;touch('caderno');return p}

/* ---------- Dados combinados ---------- */
const MODES=[['critico','Crítico'],['alto','Resultado alto, sem crítico'],['baixo','Resultado baixo'],['falha','Falha crítica']];
let forced={list:[],state:'load'};
function forcedHtml(){
 if(!online())return '<p>Precisa estar conectado com a chave de mestre.</p>';
 if(forced.state==='sql')return '<p>Falta um passo: abra o SQL Editor do Supabase, cole o conteúdo de <b>ae_mesa_mestre.sql</b> e clique em Run.</p>';
 if(forced.state==='error')return '<p>O servidor não respondeu. '+b('Tentar de novo','forceReload','small')+'</p>';
 return forced.list.length?'<ul class="mm-list">'+forced.list.map(f=>`<li><span><strong>${esc(find(f.sheet_id)?.name||'Ficha removida')}</strong><span>${esc(MODES.find(m=>m[0]===f.mode)?.[1])}: ${f.used_at?'usado às '+new Date(f.used_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'aguardando o próximo teste'}</span></span>${f.used_at?'':b('Cancelar','forceCancel:'+f.id,'small')}</li>`).join('')+'</ul>':'<p>Nenhum resultado combinado.</p>';
}
function dadosTab(){
 const opts=sheets().slice().sort((x,y)=>!!x.masterOnly-!!y.masterOnly||x.name.localeCompare(y.name)).map(s=>[s.id,s.name]);
 return `<section class="panel"><h2>DADO COMBINADO</h2><p>Define o próximo teste de uma ficha. Para quem rola, é uma rolagem comum, e o histórico guarda o resultado combinado.</p>
 <div class="mm-bar"><select id="mmForceSheet" aria-label="Ficha">${options(opts)}</select><select id="mmForceMode" aria-label="Resultado">${options(MODES,'critico')}</select>${b('Preparar','forceSet','main')}</div>
 <p class="subtitle">Vale uma vez, por até 6 horas, só para testes abertos (dano não muda). Crítico precisa de dois dados d6 ou maiores; sem isso, o pedido espera o teste seguinte.</p></section>
 <section class="panel"><h2>PREPARADOS E USADOS</h2><div id="mmForced">${forcedHtml()}</div><div class="mm-bar">${b('Atualizar','forceReload','small')}</div></section>`;
}
async function loadForced(){
 if(online())try{forced={list:await SYNC().forceList()||[],state:'ok'}}catch(e){forced={list:[],state:missing(e)?'sql':'error'}}
 const el=$('#mmForced');if(el)el.innerHTML=forcedHtml();
}

/* ---------- Rolagem ---------- */
async function roll(expr,hidden){
 const m=String(expr).replace(/\s/g,'').match(/^(\d*)d(\d+)([+-]\d+)?$/i);
 const n=m&&Number(m[1]||1),faces=m&&Number(m[2]),flat=m&&Number(m[3]||0);
 if(!m||n<1||n>30||faces<2||faces>1000)throw Error('Escreva como 3d8+2, com até 30 dados.');
 let values;
 if(online()){const r=await SYNC().rollFree(n,faces,hidden,[]);values=r.dice.map(d=>Number(d.value))}
 else values=Array.from({length:n},()=>1+crypto.getRandomValues(new Uint32Array(1))[0]%faces);
 return `${expr}: ${values.join(', ')}${flat?' ('+(flat>0?'+':'')+flat+')':''} = ${values.reduce((a,v)=>a+v,flat)}`;
}

/* ---------- Ficha de boss ---------- */
const THREATS={inimigo:['Inimigo',14,10,6,6,1],capanga:['Capanga',20,10,10,6,1],elite:['Elite',60,30,30,8,2],chefe:['Chefe',150,60,60,10,2],calamidade:['Calamidade',350,120,120,12,3]};
let draft=null;
function bossBase(){
 const s=A().blankSheet();delete s.creation;
 Object.assign(s,{name:'',level:5,race:'Hollow',className:'',subtitle:'',masterOnly:true,locked:true,ownerKeyId:'',linkedKeyIds:[],abilities:[],conditions:[],
  boss:{threat:'chefe',actions:2,used:0,phases:[],phase:0,tactics:''}});
 applyThreat(s,'chefe');return s;
}
function applyThreat(s,key){
 const [,v,e,a,die,actions]=THREATS[key];
 s.resources={vida:{current:v,max:v},estabilidade:{current:e,max:e},alma:{current:a,max:a}};
 for(const g in GROUPS){s.groups[g]=die;GROUPS[g].forEach(k=>s.skills[k]=die===4?4:die===20?12:die-2)}
 s.boss.threat=key;s.boss.actions=actions;
}
function bossForm(){
 const s=draft,x=s.boss;
 const field=(l,n,v,t='text',extra='')=>`<label>${l}<input type="${t}" data-boss="${n}" value="${esc(v)}" ${extra}></label>`;
 return `<div class="mm-form">
 <div class="mm-grid">${field('Nome','name',s.name,'text','maxlength="80"')}${field('Epíteto','subtitle',s.subtitle)}${field('Nível','level',s.level,'number','min="1"')}${field('Raça','race',s.race,'text','maxlength="40"')}${field('Classe ou papel','className',s.className,'text','maxlength="100"')}
 <label>Porte<select data-boss="threat">${options(Object.entries(THREATS).map(([k,v])=>[k,v[0]]),x.threat)}</select></label></div>
 <p class="subtitle">Escolher o porte preenche barras, dados e ações como ponto de partida. Ajuste à vontade.</p>
 <div class="mm-grid">${BARS.map(([k,n])=>field(n+' máxima','res.'+k,s.resources[k].max,'number','min="0"')).join('')}${field('Ações por rodada','boss.actions',x.actions,'number','min="1" max="9"')}</div>
 <label class="mm-file">Imagem<input type="file" id="mmBossImage" accept="image/*">${s.image?`<img src="${esc(s.image)}" alt="">`+b('Remover imagem','bossNoImage','small'):''}</label>
 <details><summary>Dados de grupo e perícias</summary>${Object.entries(GROUPS).map(([g,list])=>`<div class="mm-grid mm-skills"><label><b>${g}</b><select data-boss="group.${g}">${dieOptions(s.groups[g])}</select></label>${list.map(k=>`<label>${k}<select data-boss="skill.${k}">${dieOptions(s.skills[k],true)}</select></label>`).join('')}</div>`).join('')}</details>
 <h3>Poderes</h3>${s.abilities.map((a,i)=>`<div class="mm-item"><div class="mm-grid">${field('Nome','ab.'+i+'.name',a.name)}${field('Dano ou efeito em dados','ab.'+i+'.dice',a.dice||'','text','placeholder="3d8+4"')}${field('Custo','ab.'+i+'.cost',a.cost,'number','min="0"')}</div><label>O que faz<textarea data-boss="ab.${i}.description">${esc(a.description||'')}</textarea></label>${b('Remover poder','bossDel:abilities:'+i,'small quiet')}</div>`).join('')}${b('Adicionar poder','bossAdd:abilities')}
 <h3>Fases</h3>${x.phases.map((p,i)=>`<div class="mm-item"><div class="mm-grid">${field('Nome da fase','ph.'+i+'.name',p.name)}${field('Quando começa','ph.'+i+'.trigger',p.trigger,'text','placeholder="Vida abaixo da metade"')}</div><label>O que muda<textarea data-boss="ph.${i}.text">${esc(p.text)}</textarea></label>${b('Remover fase','bossDel:phases:'+i,'small quiet')}</div>`).join('')}${b('Adicionar fase','bossAdd:phases')}
 <label>Táticas, fraquezas e segredos<textarea data-boss="boss.tactics">${esc(x.tactics)}</textarea></label>
 <div class="mm-bar mm-save">${b('Salvar boss','bossSave','main')}${b('Cancelar','bossCancel')}</div></div>`;
}
function drawBoss(){
 const box=$('.mm-form');if(!box)return A().modal('FICHA DE BOSS',bossForm(),[]);
 const scroll=[];for(let p=box.parentElement;p;p=p.parentElement)scroll.push([p,p.scrollTop]);
 const open=box.querySelector('details')?.open;
 box.outerHTML=bossForm();if(open)$('.mm-form details').open=true;
 scroll.forEach(([el,top])=>el.scrollTop=top);
}
function editBoss(id){if(!isMaster())return;const s=id&&find(id);draft=s?clone(s):bossBase();drawBoss()}
function beastInput(el){
 const [k,i]=el.dataset.beast.split('.'),c=beast.editing,num=['vida','estabilidade','alma','corpo','mente','espirito'].includes(k);
 if(i===undefined)c[k]=num?Math.max(0,Math.trunc(Number(el.value)||0)):el.value;
 else c[k][i]=i==='1'?Number(el.value):el.value;
}
function bossInput(el){
 const path=el.dataset.boss,v=el.value,num=Math.max(0,Math.trunc(Number(v)||0)),p=path.split('.'),s=draft;
 if(path==='threat'){applyThreat(s,v);drawBoss()}
 else if(p[0]==='res')s.resources[p[1]]={current:num,max:num};
 else if(p[0]==='group')s.groups[p[1]]=num;
 else if(p[0]==='skill')s.skills[p[1]]=num;
 else if(p[0]==='ab')s.abilities[p[1]][p[2]]=p[2]==='cost'?num:v;
 else if(p[0]==='ph')s.boss.phases[p[1]][p[2]]=v;
 else if(p[0]==='boss')s.boss[p[1]]=p[1]==='actions'?Math.max(1,num):v;
 else s[path]=path==='level'?Math.max(1,num):v;
}
function saveBoss(){
 const s=draft;
 if(!s.name.trim())return toast('Falta o nome','Dê um nome ao boss.',true);
 s.abilities=s.abilities.filter(a=>a.name.trim());
 let valid;try{valid=A().validateSheet(s,0)}catch(e){return toast('Revise a ficha',e.message,true)}
 const list=sheets(),i=list.findIndex(x=>x.id===valid.id);
 if(i<0)list.push(valid);else list[i]=valid;
 if(A().save()===false)return;
 A().closeModal();draft=null;A().viewSheet(valid.id);
}
function bossView(s){
 const x=s.boss,src=s.image||'';
 return `<div class="mm-boss"><header class="panel">${src?`<img src="${esc(src)}" alt="Retrato de ${esc(s.name)}">`:''}<div><h1>${esc(s.name)}</h1>${s.subtitle?`<p class="mm-epithet">${esc(s.subtitle)}</p>`:''}<p>${esc(THREATS[x.threat]?.[0]||'Boss')}, nível ${esc(s.level)}, ${esc(s.race||'')}${s.className?', '+esc(s.className):''}</p>
 <div class="mm-bar">${b('Voltar às fichas','tab:fichas','quiet')}${b('Editar','bossEdit:'+s.id)}${b('Restaurar tudo','bossReset:'+s.id)}${b('Apagar','bossRemove:'+s.id,'quiet')}</div></div></header>
 <section class="panel"><div class="mm-bars">${BARS.map(([k,n])=>`<div>${meter(s,k,n)}<div class="mm-bar"><input type="number" min="0" id="mmAmt-${k}" aria-label="Quanto em ${n}" placeholder="0">${b('Tirar',`res:${k}:-1`,'small')}${b('Recuperar',`res:${k}:1`,'small')}</div></div>`).join('')}</div>
 <div class="mm-bar"><span>Ações na rodada</span>${Array.from({length:x.actions},(_,i)=>`<button type="button" class="mm-pip ${i<x.used?'used':''}" data-mestre="action:${i}" aria-label="Ação ${i+1}" aria-pressed="${i<x.used}"></button>`).join('')}${b('Nova rodada','action:-1','small')}</div>
 <label class="mm-cond">Condições<input data-boss-cond value="${esc((s.conditions||[]).join(', '))}" placeholder="separadas por vírgula"></label></section>
 ${x.phases.length?`<section class="panel"><h2>FASES</h2><div class="mm-phases">${x.phases.map((p,i)=>`<button type="button" class="${i===x.phase?'active':''}" data-mestre="phase:${i}" aria-pressed="${i===x.phase}"><strong>${esc(p.name||'Fase '+(i+1))}</strong><span>${esc(p.trigger)}</span><small>${esc(p.text)}</small></button>`).join('')}</div></section>`:''}
 <section class="panel"><h2>PODERES</h2><output id="mmRollOut" class="mm-out"></output><div class="mm-powers">${(s.abilities||[]).map((a,i)=>`<article><h3>${esc(a.name)}</h3>${a.cost?`<small>Custo ${esc(a.cost)}</small>`:''}<p>${esc(a.description||'')}</p>${a.dice?`<div class="mm-bar">${b('Rolar '+a.dice,'power:hidden:'+i,'small main')}${b('Rolar aberto','power:open:'+i,'small')}</div>`:''}</article>`).join('')||'<p>Sem poderes cadastrados.</p>'}</div></section>
 <section class="panel"><h2>TESTES</h2><div class="mm-bar"><select id="mmContext" aria-label="Tipo de teste">${options([['geral','Teste geral'],['ataque','Ataque'],['defesa','Defesa']],'geral')}</select><span class="subtitle">Testes aparecem no histórico da mesa.</span></div><output id="mmTestOut" class="mm-out"></output><div class="mm-tests">${Object.entries(GROUPS).map(([g,list])=>`<div><h3>${g} d${esc(s.groups[g])}</h3>${list.map(k=>`<button type="button" data-mestre="test:${k}"><span>${k}</span><b>${s.skills[k]?'d'+esc(s.skills[k]):'0'}</b></button>`).join('')}</div>`).join('')}</div></section>
 ${x.tactics?`<section class="panel"><h2>TÁTICAS E SEGREDOS</h2><p class="mm-pre">${esc(x.tactics)}</p></section>`:''}</div>`;
}
async function test(s,skill){
 const context=$('#mmContext')?.value||'geral',out=$('#mmTestOut');
 let text;
 if(online()){
  const r=await SYNC().cbbRoll({p_sheet_id:s.id,p_kind:'teste',p_skill:skill,p_context:context});
  text=`${skill}: ${r.dice.map(d=>d.value).join(', ')}. Total ${r.total}${r.special?', '+r.special:''}`;
 }else{
  const g=Object.keys(GROUPS).find(k=>GROUPS[k].includes(skill));
  text=skill+': '+(await roll('1d'+s.groups[g],true)).split('= ')[1]+(s.skills[skill]?' e '+(await roll('1d'+s.skills[skill],true)).split('= ')[1]:'')+' (sem servidor)';
 }
 if(out)out.textContent=text;toast('Teste de '+s.name,text);
}

/* ---------- Bestiário ---------- */
// [id, nome, família, vida, estabilidade, alma, Corpo, Mente, Espírito, [ataque, dado], [defesa, dado], dano, poderes "nome | dados | efeito", conduta]
const BEASTS=[
 ['hollow','Hollow comum','Hollow',12,8,6,6,4,6,['Precisão',4],['Destreza',4],'1d4','Garras e presas | 1d6 | Ataque corpo a corpo.','Segue a alma mais fraca ou ferida.'],
 ['shrieker','Shrieker','Hollow',16,12,8,6,6,6,['Precisão',6],['Destreza',6],'1d4','Sanguessugas explosivas | 2d4 | Grudam no alvo e explodem com o grito.\nVoo curto | | Afasta-se de quem luta corpo a corpo.','Provoca, foge e detona à distância.'],
 ['voador','Hollow alado','Hollow',10,8,6,6,4,6,['Destreza',6],['Destreza',6],'1d4','Rasante | 1d6 | Ataca e volta a subir.','Só desce para atacar.'],
 ['bruto','Hollow bruto','Hollow',24,10,8,8,4,6,['Vigor',6],['Fortitude',6],'1d6','Esmagar | 1d8 | Golpe lento e pesado.\nInvestida | 1d6 | Derruba quem estiver no caminho.','Avança em linha reta, sem recuar.'],
 ['gillian','Gillian (Menos Grande)','Hollow',60,30,30,10,4,10,['Liberação',6],['Fortitude',8],'1d8','Cero | 3d6 | Disparo carregado, anunciado um turno antes.\nPisão | 2d6 | Atinge todos ao redor dos pés.','Lento, enorme e pouco esperto.'],
 ['recruta','Shinigami recruta','Shinigami',11,10,4,6,6,6,['Precisão',4],['Destreza',4],'1d4','Asauchi | 1d6 | Corte simples.\nHadō 4, Byakurai | 1d6 | Raio fino à distância.','Obedece ordens e hesita sozinho.'],
 ['oficial','Shinigami de patrulha','Shinigami',14,12,6,6,6,6,['Precisão',6],['Destreza',6],'1d6','Shikai simples | 1d8 | Liberação inicial discreta.\nShunpo | | Reposiciona-se sem provocar reação.','Luta em dupla e pede reforço.'],
 ['assento','Oficial com assento','Shinigami',24,18,12,8,8,8,['Precisão',8],['Destreza',8],'1d6','Shikai | 2d6 | Golpe com a Zanpakutō liberada.\nBakudō 1, Sai | | Prende os braços do alvo.','Estuda o adversário antes de liberar.'],
 ['kido','Especialista em Kidō','Shinigami',12,16,14,4,8,8,['Liberação',8],['Instinto',6],'1d4','Hadō 31, Shakkahō | 2d6 | Esfera de fogo.\nBakudō 4, Hainawa | | Corda que imobiliza.','Fica atrás da linha de frente.'],
 ['furtivo','Agente furtivo','Shinigami',12,12,6,8,6,6,['Sigilo',8],['Destreza',8],'1d6','Golpe pelas costas | 2d6 | Só contra quem não o percebeu.','Some e espera a abertura.'],
 ['numeros','Arrancar de baixo escalão','Arrancar',22,16,14,8,6,8,['Precisão',6],['Fortitude',6],'1d6','Bala | 1d6 | Disparo rápido.\nHierro | | Pele endurecida contra cortes fracos.','Arrogante, ataca de frente.'],
 ['soldat','Soldado Quincy','Quincy',13,12,8,6,6,8,['Precisão',8],['Destreza',6],'1d6','Flecha espiritual | 1d8 | Ataque à distância.\nHirenkyaku | | Recua sobre partículas espirituais.','Mantém distância e atira em grupo.'],
 ['fullbringer','Usuário de Fullbring','Humano',13,12,8,6,6,6,['Manipulação',6],['Instinto',6],'1d4','Objeto desperto | 1d8 | O item querido vira arma.','Defende o que é pessoal.'],
 ['modsoul','Mod Soul rebelde','Outro',14,10,6,8,6,4,['Vigor',6],['Destreza',8],'1d4','Força aprimorada | 1d6 | Chute ou salto potente.','Provoca e foge quando apanha.']];
// Passos nos dados, multiplicador de barras, ações a mais e dano fixo somado.
const LEVELS={fraco:['Fraco',-1,.6,0,0],comum:['Comum',0,1,0,0],forte:['Forte',1,1.4,0,1],veterano:['Veterano',1,1.9,1,2],aberracao:['Aberração',2,2.8,1,4]};
const TRAITS={blindado:['Blindado','Vida +50%'],veloz:['Veloz','Defesa +1 passo'],brutal:['Brutal','Dano +1d4'],espiritual:['Pressão espiritual','Alma e Espírito maiores'],lider:['Líder','Uma ação a mais']};
const beast={level:'comum',traits:new Set(),qty:1,horde:1,family:'',editing:null};
const fromRow=r=>({id:r[0],name:r[1],family:r[2],vida:r[3],estabilidade:r[4],alma:r[5],corpo:r[6],mente:r[7],espirito:r[8],atk:r[9],def:r[10],damage:r[11],powers:r[12],behaviour:r[13]});
const customBeasts=()=>desk.data.caderno.creatures||=[];
const allBeasts=()=>customBeasts().concat(BEASTS.map(fromRow));
const step=(die,n)=>DICE[Math.max(0,Math.min(DICE.length-1,DICE.indexOf(Number(die))+n))];
function tune(c){
 const [label,st,mult,actions,flat]=LEVELS[beast.level],t=k=>beast.traits.has(k);
 const scale=v=>Math.max(1,Math.round(v*mult));
 const out={...c,level:label,vida:Math.round(scale(c.vida)*(t('blindado')?1.5:1)),estabilidade:scale(c.estabilidade),alma:Math.round(scale(c.alma)*(t('espiritual')?1.5:1)),
  corpo:step(c.corpo,st),mente:step(c.mente,st),espirito:step(c.espirito,st+(t('espiritual')?1:0)),
  atk:[c.atk[0],step(c.atk[1],st)],def:[c.def[0],step(c.def[1],st+(t('veloz')?1:0))],
  damage:[c.damage,t('brutal')?'1d4':'',flat||''].filter(Boolean).join('+'),
  actions:1+actions+(t('lider')?1:0),traits:[...beast.traits].map(k=>TRAITS[k][0])};
 out.list=String(c.powers||'').split('\n').filter(x=>x.trim()).map(line=>{const [name,dice='',...rest]=line.split('|').map(x=>x.trim());return {name,dice:dice&&(flat?dice+'+'+flat:dice),description:rest.join(' | '),cost:0}});
 return out;
}
const groupOf=skill=>({Corpo:'corpo',Mente:'mente',Espírito:'espirito'})[Object.keys(GROUPS).find(g=>GROUPS[g].includes(skill))||'Corpo'];
function bestiarioTab(){
 if(beast.editing)return beastForm();
 const fams=[...new Set(allBeasts().map(c=>c.family))];
 const cards=allBeasts().filter(c=>!beast.family||c.family===beast.family).map(c=>{const x=tune(c),own=customBeasts().some(y=>y.id===c.id);return `<article class="panel mm-beast"><header><h3>${esc(x.name)}</h3><span>${esc(x.family)}${own?', sua criatura':''}</span></header>
  <p><b>Vida ${x.vida}</b>, Estabilidade ${x.estabilidade}, Alma ${x.alma}</p><p>Corpo d${x.corpo}, Mente d${x.mente}, Espírito d${x.espirito}<br>Ataque: ${esc(x.atk[0])} d${x.atk[1]}, dano RA+${esc(x.damage)}<br>Defesa: ${esc(x.def[0])} d${x.def[1]}. Ações: ${x.actions}</p>
  <ul>${x.list.map(p=>`<li><b>${esc(p.name)}</b>${p.dice?' ('+esc(p.dice)+')':''}${p.description?': '+esc(p.description):''}</li>`).join('')}</ul><p class="subtitle">${esc(x.behaviour||'')}</p>
  <div class="mm-bar">${b('Pôr no combate','beastFight:'+c.id,'small main')}${b('Como horda','beastHorde:'+c.id,'small')}${b('Criar ficha','beastSheet:'+c.id,'small')}${b(own?'Editar':'Copiar e editar','beastEdit:'+c.id,'small quiet')}${own?b('Apagar','beastDelete:'+c.id,'small quiet'):''}</div></article>`}).join('');
 return `<section class="panel"><h2>BESTIÁRIO</h2><p>Escolha a dificuldade e os traços: as fichas abaixo se ajustam na hora.</p>
 <div class="mm-bar mm-levels">${Object.entries(LEVELS).map(([k,v])=>b(v[0],'beastLevel:'+k,beast.level===k?'small main':'small')).join('')}</div>
 <div class="mm-bar">${Object.entries(TRAITS).map(([k,v])=>`<label class="mm-check" title="${v[1]}"><input type="checkbox" data-trait="${k}" ${beast.traits.has(k)?'checked':''}><span>${v[0]} <small>${v[1]}</small></span></label>`).join('')}</div>
 <div class="mm-grid mm-cond"><label>Família<select id="mmFamily">${options([['','Todas']].concat(fams.map(f=>[f,f])),beast.family)}</select></label><label>Quantos<input type="number" id="mmQty" min="1" max="30" value="${beast.qty}"></label><label>Nível da horda<input type="number" id="mmHorde" min="1" max="10" value="${beast.horde}"></label></div>
 <div class="mm-bar">${b('Nova criatura','beastEdit:new')}${b('Ver combate','tab:mesa','quiet')}</div></section><div class="mm-beasts">${cards}</div>`;
}
function beastForm(){
 const c=beast.editing;
 const f=(l,k,t='text')=>`<label>${l}<input type="${t}" data-beast="${k}" value="${esc(c[k])}"></label>`;
 const die=(l,k,v)=>`<label>${l}<select data-beast="${k}">${dieOptions(v)}</select></label>`;
 const skill=(l,k)=>`<label>${l}<select data-beast="${k}.0">${options(Object.values(GROUPS).flat().map(n=>[n,n]),c[k][0])}</select></label>${die('Dado de '+l.toLowerCase(),k+'.1',c[k][1])}`;
 return `<section class="panel mm-form"><h2>CRIATURA</h2><div class="mm-grid">${f('Nome','name')}${f('Família','family')}${f('Vida','vida','number')}${f('Estabilidade','estabilidade','number')}${f('Alma','alma','number')}${die('Corpo','corpo',c.corpo)}${die('Mente','mente',c.mente)}${die('Espírito','espirito',c.espirito)}${skill('Ataque','atk')}${skill('Defesa','def')}${f('Dano da arma','damage')}</div>
 <label>Poderes, um por linha: nome | dados | efeito<textarea data-beast="powers" rows="5">${esc(c.powers)}</textarea></label><label>Como age<textarea data-beast="behaviour">${esc(c.behaviour)}</textarea></label>
 <div class="mm-bar">${b('Salvar criatura','beastSave','main')}${b('Cancelar','beastCancel')}</div></section>`;
}
function toCombat(c,horde){
 const x=tune(c),n=Math.max(1,Math.min(30,beast.qty));
 const stats={g:x[groupOf(x.atk[0])],s:x.atk[1],dg:x[groupOf(x.def[0])],ds:x.def[1],res:x.corpo,dmg:x.damage};
 const note=x.traits.join(', ');
 const tag=beast.level==='comum'?'':' '+x.level.toLowerCase();
 if(horde){const per=4+2*(beast.horde-1),size=Math.max(2,n);addFighter({name:`Horda de ${x.name}${tag} (${size})`,hp:per*size,note,stats,horde:{per,size}})}
 else for(let i=1;i<=n;i++){const same=combat().list.filter(y=>y.beast===c.id).length;addFighter({beast:c.id,name:x.name+tag+(n>1||same?' '+(same+1):''),hp:x.vida,note,stats})}
 touch('combate');toast('No combate',(horde?'Horda adicionada.':n+' de '+x.name+' adicionado(s).'));
}
const d=f=>1+crypto.getRandomValues(new Uint32Array(1))[0]%f;
function pair(g,s){
 const a=d(g),z=d(s),crit=a===z&&a>=6,fail=a===1&&z===1;
 return {ra:fail?1:crit?a*2:Math.max(a,z),text:`${a} e ${z}${crit?', crítico':fail?', falha crítica':''}`};
}
function quick(x,kind){
 const s=x.stats;
 if(kind==='res')return `Resistência d${s.res}: ${d(s.res)}`;
 if(kind==='def'){const r=pair(s.dg,s.ds);return `Defesa RA ${r.ra} (${r.text})`}
 const r=pair(s.g,s.s);let total=r.ra;
 for(const part of String(s.dmg).split('+')){const m=part.trim().match(/^(\d*)d(\d+)$/i);if(m)for(let i=0;i<Math.min(20,Number(m[1]||1));i++)total+=d(Number(m[2]));else total+=Number(part)||0}
 return `Ataque RA ${r.ra} (${r.text}), dano-base ${total}`;
}
function beastSheet(c){
 const x=tune(c),s=bossBase();
 Object.assign(s,{name:x.name,race:String(x.family).slice(0,40),subtitle:x.level,abilities:x.list,className:''});
 s.resources={vida:{current:x.vida,max:x.vida},estabilidade:{current:x.estabilidade,max:x.estabilidade},alma:{current:x.alma,max:x.alma}};
 Object.assign(s.groups,{Corpo:x.corpo,Mente:x.mente,Espírito:x.espirito});
 for(const k of Object.values(GROUPS).flat())s.skills[k]=4;
 s.skills[x.atk[0]]=x.atk[1];s.skills[x.def[0]]=x.def[1];
 Object.assign(s.boss,{threat:'inimigo',actions:x.actions,tactics:[x.behaviour,x.traits.length?'Traços: '+x.traits.join(', '):'','Dano da arma: '+x.damage].filter(Boolean).join('\n')});
 draft=s;drawBoss();
}
function beastAct(name,arg){
 const c=allBeasts().find(x=>x.id===arg);
 if(name==='beastLevel')beast.level=arg;
 else if(name==='beastFight')return toCombat(c,false);
 else if(name==='beastHorde')return toCombat(c,true);
 else if(name==='beastSheet')return beastSheet(c);
 else if(name==='beastCancel')beast.editing=null;
 else if(name==='beastEdit'){
  const own=customBeasts().find(x=>x.id===arg);
  beast.editing=own?clone(own):c?{...clone(c),id:uid(),name:c.name+' (minha)'}:{id:uid(),name:'',family:'Hollow',vida:12,estabilidade:10,alma:6,corpo:6,mente:6,espirito:6,atk:['Precisão',4],def:['Destreza',4],damage:'1d4',powers:'',behaviour:''};
 }else if(name==='beastSave'){
  const e=beast.editing;if(!e.name.trim())return toast('Falta o nome','Dê um nome à criatura.',true);
  const list=customBeasts(),i=list.findIndex(x=>x.id===e.id);if(i<0)list.unshift(e);else list[i]=e;
  beast.editing=null;touch('caderno');
 }else if(name==='beastDelete')return A().confirmSite('Apagar criatura','Apagar "'+c.name+'" do bestiário?',()=>{desk.data.caderno.creatures=customBeasts().filter(x=>x.id!==arg);touch('caderno');A().render()});
 A().render();
}

/* ---------- Importar e exportar ---------- */
let incoming=[];
function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
const stamp=()=>new Date().toISOString().slice(0,10);
const pack=list=>JSON.stringify({formato:'arquivo-fichas',sheets:list},null,1);
function exportDialog(){
 A().modal('EXPORTAR FICHAS',`<div class="mm-bar">${b('Marcar todas','pickAll:1','small')}${b('Desmarcar','pickAll:0','small')}</div><div class="mm-pick">${sheets().filter(s=>!s.redacted).map(s=>`<label><input type="checkbox" data-pick="${esc(s.id)}" checked><span>${esc(s.name)}${s.boss?' (boss)':s.masterOnly?' (do mestre)':''}</span></label>`).join('')}</div><div class="mm-bar">${b('Baixar arquivo','exportRun','main')}${b('Fechar','close')}</div>`,[]);
}
function importDialog(){
 incoming=[];
 A().modal('IMPORTAR FICHAS',`<p>Escolha um ou vários arquivos .json (ficha única, lista, pacote exportado ou backup), ou cole o texto.</p><input type="file" id="mmImportFile" accept=".json,.txt" multiple><label class="mm-cond">Texto colado<textarea id="mmImportText" rows="6"></textarea></label><div class="mm-bar">${b('Ler texto colado','importText')}${b('Fechar','close')}</div><div id="mmImportList"></div>`,[]);
}
function parseSheets(text){
 const data=JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));
 const list=Array.isArray(data)?data:Array.isArray(data.sheets)?data.sheets:Array.isArray(data.data?.sheets)?data.data.sheets:[data];
 if(!list.length)throw Error('não há fichas');return list;
}
function normalize(raw,i){
 const base=A().blankSheet(),filled=[];
 const s=clone(raw);
 if(s.level===undefined){s.level=1;filled.push('nível')}
 for(const k of ['resources','groups','skills']){
  const before=JSON.stringify(s[k]||{});s[k]=Object.assign({},base[k],s[k]);
  if(JSON.stringify(s[k])!==before)filled.push({resources:'barras',groups:'dados de grupo',skills:'perícias'}[k]);
 }
 return {sheet:A().validateSheet(s,i),filled};
}
function addIncoming(text,source){
 document.querySelectorAll('[data-choice]').forEach(sel=>incoming[sel.dataset.choice].choice=sel.value);
 try{
  parseSheets(text).forEach((raw,i)=>{
   try{const {sheet,filled}=normalize(raw,i);const twin=find(sheet.id)||sheets().find(s=>fold(s.name)===fold(sheet.name));incoming.push({sheet,filled,twin:twin?.id||''})}
   catch(e){incoming.push({error:(raw?.name||source)+': '+e.message})}
  });
 }catch(e){incoming.push({error:source+': arquivo ilegível ('+e.message+')'})}
 const ok=incoming.filter(x=>x.sheet);
 $('#mmImportList').innerHTML=`<ul class="mm-list">${incoming.map((x,i)=>x.error?`<li class="bad">${esc(x.error)}</li>`:`<li><span><strong>${esc(x.sheet.name)}</strong><span>${x.twin?'Já existe no site':'Nova'}${x.filled.length?'. Completado com o padrão: '+x.filled.join(', '):''}</span></span><select data-choice="${i}" aria-label="O que fazer com ${esc(x.sheet.name)}">${x.twin?options([['skip','Pular'],['copy','Criar cópia'],['replace','Substituir a atual']],x.choice||'skip'):options([['add','Importar'],['skip','Pular']],x.choice||'add')}</select></li>`).join('')}</ul>`+(ok.length?`<label class="mm-check"><input type="checkbox" id="mmAsMaster"><span>Guardar as novas como fichas do mestre</span></label><div class="mm-bar">${b('Importar escolhidas','importRun','main')}</div>`:'');
}
function runImport(){
 const list=sheets(),asMaster=$('#mmAsMaster')?.checked;let added=0,replaced=0;const old=[];
 document.querySelectorAll('[data-choice]').forEach(sel=>{
  const x=incoming[sel.dataset.choice];if(sel.value==='skip')return;
  const s=clone(x.sheet);
  if(sel.value==='replace'){
   const i=list.findIndex(y=>y.id===x.twin);if(i<0)return;
   const cur=list[i];old.push(cur);
   Object.assign(s,{id:cur.id,ownerKeyId:cur.ownerKeyId,linkedKeyIds:cur.linkedKeyIds,locked:cur.locked,masterOnly:cur.masterOnly});
   list[i]=s;replaced++;return;
  }
  if(sel.value==='copy'||list.some(y=>y.id===s.id))s.id=uid();
  if(sel.value==='copy')s.name+=' (cópia)';
  if(asMaster)s.masterOnly=true;
  if(!s.masterOnly){s.linkedKeyIds=(s.linkedKeyIds||[]).filter(k=>A().db.keys.some(key=>key.id===k));if(!s.linkedKeyIds.includes(s.ownerKeyId))s.ownerKeyId=s.linkedKeyIds[0]||''}
  list.push(s);added++;
 });
 if(!added&&!replaced)return toast('Nada marcado','Escolha ao menos uma ficha.',true);
 if(old.length)download(`fichas-antes-da-importacao-${stamp()}.json`,pack(old));
 if(A().save()===false)return;
 A().closeModal();rerender();
 toast('Importação concluída',`${added} nova(s), ${replaced} substituída(s).${old.length?' As versões antigas foram baixadas.':''}`);
}

/* ---------- Busca rápida ---------- */
function palette(){if(!isMaster()||$('[role="dialog"]'))return;A().modal('BUSCA RÁPIDA',searchBox('mmPalette'),[]);setTimeout(()=>$('#mmPalette')?.focus(),30)}

/* ---------- Eventos ---------- */
const combat=()=>desk.data.combate;
const inCombat=s=>combat().list.some(x=>x.sheetId===s.id);
const addFighter=data=>{combat().list.push(Object.assign({id:uid(),init:0,note:''},data))};
const saveSheet=()=>{A().save();A().render()};
async function act(action){
 const [name,arg,arg2]=action.split(':');
 const s=A().page==='sheets'?find(A().sheetOnPage):null;
 const c=combat(),p=pageById(desk.data.caderno.current);
 if(name==='md'){
  const t=$('#mmNoteBody');if(!t)return;const mark=action.slice(3),a=t.selectionStart,z=t.selectionEnd,sel=t.value.slice(a,z);
  if(mark==='**')t.setRangeText('**'+(sel||'texto')+'**',a,z,'end');
  else{const start=t.value.lastIndexOf('\n',a-1)+1;t.setRangeText(mark,start,start,'preserve')}
  t.focus();p.body=t.value;p.updated=Date.now();return touch('caderno');
 }
 if(name.startsWith('beast'))return beastAct(name,arg);
 switch(name){
  case'quick':{const x=c.list.find(y=>y.id===arg2);x.last=quick(x,arg);break}
  case'open':{A().closeModal();return A().viewSheet(action.slice(5))}
  case'close':return A().closeModal();
  case'tab':A().closeModal();A().setAdmin(arg);return;
  case'full':return A().newMasterSheet();
  case'boss':return editBoss();
  case'import':return importDialog();
  case'export':return exportDialog();
  case'dup':{const src=find(arg);const copy=clone(src);copy.id=uid();copy.name=src.name+' (cópia)';sheets().push(copy);return saveSheet()}
  case'pickAll':return document.querySelectorAll('[data-pick]').forEach(x=>x.checked=arg==='1');
  case'exportRun':{const ids=new Set([...document.querySelectorAll('[data-pick]:checked')].map(x=>x.dataset.pick));if(!ids.size)return toast('Nada marcado','Escolha ao menos uma ficha.',true);return download(`fichas-${stamp()}.json`,pack(sheets().filter(x=>ids.has(x.id))))}
  case'importText':{const t=$('#mmImportText').value;if(t.trim())addIncoming(t,'Texto colado');return}
  case'importRun':return runImport();
  case'combatAdd':{const x=find($('#mmAddSheet').value);if(!x)return;addFighter({sheetId:x.id,name:x.name});break}
  case'combatParty':sheets().filter(x=>!x.masterOnly&&!x.redacted&&!inCombat(x)).forEach(x=>addFighter({sheetId:x.id,name:x.name}));break;
  case'combatExtra':{const n=$('#mmAddName').value.trim();if(!n)return;addFighter({name:n,hp:10});break}
  case'combatRemove':{const i=c.list.findIndex(x=>x.id===arg);c.list.splice(i,1);if(i<c.turn)c.turn--;if(c.turn>=c.list.length)c.turn=0;break}
  case'combatNext':if(!c.list.length)return;c.turn=(c.turn+1)%c.list.length;if(!c.turn)c.round++;break;
  case'combatSort':c.list.sort((x,y)=>y.init-x.init);c.turn=0;break;
  case'combatClear':return A().confirmSite('Encerrar combate','Limpar a lista e voltar à rodada 1?',()=>{desk.data.combate={round:1,turn:0,list:[]};touch('combate');A().render()});
  case'roll':{const out=$('#mmRollOut');out.textContent='Rolando...';try{out.textContent=await roll($('#mmExpr').value,arg==='hidden')}catch(e){out.textContent=e.message}return}
  case'noteNew':{const type=$('#mmNewType').value;reading=false;noteFilter='';newPage({type,body:TEMPLATES[type]});A().render();return $('#mmNoteTitle')?.focus()}
  case'note':desk.data.caderno.current=arg;store();break;
  case'noteMode':reading=!reading;break;
  case'notePin':p.pinned=!p.pinned;touch('caderno');break;
  case'noteDup':newPage({type:p.type,title:p.title+' (cópia)',body:p.body});break;
  case'noteDelete':return A().confirmSite('Apagar página','Apagar "'+(p.title||'Sem título')+'" do caderno?',()=>{const cad=desk.data.caderno;cad.pages=cad.pages.filter(x=>x.id!==p.id);cad.current='';touch('caderno');A().render()});
  case'noteExport':return download(`caderno-${stamp()}.json`,JSON.stringify({formato:'arquivo-caderno',pages:desk.data.caderno.pages,creatures:customBeasts()},null,1));
  case'forceSet':{const id=$('#mmForceSheet').value;if(!id)return;if(!online()){return toast('Sem conexão','Entre com a chave de mestre no site online.',true)}
   try{await SYNC().forceSet(id,$('#mmForceMode').value);toast('Preparado','Vale para o próximo teste de '+find(id).name+'.')}catch(e){toast('Não foi possível preparar',missing(e)?'Rode ae_mesa_mestre.sql no Supabase.':e.message,true)}return loadForced()}
  case'forceCancel':try{await SYNC().forceCancel(Number(arg))}catch(e){toast('Falhou',e.message,true)}return loadForced();
  case'forceReload':return loadForced();
  case'bossAdd':if(arg==='phases')draft.boss.phases.push({name:'',trigger:'',text:''});else draft.abilities.push({name:'',cost:0,dice:'',description:''});return drawBoss();
  case'bossDel':(arg==='phases'?draft.boss.phases:draft.abilities).splice(Number(arg2),1);return drawBoss();
  case'bossNoImage':draft.image='';return drawBoss();
  case'bossSave':return saveBoss();
  case'bossCancel':draft=null;return A().closeModal();
  case'bossEdit':return editBoss(arg);
  case'bossReset':{const t=find(arg);return A().confirmSite('Restaurar boss','Encher as barras, limpar condições, ações e voltar à primeira fase?',()=>{Object.values(t.resources).forEach(r=>r.current=r.max);t.conditions=[];t.boss.used=0;t.boss.phase=0;saveSheet()})}
  case'bossRemove':{const t=find(arg);return A().confirmSite('Apagar boss','Apagar "'+t.name+'" de vez?',()=>{const list=sheets();list.splice(list.indexOf(t),1);A().save();A().setAdmin('fichas')})}
  case'res':{const r=s.resources[arg],n=Math.abs(Number($('#mmAmt-'+arg).value)||0);if(!n)return toast('Informe o valor','Digite quanto tirar ou recuperar.',true);r.current=Math.round(Math.min(r.max,Math.max(0,r.current+n*Number(arg2)))*100)/100;return saveSheet()}
  case'action':{const i=Number(arg);s.boss.used=i<0?0:s.boss.used===i+1?i:i+1;return saveSheet()}
  case'phase':s.boss.phase=Number(arg);return saveSheet();
  case'power':{const a=s.abilities[Number(arg2)],out=$('#mmRollOut');try{out.textContent=a.name+', '+await roll(a.dice,arg==='hidden')}catch(e){out.textContent=e.message}return}
  case'test':try{await test(s,arg)}catch(e){toast('Não rolou',e.message,true)}return;
  default:return;
 }
 if(name.startsWith('combat')||name==='quick')touch('combate');
 A().render();
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-mestre]');if(el&&isMaster()){e.preventDefault();act(el.dataset.mestre)}});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.matches('[data-mestre-search]'))t.parentElement.querySelector('.mm-results').innerHTML=results(t.value);
 else if(t.dataset.beast&&beast.editing&&t.tagName!=='SELECT')beastInput(t);
 else if(t.id==='mmQty')beast.qty=Number(t.value)||1;
 else if(t.id==='mmHorde')beast.horde=Math.max(1,Number(t.value)||1);
 else if(t.dataset.boss&&draft&&t.tagName!=='SELECT')bossInput(t);
 else if(t.id==='mmNoteTitle'||t.id==='mmNoteBody'){const p=pageById(desk.data.caderno.current);p[t.id==='mmNoteTitle'?'title':'body']=t.value;p.updated=Date.now();touch('caderno');if(t.id==='mmNoteTitle')$('.mm-pages').innerHTML=noteList()}
 else if(t.id==='mmNoteSearch'){noteFilter=t.value;$('.mm-pages').innerHTML=noteList()}
});
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.id==='importFile'){const f=t.files[0],box=$('#importInput');if(f&&box)box.value=await f.text();return}
 if(!isMaster())return;
 if(t.dataset.trait){t.checked?beast.traits.add(t.dataset.trait):beast.traits.delete(t.dataset.trait);A().render()}
 else if(t.id==='mmFamily'){beast.family=t.value;A().render()}
 else if(t.dataset.beast&&beast.editing)beastInput(t);
 else if(t.dataset.boss&&draft&&t.tagName==='SELECT')bossInput(t);
 else if(t.id==='mmImportFile'){for(const f of t.files)addIncoming(await f.text(),f.name);t.value=''}
 else if(t.id==='mmBossImage'&&t.files[0]){
  try{const img=await createImageBitmap(t.files[0]),k=Math.min(1,900/Math.max(img.width,img.height)),cv=document.createElement('canvas');cv.width=img.width*k;cv.height=img.height*k;cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);draft.image=cv.toDataURL('image/webp',.85);drawBoss()}
  catch(_){toast('Imagem não lida','Use PNG, JPG ou WEBP.',true)}
 }
 else if(t.id==='mmNoteFile'){
  for(const f of t.files){const text=await f.text();
   try{const d=f.name.endsWith('.json')?JSON.parse(text):null;
    for(const c of d?.creatures||[])if(c?.name&&Array.isArray(c.atk)&&Array.isArray(c.def)&&!customBeasts().some(x=>x.id===c.id)){customBeasts().push(c);touch('caderno')}
    if(d)for(const p of d.pages||[])newPage({type:p.type,title:String(p.title||''),body:String(p.body||''),pinned:!!p.pinned});
    else newPage({title:f.name.replace(/\.\w+$/,''),body:text});
   }catch(_){toast('Arquivo ilegível',f.name,true)}}
  A().render();
 }
 else if(t.dataset.combat){const [field,id]=t.dataset.combat.split(':'),x=combat().list.find(y=>y.id===id);x[field]=field==='note'?t.value:Number(t.value)||0;touch('combate');if(x.horde&&field==='hp')A().render()}
 else if(t.dataset.check){const [id,n]=t.dataset.check.split(':'),p=pageById(id);let i=0;p.body=p.body.replace(/^(\s*- \[)( |x)(\])/gim,(m,a,v,z)=>i++===Number(n)?a+(t.checked?'x':' ')+z:m);p.updated=Date.now();touch('caderno')}
 else if(t.hasAttribute('data-boss-cond')){const s=find(A().sheetOnPage);s.conditions=t.value.split(',').map(x=>x.trim()).filter(Boolean);A().save()}
});
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&isMaster()){e.preventDefault();palette()}
 else if(e.key==='Enter'&&e.target.matches('[data-mestre-search]'))e.target.parentElement.querySelector('.mm-hit')?.click();
});

window.ARQUIVO_MESTRE={tabs:TABS,section,bossView,editBoss,importDialog};
})();
