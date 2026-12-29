/* Criador responsivo — Livro II. Dados de jogo permanecem em suas estruturas existentes. */
(function(global){
 'use strict';
 const rules=global.ARQUIVO_FICHA_SISTEMA;
 if(!rules)return;
 const esc=rules.escape,GR=rules.GROUPS;
 const ks=['vida','estabilidade','alma'];
 const label=k=>({vida:'Vida',estabilidade:'Estabilidade',alma:'Alma'})[k]||k;
 function choice(value,text,active){return '<option value="'+esc(value)+'"'+(String(value)===String(active)?' selected':'')+'>'+esc(text)+'</option>'}
 const number=(key,name,value,min=0,max=99)=>'<label>'+esc(name)+'<input type="number" step="1" min="'+min+'" max="'+max+'" data-ficha-v2="'+esc(key)+'" value="'+esc(value)+'"></label>';
 const readOnly=(name,value)=>'<div class="ae-v2-metric"><span>'+esc(name)+'</span><strong>'+esc(value)+'</strong></div>';
 const sec=(id,title,body,hint='')=>'<section class="ae-v2-section" data-editor-section="'+esc(id)+'"><h3>'+esc(title)+'</h3>'+ (hint?'<p class="ae-v2-section-hint">'+hint+'</p>':'')+body+'</section>';
 function userScope(s){return rules.enabled(s)}
 function progressSummary(s,p){
  if(p.legacy)return '<p>Ficha anterior à revisão. Os dados permanecem intactos até uma conversão voluntária.</p>';
  const money=(title,used,total)=>'<div class="ae-v2-progress-meter"><span>'+esc(title)+'</span><strong>'+used+' / '+total+'</strong><i style="--pct:'+Math.min(100,100*used/Math.max(total,1)).toFixed(1)+'%"></i></div>';
  const grouped=['Corpo','Mente','Espírito'].map(g=>money(g+' · perícias',p.perGroup[g].used,p.perGroup[g].available+p.freeBudget)).join('');
  return '<div class="ae-v2-budget">'+
    readOnly('Grau de construção',p.grade)+readOnly('Pontos de Grupo',rules.NAMES.map(g=>p.groups[g].points).reduce((a,b)=>a+b,0)+' / '+p.groupTotal)+
    readOnly('Pontos livres restantes',p.freeRemaining)+readOnly('Vitalidade disponível',p.vitalityRemaining)+
    readOnly('Vagas · Habilidades',p.slotUsed.abilities+' / '+p.slots.abilities)+readOnly('Vagas · Técnicas',p.slotUsed.techniques+' / '+p.slots.techniques)+
    '<div class="ae-v2-progress-list">'+grouped+'</div></div>';
 }
 function identity(s,context,p){
  const races=[...new Set([...(context.races||[]),s.race].filter(Boolean))];
  const classes=[...new Set([...(context.classes||[]),s.className].filter(Boolean))];
  const basic='<div class="ae-v2-fields">'+
    '<label>Nome do personagem<input type="text" maxlength="140" required data-edit="name" value="'+esc(s.name)+'"></label>'+
    (s.creation.invalidCustom?'<label>Raça personalizada<input type="text" maxlength="40" data-edit="race" placeholder="Raça do personagem" value="'+esc(s.race||'')+'"></label>':'<label>Raça<select data-edit="race">'+choice('','Escolher raça',s.race)+races.map(x=>choice(x,x,s.race)).join('')+'</select></label>')+
    (s.creation.invalidCustom?'<label>Classe personalizada<input type="text" maxlength="100" data-edit="className" placeholder="Classe do personagem" value="'+esc(s.className||'')+'"></label>':'<label>Classe<select data-edit="className">'+choice('','Escolher classe',s.className)+classes.map(x=>choice(x,x,s.className)).join('')+'</select></label>')+
    (context.master?number('xp','Experiência (XP)',s.xp||0,0,9999):readOnly('Experiência (XP) · atribuída pelo mestre',s.xp||0))+
    readOnly('Nível I–VII (por XP)',s.level||1)+
    '</div><div class="ae-v2-fields"><label>Imagem / GIF (até 15 MB)<input type="file" id="formImage" accept="image/gif,image/png,image/jpeg,image/webp"></label>'+
    '<label>Endereço direto da imagem<input type="url" data-edit="image" placeholder="https://…" value="'+esc(/^https?:\/\//.test(s.image||'')?s.image:'')+'"></label></div>';
  const privacy=context.master?'<div class="ae-v2-fields"><label>Responsável<select data-edit="ownerKeyId">'+choice('','Sem responsável',s.ownerKeyId)+
    (context.keys||[]).filter(x=>x.kind==='player').map(x=>choice(x.id,x.name,s.ownerKeyId)).join('')+'</select></label>'+
    '<label class="ae-v2-check"><input type="checkbox" data-edit="masterOnly"'+(s.masterOnly?' checked':'')+'> Ficha exclusiva do mestre</label>'+
    '<label class="ae-v2-check"><input type="checkbox" data-edit="locked"'+(s.locked?' checked':'')+'> Restringir visualização a jogadores vinculados</label></div>':
    '<label class="ae-v2-check"><input type="checkbox" data-edit="locked"'+(s.locked?' checked':'')+'> Ficha reservada a jogadores vinculados</label>';
  return sec('identity','Identidade',basic+privacy,
    'Personagens começam no nível I. XP é acumulativa; o mestre reconhece o avanço de nível.');
 }
 function raceNote(s,p){
  const r=rules.raceOf(s),out=[];
  if(r.groups)out.push('<label class="ae-v2-check"><input type="checkbox" data-ficha-v2="raceGroups"'+(s.creation.useRaceGroups?' checked':'')+'> Usar os pontos da raça: '+rules.NAMES.map(g=>g+' '+r.groups[g]).join(', ')+'</label>');
  const list=[];
  if(r.move)list.push('até '+r.move+' pontos de perícia podem passar de um grupo para outro'+(p.moved?' ('+p.moved+' em uso)':''));
  if(r.overCap)list.push(r.overCap===1?'uma perícia passa um grau acima do limite':r.overCap+' perícias passam um grau acima do limite');
  if(r.skill)list.push(r.skill+' pontos de perícia extras');
  if(r.vitality)list.push(r.vitality+' pontos de Vitalidade extras');
  if(r.abilities)list.push(r.abilities+' vagas de Habilidade extras');
  if(r.techniques)list.push(r.techniques+' vagas de Técnica extras');
  if(r.resist)list.push('resistências com '+(r.resist>0?'+':'−')+Math.abs(r.resist)+' passo');
  if(list.length)out.push('<p class="ae-v2-small">'+esc(s.race)+': '+esc(list.join('; '))+'.</p>');
  return out.join('');
 }
 function groupEditor(s,p){
  const c=s.creation,fixed=rules.raceGroups(s);
  const selectors=rules.NAMES.map(g=>{
   const base=c.baseGroups[g],current=p.groups[g];
   return '<label class="ae-v2-group"><span>'+esc(g)+'</span>'+
    (c.invalidCustom?'<input type="number" step="1" min="1" max="9999" data-ficha-v2="customBase.'+esc(g)+'" value="'+esc(base)+'">':'<select data-ficha-v2="base.'+esc(g)+'"'+(fixed?' disabled':'')+'>'+
    (fixed?[fixed[g]]:[1,2,3]).map(n=>choice(n,n+' ponto'+(n===1?'':'s')+' · d'+rules.die(n),base)).join('')+'</select>')+
    '<small>'+current.points+' pontos · dado automático d'+current.die+(c.invalidCustom?' (máximo do motor)':'')+'</small></label>';
  }).join('');
  const gains=rules.PROGRESS_LEVELS.filter(n=>p.level>=n).map(lv=>'<label>Grupo recebido no nível '+lv+
    '<select data-ficha-v2="gain.'+lv+'">'+choice('','Escolha o grupo',c.groupGains[lv]||'')+rules.NAMES.map(g=>choice(g,g,c.groupGains[lv])).join('')+'</select></label>').join('');
  const special=p.level>1?'<p class="ae-v2-small">Os aumentos obtidos nos níveis III, V e VII acrescentam um ponto de Grupo e dois pontos de Perícia vinculados ao grupo escolhido.</p>':'';
  return sec('groups','Grupos',raceNote(s,p)+'<div class="ae-v2-fields ae-v2-groups">'+selectors+'</div>'+
    (gains?'<div class="ae-v2-fields">'+gains+'</div>':'')+special,
    fixed?'A distribuição inicial vem da raça. A progressão permite chegar até cinco.':'Seis pontos na criação: um a três por grupo. A progressão permite chegar até cinco.');
 }
 function skillsEditor(s,p){
  const custom=!!s.creation.invalidCustom;
  const over=Number(rules.raceOf(s).overCap||0),all=rules.NAMES.flatMap(g=>GR[g]);
  const picks=Array.from({length:over},(_,i)=>'<label>Perícia acima do limite<select data-ficha-v2="raceSkill.'+i+'">'+choice('','Escolher perícia',s.creation.raceSkills?.[i]||'')+all.map(k=>choice(k,k,s.creation.raceSkills?.[i])).join('')+'</select></label>').join('');
  const groups=rules.NAMES.map(g=>{
   const budget=p.perGroup[g];
   return '<div class="ae-v2-skill-group"><header><h4>'+esc(g)+'</h4><span>'+budget.used+' pontos investidos · '+
    budget.inefficiencies+'/'+budget.maxIneff+' Ineficiências</span></header><div class="ae-v2-skill-grid">'+GR[g].map(k=>{
     const score=Number(s.skills?.[k]??4),caps=rules.capFor(s,k,p.level);
     const options=[choice(0,'Ineficiência · grau 0',score)];
     for(let n=1;n<=caps;n++)options.push(choice(rules.SKILL_DIE[n],'d'+rules.SKILL_DIE[n]+' · grau '+n,score));
     if(!custom&&!options.some(o=>o.includes('value="'+score+'"'))){options.push(choice(score,'d'+score+' · valor existente, requer revisão',score))}
     const customValue=s.creation.customSkills?.[k];
     return '<label>'+esc(k)+(custom?'<input type="number" step="1" min="0" max="9999" data-ficha-v2="customSkill.'+esc(k)+'" value="'+esc(customValue??score)+'" aria-label="Dado personalizado de '+esc(k)+'">'+
       (customValue!==undefined&&!([0,4,6,8,10,12,20].includes(Number(customValue)))?'<small>Registrado: d'+esc(customValue)+' · rolagem automática ainda usa d'+score+'.</small>':''):
       '<select data-ficha-v2="skill.'+esc(k)+'">'+options.join('')+'</select>')+'</label>';
    }).join('')+'</div></div>';
  }).join('');
  return sec('skills','Perícias',(picks?'<div class="ae-v2-fields">'+picks+'</div>':'')+'<div class="ae-v2-skills">'+groups+'</div>',
    'No modo normal, os graus disponíveis respeitam o nível. No modo customizado é possível registrar qualquer valor inteiro entre 0 e 9999; dados fora do sistema são apenas registros até adaptação das automações.');
 }
 function resourceEditor(s,p,context){
  const vitality='<div class="ae-v2-fields">'+ks.map(k=>number('vital.'+k,label(k)+' · Pontos de Vitalidade',s.creation.vitality[k],0,s.creation.invalidCustom?9999:p.vitalityTotal)).join('')+'</div>';
  const maxima='<div class="ae-v2-metrics">'+ks.map(k=>readOnly(label(k)+' máxima',p.maxima[k])).join('')+'</div>';
  const bonuses=context.master?'<details class="ae-v2-advanced"><summary>Ajustes excepcionais autorizados pelo mestre</summary><p>Use apenas para efeitos expressamente definidos pela raça, classe ou história.</p><div class="ae-v2-fields">'+
    ks.map(k=>number('bonus.'+k,'Ajuste de '+label(k),s.creation.adjustments[k],-500,500)).join('')+
    rules.NAMES.map(g=>number('specialGroup.'+g,'Pontos adicionais de '+g,s.creation.specialGroups[g]||0,0,5)).join('')+'</div>'+ 
    '<label class="ae-v2-check"><input type="checkbox" data-ficha-v2="exception"'+(s.creation.approvedExceptional?' checked':'')+'> Aprovar excepcionalidades de perícias, vagas e técnicas</label></details>':'';
  return sec('resources','Vitalidade e recursos',
    '<p class="ae-v2-small">'+p.vitalitySpent+' de '+p.vitalityTotal+' Pontos de Vitalidade investidos. Cada ponto concede +3 Vida, +3 Estabilidade ou +1 Alma.</p>'+vitality+maxima+bonuses,
    'Cálculo automático: base dos grupos, crescimento por nível e Vitalidade. Valores atuais continuam independentes dos máximos.');
 }
 function techniqueEditor(ab,i,level){
  const t=ab.technique||{damagePoints:0,damageStyle:'fixed',properties:[],group:'Espírito',skill:'Manipulação',phase:'duelo',target:''};
  const p=rules.technique(t,level);
  const props='<div class="ae-v2-properties">'+Object.entries(rules.TECH_PROPERTIES).map(([key,def])=>
   '<label class="ae-v2-check"><input type="checkbox" data-ficha-v2="tech.'+i+'.prop.'+key+'"'+((t.properties||[]).includes(key)?' checked':'')+'> '+esc(def.label)+' <small>('+def.cost+')</small></label>').join('')+'</div>';
  return '<details class="ae-v2-tech" open><summary>Construção da técnica · '+p.spent+' / '+p.limit+' Potência · '+p.cost+' Alma</summary>'+
   '<div class="ae-v2-fields">'+
    '<label>Pacote de dano<select data-ficha-v2="tech.'+i+'.damagePoints">'+Array.from({length:7},(_,n)=>choice(n,n+' ponto'+(n===1?'':'s'),t.damagePoints||0)).join('')+'</select></label>'+
    '<label>Tipo de dano<select data-ficha-v2="tech.'+i+'.damageStyle">'+choice('fixed','Fixo',t.damageStyle)+choice('dice','Dados',t.damageStyle)+'</select></label>'+
    '<label>Grupo do teste<select data-ficha-v2="tech.'+i+'.group">'+rules.NAMES.map(g=>choice(g,g,t.group)).join('')+'</select></label>'+
    '<label>Perícia<select data-ficha-v2="tech.'+i+'.skill">'+rules.NAMES.flatMap(g=>GR[g]).map(k=>choice(k,k,t.skill)).join('')+'</select></label>'+
    '<label>Fase<select data-ficha-v2="tech.'+i+'.phase">'+[['preparacao','Preparação'],['distancia','Distância'],['duelo','Duelo'],['desfecho','Desfecho']].map(([a,b])=>choice(a,b,t.phase)).join('')+'</select></label>'+
    '<label>Alvo<input data-ficha-v2="tech.'+i+'.target" value="'+esc(t.target||'')+'" placeholder="Quem ou o que é afetado"></label></div>'+ 
    '<h5>Propriedades</h5>'+props+'<p class="ae-v2-small">'+(p.damage?'Dano da técnica: '+esc(p.damage)+'. ':'Sem pacote de dano. ')+
    'Dano da arma soma-se quando a técnica usar um ataque de arma; máximo um pacote de cada.</p>'+ 
    (p.errors.length?'<p class="ae-v2-alert">'+p.errors.map(esc).join(' ')+'</p>':'')+'</details>';
 }
 function abilitiesEditor(s,p,ctx){
  const canManage=!!ctx.canEdit,items=(s.abilities||[]);
  const cards=items.map((ab,i)=>{
   const t=ab.libraryType==='tecnica';
   if(ctx.abilityOnly!==null&&ctx.abilityOnly!==undefined&&i!==ctx.abilityOnly)return '';
   return '<article class="ae-v2-ability">'+
    '<div class="ae-v2-fields"><label>Nome<input data-ability="'+i+':name" value="'+esc(ab.name||'')+'"></label>'+ 
    '<label>Tipo<select data-ability="'+i+':libraryType">'+choice('habilidade','Habilidade',ab.libraryType)+choice('tecnica','Técnica',ab.libraryType)+'</select></label>'+ 
    '<label>Custo de Alma<input data-ability="'+i+':cost" type="number" min="0" value="'+esc(ab.cost||0)+'"'+(t&&ab.technique?' readonly':'')+'></label>'+ 
    '<label>Limite / frequência<input data-ability="'+i+':usage" maxlength="120" value="'+esc(ab.usage||'')+'"'+(canManage?'':' readonly')+'></label></div>'+ 
    (t?techniqueEditor(ab,i,p.level):'')+
    '<label>Descrição<textarea data-ability="'+i+':description" rows="4"'+(canManage?'':' readonly')+'>'+esc(ab.description||'')+'</textarea></label>'+ 
    '<label>Imagem da habilidade<input type="file" data-ability-image="'+i+'" accept="image/png,image/jpeg,image/webp,image/gif"></label>'+ 
    '<label>Endereço da imagem<input type="url" data-ability="'+i+':image" value="'+esc(/^https?:\/\//.test(ab.image||'')?ab.image:'')+'"></label>'+ 
    '<div class="ae-v2-ability-actions">'+
    (canManage?'<button type="button" class="btn small" data-action="moveAbility:'+i+':-1">↑</button>'+ 
      '<button type="button" class="btn small" data-action="moveAbility:'+i+':1">↓</button>'+ 
      '<button type="button" class="btn small danger" data-action="removeAbility:'+i+'">Remover</button>':'')+'</div></article>';
  }).join('');
  return sec('abilities','Habilidades e técnicas',
    '<div class="ae-v2-slots">'+readOnly('Habilidades',p.slotUsed.abilities+' / '+p.slots.abilities)+readOnly('Técnicas',p.slotUsed.techniques+' / '+p.slots.techniques)+readOnly('Grau de Construção',p.grade)+'</div>'+ 
    (items.length?cards:'<p>Nenhuma habilidade ou técnica registrada.</p>')+
    (canManage?'<div class="ae-v2-add"><button type="button" class="btn small" data-action="addAbility">Adicionar habilidade</button>'+ 
     '<button type="button" class="btn small" data-action="addTechnique">Adicionar técnica</button></div>':'<p class="ae-v2-small">Você não tem permissão para editar esta ficha.</p>'),
    'Características principais de raça e classe não ocupam vagas, salvo indicação específica.');
 }
 function conditionEditor(s){
  const ex=s.exposures||{},comb=s.combat||{},pressed=Math.max(0,Number(comb?.cbb?.pressureLevel||comb.pressureLevel||0));
  return sec('conditions','Condições e sessão','<div class="ae-v2-fields">'+
    '<label>Condições (separadas por vírgula)<input data-edit="conditionText" value="'+esc((s.conditions||[]).join(', '))+'"></label>'+ 
    number('pressure','Pressionado · nível 0–III',pressed,0,3)+
    [['defensiva','Exposição defensiva'],['ofensiva','Exposição ofensiva'],['espiritual','Exposição espiritual']].map(([k,n])=>number('exposure.'+k,n,ex[k]||0,0,3)).join('')+'</div>',
    'Os efeitos de condições e Exposições são aplicados durante os testes. Descansos e Contenção ajustam os níveis conforme o Livro I.');
 }
 function notesEditor(s){return sec('notes','Identidade e vínculos',
    '<div class="ae-v2-fields"><label>Objetivos<textarea data-ficha-v2="objectives" rows="3">'+esc(s.creation.objectives||'')+'</textarea></label>'+ 
    '<label>Vínculos e relações<textarea data-ficha-v2="links" rows="3">'+esc(s.creation.links||'')+'</textarea></label>'+ 
    '<label>Maestrias reconhecidas<textarea data-ficha-v2="masteryNotes" rows="3">'+esc(s.creation.masteryNotes||'')+'</textarea></label></div>'+ 
    '<label>Notas livres<textarea data-edit="notes" rows="5">'+esc(s.notes||'')+'</textarea></label>'+ 
    '<p class="ae-v2-small">Inventário, espaços de equipamento e vínculos mecânicos podem ser ajustados nas abas da ficha, após salvar.</p>',
    'Maestrias e vínculos dependem de reconhecimento do mestre; não são concedidos automaticamente por XP.');}
 function render(s,ctx={}){
  const p=rules.plan(s),legacy=p.legacy;
  const scope=ctx.scope||'all';
  if(legacy)return '<div class="sheet-form ae-v2-editor"><section class="ae-v2-section"><h3>Ficha anterior</h3>'+ 
    '<p>Esta ficha usa a estrutura antiga. Seus dados de atributos, recursos e habilidades foram preservados.</p>'+ 
    '<p>Para convertê-la, revise a distribuição de grupos, perícias, Vitalidade e técnicas segundo o Livro II.</p>'+ 
    '<button type="button" class="btn main" data-action="convertSheetV2">Converter para os Livros I e II</button></section></div>';
  const sections=[identity(s,ctx,p),groupEditor(s,p),skillsEditor(s,p),resourceEditor(s,p,ctx),abilitiesEditor(s,p,ctx),conditionEditor(s),notesEditor(s)];
  const ids=['identity','groups','skills','resources','abilities','conditions','notes'];
  const chosen=scope==='all'?ids:scope==='skills'?['groups','skills']:scope==='notes'?['notes']:scope==='identity'?['identity']:scope==='resources'?['resources']:scope==='abilities'?['abilities']:scope==='conditions'?['conditions']:ids;
  const visible=sections.filter((_,i)=>chosen.includes(ids[i])).join('');
  const issue=p.issues.length?'<div class="ae-v2-issues" role="alert"><strong>Revisar os limites</strong><p>'+(s.creation.invalidCustom?'Você pode concluir esta ficha como inválida. O mestre poderá validar excepcionalmente.':'Ative Ficha inválida/customizada, no topo, para salvar valores fora das regras.')+'</p><ul>'+p.issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'<p class="ae-v2-ok">Distribuição válida. Pontos não utilizados continuam disponíveis.</p>';
  const review='<section class="ae-v2-review"><strong>'+(rules.pending(s)?'FICHA INVÁLIDA':s.creation.approvedExceptional?'EXCEÇÃO VALIDADA':'FICHA REGULAR')+'</strong>'+
   '<label class="ae-v2-check"><input type="checkbox" data-ficha-v2="invalidCustom"'+(s.creation.invalidCustom?' checked':'')+(s.id&&!ctx.master&&s.creation.invalidCustom?' disabled':'')+'> Ficha inválida / customizada</label>'+
   (ctx.master?'<label class="ae-v2-check"><input type="checkbox" data-ficha-v2="exception"'+(s.creation.approvedExceptional?' checked':'')+'> Validar e retirar a marca de inválida (mestre)</label>':'')+
   '<p>Ative somente para construir fora dos limites do Livro II. As opções normais continuam limitadas pelo nível; uma ficha inválida pode ser salva, mas só o mestre pode validá-la.</p>'+
   (s.creation.invalidCustom?'<label>Campos adicionais personalizados (um por linha)<textarea rows="3" data-ficha-v2="customNotes" placeholder="Ex.: Forma desperta: 5\nPoder extra: 20">'+esc(s.creation.customNotes||'')+'</textarea></label>':'')+'</section>';
  return '<div class="sheet-form ae-v2-editor"><div class="sheet-edit-scroll ae-v2-editor-content">'+
   '<header class="ae-v2-editor-heading"><span>CRIAÇÃO · LIVRO II</span><h2>Personagem</h2><p>Preencha, distribua pontos e revise os limites.</p></header>'+review+visible+
   '<div class="ae-v2-feedback" id="aeV2Feedback">'+issue+'</div><p id="sheetFormError" role="status" class="warning"></p></div>'+ 
   '<aside class="sheet-preview ae-v2-preview" id="aeV2Preview"><div class="ae-v2-preview-head"><strong>'+esc(s.name||'Novo personagem')+'</strong><span>Nível '+p.level+' · Grau '+p.grade+'</span></div>'+ 
    (rules.pending(s)?'<p class="ae-v2-issues" role="status">FICHA INVÁLIDA · aguarda o mestre</p>':s.creation.approvedExceptional?'<p class="ae-v2-ok">Exceção validada pelo mestre</p>':'')+progressSummary(s,p)+'<div class="ae-v2-metrics">'+['vida','estabilidade','alma'].map(k=>readOnly(label(k)+' máx.',p.maxima[k])).join('')+'</div></aside></div>';
 }
 function update(s,field,value,ctx={}){
  if(field==='level')return false;
  if(field==='pressure'){s.combat??={};s.combat.cbb??={};s.combat.cbb.pressureLevel=Math.max(0,Math.min(3,Number(value)||0));return true;}
  if(field.startsWith('exposure.')){let name=field.slice(9);if(!['defensiva','ofensiva','espiritual'].includes(name))return false;s.exposures??={};s.exposures[name]=Math.max(0,Math.min(3,Number(value)||0));return true;}
  return rules.update(s,field,value,ctx.master);
 }
 global.ARQUIVO_FICHA_CRIADOR=Object.freeze({render,update,progressSummary});
})(window);
