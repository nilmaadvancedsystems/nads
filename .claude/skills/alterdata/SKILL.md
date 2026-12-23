---
name: alterdata
description: As rotinas do Alterdata (Contábil, DP, Fiscal, WPHD) que o Vitor ensinou ao robô do PC dele — consultar e exportar o razão de uma conta, alterar lançamento em lote, abrir/alterar/inserir lançamento, conciliação manual (F7), TRCT do DP, conferir rescisões de ponta a ponta, corrigir depreciação. Usar sempre que o Vitor pedir algo no Alterdata, ensinar uma rotina nova, ou falar de balancete, razão, conta a pagar que tem de zerar, rescisão, conciliação, lote.
---

# Alterdata pelo robô do PC

O Vitor ensina o fechamento contábil no Alterdata e o **robô do PC dele** executa; ele só confere. Tudo o que ele ensina sem dizer o sistema é do **Alterdata** (Contábil, DP, Fiscal e o WPHD, que abre os programas). Quando for do SCI, ele avisa e o nome leva "SCI".

**Robôs da mesma tela andam juntos:** o que se aprende numa tela vale para todas as rotinas que usam aquela tela. Os passos de uma tela ficam num roteiro só, e a Consulta de Movimentos inteira está em `alterdata_razao_conta.py`. Ao corrigir, procure quem mais usa a tela, corrija tudo e publique na hora.

**Como ele quer:** em tempo real, numa passada, sem vai-e-volta, sem repetir erro, sem fechar e abrir a tela à toa. Publicar código e regra do robô direto, sem pedir licença. Ler o roteiro quando algo falhar e corrigir a causa. Ver `rotinas.md` (o catálogo e como pedir cada uma) e `regras-contabeis.md` (o que ele decidiu sobre cada caso).

## Como mandar o robô fazer

Os pedidos vão para `pedidosAlterdata` (banco do Entregas) com `status: 'pendentePc'`. O robô do PC ouve na hora (onSnapshot) e roda um por vez.

Pelo navegador (dev server em localhost:5173, logado como o Vitor), os atalhos são:

```js
const fs = await import('/src/aplicativos/tarefas/dados/ouvirSemDadoVelho.firestore.ts');
const au = await import('/node_modules/.vite/deps/firebase_auth.js?v=f022ab94');
const dd = await import('/src/aplicativos/tarefas/dados/driveDasFerramentas.firestore.ts?t=1796243906655');
const cx = await import('/src/aplicativos/tarefas/dados/conexaoEntregas.firestore.ts');
const app = dd.appDoEntregas(); const db = cx.abrirBancoDoEntregas(app); const u = au.getAuth(app).currentUser;
window.__nads = { fs, db, u };
window.__pedir = async d => (await fs.addDoc(fs.collection(db, 'pedidosAlterdata'), { status: 'pendentePc', criadoEm: new Date().toISOString(), criadoPor: (u.displayName || 'Vitor').slice(0, 120), criadoPorUid: u.uid, ...d })).id;
window.__ver = async id => ({ id, ...((await fs.getDoc(fs.doc(db, 'pedidosAlterdata', id))).data() || {}) });
window.__baixar = async (id, rel, n) => { let b = ''; for (let i = 0; i < n; i++) b += (await fs.getDoc(fs.doc(db, 'pedidosAlterdata', id, 'partes', rel + '-' + String(i).padStart(3, '0')))).data().dados; return Uint8Array.from(atob(b), c => c.charCodeAt(0)); };
window.__esperar = (id, ms = 38000) => new Promise(res => { let fim; const t = setTimeout(() => { fim && fim(); res({ id, status: 'ainda rodando' }); }, ms); fim = fs.onSnapshot(fs.doc(db, 'pedidosAlterdata', id), d => { const v = d.data() || {}; if (['pronto', 'erro', 'cancelado'].includes(v.status)) { clearTimeout(t); fim && fim(); res({ id, ...v }); } }); });
```

