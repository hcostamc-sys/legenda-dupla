# HANDOFF
P26 (curtir, não curtir e responder na janela de comentários) em andamento — 21/12/2026. P25 concluído (o pedido "Próximo pacote" confirmou).

## Plano de execução do P26
1. `js/comentarios.js` (puro) + `tests/comentarios.test.mjs`: `proximaCurtida(atual, lado)` → {tipo, depois} (curtir ↔ tirarCurtida, naoCurtir ↔ tirarNaoCurtir; curtir com "não curti" vira curti); `textoCurtidas(curtidas, curtidasTexto, original, atual)` (+1/−1 pelo estado; "1,2 mil" fica igual; 0 = sem número); `textoInicialResposta(autor)` ("@autor "); `podeEnviarComentario(texto, prefixo)` (vazio, só espaços, só o "@autor " ou mais de `LIMITE_COMENTARIO` = 10 000 → não); `textoErroAcao(estado, online, talvez)` (semConta, semFicha, recusado, sem internet só com `navigator.onLine === false`, demora "pode ter sido publicado").
2. `index.html`: rodapé `#comentarios-rodape` = faixa `#comentarios-respondendo` + linha com a foto da conta `#comentarios-eu`, botão `#comentarios-escrever` (era link para youtube.com) e o campo `#comentarios-campo` (textarea `#comentarios-texto` + botão `#comentarios-enviar` com círculo de espera); camada `#comentarios-escuro` sobre a lista.
3. `js/app.js` (seção comentários):
   - tirar o bloco do diagnóstico do P25 (`#comentarios-diag`, `curtirDiag`, `pintarPolegaresDiag`, `COM.diag`, `contarDiagComentarios`) e o `href` do rodapé;
   - `COM.conta` (da 1ª página: `conta`, `podeComentar`) e `COM.eu` (de `ldComentariosConta`: logado, nome, arroba, foto); `COM.minhas` (estado mostrado por id), `COM.curtindo` (ações em curso por id), `COM.envio` (envio em curso);
   - polegares e balão viram `button`; curtir/não curtir mudam na hora (ícone cheio azul `#3ea6ff`, número +1) e mandam `comentarioCurtir`; erro → volta ao estado do app (`minhaCurtida` da resposta) + aviso; todos os `li` com o mesmo id (as duas abas) mudam juntos;
   - balão → campo com "Respondendo para @autor" e "@autor " escrito, cursor no fim; resposta de resposta = pai é o comentário raiz, "@" de quem foi respondido; rodapé → campo sem a faixa (comentário novo);
   - enviar: botão desliga + círculo; ok → fecha o campo, resposta no fim da conversa do pai (abre a conversa; se ainda não carregada, carrega e a resposta nova fica no fim) ou comentário novo no topo da aba aberta; erro → texto fica + aviso; 45 s sem resposta → libera com aviso;
   - sem conta conhecida → aviso para entrar pelo botão Entrar, nada abre fora; APK < 36 → botões apagados + "Atualize o app para curtir e responder";
   - voltar do celular / Esc / tocar na lista escurecida / tocar fora da folha: fecha primeiro o campo ("Descartar?" se houver texto além do "@autor "), depois a busca, depois a janela; aviso (toast) acima do rodapé com a janela aberta.
4. `css/app.css`: botões das ações (área de toque, apagados, curtido cheio azul), rodapé com foto, campo que cresce até 5 linhas, faixa, botão enviar, camada escura.
5. `sw.js`: `CACHE` ld-v60 → ld-v61.
6. Prints em 360 px (Playwright, ponte `LDNativo` simulada): curtido, campo de resposta com a faixa, teclado (altura menor), resposta na conversa, comentário novo; comparar com o 3º print do Heric. Conferir critérios e lições 1, 2, 3, 4, 6, 7.
7. Regra 9: commit "P26: …", MAPA, pacote e INDICE em "testar", HANDOFF limpo, push.

## Feito até agora
- Etapa 1 (comentarios.js + testes) feita e com commit.
- Etapa 2 (app.js, index.html, app.css, sw.js ld-v61) feita e com commit. Falta: prints em 360 px e conferência; MAPA, INDICE, pacote.
