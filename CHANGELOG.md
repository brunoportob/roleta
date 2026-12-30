# Changelog

Todas as mudanças notáveis deste projeto.

## [1.3.0] - 2026-12-30
### Adicionado
- Notas de cada versão na página de download e no GitHub.

### Alterado
- Visual novo: a roleta fica direto na página, maior, sem moldura, aro dourado nem fundo animado.
- O resultado do sorteio aparece na cor do prêmio sorteado.
- Nomes de até 24 letras aparecem inteiros na roleta.

### Corrigido
- O último item não repete mais a cor do primeiro, que fica ao lado dele na roleta.

## [1.2.0] - 2026-12-29
### Adicionado
- Versão web: funciona sem entrar (dados no navegador) ou com conta (dados no Supabase, schema `roleta`).
- Página "Baixar para Windows", que explica o uso sem internet, e botão para ela na versão web.
- Aviso de onde os itens foram salvos e de gravação que falhou.
- Tela adaptada para celular.
- Geração do `.exe` portátil pelo GitHub Actions a cada tag `v*`.

### Alterado
- No app de Windows, o bloqueio de internet passou da página para o Electron.

## [Unreleased]
### Novo visual e efeitos
- Tema escuro "game show" com glassmorphism, fundo com blobs animados e gradientes (paletas estilo Coolors/uiGradients).
- Fontes Outfit e Lilita One (Google Fonts, OFL) e ícones Lucide (ISC), todos embutidos no app — continua 100% offline.
- Roleta com aro dourado, lâmpadas piscando (fazem "chase" durante o giro), pinos nas divisórias e ponteiro que balança a cada segmento.
- Giro animado por frame, com som de tique, fanfarra de vitória e som de "não foi dessa vez" (WebAudio, botão para silenciar).
- Resultado em modal animado com "Girar de novo"; confete em canvas para prêmios e chuva + tremida para "Não foi dessa vez".
- Lista de itens com cor do segmento, stepper −/+ de quantidade, renomear direto no campo e exclusão em dois cliques (sem `confirm`).
- Atalhos: `Espaço` gira, `Esc` fecha modal/tela cheia. Respeita `prefers-reduced-motion`.

- (planejado) Testes automatizados
- (planejado) ESLint/Prettier
- (planejado) CI build

## [1.1.0] - App offline com armazenamento local
### Alterado
- Itens, probabilidade e histórico agora ficam em `%APPDATA%/Roleta de Itens/roleta-dados.json` (gravação atômica + `.bak`).
- Histórico deixou de ficar só no localStorage e passa a ser salvo no arquivo.
- Preload convertido para CommonJS (`preload.cjs`) e caminhos resolvidos a partir do próprio app (funciona empacotado).
- Content-Security-Policy bloqueia qualquer requisição externa.
- Roleta é desenhada imediatamente ao abrir (antes dependia de requestAnimationFrame).

### Removido
- Servidor Express e dependências `express`/`cors`.
- Tentativa de SQLite (`better-sqlite3` nunca carregava em ESM) e script de rebuild nativo.
- `.env.example` com configuração do Supabase.

### Correções
- Nomes de itens com aspas ou HTML não quebram mais a lista nem o histórico.
- Opção `win.sign: false` inválida que quebrava o `npm run dist`.

## [1.0.0] - Estrutura Modular & Limpeza
### Adicionado
- Modularização: `itemsStore.js`, `wheel.js`, `main.js`.
- Pesos separados `probItem` / `probNone` com retrocompatibilidade `#prob=`.
- Intercalação automática de placeholders.
- Animação multi-voltas (7–9) com margem anti-linha.
- Fullscreen overlay mantendo integridade visual.
- Histórico de resultados (20) + destaques + toast + efeitos (confete / nuvem).
- Persistência híbrida (Electron arquivo / Web API Express / fallback localStorage).

### Alterado
- Remoção de alert() substituído por UI não bloqueante.
- Conversão de layout para tamanho fixo e wheel ancorada.
- Simplificação da exibição de placeholders: sempre "Nenhum item".

### Removido
- Arquivos raiz duplicados (legacy `script.js`, `server.js`, `electron-main.js`, `preload.js`, `styles.css`).
- Conteúdo redundante de README antigo (unificação em único README).

### Correções
- Normalização de rotação (visualRotation vs currentRotation) evitando drift.
- Tratamento de boundary para não parar em linhas divisórias.

## [0.9.0] - Versão Inicial
- Roleta funcional básica com itens, decremento e placeholders simples.

--

Formato inspirado em Keep a Changelog.