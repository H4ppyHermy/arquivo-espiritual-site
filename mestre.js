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

const combat=()=>desk.data.combate;
const rerender=()=>{if(A().page==='admin'||A().page==='sheets')A().render()};

/* ---------- Painel ---------- */
const TABS=[['mesa','Mesa'],['combate','Combate'],['escudo','Escudo'],['bestiario','Bestiário'],['fichas','Fichas'],['caderno','Caderno'],['keys','Ajustes']];
const SUBTABS=[['keys','Chaves'],['music','Música'],['publish','Campanha e backup']];
const KNOWN=TABS.map(t=>t[0]).concat('music','publish');
function nav(current){
 const settings=SUBTABS.some(t=>t[0]===current),tab=([k,n],on)=>`<button type="button" data-action="adminTab:${k}" class="${on?'active':''}" ${on?'aria-current="page"':''}>${n}</button>`;
 return `<div class="mm-head"><h1>Mesa do mestre</h1>${b('Buscar ficha (Ctrl+K)','palette','quiet')}</div><nav class="mm-nav" aria-label="Seções do mestre">${TABS.map(t=>tab(t,t[0]===current||(t[0]==='keys'&&settings))).join('')}</nav>${settings?`<nav class="mm-nav sub" aria-label="Ajustes">${SUBTABS.map(t=>tab(t,t[0]===current)).join('')}</nav>`:''}`;
}
function section(id){
 loadDesk();
 if(id==='combate')return combatHtml();
 if(id==='escudo')return escudoTab();
 if(id==='fichas')return fichasTab();
 if(id==='bestiario')return bestiarioTab();
 if(id==='caderno')return cadernoTab();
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

function groupLine(x){
 const g=x.group||x.horde;if(!g)return '';
 const alive=Math.max(0,Math.min(g.size,Math.ceil((Number(x.hp)||0)/g.per))),horde=g.mode!=='somado';
 return `<span class="mm-note">${alive} de ${g.size} de pé, ${horde?Math.min(3,Math.ceil(alive/3))+' ataque(s) por rodada. Área causa dano em dobro, até metade da Vida restante.':alive+' ataque(s) por rodada.'}</span>`;
}
function combatHtml(){
 const c=combat();
 const rows=c.list.map((x,i)=>{const s=x.sheetId&&find(x.sheetId);return `<li class="${i===c.turn?'turn':''}">
  <label class="mm-init">Inic.<input type="number" value="${esc(x.init)}" data-combat="init:${x.id}"></label>
  <div class="mm-who">${s?`<button type="button" data-mestre="open:${esc(s.id)}">${esc(x.name)}</button>`:`<strong>${esc(x.name)}</strong>`}
  ${s?meter(s,'vida','Vida'):''}${groupLine(x)}${x.stats?.info?`<span class="mm-note">${esc(x.stats.info)}</span>`:''}
  ${x.stats?`<div class="mm-bar">${b('Atacar','quick:atk:'+x.id,'small main')}${b('Defender','quick:def:'+x.id,'small')}${b('Resistir','quick:res:'+x.id,'small')}</div>${x.last?`<output class="mm-out">${esc(x.last)}</output>`:''}`:''}
  <input value="${esc(x.note||'')}" data-combat="note:${x.id}" placeholder="Condições, efeitos, contagem" aria-label="Nota de ${esc(x.name)}"></div>
  <div class="mm-side">${s?'':`<label class="mm-hp">Vida<input type="number" value="${esc(x.hp??'')}" data-combat="hp:${x.id}"></label><div class="mm-bar"><input type="number" min="0" id="mmDmg-${x.id}" placeholder="0" aria-label="Quanto tirar de ${esc(x.name)}">${b('Dano','hit:'+x.id,'small')}</div>`}${b('Tirar da cena','combatRemove:'+x.id,'small quiet')}</div></li>`}).join('');
 return `<section class="panel"><div class="mm-bar mm-turn"><strong>Rodada ${c.round}</strong>${b('Próximo turno','combatNext','main')}${b('Ordenar iniciativa','combatSort')}${b('Encerrar combate','combatClear','quiet')}</div>
 <div class="mm-bar"><select id="mmAddSheet" aria-label="Ficha para o combate">${options([['','Escolher ficha']].concat(sheets().map(s=>[s.id,s.name+(s.boss?' (boss)':'')])))}</select>${b('Adicionar ficha','combatAdd')}${b('Todos os jogadores','combatParty')}${b('Do bestiário','tab:bestiario')}</div>
 <div class="mm-bar"><input id="mmAddName" placeholder="Figurante sem ficha" aria-label="Nome do figurante">${b('Adicionar figurante','combatExtra')}</div></section>
 <ol class="mm-combat">${rows||'<li class="empty">Adicione quem está na cena.</li>'}</ol>`;
}
function mesaTab(){
 const party=sheets().filter(s=>!s.masterOnly&&!s.redacted);
 const pinned=desk.data.caderno.pages.filter(p=>p.pinned),c=combat(),now=c.list[c.turn];
 return `<section class="panel">${searchBox('mmQuick')}</section>
 <section class="panel"><h2>Grupo</h2><div class="mm-party">${party.map(s=>`<button type="button" data-mestre="open:${esc(s.id)}"><strong>${esc(s.name)}</strong><span>Nível ${esc(s.level)}${s.className?', '+esc(s.className):''}</span>${BARS.map(([k,n])=>meter(s,k,n)).join('')}${s.conditions?.length?`<small>${esc(s.conditions.join(', '))}</small>`:''}</button>`).join('')||'<p>Nenhuma ficha de jogador ainda.</p>'}</div></section>
 <div class="mm-cols"><section class="panel"><h2>Cena atual</h2><p>${now?`Rodada ${c.round}, vez de <strong>${esc(now.name)}</strong>. ${c.list.length} na cena.`:'Nenhum combate montado.'}</p><div class="mm-bar">${b('Abrir combate','tab:combate','main')}${b('Rolar no escudo','tab:escudo')}</div></section>
 <section class="panel"><h2>Anotações fixadas</h2>${pinned.map(p=>`<details open><summary>${esc(p.title||'Sem título')}</summary><div class="mm-read">${markdown(p)}</div></details>`).join('')||'<p>Fixe o roteiro da sessão no Caderno e ele aparece aqui.</p>'}<div class="mm-bar">${b('Abrir caderno','tab:caderno')}</div></section></div>`;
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

/* ---------- Escudo ---------- */
const FACES=[2,4,6,8,10,12,20,100];
const shield={expr:'',label:'',dt:'',times:1,secret:true,crit:true,last:[],note:''};
let shieldLog=[];try{shieldLog=JSON.parse(localStorage.getItem('ae_escudo_log')||'[]')}catch(_){}
const saveLog=()=>{shieldLog=shieldLog.slice(0,60);try{localStorage.setItem('ae_escudo_log',JSON.stringify(shieldLog))}catch(_){}};
const presets=()=>desk.data.caderno.presets||=[];
const customDice=()=>desk.data.caderno.customDice||=[];
const local=(n,faces)=>Array.from({length:n},()=>({sides:faces,value:d(faces)}));
const engine=()=>window.ARQUIVO_FREE_ROLL;
async function runExpression(expr,secret){
 const plan=engine().parse(expr);
 if(!secret&&online()&&plan.count){
  const remote=await engine().remote(plan,[]);
  if(remote)return {...remote,shared:true};
  shield.note='Rolagem aberta feita só neste aparelho: rode ae_mesa_mestre.sql no Supabase para os jogadores verem os dados juntos.';
 }
 return {...await engine().evaluate(plan,local),shared:false};
}
function critOf(values){
 if(values.filter(v=>v===1).length>1)return 'falha crítica';
 return values.some((v,i)=>v>=6&&values.indexOf(v)!==i)?'crítico':'';
}
function addDie(expr,faces){
 const term=new RegExp('(\\d*)d'+faces+'(?!\\d)','i');
 if(!expr.trim())return '1d'+faces;
 return term.test(expr)?expr.replace(term,(m,n)=>(Number(n||1)+1)+'d'+faces):expr.trim()+' + 1d'+faces;
}
function addFlat(expr,n){
 const m=expr.trim().match(/^(.*?)\s*([+-])\s*(\d+)$/),base=m?m[1]:expr.trim(),flat=(m?Number(m[2]+m[3]):0)+n;
 return base+(flat?(flat>0?' + ':' - ')+Math.abs(flat):'');
}
function lastHtml(){
 if(!shield.last.length)return '<p class="mm-note">O resultado aparece aqui.</p>';
 return shield.last.map(r=>`<article class="mm-result ${r.crit==='crítico'?'crit':r.crit?'fail':''}"><header><strong>${esc(r.total)}</strong><span>${esc(r.label||r.expr)}${r.crit?', '+r.crit:''}${r.pass===undefined?'':r.pass?', passou da DT':', não passou da DT'}</span></header>${r.dice.length?`<div class="mm-dice">${r.dice.map(x=>`<b class="${x.value===x.sides?'max':x.value===1?'min':''}"><small>d${x.sides}</small>${x.value}</b>`).join('')}</div><span class="mm-note">Maior ${r.ra}, menor ${r.rb}. ${r.secret?'Só você viu.':r.shared?'Enviada à mesa.':'Aberta, neste aparelho.'}</span>`:''}</article>`).join('');
}
const logHtml=()=>shieldLog.map(r=>`<li><strong>${esc(r.total)}</strong><span>${esc(r.label||r.expr)}${r.crit?', '+esc(r.crit):''}<small>${esc(r.expr)} [${esc(r.values)}], ${r.secret?'secreta':'aberta'}, ${new Date(r.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</small></span></li>`).join('')||'<li><span>Nada rolado ainda.</span></li>';
function drawShield(){const a=$('#mmShieldLast'),z=$('#mmShieldLog'),n=$('#mmShieldNote');if(a)a.innerHTML=lastHtml();if(z)z.innerHTML=logHtml();if(n)n.textContent=shield.note}
async function rollShield(expr,label,secret){
 const times=Math.max(1,Math.min(20,Number(shield.times)||1)),dt=shield.dt===''?null:Number(shield.dt),out=[];
 shield.note='';
 try{
  for(let i=0;i<times;i++){
   const r=await runExpression(expr,secret),values=r.dice.map(x=>x.value);
   const item={expr,label:(label||'')+(times>1?' '+(i+1):''),total:Number(r.total.toFixed(2)),dice:r.dice,values:values.join(', '),ra:values.length?Math.max(...values):0,rb:values.length?Math.min(...values):0,crit:shield.crit?critOf(values):'',secret,shared:r.shared,at:Date.now()};
   if(dt!==null&&Number.isFinite(dt))item.pass=item.total>=dt;
   out.push(item);
  }
 }catch(e){shield.note=e.message}
 if(out.length){shield.last=out;shieldLog.unshift(...out.map(({dice,...r})=>r).reverse());saveLog()}
 drawShield();
}
function rollCustom(id){
 const c=customDice().find(x=>x.id===id),faces=c.faces.split('\n').map(x=>x.trim()).filter(Boolean),value=d(faces.length);
 const item={expr:c.name,label:c.name,total:faces[value-1],dice:[],values:value+' de '+faces.length,crit:'',secret:true,at:Date.now()};
 shield.last=[item];shieldLog.unshift(item);saveLog();drawShield();
}
function escudoTab(){
 return `<div class="mm-shield"><div>
 <section class="panel"><div class="mm-mode" role="group" aria-label="Quem vê">${b('Secreta','shield:secret',shield.secret?'main':'')}${b('Aberta para a mesa','shield:open',shield.secret?'':'main')}</div>
 <div class="mm-tray">${FACES.map(f=>b('d'+f,'shield:die:'+f)).join('')}</div>
 <div class="mm-bar"><input id="mmFaces" type="number" min="2" max="1000" placeholder="Faces" aria-label="Dado com outras faces">${b('Somar este dado','shield:custom')}${b('-1','shield:flat:-1','small')}${b('+1','shield:flat:1','small')}${b('Limpar','shield:clear','small quiet')}</div>
 <input id="mmExpr" class="mm-expr" value="${esc(shield.expr)}" aria-label="Fórmula" placeholder="Ex.: 2d6 + 1d4 + 3" autocomplete="off">
 <div class="mm-grid mm-cond"><label>Para quê<input id="mmLabel" value="${esc(shield.label)}" placeholder="Percepção do Hollow"></label><label>DT (total)<input id="mmDt" type="number" value="${esc(shield.dt)}"></label><label>Repetir<input id="mmTimes" type="number" min="1" max="20" value="${esc(shield.times)}"></label></div>
 <label class="mm-check"><input type="checkbox" id="mmCrit" ${shield.crit?'checked':''}><span>Marcar crítico (par 6 ou mais) e falha crítica (dois 1)</span></label>
 <div class="mm-bar">${b('Rolar','shield:roll','main mm-big')}${b('Salvar como atalho','shield:save')}</div><p class="mm-note" id="mmShieldNote">${esc(shield.note)}</p></section>
 <section class="panel"><h2>Atalhos</h2><div class="mm-presets">${presets().map(x=>`<span>${b(x.name,'shield:preset:'+x.id)}${b('Remover','shield:delpreset:'+x.id,'small quiet')}</span>`).join('')||'<p class="mm-note">Escreva a fórmula, dê um nome em "Para quê" e salve.</p>'}</div></section>
 <section class="panel"><h2>Dados personalizados</h2><div class="mm-presets">${customDice().map(x=>`<span>${b(x.name,'shield:face:'+x.id)}${b('Remover','shield:delface:'+x.id,'small quiet')}</span>`).join('')}</div>
 <details><summary>Criar um dado com faces escritas</summary><div class="mm-cond"><label>Nome<input id="mmFaceName" placeholder="Reação do Hollow"></label><label>Faces, uma por linha (repita para pesar mais)<textarea id="mmFaceList" rows="5" placeholder="Ataca o mais fraco&#10;Recua&#10;Chama outros"></textarea></label>${b('Criar dado','shield:newface')}</div></details></section></div>
 <div><section class="panel" aria-live="polite"><h2>Resultado</h2><div id="mmShieldLast">${lastHtml()}</div></section>
 <section class="panel"><h2>Histórico do escudo</h2><ul class="mm-log" id="mmShieldLog">${logHtml()}</ul><div class="mm-bar">${b('Limpar histórico','shield:wipe','small quiet')}</div></section></div></div>
 <details class="mm-table-log"><summary>Registro de rolagens da mesa</summary>${A().rollsSection()}</details>`;
}
async function shieldAct(kind,arg){
 const input=$('#mmExpr');
 if(kind==='secret'||kind==='open'){shield.secret=kind==='secret';return A().render()}
 if(kind==='die'||kind==='custom'){const f=Number(kind==='die'?arg:$('#mmFaces').value);if(!(f>=2&&f<=1000))return toast('Faces inválidas','Use de 2 a 1000.',true);shield.expr=input.value=addDie(input.value,f);return}
 if(kind==='flat'){shield.expr=input.value=addFlat(input.value,Number(arg));return}
 if(kind==='clear'){shield.expr=input.value='';return input.focus()}
 if(kind==='roll')return rollShield(input.value,shield.label,shield.secret);
 if(kind==='preset'){const x=presets().find(y=>y.id===arg);return rollShield(x.expr,x.name,x.secret)}
 if(kind==='face')return rollCustom(arg);
 if(kind==='wipe'){shieldLog=[];shield.last=[];saveLog();return drawShield()}
 if(kind==='save'){
  try{engine().parse(input.value)}catch(e){return toast('Fórmula inválida',e.message,true)}
  presets().push({id:uid(),name:shield.label.trim()||input.value.trim(),expr:input.value.trim(),secret:shield.secret});
 }else if(kind==='newface'){
  const name=$('#mmFaceName').value.trim(),faces=$('#mmFaceList').value.trim();
  if(!name||faces.split('\n').filter(x=>x.trim()).length<2)return toast('Dado incompleto','Dê um nome e ao menos duas faces.',true);
  customDice().push({id:uid(),name,faces});
 }else if(kind==='delpreset')desk.data.caderno.presets=presets().filter(x=>x.id!==arg);
 else if(kind==='delface')desk.data.caderno.customDice=customDice().filter(x=>x.id!==arg);
 touch('caderno');A().render();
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
const sheetStats=s=>{const x=s.boss;if(!x.atk)return null;const die=k=>s.groups[Object.keys(GROUPS).find(g=>GROUPS[g].includes(k))];return {g:die(x.atk[0]),s:s.skills[x.atk[0]]||4,dg:die(x.def[0]),ds:s.skills[x.def[0]]||4,res:s.groups.Corpo,hierro:x.hierro||0,dmg:x.damage||'0'}};
function quantityHtml(s){
 const x=s.boss,g=x.group||{size:1,per:s.resources.vida.max,mode:'somado'};
 const alive=Math.max(0,Math.min(g.size,Math.ceil(s.resources.vida.current/g.per))),horde=g.mode==='horda';
 return `<div class="mm-bar mm-qty"><span>Inimigos nesta ficha</span>${b('-1','count:-1','small')}<strong>${g.size}</strong>${b('+1','count:1','small')}
 <select data-boss-mode aria-label="Como somar a Vida">${options([['somado','Vida inteira de cada um'],['horda','Horda do Livro II']],g.mode)}</select></div>
 ${g.size>1?`<p class="mm-note">${alive} de pé, ${g.per} de Vida por integrante, ${horde?Math.min(3,Math.ceil(alive/3)):alive} ataque(s) por rodada.</p>`:''}`;
}
function setQuantity(s,size,mode){
 const x=s.boss,old=x.group||{size:1,per:s.resources.vida.max,mode:'somado'},base=old.base||old.per;
 const per=mode==='horda'?4+2*(s.level-1):base,max=per*size,lost=s.resources.vida.max-s.resources.vida.current;
 s.resources.vida={current:Math.max(0,max-lost),max};
 x.group={size,per,mode,base};
}
function bossView(s){
 const x=s.boss,src=s.image||'';
 return `<div class="mm-boss"><header class="panel">${src?`<img src="${esc(src)}" alt="Retrato de ${esc(s.name)}">`:''}<div><h1>${esc(s.name)}</h1>${s.subtitle?`<p class="mm-epithet">${esc(s.subtitle)}</p>`:''}<p>${esc(THREATS[x.threat]?.[0]||'Boss')}, nível ${esc(s.level)}, ${esc(s.race||'')}${s.className?', '+esc(s.className):''}</p>
 ${x.atk?`<ul class="mm-facts"><li>Deslocamento ${esc(x.speed||'-')}, alcance ${esc(x.reach||'-')}</li><li>Ataque: Corpo e ${esc(x.atk[0])}, dano RA + ${esc(x.damage)}</li><li>Resistência: d${esc(s.groups.Corpo)}${x.hierro?' + d'+esc(x.hierro)+' de proteção':''}</li></ul>
 <div class="mm-bar">${b('Atacar','bossQuick:atk','small main')}${b('Defender','bossQuick:def','small')}${b('Resistir','bossQuick:res','small')}</div><output class="mm-out" id="mmQuickOut"></output>`:''}
 <div class="mm-bar">${b('Voltar às fichas','tab:fichas','quiet')}${b('Editar','bossEdit:'+s.id)}${b('Restaurar tudo','bossReset:'+s.id)}${b('Apagar','bossRemove:'+s.id,'quiet')}</div></div></header>
 <section class="panel">${quantityHtml(s)}<div class="mm-bars">${BARS.map(([k,n])=>`<div>${meter(s,k,n)}<div class="mm-bar"><input type="number" min="0" id="mmAmt-${k}" aria-label="Quanto em ${n}" placeholder="0">${b('Tirar',`res:${k}:-1`,'small')}${b('Recuperar',`res:${k}:1`,'small')}</div></div>`).join('')}</div>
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
  text=skill+': '+d(s.groups[g])+(s.skills[skill]?' e '+d(s.skills[skill]):'')+' (sem servidor)';
 }
 if(out)out.textContent=text;toast('Teste de '+s.name,text);
}

/* ---------- Bestiário ---------- */
// Segue o Livro II: pontos de grupo viram dados (1 a 5: d4 a d12), Vida 9 + 2x Corpo, Estabilidade 9 + 2x Mente,
// Alma 2 + Espírito, +6/+6/+2 por nível, Vitalidade, grau de arma e Batalha de Horda.
// [id, nome, família, [Corpo,Mente,Espírito], [ataque, dado], [defesa, dado], dano, proteção, deslocamento, alcance, poderes, conduta, Vida fixa, Alma fixa]
const BEASTS=[
 ['shrieker','Shrieker','Hollow',[1,2,3],['Precisão',6],['Destreza',4],'1d6+2',6,'2m','6m, corpo a corpo','Força bruta | 1d4 | Dano adicional no golpe.','Péssimo corredor, com força elevada e alcance maior.',27,5],
 ['hollow','Hollow comum','Hollow',[3,1,2],['Precisão',6],['Destreza',4],'+2',4,'6m','Corpo a corpo','Garras e presas | | Ataque corpo a corpo.','Segue a alma mais fraca ou ferida.'],
 ['voador','Hollow alado','Hollow',[2,2,2],['Destreza',6],['Destreza',6],'+2',0,'10m voando','Corpo a corpo','Rasante | 1d4 | Ataca e volta a subir.','Só desce para atacar.'],
 ['bruto','Hollow bruto','Hollow',[4,1,1],['Vigor',6],['Fortitude',6],'1d6+2',6,'4m','Corpo a corpo','Investida | | Derruba quem estiver no caminho.','Avança em linha reta, sem recuar.'],
 ['gillian','Gillian (Menos Grande)','Hollow',[5,1,4],['Liberação',8],['Fortitude',8],'1d10',8,'4m','8m','Cero | 2d6 | Disparo anunciado um turno antes.','Lento, enorme e pouco esperto.',60],
 ['recruta','Shinigami recruta','Shinigami',[2,2,2],['Precisão',4],['Destreza',4],'+2',0,'6m','Corpo a corpo','Hadō 4, Byakurai | 1d4 | Raio fino à distância.','Obedece ordens e hesita sozinho.'],
 ['patrulha','Shinigami de patrulha','Shinigami',[3,2,1],['Precisão',6],['Destreza',6],'+2',0,'6m','Corpo a corpo','Shunpo | | Reposiciona-se na cena.','Luta em dupla e pede reforço.'],
 ['assento','Oficial com assento','Shinigami',[2,2,2],['Precisão',8],['Destreza',8],'+2',4,'8m','Corpo a corpo','Shikai | 1d6 | Golpe com a Zanpakutō liberada.\nBakudō 1, Sai | | Prende os braços do alvo.','Estuda o adversário antes de liberar.'],
 ['kido','Especialista em Kidō','Shinigami',[1,2,3],['Liberação',8],['Instinto',6],'1d6',0,'6m','16m','Hadō 31, Shakkahō | 1d6 | Esfera de fogo.\nBakudō 4, Hainawa | | Corda que imobiliza.','Fica atrás da linha de frente.'],
 ['furtivo','Agente furtivo','Shinigami',[3,2,1],['Sigilo',8],['Destreza',8],'+2',0,'8m','Corpo a corpo','Golpe pelas costas | 1d6 | Só contra quem não o percebeu.','Some e espera a abertura.'],
 ['numeros','Arrancar de baixo escalão','Arrancar',[3,1,2],['Precisão',6],['Fortitude',6],'1d6',6,'8m','Corpo a corpo','Bala | 1d4 | Disparo rápido.','Arrogante, ataca de frente.'],
 ['soldat','Soldado Quincy','Quincy',[2,2,2],['Precisão',8],['Destreza',6],'1d6',0,'8m','16m','Hirenkyaku | | Recua sobre partículas espirituais.','Mantém distância e atira em grupo.'],
 ['fullbringer','Usuário de Fullbring','Humano',[2,2,2],['Manipulação',6],['Instinto',6],'1d4',0,'6m','Corpo a corpo','Objeto desperto | 1d4 | O item querido vira arma.','Defende o que é pessoal.'],
 ['modsoul','Mod Soul rebelde','Outro',[3,1,2],['Vigor',6],['Destreza',8],'+2',0,'10m','Corpo a corpo','Força aprimorada | 1d4 | Chute ou salto potente.','Provoca e foge quando apanha.']];
const VIT=[3,3,4,5,6,6,7];
const RANKS={peao:'Peão (sem Vitalidade)',comum:'Comum',elite:'Elite (Vitalidade em Vida)'};
const TRAITS={hierro:['Hierro reforçado','Proteção um passo maior'],veloz:['Veloz','Defesa um passo maior'],brutal:['Brutal','Dano +1d4']};
const ROMAN=['I','II','III','IV','V','VI','VII'];
const beast={level:1,rank:'comum',traits:new Set(),qty:1,mode:'separados',family:'',editing:null};
const fromRow=r=>({id:r[0],name:r[1],family:r[2],pts:r[3],atk:r[4],def:r[5],damage:r[6],hierro:r[7],speed:r[8],reach:r[9],powers:r[10],behaviour:r[11],vida:r[12]||0,alma:r[13]||0});
const pointsOf=die=>Math.max(1,DICE.indexOf(Number(die))+1);
// Criaturas salvas na primeira versão guardavam dados no lugar dos pontos.
const upgrade=c=>c.pts?c:{...c,pts:[c.corpo,c.mente,c.espirito].map(pointsOf),hierro:0,speed:'6m',reach:'Corpo a corpo'};
const customBeasts=()=>desk.data.caderno.creatures||=[];
const allBeasts=()=>customBeasts().map(upgrade).concat(BEASTS.map(fromRow));
const step=(die,n)=>DICE[Math.max(0,Math.min(4,DICE.indexOf(Number(die))+n))];
function tune(c){
 const L=beast.level,up=Math.floor((L-1)/2),t=k=>beast.traits.has(k),elite=beast.rank==='elite';
 const pts=c.pts.map(Number),main=pts.indexOf(Math.max(...pts));pts[main]=Math.min(5,pts[main]+up);
 const vit=beast.rank==='peao'?0:VIT[L-1],half=elite?vit:Math.ceil(vit/2);
 const grade=Math.ceil(L/2),hierro=c.hierro||t('hierro')?step(c.hierro||4,(t('hierro')&&c.hierro?1:0)):0;
 const out={...c,pts,corpo:pts[0]*2+2,mente:pts[1]*2+2,espirito:pts[2]*2+2,
  vida:c.vida?Number(c.vida)+6*(L-1)+(elite?3*vit:0):9+2*pts[0]+6*(L-1)+3*half,
  estabilidade:9+2*pts[1]+6*(L-1)+(elite?0:3*(vit-half)),
  alma:c.alma?Number(c.alma)+2*(L-1):2+pts[2]+2*(L-1),
  atk:[c.atk[0],step(c.atk[1],up+(elite?1:0))],def:[c.def[0],step(c.def[1],up+(t('veloz')?1:0))],hierro,
  damage:[String(c.damage).replace(/^\+/,''),grade>1?grade-1:'',t('brutal')?'1d4':''].filter(Boolean).join('+'),
  actions:elite?2:1,traits:[...beast.traits].map(k=>TRAITS[k][0])};
 out.list=String(c.powers||'').split('\n').filter(x=>x.trim()).map(line=>{const [name,dice='',...rest]=line.split('|').map(x=>x.trim());return {name,dice,description:rest.join(' | '),cost:0}});
 return out;
}
const groupOf=skill=>['corpo','mente','espirito'][Math.max(0,Object.values(GROUPS).findIndex(list=>list.includes(skill)))];
const resText=x=>`d${x.corpo}${x.hierro?' + d'+x.hierro+' de proteção':''}`;
function bestiarioTab(){
 if(beast.editing)return beastForm();
 const fams=[...new Set(allBeasts().map(c=>c.family))];
 const cards=allBeasts().filter(c=>!beast.family||c.family===beast.family).map(c=>{const x=tune(c),own=customBeasts().some(y=>y.id===c.id);return `<article class="panel mm-beast"><header><h3>${esc(x.name)}</h3><span>${esc(x.family)}${own?', sua criatura':''}</span></header>
  <dl><div><dt>Vida</dt><dd>${x.vida}</dd></div><div><dt>Estab.</dt><dd>${x.estabilidade}</dd></div><div><dt>Alma</dt><dd>${x.alma}</dd></div></dl>
  <p><b>Ataque</b> d${x[groupOf(x.atk[0])]} + d${x.atk[1]} (${esc(x.atk[0])}), dano RA + ${esc(x.damage)}<br><b>Resistência</b> ${resText(x)}<br><b>Deslocamento</b> ${esc(x.speed)}. <b>Alcance</b> ${esc(x.reach)}</p>
  <div class="mm-bar">${b('Pôr no combate','beastFight:'+c.id,'small main')}${b('Criar ficha','beastSheet:'+c.id,'small')}</div>
  <details><summary>Poderes e conduta</summary><p>Corpo d${x.corpo}, Mente d${x.mente}, Espírito d${x.espirito}. Defesa: ${esc(x.def[0])} d${x.def[1]}.</p><ul>${x.list.map(p=>`<li><b>${esc(p.name)}</b>${p.dice?' ('+esc(p.dice)+')':''}${p.description?': '+esc(p.description):''}</li>`).join('')}</ul><p>${esc(x.behaviour||'')}</p>
  <div class="mm-bar">${b(own?'Editar':'Copiar e editar','beastEdit:'+c.id,'small')}${own?b('Apagar','beastDelete:'+c.id,'small quiet'):''}</div></details></article>`}).join('');
 return `<section class="panel"><div class="mm-grid mm-cond"><label>Nível<select id="mmLevel">${options(ROMAN.map((r,i)=>[i+1,r]),beast.level)}</select></label><label>Porte<select id="mmRank">${options(Object.entries(RANKS),beast.rank)}</select></label><label>Quantos<input type="number" id="mmQty" min="1" max="40" value="${beast.qty}"></label><label>Vida<select id="mmMode">${options([['separados','Cada um com a sua'],['somado','Somada numa só barra'],['horda','Horda do Livro II']],beast.mode)}</select></label><label>Família<select id="mmFamily">${options([['','Todas']].concat(fams.map(f=>[f,f])),beast.family)}</select></label></div>
 <div class="mm-bar">${Object.entries(TRAITS).map(([k,v])=>`<label class="mm-check"><input type="checkbox" data-trait="${k}" ${beast.traits.has(k)?'checked':''}><span>${v[0]}<small>${v[1]}</small></span></label>`).join('')}</div>
 <div class="mm-bar">${b('Nova criatura','beastEdit:new')}${b('Ver combate','tab:combate','quiet')}</div></section><div class="mm-beasts">${cards}</div>`;
}
function beastForm(){
 const c=beast.editing;
 const f=(l,k,t='text',extra='')=>`<label>${l}<input type="${t}" data-beast="${k}" value="${esc(c[k]||'')}" ${extra}></label>`;
 const sel=(l,k,list,v)=>`<label>${l}<select data-beast="${k}">${options(list,v)}</select></label>`;
 const points=(l,i)=>sel(l+' (pontos)','pts.'+i,[1,2,3,4,5].map(n=>[n,n+' = d'+(n*2+2)]),c.pts[i]);
 const skill=(l,k)=>sel(l,k+'.0',Object.values(GROUPS).flat().map(n=>[n,n]),c[k][0])+sel('Dado de '+l.toLowerCase(),k+'.1',DICE.slice(0,5).map(n=>[n,'d'+n]),c[k][1]);
 return `<section class="panel mm-form"><h2>Criatura</h2><p class="mm-note">Valores de nível I. Vida e Alma em branco seguem a fórmula do Livro.</p><div class="mm-grid">${f('Nome','name')}${f('Família','family')}${points('Corpo',0)}${points('Mente',1)}${points('Espírito',2)}${f('Vida fixa','vida','number','min="0"')}${f('Alma fixa','alma','number','min="0"')}${skill('Ataque','atk')}${skill('Defesa','def')}${f('Dano (+2 ou 1d6+2)','damage')}${sel('Proteção natural','hierro',[[0,'Nenhuma']].concat(DICE.slice(0,5).map(n=>[n,'d'+n])),c.hierro)}${f('Deslocamento','speed')}${f('Alcance','reach')}</div>
 <label>Poderes, um por linha: nome | dados | efeito<textarea data-beast="powers" rows="5">${esc(c.powers)}</textarea></label><label>Como age<textarea data-beast="behaviour">${esc(c.behaviour)}</textarea></label>
 <div class="mm-bar">${b('Salvar criatura','beastSave','main')}${b('Cancelar','beastCancel')}</div></section>`;
}
const tagOf=()=>(beast.level>1?' '+ROMAN[beast.level-1]:'')+(beast.rank==='comum'?'':beast.rank==='elite'?' elite':' peão');
function toCombat(c){
 const x=tune(c),n=Math.max(1,Math.min(40,beast.qty));
 const stats={g:x[groupOf(x.atk[0])],s:x.atk[1],dg:x[groupOf(x.def[0])],ds:x.def[1],res:x.corpo,hierro:x.hierro,dmg:x.damage,info:`Desloca ${x.speed}, alcance ${x.reach}. Resistência ${resText(x)}.`};
 const note=x.traits.join(', ');
 if(beast.mode!=='separados'&&n>1){
  const per=beast.mode==='horda'?4+2*(beast.level-1):x.vida;
  addFighter({name:`${beast.mode==='horda'?'Horda de ':''}${x.name}${tagOf()} (${n})`,hp:per*n,note,stats,group:{per,size:n,mode:beast.mode}});
 }else for(let i=1;i<=n;i++){const same=combat().list.filter(y=>y.beast===c.id).length;addFighter({beast:c.id,name:x.name+tagOf()+(n>1||same?' '+(same+1):''),hp:x.vida,note,stats})}
 touch('combate');toast('No combate',n+' de '+x.name+'.');
}
const d=f=>{const limit=Math.floor(4294967296/f)*f,box=new Uint32Array(1);do{crypto.getRandomValues(box)}while(box[0]>=limit);return box[0]%f+1};
function pair(g,s){
 const a=d(g),z=d(s),crit=a===z&&a>=6,fail=a===1&&z===1;
 return {ra:fail?1:crit?a*2:Math.max(a,z),text:`${a} e ${z}${crit?', crítico':fail?', falha crítica':''}`};
}
function quick(x,kind){
 const s=x.stats;
 if(kind==='res'){const a=d(s.res),z=s.hierro?d(s.hierro):0;return `Resistência ${a+z}${z?' ('+a+' + '+z+' de proteção)':''}`}
 if(kind==='def'){const r=pair(s.dg,s.ds);return `Defesa RA ${r.ra} (${r.text})`}
 const r=pair(s.g,s.s);let total=r.ra;const extra=[];
 for(const part of String(s.dmg).split('+')){const m=part.trim().match(/^(\d*)d(\d+)$/i);if(m)for(let i=0;i<Math.min(20,Number(m[1]||1));i++){const v=d(Number(m[2]));extra.push(v);total+=v}else{total+=Number(part)||0}}
 return `Ataque RA ${r.ra} (${r.text}), dano-base ${total}${extra.length?' (dados de dano: '+extra.join(', ')+')':''}`;
}
function beastSheet(c){
 const x=tune(c),s=bossBase(),n=Math.max(1,Math.min(40,beast.qty));
 Object.assign(s,{name:x.name+tagOf(),level:beast.level,race:String(x.family).slice(0,40),subtitle:'',abilities:x.list,className:''});
 s.resources={vida:{current:x.vida,max:x.vida},estabilidade:{current:x.estabilidade,max:x.estabilidade},alma:{current:x.alma,max:x.alma}};
 Object.assign(s.groups,{Corpo:x.corpo,Mente:x.mente,Espírito:x.espirito});
 for(const k of Object.values(GROUPS).flat())s.skills[k]=4;
 s.skills[x.atk[0]]=x.atk[1];s.skills[x.def[0]]=x.def[1];
 Object.assign(s.boss,{threat:'inimigo',actions:x.actions,atk:x.atk,def:x.def,damage:x.damage,hierro:x.hierro,speed:x.speed,reach:x.reach,tactics:[x.behaviour,x.traits.length?'Traços: '+x.traits.join(', '):''].filter(Boolean).join('\n')});
 if(n>1)setQuantity(s,n,beast.mode==='horda'?'horda':'somado');
 draft=s;drawBoss();
}
function beastAct(name,arg){
 const c=allBeasts().find(x=>x.id===arg);
 if(name==='beastFight')return toCombat(c);
 if(name==='beastSheet')return beastSheet(c);
 if(name==='beastCancel')beast.editing=null;
 else if(name==='beastEdit'){
  const own=customBeasts().find(x=>x.id===arg);
  beast.editing=own?clone(upgrade(own)):c?{...clone(c),id:uid(),name:c.name+' (minha)'}:{id:uid(),name:'',family:'Hollow',pts:[2,2,2],vida:0,alma:0,atk:['Precisão',4],def:['Destreza',4],damage:'+2',hierro:0,speed:'6m',reach:'Corpo a corpo',powers:'',behaviour:''};
 }else if(name==='beastSave'){
  const e=beast.editing;if(!e.name.trim())return toast('Falta o nome','Dê um nome à criatura.',true);
  const list=customBeasts(),i=list.findIndex(x=>x.id===e.id);if(i<0)list.unshift(e);else list[i]=e;
  beast.editing=null;touch('caderno');
 }else if(name==='beastDelete')return A().confirmSite('Apagar criatura','Apagar "'+c.name+'" do bestiário?',()=>{desk.data.caderno.creatures=customBeasts().filter(x=>x.id!==arg);touch('caderno');A().render()});
 A().render();
}
function beastInput(el){
 const [k,i]=el.dataset.beast.split('.'),c=beast.editing;
 if(k==='pts')c.pts[i]=Number(el.value);
 else if(i!==undefined)c[k][i]=i==='1'?Number(el.value):el.value;
 else c[k]=['vida','alma','hierro'].includes(k)?Math.max(0,Math.trunc(Number(el.value)||0)):el.value;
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
 if(name==='shield')return shieldAct(arg,arg2);
 switch(name){
  case'quick':{const x=c.list.find(y=>y.id===arg2);x.last=quick(x,arg);break}
  case'palette':return palette();
  case'hit':{const x=c.list.find(y=>y.id===arg),n=Math.abs(Number($('#mmDmg-'+arg).value)||0);if(!n)return;x.hp=Math.max(0,(Number(x.hp)||0)-n);touch('combate');break}
  case'bossQuick':{$('#mmQuickOut').textContent=quick({stats:sheetStats(s)},arg);return}
  case'count':{const size=Math.max(1,Math.min(40,(s.boss.group?.size||1)+Number(arg)));setQuantity(s,size,s.boss.group?.mode||'somado');return saveSheet()}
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
  case'noteNew':{const type=$('#mmNewType').value;reading=false;noteFilter='';newPage({type,body:TEMPLATES[type]});A().render();return $('#mmNoteTitle')?.focus()}
  case'note':desk.data.caderno.current=arg;store();break;
  case'noteMode':reading=!reading;break;
  case'notePin':p.pinned=!p.pinned;touch('caderno');break;
  case'noteDup':newPage({type:p.type,title:p.title+' (cópia)',body:p.body});break;
  case'noteDelete':return A().confirmSite('Apagar página','Apagar "'+(p.title||'Sem título')+'" do caderno?',()=>{const cad=desk.data.caderno;cad.pages=cad.pages.filter(x=>x.id!==p.id);cad.current='';touch('caderno');A().render()});
  case'noteExport':return download(`caderno-${stamp()}.json`,JSON.stringify({formato:'arquivo-caderno',pages:desk.data.caderno.pages,creatures:customBeasts()},null,1));
  case'bossAdd':if(arg==='phases')draft.boss.phases.push({name:'',trigger:'',text:''});else draft.abilities.push({name:'',cost:0,dice:'',description:''});return drawBoss();
  case'bossDel':(arg==='phases'?draft.boss.phases:draft.abilities).splice(Number(arg2),1);return drawBoss();
  case'bossNoImage':draft.image='';return drawBoss();
  case'bossSave':return saveBoss();
  case'bossCancel':draft=null;return A().closeModal();
  case'bossEdit':return editBoss(arg);
  case'bossReset':{const t=find(arg);return A().confirmSite('Restaurar boss','Encher as barras, limpar condições, ações e voltar à primeira fase?',()=>{Object.values(t.resources).forEach(r=>r.current=r.max);t.boss.used=0;t.conditions=[];t.boss.used=0;t.boss.phase=0;saveSheet()})}
  case'bossRemove':{const t=find(arg);return A().confirmSite('Apagar boss','Apagar "'+t.name+'" de vez?',()=>{const list=sheets();list.splice(list.indexOf(t),1);A().save();A().setAdmin('fichas')})}
  case'res':{const r=s.resources[arg],n=Math.abs(Number($('#mmAmt-'+arg).value)||0);if(!n)return toast('Informe o valor','Digite quanto tirar ou recuperar.',true);r.current=Math.round(Math.min(r.max,Math.max(0,r.current+n*Number(arg2)))*100)/100;return saveSheet()}
  case'action':{const i=Number(arg);s.boss.used=i<0?0:s.boss.used===i+1?i:i+1;return saveSheet()}
  case'phase':s.boss.phase=Number(arg);return saveSheet();
  case'power':{const a=s.abilities[Number(arg2)],out=$('#mmRollOut');try{const r=await runExpression(a.dice,arg==='hidden');out.textContent=a.name+': '+r.total+' ('+r.dice.map(x=>x.value).join(', ')+')'}catch(e){out.textContent=e.message}return}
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
 else if(t.id==='mmExpr')shield.expr=t.value;
 else if(t.id==='mmLabel')shield.label=t.value;
 else if(t.id==='mmDt')shield.dt=t.value;
 else if(t.id==='mmTimes')shield.times=t.value;
 else if(t.dataset.boss&&draft&&t.tagName!=='SELECT')bossInput(t);
 else if(t.id==='mmNoteTitle'||t.id==='mmNoteBody'){const p=pageById(desk.data.caderno.current);p[t.id==='mmNoteTitle'?'title':'body']=t.value;p.updated=Date.now();touch('caderno');if(t.id==='mmNoteTitle')$('.mm-pages').innerHTML=noteList()}
 else if(t.id==='mmNoteSearch'){noteFilter=t.value;$('.mm-pages').innerHTML=noteList()}
});
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.id==='importFile'){const f=t.files[0],box=$('#importInput');if(f&&box)box.value=await f.text();return}
 if(!isMaster())return;
 if(t.id==='mmCrit'){shield.crit=t.checked;return}
 if(t.id==='mmLevel'){beast.level=Number(t.value);return A().render()}
 if(t.id==='mmRank'){beast.rank=t.value;return A().render()}
 if(t.id==='mmMode'){beast.mode=t.value;return}
 if(t.hasAttribute('data-boss-mode')){const s=find(A().sheetOnPage);setQuantity(s,s.boss.group?.size||1,t.value);return saveSheet()}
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
 else if(t.dataset.combat){const [field,id]=t.dataset.combat.split(':'),x=combat().list.find(y=>y.id===id);x[field]=field==='note'?t.value:Number(t.value)||0;touch('combate');if((x.group||x.horde)&&field==='hp')A().render()}
 else if(t.dataset.check){const [id,n]=t.dataset.check.split(':'),p=pageById(id);let i=0;p.body=p.body.replace(/^(\s*- \[)( |x)(\])/gim,(m,a,v,z)=>i++===Number(n)?a+(t.checked?'x':' ')+z:m);p.updated=Date.now();touch('caderno')}
 else if(t.hasAttribute('data-boss-cond')){const s=find(A().sheetOnPage);s.conditions=t.value.split(',').map(x=>x.trim()).filter(Boolean);A().save()}
});
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&isMaster()){e.preventDefault();palette()}
 else if(e.key==='Enter'&&e.target.id==='mmExpr'){e.preventDefault();act('shield:roll')}
 else if(e.key==='Enter'&&e.target.matches('[data-mestre-search]'))e.target.parentElement.querySelector('.mm-hit')?.click();
});

window.ARQUIVO_MESTRE={nav,known:KNOWN,section,bossView,editBoss,importDialog};
})();
