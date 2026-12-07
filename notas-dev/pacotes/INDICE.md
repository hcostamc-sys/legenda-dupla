# Pacotes
| Pnn | Título | Itens do log | Tamanho (pontos) | Modelo | Depende de | Status |
|---|---|---|---|---|---|---|
| P01 | Ajustes rápidos: folga, texto da sincronia e bloco de voz | 1, 3, 2a, 10 (log 9) | 4 | Sonnet | nada | concluído |
| P02 | Botão de tela cheia no vídeo e retomada sem pulo da barra | 9 (log 8), 12 (log 11) | 4 | Opus | P01 | concluído |
| P03 | Falso "tentando reconectar" ao passar falas rápido | 5 (2º item 4 do log) | 4 | Opus | P02 | concluído |
| P04 | Ícone de carregando e aviso de rede desde a abertura | 7 (log 6) | 4 | Opus | P03 | concluído |
| P05 | Download lento do modelo de tratamento do áudio (APK) | 2b | 4 | Opus | P01 | concluído |
| P06 | Chave do Tradutor com IA: campo, tutorial e estado (parte A) | 4a + pedido de 28/11 | 4 | Sonnet | P01 | testar |
| P11 | Tradutor da palavra com IA: sentidos em ordem com exemplo (parte B) | 4a | 4 | Opus | P06 | testar |
| P07 | Várias palavras juntas e segurar a legenda 1,5 s | 4b, 6 (log 5) | 4 | Opus | P11 | testar |
| P08 | "Tempo assistido" em Meus vídeos | 8 (log 7) | 4 | Sonnet | P02 | testar |
| P09 | Análise da qualidade do áudio — parte A, app (APK) | 11a (log 10) | 4 | Opus | P05 | testar |
| P10 | Nota do áudio e "Aprimorar o áudio" na janela de idiomas — parte B | 11b (log 10) | 4 | Opus | P09, P06 | testar |
| P12 | Tela cheia à direita e botões de baixo sem o loop da fala | 3, 4a (log 07/12) | 3 | Sonnet | nada | pendente |
| P13 | Menu de configurações em quadros arredondados | 5 (log 07/12) | 2 | Sonnet | P12 | pendente |
| P14 | Áudio: bancada de validação da nota e da correção | 1 (log 07/12) | 4 | Opus | decisão do Heric | aguardando decisão |
| P15 | Áudio: aplicar o resultado da bancada (ou remover) | 1 (log 07/12) | 4 | Opus | P14 | aguardando decisão |
| P16 | Aparência de "Tratamento do áudio" na janela de idiomas | 2 (log 07/12) | 2 | Sonnet | P15, P13 | aguardando decisão |
| P17 | Comentários do vídeo — parte A, app (APK) | 4b (log 07/12) | 4 | Opus | nada | pendente |
| P18 | Comentários do vídeo — parte B, botão com número e janela | 4b (log 07/12) | 4 | Sonnet | P17, P12 | pendente |

## Lista normalizada (log de 28/11/2026)
1. Folga: opções 0,18 / 0,3 / 0,45, padrão 0,3 → P01
2. a) renomear o recurso "Modelo de separação de voz" (decisão: só renomear) → P01 (página) e P05 (textos nativos); b) download lento → P05
3. "Legenda estudada:" → "Legenda:" → P01
4. a) todos os sentidos em ordem + 1 exemplo cada (decisão: Gemini com chave grátis de cada usuário; sem chave, "Indisponível") → P06 (chave, tutorial, estado) e P11 (sentidos no cartão); b) várias palavras juntas (decisão: tocar a 1ª e a última, sem limite) → P07
5. Falso "tentando reconectar" ao passar falas rápido (2º item 4 do log) → P03
6. Segurar a legenda 1,5 s volta ao início da fala, sem loop (log 5) → P07
7. Carregando e aviso de rede desde a abertura (log 6) → P04
8. Tempo assistido (log 7) → P08
9. Botão de tela cheia no canto inferior esquerdo do vídeo (log 8) → P02
10. Reorganizar e renomear o bloco "Voz mais clara" (log 9) → P01
11. Análise prévia da qualidade (era pergunta; decisão: criar se não existir) → a) P09; b) P10
12. Barra de progresso vai ao fim e volta ao retomar (log 11) → P02

## Pedidos posteriores
- 28/11/2026: campo da chave da IA na janela de idiomas e nos Ajustes, organizado e coerente, com tutorial didático; chave salva; sem chave = "Indisponível" → P06.

Observação: a ordem de execução é a ordem das linhas desta tabela (o P11 vem logo depois do P06).

## Lista normalizada (log de 07/12/2026)
1. Desconfiança da nota e da correção do áudio; nível profissional ou remover → P14 (bancada com gabarito e DNSMOS, sem mexer no app) e P15 (aplicar ou remover). Conferido na triagem: a régua 3 mudou só limites e pesos; as notas-alvo eram do próprio Claude. Aguardando a escolha do Heric (validar antes ou remover).
2. Aparência e organização do "Tratamento do áudio" na janela de idiomas → P16 (depois do P15, porque os itens podem mudar ou sair).
3. Tela cheia no canto inferior direito (o P02 tinha posto à esquerda a pedido) → P12.
4. a) tirar o botão de loop da fala e encostar A–B, tradução e lista à esquerda → P12; b) botão de comentários com o número, lista de todos e, se der, escrever → P17 (app) e P18 (tela). Suposição: escrever = abrir o vídeo no YouTube do app, onde já há login.
5. Ajustes em quadros com cantos arredondados → P13.
