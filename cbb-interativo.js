/* Mesa CBB — única instância por página, sem temporizadores ou lógica de personagem. */
(function(global){
 'use strict';
 const api=global.ARQUIVO_INTERNAL,engine=global.ARQUIVO_CBB_ENGINE;
 if(!api||!engine)return;
 const E=api.esc,groups=engine.GROUPS,skillNames=Object.values(groups).flat();
 const lastResults=new Map(),lastAttacks=new Map(),resistanceByPhase=new Map(),statusBySheet=new Map(),modeBySheet=new Map(),testBySheet=new Map();
 const phaseName={preparacao:'Preparação',distancia:'Distância',duelo:'Duelo',desfecho:'Desfecho'};
 let busy=false;
 const sheet=()=>api.db.sheets.find(s=>s.id===api.currentSheet)||null;
 const containmentNames={defensiva:'Defensiva',ofensiva:'Ofensiva',espiritual:'Espiritual'};
 const containmentPending=new Set(),containmentShown=new Set();
 function containmentRound(s){
  const live=sharedPhase()?liveCombat():null;
  return {scene:Number(live?.scene||s.combat?.scene||1),round:Number(live?.round||s.combat?.round||1)};
 }
 function containmentOptions(s){
  if(sessionPhase(s)!=='desfecho'||s.automationEnabled===false||s.combat?.committedUsed)return [];
  const {scene,round}=containmentRound(s),cbb=s.combat?.cbb||{};
  if(Number(cbb.containmentScene)===scene&&Number(cbb.containmentRound)===round)return [];
  return Object.keys(containmentNames).filter(key=>
   Number(s.exposures?.[key]||0)>0&&(key!=='defensiva'||
   !(Number(s.combat?.pressureHits||0)>0||cbb.pressured===true)));
 }
 function maybeShowContainment(s,ctx){
  if(!ctx.canEdit||!on()||!api.modal||!containmentOptions(s).length)return;
  const {scene,round}=containmentRound(s);
  const marker=[global.ARQUIVO_SYNC?.state?.identity?.id,s.id,scene,round].join(':');
  if(containmentPending.has(marker)||containmentShown.has(marker))return;
  try{if(global.sessionStorage?.getItem('ae_cbb_contencao_'+marker))return}catch(e){}
  containmentPending.add(marker);
  setTimeout(()=>{
   containmentPending.delete(marker);
   const current=sheet(),dialog=document.getElementById('dialogRoot');
   if(!current||current.id!==s.id||dialog?.querySelector('[role="dialog"]')||!containmentOptions(current).length)return;
   containmentShown.add(marker);
   try{global.sessionStorage?.setItem('ae_cbb_contencao_'+marker,'1')}catch(e){}
   const cards=containmentOptions(current).map(key=>
    '<button type="button" class="ae-cbb-containment-choice" data-cbb-command="contain" data-cbb-exposure="'+key+'">'+
    '<strong>'+containmentNames[key]+'</strong><span>Nível '+Number(current.exposures[key])+' → '+(Number(current.exposures[key])-1)+'</span></button>').join('');
   api.modal('CONTENÇÃO · DESFECHO',
    '<div class="ae-cbb-containment-intro"><p>Você passou a rodada sem Ação Comprometedora. Pode reduzir <strong>um nível de uma Exposição</strong> agora.</p>'+
    '<p>Escolha uma categoria. A alteração será confirmada pelo servidor, ou descarte esta oportunidade.</p></div>'+
    '<div class="ae-cbb-containment-options">'+cards+'</div>',
    [['NÃO UTILIZAR NESTA RODADA','closeModal','small']]);
   dialog?.querySelector('.dialog')?.classList.add('ae-cbb-containment-dialog');
  },0);
 }
 const enc=(s)=>E(String(s??''));
 const field=(root,name)=>root?.querySelector('[data-cbb-field="'+name+'"]');
 const read=(root,name,otherwise='')=>field(root,name)?.value??otherwise;
 const number=(root,name,otherwise=0)=>Number(read(root,name,otherwise));
 const opts=(entries,value)=>entries.map(([id,label])=>'<option value="'+enc(id)+'"'+(String(id)===String(value)?' selected':'')+'>'+enc(label)+'</option>').join('');
 const on=()=>!!global.ARQUIVO_SYNC?.state?.enabled&&!!global.ARQUIVO_SYNC?.state?.identity?.id;
 const stateText=s=>statusBySheet.get(s.id)||'';
 const liveCombat=()=>api.db?.site?.liveCombat||null;
 const sharedPhase=()=>liveCombat()?.enabled===true;
 const sessionPhase=s=>sharedPhase()?(liveCombat().phase||s.combat?.phase||'preparacao'):(s.combat?.phase||'preparacao');
 const safeSteps=value=>Math.max(-5,Math.min(5,Number(value)||0));
 const testMemory=s=>{
  const m=testBySheet.get(s.id)||{};
  return {skill:skillNames.includes(m.skill)?m.skill:'Destreza',
   context:['geral','ataque','defesa'].includes(m.context)?m.context:'geral',
   groupSteps:safeSteps(m.groupSteps),skillSteps:safeSteps(m.skillSteps),
   reaction:!!m.reaction,vision:!!m.vision,sense:!!m.sense,otherTarget:!!m.otherTarget};
 };
 function stepper(name,label,value,disabled=false){
  return '<div class="ae-cbb-step-control"><span>'+enc(label)+'</span>'+
   '<div class="ae-cbb-stepper" role="group" aria-label="'+enc(label)+'">'+
   '<button type="button" data-cbb-step="'+name+'" data-cbb-delta="-1" aria-label="Reduzir '+enc(label)+' em um passo"'+(disabled?' disabled':'')+'>−</button>'+
   '<input type="number" data-cbb-field="'+name+'" aria-label="'+enc(label)+'" min="-5" max="5" step="1" value="'+safeSteps(value)+'"'+(disabled?' disabled':'')+'>'+
   '<button type="button" data-cbb-step="'+name+'" data-cbb-delta="1" aria-label="Aumentar '+enc(label)+' em um passo"'+(disabled?' disabled':'')+'>+</button></div></div>';
 }
 function contextualFlags(s,ctx){
  const m=testMemory(s),conds=engine.normalizedConditions(s);
  const choices=[
   ['vision','A ação depende da visão',conds.has('cego')||conds.has('ofuscado')],
   ['sense','A ação depende do sentido afetado',conds.has('insensível')],
   ['otherTarget','Atacar outro alvo',conds.has('provocado')&&m.context==='ataque']
  ].filter(x=>x[2]);
  if(!choices.length)return '';
  return '<div class="ae-cbb-conditional" data-cbb-conditional><strong>Condições dependentes da ação</strong>'+
   '<div class="ae-cbb-conditional-list">'+choices.map(([key,label])=>'<label class="ae-cbb-inline">'+
    '<input type="checkbox" data-cbb-field="'+key+'"'+(m[key]?' checked':'')+(ctx.disabled?' disabled':'')+'> '+enc(label)+'</label>').join('')+'</div></div>';
 }
 function previewMarkup(s,m){
  const p=engine.previewSkill(s,m.skill,m.context,m.groupSteps,m.skillSteps,m);
  const totalG=p.automaticGroup+p.submittedGroup,totalS=p.automaticSkill+p.submittedSkill;
  const die=(title,faces,base,steps)=>'<div class="ae-cbb-preview-die"><span>'+title+'</span>'+
   '<strong>'+(faces===0?'INEFICIÊNCIA':'d'+faces)+'</strong><small>'+(base===0?'grau 0':'d'+base)+(steps?(' · '+(steps>0?'+':'')+steps+' passo'+(Math.abs(steps)===1?'':'s')):'')+'</small></div>';
  if(p.autoFail)return '<div class="ae-cbb-preview-alert" role="status">Ineficiência · falha automática neste teste. Sem rolagem, mesmo com bônus temporários.</div>';
  const applied=p.reasons.map(r=>'<span class="ae-cbb-auto-effect">'+enc(r.name)+' <b>'+
   (r.steps>0?'+':'')+r.steps+' '+enc(r.target)+'</b></span>').join('');
  const fear=p.hasFear?'<span class="ae-cbb-auto-effect">Amedrontado <b>Dado de Pavor</b></span>':'';
  const alerts=[
   p.conditions.has('atordoado')?'Atordoado: reação indisponível.':'',
   s.combat?.reactionUsed&&Number(s.combat?.cbb?.extraReaction||0)<1&&m.context==='defesa'?
    'Reação já utilizada nesta rodada.':'',
   p.conditions.has('desorientado')||p.conditions.has('exausto')?'Movimentação reduzida pela metade.':'',
   p.conditions.has('imobilizado')?'Imobilizado: deslocamento impedido.':'',
   p.conditions.has('agarrado')?'Agarrado: não pode se afastar de quem o segura.':'',
   p.conditions.has('derrubado')?'Levantar exige metade da movimentação.':'',
   p.conditions.has('silenciado')?'Silenciado: habilidades dependentes da manifestação bloqueada.':'',
   p.conditions.has('fragilizado')?'Fragilizado: proteção mais forte reduzida na Defesa.':''
  ].filter(Boolean);
  return '<div class="ae-cbb-preview-head"><strong>DADOS DO TESTE</strong><span>Atualização automática</span></div>'+
   '<div class="ae-cbb-preview-dice">'+die('GRUPO',p.groupDie,p.baseGroup,totalG)+
    die('PERÍCIA',p.skillDie,p.baseSkill,totalS)+'</div>'+
   (applied||fear?'<div class="ae-cbb-auto-effects">'+applied+fear+'</div>':'')+
   (alerts.length?'<p class="ae-cbb-preview-alert">'+enc(alerts.join(' · '))+'</p>':'');
 }
 function refreshPreview(root,s=sheet()){
  if(!root||!s)return;
  const stored=testMemory(s);
  for(const key of ['skill','context','groupSteps','skillSteps','reaction','vision','sense','otherTarget']){
   const node=field(root,key);
   if(node)stored[key]=node.type==='checkbox'?!!node.checked:node.value;
  }
  stored.groupSteps=safeSteps(stored.groupSteps);stored.skillSteps=safeSteps(stored.skillSteps);
  const p=engine.previewSkill(s,stored.skill,stored.context,stored.groupSteps,stored.skillSteps,stored);
  if(!p.visionApplicable)stored.vision=false;
  if(!p.senseApplicable)stored.sense=false;
  if(!p.otherTargetApplicable)stored.otherTarget=false;
  testBySheet.set(s.id,stored);
  const preview=root.querySelector?.('[data-cbb-preview]');
  if(preview)preview.innerHTML=previewMarkup(s,stored);
  const choices=root.querySelector?.('[data-cbb-conditional-host]');
  if(choices)choices.innerHTML=contextualFlags(s,{disabled:s.automationEnabled===false||!api.canEditSheet(s.id)||!on()});
  const reaction=field(root,'reaction');
  if(reaction){
   const spent=!!s.combat?.reactionUsed&&Number(s.combat?.cbb?.extraReaction||0)<1;
   const blocked=p.reactionBlocked||spent||stored.context!=='defesa';
   if(blocked&&reaction.checked){reaction.checked=false;stored.reaction=false;testBySheet.set(s.id,stored)}
   reaction.disabled=blocked||s.automationEnabled===false||!api.canEditSheet(s.id)||!on();
  }
  return p;
 }
 function abilitySummary(s,ab,index){
  const p=engine.abilityPool(ab);
  if(!p)return '';
  const bonus=p.kind==='dano'?engine.activeDamageBonus(s):0;
  const prior=lastAttacks.get(s.id),basis=prior?.complete?'RT':'RA';
  const attackValue=prior?(prior.complete?prior.rt:prior.ra):null;
  const dice=p.count>0?(p.count>1?p.count:'')+'d'+p.faces:'+'+Number(p.flat||0);
  const label=p.kind==='dano'?(attackValue==null?basis:String(attackValue))+(p.count>0?' + '+dice:(Number(p.flat)>=0?' + '+Number(p.flat):' − '+Math.abs(Number(p.flat))))+
   (bonus?(bonus>0?' + ':' − ')+Math.abs(bonus):''):(p.count>1?p.count:'')+'d'+p.faces;
  return '<div class="ae-ability-roll-note" data-cbb-ability-summary="'+index+
   '" aria-label="'+enc(p.kind==='dano'?'Dano base':'Recuperação')+'"><span aria-hidden="true">⚄</span><strong>'+
   enc(label)+'</strong>'+(bonus?'<small>'+enc(engine.activeDamageEffects(s).map(x=>x.name).join(', '))+'</small>':'')+'</div>';
 }
 function renderSkillQuick(s,ctx={}){
  if(!ctx.canEdit)return '';
  const stored=testMemory(s),disabled=s.automationEnabled===false||!api.canEditSheet(s.id)||!on();
  const disable=disabled?' disabled':'';
  return '<section class="ae-cbb-mesa ae-cbb-quick" data-cbb-sheet="'+enc(s.id)+'" aria-label="Teste de perícia diretamente na ficha">'+
   '<div class="ae-cbb-quick-head"><h3>Rolagem rápida</h3><span>Mesmo teste verificado da Mesa · efeitos automáticos</span></div>'+
   '<div class="ae-cbb-pair"><label>Perícia<select data-cbb-field="skill">'+opts(skillNames.map(n=>[n,n]),stored.skill)+'</select></label>'+
    '<label>Contexto<select data-cbb-field="context">'+opts([['geral','Geral'],['ataque','Ataque'],['defesa','Defesa']],stored.context)+'</select></label></div>'+
   '<div class="ae-cbb-step-row">'+stepper('groupSteps','PASSOS DO GRUPO',stored.groupSteps,disabled)+
    stepper('skillSteps','PASSOS DA PERÍCIA',stored.skillSteps,disabled)+'</div>'+
   '<div class="ae-cbb-live-preview" data-cbb-preview aria-live="polite">'+previewMarkup(s,stored)+'</div>'+
   '<div data-cbb-conditional-host>'+contextualFlags(s,{disabled})+'</div>'+
   '<details class="ae-cbb-advanced"><summary>Dados bônus, DT e reação</summary><div class="ae-cbb-advanced-content">'+
   '<div class="ae-cbb-pair"><label>Dado bônus<select data-cbb-field="bonusFaces">'+opts([['0','Nenhum'],...engine.DIE_FACES.filter(n=>n>=4).map(n=>[n,'d'+n])],0)+'</select></label>'+
    '<label>Quantidade<input data-cbb-field="bonusCount" type="number" min="0" max="4" value="0"></label></div>'+
   '<label>DT (opcional)<input data-cbb-field="dt" type="number" min="1" max="200" placeholder="Sem DT"></label>'+
   '<label class="ae-cbb-inline"><input data-cbb-field="reaction" type="checkbox"'+(stored.reaction?' checked':'')+
   (stored.context!=='defesa'||engine.normalizedConditions(s).has('atordoado')||disabled?' disabled':'')+'> Usar reação na defesa (+1 passo na perícia)</label>'+
   '</div></details>'+
   '<button type="button" class="btn main ae-cbb-action" data-cbb-command="skill"'+disable+'>ROLAR PERÍCIA</button>'+
   '<div class="ae-cbb-result" aria-live="polite"></div><p class="ae-cbb-status" role="status">'+enc(stateText(s))+'</p>'+
   '</section>';
 }
 function refreshDamageSummaries(s=sheet()){
  if(!s)return;
  document.querySelectorAll?.('[data-cbb-ability-summary]').forEach(node=>{
   const ab=s.abilities?.[Number(node.dataset.cbbAbilitySummary)];
   if(ab)node.outerHTML=abilitySummary(s,ab,Number(node.dataset.cbbAbilitySummary));
  });
  document.querySelectorAll?.('[data-cbb-item-bonus]').forEach(node=>{
   const value=engine.activeDamageBonus(s);
   node.textContent=value?((value>0?'+':'')+value+' de equipamento aplicado automaticamente'):'Nenhum bônus de equipamento ativo';
  });
 }
 function abilityActions(ab,index,ctx){
  if(!ctx?.canEdit || !ab || ab.origin?.auto || sheet()?.automationEnabled===false)return '';
  const p=engine.abilityPool(ab),mode=ab.costConfig?.mode;
  const canPay=(Number(ab.cost)>0||mode==='activation') && ab.category!=='passive' && !ab.passive;
  const billingKey=String(ab.abilityId||ab.automation?.id||'legacy:'+index);
  const sh=sheet(),runtime=sh?.abilityRuntime?.billing?.[billingKey],scene=Number(sh?.combat?.scene||1),automationOff=sh?.automationEnabled===false;
  const active=mode==='activation'&&runtime?.active===true&&Number(runtime.scene)===scene;
  const locked=ab.unlock?.mode==='locked'&&!ctx.master;
  // Supressão (2º Elo) impede habilidades que consumam Alma.
  const sealed=!active&&Number(ab.cost)>0&&Number(sh?.abilityRuntime?.assist?.elos)>=2&&Number(sh?.abilityRuntime?.assist?.scene)===scene;
  const requires=ab.costConfig?.requires||ab.unlock?.requires;
  const prerequisite=requires && !(sh?.abilityRuntime?.billing?.[requires]?.active===true&&Number(sh?.abilityRuntime?.billing?.[requires]?.scene)===scene);
  const out=[];
  if(canPay){
   const cmd=active?'deactivate':'ability';
   const label=active?'ENCERRAR LIBERAÇÃO':mode==='activation'?'ATIVAR · '+(Number(ab.cost)||0)+' ALMA':'UTILIZAR · '+Number(ab.cost)+' ALMA';
   out.push('<button type="button" class="ae-cbb-card-btn" data-cbb-command="'+cmd+'" data-cbb-index="'+index+'"'+(locked||prerequisite||automationOff||sealed?' disabled':'')+'>'+enc(sealed?'SELADA · ELOS':locked?'BLOQUEADA':prerequisite?'REQUER LIBERAÇÃO':label)+'</button>');
  }
  if(p)out.push('<button type="button" class="ae-cbb-card-btn ae-cbb-card-btn--secondary" data-cbb-command="abilityPool" data-cbb-index="'+index+'"'+(automationOff?' disabled':'')+'>'+ (p.kind==='dano'?'DANO':p.kind==='resistencia'?'PROTEÇÃO':'CURA')+'</button>');
  return out.length?'<div class="ae-cbb-card-actions">'+out.join('')+'</div>':'';
 }
 function bossPanel(s,ctx){
  const b=s.boss;if(!b||!ctx.master)return '';
  const party=b.party||{},current=Number(party.current??party.base??7),scenario=b.scenario||{};
  const duel=b.encounterType==='duel'||(Number(party.min)===1&&Number(party.max)===1);
  const extra=Number(b.tempo?.extraMain||0);
  return '<section class="ae-cbb-boss" aria-label="Confronto de chefe">'+
   '<div class="ae-cbb-boss-head"><span class="ae-cbb-overline">'+(duel?'DUELO 1V1':'ANDAR '+enc(b.floor||'?')+' · CONFRONTO')+'</span>'+
    '<strong>'+enc(b.title||s.name)+'</strong>'+
    '<span class="ae-cbb-mini">'+(extra?'+'+extra+' ação principal/rodada':'Ação principal padrão')+'</span></div>'+
   '<div class="ae-cbb-boss-bar"><div><span class="ae-cbb-micro">'+(duel?'FORMATO':'JOGADORES')+'</span><div class="ae-cbb-party">'+
     (duel?'<span class="ae-cbb-duel-indicator" aria-label="Um contra um">1 × 1</span>':
      [6,7,8].map(n=>'<button type="button" data-cbb-command="party" data-cbb-party="'+n+'" class="'+(n===current?'is-active':'')+'" aria-pressed="'+(n===current)+'"'+(!on()?' disabled':'')+'>'+n+'</button>').join(''))+
    '</div></div><div class="ae-cbb-boss-status"><span class="ae-cbb-micro">VIDA DO CHEFE</span><strong>'+enc(s.resources?.vida?.current)+' / '+enc(s.resources?.vida?.max)+'</strong></div></div>'+
   (scenario.name?'<details class="ae-cbb-boss-scenario"><summary>'+enc(scenario.name)+
    (scenario.trigger?' <small>· '+enc(scenario.trigger)+'</small>':'')+'</summary><p>'+enc(scenario.description||'')+'</p></details>':'')+
   '</section>';
 }
 function pill(label,value){return '<span class="ae-cbb-pill">'+enc(label)+' <b>'+enc(value)+'</b></span>'}
 function turnOverview(s,disabled){
  const c=s.combat||{},bonus=c.cbb||{},stunned=engine.normalizedConditions(s).has('atordoado');
  const mainUsed=!!c.mainUsed,reactionUsed=!!c.reactionUsed;
  const mainAvailable=!mainUsed||Number(bonus.extraMain||0)>0;
  const reactionAvailable=(!reactionUsed||Number(bonus.extraReaction||0)>0)&&!stunned;
  const item=(name,code,used,available,extra,blocked)=>{
   const state=blocked?'BLOQUEADA':extra?'EXTRA DISPONÍVEL':used?'USADA':'DISPONÍVEL';
   const css=blocked?'blocked':available?'available':'spent';
   return '<div class="ae-cbb-turn-slot is-'+css+'"><div class="ae-cbb-turn-slot-head">'+
    '<span>'+name+'</span><strong>'+state+'</strong></div>'+
    '<div class="ae-cbb-turn-slot-actions">'+
    '<button type="button" data-cbb-command="'+code+'"'+
      (!available||disabled?' disabled':'')+'>'+((used&&extra)?'GASTAR EXTRA':'MARCAR USADA')+'</button>'+
    (used?'<button type="button" class="ae-cbb-turn-correct" data-cbb-command="'+(code==='main'?'resetMain':'resetReaction')+
     '"'+(disabled?' disabled':'')+' title="Corrigir marcação feita por engano">CORRIGIR</button>':'')+
    '</div></div>';
  };
  const tip={preparacao:'Prepare o personagem, ajuste seus recursos e declare efeitos de Preparação.',
   distancia:'Use ataques à distância e habilidades que exigem esta fase.',
   duelo:'Use testes de Duelo, defesas e ataques corpo a corpo.',
   desfecho:'Confira os efeitos que terminam agora e prepare a próxima rodada.'};
  const phase=sessionPhase(s),pending=!!bonus.completePending;
  return '<section class="ae-cbb-turn-overview" aria-label="Ações disponíveis na rodada">'+
   '<div class="ae-cbb-turn-overview-head"><strong>SEU TURNO</strong><span>'+
   enc(phaseName[phase]||phase)+' · RODADA '+enc(c.round||1)+'</span></div>'+
   '<div class="ae-cbb-turn-slots">'+
    item('AÇÃO PRINCIPAL','main',mainUsed,mainAvailable,mainUsed&&Number(bonus.extraMain||0)>0,false)+
    item('REAÇÃO','reaction',reactionUsed,reactionAvailable,reactionUsed&&Number(bonus.extraReaction||0)>0,stunned)+'</div>'+
   (pending?'<div class="ae-cbb-pending-complete">AÇÃO COMPLETA DECLARADA · principal + reação reservadas. '+
    '<button type="button" data-cbb-command="cancelComplete"'+(disabled?' disabled':'')+'>CANCELAR DECLARAÇÃO</button></div>':'')+
   '<p class="ae-cbb-phase-explanation">'+enc(tip[phase]||'Consulte os efeitos da fase atual.')+'</p>'+
   '<small class="ae-cbb-turn-help">Marcar usada apenas registra o gasto da ação. CORRIGIR desfaz uma marcação errada; não devolve ALMA nem desfaz um ataque.</small>'+
   '</section>';
 }
 function render(s,ctx={}){
  const c=s.combat||{},ex=s.exposures||{},phase=sessionPhase(s),res=s.resources||{},selectedMode=modeBySheet.get(s.id)||'teste';
  const linked=sharedPhase(),master=!!ctx.master;
  const phaseLocked=linked&&!master;
  const disabled=!ctx.canEdit||!on()||s.automationEnabled===false;
  const test=testMemory(s),conditions=engine.normalizedConditions(s);
  const stunned=conditions.has('atordoado');
  const lock=disabled?' disabled':'';
  if(!disabled)maybeShowContainment(s,ctx);
  const choices=skillNames.map(n=>[n,n+' · '+engine.groupOf(n)+' d'+(s.groups?.[engine.groupOf(n)]||4)+' + d'+(s.skills?.[n]||4)]);
  const abilityRolls=(s.abilities||[]).map((a,i)=>({a,i,p:engine.abilityPool(a)})).filter(x=>x.p);
  const abilityChoices=[['','Dado manual'],...abilityRolls.map(({a,i,p})=>[String(i),a.name+' · '+(p.count>0?p.count+'d'+p.faces:'+'+(p.flat||0))])];
  const result=lastResults.get(s.id);
  const last=lastAttacks.get(s.id);
  const resourceChoices=[['vida','Vida'],['estabilidade','Estabilidade'],['alma','Alma']];
  return '<section class="ae-cbb-mesa" aria-label="Mesa universal CBB" data-cbb-sheet="'+enc(s.id)+'">'+
   '<div class="ae-ficha-section-heading"><div class="ae-ficha-section-title"><h2>Mesa</h2></div><span class="ae-cbb-mode">CBB</span></div>'+
   bossPanel(s,ctx)+
   '<div class="ae-cbb-turnbar" aria-label="Andamento do combate">'+
     '<div class="ae-cbb-phase-summary">'+pill('CENA',linked?liveCombat().scene||c.scene||1:c.scene||1)+
      pill('RODADA',linked?liveCombat().round||c.round||1:c.round||1)+pill('FASE',phaseName[phase]||phase)+'</div>'+
     (linked?
      '<span class="ae-cbb-synced" role="status">FASE CONTROLADA PELO MESTRE</span>':
      '')+
     (phaseLocked?'':
      '<button type="button" class="btn small ae-cbb-phase-next" data-cbb-command="'+
       (linked?'liveAdvance':phase==='desfecho'?'round':'phase')+'"'+lock+'>'+
       (phase==='desfecho'?'PRÓXIMA RODADA':'AVANÇAR FASE')+'</button>')+
     (master&&linked?'<label class="ae-cbb-phase-pick">DEFINIR FASE<select data-cbb-field="livePhase">'+opts([
      ['preparacao','Preparação'],['distancia','Distância'],['duelo','Duelo'],['desfecho','Desfecho']],phase)+
      '</select></label><button type="button" class="ae-cbb-phase-set" data-cbb-command="liveSet"'+lock+'>APLICAR</button>':'')+
     (master&&on()?'<button type="button" class="ae-cbb-sync-toggle" data-cbb-command="'+
       (linked?'liveDisable':'liveEnable')+'" aria-pressed="'+linked+'">'+
       (linked?'DESVINCULAR SESSÃO':'SINCRONIZAR COM SESSÃO')+'</button>':'')+
    '</div>'+
   turnOverview(s,disabled)+
   '<nav class="ae-cbb-modes" role="group" aria-label="Escolha a ação da Mesa">'+
    [['teste','TESTE / ATAQUE','Perícia + grupo'],['dano','DANO','Base de dano'],['resistencia','DEFESA','Resistência'],['recuperacao','CURA','Recuperação'],['turno','AÇÕES','Turno e exposições'],['recursos','RECURSOS','Vida, Estabilidade, Alma']].map(([mode,label,description])=>
     '<button type="button" data-cbb-mode="'+mode+'" aria-pressed="'+(selectedMode===mode)+'" class="'+
      (selectedMode===mode?'is-active':'')+'"><strong>'+label+'</strong><small>'+description+'</small></button>').join('')+'</nav>'+
   (!ctx.canEdit?'<p class="ae-cbb-hint">Somente leitura: esta ficha não está vinculada à sua chave.</p>':!on()?'<p class="ae-cbb-hint">Conecte uma chave de jogador ou mestre para rolar e alterar a ficha.</p>':s.automationEnabled===false?'<p class="ae-cbb-hint">Automação desativada. Reative no Resumo para usar esta Mesa.</p>':'')+
   '<div class="ae-cbb-feedback">'+
    '<div class="ae-cbb-status" role="status" aria-live="polite">'+enc(stateText(s))+'</div>'+
    '<div class="ae-cbb-result" role="status" aria-live="polite">'+(result?resultMarkup(result):'')+'</div></div>'+
   '<div class="ae-cbb-grid">'+
    '<section class="ae-cbb-panel" data-cbb-panel="teste"'+(selectedMode==='teste'?'':' hidden')+'><h3>Teste de perícia</h3>'+
     '<p class="ae-cbb-onboarding">Escolha a perícia e clique em ROLAR TESTE. A ficha aplica automaticamente condições e exposições; opções extras ficam abaixo, se precisar.</p>'+
     '<label>Perícia<select data-cbb-field="skill">'+opts(choices,test.skill)+'</select></label>'+
     '<div class="ae-cbb-pair"><label>Contexto<select data-cbb-field="context">'+opts([['geral','Geral'],['ataque','Ataque'],['defesa','Defesa']], test.context)+'</select></label>'+
      '<label>DT (opcional)<input type="number" data-cbb-field="dt" min="1" max="200" placeholder="DT"></label></div>'+
     '<div class="ae-cbb-live-preview" data-cbb-preview aria-live="polite">'+previewMarkup(s,test)+'</div>'+
     '<details class="ae-cbb-advanced"><summary>AJUSTAR PASSOS DO TESTE</summary><div class="ae-cbb-advanced-content">'+
      '<div class="ae-cbb-step-row">'+stepper('groupSteps','PASSOS DO GRUPO',test.groupSteps,disabled)+
      stepper('skillSteps','PASSOS DA PERÍCIA',test.skillSteps,disabled)+'</div></div></details>'+
     '<div data-cbb-conditional-host>'+contextualFlags(s,{disabled})+'</div>'+
     '<details class="ae-cbb-advanced"><summary>DADOS EXTRAS E EFEITOS</summary><div class="ae-cbb-advanced-content">'+
     '<div class="ae-cbb-pair"><label>Dado extra<select data-cbb-field="bonusFaces">'+opts([['0','Nenhum'],...engine.DIE_FACES.filter(n=>n>=4).map(n=>[n,'d'+n])],0)+'</select></label>'+
      '<label>Quantidade extra<input type="number" data-cbb-field="bonusCount" min="0" max="4" value="0"></label></div>'+
     '<div class="ae-cbb-pair"><label>Pavor<select data-cbb-field="fear">'+opts([['','Automático'],['0','Nenhum'],...engine.DIE_FACES.filter(n=>n>=4).map(n=>[n,'d'+n])],'')+'</select></label>'+
      '<label>Hollowficação<select data-cbb-field="hollow">'+opts([['','Automática'],['true','Ativa'],['false','Inativa']],'')+'</select></label></div>'+
     '</div></details>'+
     '<label class="ae-cbb-inline"><input type="checkbox" data-cbb-field="reaction"'+(test.reaction?' checked':'')+
       (test.context!=='defesa'||engine.normalizedConditions(s).has('atordoado')||
        (c.reactionUsed&&Number(c.cbb?.extraReaction||0)<1)||disabled?' disabled':'')+
       '> Usar reação na defesa (+1 passo na perícia)</label>'+
     '<details class="ae-cbb-advanced"><summary>CONFRONTO DIRETO</summary><div class="ae-cbb-advanced-content">'+
     '<div class="ae-cbb-pair"><label>RA do oponente<input type="number" data-cbb-field="opponentRa" min="0" max="200" placeholder="Confronto"></label>'+
      '<label>Iniciativa<select data-cbb-field="initiator">'+opts([['oponente','Oponente iniciou'],['voce','Você iniciou']],'oponente')+'</select></label></div>'+
     '<label class="ae-cbb-inline"><input type="checkbox" data-cbb-field="opponentCritical"> Oponente obteve Crítico Máximo</label>'+
     '</div></details>'+
     '<button class="btn main ae-cbb-action" type="button" data-cbb-command="skill"'+lock+'>ROLAR TESTE</button>'+
     ''+
    '</section>'+
    '<section class="ae-cbb-panel" data-cbb-panel="pool"'+(['dano','resistencia','recuperacao'].includes(selectedMode)?'':' hidden')+'><h3>Dados de combate</h3>'+
     '<p class="ae-cbb-onboarding">Confira os dados e clique em ROLAR. Dano, Defesa e Cura têm atalhos próprios acima; não é necessário procurar dentro do seletor.</p>'+
     '<label>Tipo<select data-cbb-field="poolMode">'+opts([['dano','Dano-base'],['resistencia','Resistência'],['recuperacao','Recuperação']],(['dano','resistencia','recuperacao'].includes(selectedMode)?selectedMode:'dano'))+'</select></label>'+
     '<label>Habilidade com dados explícitos<select data-cbb-field="source">'+opts(abilityChoices,'')+'</select></label>'+
     '<div class="ae-cbb-pair"><label>Quantidade<input type="number" min="0" max="20" data-cbb-field="poolCount" value="1"></label>'+
       '<label>Faces<select data-cbb-field="poolFaces">'+opts(engine.DIE_FACES.map(n=>[n,'d'+n]),8)+'</select></label></div>'+
     '<div class="ae-cbb-pair"><label>Recurso<select data-cbb-field="poolResource">'+opts(resourceChoices,'vida')+'</select></label>'+
       '<label>Ajuste fixo (manual)<input type="number" data-cbb-field="flat" value="0" min="-500" max="500"></label></div>'+
     '<p class="ae-cbb-pool-hint" data-cbb-item-bonus>'+enc(engine.activeDamageBonus(s)?(engine.activeDamageBonus(s)>0?'+':'')+engine.activeDamageBonus(s)+' de equipamento aplicado automaticamente':'Nenhum bônus de equipamento ativo')+'</p>'+
     '<label class="ae-cbb-inline"><input type="checkbox" data-cbb-field="useAttackRa"'+(last?.complete?' checked':'')+
       (last?'':' disabled')+'> Somar '+(last?.complete?'RT':'RA')+' do último ataque verificado '+
       (last?'('+(last.complete?enc(last.rt):enc(last.ra))+')':'(nenhum)')+'</label>'+
     '<label>RA manual (sem ataque verificado)<input type="number" data-cbb-field="manualRa" min="0" max="100" value="0"></label>'+
     '<div data-cbb-resist-controls'+(selectedMode==='resistencia'?'':' hidden')+'>'+
      stepper('resistSteps','PASSOS DA RESISTÊNCIA',window.ARQUIVO_ORIGENS?.raceRules?.(s.race)?.resist||0,disabled)+
      '<div class="ae-cbb-pool-hint" data-cbb-resist-status aria-live="polite"></div></div>'+
     '<button class="btn main ae-cbb-action" type="button" data-cbb-command="pool"'+lock+'>ROLAR DADOS</button>'+
     ''+
    '</section>'+
    '<section class="ae-cbb-panel" data-cbb-panel="turno"'+(selectedMode==='turno'?'':' hidden')+'><h3>Seu personagem</h3>'+
     '<label class="ae-cbb-view-select">O que deseja gerenciar?<select data-cbb-field="manageMode">'+opts([['turno','Ações, reações e exposições'],['recursos','Vida, Estabilidade e Alma']],'turno')+'</select></label>'+
     '<p class="ae-cbb-hint">Acompanhe e corrija as ações no quadro SEU TURNO, sempre visível acima.</p>'+
     (c.cbb?.movementBlocked?'<p class="ae-cbb-hint">Exposição Rítmica: movimentação indisponível nesta rodada.</p>':'')+
     (c.cbb?.completePending?'<p class="ae-cbb-hint ae-cbb-complete-hint">Ação Completa declarada: role seu próximo ataque. No dano, use o RT do teste.</p>':'')+
     '<p class="ae-cbb-hint">Ação Completa consome a principal e a reação desta rodada para substituir RA por RT no dano-base de um ataque.</p>'+
     '<div class="ae-cbb-buttons">'+

       '<button class="btn small ae-cbb-complete" type="button" data-cbb-command="complete"'+
        (disabled||stunned||c.mainUsed||c.reactionUsed?' disabled':'')+
        ' title="Gasta ação principal e reação antes do ataque para usar RT em vez de RA no dano-base.">AÇÃO COMPLETA · RT</button>'+
       (ctx.master?'<button class="btn small quiet" type="button" data-cbb-command="scene"'+lock+'>NOVA CENA</button>':'')+
     '</div>'+
     '<details class="ae-cbb-advanced ae-cbb-optional-turn"><summary>PRESSÃO E EXPOSIÇÕES <small>· REGRAS AVANÇADAS</small></summary><div class="ae-cbb-advanced-content"><div class="ae-cbb-pills">'+
      pill('PRESSIONADO',c.cbb?.pressured?'sim':'não')+pill('ACERTOS',c.pressureHits||0)+'</div>'+
     '<div class="ae-cbb-buttons"><button class="btn small" data-cbb-command="hit" type="button"'+lock+'>REGISTRAR ACERTO SOFRIDO</button></div>'+
     '<div class="ae-cbb-pills">'+
      ['defensiva','ofensiva','espiritual'].map(n=>pill(n.toUpperCase(),String(ex[n]||0)+'/3')).join('')+'</div>'+
     '<div class="ae-cbb-pair"><label>Tipo<select data-cbb-field="exposure">'+opts([['defensiva','Defensiva'],['ofensiva','Ofensiva'],['espiritual','Espiritual · até 2 ALMA']],'ofensiva')+'</select></label>'+
      '<label>Comprometer<select data-cbb-field="commitResource">'+opts([['main','Ação principal extra'],['reaction','Reação extra']],'main')+'</select></label></div>'+
     '<div class="ae-cbb-buttons"><button type="button" class="btn small" data-cbb-command="commit"'+lock+'>COMPROMETER</button>'+
      '<button type="button" class="btn small" data-cbb-command="expose" data-cbb-delta="1"'+lock+'>+ EXPOSIÇÃO</button>'+
      '<button type="button" class="btn small" data-cbb-command="containCorrection"'+lock+' title="Correção de exposição em qualquer fase.">CONTENÇÃO · CORRIGIR</button></div>'+
      '<p class="ae-cbb-hint">Exposição Espiritual: ao comprometer, recupera até 2 ALMA; cada nível reduz um passo em todos os testes de Espírito. Ajustes manuais não recuperam ALMA.</p>'+
      '</div></details>'+
     ''+
    '</section>'+
    '<section class="ae-cbb-panel" data-cbb-panel="recursos"'+(selectedMode==='recursos'?'':' hidden')+'><h3>Vida, Estabilidade e Alma</h3>'+
     '<label class="ae-cbb-view-select">O que deseja gerenciar?<select data-cbb-field="manageMode">'+opts([['turno','Ações, reações e exposições'],['recursos','Vida, Estabilidade e Alma']],'recursos')+'</select></label>'+
     '<div class="ae-cbb-pills">'+resourceChoices.map(([k,t])=>pill(t,String(res[k]?.current??0)+' / '+String(res[k]?.max??0))).join('')+'</div>'+
     '<label>Recurso<select data-cbb-field="adjustResource">'+opts(resourceChoices,'vida')+'</select></label>'+
     '<label>Variação (+ recuperação, − dano)<input data-cbb-field="adjustDelta" type="number" value="-1" min="-100000" max="100000"></label>'+
     '<button type="button" class="btn main ae-cbb-action" data-cbb-command="adjust"'+lock+'>APLICAR À MINHA FICHA</button>'+
     ''+
    '</section>'+
   '</div></section>';
 }
 function resultMarkup(data){
  const r=data.result,calc=engine.rollSummary(r),kind=data.mode;
  const dice=Array.isArray(r.dice)?r.dice:[],colors=Array.isArray(r.colors)?r.colors:[];
  const label=kind==='teste'?'TESTE VERIFICADO':kind==='dano'?'DANO-BASE':kind==='resistencia'?'RESISTÊNCIA':'RECUPERAÇÃO';
  const critical=calc.special==='CRÍTICO MÁXIMO'||calc.special==='CRÍTICO';
  const failure=calc.special==='FALHA CRÍTICA';
  const tokens=dice.map((d,i)=>{
   const size=Number(d?.sides)||4,raw=Number(d?.value)||0,effective=Number(d?.effective??raw);
   const verifiedColor=typeof colors[i]==='string'&&/^#[0-9a-fA-F]{6}$/.test(colors[i])?colors[i]:null;
   const fallback=i===0?'var(--sheet-dice-group,var(--theme-accent))':'var(--sheet-dice-skill,var(--theme-cold))';
   const isModified=raw!==effective;
   const status=d?.canceled?' ANULADO':d?.criticalApplied?' CRÍTICO':d?.maximized?' MAXIMIZADO':'';
   return '<div class="ae-cbb-die'+(d?.canceled?' is-canceled':d?.criticalApplied?' is-critical':'')+
    '" data-sides="'+size+'" style="--cbb-die-color:'+(verifiedColor||fallback)+'" title="Dado de '+size+' faces'+status+'">'+
    '<span class="ae-cbb-die-kind">d'+size+'</span><strong>'+raw+'</strong>'+
    (isModified?'<span class="ae-cbb-die-mod">→ '+effective+'</span>':'')+
    (status?'<span class="ae-cbb-die-status">'+status.trim()+'</span>':'')+'</div>';
  }).join('');
  const header='<div class="ae-cbb-result-head"><strong>'+enc(label)+'</strong><small>REGISTRO #'+enc(r.id||'')+
   (r.protectionId?' + #'+enc(r.protectionId):'')+'</small></div>';
  const figures='<div class="ae-cbb-roll-layout"><div class="ae-cbb-total"><span>RT</span><strong>'+enc(calc.rt)+
   '</strong></div><div class="ae-cbb-roll-secondary">'+pill('RA',calc.ra)+pill('RB',calc.rb)+
   (calc.special?pill('CRÍTICO',calc.special):'')+'</div></div>';
  const effect=[];
  if(r.fearDie)effect.push('Pavor d'+r.fearDie+': '+r.fearRoll+(r.fearClear?' · superado':''));
  if(r.hollowDie)effect.push('Hollowficação d6: '+r.hollowRoll+(r.hollowLost?' · Falha Crítica: perda de controle':''));
  if(kind==='teste'&&r.groupDie&&r.skillDie)effect.push('Dados utilizados: d'+r.groupDie+' (grupo) + d'+r.skillDie+' (perícia)');
  if(kind==='teste'&&(r.autoGroupSteps||r.autoSkillSteps))
   effect.push('Condições/exposições: '+(r.autoGroupSteps?'grupo '+r.autoGroupSteps+' ':'')+
    (r.autoSkillSteps?'perícia '+r.autoSkillSteps:''));
  if(data.dt!==null && kind==='teste')effect.push('DT '+data.dt+': '+(calc.special==='CRÍTICO MÁXIMO'||calc.rt>=data.dt?'sucesso':'falha'));
  if(data.clash)effect.push('Teste-Clash: '+(data.clash.win?'vitória':'derrota')+' · '+data.clash.reason);
  if(kind==='dano')effect.push((r.damage_basis==='RT'?'Ação Completa · RT':'RA')+
   ' incorporada ao dano: '+(r.attack_ra||0)+'. Confirme o acerto antes de aplicar.');
  if(kind==='teste'&&r.complete_attack)effect.push('Ação Completa: principal e reação gastas; use RT deste ataque no dano.');
  if(kind==='resistencia')effect.push('Reutilize esta resistência contra ataques ao mesmo recurso nesta fase.');
  return '<div class="ae-cbb-result-shell'+(critical?' is-critical':failure?' is-failure':'')+'">'+header+figures+
   '<div class="ae-cbb-dice">'+tokens+'</div>'+
   (effect.length?'<p class="ae-cbb-result-message">'+enc(effect.join(' · '))+'</p>':'')+'</div>';
 }
 const responseField=(s,result,mode,dt,clash,root=null)=>{
  lastResults.set(s.id,{result,mode,dt,clash});
  const node=root?.querySelector?.('.ae-cbb-result')||document.querySelector('.ae-cbb-mesa .ae-cbb-result');
  if(node)node.innerHTML=resultMarkup({result,mode,dt,clash});
 };
 const lockResult=(button,locked)=>{
  if(!button)return;
  button.disabled=locked;button.setAttribute('aria-busy',String(locked));
  const isRoll=['skill','pool'].includes(button.dataset?.cbbCommand)||!!button.dataset?.cbbPickSkill;
  if(!isRoll)return;
  const root=button.closest?.('.ae-cbb-mesa')||
   button.closest?.('.ae-ficha-skills')?.querySelector?.('.ae-cbb-quick');
  const result=root?.querySelector?.('.ae-cbb-result');
  if(result){
   result.classList.toggle('ae-cbb-rolling',locked);
   result.setAttribute('aria-busy',String(locked));
   if(locked)result.innerHTML='<div class="ae-cbb-roll-await"><span class="ae-cbb-roll-dot" aria-hidden="true"></span>ROLANDO DADOS · CONFIRMANDO NO SERVIDOR</div>';
   else if(result.querySelector?.('.ae-cbb-roll-await'))result.innerHTML='';
  }
 };
 const normalize=(num,min,max,label)=>{if(!engine.positiveInt(num,min,max))throw Error('Valor inválido: '+label);return Number(num);};
 const currentPhase=s=>[Number(s.combat?.scene||1),Number(s.combat?.round||1),s.combat?.phase||'preparacao'].join(':');
 async function executeRoll(root,cmd){
  const s=sheet(),sync=global.ARQUIVO_SYNC;if(!s||!api.canEditSheet(s.id)||!sync?.cbbRoll)throw Error('Faça login com a chave da ficha.');
  const args={p_sheet_id:s.id,p_kind:'teste',p_skill:null,p_context:'geral',p_reaction:false,
   p_group_steps:0,p_skill_steps:0,p_pool:[],p_resource:null,p_flat:0,p_attack_id:null,p_manual_ra:0,p_fear:null,p_hollow:null};
  let dt=null,clash=null;
  if(cmd==='skill'){
   args.p_skill=read(root,'skill');args.p_context=read(root,'context','geral');
   args.p_reaction=!!field(root,'reaction')?.checked;
   if(args.p_reaction && args.p_context!=='defesa')throw Error('Reação somente em testes de defesa.');
   args.p_group_steps=normalize(number(root,'groupSteps'),-5,5,'passos de grupo');
   normalize(number(root,'skillSteps'),-5,5,'passos de perícia');
   const preview=refreshPreview(root,s)||engine.previewSkill(s,args.p_skill,args.p_context,args.p_group_steps,number(root,'skillSteps'));
   if(preview.autoFail)throw Error('Ineficiência nesta perícia: falha automática, sem rolagem de dados.');
   args.p_skill_steps=preview.submittedSkill;
   args.p_group_steps=preview.submittedGroup;
   const bonus=number(root,'bonusCount'),bonusFace=number(root,'bonusFaces');
   normalize(bonus,0,4,'dados extras');
   if(bonus){if(!engine.DIE_FACES.includes(bonusFace))throw Error('Escolha a face dos dados extras.');args.p_pool=[{count:bonus,faces:bonusFace}];}
   const fear=read(root,'fear');if(fear!=='')args.p_fear=Number(fear);
   const hollow=read(root,'hollow');if(hollow!=='')args.p_hollow=hollow==='true';
   const input=read(root,'dt');if(input!=='')dt=normalize(input,1,200,'DT');
  }else{
   const mode=read(root,'poolMode','dano');
   if(!['dano','resistencia','recuperacao'].includes(mode))throw Error('Tipo de rolagem inválido.');
   args.p_kind=mode;
   args.p_resource=read(root,'poolResource','vida');
   const count=number(root,'poolCount'),faces=number(root,'poolFaces');
   normalize(count,0,20,'quantidade');if(count&&!engine.DIE_FACES.includes(faces))throw Error('Dado inválido.');
   if(mode==='resistencia'&&count>1)throw Error('Use no máximo um dado de proteção adicional.');
   if(mode==='resistencia'){
    const key=s.id+':'+currentPhase(s)+':'+args.p_resource;
    args.p_group_steps=normalize(number(root,'resistSteps'),-5,5,'passos de resistência');
    const signature=JSON.stringify([s.groups?.[{vida:'Corpo',estabilidade:'Mente',alma:'Espírito'}[args.p_resource]],
     [...engine.normalizedConditions(s)].sort()]);
    const cached=resistanceByPhase.get(key);
    if(cached&&cached.signature===signature){
     if(cached.steps!==args.p_group_steps)throw Error('A resistência natural já foi rolada nesta fase; seus passos ficam fixos.');
     if(cached.count===count && (!count||cached.faces===faces)){
      responseField(s,cached.current,'resistencia',null,null,root);
      statusBySheet.set(s.id,'Resistência da fase reaproveitada.');
      const node=document.querySelector('.ae-cbb-status');if(node)node.textContent=stateText(s);
      return;
     }
     const original=cached.natural.dice[0];
     let updated={...cached.natural,dice:[original],rt:Number(original.value),
      ra:Number(original.value),rb:Number(original.value),protectionId:null};
     if(count){
      const extra=await sync.cbbRoll({...args,p_kind:'protecao',p_group_steps:0,p_pool:[{count:1,faces}]});
      if(!extra?.id||!Array.isArray(extra.dice)||extra.dice.length!==1)throw Error('Proteção adicional não confirmada.');
      const second=extra.dice[0];
      updated={...updated,dice:[original,second],rt:Number(original.value)+Number(second.value),
       ra:Math.max(Number(original.value),Number(second.value)),
       rb:Math.min(Number(original.value),Number(second.value)),protectionId:extra.id,
       colors:[...(cached.natural.colors||[]),...(extra.colors||[])]};
     }
     cached.count=count;cached.faces=faces;cached.current=updated;
     responseField(s,updated,'resistencia',null,null,root);
     statusBySheet.set(s.id,count?'Proteção adicional atualizada.':'Resistência natural reaproveitada.');
     const node=document.querySelector('.ae-cbb-status');if(node)node.textContent=stateText(s);
     return;
    }
   }else{
    args.p_flat=normalize(number(root,'flat')+(mode==='dano'?engine.activeDamageBonus(s):0),-500,500,'bônus fixo e itens ativos');
    if(mode==='dano'&&field(root,'useAttackRa')?.checked){
     const previous=lastAttacks.get(s.id);if(!previous?.id)throw Error('Role primeiro um ataque.');
     args.p_attack_id=Number(previous.id);
    }else if(mode==='dano')args.p_manual_ra=normalize(number(root,'manualRa'),0,100,'RA manual');
   }
   if(count)args.p_pool=[{count,faces}];
  }
  const result=await sync.cbbRoll(args);
  if(!result?.id||!Array.isArray(result.dice))throw Error('O servidor não confirmou a rolagem.');
  if(args.p_kind==='teste'){
   if(args.p_context==='ataque'){
    if(result.special==='FALHA CRÍTICA')lastAttacks.delete(s.id);
    else lastAttacks.set(s.id,{id:result.id,ra:result.ra,rt:result.rt,complete:!!result.complete_attack});
    // A área de dano já existe no DOM, mesmo quando está na aba escondida.
    const link=document.querySelector?.('[data-cbb-field="useAttackRa"]');
    if(link){
     const hit=lastAttacks.get(s.id);
     link.disabled=!hit;link.checked=!!hit?.complete;
     const label=link.closest?.('label');
     const copy=label&&[...label.childNodes].find(node=>node.nodeType===3);
     if(copy)copy.textContent=' Somar '+(hit?.complete?'RT':'RA')+
      ' do último ataque verificado '+(hit?'('+(hit.complete?hit.rt:hit.ra)+')':'(nenhum)');
    }
   }
   const enemy=read(root,'opponentRa');
   if(enemy!==''){
    const enemyRA=normalize(enemy,0,200,'RA do oponente');
    clash=engine.clash(result,enemyRA,!!field(root,'opponentCritical')?.checked,read(root,'initiator','oponente'),args.p_reaction);
   }
   if(args.p_reaction){s.combat??={};s.combat.reactionUsed=true;}
  }
  if(args.p_kind==='resistencia')resistanceByPhase.set(s.id+':'+currentPhase(s)+':'+args.p_resource,{
   natural:result,current:result,steps:args.p_group_steps,count:number(root,'poolCount'),
   faces:number(root,'poolFaces'),
   signature:JSON.stringify([s.groups?.[{vida:'Corpo',estabilidade:'Mente',alma:'Espírito'}[args.p_resource]],
    [...engine.normalizedConditions(s)].sort()])});
  if(result.complete_attack){
   s.combat??={};s.combat.cbb??={};
   s.combat.cbb.completePending=false;s.combat.cbb.completeAttackId=result.id;
  }
  if(result.complete_damage){
   s.combat??={};s.combat.cbb??={};s.combat.cbb.completeDamageUsed=true;
   lastAttacks.delete(s.id);
   const link=document.querySelector?.('[data-cbb-field="useAttackRa"]');
   if(link){link.checked=false;link.disabled=true}
  }
  responseField(s,result,args.p_kind,dt,clash,root);
  refreshDamageSummaries(s);
  const hazard=s.boss?.scenario;
  if(hazard?.critical===result.special && hazard.skill===args.p_skill && args.p_kind==='teste'){
   statusBySheet.set(s.id,hazard.name+': crítico confirmado. Selecione os alvos no alcance e aplique '+(hazard.effect||'o efeito')+'.');
  }else statusBySheet.set(s.id,'Rolagem verificada.');
  const notice=document.querySelector('.ae-cbb-mesa .ae-cbb-status');
  if(notice)notice.textContent=stateText(s);
 }
 async function executeAction(root,button,cmd){
  const s=sheet(),sync=global.ARQUIVO_SYNC;if(!s||!api.canEditSheet(s.id)||!sync?.cbbAction)throw Error('Chave sem permissão de edição.');
  const args={p_sheet_id:s.id,p_action:cmd,p_ability_index:null,p_resource:null,p_value:null,p_exposure:null};
  if(cmd==='ability'||cmd==='deactivate'||cmd==='pin')args.p_ability_index=normalize(button.dataset.cbbIndex,0,99,'índice da habilidade');
  if(cmd==='party')args.p_value=normalize(button.dataset.cbbParty,6,8,'jogadores');
  if(cmd==='adjust'){
   args.p_resource=read(root,'adjustResource','vida');
   args.p_value=normalize(number(root,'adjustDelta'),-100000,100000,'ajuste');
   if(args.p_value===0)throw Error('Informe um valor diferente de zero.');
  }
  if(['expose','contain','containCorrection','commit'].includes(cmd)){
   args.p_exposure=button?.dataset?.cbbExposure||read(root,'exposure','ofensiva');
   if(cmd==='expose')args.p_value=Number(button.dataset.cbbDelta||1);
   if(cmd==='commit')args.p_resource=read(root,'commitResource','main');
  }
  const response=await sync.cbbAction(args);
  if(!response?.ok)throw Error('O servidor não confirmou a ação.');
  const own={proprio:s.abilityRuntime?.proprio,historia:s.abilityRuntime?.historia};
  for(const key of ['resources','combat','exposures','abilityRuntime','boss','pinnedAbilities',
   'automationEnabled','conditions','restCount','desgaste']){
    if(Object.hasOwn(response,key))s[key]=response[key];
   }
  if(cmd==='contain'&&button?.closest?.('#dialogRoot'))api.closeModal?.();
  if(['phase','round','scene'].includes(cmd))lastAttacks.delete(s.id);
  if(cmd==='reset'){
   let lost=false;
   for(const [key,value] of Object.entries(own)){
    if(value&&!s.abilityRuntime?.[key]){(s.abilityRuntime??={})[key]=value;lost=true}
   }
   if(lost)api.save();
   for(const part of ['proprio','historia'])if(own[part])global.ARQUIVO_FICHA_SYNC?.send(s.id,part,own[part]);
   global.ARQUIVO_FICHA_SYNC?.send(s.id,'assist',{scene:'',mortes:0,emMorte:false,riscos:0,elos:0,esgotamento:0});
   lastResults.delete(s.id);lastAttacks.delete(s.id);modeBySheet.delete(s.id);
   for(const key of resistanceByPhase.keys()){
    if(key.startsWith(s.id+':'))resistanceByPhase.delete(key);
   }
  }
  if(cmd==='complete'){
   const current=testMemory(s);current.context='ataque';current.reaction=false;
   testBySheet.set(s.id,current);modeBySheet.set(s.id,'teste');
   lastAttacks.delete(s.id);
  }
  statusBySheet.set(s.id,cmd==='reset'?'Ficha reiniciada.':cmd==='toggleAutomation'?
   (s.automationEnabled===false?'Automação desativada.':'Automação reativada.'):
   cmd==='complete'?'Ação Completa registrada. Principal e reação consumidas; role um ataque.':
    response.info?.recoveredAlma!==undefined?
     'Exposição Espiritual: +'+response.info.recoveredAlma+' ALMA; penalidade de Espírito aplicada.':
    response.info?.chargedCost!==undefined?'Custo: '+response.info.chargedCost+' ALMA':
   cmd==='party'?'Confronto ajustado para '+args.p_value+' jogadores.':
   cmd==='pin'?(response.info?.active?'Habilidade fixada no Resumo.':'Habilidade desafixada.'):
   cmd==='contain'?'Contenção aplicada no Desfecho: exposição reduzida em 1 nível.':
   cmd==='containCorrection'?'Correção manual confirmada: exposição reduzida em 1 nível.':
   'Ação registrada.');
  refreshAfterAction(button||root);
  refreshDamageSummaries(s);
 }
 function switchMode(s,mode,root){
  if(!['teste','dano','resistencia','recuperacao','turno','recursos'].includes(mode))return;
  modeBySheet.set(s.id,mode);
  if(!root)return;
  const panelMode=['dano','resistencia','recuperacao'].includes(mode)?'pool':mode;
  for(const item of root.querySelectorAll('[data-cbb-panel]'))item.hidden=item.dataset.cbbPanel!==panelMode;
  for(const item of root.querySelectorAll('[data-cbb-mode]')){
   const active=item.dataset.cbbMode===mode;
   item.classList.toggle('is-active',active);item.setAttribute('aria-pressed',String(active));
  }
  if(panelMode==='pool'){
   const kind=field(root,'poolMode');if(kind)kind.value=mode;
   const resist=root.querySelector?.('[data-cbb-resist-controls]');
   if(resist)resist.hidden=mode!=='resistencia';
   if(mode==='resistencia'){
    const qty=field(root,'poolCount');if(qty)qty.value='0';
    const src=field(root,'source');if(src)src.value='';
   }
   refreshResistance(root,s);
  }
  if(mode==='recursos'||mode==='turno'){
   const picker=field(root,'manageMode');
   if(picker)picker.value=mode;
  }
 }
 const refreshAfterAction=source=>{
  // Na Biblioteca e nas demais abas, atualizar SOMENTE o painel portátil:
  // reconstruir #page faria o jogador perder o trecho de regra que estava lendo.
  if(source?.closest?.('#aeQuickSheetRoot')&&global.ARQUIVO_QUICK_SHEET?.refresh){
   global.ARQUIVO_QUICK_SHEET.refresh(true);
  }else api.render();
 };
 async function correctTurn(s,cmd,source=null){
  const sync=global.ARQUIVO_SYNC;
  if(!s||!api.canEditSheet(s.id)||!sync?.cbbCorrectTurn)throw Error('Correção não autorizada.');
  const action={resetMain:'reset_main',resetReaction:'reset_reaction',cancelComplete:'cancel_complete'}[cmd];
  if(!action)throw Error('Correção inválida.');
  const response=await sync.cbbCorrectTurn(s.id,action);
  if(!response?.ok||!response?.combat)throw Error('O servidor não confirmou a correção do turno.');
  s.combat=response.combat;
  if(cmd==='cancelComplete')lastAttacks.delete(s.id);
  statusBySheet.set(s.id,cmd==='resetMain'?'Ação principal marcada como disponível.':
   cmd==='resetReaction'?'Reação marcada como disponível.':'Declaração da Ação Completa cancelada.');
  refreshAfterAction(source);
 }
 async function executeLivePhase(cmd,root){
  const sync=global.ARQUIVO_SYNC,s=sheet();
  if(!s||!sync?.liveCombatPhase||!api.master?.())throw Error('Somente o mestre controla a fase global.');
  if(!on())throw Error('Conecte-se para sincronizar a sessão.');
  const mapping={liveEnable:'enable',liveDisable:'disable',liveAdvance:'advance',liveSet:'set'};
  const action=mapping[cmd];
  if(!action)throw Error('Ação de sessão inválida.');
  const chosen=action==='set'?read(root,'livePhase',sessionPhase(s)):null;
  const response=await sync.liveCombatPhase(action,s.id,chosen);
  if(!response?.ok)throw Error('A sessão não confirmou a mudança de fase.');
  if(response.liveCombat)api.db.site.liveCombat=response.liveCombat;
  else if(api.db.site)delete api.db.site.liveCombat;
  if(response.combat)s.combat=response.combat;
  lastAttacks.delete(s.id);
  statusBySheet.set(s.id,action==='enable'?'Fases sincronizadas com a Sessão ao Vivo.':
   action==='disable'?'Controle individual da fase restaurado.':'Nova fase enviada às fichas da sessão.');
  api.render();
  // Receba o snapshot completo; outras fichas são sempre atualizadas pelo servidor.
  sync.refresh?.(true)?.catch?.(()=>{});
 }
 async function onClick(event){
  const selectSkill=event.target?.closest?.('[data-cbb-pick-skill]');
  if(selectSkill?.dataset?.cbbPickSkill){
   event.preventDefault();event.stopPropagation();
   const sh=sheet(),root=selectSkill.closest?.('.ae-ficha-skills')?.querySelector('.ae-cbb-quick');
   const input=field(root,'skill'),name=selectSkill.dataset.cbbPickSkill;
   if(!sh||!root||!input||!skillNames.includes(name)||busy)return;
   if(!on()||!api.canEditSheet(sh.id)||sh.automationEnabled===false){
    api.toast('Rolagem indisponível','Entre com a chave da ficha e ative a automação.',true);return;
   }
   // O botão ROLAR faz o teste, sem exigir um segundo clique ou gastar reação sem aviso.
   input.value=name;
   const context=field(root,'context'),reaction=field(root,'reaction');
   if(context)context.value='geral';
   if(reaction)reaction.checked=false;
   const current=testMemory(sh);current.skill=name;current.context='geral';current.reaction=false;
   testBySheet.set(sh.id,current);
   refreshPreview(root,sh);
   busy=true;lockResult(selectSkill,true);
   try{await executeRoll(root,'skill')}
   catch(error){api.toast('Rolagem não registrada',String(error?.message||error),true)}
   finally{busy=false;lockResult(selectSkill,false)}
   return;
  }
  const step=event.target?.closest?.('[data-cbb-step]');
  if(step?.dataset?.cbbStep){
   event.preventDefault();event.stopPropagation();
   if(step.disabled||busy)return;
   const root=step.closest?.('.ae-cbb-mesa')||document.querySelector('.ae-cbb-mesa');
   const sh=sheet(),target=field(root,step.dataset.cbbStep);
   if(!sh||!api.canEditSheet(sh.id)||sh.automationEnabled===false||!on()||!target||target.disabled)return;
   target.value=String(safeSteps(Number(target.value||0)+Number(step.dataset.cbbDelta||0)));
   if(step.dataset.cbbStep==='resistSteps')refreshResistance(root,sh);
   else refreshPreview(root,sh);
   return;
  }
  const mode=event.target?.closest?.('[data-cbb-mode]');
  if(mode?.dataset?.cbbMode){
   event.preventDefault();event.stopPropagation();
   const sh=sheet();if(sh)switchMode(sh,mode.dataset.cbbMode,mode.closest('.ae-cbb-mesa'));
   return;
  }
  const b=event.target?.closest?.('[data-cbb-command]');if(!b)return;
  event.preventDefault();event.stopPropagation();
  if(busy)return;
  const cmd=b.dataset.cbbCommand,sh=sheet();if(!sh)return;
  if(sh.automationEnabled===false&&!['toggleAutomation','reset','pin','liveEnable','liveDisable','liveAdvance','liveSet'].includes(cmd)){
   api.toast('Automação desativada','Volte ao modo Automático, no topo da ficha, para usar a Mesa.',true);
   return;
  }
  if(cmd==='abilityPool'){
   const index=Number(b.dataset.cbbIndex),ab=sh.abilities?.[index],pool=engine.abilityPool(ab);
   if(!pool)return;
   modeBySheet.set(sh.id,pool.kind);
   const compact=!!b.closest?.('#aeQuickSheetRoot');
   if(compact)global.ARQUIVO_QUICK_SHEET?.navigate?.('mesa');
   else document.querySelector('.ae-ficha-navigation [data-tab="mesa"]')?.click();
   const root=compact?document.querySelector('#aeQuickSheetRoot .ae-cbb-mesa'):
    document.querySelector('#page .ae-cbb-mesa');
   if(root){
    field(root,'poolMode').value=pool.kind;
    field(root,'poolCount').value=String(pool.count);
    if(pool.faces)field(root,'poolFaces').value=String(pool.faces);
    const flat=field(root,'flat');if(flat)flat.value=String(pool.flat||0);
    field(root,'source').value=String(index);
   }
   statusBySheet.set(sh.id,'Dados carregados de '+ab.name+'. Confirme modificadores antes de rolar.');
   const status=root?.querySelector('.ae-cbb-status');if(status)status.textContent=stateText(sh);
   return;
  }
  if(!on()){api.toast('Conexão necessária','Entre com uma chave para registrar ações e rolagens.',true);return;}
  const root=b.closest('.ae-cbb-mesa')||document.querySelector('.ae-cbb-mesa');
  if(['resetMain','resetReaction','cancelComplete'].includes(cmd)){
   if(typeof api.confirmSite!=='function'){
    api.toast('Confirmação indisponível','Abra a ficha completa para corrigir o turno.',true);return;
   }
   const title=cmd==='cancelComplete'?'CANCELAR AÇÃO COMPLETA?':'CORRIGIR MARCAÇÃO?';
   const message=cmd==='cancelComplete'?
    'Cancelar a declaração ainda pendente? O servidor só permite o cancelamento antes da rolagem do ataque.':
    'Marcar '+(cmd==='resetMain'?'a ação principal':'a reação')+' como disponível nesta rodada? Isto não devolve ALMA nem desfaz efeitos já realizados.';
   api.confirmSite(title,message,()=>{
    if(busy)return;
    busy=true;lockResult(b,true);
    correctTurn(sh,cmd,b).catch(error=>api.toast('Correção não realizada',String(error?.message||error),true))
     .finally(()=>{busy=false;lockResult(b,false)});
   });
   return;
  }
  if(cmd==='containCorrection'){
   api.confirmSite('CORRIGIR EXPOSIÇÃO?',
    'Esta é uma correção manual: reduz 1 nível da Exposição selecionada, mesmo fora do Desfecho ou após Comprometimento. Não substitui a Contenção normal. Confirmar?',
    ()=>{
     if(busy)return;
     busy=true;lockResult(b,true);
     executeAction(root,b,cmd).catch(error=>api.toast('Correção não realizada',String(error?.message||error),true))
      .finally(()=>{busy=false;lockResult(b,false)});
    });
   return;
  }
  if(cmd==='reset'){
   if(!api.master?.()){
    api.toast('Somente mestre','O reinício integral da ficha é reservado ao mestre.',true);
    return;
   }
   if(typeof api.confirmSite!=='function'){
    api.toast('Confirmação indisponível','Não foi possível confirmar o reinício.',true);
    return;
   }
   api.confirmSite('REINICIAR FICHA?',
    'Restaurar Vida, Estabilidade e ALMA, zerar condições e exposições, encerrar efeitos e voltar à primeira rodada? A construção da ficha e o histórico de rolagens serão preservados.',
    ()=>{
     if(busy)return;
     busy=true;lockResult(b,true);
     executeAction(root,b,cmd).catch(error=>api.toast('Reinício não realizado',String(error?.message||error),true))
      .finally(()=>{busy=false;lockResult(b,false)});
    });
   return;
  }
  busy=true;lockResult(b,true);
  try{
   if(['liveEnable','liveDisable','liveAdvance','liveSet'].includes(cmd))await executeLivePhase(cmd,root);
   else if(cmd==='skill'||cmd==='pool')await executeRoll(root,cmd);
   else await executeAction(root,b,cmd);
  }catch(error){api.toast('Ação não realizada',String(error?.message||error),true)}
  finally{busy=false;lockResult(b,false)}
 }
 function refreshResistance(root,s=sheet()){
  if(!root||!s)return;
  const target=root.querySelector?.('[data-cbb-resist-status]');
  if(!target)return;
  if(read(root,'poolMode','dano')!=='resistencia'){target.textContent='';return}
  const resource=read(root,'poolResource','vida');
  const group={vida:'Corpo',estabilidade:'Mente',alma:'Espírito'}[resource]||'Corpo';
  const original=Number(s.groups?.[group]||4);
  const steps=safeSteps(read(root,'resistSteps','0'));
  const count=Number(read(root,'poolCount','0'));
  const baseProtection=Number(read(root,'poolFaces','8'));
  const fragile=engine.normalizedConditions(s).has('fragilizado');
  const natural=engine.stepDie(s,original,steps+(fragile&&count===0?-1:0));
  const protection=count>0?' · proteção d'+engine.stepDie(s,baseProtection,fragile?-1:0):'';
  target.textContent='Resistência: '+group+' d'+natural+protection+
   (fragile?' · Fragilizado aplicado':'');
 }
 function onChange(event){
  const target=event.target,key=target?.dataset?.cbbField;
  if(!key)return;
  const root=target.closest?.('.ae-cbb-mesa'),s=sheet();
  if(!root||!s)return;
  if(['groupSteps','skillSteps','resistSteps'].includes(key)&&event.type==='change'){
   const numeric=Number(target.value);
   target.value=String(target.value===''||!Number.isInteger(numeric)?0:safeSteps(numeric));
  }
  if(key==='manageMode'&&['turno','recursos'].includes(target.value)){switchMode(s,target.value,root);return}
  if(key==='poolMode'&&['dano','resistencia','recuperacao'].includes(target.value)){
   modeBySheet.set(s.id,target.value);
  }
  if(key==='poolMode'){
   const resist=root.querySelector?.('[data-cbb-resist-controls]');
   if(resist)resist.hidden=target.value!=='resistencia';
  }
  if(key==='poolMode'&&target.value==='resistencia'){
   const qty=field(root,'poolCount');if(qty)qty.value='0';
   const src=field(root,'source');if(src)src.value='';
   const flat=field(root,'flat');if(flat)flat.value='0';
  }
  if(key==='source'){
   const index=Number(target.value);
   if(target.value!==''&&s.abilities?.[index]){
    const pool=engine.abilityPool(s.abilities[index]);
    if(pool){
     const qty=field(root,'poolCount');if(qty)qty.value=String(pool.count);
     const faces=field(root,'poolFaces');if(faces&&pool.faces)faces.value=String(pool.faces);
     const flat=field(root,'flat');if(flat)flat.value=String(pool.flat||0);
     const mode=field(root,'poolMode');if(mode)mode.value=pool.kind;
    }
   }
  }
  if(['skill','context','groupSteps','skillSteps','reaction','vision','sense','otherTarget'].includes(key))
   refreshPreview(root,s);
  if(['poolMode','poolCount','poolFaces','poolResource','resistSteps','source'].includes(key))
   refreshResistance(root,s);
 }
 function onInput(event){
  if(['groupSteps','skillSteps','resistSteps'].includes(event.target?.dataset?.cbbField))onChange(event);
 }
 document.addEventListener('click',onClick);
 document.addEventListener('change',onChange);
 document.addEventListener('input',onInput);
 global.addEventListener?.('arquivo-online-snapshot',()=>{
  const active=sheet();
  // A troca de fase compartilhada chega por sincronização mesmo se a ficha estiver no Resumo.
  if(active&&api.canEditSheet(active.id))maybeShowContainment(active,{canEdit:true});
  const root=document.querySelector?.('.ae-cbb-mesa');
  if(root?.dataset?.cbbSheet===api.currentSheet){refreshPreview(root);refreshResistance(root)}
  refreshDamageSummaries();
 });
 global.ARQUIVO_CBB_UI=Object.freeze({render,renderSkillQuick,abilityActions,abilitySummary,engine,refreshPreview,refreshResistance,refreshDamageSummaries,handleClick:onClick,handleChange:onChange,handleInput:onInput});
})(window);