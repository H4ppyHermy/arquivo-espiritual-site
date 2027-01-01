/* Assistentes da ficha: modo automático/manual, dano, descanso, Morte, Acorrentado e Esgotamento. */
(function(global){
 'use strict';
 const api=global.ARQUIVO_INTERNAL,engine=global.ARQUIVO_CBB_ENGINE,rules=global.ARQUIVO_FICHA_SISTEMA;
 if(!api||!engine||!rules)return;
 const E=api.esc,KEYS=['vida','estabilidade','alma'];
 const NAME={vida:'Vida',estabilidade:'Estabilidade',alma:'Alma'};
 const GROUP_OF={vida:'Corpo',estabilidade:'Mente',alma:'Espírito'};
 const DICE=[4,6,8,10,12,20];
 const RISK=[4,8,12,16,19];
 const CONDITIONS=[
  ['Física',[['Derrubado','−1 passo na defesa. Levantar gasta metade do movimento.'],['Agarrado','Não se afasta de quem segura. Escapar: ação principal e Clash.'],['Imobilizado','Não se desloca nem faz ações que dependam dos movimentos presos.'],['Atordoado','−1 passo em tudo e sem reações até o próximo Desfecho.'],['Exausto','−1 passo em Corpo e movimento pela metade.'],['Fragilizado','−1 passo na proteção mais forte (ou na resistência natural).'],['Pressionado','I: sem comprometer. II: sem Ação Completa. III: resistência pela metade.']]],
  ['Sentidos',[['Ofuscado','−1 passo no que depende da visão.'],['Cego','−2 passos no que depende da visão.'],['Insensível','−1 passo no que depende do sentido afetado.'],['Desorientado','−1 passo em ataques e defesas; movimento pela metade.'],['Iludido','Percepção manipulada pelo efeito.']]],
  ['Mente e alma',[['Amedrontado','Rola um Dado de Pavor junto dos testes.'],['Confuso','−1 passo em Mente.'],['Provocado','−1 passo ao atacar quem não provocou você.'],['Silenciado','Sem habilidades que dependam da manifestação bloqueada.'],['Suprimido','−1 passo em Espírito.'],['Dominado','Decisões influenciadas por outro.']]]
 ];
 const find=id=>api.db.sheets.find(s=>s.id===id)||null;
 const current=()=>find(api.currentSheet);
 const manual=s=>s?.automationEnabled===false;
 const sync=()=>global.ARQUIVO_SYNC;
 const online=()=>!!sync()?.state?.enabled&&!!sync()?.state?.identity?.id;
 const num=v=>Number.isFinite(Number(v))?Number(v):0;
 const has=(s,name)=>engine.normalizedConditions(s).has(name.toLocaleLowerCase('pt-BR'));
 const sceneOf=s=>num(api.db?.site?.liveCombat?.enabled?api.db.site.liveCombat.scene:s.combat?.scene)||1;
 const phaseKey=(s,k)=>[s.id,sceneOf(s),num(s.combat?.round)||1,api.db?.site?.liveCombat?.enabled?api.db.site.liveCombat.phase:s.combat?.phase,k].join('|');
 /* Contadores de cena: zeram quando a cena muda. */
 function assist(s){
  s.abilityRuntime??={};
  let a=s.abilityRuntime.assist;
  if(!a||typeof a!=='object')a=s.abilityRuntime.assist={scene:sceneOf(s),mortes:0,emMorte:false,riscos:0,elos:0,esgotamento:0};
  if(a.scene!==sceneOf(s))Object.assign(a,{scene:sceneOf(s),mortes:0,emMorte:false,riscos:0,elos:0});
  if(num(s.resources?.vida?.current)>0)a.emMorte=false;
  if(num(s.resources?.alma?.current)>=1)a.esgotamento=0;
  return a;
 }
 function penalties(sheet,group,skill,context){
  if(!sheet||manual(sheet))return [];
  const own=global.ARQUIVO_FICHA_PROPRIO?.modifiers(sheet,group,skill,context)||[];
  const a=sheet.abilityRuntime?.assist;if(!a)return own;
  const out=[...own],sameScene=a.scene===sceneOf(sheet);
  if(group==='Espírito'&&sameScene&&num(a.elos)>=1)out.push({name:'Fissura (Elo rompido)',steps:-1});
  const tired={1:'Corpo',2:'Mente',3:'Espírito'}[a.esgotamento];
  if(tired===group&&num(sheet.resources?.alma?.current)<1)out.push({name:'Esgotamento',steps:-1});
  return out;
 }
 function allowed(s){
  if(!s||!api.canEditSheet(s.id)){api.toast('Somente leitura','Esta ficha não está ligada à sua chave.',true);return false}
  return true;
 }
 /* Grava. "full" cobre máximos, dados e nível, que o salvamento rápido do jogador não leva. */
 let fullTimer=null,fullSheet=null;
 async function pushFull(){
  const s=find(fullSheet);fullTimer=null;
  if(!s||api.master()||!online())return;
  try{
   await sync().state.pending?.catch?.(()=>{});
   const saved=await sync().saveOwnedSheet(JSON.parse(JSON.stringify(s)));
   const i=api.db.sheets.findIndex(x=>x.id===s.id);
   if(saved&&saved.id&&i>=0)api.db.sheets[i]=saved;
  }catch(e){api.toast('Não foi salvo no servidor',String(e?.message||e),true)}
 }
 function persist(s,full=false){
  if(api.save()===false)return false;
  if(s.abilityRuntime?.assist)global.ARQUIVO_FICHA_SYNC?.send(s.id,'assist',s.abilityRuntime.assist);
  if(full){fullSheet=s.id;clearTimeout(fullTimer);fullTimer=setTimeout(pushFull,800)}
  return true;
 }
 const redraw=()=>{
  const y=global.scrollY;api.render();global.scrollTo?.(0,y);
 };
 function commit(s,full){if(persist(s,full))redraw()}
 function randomDie(faces){
  const box=new Uint32Array(1),limit=Math.floor(4294967296/faces)*faces;
  do{global.crypto.getRandomValues(box)}while(box[0]>=limit);
  return box[0]%faces+1;
 }
 async function roll(count,faces){
  if(online()&&sync().rollFree){
   const r=await sync().rollFree(count,faces,false,[]);
   const values=(r?.dice||[]).map(d=>num(d.value));
   if(values.length!==count)throw Error('O servidor não devolveu os dados.');
   return values;
  }
  return Array.from({length:count},()=>randomDie(faces));
 }
 /* Críticos do Livro I para os dois dados de um teste. */
 function evaluate(dice){
  const values=dice.map(d=>d.value);
  if(values.filter(v=>v===1).length>=2)return {rt:1,ra:1,rb:1,special:'FALHA CRÍTICA'};
  const crit=values.length>=2&&values[0]===values[1]&&values[0]>=6;
  const out=crit?values.map(v=>v*2):values;
  return {rt:out.reduce((n,v)=>n+v,0),ra:Math.max(...out),rb:Math.min(...out),special:crit?'CRÍTICO MÁXIMO':''};
 }
 async function testSkill(s,skill){
  if(online()&&sync().cbbRoll&&!manual(s)){
   const p=engine.previewSkill(s,skill,'geral',0,0,{});
   const r=await sync().cbbRoll({p_sheet_id:s.id,p_kind:'teste',p_skill:skill,p_context:'geral',p_reaction:false,
    p_group_steps:p.submittedGroup||0,p_skill_steps:p.submittedSkill,p_pool:[],p_resource:null,p_flat:0,p_attack_id:null,p_manual_ra:0,p_fear:null,p_hollow:null});
   const x=engine.rollSummary(r);
   return {rt:x.rt,ra:x.ra,rb:x.rb,special:x.special,text:x.dice.join(' · '),verified:true};
  }
  const p=manual(s)?{groupDie:num(s.groups?.[engine.groupOf(skill)])||4,skillDie:num(s.skills?.[skill]??4)}:engine.previewSkill(s,skill,'geral',0,0,{});
  if(!p.skillDie)throw Error('Ineficiência em '+skill+': falha automática, sem rolagem.');
  let dice=null;
  const engineFree=global.ARQUIVO_FREE_ROLL;
  if(online()&&engineFree?.remote){
   const r=await engineFree.remote(engineFree.parse('1d'+p.groupDie+' + 1d'+p.skillDie),[]);
   if(r)dice=r.dice.map(d=>({faces:d.sides,value:d.value}));
  }
  if(!dice){dice=[];for(const faces of [p.groupDie,p.skillDie])dice.push({faces,value:(await roll(1,faces))[0]})}
  return {...evaluate(dice),text:dice.map(d=>'d'+d.faces+': '+d.value).join(' · '),verified:online()};
 }

 /* ---------- Modo ---------- */
 async function setMode(s,toManual){
  if(!allowed(s)||manual(s)===toManual)return;
  if(online()){
   const r=await sync().cbbAction({p_sheet_id:s.id,p_action:'toggleAutomation',p_ability_index:null,p_resource:null,p_value:null,p_exposure:null});
   if(!r?.ok)throw Error('O servidor não confirmou a troca de modo.');
   s.automationEnabled=r.automationEnabled;
  }else{s.automationEnabled=!toManual;persist(s)}
  if(!toManual&&rules.enabled(s)){
   // Grupos e máximos voltam ao cálculo mesmo com pendências; elas aparecem no Resumo.
   rules.prepare(s);
   const p=rules.plan(s);
   for(const k of KEYS){
    const max=Math.max(0,p.maxima[k]);
    s.resources[k].max=max;s.resources[k].current=Math.min(num(s.resources[k].current),max);
   }
   persist(s,true);
  }
  redraw();
  api.toast(toManual?'Modo manual':'Modo automático',toManual?'Você digita os valores. Nada é recalculado.':'A ficha voltou a calcular pelos livros.');
 }
 function askMode(toManual){
  const s=current();if(!s||manual(s)===toManual||!allowed(s))return;
  const run=()=>setMode(s,toManual).catch(e=>api.toast('Modo não alterado',String(e?.message||e),true));
  if(!toManual&&rules.enabled(s))api.confirmSite('Voltar ao automático?','Grupos e máximos voltam a ser calculados pelos livros. Valores que você digitou diferentes do cálculo serão substituídos.',run);
  else run();
 }

 /* ---------- Janela própria ---------- */
 let host=null,back=null;
 function close(){host?.remove();host=null;document.body.classList.remove('ae-assist-open');back?.focus?.();back=null}
 function open(title,body){
  close();back=document.activeElement;
  host=document.createElement('div');host.className='ae-assist';
  host.innerHTML='<div class="ae-assist-box" role="dialog" aria-modal="true" aria-label="'+E(title)+'">'+
   '<header><h2>'+E(title)+'</h2><button type="button" data-assist="close" aria-label="Fechar">✕</button></header>'+
   '<div class="ae-assist-body">'+body+'</div></div>';
  document.body.appendChild(host);document.body.classList.add('ae-assist-open');
  host.querySelector('input,select,button:not([data-assist="close"])')?.focus({preventScroll:true});
 }
 const q=sel=>host?.querySelector(sel);
 const option=(v,t,sel)=>'<option value="'+E(v)+'"'+(String(v)===String(sel)?' selected':'')+'>'+E(t)+'</option>';

 /* ---------- Sofri dano ---------- */
 const resist=new Map();
 function openDamage(){
  const s=current();if(!s||!allowed(s))return;
  const pressed=num(s.combat?.cbb?.pressureLevel||s.combat?.pressureLevel)>=3;
  open('Sofri dano',
   '<div class="ae-assist-row"><label>Dano-base recebido<input type="number" id="aeDmg" min="0" max="999" inputmode="numeric" placeholder="0"></label>'+
   '<label>Atinge<select id="aeDmgRes">'+KEYS.map(k=>option(k,NAME[k],'vida')).join('')+'</select></label></div>'+
   '<div class="ae-assist-step"><p id="aeResHint"></p><div class="ae-assist-row"><label>Resistência<input type="number" id="aeRes" min="0" max="99" inputmode="numeric" value="0"></label>'+
   '<button type="button" data-assist="rollRes">Rolar resistência</button></div></div>'+
   '<div class="ae-assist-row"><label>Proteção (só a melhor)<input type="number" id="aeProt" min="0" max="99" value="'+num(global.ARQUIVO_FICHA_PROPRIO?.protection(s))+'"></label>'+
   '<label>Blindagem gasta<input type="number" id="aeArmor" min="0" max="99" value="0"></label></div>'+
   '<label class="ae-assist-check"><input type="checkbox" id="aeP3"'+(pressed?' checked':'')+'> Estou Pressionado III (resistência e proteção pela metade)</label>'+
   '<output id="aeDmgOut" class="ae-assist-out"></output>'+
   '<button type="button" class="ae-assist-main" data-assist="applyDamage">Aplicar na ficha</button>');
  damagePreview();
 }
 function damageCalc(){
  const s=current(),k=q('#aeDmgRes').value;
  const dmg=Math.max(0,Math.floor(num(q('#aeDmg').value)));
  let soak=Math.max(0,num(q('#aeRes').value))+Math.max(0,num(q('#aeProt').value));
  const half=q('#aeP3').checked;if(half)soak=Math.ceil(soak/2);
  const armor=Math.max(0,num(q('#aeArmor').value));
  const taken=Math.max(0,dmg-soak-armor),before=num(s.resources?.[k]?.current);
  return {s,k,dmg,soak,half,armor,taken,before,after:Math.max(0,before-taken)};
 }
 function damagePreview(){
  if(!q('#aeDmgOut'))return;
  const c=damageCalc(),g=GROUP_OF[c.k];
  q('#aeResHint').textContent='Contra dano em '+NAME[c.k]+' você resiste com '+g+' (d'+num(c.s.groups?.[g]||4)+'). Vale uma rolagem por recurso em cada fase.';
  q('#aeDmgOut').innerHTML='<span>'+c.dmg+' de dano − '+c.soak+' resistidos'+(c.armor?' − '+c.armor+' de Blindagem':'')+'</span>'+
   '<strong>Perde '+c.taken+'</strong><span>'+NAME[c.k]+': '+c.before+' → '+c.after+'</span>';
 }
 async function rollResistance(button){
  const c=damageCalc(),key=phaseKey(c.s,c.k);
  let value=resist.get(key);
  if(value===undefined){
   button.disabled=true;
   try{
    const g=GROUP_OF[c.k];let faces=num(c.s.groups?.[g])||4;
    if(has(c.s,'Fragilizado')&&!num(q('#aeProt').value))faces=engine.stepDie(c.s,faces,-1);
    value=(await roll(1,faces))[0];resist.set(key,value);
   }finally{button.disabled=false}
  }else api.toast('Resistência desta fase','Você já rolou '+value+'; o mesmo resultado vale para este golpe.');
  if(q('#aeRes')){q('#aeRes').value=value;damagePreview()}
 }
 function applyDamage(){
  const c=damageCalc();if(!allowed(c.s))return;
  if(!c.dmg){api.toast('Informe o dano','Digite o dano-base que o mestre anunciou.',true);return}
  c.s.resources[c.k].current=c.after;
  if(c.k==='vida'&&c.after>0)assist(c.s).emMorte=false;
  close();commit(c.s);
  api.toast(NAME[c.k]+' atualizada',c.before+' → '+c.after);
 }

 /* ---------- Descanso ---------- */
 const ACTIVITY={'':'Nenhuma',vida:'Tratamento (+1 dado de Vida)',estabilidade:'Recomposição (+1 dado de Estabilidade)',alma:'Meditação (+1 dado de Alma)'};
 function restPlan(s,kind,activity){
  const short=kind==='breve',used=num(s.restCount);
  const base=short?{vida:2,estabilidade:2,alma:1}:{vida:4,estabilidade:4,alma:2};
  return KEYS.map(k=>{
   let faces=num(s.groups?.[GROUP_OF[k]])||4;
   if(short&&used===1)faces=engine.stepDie(s,faces,-1);
   return {k,faces,count:base[k]+(activity===k?1:0)};
  });
 }
 function openRest(){
  const s=current();if(!s||!allowed(s))return;
  const ex=Object.entries({defensiva:'Defensiva',ofensiva:'Ofensiva',espiritual:'Espiritual'}).filter(([k])=>num(s.exposures?.[k])>0);
  const conds=s.conditions||[];
  open('Descansar',
   '<div class="ae-assist-row"><label>Tipo<select id="aeRestKind">'+option('breve','Descanso Breve',num(s.restCount)>=2?'completo':'breve')+option('completo','Descanso Completo',num(s.restCount)>=2?'completo':'breve')+'</select></label>'+
   '<label>Atividade<select id="aeRestAct">'+Object.entries(ACTIVITY).map(([v,t])=>option(v,t,'')).join('')+'</select></label></div>'+
   '<p id="aeRestInfo"></p><ul class="ae-assist-dice" id="aeRestDice"></ul>'+
   (ex.length?'<label id="aeRestExWrap">Exposição que o Descanso Breve reduz em um nível<select id="aeRestEx">'+ex.map(([k,n])=>option(k,n+' (nível '+num(s.exposures[k])+')')).join('')+'</select></label>':'')+
   (conds.length?'<fieldset id="aeRestConds"><legend>Condições que o Descanso Completo encerra (desmarque as persistentes)</legend>'+conds.map((c,i)=>'<label class="ae-assist-check"><input type="checkbox" data-rest-cond="'+i+'"'+(global.ARQUIVO_FICHA_PROPRIO?.keepOnRest(s,c)?'':' checked')+'> '+E(c)+'</label>').join('')+'</fieldset>':'')+
   '<button type="button" class="ae-assist-main" data-assist="applyRest">Rolar e recuperar</button>');
  restPreview();
 }
 function restPreview(){
  if(!q('#aeRestKind'))return;
  const s=current(),kind=q('#aeRestKind').value,used=num(s.restCount),blocked=kind==='breve'&&used>=2;
  q('#aeRestInfo').textContent=kind==='completo'?'Elimina todas as Exposições e libera de novo os dois Descansos Breves.':
   blocked?'Você já fez dois Descansos Breves. Agora é preciso um Descanso Completo.':
   used===1?'Segundo Descanso Breve: todos os dados caem um passo.':'Primeiro Descanso Breve: dados integrais.';
  q('#aeRestDice').innerHTML=restPlan(s,kind,q('#aeRestAct').value).map(p=>'<li><span>'+NAME[p.k]+' '+num(s.resources?.[p.k]?.current)+' / '+num(s.resources?.[p.k]?.max)+'</span><strong>'+p.count+'d'+p.faces+'</strong></li>').join('');
  q('[data-assist="applyRest"]').disabled=blocked;
  if(q('#aeRestExWrap'))q('#aeRestExWrap').hidden=kind!=='breve';
  if(q('#aeRestConds'))q('#aeRestConds').hidden=kind!=='completo';
 }
 async function applyRest(button){
  const s=current();if(!s||!allowed(s))return;
  const kind=q('#aeRestKind').value,plan=restPlan(s,kind,q('#aeRestAct').value);
  const exposure=q('#aeRestEx')?.value;
  const drop=new Set([...host.querySelectorAll('[data-rest-cond]:checked')].map(n=>num(n.dataset.restCond)));
  button.disabled=true;
  const results=[];
  for(const p of plan)results.push({...p,values:await roll(p.count,p.faces)});
  const lines=results.map(r=>{
   const res=s.resources[r.k],before=num(res.current),sum=r.values.reduce((n,v)=>n+v,0),max=num(res.max);
   res.current=before>=max?before:Math.min(max,before+sum);
   return '<li><span>'+NAME[r.k]+' ('+r.values.join(' + ')+')</span><strong>'+before+' → '+res.current+'</strong></li>';
  }).join('');
  s.exposures??={};
  if(kind==='completo'){
   s.restCount=0;Object.assign(s.exposures,{defensiva:0,ofensiva:0,espiritual:0});
   s.conditions=(s.conditions||[]).filter((_,i)=>!drop.has(i));
  }else{
   s.restCount=num(s.restCount)+1;
   if(exposure)s.exposures[exposure]=Math.max(0,num(s.exposures[exposure])-1);
  }
  global.ARQUIVO_FICHA_PROPRIO?.rest(s,kind);
  assist(s);persist(s);redraw();
  if(q('.ae-assist-body'))q('.ae-assist-body').innerHTML='<p>Descanso concluído.</p><ul class="ae-assist-dice">'+lines+'</ul><button type="button" class="ae-assist-main" data-assist="close">Fechar</button>';
 }

 /* ---------- Morte, Acorrentado, Esgotamento ---------- */
 const lastNote=new Map();
 async function runAssist(kind,arg){
  const s=current();if(!s||!allowed(s))return;
  const a=assist(s),note=t=>lastNote.set(s.id+':'+kind,t);
  if(kind==='morte'){
   if(!a.emMorte){a.mortes++;a.emMorte=true}
   const limit=7+2*(a.mortes-1),r=await testSkill(s,arg);
   const ok=r.special==='CRÍTICO MÁXIMO'||r.rt>=limit;
   if(ok){s.resources.vida.current=1;a.emMorte=false;note(arg+': RT '+r.rt+' contra '+limit+'. Você voltou com 1 de Vida.')}
   else note(arg+': RT '+r.rt+' contra '+limit+'. Falhou: role agora o Risco de Morte.');
   a.precisaRisco=!ok;
  }else if(kind==='risco'){
   if(!a.emMorte){a.mortes++;a.emMorte=true}
   const band=RISK[Math.min(a.riscos,4)],value=(await roll(1,20))[0];a.riscos++;a.precisaRisco=false;
   note('d20: '+value+' (letal de 1 a '+band+'). '+(value<=band?'Morte definitiva.':'Sobreviveu com 0 de Vida. Repita no Desfecho da próxima rodada.'));
  }else if(kind==='elo'){
   const r=await testSkill(s,arg),ok=r.special==='CRÍTICO MÁXIMO'||r.rt>=10;
   if(ok){s.resources.estabilidade.current=1;note(arg+': RT '+r.rt+' contra 10. Recuperou 1 de Estabilidade.')}
   else{
    const after=a.elos+1;a.elos=Math.min(3,after);
    let text=arg+': RT '+r.rt+' contra 10. Falhou. ';
    if(after>=3){const v=(await roll(1,20))[0];text+=(after===3?'Ruptura, o terceiro Elo se partiu. ':'Nova verificação. ')+'d20: '+v+(v<=4?', colapso da alma: morte.':', você resiste.')}
    else text+=after===1?'Fissura: −1 passo em Espírito.':'Supressão: sem habilidades que gastem Alma.';
    note(text);
   }
  }else if(kind==='esgotamento'){
   const v=(await roll(1,4))[0];a.esgotamento=v;
   note('d4: '+v+'. '+['','−1 passo nas perícias de Corpo.','−1 passo nas perícias de Mente.','−1 passo nas perícias de Espírito.','Nenhuma penalidade adicional.'][v]);
  }
  commit(s);
 }
 const note=(s,kind)=>{const t=lastNote.get(s.id+':'+kind);return t?'<p class="ae-crisis-note" role="status">'+E(t)+'</p>':''};
 function skillButtons(s,kind,names){
  return names.map(n=>'<button type="button" data-assist="run" data-kind="'+kind+'" data-arg="'+n+'"'+(Number(s.skills?.[n])===0?' disabled title="Ineficiência: falha automática"':'')+'>Testar '+n+'</button>').join('');
 }
 function crises(s,ctx){
  if(!ctx.canEdit||manual(s))return '';
  const raw=find(s.id)||s,a=assist(raw),out=[];
  const zero=k=>num(raw.resources?.[k]?.max)>0&&num(raw.resources?.[k]?.current)<=0;
  if(zero('vida')){
   const n=a.emMorte?a.mortes:a.mortes+1,noTest=Number(raw.skills?.Fortitude)===0&&Number(raw.skills?.Determinação)===0;
   out.push('<section class="ae-crisis ae-crisis--vida"><h3>Morte</h3><p>Sem Vida você não age. '+
    (noTest?'Com Ineficiência em Fortitude e Determinação, vai direto ao Risco de Morte.':'Faça o teste: precisa de RT '+(7+2*(n-1))+' ou mais. Qualquer cura de 1 ou mais também encerra.')+
    '</p><div>'+(noTest?'':skillButtons(raw,'morte',['Fortitude','Determinação']))+
    '<button type="button" data-assist="run" data-kind="risco"'+(a.precisaRisco||noTest?' class="is-next"':'')+'>Risco de Morte (d20, letal até '+RISK[Math.min(a.riscos,4)]+')</button></div>'+note(raw,'morte')+note(raw,'risco')+'</section>');
  }
  if(zero('estabilidade')){
   out.push('<section class="ae-crisis ae-crisis--estabilidade"><h3>Acorrentado</h3><p>Teste contra DT 10. Sucesso devolve 1 de Estabilidade; falha rompe um Elo.</p>'+
    links(a.elos)+'<div>'+skillButtons(raw,'elo',['Integridade','Determinação'])+'</div>'+note(raw,'elo')+'</section>');
  }else if(a.elos>0){
   out.push('<section class="ae-crisis ae-crisis--estabilidade is-mild"><h3>Elos rompidos nesta cena</h3>'+links(a.elos)+'</section>');
  }
  if(zero('alma')){
   out.push('<section class="ae-crisis ae-crisis--alma"><h3>Esgotamento Espiritual</h3><p>'+
    (a.esgotamento?['','−1 passo nas perícias de Corpo','−1 passo nas perícias de Mente','−1 passo nas perícias de Espírito','Sem penalidade adicional'][a.esgotamento]+' até recuperar 1 de Alma. A ficha já aplica nos testes.':'Sua Alma acabou. Role 1d4 uma única vez para saber a consequência.')+
    '</p>'+(a.esgotamento?'':'<div><button type="button" data-assist="run" data-kind="esgotamento" class="is-next">Rolar 1d4</button></div>')+note(raw,'esgotamento')+'</section>');
  }
  return out.join('');
 }
 function links(broken){
  return '<ol class="ae-links" aria-label="'+broken+' de 3 Elos rompidos">'+['Fissura','Supressão','Ruptura'].map((n,i)=>'<li'+(i<broken?' class="is-broken"':'')+'><svg viewBox="0 0 64 28" aria-hidden="true">'+
   (i<broken?'<path d="M27 5H14a9 9 0 0 0 0 18h13M37 5h13a9 9 0 0 1 0 18H37M31 1l-3 7M36 20l-3 7"/>':'<path d="M14 5h36a9 9 0 0 1 0 18H14a9 9 0 0 1 0-18Z"/>')+'</svg><span>'+n+'</span></li>').join('')+'</ol>';
 }

 /* ---------- Condições ---------- */
 function conditionPanel(s,ctx){
  const active=(s.conditions||[]);
  const all=CONDITIONS.flatMap(g=>g[1]);
  const own=global.ARQUIVO_FICHA_PROPRIO;
  const known=name=>all.find(c=>c[0].toLocaleLowerCase('pt-BR')===String(name).toLocaleLowerCase('pt-BR'))?.[1];
  const effect=name=>known(name)||(own?.effect(s,name)?own.describe(own.effect(s,name)):'');
  return '<section class="ae-conds" aria-labelledby="aeCondTitle"><h2 id="aeCondTitle">Condições</h2>'+
   (active.length?'<ul class="ae-conds-active">'+active.map(c=>'<li><strong>'+E(c)+'</strong><span>'+(effect(c)?E(effect(c)):'Efeito definido pela mesa.'+(ctx.canEdit&&own?' <button type="button" class="ae-conds-define" data-own="new-effect" data-name="'+E(c)+'">Escrever o efeito</button>':''))+'</span>'+
     (ctx.canEdit?'<button type="button" data-assist="cond" data-arg="'+E(c)+'" aria-label="Remover '+E(c)+'">✕</button>':'')+'</li>').join('')+'</ul>':
     '<p class="ae-muted">Nenhuma condição ativa.</p>')+
   (ctx.canEdit?'<details class="ae-conds-pick" data-keep="conds"'+(keep.conds?' open':'')+'><summary>Marcar ou desmarcar condição</summary>'+CONDITIONS.map(([title,list])=>'<div><h3>'+title+'</h3>'+list.map(([name,text])=>
     '<button type="button" data-assist="cond" data-arg="'+name+'" aria-pressed="'+has(s,name)+'" title="'+E(text)+'">'+name+'</button>').join('')+'</div>').join('')+(own?.pickGroup(s)||'')+'</details>':'')+
   '</section>';
 }
 function toggleCondition(name){
  const s=current();if(!s||!allowed(s))return;
  const low=name.toLocaleLowerCase('pt-BR'),list=s.conditions||[];
  s.conditions=has(s,name)?list.filter(c=>String(c).trim().toLocaleLowerCase('pt-BR')!==low):[...list,name];
  commit(s);
 }

 /* ---------- Modo manual ---------- */
 const diceSelect=(field,value,zero)=>'<select data-manual="'+E(field)+'" aria-label="'+E(field.split('.')[1]||field)+'">'+
  (zero?option(0,'Inef.',value):'')+[...new Set([...DICE,...(value?[value]:[])])].sort((a,b)=>a-b).map(n=>option(n,'d'+n,value)).join('')+'</select>';
 const input=(field,value,label,extra='')=>'<label><span>'+E(label)+'</span><input type="number" data-manual="'+E(field)+'" value="'+E(value)+'" min="0" inputmode="decimal"'+extra+'></label>';
 function manualSummary(s,ctx){
  const off=ctx.canEdit?'':' disabled';
  return '<section class="ae-manual"><h2>Valores da ficha</h2><p class="ae-muted">Modo manual: o que você digitar é o que vale. Cada campo salva ao sair dele.</p><fieldset'+off+'>'+
   '<div class="ae-manual-grid">'+KEYS.map(k=>'<div class="ae-manual-res ae-res-'+k+'"><h3>'+NAME[k]+'</h3>'+input('res.'+k+'.current',num(s.resources?.[k]?.current),'Atual',' step="0.5"')+input('res.'+k+'.max',num(s.resources?.[k]?.max),'Máximo',' step="1"')+'</div>').join('')+'</div>'+
   '<div class="ae-manual-grid">'+Object.keys(engine.GROUPS).map(g=>'<label><span>'+g+'</span>'+diceSelect('group.'+g,num(s.groups?.[g]),false)+'</label>').join('')+
   input('level',num(s.level)||1,'Nível',' step="1" max="99"')+input('xp',num(s.xp),'XP',' step="1"')+'</div></fieldset></section>';
 }
 const manualRolls=new Map();
 function manualSkills(s,ctx){
  const last=manualRolls.get(s.id);
  return '<section class="ae-manual ae-manual-skills"><h2>Perícias</h2><p class="ae-muted">Escolha os dados. ROLAR usa exatamente o grupo e a perícia marcados, sem modificadores.</p>'+
   '<output class="ae-manual-result" aria-live="polite">'+(last?E(last):'')+'</output>'+
   '<div class="ae-manual-columns">'+Object.entries(engine.GROUPS).map(([g,names])=>'<fieldset'+(ctx.canEdit?'':' disabled')+'><legend>'+g+' d'+(num(s.groups?.[g])||4)+'</legend>'+names.map(n=>
    '<div><span>'+n+'</span>'+diceSelect('skill.'+n,num(s.skills?.[n]??4),true)+'<button type="button" data-assist="mroll" data-arg="'+n+'">Rolar</button></div>').join('')+'</fieldset>').join('')+'</div></section>';
 }
 function manualTable(s,ctx){
  const last=manualRolls.get(s.id);
  return '<section class="ae-manual"><h2>Mesa manual</h2><p class="ae-muted">Sem fases, custos ou penalidades automáticas. Role o que a mesa pedir e ajuste os recursos você mesmo.</p>'+
   '<div class="ae-manual-roller"><label><span>Quantos dados</span><input type="number" id="aeFreeN" value="1" min="1" max="20"></label><label><span>Tipo</span><select id="aeFreeF">'+[4,6,8,10,12,14,16,18,20].map(n=>option(n,'d'+n,6)).join('')+'</select></label>'+
   '<button type="button" data-assist="free"'+(ctx.canEdit?'':' disabled')+'>Rolar</button></div><output class="ae-manual-result" aria-live="polite">'+(last?E(last):'')+'</output></section>'+manualSummary(s,ctx);
 }
 function manualChange(node){
  const s=current();if(!s||!allowed(s))return;
  const [kind,key,prop]=node.dataset.manual.split('.'),value=Number(node.value);
  if(node.value===''||!Number.isFinite(value)||value<0){api.toast('Valor inválido','Use um número igual ou maior que zero.',true);redraw();return}
  if(kind==='res'){
   s.resources[key][prop]=prop==='max'?Math.floor(value):Math.round(value*100)/100;
   commit(s,prop==='max');return;
  }
  if(kind==='group')s.groups[key]=value;
  else if(kind==='skill')s.skills[key]=value;
  else if(kind==='level')s.level=Math.max(1,Math.floor(value));
  else if(kind==='xp')s.xp=Math.floor(value);
  commit(s,true);
 }

 /* ---------- Primeiros passos ---------- */
 function checklist(s,ctx){
  if(!ctx.canEdit||manual(s))return '';
  if(!rules.enabled(s))return '<section class="ae-todo"><h2>Ficha no formato antigo</h2><p>Dano, descanso e rolagens funcionam. Para a ficha calcular vida, pontos e vagas sozinha, o mestre precisa abrir Editar ficha e converter para os Livros I e II.</p></section>';
  const p=rules.plan(s),todo=[];
  const add=(text,action,tab)=>todo.push('<li><span>'+E(text)+'</span>'+(tab?'<button type="button" data-tab="'+tab+'">Abrir</button>':'<button type="button" data-action="'+action+'">Resolver</button>')+'</li>');
  if(!s.race||!s.className)add('Escolha sua raça e sua classe.','editSheetSection:identity');
  const spare=p.freeRemaining+Object.values(p.perGroup).reduce((n,g)=>n+g.unusedBound,0);
  if(spare>0)add('Você tem '+spare+' Ponto'+(spare>1?'s':'')+' de Perícia sem gastar.','editSheetSection:skills');
  if(p.vitalityRemaining>0)add('Distribua '+p.vitalityRemaining+' Ponto'+(p.vitalityRemaining>1?'s':'')+' de Vitalidade.','editSheetSection:resources');
  const hab=p.slots.abilities-p.slotUsed.abilities,tec=p.slots.techniques-p.slotUsed.techniques;
  if(hab>0)add('Há '+hab+' vaga'+(hab>1?'s':'')+' de Habilidade livre'+(hab>1?'s':'')+'.','', 'abilities');
  if(tec>0)add('Há '+tec+' vaga'+(tec>1?'s':'')+' de Técnica livre'+(tec>1?'s':'')+'.','', 'abilities');
  for(const issue of p.issues.slice(0,3))add(issue,'editSheetForm');
  return todo.length?'<details class="ae-todo" data-keep="todo"'+(keep.todo===false?'':' open')+'><summary>Falta pouco para a ficha ficar pronta ('+todo.length+')</summary><ul>'+todo.join('')+'</ul></details>':'';
 }

 const keep={};
 document.addEventListener('toggle',e=>{const k=e.target?.dataset?.keep;if(k)keep[k]=e.target.open},true);
 let busy=false;
 document.addEventListener('click',async e=>{
  const mode=e.target.closest?.('[data-ficha-mode]');
  if(mode){e.preventDefault();askMode(mode.dataset.fichaMode==='manual');return}
  const b=e.target.closest?.('[data-assist]');
  if(!b){if(host&&e.target===host)close();return}
  e.preventDefault();e.stopPropagation();
  const what=b.dataset.assist;
  if(what==='close'){close();return}
  if(what==='damage'){openDamage();return}
  if(what==='rest'){openRest();return}
  if(what==='cond'){toggleCondition(b.dataset.arg);return}
  if(what==='applyDamage'){applyDamage();return}
  if(busy)return;busy=true;
  try{
   if(what==='rollRes')await rollResistance(b);
   else if(what==='applyRest')await applyRest(b);
   else if(what==='run'){b.disabled=true;await runAssist(b.dataset.kind,b.dataset.arg)}
   else if(what==='mroll'){
    const s=current();if(s&&allowed(s)){
     const r=await testSkill(s,b.dataset.arg);
     manualRolls.set(s.id,b.dataset.arg+' — RT '+r.rt+' · RA '+r.ra+' · RB '+r.rb+(r.special?' · '+r.special:'')+'  ('+r.text+')');redraw();
    }
   }else if(what==='free'){
    const s=current(),n=Math.floor(num(document.getElementById('aeFreeN')?.value)),f=num(document.getElementById('aeFreeF')?.value);
    if(s&&allowed(s)){
     if(n<1||n>20)throw Error('Role de 1 a 20 dados.');
     const values=await roll(n,f);
     manualRolls.set(s.id,n+'d'+f+': '+values.join(', ')+'  (soma '+values.reduce((x,y)=>x+y,0)+')');redraw();
    }
   }
  }catch(error){api.toast('Não foi possível',String(error?.message||error),true);b.disabled=false}
  finally{busy=false}
 });
 document.addEventListener('change',e=>{
  if(e.target?.matches?.('[data-manual]')){manualChange(e.target);return}
  if(host?.contains(e.target)){damagePreview();restPreview()}
 });
 document.addEventListener('input',e=>{if(host?.contains(e.target))damagePreview()});
 document.addEventListener('keydown',e=>{if(host&&e.key==='Escape'){e.stopPropagation();close()}},true);

 global.ARQUIVO_FICHA_AUTO=Object.freeze({manual,penalties,crises,conditionPanel,checklist,manualSummary,manualSkills,manualTable,evaluate,close,setMode});
})(window);
