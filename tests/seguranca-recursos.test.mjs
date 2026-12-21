import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');
const html=read('index.html');

test('scripts classicos carregam em ordem sem bloquear a analise do HTML',()=>{
 const scripts=[...html.matchAll(/<script\\b[^>]*src="[^"]+"[^>]*><\\/script>/g)].map(m=>m[0]);
 assert.equal(scripts.length,28);
 assert.ok(scripts.every(tag=>/\\bdefer\\b/.test(tag)));
 assert.ok(scripts.findIndex(tag=>tag.includes('dados.js'))<scripts.findIndex(tag=>tag.includes('arquivo-app.js')));
 assert.ok(scripts.findIndex(tag=>tag.includes('online.js'))<scripts.findIndex(tag=>tag.includes('arquivo-app.js')));
});

test('biblioteca de conexao tem versao e integridade fixas',()=>{
 const sdk=html.match(/<script[^>]+supabase-js[^>]*><\\/script>/)?.[0]||'';
 assert.match(sdk,/@2\\.118\\.0\\/dist\\/umd\\/supabase\\.js/);
 assert.match(sdk,/integrity="sha384-[A-Za-z0-9+/=]+"/);
 assert.match(sdk,/crossorigin="anonymous"/);
});

test('estilos sao externos e existe politica de origens de conteudo',()=>{
 assert.doesNotMatch(html,/<style\\b/i);
 assert.match(html,/habilidades-efeitos\\.css\\?v=1/);
 assert.match(html,/dados-inline\\.css\\?v=1/);
 assert.match(html,/http-equiv="Content-Security-Policy"/);
 assert.match(html,/object-src 'none'/);
 assert.match(html,/rel="icon"[^>]*bleach-hollow\\.svg/);
});

test('leitor flutuante inicia recolhido e mantem controle por teclado',()=>{
 const reader=read('leitor-acessivel.js');
 const css=read('leitor-acessivel.css');
 assert.match(reader,/let expanded=false;/);
 assert.match(reader,/aria-controls=\\"aeSpeechContent\\"/);
 assert.match(reader,/case'toggle':expanded=!expanded;refresh\\(\\);break;/);
 assert.match(reader,/handle\\.addEventListener\\('keydown',dragKey\\)/);
 assert.match(css,/:not\\(\\.ae-speech-expanded\\) \\.ae-speech-content\\{display:none\\}/);
});

test('texto de jogador nao produz marcacao executavel pelo escape principal',()=>{
 const app=read('arquivo-app.js');
 const source=app.match(/const esc=s=>[\\s\\S]*?;const clone=/)?.[0];
 assert.ok(source);
 const expression=source.replace(/;const clone=$/,'');
 const escaped=vm.runInNewContext(expression+';esc(\'\\"<img src=x onerror=alert(1)>\')');
 assert.equal(escaped,'&quot;&lt;img src=x onerror=alert(1)&gt;');
});
