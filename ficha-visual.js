/* Ficha 2.0 — apresentação editorial inspirada em mangá Bleach.
   Somente visualização e edição explícita; nenhuma automação de mecânicas. */
(function(){
 'use strict';
 const api=window.ARQUIVO_INTERNAL;
 if(!api)return;
 const esc=api.esc,labels={summary:'Resumo',mesa:'Combate',skills:'Perícias',abilities:'Poderes',inventory:'Mochila',identification:'Personagem',guide:'Guia rápido',conditions:'Condições',historia:'História',bonds:'Vínculos',notes:'Anotações'};
 const MAIN=['summary','mesa','skills','abilities','inventory','identification','guide'];
 const PARENT={conditions:'mesa',historia:'identification',bonds:'identification',notes:'identification'};
 const SUB={mesa:[['mesa','Mesa'],['conditions','Condições']],identification:[['identification','Raça e classe'],['historia','História'],['bonds','Vínculos'],['notes','Anotações']]};
 const icon=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
 const symbols={
  summary:icon('<path d="M12 3c3.5 3 7 5.500 7 10a7 7 0 0 1-14 0c0-2.500 1.500-4.500 3-6 0 2 1 3 2 3.500C10 8 10.500 5.500 12 3Z"/>'),
  mesa:icon('<path d="M4 4l11 11M20 4 9 15M6 14l4 4M18 14l-4 4M4.500 19.500 8 16M19.500 19.500 16 16"/>'),
  skills:icon('<path d="M12 2.500 20.500 7v10L12 21.500 3.500 17V7L12 2.500ZM12 2.500 7 14h10L12 2.500ZM3.500 17 7 14l5 7.500L17 14l3.500 3"/>'),
  abilities:icon('<path d="M13 2 5 13h6l-1 9 9-12h-6l0-8Z"/>'),
  inventory:icon('<path d="M5 9h14l-1 11H6L5 9ZM8.500 9V7a3.500 3.500 0 0 1 7 0v2M10 13h4"/>'),
  identification:icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.500 4-7 8-7s7 2.500 8 7"/>'),
  guide:icon('<path d="M12 6c-2-1.700-5-2-8-1.500V19c3-.5 6-.2 8 1.500 2-1.700 5-2 8-1.500V4.500C17 4 14 4.300 12 6Zm0 0v14.500"/>')};
 let editorStep='',abilityKind='Todas',lastAbilitySheet='';
 const resourceDefs=[['vida','VIDA'],['estabilidade','ESTABILIDADE'],['alma','ALMA']];
 const text=(x)=>String(x??'');
 function portrait(value){
  if(!value||!api.dataUrlOk(value))return '';
  const url=api.mediaSrc(value);
  return url?'<img class="ae-ficha-art-image" alt="Retrato do personagem" src="'+esc(url)+'" loading="eager" decoding="async">':'';
 }
 function tabs(active){
  const main=PARENT[active]||active;
  return '<nav class="ae-ficha-navigation" aria-label="Navegação da ficha">'+
   MAIN.map(id=>'<button type="button" data-tab="'+id+'" class="ae-ficha-nav-button'+(id===main?' is-active':'')+
   '" aria-current="'+(id===main?'page':'false')+'" aria-label="'+esc(labels[id])+'" title="'+esc(labels[id])+'">'+
   '<span class="ae-ficha-nav-symbol" aria-hidden="true">'+symbols[id]+'</span>'+
   '<span class="ae-ficha-nav-label">'+esc(labels[id])+'</span></button>').join('')+
   '</nav>';
 }
 function subnav(active){
  const list=SUB[PARENT[active]||active];
  return list?'<div class="ae-ficha-subnav">'+list.map(([id,name])=>'<button type="button" data-tab="'+id+'" aria-pressed="'+(id===active)+'">'+name+'</button>').join('')+'</div>':'';
 }
 function modeSwitch(s,ctx){
  const manual=s.automationEnabled===false,off=ctx.canEdit?'':' disabled';
  return '<div class="ae-mode" role="group" aria-label="Modo da ficha">'+
   '<button type="button" data-ficha-mode="auto" aria-pressed="'+!manual+'"'+off+'>Automática</button>'+
   '<button type="button" data-ficha-mode="manual" aria-pressed="'+manual+'"'+off+'>Manual</button>'+
   '<small>'+(manual?'Você digita tudo. Nada é recalculado.':'A ficha calcula e lembra as regras por você.')+'</small></div>';
 }
 function header(s){
  const art=portrait(s.image||s.portrait||s.avatar||'');
  const name=esc(s.name||'Personagem'),race=String(s.race||'').trim(),kind=String(s.className||'').trim(),level=esc(s.level||1);
  const pending=window.ARQUIVO_FICHA_SISTEMA?.pending?.(s),approved=!!s.creation?.approvedExceptional;
  return '<header class="ae-ficha-hero'+(art?' has-portrait':'')+'">'+
   '<div class="ae-ficha-hero-copy">'+
    '<h1>'+name+'</h1>'+
    (pending?'<p class="ae-ficha-invalid-banner" role="status">FICHA INVÁLIDA · pendente de validação do mestre</p>':approved?'<p class="ae-ficha-approved-banner">Exceção validada pelo mestre</p>':'')+
    '<div class="ae-ficha-hero-tags">'+(race?'<span class="ae-ficha-race">'+esc(race)+'</span>':'')+
    (kind?'<span class="ae-ficha-class">'+esc(kind)+'</span>':'')+
    '<span class="ae-ficha-level">NÍVEL '+level+'</span></div>'+
   '</div><div class="ae-ficha-hero-art" aria-label="Retrato">'+
    (art||'<svg class="ae-ficha-art-glyph" viewBox="0 0 100 120" aria-hidden="true"><path d="M50 8c22 19 36 34 36 58a36 36 0 0 1-72 0c0-12 6-22 15-30 0 11 4 17 10 20-2-20 2-33 11-48Z"/><path d="M50 62c9 9 15 16 15 26a15 15 0 0 1-30 0c0-10 6-17 15-26Z"/></svg>')+
    '</div>'+
   '<div class="ae-ficha-hero-rule" aria-hidden="true"></div></header>';
 }
 function pressureRibbon(s,ctx){
  const manual=s.automationEnabled===false;
  const meters=resourceDefs.map(([key,label])=>{
   const resource=s.resources?.[key]||{},max=Math.max(0,Number(resource.max)||0);
   const current=Math.max(0,Number(resource.current)||0),pct=max>0?Math.min(100,100*current/max):0;
   const inner='<span>'+label.charAt(0)+label.slice(1).toLowerCase()+'</span><strong>'+esc(current)+'<small>/ '+esc(max)+'</small></strong>'+
    '<div role="meter" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+Math.max(max,current)+'" aria-valuenow="'+current+'" class="ae-ficha-pressure-track"><i style="width:'+pct.toFixed(2)+'%"></i></div>';
   const cls='ae-ficha-pressure-meter ae-ficha-pressure-'+key+(max>0&&current<=0?' is-empty':'');
   return ctx.canEdit?'<button type="button" class="'+cls+'" data-action="editResource:'+key+'" title="Alterar o valor atual">'+inner+'</button>':'<div class="'+cls+'">'+inner+'</div>';
  }).join('');
  return '<section class="ae-ficha-pressure-ribbon" aria-label="Recursos disponíveis">'+
   '<div class="ae-ficha-pressure-metres">'+meters+'</div>'+
   (ctx.canEdit?'<div class="ae-ficha-quickbar">'+
    '<button type="button" data-tab="skills" class="is-main">Rolar perícia</button>'+
    (manual?'':'<button type="button" data-assist="damage">Sofri dano</button><button type="button" data-assist="rest">Descansar</button>')+
   '</div>':'')+'</section>';
 }
 const dieMarkupCache=new Map();
 function numberDie(value,type='skill'){
  const n=Number(value??4);
  if(n===0&&type==='skill')return '<span class="ae-ficha-ineff" title="Ineficiência · falha automática, sem rolagem">INEFICIÊNCIA</span>';
  let markup=dieMarkupCache.get(n);
  if(markup===undefined){
   markup=api.sheetRich('d'+n,true);
   dieMarkupCache.set(n,markup);
  }
  return '<span class="ae-ficha-die ae-ficha-die--'+(type==='group'?'group':'skill')+'">'+markup+'</span>';
 }
 function attributes(s,ctx){
  const g=ctx.groups||{};
  return '<section class="ae-ficha-attributes" aria-labelledby="aeFichaAttrTitle">'+
   '<div class="ae-ficha-section-title"><h2 id="aeFichaAttrTitle">Grupos</h2></div>'+
   '<div class="ae-ficha-attribute-grid">'+Object.keys(g).map(key=>
     '<div class="ae-ficha-attribute"><span>'+esc(key)+'</span>'+numberDie(s.groups?.[key],'group')+'</div>'
   ).join('')+'</div></section>';
 }
 function resources(s,ctx){
  return '<section class="ae-ficha-resources" aria-labelledby="aeFichaResourceTitle">'+
   '<div class="ae-ficha-section-title"><h2 id="aeFichaResourceTitle">Vida, Estabilidade & Alma</h2></div>'+
   '<div class="ae-ficha-resource-grid">'+resourceDefs.map(([key,label])=>{
    const data=s.resources?.[key]||{},current=Math.max(0,Number(data.current)||0),max=Math.max(0,Number(data.max)||0);
    const pct=max>0?Math.min(100,current/max*100):0,extra=Math.max(0,current-max);
    return '<article class="ae-ficha-resource-card ae-ficha-resource-'+key+'">'+
      '<div class="ae-ficha-resource-head"><span>'+label+'</span><strong>'+
      (ctx.canEdit?'<button type="button" data-action="editResource:'+key+'" title="Editar '+label.toLowerCase()+' manualmente">'+esc(current)+'</button>':esc(current))+
      ' <small>/ '+esc(max)+'</small></strong></div>'+
      '<div class="ae-ficha-resource-track" role="meter" aria-valuemin="0" aria-valuemax="'+Math.max(max,current)+'" aria-valuenow="'+current+'" aria-label="'+label+'">'+
      '<span style="width:'+pct.toFixed(2)+'%"></span></div>'+
      (extra?'<span class="ae-ficha-resource-extra">+'+esc(extra)+' DE RESERVA</span>':'')+
     '</article>';
   }).join('')+'</div></section>';
 }
 function originMeters(s,ctx){
  const meters=window.ARQUIVO_ORIGENS?.meters(s)||[];
  if(!meters.length)return '';
  return '<section class="ae-ficha-origin-resources" aria-labelledby="aeOriginResourceTitle">'+
   '<div class="ae-ficha-section-title"><h2 id="aeOriginResourceTitle">Recursos de raça e classe</h2></div>'+
   '<div class="ae-ficha-origin-resource-grid">'+meters.map(meter=>{
    const percent=Math.min(100,100*meter.current/meter.max).toFixed(2),key=encodeURIComponent(meter.key);
    return '<article class="ae-ficha-resource-card ae-ficha-origin-resource-card" data-origin-meter="'+esc(meter.key)+'">'+
      '<div class="ae-ficha-resource-head"><span>'+esc(meter.label)+'</span>'+
       '<strong>'+meter.current+' <small>/ '+meter.max+'</small></strong></div>'+
      '<div class="ae-ficha-origin-meter-source">'+esc(meter.kind==='race'?'RAÇA':'CLASSE')+' · '+esc(meter.source)+'</div>'+
      '<div class="ae-ficha-resource-track" role="meter" aria-valuemin="0" aria-valuemax="'+meter.max+
       '" aria-valuenow="'+meter.current+'" aria-label="'+esc(meter.label)+'">'+
       '<span style="width:'+percent+'%"></span></div>'+
      '<div class="ae-ficha-origin-meter-levels" aria-hidden="true" data-visual="'+esc(meter.visual)+'">'+
       Array.from({length:meter.max},(_,i)=>'<span class="'+(i<meter.current?'is-active':'')+'"></span>').join('')+
      '</div>'+
      (ctx.canEdit?'<div class="ae-ficha-origin-meter-actions">'+
       '<button type="button" data-action="originMeter:'+key+':-1" aria-label="Diminuir '+esc(meter.label)+
         '"'+(meter.current===0?' disabled':'')+'>−</button>'+
       '<button type="button" data-action="originMeter:'+key+':1" aria-label="Aumentar '+esc(meter.label)+
         '"'+(meter.current===meter.max?' disabled':'')+'>+</button></div>':'')+
     '</article>';
   }).join('')+'</div></section>';
 }
 function identification(s,ctx){
  const data=window.ARQUIVO_ORIGENS?.identity(s)||{};
  const sections=[['race','RAÇA'],['class','CLASSE']];
  const nodes=sections.map(([key,label])=>{
   const part=data[key];if(!part)return '';
   return '<article class="ae-ficha-origin-chapter ae-ficha-origin-chapter--'+key+'">'+
    '<div class="ae-ficha-origin-heading"><span>'+label+'</span><h3>'+esc(part.title)+'</h3></div>'+
    (part.content?'<div class="ae-ficha-origin-prose sheet-rich book-text ae-unified-rich">'+api.formatBook(part.content,part.title,{highlight:false})+'</div>':
     '<p class="ae-ficha-origin-empty">Descrição ainda não cadastrada no Armazém.</p>')+
    '</article>';
  }).filter(Boolean).join('');
  return '<section class="ae-ficha-identification">'+
   '<div class="ae-ficha-section-heading"><div class="ae-ficha-section-title"><h2>Identificação</h2></div>'+
    (ctx.canEdit?api.btn('EDITAR RAÇA E CLASSE','editSheetSection:identity','small'):'')+'</div>'+
   (nodes||'<div class="ae-ficha-empty">Selecione uma raça e uma classe em Editar ficha.</div>')+
   '</section>';
 }
 function snapshot(s){
  const ab=(s.abilities||[]).filter(x=>!x?.origin?.auto).length,cond=(s.conditions||[]).length;
  const inventory=(s.inventory?.items||[]).length;
  return '<section class="ae-ficha-summary-notes"><div class="ae-ficha-section-title"><h2>Arquivo pessoal</h2></div>'+
   '<div class="ae-ficha-record-grid">'+
   '<button type="button" data-tab="abilities"><strong>'+ab+'</strong><span>HABILIDADES</span></button>'+
   '<button type="button" data-tab="conditions"><strong>'+cond+'</strong><span>CONDIÇÕES</span></button>'+
   '<button type="button" data-tab="inventory"><strong>'+inventory+'</strong><span>ITENS</span></button>'+
   '</div>'+
   (s.notes?'<div class="ae-ficha-note-preview"><p>'+esc(text(s.notes).slice(0,220))+
    (text(s.notes).length>220?'…':'')+'</p><button type="button" data-tab="notes">VER NOTAS</button></div>':'')+
   '</section>';
 }
 const abilityPinKey=ab=>(ab?.libraryType==='tecnica'?'tecnica':'habilidade')+':'+String(ab?.name||'').trim();
 function pinButton(ab,index,ctx,pinned){
  if(!ctx?.canEdit)return '';
  const name=esc(ab.name||'Habilidade');
  const label=(pinned?'Desafixar ':'Fixar ')+name+(pinned?' do resumo':' no resumo');
  return '<button type="button" class="ae-ability-pin'+(pinned?' is-pinned':'')+'" data-cbb-command="pin" data-cbb-index="'+index+
   '" aria-pressed="'+(pinned?'true':'false')+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+
   '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
   '<path d="M16 3l5 5-2.5 1.5-2 5L14 17l-7-7 2.5-2 5-2L16 3Z"/><path d="M7 17l-4 4M10 13l-3 4"/></svg></button>';
 }
 function quickAccess(s,ctx){
  const abilities=Array.isArray(s.abilities)?s.abilities:[];
  const pins=Array.isArray(s.pinnedAbilities)?s.pinnedAbilities:[];
  const byKey=new Map();
  for(let index=0;index<abilities.length;index++){
   const ab=abilities[index];
   if(ab&&!ab.origin?.auto)byKey.set(abilityPinKey(ab),{ab,index});
  }
  const selected=[...new Set(pins)].map(pin=>byKey.get(pin)).filter(Boolean);
  if(!selected.length&&!ctx.canEdit)return '';
  return '<section class="ae-ficha-quick-access" aria-label="Acesso rápido">'+
   '<div class="ae-ficha-section-heading"><div class="ae-ficha-section-title"><h2>Acesso rápido</h2></div>'+
   '<button type="button" class="ae-ficha-quick-browse" data-tab="abilities">HABILIDADES</button></div>'+
   (selected.length?'<div class="ae-ficha-quick-grid">'+selected.map(({ab,index})=>{
    const presenter=window.ARQUIVO_CBB_PRESENTATION;
    const m=presenter?.model?.(ab);
    return '<article class="ae-ficha-quick-card"><div class="ae-ficha-quick-header">'+
     '<div class="ae-ficha-quick-name"><strong>'+esc(ab.name||'Habilidade')+'</strong></div>'+
     pinButton(ab,index,ctx,true)+'</div>'+
     (m?presenter.meta(m):'<div class="ae-ficha-ability-meta"><span>'+esc(ab.libraryType==='tecnica'?'TÉCNICA':'HABILIDADE')+'</span></div>')+
     (window.ARQUIVO_CBB_UI?.abilitySummary?.(s,ab,index)||'')+
     (m?presenter.resourceInfo(m):'')+
     '<div class="ae-ficha-quick-description sheet-rich">'+(m?(m.description?api.sheetRich(m.description):''):api.sheetRich(text(ab.description||'')))+'</div>'+
     (m?presenter.extrasPanel(m,body=>api.sheetRich(body)):'')+
     (window.ARQUIVO_CBB_UI?.abilityActions?.(ab,index,ctx)||'')+(window.ARQUIVO_FICHA_PROPRIO?.cardExtras(s,ab,ctx)||'')+'</article>';
   }).join('')+'</div>':
    '<p class="ae-ficha-quick-empty">Use o pin ao lado de uma habilidade para deixá-la aqui.</p>')+
   '</section>';
 }
 function v2Summary(s){
  const p=window.ARQUIVO_FICHA_SISTEMA?.plan(s);
  if(!p||p.legacy)return '';
  const items=[['Nível',p.level],['XP',p.xpNext===null?p.xp:p.xp+' / '+p.xpNext],['Grau',p.grade],['Vitalidade',p.vitalitySpent+' / '+p.vitalityTotal],
   ['Habilidades',p.slotUsed.abilities+' / '+p.slots.abilities],['Técnicas',p.slotUsed.techniques+' / '+p.slots.techniques]];
  const custom=Object.entries(s.creation?.customSkills||{}).filter(([k,v])=>window.ARQUIVO_FICHA_SISTEMA?.groupOf(k)&&Number.isInteger(Number(v)));
  const extra=String(s.creation?.customNotes||'').trim();
  return '<section class="ae-v2-sheet-progress" aria-label="Progressão do personagem"><h2>Progressão</h2><div>'+
   items.map(([label,value])=>'<span><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></span>').join('')+
   '</div>'+(custom.length?'<div class="ae-ficha-custom-values"><h3>Perícias personalizadas</h3><p>'+custom.map(([k,v])=>esc(k)+': d'+esc(v)).join(' · ')+'</p><small>Dados fora do sistema não substituem as rolagens automáticas.</small></div>':'')+
   (extra?'<div class="ae-ficha-custom-values"><h3>Outros valores personalizados</h3><p>'+esc(extra).replace(/\n/g,' · ')+'</p></div>':'')+'</section>';
 }
 function summary(s,ctx){
  const auto=window.ARQUIVO_FICHA_AUTO,manual=s.automationEnabled===false;
  return '<div class="ae-ficha-summary">'+
    (manual?(auto?.manualSummary(s,ctx)||''):
     (auto?.crises(s,ctx)||'')+(auto?.checklist(s,ctx)||'')+attributes(s,ctx))+
    (auto?.conditionPanel(s,ctx)||'')+
    (window.ARQUIVO_FICHA_PROPRIO?.panel(s,ctx)||'')+
    originMeters(s,ctx)+quickAccess(s,ctx)+
    (!manual&&window.ARQUIVO_FICHA_SISTEMA?.enabled(s)?v2Summary(s):'')+
    (ctx.history?'<section class="ae-ficha-history">'+ctx.history+'</section>':'')+
    (ctx.canEdit&&ctx.master&&!manual?'<p><button type="button" class="ae-ficha-session-reset" data-cbb-command="reset">Reiniciar ficha (mestre)</button></p>':'')+
   '</div>';
 }
 function skills(s,ctx){
  if(s.automationEnabled===false&&window.ARQUIVO_FICHA_AUTO)return window.ARQUIVO_FICHA_AUTO.manualSkills(s,ctx);
  const groups=ctx.groups||{},all=[];
  for(const [group,names] of Object.entries(groups)){
   for(const name of names)all.push({group,name});
  }
  const mid=Math.ceil(all.length/2),columns=[all.slice(0,mid),all.slice(mid)];
  const row=({group,name})=>
   '<div class="ae-ficha-skill-row"><span class="ae-ficha-skill-name">'+esc(name)+'</span>'+
   '<span class="ae-ficha-skill-dice">'+numberDie(s.skills?.[name],'skill')+'<span aria-hidden="true" class="ae-ficha-skill-plus">+</span>'+numberDie(s.groups?.[group],'group')+
   '<small>'+esc(group)+'</small></span>'+
   (ctx.canEdit?(Number(s.skills?.[name])===0?'<span class="ae-ficha-skill-lock">FALHA AUTOMÁTICA</span>':'<button type="button" class="ae-ficha-skill-roll" data-cbb-pick-skill="'+esc(name)+'" aria-label="Rolar '+esc(name)+' diretamente na ficha">ROLAR</button>'):'')+'</div>';
  return '<section class="ae-ficha-skills" aria-labelledby="aeFichaSkillsTitle">'+
   '<div class="ae-ficha-section-heading"><div class="ae-ficha-section-title"><h2 id="aeFichaSkillsTitle">Grupos & perícias</h2></div>'+
   (ctx.canEdit?api.btn('EDITAR DADOS','editSheetSection:skills','small'):'')+'</div>'+
   '<p class="ae-hint">Cada teste usa o dado da perícia junto do dado do grupo. Toque em ROLAR e a ficha aplica condições e exposições sozinha.</p>'+
   '<div class="ae-ficha-skills-grid">'+columns.map((list,index)=>
    '<div class="ae-ficha-skills-col" aria-label="Coluna de perícias '+(index+1)+'">'+list.map(row).join('')+'</div>'
   ).join('')+'</div>'+(ctx.canEdit?(window.ARQUIVO_CBB_UI?.renderSkillQuick?.(s,ctx)||''):'')+'</section>';
 }
 const categoryCache=new Map();
 function closedCategories(sheetId){
  if(categoryCache.has(sheetId))return categoryCache.get(sheetId);
  let saved=[];
  try{saved=JSON.parse(window.localStorage?.getItem('ae_collapsed_categories_v1:'+sheetId)||'[]')}catch(e){}
  const value=new Set(Array.isArray(saved)?saved.filter(x=>typeof x==='string').slice(0,100):[]);
  categoryCache.set(sheetId,value);
  return value;
 }
 function moveHandle(ab,index,ctx){
  if(!ctx.canEdit)return '';
  return '<button type="button" class="ae-ability-drag-handle" data-drag-handle="ability"'+
   ' data-drag-index="'+index+'" aria-label="Segurar e mover '+esc(ab.name||'habilidade')+
   '" title="Segure e arraste para reorganizar ou mudar a categoria" >'+
   '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">'+
   '<circle cx="8" cy="5" r="1.6"/><circle cx="16" cy="5" r="1.6"/>'+
   '<circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/>'+
   '<circle cx="8" cy="19" r="1.6"/><circle cx="16" cy="19" r="1.6"/></svg></button>';
 }
 function abilityCard(ab,index,ctx,pinned=false,sheetId=''){
  const name=esc(ab.name||'Habilidade sem nome');
  const presentation=window.ARQUIVO_CBB_PRESENTATION;
  const details=presentation?.model?.(ab);
  const description=details?details.description:text(ab.description||'Sem descrição.');
  const image=ab.image&&api.dataUrlOk(ab.image)?api.mediaSrc(ab.image):'';
  const kind=ab.libraryType==='tecnica'?'Técnica':'Habilidade';
  return '<article class="ae-ficha-ability-card" data-ability-kind="'+(kind==='Técnica'?'Técnicas':'Habilidades')+'" id="ability-'+index+'">'+
    '<div class="ae-ficha-ability-tag"><span class="ae-ficha-ability-title">'+name+'</span>'+
    pinButton(ab,index,ctx,pinned)+moveHandle(ab,index,ctx)+'</div>'+
    (details?presentation.meta(details):'<div class="ae-ficha-ability-meta"><span>'+esc(kind.toUpperCase())+'</span>'+
     '<strong class="ae-ability-cost">'+(Number(ab.cost)>0?esc(ab.cost)+' ALMA':'SEM CUSTO')+'</strong>'+
     '<span class="ae-ability-phase">Fase: '+esc(window.ARQUIVO_CBB_ENGINE?.abilityPhase?.(ab)||'Conforme efeito')+'</span>'+
     (ab.usage?'<span class="ae-ability-usage">Uso: '+esc(ab.usage)+'</span>':'')+'</div>')+
    (window.ARQUIVO_CBB_UI?.abilitySummary?.(api.db?.sheets?.find(x=>x.id===sheetId)||{},ab,index)||'')+
    (details?presentation.resourceInfo(details):'')+
    '<div class="ae-ficha-ability-full sheet-rich">'+
       (image?'<img alt="Ilustração da habilidade '+name+'" src="'+esc(image)+'" loading="lazy">':'')+
       (description?api.sheetRich(description):'')+'</div>'+
    (details?presentation.extrasPanel(details,body=>api.sheetRich(body)):'')+
    (ctx.canEdit?'<div class="ae-ficha-ability-tools">'+api.btn('EDITAR','editAbilityDirect:'+index,'small')+'</div>':'')+
    (window.ARQUIVO_CBB_UI?.abilityActions?.(ab,index,ctx)||'')+
    (window.ARQUIVO_FICHA_PROPRIO?.cardExtras(api.db?.sheets?.find(x=>x.id===sheetId),ab,ctx)||'')+
   '</article>';
 }
 function abilities(s,ctx){
  if(lastAbilitySheet!==s.id){abilityKind='Todas';lastAbilitySheet=s.id}
  const raw=api.db?.sheets?.find(x=>x.id===s.id)?.abilities||s.abilities||[];
  const list=(s.abilities||[]).map((ab,index)=>({ab,index:Math.max(0,raw.indexOf(ab)>=0?raw.indexOf(ab):index)}))
   .filter(x=>!x.ab?.origin?.auto);
  const groups=(Array.isArray(s.abilityGroups)?s.abilityGroups:[]).filter(g=>g&&g.id&&g.name);
  const grouped=new Map(groups.map(group=>[group.id,[]]));
  const ungrouped=[];
  for(const entry of list){
   const target=grouped.get(entry.ab.groupId);
   if(target)target.push(entry);
   else ungrouped.push(entry);
  }
  const sections=[
   ...groups.map(group=>({name:group.name,items:grouped.get(group.id),custom:true})),
   {name:'GERAIS',custom:false,items:ungrouped}
  ];
  const matches=ab=>abilityKind==='Todas'||(ab.libraryType==='tecnica'?'Técnicas':'Habilidades')===abilityKind;
  return '<div class="ae-ficha-abilities" data-ability-sheet="'+esc(s.id)+'" data-ability-view="'+abilityKind+'"><div class="ae-ficha-section-heading"><div class="ae-ficha-section-title"><h2>Habilidades & Técnicas</h2></div>'+
   (ctx.canEdit?'<div class="ae-ficha-ability-create-actions">'+
    api.btn('+ HABILIDADE','newAbilityDirect','main')+
    api.btn('+ TÉCNICA','newTechniqueDirect','small')+
    api.btn('DO ARMAZÉM','exportAbilities','small')+
    api.btn('+ CATEGORIA','abilityGroups','small')+
    '</div>':'')+'</div>'+
   '<div class="ae-ficha-ability-filters" role="group" aria-label="Filtrar registros por tipo">'+
   [['Todas','TODAS'],['Técnicas','TÉCNICAS'],['Habilidades','HABILIDADES']].map(([type,label])=>
    '<button type="button" data-ability-filter="'+type+'" aria-pressed="'+(abilityKind===type)+'" class="'+
    (abilityKind===type?'is-active':'')+'">'+label+'</button>').join('')+'</div>'+
   sections.map(section=>{
    const entries=section.items,available=entries.some(({ab})=>matches(ab));
    const categoryId=section.custom?(groups.find(g=>g.name===section.name)?.id||''):'__general__';
    const isOpen=!closedCategories(s.id).has(categoryId);
    if(!entries.length&&!ctx.canEdit)return '';
    return '<details class="ae-ficha-ability-group'+(section.custom?' ae-ficha-ability-group--custom':'')+
     '" data-group-collapse="'+esc(categoryId)+'" data-category-sheet="'+esc(s.id)+'"'+
     (isOpen?' open':'')+
     ' data-drop-ability-group="'+esc(section.custom?categoryId:'')+'"'+
     (available||(!entries.length&&ctx.canEdit)?'':' hidden')+'>'+
     '<summary class="ae-ficha-ability-group-head" aria-label="Expandir ou recolher '+esc(section.name)+'"><h3>'+esc(section.name)+'</h3><span>'+entries.length+' <b aria-hidden="true">⌄</b></span></summary>'+
     (entries.length?'<div class="ae-ficha-ability-grid">'+entries.map(({ab,index})=>
      '<div class="ae-ficha-ability-entry" data-drop-ability-index="'+index+'"'+(matches(ab)?'':' hidden')+'>'+
      abilityCard(ab,index,ctx,(s.pinnedAbilities||[]).includes(abilityPinKey(ab)),s.id)+'</div>').join('')+'</div>':
      '<p class="ae-ficha-ability-group-empty">Nenhuma habilidade vinculada. Arraste uma habilidade até aqui ou escolha esta categoria no editor.</p>')+
     '</details>';
   }).join('')+
   (!list.length&&!groups.length?'<div class="ae-ficha-empty">Nenhuma habilidade registrada nesta ficha.'+
    (ctx.canEdit?'<p>Use + Habilidade ou Do Armazém para adicionar um registro.</p>':'')+'</div>':'')+
   '</div>';
 }
 function content(s,selected,ctx){
  const manual=s.automationEnabled===false,auto=window.ARQUIVO_FICHA_AUTO;
  const body=selected==='summary'?summary(s,ctx):selected==='skills'?skills(s,ctx):
   selected==='identification'?identification(s,ctx):
   selected==='historia'?(window.ARQUIVO_FICHA_HISTORIA?.render(s,ctx)||'<p>História indisponível.</p>'):
   selected==='abilities'?abilities(s,ctx):
   selected==='mesa'?(manual&&auto?auto.manualTable(s,ctx):(auto?.crises(s,ctx)||'')+(window.ARQUIVO_CBB_UI?.render?.(s,ctx)||'<p>Mesa de combate indisponível.</p>')):
   selected==='guide'?(window.ARQUIVO_FICHA_GUIA?.render(s)||'<p>Guia indisponível.</p>'):
   '<section class="ae-ficha-extras"><div class="ae-ficha-section-title"><h2>'+labels[selected]+'</h2></div>'+
    (ctx.body||'')+'</section>';
  return subnav(selected)+body;
 }
 function switchTab(s,ctx={}){
  dieMarkupCache.clear();
  const selected=Object.hasOwn(labels,ctx.tab)?ctx.tab:'summary';
  const panel=document.querySelector('#page .ae-ficha-v2');
  const body=panel?.querySelector('#sheetBody');
  if(!body)return false;
  if(body.dataset.current===selected)return true;
  body.dataset.current=selected;
  for(const button of panel.querySelectorAll('.ae-ficha-navigation [data-tab]')){
   const active=button.dataset.tab===(PARENT[selected]||selected);
   button.classList.toggle('is-active',active);
   button.setAttribute('aria-current',active?'page':'false');
  }
  const existing=body.querySelector('.ae-ficha-section-content');
  const section=document.createElement('div');
  section.className='ae-ficha-section-content';
  section.innerHTML=content(s,selected,ctx);
  if(existing)existing.replaceWith(section);else body.appendChild(section);
  body.setAttribute('aria-label',labels[selected]);
  return true;
 }
 function render(s,ctx={}){
  dieMarkupCache.clear();
  const selected=Object.hasOwn(labels,ctx.tab)?ctx.tab:'summary';
  const body=content(s,selected,ctx);
 const more=(ctx.canEdit?api.btn('IMAGEM','sheetImage','small'):'')+
    (ctx.master&&!s.masterOnly?api.btn(s.selfLinkEnabled?'AUTOVÍNCULO LIBERADO':'LIBERAR AUTOVÍNCULO','toggleSelfLink','small'):'')+
    ((ctx.links||ctx.canEdit)?api.btn('JOGADORES VINCULADOS · '+(ctx.links||0),'sheetLinks','small quiet'):'')+
    (ctx.master?api.btn('EDITAR JSON','editSheet','small'):'')+
    api.btn('IMPRIMIR ABA','printSheetTab','small')+
    api.btn('EXPORTAR','exportSheet','small');
  return '<div class="sheet-personal ae-ficha-v2'+(s.automationEnabled===false?' is-manual':'')+'" style="'+esc(ctx.style||'')+'">'+
    '<div class="ae-ficha-actions">'+api.btn('VOLTAR','backSheets','quiet')+
     (ctx.canEdit?api.btn('EDITAR FICHA','editSheetForm','main'):'')+
     (ctx.master&&window.ARQUIVO_FICHA_SISTEMA?.pending?.(s)?api.btn('VALIDAR FICHA','approveInvalidSheet','small'):'')+
     '<details class="ae-ficha-more"><summary>Mais opções</summary><div>'+more+
      (ctx.paletteControls?'<div class="sheet-toolbar ae-ficha-palette">'+ctx.paletteControls+'</div>':'')+'</div></details></div>'+
    header(s)+modeSwitch(s,ctx)+pressureRibbon(s,ctx)+
    '<div class="ae-ficha-workspace">'+tabs(selected)+'<div class="ae-ficha-body" id="sheetBody" data-current="'+selected+'" aria-label="'+labels[selected]+'">'+
     '<div class="ae-ficha-section-content">'+body+'</div></div></div>'+
   '</div>';
 }
 function upgradeEditor(){
  const root=document.querySelector('#dialogRoot .sheet-form');
  if(!root||root.classList.contains('ae-ficha-editor-v2'))return;
  const scroll=root.querySelector('.sheet-edit-scroll');if(!scroll)return;
  const nodes=Array.from(scroll.children);
  if(!nodes.some(n=>n.tagName==='H3'))return;
  root.classList.add('ae-ficha-editor-v2');
  const tabs=document.createElement('nav');
  tabs.className='ae-ficha-editor-steps';tabs.setAttribute('aria-label','Etapas da edição');
  const fragment=document.createDocumentFragment();
  let section=null,step=0,visibleSteps=[];
  for(const node of nodes){
   if(node.id==='sheetFormError'){fragment.appendChild(node);continue}
   if(node.tagName==='H3'){
    step++;
    section=document.createElement('section');
    section.className='ae-ficha-editor-step';section.dataset.fichaEditorStep=String(step);
    section.dataset.title=node.textContent.trim();
    if(!node.classList.contains('hidden')){
     visibleSteps.push({id:String(step),name:node.textContent.trim()});
    }else section.hidden=true;
    section.appendChild(node);fragment.appendChild(section);
   }else if(section){section.appendChild(node)}
   else fragment.appendChild(node);
  }
  scroll.appendChild(fragment);
  if(visibleSteps.length<2)return;
  for(const {id,name} of visibleSteps){
   const button=document.createElement('button');button.type='button';
   button.dataset.fichaStep=id;button.textContent=name;
   tabs.appendChild(button);
  }
  const progress=document.createElement('span');
  progress.className='ae-ficha-editor-progress';
  progress.setAttribute('role','status');
  progress.setAttribute('aria-live','polite');
  tabs.appendChild(progress);
  root.insertBefore(tabs,scroll);
  const available=visibleSteps.find(x=>x.name===editorStep)||visibleSteps[0];
  selectStep(available.id,root,false);
 }
 function selectStep(id,root=document.querySelector('#dialogRoot .sheet-form'),focus=true){
  if(!root)return;
  const panels=Array.from(root.querySelectorAll('.ae-ficha-editor-step'));
  const choice=panels.find(p=>p.dataset.fichaEditorStep===String(id)&&!p.querySelector('h3.hidden'));
  if(!choice)return;
  editorStep=choice.dataset.title;
  for(const panel of panels)panel.hidden=panel!==choice;
  for(const button of root.querySelectorAll('[data-ficha-step]')){
   const active=button.dataset.fichaStep===String(id);
   button.classList.toggle('is-active',active);button.setAttribute('aria-current',active?'step':'false');
  }
  const steps=[...root.querySelectorAll('[data-ficha-step]')];
  const index=steps.findIndex(b=>b.dataset.fichaStep===String(id));
  const progress=root.querySelector('.ae-ficha-editor-progress');
  if(progress)progress.textContent='ETAPA '+(index+1)+' / '+steps.length;
  if(focus)choice.querySelector('input,select,textarea')?.focus({preventScroll:true});
 }
 document.addEventListener('toggle',event=>{
  const section=event.target;
  if(!section?.matches?.('details[data-group-collapse][data-category-sheet]'))return;
  const sheetId=section.dataset.categorySheet,category=section.dataset.groupCollapse;
  if(!sheetId||!category)return;
  const saved=closedCategories(sheetId);
  if(section.open)saved.delete(category);else saved.add(category);
  try{window.localStorage?.setItem('ae_collapsed_categories_v1:'+sheetId,JSON.stringify([...saved]))}catch(e){}
 },true);
 document.addEventListener('click',event=>{
  const typeBtn=event.target.closest?.('[data-ability-filter]');
  if(typeBtn){
   event.preventDefault();
   const type=typeBtn.dataset.abilityFilter;
   if(!['Todas','Técnicas','Habilidades'].includes(type))return;
   abilityKind=type;
   const root=typeBtn.closest('.ae-ficha-abilities');
   if(!root)return;
   root.dataset.abilityView=type;
   for(const button of root.querySelectorAll('[data-ability-filter]')){
    const active=button.dataset.abilityFilter===type;
    button.classList.toggle('is-active',active);
    button.setAttribute('aria-pressed',String(active));
   }
   for(const entry of root.querySelectorAll('.ae-ficha-ability-entry')){
    const card=entry.querySelector('[data-ability-kind]');
    entry.hidden=!!card&&type!=='Todas'&&card.dataset.abilityKind!==type;
   }
   for(const group of root.querySelectorAll('.ae-ficha-ability-group')){
    const entries=[...group.querySelectorAll('.ae-ficha-ability-entry')];
    group.hidden=entries.length?!entries.some(node=>!node.hidden):
     !group.classList.contains('ae-ficha-ability-group--custom');
   }
   return;
  }
  const step=event.target.closest?.('[data-ficha-step]');
  if(step){event.preventDefault();selectStep(step.dataset.fichaStep);return}
 });
 window.ARQUIVO_FICHA_VISUAL=Object.freeze({render,switchTab,upgradeEditor});
})();