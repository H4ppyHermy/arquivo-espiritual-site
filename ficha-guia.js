/* Guia rápido da ficha: só o que costuma gerar dúvida na mesa, segundo os Livros I e II. */
(function(global){
 'use strict';
 const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ul=list=>'<ul>'+list.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
 const table=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const dice=(list)=>'<div class="ae-guide-dice">'+list.map(([v,label,cls])=>'<span class="'+(cls||'')+'"><b>'+v+'</b><small>'+label+'</small></span>').join('')+'</div>';
 const G=[
  ['testes','Rolando um teste',[
   ['RT, RA e RB','<p>Role o dado do grupo e o da perícia.</p>'+dice([['7','dado'],['4','dado'],['11','RT: a soma','is-hot'],['7','RA: o maior','is-hot'],['4','RB: o menor','is-hot']])+'<p>Contra DT costuma valer o RT. Em confronto direto, vale a RA.</p>'],
   ['Crítico Máximo e Falha Crítica','<p>Dois ou mais dados iguais, de 6 para cima: só eles dobram, e a ação tem sucesso.</p>'+dice([['12','6 dobrado','is-hot'],['12','6 dobrado','is-hot'],['4','não muda']])+'<p>Dois ou mais resultados 1: RT, RA e RB viram 1. Se houver mais de um crítico possível, vale o dos dados maiores.</p>'],
   ['Passos de dado','<p class="ae-guide-scale">d4 → d6 → d8 → d10 → d12</p><p>Um aumento sobe um degrau, uma redução desce, e eles se anulam. Fora da escala (d2, d14 a d20) só quando um efeito autoriza.</p>'],
   ['Ineficiência','<p>Perícia em grau 0 falha sozinha, sem rolagem, mesmo com bônus temporário.</p>'],
   ['Ajuda de um aliado','<p>Gasta a ação principal de quem ajuda, com perícia coerente em d6 ou mais. d6 ou d8 dão +1 passo; d10 ou mais dão +2. Só um auxílio por teste.</p>']]],
  ['combate','Sua vez no combate',[
   ['As quatro fases','<ol class="ae-guide-phases"><li><b>Preparação</b><span>proteções, suporte, liberações</span></li><li><b>Distância</b><span>disparos e longo alcance</span></li><li><b>Duelo</b><span>golpes e agarrões</span></li><li><b>Desfecho</b><span>efeitos periódicos, tudo se restaura</span></li></ol><p>Você tem uma ação principal (em uma das três primeiras fases) e uma reação por rodada. Ações da mesma fase são simultâneas.</p>'],
   ['Movimento','<p>Anda em metros o maior número do dado de Destreza, antes ou depois da ação. Gastar a ação só para correr dobra a distância.</p>'],
   ['Ataque contra defesa','<p>Os dois rolam e comparam a <b>RA</b>. A defesa vencendo, o golpe não acerta. Empate: vence quem começou. Um Crítico Máximo passa na frente de resultado comum.</p><p><b>Reagir</b> sobe um passo na perícia de defesa, podendo chegar a d14. Atordoado não reage.</p>'],
   ['Ação Completa','<p>Antes de rolar, gaste a ação principal e a reação. Se acertar, o dano usa o <b>RT</b> no lugar da RA. O confronto continua pela RA.</p><p>Atordoado ou Pressionado II não podem.</p>']]],
  ['dano','Levando dano',[
   ['A conta','<p class="ae-guide-formula"><span>RA do ataque</span><i>+</i><span>arma e técnica</span><i>−</i><span>sua resistência</span><i>=</i><span class="is-hot">o que você perde</span></p>'+table(['Dano em','Você resiste com'],[['Vida','Corpo'],['Estabilidade','Mente'],['Alma','Espírito']])+'<p>Role a resistência uma vez por recurso em cada fase e use o mesmo número contra todos os golpes. Não gasta ação.</p>'],
   ['Proteções e Blindagem','<p>Se várias proteções servem, escolha só uma e some à resistência. A Blindagem absorve o que sobrar, você decide quanto gastar, e ela só volta com reparo.</p>'+table(['Grau','I','II','III','IV'],[['Blindagem','4','6','8','10']])],
   ['Pressionado','<p>Um Sucesso Crítico que acerte aplica o nível I no fim da fase. Depois, levar dano agrava, no máximo uma vez por rodada.</p>'+table(['Nível','Efeito'],[['I','Sem Ações Comprometedoras'],['II','Sem Ação Completa'],['III','Resistência e proteções pela metade, para cima']])+'<p>Acaba ao fim de uma rodada posterior sem sofrer dano de ataques.</p>']]],
  ['risco','Arriscando mais',[
   ['Comprometer-se','<p>Uma vez por rodada, assuma uma Exposição e ganhe outra ação principal ou outra reação. A penalidade já vale na própria ação.</p>'+table(['Exposição','I','II','III'],[['Defensiva','−1 sem reação','−1 sempre','−2 sempre'],['Ofensiva','−1 ataque','−2 ataque','−3 ataque'],['Espiritual','−1 Espírito, perde 2','−2, perde 4','−3, perde 6']])],
   ['Exposição Espiritual','<p>Recupera até 2 de Alma e cobra Estabilidade, sem resistência. Não pode ser escolhida com a Alma cheia e pode levar a Acorrentado.</p>'],
   ['Contenção','<p>Passou a rodada sem se comprometer? No Desfecho, reduza um nível de uma Exposição, de graça.</p>']]],
  ['limite','Quando algo chega a zero',[
   ['Vida: Morte','<p>Teste Fortitude ou Determinação com RT. O limiar é 7 e sobe 2 a cada nova queda na cena. Passou, volta com 1 de Vida. Falhou, role 1d20 de Risco de Morte:</p><ol class="ae-guide-risk"><li style="--w:20%"><b>1º</b>1 a 4</li><li style="--w:40%"><b>2º</b>1 a 8</li><li style="--w:60%"><b>3º</b>1 a 12</li><li style="--w:80%"><b>4º</b>1 a 16</li><li style="--w:95%"><b>5º+</b>1 a 19</li></ol><p>Sem morrer, fica em 0 e repete no Desfecho da rodada seguinte.</p>'],
   ['Estabilidade: Acorrentado','<p>Teste Integridade ou Determinação, DT 10, com RT. Passou, recupera 1. Falhou, rompe um Elo:</p>'+table(['Elo','O que acontece'],[['Fissura','−1 passo em Espírito'],['Supressão','Sem habilidades que gastem Alma'],['Ruptura','Sua manifestação se quebra; 1d20, de 1 a 4 é morte']])+'<p>Os Elos voltam no fim da cena.</p>'],
   ['Alma: Esgotamento','<p>Role 1d4 uma vez. Vale até recuperar 1 de Alma.</p>'+table(['1','2','3','4'],[['−1 Corpo','−1 Mente','−1 Espírito','nada']])]]],
  ['folego','Recuperação',[
   ['Descansos','<p>Você rola o dado do grupo que sustenta cada recurso.</p>'+table(['','Vida (Corpo)','Estab. (Mente)','Alma (Espírito)'],[['Breve','2 dados','2 dados','1 dado'],['Completo','4 dados','4 dados','2 dados']])+ul(['Atividade (uma): Tratamento, Recomposição ou Meditação somam um dado.','Segundo Breve: todos os dados caem um passo. Depois dele, só Completo.','Breve reduz um nível de uma Exposição; Completo zera todas e encerra condições passageiras.'])]]],
  ['ficha','Evoluindo o personagem',[
   ['Níveis','<p>O mestre dá XP, e o total nunca é gasto.</p>'+table(['Nível','I','II','III','IV','V','VI','VII'],[['XP','0','4','10','18','28','40','54']])+'<p>Cada nível após o I: +6 Vida, +6 Estabilidade, +2 Alma.</p>'],
   ['Vida, Estabilidade e Alma','<p>Começam em 9 + 2× Corpo, 9 + 2× Mente e 2 + Espírito (em Pontos de Grupo). Cada ponto de Vitalidade dá +3, +3 ou +1.</p>'],
   ['Montando uma Técnica','<p>A potência gasta define o custo: metade dela em Alma, para cima, no mínimo 1. O orçamento por Grau é 3, 5, 7 e 9.</p>'+table(['Dano','1','2','3','4','5','6'],[['fixo','+1','+2','+3','+5','+7','+9'],['dados','1d4','1d6','1d8','2d6','2d8','3d6']])],
   ['Maestria','<p>Ponto dado pelo mestre para mudar algo que você já tem. Não vem com nível. Técnica aceita uma; liberação ou transformação, até duas.</p>']]],
  ['pavor','Medo e Hollowficação',[
   ['Dado de Pavor','<p>Começa em d6 e rola junto do teste. Tudo que sair abaixo dele é anulado.</p>'+dice([['7','fica'],['3','anulado','is-dead'],['5','Pavor','is-hot']])+'<p>Novo pavor sobe o dado. Se o Pavor der 1, você supera o medo.</p>'],
   ['Hollowficação','<p>O inverso: dados acima do de Hollowficação passam a valer o máximo. Com Pavor junto, usa-se o maior dos dois: abaixo anula, acima maximiza.</p>']]]
 ];
 let topic='todos',term='';
 const plain=t=>String(t).replace(/<[^>]+>/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function render(){
  return '<section class="ae-guide"><h2>Guia rápido</h2>'+
   '<label class="ae-guide-search"><span>Procurar regra</span><input type="search" data-guide-search value="'+esc(term)+'" placeholder="morte, blindagem, descanso…"></label>'+
   '<div class="ae-guide-topics" role="group" aria-label="Assunto">'+[['todos','Tudo'],...G.map(g=>[g[0],g[1]])].map(([id,name])=>'<button type="button" data-guide-topic="'+id+'" aria-pressed="'+(topic===id)+'">'+name+'</button>').join('')+'</div>'+
   G.map(([id,name,cards])=>'<div class="ae-guide-group" data-guide-group="'+id+'"><h3>'+name+'</h3><div>'+cards.map(([title,body])=>
    '<details class="ae-guide-card" data-text="'+esc(plain(title+' '+body))+'"><summary>'+title+'</summary><div>'+body+'</div></details>').join('')+'</div></div>').join('')+
   '<p class="ae-guide-empty" hidden>Nada no guia com essas palavras. Procure nos livros completos.</p>'+
   '<button type="button" class="ae-ficha-guide-library" data-ficha-library>Abrir os livros completos</button></section>';
 }
 function apply(root){
  if(!root)return;
  const words=plain(term).trim();let shown=0;
  for(const group of root.querySelectorAll('[data-guide-group]')){
   let n=0;
   for(const card of group.querySelectorAll('.ae-guide-card')){
    const ok=(words?card.dataset.text.includes(words):topic==='todos'||topic===group.dataset.guideGroup);
    card.hidden=!ok;if(ok)n++;
    if(words)card.open=ok;
   }
   group.hidden=!n;shown+=n;
  }
  root.querySelector('.ae-guide-empty').hidden=shown>0;
 }
 document.addEventListener('input',e=>{if(e.target?.matches?.('[data-guide-search]')){term=e.target.value;apply(e.target.closest('.ae-guide'))}});
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-guide-topic]');
  if(b){topic=b.dataset.guideTopic;term='';const root=b.closest('.ae-guide');root.querySelector('[data-guide-search]').value='';
   for(const x of root.querySelectorAll('[data-guide-topic]'))x.setAttribute('aria-pressed',String(x===b));
   for(const c of root.querySelectorAll('.ae-guide-card'))c.open=false;apply(root);return}
  if(e.target.closest?.('[data-ficha-library]')){e.preventDefault();global.ARQUIVO_INTERNAL?.setPage('library')}
 });
 global.ARQUIVO_FICHA_GUIA=Object.freeze({render:()=>{topic='todos';term='';return render()}});
})(window);
