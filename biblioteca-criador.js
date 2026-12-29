/* Criador do Armazém: campos por tipo de publicação, montados em texto simples. */
(function(global){
 'use strict';
 const fold=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR');
 const KINDS={habilidade:'Habilidade',tecnica:'Técnica',item:'Item',texto:'Texto livre'};
 const FIXED={'racas':'raca','classes':'classe','habilidades':'habilidade','tecnicas':'tecnica','hado':'tecnica','bakudo':'tecnica','itens':'item'};
 function kindOf(name){
  const saved=global.ARQUIVO_INTERNAL?.db?.site?.warehouse?.categoryKinds?.[name];
  return FIXED[fold(name)]||(KINDS[saved]?saved:'texto');
 }
 const isAbility=name=>['habilidade','tecnica'].includes(kindOf(name));
 function model(category){
  const kind=kindOf(category),kido=/^(hado|bakudo|kido)/.test(fold(category));
  if(kind==='raca')return {desc:'Identidade',head:true,fields:[],groups:['Corpo','Mente','Espírito'],extra:'section',add:'Adicionar característica'};
  if(kind==='classe')return {desc:'Identidade',head:true,fields:[],groups:[],extra:'section',add:'Adicionar recurso ou habilidade da classe'};
  if(kind==='texto')return {desc:'Descrição',fields:[],groups:[],extra:'section',add:'Adicionar seção com subtítulo'};
  return {desc:'Descrição',fields:[...(kido?['Encantamento']:[]),...(kind==='item'?['Uso']:['Ativação']),'Efeito','Limite'],groups:[],extra:'field',add:'Adicionar outro campo'};
 }
 const line=v=>String(v||'').replace(/\s*\n\s*/g,' ').trim();
 const block=v=>String(v||'').replace(/\r\n?/g,'\n').trim();
 function compose(m,data){
  const out=[];
  if(block(data.desc))out.push((m.head?'## '+m.desc+'\n':'')+block(data.desc));
  for(const name of m.fields)if(line(data.fields[name]))out.push('**'+name+':** '+line(data.fields[name]));
  for(const x of data.extra){
   const name=line(x.name),text=m.extra==='field'?line(x.text):block(x.text);
   if(!name&&!text)continue;
   out.push(m.extra==='field'?'**'+(name||'Observação')+':** '+text:'## '+(name||'Sem nome')+(text?'\n'+text:''));
  }
  for(const name of m.groups)if(line(data.fields[name]))out.push(name+' — '+line(data.fields[name]));
  return out.join('\n\n');
 }
 /* Só abre em campos quando remontar o texto dá exatamente o original. */
 function parse(m,content){
  const source=block(content),data={desc:'',fields:{},extra:[]};
  if(!source)return data;
  let section=null;
  for(const chunk of source.split(/\n\n+/)){
   let match;
   if((match=chunk.match(/^\*\*([^*\n]+):\*\* (.+)$/))&&m.extra==='field'){
    if(m.fields.includes(match[1]))data.fields[match[1]]=match[2];else data.extra.push({name:match[1],text:match[2]});
   }else if((match=chunk.match(/^(Corpo|Mente|Espírito) — (.+)$/))&&m.groups.includes(match[1])){data.fields[match[1]]=match[2];section=null}
   else if(match=chunk.match(/^## ([^\n]+)(?:\n([\s\S]*))?$/)){
    if(m.head&&match[1]===m.desc&&!data.desc){data.desc=match[2]||'';section='desc'}
    else if(m.extra==='section'){section={name:match[1],text:match[2]||''};data.extra.push(section)}
    else return null;
   }else if(section==='desc')data.desc+='\n\n'+chunk;
   else if(section)section.text+='\n\n'+chunk;
   else if(!m.head&&!Object.keys(data.fields).length&&!data.extra.length)data.desc+=(data.desc?'\n\n':'')+chunk;
   else return null;
  }
  return compose(m,data)===source?data:null;
 }

 let state=null;
 const $=id=>document.getElementById(id);
 const E=v=>global.ARQUIVO_INTERNAL.esc(v);
 const area=(label,attrs,value,rows)=>'<label>'+E(label)+'<textarea rows="'+rows+'" '+attrs+'>'+E(value||'')+'</textarea></label>';
 function paint(){
  const host=$('whFields');if(!host)return;
  const m=state.model,d=state.data;
  host.innerHTML=area(m.desc,'data-wh-field="desc"',d.desc,4)+
   m.fields.map(n=>area(n,'data-wh-field="'+E(n)+'"',d.fields[n],n==='Efeito'?3:2)).join('')+
   d.extra.map((x,i)=>'<fieldset class="wh-extra"><label>'+(m.extra==='field'?'Nome do campo':'Subtítulo')+'<input data-wh-extra="'+i+'" data-part="name" maxlength="80" value="'+E(x.name)+'"></label>'+
    area('Texto','data-wh-extra="'+i+'" data-part="text"',x.text,3)+'<button type="button" class="btn small" data-wh-remove="'+i+'">Remover</button></fieldset>').join('')+
   '<button type="button" class="btn small" data-wh-add>'+E(m.add)+'</button>'+
   (m.groups.length?'<div class="wh-groups">'+m.groups.map(n=>area('Pontos em '+n,'data-wh-field="'+n+'"',d.fields[n],2)).join('')+'</div>':'');
 }
 function sync(){
  const target=$('warehouseContentInput');if(!target)return;
  target.value=compose(state.model,state.data);
  target.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function setMode(mode){
  const fields=$('whFields'),free=$('whFree'),note=$('whModeNote');if(!fields||!free)return;
  if(mode==='fields'){
   const parsed=parse(state.model,$('warehouseContentInput').value);
   if(!parsed){note.textContent='Este texto foi escrito à mão. Ele continua em texto livre para nada se perder.';mode='free'}
   else{state.data=parsed;note.textContent='';paint()}
  }else note.textContent='';
  state.mode=mode;fields.hidden=mode!=='fields';free.hidden=mode!=='free';
  document.querySelectorAll('[data-wh-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.whMode===mode)));
 }
 function setCategory(name){
  const select=$('warehouseCategoryInput');if(!select||!state)return;
  select.value=name;
  state.model=model(name);
  raceFields(name);
  document.querySelectorAll('[data-wh-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.whType===name)));
  setMode(state.mode);
  select.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function raceFields(category){const box=$('warehouseRaceRules');if(box)box.hidden=kindOf(category)!=='raca'}
 function begin(category){
  raceFields(category);
  state={model:model(category),data:{desc:'',fields:{},extra:[]},mode:'fields'};
  setMode('fields');
 }
 document.addEventListener('click',event=>{
  const b=event.target.closest?.('[data-wh-type],[data-wh-mode],[data-wh-add],[data-wh-remove]');
  if(!b||!state)return;
  event.preventDefault();
  if(b.dataset.whType)setCategory(b.dataset.whType);
  else if(b.dataset.whMode)setMode(b.dataset.whMode);
  else if(b.hasAttribute('data-wh-add')){state.data.extra.push({name:'',text:''});paint()}
  else{state.data.extra.splice(Number(b.dataset.whRemove),1);paint();sync()}
 });
 document.addEventListener('input',event=>{
  const t=event.target;if(!state||!t.dataset)return;
  if(t.dataset.whField){if(t.dataset.whField==='desc')state.data.desc=t.value;else state.data.fields[t.dataset.whField]=t.value;sync()}
  else if(t.dataset.whExtra!==undefined){state.data.extra[Number(t.dataset.whExtra)][t.dataset.part]=t.value;sync()}
 });
 /* Imagens antigas sem proporção definida: retrato quando a foto é alta. */
 document.addEventListener('load',event=>{
  const img=event.target;
  if(img?.tagName!=='IMG'||!img.parentElement?.matches('.wh-pic:not([data-shape])'))return;
  img.parentElement.dataset.shape=img.naturalHeight>img.naturalWidth*1.15?'3x4':'1x1';
 },true);

 global.ARQUIVO_CRIADOR=Object.freeze({KINDS,kindOf,isAbility,compose,parse,model,begin});
})(window);
