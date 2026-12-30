# NADS para Windows

O nads numa janela própria, com a notificação do WhatsApp desenhada por nós. A tela é o site: publicar o nads já atualiza o
aplicativo. Só precisa de versão nova quando muda algo desta pasta, e desde a 0.4.0 ela chega sozinha a quem já instalou
(`atualizar.js`): procura a cada 4 horas, baixa e instala ao Sair, ou com a janela escondida há meia hora; o botão **Atualizar** no cabeçalho do nads faz na hora (desde a 0.4.2).

**Downloads** (`baixar.js`, a lista em `baixados.*`, desde a 0.5.0): a lista abre no canto ao baixar, por Ctrl+J, pelo ícone perto do
relógio e pelo botão no cabeçalho do nads (`BotaoDosDownloads.tsx`, no site). Salva sempre na pasta escolhida ou pergunta a cada vez; o
arquivo desce em `baixando/` no perfil e só vai para o lugar inteiro. A lista e as preferências ficam em `baixados.json`, no perfil.

**Arquivo aberto** (`previa.js`, a moldura em `previa.html`, desde a 0.5.0): o que o site abre com `window.open` (o Drive, as guias, os
boletos, o papel de imprimir) aparece por cima do nads, na mesma janela. O que o Chromium não mostra (Word, .zip) vira download.

## Sair uma versão nova

1. Suba o `version` do `package.json` e rode `npm run testar`.
2. `npm run montar` gera `dist/Instalar-NADS.exe` e `dist/latest.yml` (a versão e a conferência do arquivo).
3. Mande os dois para a versão `nads-windows` do repositório `nads-instalador` (público, só com o instalador), o instalador primeiro. Os nomes são fixos: é dali que o botão
   **Baixar o aplicativo** (o menu da foto, no nads) e a atualização sozinha pegam:

   ```
   gh release upload nads-windows dist/Instalar-NADS.exe --clobber --repo nilmaadvancedsystems/nads-instalador
   gh release upload nads-windows dist/latest.yml --clobber --repo nilmaadvancedsystems/nads-instalador
   ```

O `nads-instalador` é público: não ponha nada secreto no instalador. Até a 0.4.2, o programa procurava a versão nova no
repositório do código: a 0.4.3 tem de ir também para lá, e todos têm de recebê-la, antes de ele virar privado.
