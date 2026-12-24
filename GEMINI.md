# Arquivo Espiritual — Guia do Projeto

## Visão geral
Aplicação web estática (HTML, CSS e JavaScript vanilla, sem build step) hospedada no GitHub Pages (`https://h4ppyhermy.github.io/arquivo-espiritual-site/`) para o sistema de RPG **Arquivo Espiritual**.

## Mapa real de arquivos
- **Entrada e configuração:** `index.html`, `configuracao.js`, `arquivo-utilitarios.js`, `dados.js`
- **Núcleo da aplicação:** `arquivo-app.js` (~278 KB — evitar aumentar esse arquivo; preferir extrair funções para módulos)
- **Armazéns de dados:** `classes-armazem.js`, `habilidades-armazem.js`, `racas-armazem.js`, `vinculos-simples.js`
- **Biblioteca / Leitura:** `biblioteca-livros-atuais.js`, `biblioteca-secoes.js`, `biblioteca-folio.js`, `biblioteca-editor.js`, `biblioteca-leitura.js` + `biblioteca*.css`
- **Ficha de personagem:** `ficha-visual.js`, `ficha-combos.js`, `ficha-flutuante.js`, `ficha-exportar.js`, `ficha-origens.js` + `ficha.css`
- **Combate / CBB:** `cbb-engine.js`, `cbb-interativo.js`, `cbb-presentation.js`, `guia-combate.js` + `guia-combate.css`
- **Mesa ao vivo e rolagens:** `online.js`, `sala-ao-vivo.js`, `rolagem-livre.js`, `rolagens-ao-vivo.js` + `mesa.css`
- **Acessibilidade e UI auxiliar:** `tokens.css`, `base.css`, `barras-inline.js`, `leitor-acessivel.js`, `organizador-interativo.js`
- **Assets e extras:** `assets/` (SVGs de estética Hollow/Bleach e `larp-easter-egg.mp3`) + `easter-egg-larp.js`

## Objetivos prioritários de melhoria
1. **Higiene do repositório:** remover ou arquivar os 5 arquivos `.diff` soltos na raiz (`biblioteca-folio.css.diff`, `biblioteca-folio.js.diff`, `biblioteca-redesign.css.diff`, `biblioteca-secoes.css.diff`, `guia-combate.css.diff`) após confirmar que não são necessários.
2. **Desmontar o monolito `arquivo-app.js`:** extrair blocos coesos gradualmente sem alterar o comportamento nem quebrar a ordem de carregamento de scripts no `index.html`.
3. **Limpeza e consistência de CSS:** centralizar cores, espaçamentos e tipografia em `tokens.css` e revisar sobreposições entre `base.css`, `biblioteca.css`, `biblioteca-design-original.css`, `biblioteca-redesign.css` e `biblioteca-folio.css`.
4. **Performance:** garantir que `assets/larp-easter-egg.mp3` seja carregado apenas quando o easter egg for acionado e revisar se há scripts/CSS que possam carregar de forma mais leve.
5. **Preservação de conteúdo:** nunca alterar textos de lore, regras, classes, habilidades ou raças em `dados.js` e `*-armazem.js` sem pedido explícito.

## Regras para o agente
1. Sempre manter compatibilidade com GitHub Pages (sem exigir Node/build step).
2. Antes de editar múltiplos arquivos, apresentar um plano curto e trabalhar em uma branch separada.
3. Ao mover código entre arquivos JS, verificar se todas as variáveis/funções globais e a ordem das tags `<script>` em `index.html` continuam corretas.
4. Nunca mexer em `online.js` ou `sala-ao-vivo.js` sem testar o impacto na sincronização de rolagens e estado da sala.
