# HANDOFF
P06 em andamento.
- Feito (etapa 1): `js/traducao.js` (MODELO_GEMINI = gemini-3.1-flash-lite, endpoint /v1beta/interactions, `pedirGemini`, `testarChaveGemini`, `lerErroGemini`, `textoDaInteracao`, `limparChave`), `js/armazenamento.js` (`carregarChaveIA`/`salvarChaveIA`/`apagarChaveIA`, localStorage `ld.chaveGemini`), `tests/gemini.test.mjs`.
- Falta: index.html (cartões em #tela-idioma e Ajustes, janelas #tela-chave-ia e #tela-tutorial-ia), css, app.js (seção "Tradutor com IA"), ldVoltar, CACHE, MAPA, INDICE.
## Descobertas (docs ai.google.dev, 29/11/2026)
- Chaves novas (desde 28/05/2026) são "auth keys"; o prefixo não é documentado: não exigir "AIza".
- Chave inválida = HTTP 401; bloqueada = 403; cota = 429. generateContent virou "legacy"; usar /v1beta/interactions (texto em steps[].content[].text).
- Endereço da chave: https://aistudio.google.com/apikey; botão "Create API key"; quem é novo ganha projeto e chave sozinho ao aceitar os termos.
- Cota grátis: o Google usa o conteúdo para melhorar produtos; cota diária renova à meia-noite do Pacífico.
