# HANDOFF
Pacote: P03 — status: em andamento (esperando o teste do Heric no celular)

## Feito (com hash do commit)
- P02 marcado como concluído.
- P03: correção provisória + log temporário na tela (ver commit "P03 (fase 1): ..." na main).
  - Causa mais provável (hipótese 1 do pacote, achada lendo o código): em `conferirRede` o `travadoDesde` só zerava quando o vídeo andava em `st === 1`. Passando falas rápido, o player fica em carregamento (st 3) de salto em salto, o tempo parado somava vários saltos e passava de `REDE_AVISO_MS` (2,5 s) com o Wi-Fi bom.
  - Correção: o tempo parado recomeça a cada salto novo (`S.saltoEm > r.travadoDesde`) e, se a parada começou até 1,5 s depois de um salto (`r.aposSalto`), o aviso só aparece após 5 s (`REDE_AVISO_SALTO_MS`). Sem internet o aviso continua vindo do `ldRede` na hora.

## Falta
- Heric testar (roteiro na mensagem do P03). Se o ícone não aparecer mais e o aviso real funcionar: remover o log temporário (procure "LOG TEMPORÁRIO DO P03" em `js/app.js`, `index.html`, `css/app.css` e as chamadas `registrarRede(`), trocar `CACHE`, status "testar" no P03 e no INDICE (rule 9), tirar a linha do log do MAPA.
- Se o ícone ainda aparecer: ler o log colado pelo Heric (linha "aviso: MOSTRADO ..." diz o motivo) e corrigir a causa (hipóteses 2 e 3 do pacote).

## Arquivos tocados
- `js/app.js` (seção "internet fraca ou sem internet" e `ligarEventos`), `index.html` (botão `#btn-log-rede` e painel `#log-rede` no início de `#tela-assistir`), `css/app.css` (estilos do log, antes do `@media` da animação do aviso), `sw.js` (ld-v36).

## Descobertas e decisões tomadas
- `VERSAO_APK` em MainActivity está em 24 enquanto versionCode está em 25 (o v25 não precisou de função nova avisada à página).
- P03: não foi preciso mexer no Android; sem APK novo.

## Próximo passo exato
- Heric manda o resultado do teste (e o log, se o ícone aparecer). Conversa nova: "Próximo pacote" continua daqui.
