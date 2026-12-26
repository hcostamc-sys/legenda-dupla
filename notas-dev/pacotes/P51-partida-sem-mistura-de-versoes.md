# P51 — Atualização inteira ou nenhuma, e nunca mais a tela antiga
Status: testar (26/12/2026; página `ld-v88`)
Modelo: Opus alto
Depende de: nada (feito depois do P52, na mesma entrega)

## Objetivo
Uma versão nova da página só entra quando todos os arquivos dela chegaram. Se o código não ligar, o app se recupera sozinho e nunca mostra a tela antiga (colar link e escolher arquivos).

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "Ao apertar em "Meus vídeos" tá aparecendo isso. Algo da primeira versão do app, o que houve?"

## O que foi achado
- O print é o `index.html` sem o código: `app.js` não ligou, e o CSS só esconde a tela antiga quando ele põe a classe `app-novo`.
- Reproduzido com `traducao.js` do P50 e `comentarios.js` do P49: "does not provide an export named 'SEM_ESPACO'". No celular dele é a causa provável, não provada.
- O GitHub Pages atende por servidores com cópias próprias de cada arquivo (até 10 min), e o `sw.js` buscava cada arquivo na rede a cada abertura: nada garantia que fossem da mesma versão.

## Onde mexer (do MAPA)
- `sw.js` → instalação e resposta; `index.html` → código de partida e tela de recuperação; `css/app.css` → esconder a tela antiga antes da partida; `js/app.js` → `iniciar`, registro do `sw.js`, `ldAbrirDoYoutube`; novo `notas-dev/versao.mjs` (gera a lista de arquivos com a soma de cada um) e testes.

## O que fazer
1. `notas-dev/versao.mjs`: escreve em `sw.js` a soma (SHA-256) de cada arquivo do site e sobe o número do `CACHE`. A soma ignora CR antes de LF (o Windows grava CRLF; o GitHub entrega LF).
2. `sw.js`: instala baixando tudo, confere cada soma e só então guarda. Um arquivo de outra versão = a instalação falha inteira e a versão antiga continua. Com a versão guardada, responde por ela (abre sem depender da rede).
3. `js/app.js`: a versão nova espera pronta e só entra com o app parado (sem vídeo aberto, sem janela aberta), recarregando a página uma vez. Instalação que falhou: tenta de novo em alguns minutos.
4. `index.html`: código de partida pequeno, sem módulos. Se `app.js` não ligar: recarrega (1 s), depois limpa só o cache do site e recarrega (4 s e 10 s); por fim mostra o aviso com "Tentar agora", e tenta sozinho a cada minuto. Nunca toca nos vídeos, nos ajustes nem nos pacotes baixados.
5. Vídeo tocado no YouTube enquanto a página não ligou: fica guardado e abre assim que ela ligar.

## Lições que se aplicam
- 3 → a troca não pode perder o toque vindo do app nativo. 4 → sem internet não é "versão pela metade". 7 → o botão do aviso funciona sem o `app.js`. 8 → a tela antiga some, mas nada do que o site (fora do app) usa.

## Suposições
- No site, fora do app Android, a tela de colar link continua: ela é a função dele.
- Depois de uma atualização, a primeira abertura pode mostrar a versão anterior por alguns segundos, até a nova terminar de chegar.

## Critérios de aceitação
- [ ] Arquivos de duas versões misturados: o app abre na versão anterior inteira ou se recupera sozinho; a tela antiga não aparece.
- [ ] Atualização normal: fechar e abrir o app basta.
- [ ] Vídeo aberto não é interrompido pela atualização.
- [ ] Sem internet, o app abre.
- [ ] Vídeos, ajustes, chaves e pacotes baixados continuam lá.

## Não mexer / regressões a vigiar
- `.wasm`, `__ld_modelo` e `__ld_voz` continuam fora do cache do site; o "i" do app lê a versão pelo nome do cache (`ld-vNN`).

## Testes
- `node --test` (novo `versao.test.mjs`: as somas do `sw.js` batem com os arquivos); novo `tests/atualizacao_test.py` com o site em duas versões. Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).

## Resultado (26/12/2026)
- `versao.test.mjs` (3) e `tests/atualizacao_test.py` (5 casos: mistura, troca, com vídeo, sem internet, vindo do `sw.js` antigo) passaram; a suíte de tela inteira também.
- Os testes acharam dois defeitos antes da entrega: depois de fechar um vídeo a troca nunca acontecia (link esquecido no campo escondido), e versão nova na mesma sessão da primeira instalação não recarregava.
- A passagem para esta versão ainda é feita pelo `sw.js` antigo: a proteção vale da próxima em diante. O código de partida novo já ajuda nesta.
