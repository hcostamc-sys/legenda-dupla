# HANDOFF
Pacote: P04 — status: em andamento (código feito; falta testar no navegador e fechar)

## Feito (com hash do commit)
- P03 concluído (teste do Heric passou em 29/11/2026) e log provisório removido (commit "P03: tira o log provisório ...").

## Falta
- P04: e2e com o player falso, conferir o anel na tela, regra 9 (MAPA, status, INDICE, push na main).
- Código do P04 já no commit "P04 (etapa 1)": `pedirInicio`, `atualizarCarregandoVideo`, `REDE_ABERTURA_MS`, `#video-carregando`.

## Arquivos tocados
- `js/app.js` (rede, `abrirVideo` catch, `iniciarSozinho`, `tocarPrimeiraVez`, `mostrarAvisoToque`, `aoMudarEstado`, `recarregarPlayer`, `recuperarRede`, `voltouAoApp`), `index.html` (`#video-carregando`), `css/app.css`, `sw.js` (ld-v38).

## Descobertas e decisões tomadas
- `VERSAO_APK` em MainActivity está em 24 enquanto versionCode está em 25.

## Próximo passo exato
- Ler `js/player.js` (`carregar`, `_ler`, `revelar`) e em `js/app.js` `abrirVideo`, `mostrarPreparandoVideo`, `aoMudarEstado`, `conferirRede`.
