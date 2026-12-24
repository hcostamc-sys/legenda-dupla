# HANDOFF
**Em andamento: P40** (plano em `pacotes/P40-compartilhar-igual-ao-youtube.md`). Passos:
1. [ ] `youtube.js`: pegar o link da folha do site, esconder e fechar. Conferir: página real + caso 15.
2. [ ] `JanelaCompartilhar.java`, `MainActivity`, manifesto, ícones e textos; APK 45. Conferir: compilação e print no Actions (branch `voz-p40`, apagar depois).
3. [ ] MAPA, MANUAL, INDICE; push na main; conferir o APK publicado.
Riscos: fechar a folha do site mexe no histórico (`#bottom-sheet`): a lista não pode sair do lugar; a mesma folha é usada por Salvar.

P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
