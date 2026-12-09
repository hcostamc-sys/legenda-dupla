# Triagem de pedidos (log, lista ou pedido avulso do Heric)
Quando usar: o Heric manda alterações, correções ou ideias que ainda não são pacote. A triagem só planeja: não mexe em código.

## Passos
1. Ler `LICOES.md`, `MAPA.md` e o `INDICE.md` (pacotes ainda abertos podem absorver o item).
2. Normalizar: numerar cada item com o texto original do Heric; separar o que é pedido do que é pergunta; o que for ambíguo vira "Suposição" escrita (ou "aguardando decisão" se a escolha mudar muito o trabalho).
3. Conferir no código só o necessário para entender o item (grep do texto visível — lição 1). Item que reclama de pacote já entregue = falha: registrar a causa em `LICOES.md` se servir para outros pacotes.
4. Agrupar em pacotes:
   - juntar itens da mesma tela ou dos mesmos arquivos e da mesma faixa de dificuldade;
   - não misturar item simples com item difícil (o simples ficaria caro); exceção: ajuste mínimo no mesmo arquivo do difícil;
   - separar o que mexe no APK (`android/`) do que mexe só na página, quando der: APK exige build e instalação;
   - tamanho: até 4 pontos por pacote (1 ponto ≈ uma mudança pequena e testável); passou disso, dividir em partes A, B…, cada uma testável sozinha no celular;
   - ordem pelas dependências; o que pode quebrar outra coisa vem antes do que só enfeita.
5. Dar a cada pacote modelo e nível pela tabela abaixo.
6. Escrever o arquivo do pacote pelo modelo abaixo (o arquivo é o plano) e a linha no `INDICE.md`; acrescentar a "Lista normalizada" do log no fim do `INDICE.md`.
7. Commit "Triagem dd/mm: ..." e push na main. Mensagem ao Heric: lista de pacotes (título, modelo e nível) e as suposições/decisões pendentes.

## Modelo e nível por dificuldade
| Nível | Quando | Exemplos |
|---|---|---|
| Sonnet baixo | Só texto, cor, ícone ou tamanho, num lugar só | trocar um rótulo; mudar o tamanho de uma letra |
| Sonnet médio | Visual em mais de um lugar ou posição/organização de botões; sem lógica nova | P13 (quadros), P19 (linhas da nota) |
| Sonnet alto | Lógica pequena na página com teste, ou mudança simples no APK | P08 (tempo assistido), P20 (tela inicial) |
| Opus médio | Lógica nova de tamanho médio, só na página ou só no APK | P18 (janela de comentários) |
| Opus alto | Lógica nova com várias partes; página + APK juntos; rede, tempo, gestos ou IA | P07, P17, P21, P22, P23 |
| Opus extra alto | Causa desconhecida (investigar); correção que já falhou 2 vezes; medida/nota que precisa de validação (lição 5); mudança que atravessa o app | P03, P14 |

Regras: pedido "Falhou:" usa pelo menos o nível do pacote; na 2ª falha do mesmo ponto, sobe um nível. Na dúvida entre dois níveis, escolher o mais alto.

## Modelo do arquivo do pacote (= plano detalhado)
```
# Pnn — Título
Status: pendente
Modelo: <modelo> <nível>
Depende de: …

## Objetivo
## Itens do log (texto original do Heric, dd/mm/aaaa)
## Onde mexer (do MAPA)            arquivo → funções/ids
## O que fazer                      passos numerados, cada um com arquivo e função; o que fazer em erro e caso vazio
## Lições que se aplicam            nº da lição → o que fazer neste pacote por causa dela
## Suposições
## Critérios de aceitação           o que o Heric vê no celular
## Não mexer / regressões a vigiar
## Testes                           automáticos + roteiro manual
## Ao terminar                      Regra 9 do CLAUDE.md
```

## Antes de executar um pacote (plano de execução)
1. Reler o pacote e conferir no código se arquivos e símbolos citados ainda existem (pacotes anteriores podem ter mudado).
2. Escrever no `HANDOFF.md` o plano de execução: passos curtos com arquivo/função, riscos (lições e "Pontos sensíveis" do MAPA) e como cada critério será conferido. Commit.
3. Executar passo a passo, marcando no HANDOFF o que ficou pronto (regra 8).
4. No fim, conferir cada critério de aceitação e cada lição listada no pacote antes de dar "testar".
