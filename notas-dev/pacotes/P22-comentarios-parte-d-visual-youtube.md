# P22 — Comentários — parte D, tela no estilo do YouTube com abas e lupa
Status: pendente
Modelo sugerido: Opus
Depende de: P21, P18

## Objetivo
Refazer a janela de comentários com a aparência da do YouTube no celular: cabeçalho "Comentários" + número, abas "Principais" e "Mais recentes" (pílulas) e o botão de lupa, tudo alinhado; cada comentário com foto redonda, "@autor · há 2 dias", texto, curtir/número, "N respostas" em azul que abre a conversa recuada.

## Itens do log (texto original do Heric, 09/12/2026)
- 4: "Seção comentários tem que ser idêntico ao estilo de comentários do YouTube oficial, exatamente igual com abas 'Principais', 'Mais recentes', e um botão de lupa para pesquisar e localizar comentários, os 3 devem estar em posições organizadas e visualmente perfeito."

## Onde mexer (do MAPA)
- `index.html` — `#tela-comentarios` (`#comentarios-rolagem`, `#comentarios-lista`, `#comentarios-escrever`).
- `css/app.css` — `.caixa-comentarios`, `.comentario*` (fim do arquivo).
- `js/app.js` — seção comentários (P18): `COM`, `iniciarComentarios`, `window.ldComentarios`, `elementoComentario`, `pedirRespostas`/`receberRespostas`, `conferirFimComentarios`, `abrirComentarios`, `fecharComentarios`.
- `js/comentarios.js` — partes puras (ex.: estado separado por aba).
- `sw.js` — `CACHE`.

## O que fazer
1. Folha que sobe de baixo (como no YouTube), com alça, título "Comentários" + número em cinza, botão fechar (X) à direita.
2. Linha abaixo: pílulas "Principais" (selecionada: fundo branco, texto preto) e "Mais recentes"; lupa no fim da linha, à direita. Trocar de aba recarrega com `ordem` (P21) e guarda a lista de cada aba enquanto a janela está aberta.
3. Comentário: foto do autor (redonda, 24–40 px; se o P17 não manda foto, círculo com a inicial), "@autor · data", texto (com "Ler mais" se passar de 4 linhas), linha de ações (polegar + número, "N respostas" em azul); respostas recuadas sob o pai. Fixado e coração do criador como no YouTube.
4. Tema escuro do app (cores do YouTube escuro: fundo #0f0f0f/#212121, texto #f1f1f1, cinza #aaa, azul #3ea6ff).
5. "Escrever no YouTube" continua (link do P18), no rodapé fixo, como campo falso "Adicione um comentário…" que abre o YouTube.
6. Lupa: neste pacote só abre a barra de busca (campo + voltar); a busca em si é o P23.
7. Trocar `CACHE`.

Observação: "igual ao YouTube" = mesmo arranjo, tamanhos e cores; sem usar logotipo nem marca do YouTube.

## Critérios de aceitação
- [ ] Abas e lupa na mesma linha, alinhadas, nada cortado em 360 px.
- [ ] "Mais recentes" mostra os mais novos primeiro; voltar a "Principais" não recarrega do zero.
- [ ] Respostas abrem recuadas sob o comentário; rolar até o fim carrega mais em cada aba.

## Não mexer / regressões a vigiar
- Balão com o número na barra (`#btn-comentarios`), pausa ao abrir e volta ao fechar; gestos e `tique` com a janela aberta.

## Testes
- Automático: `node --test` (`tests/comentarios.test.mjs`); `--check` dos JS mexidos.
- Manual: abrir vídeo com muitos comentários → balão → visual → trocar abas → rolar → abrir respostas → lupa abre o campo.

## Ao terminar
Regra 9 do CLAUDE.md.
