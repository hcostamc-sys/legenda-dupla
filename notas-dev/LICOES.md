# Lições (falhas que não podem se repetir)
Uso: ler antes de cada pacote e de cada triagem de log. Uma linha por lição: situação → regra (origem). Máximo 15 lições.
Fontes: pedido "Falhou:" e item de log que reclama de pacote já entregue. Entra só causa que vale para outros pacotes; armadilha de um trecho do código vai para "Pontos sensíveis" do MAPA; gosto do Heric (ex.: mudar botão de lado) não é lição. Antes de acrescentar, tente fundir com uma linha que já existe; passou de 15, funda ou tire a menos útil.

1. Pedido sobre algo visível → achar com grep todos os lugares onde aquilo aparece e mudar todos; o Heric olha o que está na tela, não o arquivo citado. (P16: mudou a janela e não a linha dos Ajustes; "pareceu igual")
2. Mudança visual → print em 360 px antes e depois, comparar com o pedido palavra por palavra ("centralizado", "numa linha") e seguir os tamanhos e o estilo do painel; nada de destaque exagerado; número com partes em tamanhos ou cores diferentes e números que não se alinham entre linhas parecem erro; com print de referência, comparar também os detalhes ampliados (encontro de linhas, curvas, pontas). (P19: "grande e estranho", não centralizado; depois "8/10" desalinhado; P22: pedaço reto saindo da curva das respostas)
3. API do navegador no app (área de transferência, arquivos, permissões) → o WebView do Android pode recusar; prever o caminho pelo Android (`mandarAoApp`) antes de entregar. (P06: "Colar" falhava)
4. Erro de rede → não deduzir a causa de uma falha genérica: "sem internet" só com `navigator.onLine === false`; falha passageira, demora ou 5xx = tentar de novo 1 vez. (P06)
5. Nota, limite ou medida inventada → validar com casos reais ou gabarito externo antes de entregar, nunca com metas escolhidas pelo próprio Claude. (P09/P10: documentário bom levou 3/10; triagem de 07/12)
6. Renomear ou mudar o formato de variável/estado → grep de todos os usos; `node --check` só vê sintaxe, não nome errado. (P07)
7. Botão desenhado sem função → o Heric toca e acha que quebrou: não desenhar botão que não faz nada; se a função ficar para depois, deixar o botão apagado e mostrar um aviso ao tocar. (P22: curtir e responder "não funcionam")
