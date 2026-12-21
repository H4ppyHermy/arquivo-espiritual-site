import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const source=fs.readFileSync(new URL('arquivo-utilitarios.js',root),'utf8');

test('utilitários fazem cópia independente e limitam intervalo',()=>{
 const window={};
 const document={getElementById:id=>({id})};
 vm.runInNewContext(source,{window,document,Math});
 const {clone,el,uid,clamp}=window.ARQUIVO_UTILS;
 const original={nome:'Ficha',nested:{points:2}};
 const cloned=clone(original);
 cloned.nested.points=9;
 assert.equal(original.nested.points,2);
 assert.equal(clamp(5,0,3),3);
 assert.equal(clamp(-2,0,3),0);
 assert.equal(el('page').id,'page');
 assert.match(uid(),/^arquivo-[a-z0-9]+$/);
 assert.equal(Object.isFrozen(window.ARQUIVO_UTILS),true);
});
