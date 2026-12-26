/* Mantém História, conteúdo próprio e contadores iguais em todos os aparelhos. */
(function(global){
 'use strict';
 const api=global.ARQUIVO_INTERNAL;
 if(!api)return;
 const PARTS=['historia','proprio','assist','originMeters'],RESCUED=['historia','proprio','originMeters'];
 const QUEUE='ae_extras_fila',RESCUE='ae_extras_resgate';
 const copy=v=>JSON.parse(JSON.stringify(v));
 const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v??null);
 const box={
  get(k){try{return JSON.parse(global.localStorage.getItem(k)||'{}')||{}}catch(e){return {}}},
  set(k,v){try{global.localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
 };
 const hasContent=v=>!!v&&typeof v==='object'&&Object.entries(v).some(([k,x])=>k!=='atualizado'&&(Array.isArray(x)?x.length:x&&typeof x==='object'?Object.values(x).some(Boolean):x!==''&&x!=null&&x!==false));
 const same=(a,b)=>stable({...a,atualizado:0})===stable({...b,atualizado:0});
 const stamp=v=>Number(v?.atualizado)||0;
 const find=id=>api.db?.sheets?.find(s=>s.id===id)||null;
 const sync=()=>global.ARQUIVO_SYNC;
 const online=()=>!!(sync()?.state?.enabled&&sync().state.client&&sync().state.identity?.id);
 const missing=e=>/PGRST202|could not find the function|does not exist|schema cache/i.test(String(e?.code||'')+' '+String(e?.message||e));
 const cache=new Map(),busy=new Map(),applied=new WeakMap(),flushed=new Set();
 let installed=null,lastSeen='',chain=Promise.resolve();

 /* Antes da primeira leitura do servidor, guarda o que só existe neste aparelho. */
 const rescue=box.get(RESCUE);
 for(const s of api.db?.sheets||[])for(const part of RESCUED){
  const v=s?.abilityRuntime?.[part];
  if(hasContent(v)&&(!rescue[s.id]?.[part]||stamp(v)>stamp(rescue[s.id][part])))(rescue[s.id]??={})[part]=copy(v);
 }
 box.set(RESCUE,rescue);

 function apply(id){
  const s=find(id),known=cache.get(id);if(!s||!known||applied.get(s)===known)return false;
  applied.set(s,known);
  let changed=false;
  for(const part of PARTS){
   if(!known[part]||stable(s.abilityRuntime?.[part])===stable(known[part]))continue;
   (s.abilityRuntime??={})[part]=copy(known[part]);changed=true;
  }
  if(changed)api.cacheOnly?.();
  return changed;
 }
 function redraw(){
  const a=document.activeElement;
  if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;
  const y=global.scrollY;api.render();global.scrollTo?.(0,y);
  global.ARQUIVO_QUICK_SHEET?.refresh?.();
 }
 async function rpc(fn,args){
  const {data,error}=await sync().state.client.rpc(fn,args);
  if(error){const e=Error(error.message||'Erro de conexão');e.code=error.code;throw e}
  installed=true;return data;
 }
 function queue(id,part,value){const q=box.get(QUEUE);(q[id]??={})[part]=value;box.set(QUEUE,q)}
 function unqueue(id,part,value){
  const q=box.get(QUEUE);
  if(!q[id]?.[part]||stamp(q[id][part])>stamp(value))return;
  delete q[id][part];if(!Object.keys(q[id]).length)delete q[id];box.set(QUEUE,q);
 }
 /* Envia uma parte da ficha. Resolve com {ok} ou {ok:false,reason,message}. */
 function send(id,part,value){
  const s=find(id);if(!s||!value)return Promise.resolve({ok:false,reason:'sheet'});
  const known=cache.get(id)?.[part];
  if(known&&same(known,value)&&!box.get(QUEUE)[id]?.[part])return Promise.resolve({ok:true});
  value=copy(value);value.atualizado=Math.max(Date.now(),stamp(value));
  const current=(s.abilityRuntime??={})[part];
  if(current)current.atualizado=value.atualizado;else s.abilityRuntime[part]=copy(value);
  cache.set(id,{...cache.get(id),[part]:value});
  if(!sync()?.state?.configured&&!sync()?.state?.enabled)return Promise.resolve({ok:true,local:true});
  queue(id,part,value);
  if(!online())return Promise.resolve({ok:false,reason:'offline'});
  const key=id+':'+part;busy.set(key,(busy.get(key)||0)+1);
  const task=chain.then(async()=>{
   try{
    await sync().state.pending?.catch(()=>{});
    await rpc('ae_sheet_extras_set',{p_sheet_id:id,p_part:part,p_value:value});
    unqueue(id,part,value);return {ok:true};
   }catch(e){
    if(missing(e)){installed=false;return {ok:false,reason:'missing'}}
    return {ok:false,reason:'error',message:e.message};
   }finally{busy.set(key,busy.get(key)-1)}
  });
  chain=task;return task;
 }
 /* Lê do servidor; o mais recente vence, e o que só existe aqui sobe. */
 async function pull(id){
  if(!online()||!find(id))return;
  let remote;
  try{remote=await rpc('ae_sheet_extras_get',{p_sheet_id:id})||{}}
  catch(e){if(missing(e))installed=false;return}
  const s=find(id);if(!s)return;
  const editable=api.canEditSheet(id),queued=box.get(QUEUE)[id]||{},saved=box.get(RESCUE)[id]||{};
  const known={...cache.get(id)};
  for(const part of PARTS){
   if(busy.get(id+':'+part))continue;
   const server=remote[part];
   const local=[queued[part],...[s.abilityRuntime?.[part],saved[part]].filter(hasContent)].filter(Boolean).sort((a,b)=>stamp(b)-stamp(a))[0];
   if(editable&&local&&(!server||stamp(local)>stamp(server))){
    (s.abilityRuntime??={})[part]=copy(local);delete known[part];cache.set(id,{...cache.get(id),[part]:undefined});
    void send(id,part,local);known[part]=copy(s.abilityRuntime[part]);
   }
   else if(server){known[part]=server;unqueue(id,part,server)}
  }
  cache.set(id,known);
  if(id===api.currentSheet&&apply(id))redraw();
 }
 function tick(){
  if(document.hidden)return;
  const who=sync()?.state?.identity?.id;
  if(who&&online()&&!flushed.has(who)){
   flushed.add(who);
   for(const other of new Set([...Object.keys(box.get(QUEUE)),...Object.keys(box.get(RESCUE))]))void pull(other);
  }
  const id=api.currentSheet;
  if(!id)return;
  const mark=id+'|'+(sync()?.state?.revision||0)+'|'+(sync()?.state?.identity?.id||'');
  if(mark!==lastSeen&&online()){lastSeen=mark;void pull(id)}
  if(apply(id))redraw();
 }
 function notice(id){
  if(!sync()?.state?.configured&&!sync()?.state?.enabled)return '';
  if(installed===false)return 'Só neste aparelho: falta instalar no Supabase o arquivo sql/ae_ficha_extras.sql. Até lá, os outros não veem.';
  if(box.get(QUEUE)[id])return online()?'Há alterações ainda não enviadas aos outros aparelhos.':'Sem chave conectada: o que você mudar fica só neste aparelho.';
  return '';
 }
 global.addEventListener('arquivo-online-snapshot',()=>{lastSeen='';setTimeout(tick,0)});
 global.setInterval(tick,1200);

 global.ARQUIVO_FICHA_SYNC=Object.freeze({send,pull,notice});
})(window);
