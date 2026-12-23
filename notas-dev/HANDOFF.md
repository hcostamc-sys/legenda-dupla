# HANDOFF
Pedido do Heric (22/12/2026, à noite): "Não espere minhas próximas msgs para prosseguir com todas as pendências, coloque todas em início de nova sessão automática até vc fazer todas pendências." → P29, P30 e P31 em sequência, um por sessão, sem esperar o teste do celular entre eles. O Heric testa tudo junto de manhã.

P29 (APK 39): feito, em "testar". Próximo: P30 (APK 40), depois P31 (só página).
Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.

## P30 em andamento (22/12/2026) — plano de execução
Conferido com pedidos reais sem conta (lição 9): o "next" do vídeo já traz tudo do canal (nome, fotos 48/88/176, id, inscritos, estado da inscrição) num pedido só. Casos que o pacote não previa: vídeo de vários canais (o dono vem numa lista "Collaborators"; vale o 1º), música (o botão de inscrição e o endereço da página têm ids diferentes; vale o do botão) e inscrever sem a conta reconhecida (o YouTube responde 200 sem inscrever; só `loggedOut: true` denuncia).
1. `voz/CanalTexto.java` (puro): lê o canal, a inscrição e as fichas de inscrever/cancelar; confirma a resposta; confere o endereço de `abrirCanal`; monta os JSON. Teste `tests/voz_java/TesteCanal.java` com JSON de exemplo real enxuto.
2. `voz/Canal.java`: pedidos (reusa `postar`/`avaliar` de `Comentarios`, sem copiar), guarda por vídeo, 1 nova tentativa, sem conta quando a conta falha. `voz-ci` ganha `canal ID` (prova contra o YouTube de verdade, sem conta).
3. `MainActivity`: ações `canal`, `inscrever`, `abrirCanal` (voltar = vídeo), `compartilhar`, `copiarTexto`; APK 40.
4. Branch `voz-p30` no Actions → `main` → MAPA, INDICE, pacote (formato exato das respostas) e HANDOFF limpo.
Diagnóstico provisório na página: dispensado (o P31 vem em seguida); cada resposta leva `detalhe`.
