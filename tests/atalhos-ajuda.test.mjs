import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app=fs.readFileSync(new URL('../arquivo-app.js',import.meta.url),'utf8');
test('configurações explicam os atalhos realmente disponíveis',()=>{
 assert.match(app,/ATALHOS · Na Biblioteca, \/ busca/);
 assert.match(app,/Ctrl ou ⌘ \+ S salva/);
 assert.match(app,/Esc recolhe o leitor/);
 assert.match(app,/if\(event\.key==='\/'/);
 assert.match(app,/event\.key\.toLowerCase\(\)==='s'/);
 const reader=fs.readFileSync(new URL('../leitor-acessivel.js',import.meta.url),'utf8');
 assert.match(reader,/e\.key==='Escape'&&expanded/);
});
