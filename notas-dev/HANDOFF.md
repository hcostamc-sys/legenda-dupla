# HANDOFF
**Em andamento: P37 (Shorts no app).** Plano de execução (detalhes no pacote):
1. [ ] `youtube.js`: não esconder Shorts (só o botão da barra de baixo) + seção "tela de Shorts" (som, Salvar, Compartilhar, menu, rolagem automática, qualidade). Risco: nomes do site (lição 9) → conferir na página real com Playwright.
2. [ ] `MainActivity` (APK 43): `/shorts/` fica no YouTube; barra do app some; som sem toque; voltar. Risco: P30 (canal) e P36 → não mudar esses caminhos.
3. [ ] Página: Compartilhar/campo do link abrem o Short no YouTube; aviso só para app antigo; `CACHE`.
4. [ ] Testes (12d, 15, abas), prints 360/412 px, MAPA, README, status "testar", push, Actions.

P36 (só página, `ld-v75`) também está em "testar". P33 (só página), P34 e P35 (página `ld-v74` + APK 42; inclui o ajuste dos botões ao tocar no vídeo) estão em "testar". Não há pacote pendente no INDICE.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
