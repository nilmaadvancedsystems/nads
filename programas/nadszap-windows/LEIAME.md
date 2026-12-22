# NADS para Windows

O nads numa janela própria, com a notificação do WhatsApp desenhada por nós. A tela é o site: publicar o nads já atualiza o
aplicativo. Só precisa de instalador novo quando muda algo desta pasta.

## Sair uma versão nova

1. Suba o `version` do `package.json` e rode `npm run testar`.
2. `npm run montar` gera `dist/Instalar-NADS-<versão>.exe`.
3. Troque o arquivo que o botão **Baixar o aplicativo** (o menu da foto, no nads) entrega. O nome tem de ser sempre
   `Instalar-NADS.exe`, na versão `nads-windows` do GitHub, porque o endereço é fixo (`casca/baixarAplicativo.ts`):

   ```
   gh release upload nads-windows Instalar-NADS.exe --clobber --repo nilmaadvancedsystems/nads
   ```

O repositório é público: não ponha nada secreto no instalador.
