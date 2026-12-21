import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');

test('a impressão da aba existe inclusive em fichas somente leitura',()=>{
 const visual=read('ficha-visual.js');
 const start=visual.indexOf('function render(s,ctx={})');
 const end=visual.indexOf('function upgradeEditor()',start);
 const render=visual.slice(start,end);
 assert.match(render,/api\.btn\('IMPRIMIR ABA','printSheetTab','small'\)/);
 assert.ok(render.indexOf("api.btn('IMPRIMIR ABA'")>render.indexOf("api.btn('VOLTAR'"));
 assert.doesNotMatch(render,/ctx\.canEdit\?api\.btn\('IMPRIMIR ABA'/);
});

test('o comando de impressão não altera os dados da ficha',()=>{
 const app=read('arquivo-app.js');
 assert.match(app,/case'printSheetTab':if\(currentSheet\)window\.print\(\);break;/);
});

test('a impressão mostra o conteúdo e oculta controles sem mudar o estilo normal',()=>{
 const css=read('ficha-visual.css');
 const begin=css.lastIndexOf('@media print{');
 assert.ok(begin>=0);
 const print=css.slice(begin);
 assert.match(print,/#page \.ae-ficha-v2/);
 assert.match(print,/\.ae-ficha-actions/);
 assert.match(print,/display:none!important/);
 assert.match(print,/break-inside:avoid-page/);
 const html=read('index.html');
 assert.match(html,/ficha-visual\.css\?v=16/);
 assert.match(html,/ficha-visual\.js\?v=22/);
});