- **Esperar:** com `__esperar(id)`, nunca com sleep fixo. O javascript_tool corta em 45 s, então cada chamada espera no máximo 38–40 s; se não terminou, chame de novo.
- **Arquivos:** os que o robô devolve ficam em `partes/<rel>-nnn`, em base64. O razão fica em `fiscal`, o TRCT em `rescisao`, a foto e a árvore do olhar em `foto` e `arvore`. Para ler, use `__baixar` e o xlsx em `/node_modules/.vite/deps/xlsx.js?v=f022ab94`.
- **Atalhos perdidos:** se a página recarregar, os atalhos somem; rode o bloco acima de novo.
- **Ver a tela:** o pedido `{ tipo: 'olhar' }` devolve a foto da tela e a árvore das janelas. A árvore mostra o "Não está respondendo" (janela Ghost) e as confirmações escondidas.
- **Cancelar:** `fs.updateDoc(doc, { status: 'cancelado' })` para o roteiro na hora.

- **Revezar os programas** (Vitor, 16/12/2026: "revezar os apps do Contábil, Fiscal e DP, dependendo da demanda"; "não precisa minimizar, só clicar um e outro na barra de tarefas"): o roteiro que só está esperando o sistema (a consulta grande, o Excel sendo gravado, a exportação do Fiscal) solta a tela (`robo/alterdata_vez.py`) e a fila começa um pedido de outro programa; para terminar, ele pede a tela de volta. No máximo dois em andamento e um só mexendo; da mesma empresa, a exportação para o Contábil não anda junto com o Contábil. Nada é minimizado. `ALTERDATA_REVEZAR=0` desliga. Para aproveitar, mande pedidos de programas diferentes juntos na fila.
- **A barra do robô no PC** (07/12/2026, `robo/painel_do_robo.py` e `robo/painel-do-robo.js`): em cima da barra de tarefas do Windows, só enquanto há trabalho, fila ou pausa. Mostra o tempo, a etapa e a fila. **Pausar** para na hora, no campo em que o robô está (08/12/2026, `robo/com_pausa.py`), e segura a fila; **Parar** corta o atual (`cancelado`) e segura a fila; **Continuar** volta à mesma tela e ao mesmo campo e segue; se não der, continua pausado e a barra diz para qual tela voltar (regra do Vitor: pausou, tem de voltar ao mesmo campo da mesma tela). Se os pedidos ficam em `pendentePc` e nada anda, o Vitor pode ter pausado: não mande de novo, eles começam sozinhos quando ele der play. **Regra do Vitor, 10/12/2026, para sempre:** "pode usar, que eu falei; deixa o robô ali pausado quando eu quiser mexer; terminando de usar o PC, eu dou play nele e ele pode usar". Mande o pedido sem esperar e sem perguntar se ele está no PC: quem quer mexer pausa o robô, e a fila espera sozinha. O robô não espera mais por quem mexe no PC (`ESPERA_QUEM_MEXE = false` em `robo/alterdata.js`; o `SEM_MEXER_S` de `robo/com_pausa.py` já estava em 0). A vez entre as sessões continua: uma empresa por vez. A pausa continua depois de reiniciar. Para mostrar a barra sem tocar na tela: `{ tipo: 'olhar', programa: 'teste' }`, que só conta 10 s. A última foto de erro guardada no PC vem com `{ tipo: 'olhar', programa: 'ultimoErro' }`; o razão que dá erro já traz a foto em `partes/foto-nnn`.

- **Quando buga, tenta outro caminho** (Vitor, 07/12/2026): na Consulta de Movimentos, a empresa e a conta entram por 3 jeitos (digitar, digitar devagar, escrever direto na caixa), e um aviso no meio é fotografado e respondido com Não. Se a consulta inteira falha, a fila limpa a tela e roda mais uma vez (`podeTentarDeNovo`). Só vale para consulta e relatório: o que grava nunca roda duas vezes, e o lançamento que a pessoa deixou aberto não é fechado.

