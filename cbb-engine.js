/* Arquivo Espiritual — motor determinístico de prévia, Livro I e Livro II.
 * O servidor continua sendo autoridade para rolagens e gastos sincronizados.
 * Não contém regras especiais de personagens, talentos ou nomes de habilidade.
 */
(function(global){
 'use strict';
 const GROUPS=Object.freeze({
  Corpo:['Vigor','Fortitude','Destreza','Atenção','Sigilo','Precisão'],
  Mente:['Cultura','Determinação','Raciocínio','Tática','Instinto','Lábia'],
  Espírito:['Presença','Sensibilidade','Integridade','Disciplina','Manipulação','Liberação']
 });
 const DIE_FACES=Object.freeze([2,4,6,8,10,12,14,16,18,20]);
 const NORMAL_DICE=Object.freeze([4,6,8,10,12]);
 const groupOf=skill=>Object.keys(GROUPS).find(group=>GROUPS[group].includes(skill))||null;
 const positiveInt=(n,min,max)=>Number.isInteger(Number(n))&&Number(n)>=min&&Number(n)<=max;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number.isFinite(Number(n))?Number(n):0));
 const lower=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const normalizedConditions=sheet=>new Set((Array.isArray(sheet?.conditions)?sheet.conditions:[])
  .filter(x=>typeof x==='string').map(x=>x.trim().toLocaleLowerCase('pt-BR')));
 function dieFormula(text,kind='dano'){
  const source=String(text||'');
  const search=kind==='recuperacao'
   ?/(?:recupera(?:r|ção)?|restaura(?:r)?|recupere)\s+\+?(\d{1,2})\s*d\s*(4|6|8|10|12|14|16|18|20)\b/i
   :/(?:^|[\n>])\s*(?:\*\*)?dano(?:\*\*)?\s*:\s*\+?(\d{1,2})\s*d\s*(4|6|8|10|12|14|16|18|20)\b/i;
  const found=source.match(search);
  return found?{count:Number(found[1]),faces:Number(found[2])}:null;
 }
 const abilityPool=ability=>{
  // Técnicas construídas pelo Livro II usam dados estruturados; não dependem de
  // inferir uma expressão no texto. O texto do mestre permanece intacto.
  const t=ability?.libraryType==='tecnica'?ability.technique:null;
  if(t){
   const points=Number(t.damagePoints)||0;
   const packages=[null,[1,4,1],[1,6,2],[1,8,3],[2,6,5],[2,8,7],[3,6,9]];
   if(points>0&&Number.isInteger(points)&&points<packages.length){
    const [count,faces,flat]=packages[points];
    return t.damageStyle==='dice'?{kind:'dano',count,faces,flat:0,fromTechnique:true}:
     {kind:'dano',count:0,faces:0,flat,fromTechnique:true};
   }
   if(t.properties?.includes('recuperacao'))return {kind:'recuperacao',count:1,faces:4,flat:0,fromTechnique:true};
   if(t.properties?.includes('protecao'))return {kind:'resistencia',count:1,faces:4,flat:0,fromTechnique:true};
  }
  const damage=dieFormula(ability?.description,'dano');
  if(damage)return {kind:'dano',...damage};
  const healing=dieFormula(ability?.description,'recuperacao');
  return healing?{kind:'recuperacao',...healing}:null;
 };
 const abilityPhase=ability=>{
  const phases={preparacao:'Preparação',distancia:'Distância',duelo:'Duelo',desfecho:'Desfecho'};
  const explicit=lower(ability?.costConfig?.phase||ability?.phase||'');
  if(phases[explicit])return phases[explicit];
  const text=lower(String(ability?.usage||'')+' '+String(ability?.description||'').slice(0,480));
  const match=text.match(/(?:fase\s*:\s*|na fase de\s+|durante a fase de\s+)(preparacao|distancia|duelo|desfecho)\b/);
  return match?phases[match[1]]:'Livre';
 };
 function isItemDamageActive(sheet,item){
  if(!item||item.equipped===false||!Number.isFinite(Number(item.damageBonus))||Number(item.damageBonus)===0)return false;
  if(!item.linkedAbility)return true;
  const abilities=Array.isArray(sheet?.abilities)?sheet.abilities:[];
  const ix=abilities.findIndex(a=>String(a?.abilityId||a?.automation?.id||a?.name)===String(item.linkedAbility));
  if(ix<0)return false;
  const ab=abilities[ix],id=String(ab.abilityId||ab.automation?.id||'legacy:'+ix);
  const active=sheet?.abilityRuntime?.billing?.[id];
  return ab.costConfig?.mode==='activation'&&active?.active===true&&Number(active.scene)===Number(sheet?.combat?.scene||1);
 }
 const activeDamageEffects=sheet=>(Array.isArray(sheet?.inventory?.items)?sheet.inventory.items:[])
  .filter(item=>isItemDamageActive(sheet,item)).map(item=>({name:String(item.name||'Equipamento'),amount:Number(item.damageBonus)}));
 const activeDamageBonus=sheet=>activeDamageEffects(sheet).reduce((sum,v)=>sum+v.amount,0);
 function stepDie(_sheet,base,delta,opts={}){
  const idx=DIE_FACES.indexOf(Number(base));
  if(idx<0)return 4;
  const allowedSpecial=!!opts.special;
  const max=allowedSpecial?DIE_FACES.length-1:Math.max(idx,DIE_FACES.indexOf(12));
  return DIE_FACES[Math.floor(clamp(idx+Number(delta||0),DIE_FACES.indexOf(4),max))];
 }
 function previewSkill(sheet,skill,context='geral',manualGroup=0,manualSkill=0,flags={}){
  const group=groupOf(skill),baseGroup=Number(sheet?.groups?.[group]||4),baseSkill=Number(sheet?.skills?.[skill]??4);
  const conditions=normalizedConditions(sheet),reasons=[];
  const manualG=Math.floor(clamp(manualGroup,-5,5)),manualS=Math.floor(clamp(manualSkill,-5,5));
  const autoFail=baseSkill===0;
  let automaticGroup=0,automaticSkill=0,conditionalSkill=0;
  const add=(name,steps)=>{automaticSkill+=steps;reasons.push({name,steps,target:'pericia'})};
  if(conditions.has('confuso')&&group==='Mente')add('Confuso',-1);
  if(conditions.has('suprimido')&&group==='Espírito')add('Suprimido',-1);
  if(conditions.has('exausto')&&group==='Corpo')add('Exausto',-1);
  if(conditions.has('atordoado'))add('Atordoado',-1);
  if(conditions.has('desorientado')&&['ataque','defesa'].includes(context))add('Desorientado',-1);
  if(conditions.has('derrubado')&&context==='defesa')add('Derrubado',-1);
  const ex=sheet?.exposures||{};
  let exposure=0;
  if(context==='ataque')exposure=Math.floor(clamp(ex.ofensiva,0,3));
  if(context==='defesa'){
   const n=Math.floor(clamp(ex.defensiva,0,3));
   exposure=n===3?2:n===2?1:n===1&&!flags.reaction?1:0;
  }
  if(group==='Espírito')exposure+=Math.floor(clamp(ex.espiritual,0,3));
  if(exposure){
   if(baseSkill===4){automaticGroup-=exposure;reasons.push({name:'Exposição',steps:-exposure,target:'grupo'});}
   else add('Exposição',-exposure);
  }
  if(flags.vision&&conditions.has('cego')){conditionalSkill-=2;reasons.push({name:'Cego',steps:-2,target:'pericia'})}
  if(flags.vision&&conditions.has('ofuscado')){conditionalSkill--;reasons.push({name:'Ofuscado',steps:-1,target:'pericia'})}
  if(flags.sense&&conditions.has('insensível')){conditionalSkill--;reasons.push({name:'Insensível',steps:-1,target:'pericia'})}
  if(flags.otherTarget&&context==='ataque'&&conditions.has('provocado')){conditionalSkill--;reasons.push({name:'Provocado',steps:-1,target:'pericia'})}
  // Reação aumenta apenas o dado de perícia do defensor em um passo; pode alcançar d14.
  const reaction=!!flags.reaction&&context==='defesa'&&!conditions.has('atordoado');
  if(reaction){conditionalSkill++;reasons.push({name:'Reação',steps:1,target:'pericia'})}
  // Penalidades registradas pelos assistentes da ficha (Elos e Esgotamento): vão junto da rolagem.
  let extraGroup=0,extraSkill=0;
  for(const p of global.ARQUIVO_FICHA_AUTO?.penalties(sheet,group,skill,context)||[]){
   if(baseSkill===4){extraGroup+=p.steps;reasons.push({name:p.name,steps:p.steps,target:'grupo'});}
   else{extraSkill+=p.steps;reasons.push({name:p.name,steps:p.steps,target:'pericia'});}
  }
  const submittedSkill=Math.floor(clamp(manualS+conditionalSkill+extraSkill,-5,5));
  const submittedGroup=Math.floor(clamp(manualG+extraGroup,-5,5));
  return {group,skill,baseGroup,baseSkill,autoFail,groupDie:stepDie(sheet,baseGroup,automaticGroup+submittedGroup),
   skillDie:autoFail?0:stepDie(sheet,baseSkill,automaticSkill+submittedSkill,{special:reaction}),
   automaticGroup,automaticSkill,manualGroup:manualG,manualSkill:manualS,conditionalSkill,submittedSkill,submittedGroup,reasons,
   conditions,hasFear:conditions.has('amedrontado'),
   reactionBlocked:conditions.has('atordoado')&&context==='defesa',
   visionApplicable:conditions.has('cego')||conditions.has('ofuscado'),
   senseApplicable:conditions.has('insensível'),otherTargetApplicable:conditions.has('provocado')&&context==='ataque'};
 }
 function clash(own,opponent,opponentCritical=false,initiator='oponente',_reaction=false){
  // O Livro I disputa RA, inclusive quando uma Reação concede passo adicional.
  const self=Number(own?.ra),other=Number(opponent);
  if(!Number.isFinite(self)||!Number.isFinite(other)||other<0)return null;
  const ownCrit=own?.special==='CRÍTICO MÁXIMO',ownFail=own?.special==='FALHA CRÍTICA';
  if(ownFail)return {win:false,reason:'Falha Crítica'};
  if(ownCrit!==Boolean(opponentCritical))return {win:ownCrit,reason:'Prioridade de Crítico Máximo'};
  if(self===other)return {win:initiator==='voce',reason:'Empate: vence quem iniciou a ação'};
  return {win:self>other,reason:'Maior RA'};
 }
 function rollSummary(result){
  const dice=(result?.dice||[]).map(d=>{
   const value=Number(d?.effective??d?.value);
   return 'd'+Number(d.sides)+': '+String(d.value)+(d.canceled?' (anulado)':d.criticalApplied?' → '+value+' (crítico)':d.maximized?' → '+value:'');
  });
  return {dice,rt:Number(result?.rt??result?.total??0),ra:Number(result?.ra??0),rb:Number(result?.rb??0),special:String(result?.special||'')};
 }
 global.ARQUIVO_CBB_ENGINE=Object.freeze({GROUPS,DIE_FACES,groupOf,positiveInt,dieFormula,abilityPool,
  isItemDamageActive,activeDamageEffects,activeDamageBonus,abilityPhase,clash,rollSummary,previewSkill,stepDie,normalizedConditions});
})(window);
