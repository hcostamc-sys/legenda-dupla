# HANDOFF
Em andamento: P35 (`pacotes/P35-…md` é o plano). P33 e P34 continuam em "testar".

Plano de execução do P35:
- [x] 1. `gancho.js` v8 com `prop` + versão 42 (build.gradle ×2, `VERSAO_APK`). Conferir: caso 14 do e2e e player real do YouTube.
- [x] 2. `js/tela-cheia.js` (puro) + teste; `medirCantoDoVideo` em `app.js`; CSS do botão e da legenda por cima. Risco: tablet e vídeo 4:3. Conferir: prints em pé e deitado.
- [x] 3. Menu: "Desativar legenda" só em `body.imersivo`; ajuste `legendaTelaCheia`. Risco: a opção vazar para a tela em pé (lição 1).
- [ ] 4. `sw.js` (`ld-v71` e o arquivo novo), README, Ajuda, MAPA (feitos); falta: e2e inteiro, push, Actions do APK, status "testar".

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