- **O que o Vitor respondeu em 09/12/2026** (os detalhes estão em `rotinas.md`, em "O que as telas fazem"):
  - o robô nunca manda ESC nem fecha o WPHD ou a janela principal;
  - com o Contábil fechado, o robô o abre pelo WPHD (e abre o WPHD, se estiver fechado); se pedir login, entra com a credencial do Windows, uma tentativa; sem ela, para e avisa na barra (23/12/2026);
  - no lançamento múltiplo, troca só a partida pedida;
  - pesquisa sempre pelo valor;
  - digita só com o cursor na caixa certa;
  - no razão grande, espera até 60 min se o Contábil estiver trabalhando;
  - no lote em uso, não clica OK e diz "mande por planilha".
  - o Gravar que não grava e a Seleção de lote que ficou aberta: cancela sem gravar, fecha só aquela janela e diz "lote em uso, mande por planilha";
  - para dividir um pagamento (PIS e COFINS na mesma guia; principal e multa), o robô abre o lançamento e o faz múltiplo (o "Dividir o pagamento").

## Publicar uma mudança no robô

- **Código:** commit e push na `desenvolvimento`. O robô do PC olha o GitHub a cada 15 s e reinicia entre os pedidos; o primeiro pedido depois do push espera ~30–90 s.
- **Regra do banco** (um tipo ou campo novo no pedido): edite `firebase/entregas/firestore.rules` e publique com `source ~/Downloads/nads-dev/env.sh; export PATH="$HOME/google-cloud-sdk/bin:$PATH" CLOUDSDK_PYTHON=$HOME/.local/python312/bin/python3.12; npm run -s regra:entregas -- --publicar`. Depois faça commit de `firebase/entregas/`.
- **Testes:** `node robo/teste-conferir-rescisao.js`, `node robo/teste-conferir-rescisao-fila.js` `node robo/teste-alterdata-fila.js`, `node robo/teste-sistema-fechado.js`, `python3 -B robo/teste-alterdata-abrir.py` e `python3 robo/teste-com-pausa.py`.

## Onde está o código

| O quê | Arquivo |
|---|---|
| A fila (um pedido por vez, os tipos, a rotina da rescisão) | `robo/alterdata-fila.js` |
| Os argumentos de cada roteiro, quem pega o pedido | `robo/alterdata.js` |
| O robô do PC (atualiza do GitHub, Gravador, subir ensino) | `robo/alterdata-no-pc.js` |
| Consulta de Movimentos: razão, lote, lançamento, F7 | `robo/alterdata_razao_conta.py` |
| TRCT do DP | `robo/alterdata_rescisao.py` |
| Abrir o WPHD, o DP, o Contábil e o Fiscal, e fechar tudo | `robo/alterdata_abrir.py` |
| Ler TRCT e razão, decidir as correções | `robo/conferir-rescisao.js` |
| Gravador de rotinas (o app do Vitor) | `robo/gravador.py` |

## Quando o Vitor ensina uma rotina nova

Ele grava no **Gravador de rotinas** e clica em "Enviar para o Drive". A gravação chega em **Claudio Secretario › Gravações do robô › pc-vitor-ensino-<nome>-<data>/**, com o .txt e uma foto por clique; leia pelo conector do Google Drive.

1. Monte o passo reaproveitando os roteiros acima.
2. Teste.
3. Publique.
4. Registre a rotina em `rotinas.md` e a regra contábil em `regras-contabeis.md`.

## Documentação do Alterdata

`docs/` tem a ajuda oficial do Contábil, do Fiscal e do DP, resumida (comece pelo `docs/README.md`). Serve **só para se situar**: o caminho de menu, os campos, os botões e os atalhos de uma tela.

As **rotinas e as regras são do escritório e vêm do Vitor**. A ajuda não tem a rotina do escritório e não muda nenhuma regra dele. Se a ajuda e o que ele ensinou divergirem, vale o que ele ensinou.
