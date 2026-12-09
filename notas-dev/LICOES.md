# Lições (falhas que não podem se repetir)
Uso: ler antes de cada pacote. Uma linha por lição: situação → regra (origem). Máximo 15 linhas.
Entra só causa que vale para outros pacotes; armadilha de um trecho do código vai para "Pontos sensíveis" do MAPA; gosto do Heric (ex.: mudar botão de lado) não é lição. Antes de acrescentar, tente fundir com uma linha que já existe; passou de 15, funda ou tire a menos útil.

1. Pedido sobre algo visível → achar com grep todos os lugares onde aquilo aparece e mudar todos; o Heric olha o que está na tela, não o arquivo citado. (P16: mudou a janela e não a linha dos Ajustes; "pareceu igual")
2. Mudança visual → print em 360 px antes e depois, comparar com o pedido palavra por palavra ("centralizado", "numa linha") e seguir os tamanhos do painel (texto 12–17 px); destaque grande e faixa colorida grossa = "estranho". (P19)
3. API do navegador no app (área de transferência, arquivos, permissões) → o WebView do Android pode recusar; prever o caminho pelo Android (`mandarAoApp`) antes de entregar. (P06: "Colar" falhava)
4. Erro de rede → não deduzir a causa de uma falha genérica: "sem internet" só com `navigator.onLine === false`; falha passageira, demora ou 5xx = tentar de novo 1 vez. (P06)
5. Nota, limite ou medida inventada → validar com casos reais ou gabarito externo antes de entregar, nunca com metas escolhidas pelo próprio Claude. (P09/P10: documentário bom levou 3/10; P14)
6. Renomear ou mudar o formato de variável/estado → grep de todos os usos; `node --check` só vê sintaxe, não nome errado. (P07)
