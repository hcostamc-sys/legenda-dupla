# HANDOFF
P05 em "testar" (esperando o teste do Heric no celular, APK v26).

## Pendência quando o teste do P05 passar (fazer antes do próximo pacote)
- Remover o diagnóstico provisório do download do modelo: `#voz-modelo-diag` e `#voz-copiar-modelo` (index.html), o bloco "P05, provisório" e o clique de `#voz-copiar-modelo` em `js/voz.js`. Pode deixar o `diag` no Java (não aparece sem a página) ou removê-lo junto com `textoDiag` no próximo APK. Trocar `CACHE` em sw.js.

## Descobertas e decisões tomadas
- A rede do ambiente do Claude não alcança huggingface.co (proxy recusa): o download só pode ser medido no celular.
- Se o diagnóstico mostrar "1 conexão (servidor recusou pedaços…)", o servidor não aceitou Range: aí o próximo passo é investigar o domínio final mostrado.
