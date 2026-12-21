# P24 — Comentários: linha das respostas sem o pedaço reto na curva
Status: concluído
Modelo: Opus alto (correção de pacote entregue: pelo menos o nível do P22)
Depende de: nada (corrige o P22)

## Objetivo
A linha que desce do comentário e dobra em curva até cada resposta (e até "Ocultar respostas") fica igual à do app oficial: na última curva a linha termina dentro da curva, sem um pedaço reto passando do ponto onde ela começa a dobrar.

## Itens do log (texto original do Heric, 09/12/2026)
- 1: "A linha que liga os comentários e respostas não está 100% correta, um pedaço pequeno segue reto na curva."
- Referência: prints do app oficial mandados na mesma mensagem (comentário de @joaocapiel com a resposta de @maestrosdaia: a linha desce do círculo e termina na curva da última resposta).

## Onde mexer (do MAPA)
- `css/app.css` — fim do arquivo: `.comentario.com-respostas > .comentario-corpo::before` (linha que desce), `.comentario-respostas > .comentario::before` e `.comentario-ver-respostas::before` (curvas).
- `js/app.js` — só se precisar de uma classe para marcar a última peça (`elementoComentario`, `receberRespostas`, `textoBotaoRespostas`).
- `sw.js` — `CACHE`.

## Causa achada na triagem
A linha que desce (`::before` do corpo) vai reta até `bottom: 18px`, que é exatamente o ponto onde a curva do último item ("N respostas"/"Ocultar respostas") vira horizontal. A curva tem `border-bottom-left-radius: 12px`, então começa a dobrar 12 px antes; nesses 12 px a linha reta continua por fora da curva e aparece como um "pedaço reto" com canto vivo. Nas curvas do meio (respostas que têm outra coisa abaixo) a linha passar reto é o desenho certo (forma de "├").

## O que fazer
1. Fazer a linha que desce parar onde começa a última curva (no topo da curva do último item), e não no fim dela; a curva desenha o resto. Medir pelo print, não só pela conta: `bottom` = 18 px + raio (12 px) é o ponto de partida.
2. Conferir os três casos: fechado ("N respostas" com a curva até o botão), aberto com "outras respostas" no fim, aberto com "Ocultar respostas" no fim. Em todos, a última curva sai limpa da linha, sem canto vivo e sem fresta.
3. Conferir que a linha e a curva estão na mesma coluna (mesmo x) e com a mesma cor e espessura; nada de duas linhas paralelas.
4. Trocar `CACHE`.

## Lições que se aplicam
- 2 → print em 360 px (com `?mock=1` e `window.__ld.comentarios`) dos três casos, ampliado na junção da linha com a curva, lado a lado com o print oficial do Heric.
- 7 → não mexer nos botões aqui; curtir e responder são os P25/P26.

## Suposições
- Respostas no meio da lista continuam ligadas por "├" (linha segue reta e a curva sai dela), como no app oficial quando há várias respostas.

## Critérios de aceitação
- [x] Ampliando a tela no celular, a última curva não tem pedaço reto passando dela, nos três casos.
- [x] A linha começa logo abaixo do círculo do autor e não tem frestas.

## Não mexer / regressões a vigiar
- Recuo e tamanho das respostas; "Ler mais"; abas e lupa; rolagem.

## Testes
- Automático: `node --test`; `node --input-type=module --check < js/app.js` se mexer.
- Manual: vídeo com comentário com 1 resposta → abrir → olhar a curva; comentário com muitas respostas → "outras respostas" → até "Ocultar respostas" → olhar a última curva; fechar e abrir de novo.

## Ao terminar
Regra 9 do CLAUDE.md.
