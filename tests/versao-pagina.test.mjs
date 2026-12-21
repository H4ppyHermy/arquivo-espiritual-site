import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('o rótulo visível da aplicação corresponde à versão 4.0',()=>{
 const tag=html.match(/<span class="version-tag version-top">([^<]+)<\/span>/);
 assert.ok(tag);
 assert.equal(tag[1],'VERSÃO 4.0');
 assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
 assert.doesNotMatch(html,/version-tag[^>]*>VERSÃO 3\.6/);
});

test('a versão não introduz pop-up ou verificador periódico',()=>{
 assert.doesNotMatch(html,/site-update\.js|site-version\.json|ae-site-update-overlay/);
 assert.match(html,/arquivo-app\.js\?v=35&ux=17/);
 assert.match(html,/ficha-visual\.css\?v=16/);
});
