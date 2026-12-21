import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8')
 .replace(/<script\b[^>]*supabase-js[^>]*><\/script>/,'');

test('recursos locais e leitor de texto nos tamanhos de tela',{timeout:90000},async t=>{
 const missing=[];
 const server=http.createServer((req,res)=>{
  const route=decodeURIComponent((req.url||'/').split('?')[0]);
  if(route==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);return}
  if(route==='/configuracao.js'){
   res.writeHead(200,{'content-type':'text/javascript'});res.end('window.ARQUIVO_ONLINE_CONFIG={};');return
  }
  const filename=path.resolve(root,'.'+route);
  if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){
   missing.push(route);res.writeHead(404);res.end('not found');return
  }
  const mime=route.endsWith('.js')?'text/javascript':route.endsWith('.css')?'text/css':
   route.endsWith('.svg')?'image/svg+xml':route.endsWith('.ttf')?'font/ttf':'application/octet-stream';
  res.writeHead(200,{'content-type':mime});res.end(fs.readFileSync(filename));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>server.close());
 const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',
  headless:true,protocolTimeout:15000,args:['--no-sandbox','--disable-dev-shm-usage']});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.setRequestInterception(true);
 page.on('request',r=>r.url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
 const base='http://127.0.0.1:'+server.address().port+'/';
 for(const [width,height] of [[360,780],[390,844],[768,1024],[1024,768],[1366,850],[1920,1080]]){
  await page.setViewport({width,height});
  await page.goto(base,{waitUntil:'load',timeout:15000});
  await page.waitForSelector('#aeSpeechToggle',{visible:true});
  const initial=await page.$eval('#aeSpeechTools',node=>({
   expanded:node.classList.contains('ae-speech-expanded'),
   hidden:node.hidden,
   content:node.querySelector('#aeSpeechContent').hidden,
   right:node.getBoundingClientRect().right,
   bottom:node.getBoundingClientRect().bottom
  }));
  assert.equal(initial.hidden,false);
  assert.equal(initial.expanded,false);
  assert.equal(initial.content,true);
  assert.ok(initial.right<=width+1);
  assert.ok(initial.bottom<=height-8);
  await page.click('#aeSpeechToggle');
  assert.equal(await page.$eval('#aeSpeechToggle',node=>node.getAttribute('aria-expanded')),'true');
  assert.equal(await page.$eval('#aeSpeechContent',node=>node.hidden),false);
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#aeSpeechContent',node=>node.hidden),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 }
 assert.deepEqual(missing,[],'Recursos locais indisponíveis: '+missing.join(', '));
});
