/* Arquivo Espiritual — construção de personagens e cálculos do Livro II.
 * Fonte: Livro I (grupos/perícias/condições), Livro II (capítulos I–VI).
 * Não modifica o estado salvo; a conversão de fichas antigas é explícita.
 */
(function(global){
 'use strict';
 const GROUPS=Object.freeze({
  Corpo:['Vigor','Fortitude','Destreza','Atenção','Sigilo','Precisão'],
  Mente:['Cultura','Determinação','Raciocínio','Tática','Instinto','Lábia'],
  Espírito:['Presença','Sensibilidade','Integridade','Disciplina','Manipulação','Liberação']
 });
 const NAMES=Object.keys(GROUPS);
 const XP=Object.freeze([0,4,10,18,28,40,54]);
 const GROUP_DIE=Object.freeze([0,4,6,8,10,12]);
 const SKILL_DIE=Object.freeze([0,4,6,8,10,12]);
 const PROGRESS_LEVELS=Object.freeze([3,5,7]);
 const POWER_LIMIT=Object.freeze([3,5,7,9]);
 const DAMAGE=Object.freeze({
  0:{fixed:0,dice:''},1:{fixed:1,dice:'1d4'},2:{fixed:2,dice:'1d6'},3:{fixed:3,dice:'1d8'},
  4:{fixed:5,dice:'2d6'},5:{fixed:7,dice:'2d8'},6:{fixed:9,dice:'3d6'}
 });
 const TECH_PROPERTIES=Object.freeze({
  medio:{label:'Alcance médio · 12 m',cost:1},longo:{label:'Alcance longo · 24 m',cost:2},
  movimento:{label:'Movimento · +4 m',cost:1},duracao:{label:'Duração · 1 Alma adicional',cost:1},
  menor:{label:'Condição menor',cost:2},protecao:{label:'Proteção · 1d4',cost:2},
  recuperacao:{label:'Recuperação · 1d4',cost:2},area:{label:'Área · até três alvos',cost:3},
  maior:{label:'Condição maior',cost:3}
 });
 const escape=t=>String(t??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const num=(x,f=0)=>Number.isFinite(Number(x))?Math.trunc(Number(x)):f;
 const bounded=(x,lo,hi)=>Math.max(lo,Math.min(hi,num(x)));
 const die=(points)=>GROUP_DIE[bounded(points,0,5)]||4;
 const points=(faces)=>{const i=GROUP_DIE.indexOf(num(faces));return i>=1?i:2};
 const skillGrade=(faces)=>{const i=SKILL_DIE.indexOf(num(faces));return i>=0?i:1};
 const skillMax=(level)=>level<3?3:level<5?4:5;
 const grade=(level)=>level<3?1:level<5?2:level<7?3:4;
 const levelFromXP=xp=>{let lv=1;for(let n=2;n<=7;n++)if(num(xp)>=XP[n-1])lv=n;return lv};
 const skillTotal=lv=>12+2*(lv-1)+2*PROGRESS_LEVELS.filter(n=>lv>=n).length;
 const vitalityTotal=lv=>Math.floor(skillTotal(lv)/4);
 const slots=lv=>({abilities:2+PROGRESS_LEVELS.filter(n=>lv>=n).length,
  techniques:2+[2,4,6,7].filter(n=>lv>=n).length});
 const clone=x=>JSON.parse(JSON.stringify(x));
 // Regras especiais da raça registradas na ficha; valem só enquanto a raça for a mesma.
 const raceOf=sheet=>{const r=sheet?.creation?.race;return r&&r.name===sheet.race?r:{}};
 const raceGroups=sheet=>sheet?.creation?.useRaceGroups&&raceOf(sheet).groups||null;
 const capFor=(sheet,skill,level=sheet?.level||1)=>{
  const chosen=(sheet?.creation?.raceSkills||[]).slice(0,num(raceOf(sheet).overCap));
  return Math.min(5,skillMax(level)+(chosen.includes(skill)?1:0));
 };
 const groupOf=name=>NAMES.find(n=>GROUPS[n].includes(name))||null;
 const enabled=sheet=>sheet?.creation?.ruleset==='livros-1-2';
 function initial(){
  return {ruleset:'livros-1-2',baseGroups:{Corpo:2,Mente:2,Espírito:2},groupGains:{3:'',5:'',7:''},
   vitality:{vida:0,estabilidade:0,alma:0},adjustments:{vida:0,estabilidade:0,alma:0},
   specialSkills:{},specialGroups:{},notes:'',approvedExceptional:false,invalidCustom:false,customSkills:{},customNotes:''};
 }
 function prepare(sheet){
  if(!sheet||typeof sheet!=='object')throw Error('Ficha inválida.');
  sheet.creation??=initial();
  if(!enabled(sheet))return sheet;
  const s=sheet.creation;
  s.baseGroups??={Corpo:2,Mente:2,Espírito:2};s.groupGains??={3:'',5:'',7:''};
  s.vitality??={vida:0,estabilidade:0,alma:0};s.adjustments??={vida:0,estabilidade:0,alma:0};
  s.specialSkills??={};s.specialGroups??={};s.objectives??='';s.links??='';s.masteryNotes??='';
  s.invalidCustom??=(NAMES.some(g=>num(s.baseGroups?.[g],2)>3)||Object.values(sheet.skills||{}).some(v=>num(v)===20));
  s.customSkills??={};s.customNotes??='';
  sheet.xp=bounded(sheet.xp??0,0,9999);
  sheet.level=bounded(sheet.level||1,1,7);
  sheet.groups??={};sheet.skills??={};sheet.resources??={};
  const fixed=!s.invalidCustom&&!s.approvedExceptional&&raceGroups(sheet);
  for(const g of NAMES){
   const initialGroup=fixed?fixed[g]:bounded(s.baseGroups[g]??2,1,s.invalidCustom?9999:Math.max(3,raceGroups(sheet)?.[g]||0));
   s.baseGroups[g]=initialGroup;
   const gained=PROGRESS_LEVELS.filter(n=>sheet.level>=n&&s.groupGains[n]===g).length;
   const extra=bounded(s.specialGroups[g]??0,0,5);
   // No modo manual o dado digitado pelo jogador prevalece.
   if(sheet.automationEnabled!==false||!sheet.groups[g])sheet.groups[g]=die(Math.min(5,initialGroup+gained+extra));
   for(const k of GROUPS[g])sheet.skills[k]??=4;
  }
  return sheet;
 }
 function plan(sheet){
  const lv=bounded(sheet?.level||1,1,7),c=sheet?.creation;
  if(!enabled(sheet))return {legacy:true,level:lv,levelFromXP:levelFromXP(sheet?.xp||0),grade:grade(lv),slots:slots(lv)};
  const groups={},perGroup={},issues=[],spent={},inefficiencies={},base=c.baseGroups||{},gains=c.groupGains||{};
  const extraG=c.specialGroups||{},vital=c.vitality||{},race=raceOf(sheet),fixed=raceGroups(sheet);
  const need=fixed?NAMES.reduce((n,g)=>n+fixed[g],0):6,top=g=>Math.max(3,fixed?.[g]||0);
  const baseSum=NAMES.reduce((n,g)=>n+num(base[g],2),0);
  if(baseSum!==need&&!c.approvedExceptional)issues.push(fixed?'Os Pontos de Grupo iniciais de '+sheet.race+' somam '+need+'.':'A criação requer exatamente seis Pontos de Grupo iniciais.');
  if(sheet.level!==levelFromXP(sheet.xp??0)&&!c.approvedExceptional)issues.push('O nível deve corresponder à Experiência acumulada.');
  let distributed=0;
  for(const level of PROGRESS_LEVELS){
   if(lv<level)continue;
   if(!NAMES.includes(gains[level]||''))issues.push('Selecione o Grupo recebido no nível '+level+'.');
   else distributed++;
  }
  let freeUsed=0,unused=0;
  for(const g of NAMES){
   const initialPoints=bounded(base[g]??2,1,c.invalidCustom?9999:top(g)),levels=PROGRESS_LEVELS.filter(n=>lv>=n&&gains[n]===g).length;
   const actual=initialPoints+levels+bounded(extraG[g]||0,0,5);
   groups[g]={points:actual,die:die(actual),base:initialPoints,gained:levels};
   if(initialPoints>top(g)&&!c.approvedExceptional)issues.push(g+': mais de três Pontos de Grupo iniciais.');
   if(actual>5&&!c.approvedExceptional)issues.push(g+': mais de cinco Pontos de Grupo convencionais.');
   let spentG=0,ineff=0;
   const parts=[];
   for(const skill of GROUPS[g]){
    const face=num(sheet.skills?.[skill],4),rank=face===20?6:SKILL_DIE.indexOf(face);
    if(rank<0){issues.push(skill+': dado inválido.');continue}
    if(face===20&&!c.invalidCustom&&!c.approvedExceptional)issues.push(skill+': d20 exige modo customizado.');
    if(rank===0)ineff++;
    else if(rank>capFor(sheet,skill,lv)&&!c.approvedExceptional)issues.push(skill+': excede o limite de perícia do nível.');
    spentG+=Math.max(0,rank-1);
    parts.push({skill,face,rank,inefficient:rank===0});
   }
   const maximumIneff=Math.min(2,Math.ceil(actual/2));
   if(ineff>maximumIneff&&!c.approvedExceptional)issues.push(g+': Ineficiências acima do limite ('+maximumIneff+').');
   const bound=initialPoints*2+levels*2+ineff;
   const free=Math.max(0,spentG-bound);freeUsed+=free;unused+=Math.max(0,bound-spentG);
   perGroup[g]={baseBudget:initialPoints*2,progressBudget:levels*2,ineffRefund:ineff,available:bound,
    used:spentG,freeUsed:free,unusedBound:Math.max(0,bound-spentG),inefficiencies:ineff,maxIneff:maximumIneff,skills:parts};
   spent[g]=spentG;inefficiencies[g]=ineff;
  }
  const freeBudget=2*(lv-1)+num(race.skill);
  // Pontos remanejados entre grupos cobrem o excesso de um com a sobra de outro.
  const moved=Math.min(num(race.move),unused,Math.max(0,freeUsed-freeBudget));freeUsed-=moved;
  if(freeUsed>freeBudget&&!c.approvedExceptional)issues.push('Pontos de Perícia livres excedidos em '+(freeUsed-freeBudget)+'.');
  const totalVital=vitalityTotal(lv)+num(race.vitality),invested=['vida','estabilidade','alma'].reduce((n,k)=>n+bounded(vital[k]||0,0,c.invalidCustom?9999:99),0);
  if(invested>totalVital&&!c.approvedExceptional)issues.push('Pontos de Vitalidade excedidos em '+(invested-totalVital)+'.');
  const maxima={
   vida:9+2*groups.Corpo.points+6*(lv-1)+3*bounded(vital.vida||0,0,c.invalidCustom?9999:99)+num(c.adjustments?.vida||0),
   estabilidade:9+2*groups.Mente.points+6*(lv-1)+3*bounded(vital.estabilidade||0,0,c.invalidCustom?9999:99)+num(c.adjustments?.estabilidade||0),
   alma:2+groups.Espírito.points+2*(lv-1)+bounded(vital.alma||0,0,c.invalidCustom?9999:99)+num(c.adjustments?.alma||0)
  };
  for(const k of Object.keys(maxima))if(maxima[k]<0)issues.push('Ajuste de '+k+' negativo demais.');
  const table=slots(lv),reserved={abilities:table.abilities+num(race.abilities),techniques:table.techniques+num(race.techniques)},abilities=(sheet.abilities||[]).filter(a=>!a?.origin?.auto);
  const count={abilities:abilities.filter(a=>a.libraryType!=='tecnica').length,techniques:abilities.filter(a=>a.libraryType==='tecnica').length};
  if((count.abilities>reserved.abilities||count.techniques>reserved.techniques)&&!c.approvedExceptional)issues.push('Vagas de Habilidade ou Técnica excedidas.');
  for(const ab of abilities.filter(a=>a.libraryType==='tecnica'&&a.technique)){
   const result=technique(ab.technique,lv);
   if(!result.valid&&!c.approvedExceptional)issues.push('Técnica '+(ab.name||'sem nome')+': '+result.errors.join(' '));
  }
  if(c.invalidCustom&&!c.approvedExceptional)issues.push('Ficha inválida/customizada: aguarda validação do mestre.');
  if(!c.approvedExceptional)for(const [skill,face] of Object.entries(c.customSkills||{})){
   if(groupOf(skill)&&Number.isInteger(Number(face)))issues.push(skill+': dado personalizado d'+face+' registrado para revisão.');
  }
  return {legacy:false,level:lv,levelFromXP:levelFromXP(sheet.xp),xp:sheet.xp||0,xpNext:XP[lv]??null,
   grade:grade(lv),maxPower:POWER_LIMIT[grade(lv)-1],groupTotal:need+PROGRESS_LEVELS.filter(n=>lv>=n).length,
   groups,perGroup,spent,inefficiencies,moved,freeBudget,freeUsed,freeRemaining:Math.max(0,freeBudget-freeUsed),
   vitalityTotal:totalVital,vitalitySpent:invested,vitalityRemaining:Math.max(0,totalVital-invested),maxima,
   slots:reserved,slotUsed:count,issues,valid:issues.length===0};
 }
 function technique(t,level=1){
  const errors=[],damage=bounded(t?.damagePoints||0,0,6),style=t?.damageStyle==='dice'?'dice':'fixed';
  const props=Array.isArray(t?.properties)?[...new Set(t.properties.filter(n=>Object.hasOwn(TECH_PROPERTIES,n)))]:[];
  const spent=damage+props.reduce((n,k)=>n+TECH_PROPERTIES[k].cost,0);
  const limit=POWER_LIMIT[grade(level)-1];
  if(spent>limit)errors.push('Potência '+spent+' supera o orçamento '+limit+'.');
  if(props.includes('medio')&&props.includes('longo'))errors.push('Alcances médio e longo são exclusivos.');
  if(props.includes('area')&&props.includes('maior'))errors.push('Condição maior não pode ser combinada com Área.');
  const pool=DAMAGE[damage]||DAMAGE[0];
  return {spent,limit,remaining:Math.max(0,limit-spent),cost:Math.max(1,Math.ceil(spent/2)),
   damage:damage?(style==='dice'?pool.dice:'+'+pool.fixed):'',properties:props,errors,valid:errors.length===0};
 }
 function sync(sheet,previous=null,opts={}){
  if(!enabled(sheet))return sheet;
  prepare(sheet);
  if(sheet.automationEnabled===false)return sheet;
  const p=plan(sheet);
  if(!p.valid&&!opts.allowInvalid)throw Error(p.issues.join(' '));
  for(const key of ['vida','estabilidade','alma']){
   const oldMax=num(previous?.resources?.[key]?.max,p.maxima[key]);
   const before=sheet.resources?.[key]||{};
   const previousCurrent=previous?.resources?.[key]?.current;
   const previousLv=num(previous?.level||1,1);
   const leveled=previous&&sheet.level>previousLv;
   let current;
   if(previous){current=Number.isFinite(Number(before.current))?Number(before.current):Number(previousCurrent??oldMax)}
   else current=p.maxima[key];
   if(leveled)current+=Math.max(0,p.maxima[key]-oldMax);
   current=Math.max(0,Math.min(current,p.maxima[key]));
   sheet.resources[key]={...before,max:p.maxima[key],current};
  }
  for(const ab of sheet.abilities||[]){
   if(ab.libraryType==='tecnica'&&ab.technique){
    const result=technique(ab.technique,sheet.level);
    ab.cost=result.cost;
   }
  }
  return sheet;
 }
 function newSheet(){
  const result={name:'',race:'',className:'',level:1,xp:0,creation:initial(),
   groups:{Corpo:6,Mente:6,Espírito:6},skills:{},resources:{},abilities:[],conditions:[],
   exposures:{defensiva:0,ofensiva:0,espiritual:0},combat:{phase:'preparacao',round:1,scene:1,mainUsed:false,reactionUsed:false},
   inventory:{items:[],currencies:[]},bonds:[],notes:'',image:'',noteImages:[]};
  for(const k of NAMES.flatMap(g=>GROUPS[g]))result.skills[k]=4;
  for(const key of ['vida','estabilidade','alma'])result.resources[key]={current:0,max:0};
  sync(result);return result;
 }
 function convert(old){
  const next=clone(old),c=initial();next.creation=c;next.level=bounded(next.level||1,1,7);
  // Respeita os dados antigos em campos de histórico, sem transformar personagens em massa.
  next.creationBeforeV2={level:old.level,groups:clone(old.groups||{}),skills:clone(old.skills||{}),resources:clone(old.resources||{})};
  let vals=NAMES.map(g=>Math.max(1,Math.min(3,points(old.groups?.[g]||6))));
  while(vals.reduce((a,b)=>a+b,0)>6){const i=vals.indexOf(Math.max(...vals));if(vals[i]>1)vals[i]--;else break}
  while(vals.reduce((a,b)=>a+b,0)<6){const i=vals.indexOf(Math.min(...vals));if(vals[i]<3)vals[i]++;else break}
  for(let i=0;i<NAMES.length;i++)c.baseGroups[NAMES[i]]=vals[i];
  // A redistribuição de nível e perícias acima dos limites depende de aprovação explícita.
  for(const g of NAMES)for(const skill of GROUPS[g]){
   if(!SKILL_DIE.includes(Number(next.skills?.[skill])))next.skills[skill]=4;
   if(skillGrade(next.skills[skill])>skillMax(next.level))next.skills[skill]=SKILL_DIE[skillMax(next.level)];
  }
  prepare(next);return next;
 }
 const userNum=(n)=>Number.isInteger(Number(n))?Number(n):0;
 function update(sheet,field,value,master=false){
  if(!enabled(sheet))return false;
  const c=sheet.creation;
  const [kind,key]=String(field||'').split('.');
  if(kind==='base'&&NAMES.includes(key)){if(raceGroups(sheet))return false;c.baseGroups[key]=bounded(value,1,3)}
  else if(kind==='raceGroups'){
   c.useRaceGroups=!!value;
   if(!value)c.baseGroups={Corpo:2,Mente:2,Espírito:2};
  }else if(kind==='raceSkill'){
   const i=Number(key);if(!(i>=0&&i<num(raceOf(sheet).overCap))||value&&!groupOf(value))return false;
   c.raceSkills??=[];c.raceSkills[i]=value;
  }
  else if(kind==='invalidCustom'){if(value===false){
    const hasCustom=Object.keys(c.customSkills||{}).length>0||!!String(c.customNotes||'').trim()||
     NAMES.some(g=>num(c.baseGroups?.[g],2)>Math.max(3,raceGroups(sheet)?.[g]||0))||
     NAMES.flatMap(g=>GROUPS[g]).some(k=>{const face=num(sheet.skills?.[k],4),rank=face===20?6:SKILL_DIE.indexOf(face);return rank<0||rank>capFor(sheet,k)})||
     ['vida','estabilidade','alma'].reduce((total,k)=>total+num(c.vitality?.[k]),0)>vitalityTotal(sheet.level||1)+num(raceOf(sheet).vitality);
    if(hasCustom)return false;
   }c.invalidCustom=!!value;if(!master)c.approvedExceptional=false;}
  else if(kind==='customBase'&&NAMES.includes(key)&&c.invalidCustom)c.baseGroups[key]=bounded(value,1,9999);
  else if(kind==='customSkill'&&groupOf(key)&&c.invalidCustom){
   if(String(value).trim()===''){delete c.customSkills[key];return true}
   if(!Number.isInteger(Number(value))||Number(value)<0||Number(value)>9999)return false;
   c.customSkills[key]=Number(value);
   // Somente dados conhecidos entram nas rolagens automáticas; os demais são registrados à parte.
   const custom=Number(value);
   if([0,4,6,8,10,12,20].includes(custom))sheet.skills[key]=custom;
   else if(sheet.skills[key]===20||![0,4,6,8,10,12].includes(Number(sheet.skills?.[key])))sheet.skills[key]=4;
  }
  else if(kind==='customNotes'&&c.invalidCustom)c.customNotes=String(value||'').slice(0,5000);
  else if(kind==='gain'&&PROGRESS_LEVELS.includes(Number(key))){if(value&&!NAMES.includes(value))return false;c.groupGains[key]=value}
  else if(kind==='skill'&&groupOf(key)){
   if(!SKILL_DIE.includes(userNum(value)))return false;
   sheet.skills[key]=userNum(value);
  }else if(kind==='vital'&&['vida','estabilidade','alma'].includes(key))c.vitality[key]=bounded(value,0,c.invalidCustom?9999:99);
  else if(kind==='bonus'&&master&&['vida','estabilidade','alma'].includes(key))c.adjustments[key]=bounded(value,-500,500);
  else if(kind==='specialGroup'&&master&&NAMES.includes(key))c.specialGroups[key]=bounded(value,0,5);
  else if(kind==='xp'&&master){sheet.xp=bounded(value,0,9999);sheet.level=levelFromXP(sheet.xp);}
  else if(['objectives','links','masteryNotes'].includes(kind))c[kind]=String(value||'').slice(0,5000);
  else if(kind==='exception'&&master)c.approvedExceptional=!!value;
  else if(kind==='tech'){
   const [,indexRaw,prop,subProp]=String(field).split('.'),ab=sheet.abilities?.[Number(indexRaw)];
   if(!ab||ab.libraryType!=='tecnica')return false;
   ab.technique??={damagePoints:0,damageStyle:'fixed',properties:[],group:'Espírito',skill:'Manipulação',phase:'duelo',target:''};
   if(prop==='damagePoints')ab.technique.damagePoints=bounded(value,0,6);
   else if(prop==='damageStyle')ab.technique.damageStyle=value==='dice'?'dice':'fixed';
   else if(prop==='prop'){
    if(!Object.hasOwn(TECH_PROPERTIES,subProp)||typeof value!=='boolean')return false;
    const list=new Set(ab.technique.properties||[]);if(value)list.add(subProp);else list.delete(subProp);
    ab.technique.properties=[...list];
   }else if(['group','skill','phase','target'].includes(prop))ab.technique[prop]=String(value||'');
   else return false;
  }else return false;
  if(!master&&c.approvedExceptional&&['base','gain','skill','vital','raceGroups','raceSkill','tech','customBase','customSkill','customNotes'].includes(kind))c.approvedExceptional=false;
  prepare(sheet);return true;
 }
 function validate(sheet){const p=plan(sheet);return p.legacy?{valid:true,issues:[],legacy:true}:p}
 function pending(sheet){if(!enabled(sheet))return false;return !sheet.creation.approvedExceptional&&(!plan(sheet).valid||!!sheet.creation.invalidCustom)}
 global.ARQUIVO_FICHA_SISTEMA=Object.freeze({GROUPS,NAMES,XP,GROUP_DIE,SKILL_DIE,PROGRESS_LEVELS,
  POWER_LIMIT,DAMAGE,TECH_PROPERTIES,die,points,grade,levelFromXP,skillTotal,vitalityTotal,slots,skillMax,
  groupOf,raceOf,raceGroups,capFor,enabled,initial,prepare,newSheet,plan,technique,convert,sync,update,validate,pending,escape});
})(window);
