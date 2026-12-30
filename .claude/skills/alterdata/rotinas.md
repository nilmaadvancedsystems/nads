# As rotinas do Alterdata que o robô já faz

Todas rodam no robô do PC do Vitor (`status: 'pendentePc'`), uma por vez. O nome entre aspas é o que o Vitor usa.

## Contábil: Consulta de Movimentos (Consultas › Lançamentos)

Pedido `razaoConta`. Campos base: `codigo` (empresa), `empresa` (nome), `conta`, `competencia` e `ate` (AAAA-MM). Roteiro: `robo/alterdata_razao_conta.py`.

Em todas as variações:
- **Tela aberta:** se a Consulta já está aberta, o robô continua dali. Clica Atualizar antes de mexer e digita só o que mudou.
- **Filtro pelo nome:** `pesquisa` põe o texto na "Localização avançada" (a caixa embaixo do período), e a grade fica só com as linhas dele, por exemplo o nome do funcionário.
- **Período:** exportando, o robô vai até o fim do **mês seguinte** ao `ate`, porque o pagamento costuma cair lá. Com `soConsultar` ou `lancamento`, vale o período exato.

| Rotina | Como pedir | O que faz |
|---|---|---|
| "consultar lançamentos" | `soConsultar: true` | Empresa, conta, período, Consultar; para com a tela aberta. |
| Exportar o razão | sem `soConsultar` | Imprimir › Exportar para Excel; o xls volta em `partes/fiscal`. Com `manter: true` (só pela fila), não fecha a tela. |
| "alterar lançamento em lote" (Ajustes em bloco) | `contrapartida: '32007'`, `contrapartidaNome: 'deprecia'` | Marca todas as linhas (a caixinha do cabeçalho), Ajustes em bloco › Contrapartida, a conta nova, Gravar, Atualizar. A trava do nome só grava se o nome da conta nova tiver o pedaço pedido. Usado na depreciação. |
| Trocar a conta credora de um lançamento | `lancamento: { acao: 'editar', valor: '49,53', creditoAntes: '21301', credito: '21303' }`, `contrapartidaNome: 'rescis'` | Duplo clique nas linhas até achar a de valor/débito (a conta consultada)/crédito pedidos; troca a credora, confere o nome, Gravar. |
| Trocar a data de lançamentos ("Data errada" nas Pendências do banco) | `lancamento: { acao: 'editar', simular: true, itens: [{ data: '02/06/2026', dataNova: '01/06/2026', valor: '50,00', debito: '10502', credito: '10101', pesquisa: 'Daniel de Jesus' }] }` (até 10 itens, sem `pesquisa` no pedido, `competencia` = `ate` = o mês das duas datas) | Para cada item: consulta, pesquisa pelo nome, abre o lançamento em que data, valor, débito, crédito e nome batem, troca **só a data**, confere o resto, Gravar, Sim, Atualizar. O que não achar fica no resultado. Simule um antes. (08/12/2026, a 66) |
| Trocar o valor de um lançamento (o pagamento pelo caixa) | `lancamento: { acao: 'editarValor', valor: '840,11', valorNovo: '406,35', debito: '21303', credito: '10101' }`, `contrapartidaNome: 'caixa'` | Acha a linha, troca o valor, Gravar, Sim, Atualizar. Pela trava, só mexe se a credora for caixa. |
| Lançamento novo | `lancamento: { acao: 'inserir', data: '30/06/2026', valor: '49,53', debito: '21401', credito: '21303', historico: '…' }` | Insert numa linha › **Seleção de lote**: com o código, Abrir; com a descrição, **pesquisa primeiro** (Abrir › lupa › "Pesquisa de Seleção de lote" › a descrição › Selecionar) no lote "MOVIMENTO [ano]" (o ano da data) e nunca cria Novo: sem ele, fecha sem gravar e avisa. Regra do Vitor, 04/12/2026: o "LANCAMENTOS DO NADS" e o "IMPORTAÇÃO NADS" viravam vários lotes › data, valor, débito, crédito, histórico › confere tudo na tela › Gravar › Sim na Confirmação › Atualizar. Se ficar preenchido na tela de uma vez anterior, continua dali. |
| Trocar a conta devedora de um lançamento do banco | `lancamento: { acao: 'editarDebito', valor: '6500,97', data: '21/10/2026', debitoAntes: '10101', debito: '21606', historico: 'Pago Simples Nacional referente 09/2026 conforme DARF quitado.' }`, `pesquisa: '6.500,97'`, `contrapartidaNome: 'simples'` | Consulta da conta do banco, pesquisando pelo valor. Duplo clique na coluna Descrição; confere data, valor e débito antigo, e o crédito tem de ser o banco. Troca **só a devedora** (o banco nunca muda), espera aparecer o nome da conta nova, deixa o histórico padrão vazio e escreve o texto; com `documento`, preenche o Documento (a caixa embaixo do histórico, **no máximo 13 caracteres**) e confere; depois Gravar, Sim e Atualizar. Com `debitoAntes` igual a `debito`, só acerta o histórico e o Documento. Se o que se digita for parar noutro campo (o Valor), fecha sem gravar. Se o lançamento já estiver aberto, continua dali. |
| Trocar a conta de UMA partida de um lançamento múltiplo (09/12/2026) | `lancamento: { acao: 'editarDebito', valor: '154,20', data: '20/08/2026', debitoAntes: '10101', debito: '21309' }`, `pesquisa: '5.928,18'` (o total do lançamento; ou `lancamento.valorTotal`, que a regra do banco ainda não aceita), conta = o banco | O caso: o PIX de 20/08/2026 da 66, de 5.928,18 no Bradesco 10502, com a partida de 154,20 no 10101. O robô abre o lançamento pela linha do banco (a pesquisa pelo total) e vê se é múltiplo (o "Total Geral" na tela). Ele percorre a lista de partidas (Ctrl+Home e seta para baixo) e troca **só** a partida da conta antiga com o valor pedido, que tem de ser uma só. Antes do Gravar, lê todas de novo: o mesmo número de partidas, as outras iguais e o mesmo Total Geral. No múltiplo não mexe em histórico nem em documento. O `editarValor` faz o mesmo com o valor da partida, e só grava se o Gravar habilitar (débitos = créditos = Total Geral). Se a tela não for como o robô espera, ele fecha sem gravar e manda a descrição e a foto. ⚠️ **Ainda não rodou num múltiplo de verdade:** a ajuda oficial não descreve a tela de alterar um múltiplo. Antes do primeiro, peça um `explorar` com a mesma pesquisa para ver a tela. |
| Dividir a devedora de um pagamento do banco em várias (09/12/2026) | `lancamento: { acao: 'editarDebito', valor: '374,25', data: '15/06/2026', debitoAntes: '21602', itens: [{ debito: '21602', valor: '307,60' }, { debito: '21603', valor: '66,65' }] }`, `pesquisa: '374,25'`, conta = o banco. A fila transforma em `dividirPartida` (a regra do banco já aceita `editarDebito` com `itens`). No nads: o botão **Dividir o pagamento** em "Corrigir no Alterdata pelo robô" | O Vitor: "duplo clique no lançamento e altere". O caso: a 49, o DARF de 374,25 pelo Bradesco 10502 com PIS e COFINS juntos. O robô acha o lançamento simples (data, total, D a devedora de agora, C o banco) e dá duplo clique. Na Alteração, clica em **Múltiplos**, põe o Total Geral e confere que as partidas são D devedora e C banco, as duas com o total. Depois troca o valor da partida da devedora de agora e acrescenta as partidas novas no fim da lista (a seta para baixo na última abre uma partida em branco). Antes do Gravar, lê tudo de novo: o banco com o total, as devedoras pedidas, o Total Geral e o Gravar habilitado. Fora disso, fecha sem gravar e manda a descrição e a foto. É alteração, não inclusão: o aviso de lote em uso não vem. ⚠️ **Ainda não rodou de verdade:** a ajuda não descreve o Múltiplos na Alteração. O primeiro pedido mostra a tela (diag "o lançamento depois do Múltiplos"). |
| Excluir todos os lançamentos de uma conta no mês | `lancamento: { acao: 'excluirVarios', valor: '226', simular: true }` (sem `itens` e sem `pesquisa`; `competencia` = `ate`) | **Não se desfaz.** Salve o razão antes. `valor` é a quantidade esperada: peça com `simular: true`, confira "Registros: 1/226" na foto e só então peça sem o `simular`. Marca todas, Ajustes em bloco › Exclusão, Sim, Atualizar (o Excluir da barra apaga só a linha em foco). **Consulte de novo e veja zerado na foto antes de importar.** Só quando o Vitor mandar (08/12/2026, a 49: outubro do Bradesco em dobro no mesmo lote e segundo). Depois, importe a planilha com uma cópia só. |
| Conciliação manual ("F7") | `lancamento: { acao: 'conciliar' }` (com `pesquisa`) | Marca todas as linhas que a consulta mostra, F7, Sim em toda confirmação, Atualizar. Só pedir depois de conferir que a soma zera. |
| F7 linha a linha (09/12/2026) | `lancamento: { acao: 'conciliar', itens: [{ data: '31/01/2026', valor: '120,50', lado: 'C', linha: 1 }, { data: '10/02/2026', valor: '120,50', lado: 'D', linha: 1 }] }`, sem pesquisa | Para cada linha: pesquisa o valor, UM clique na linha `linha` da pesquisa (a posição que o nads contou no razão) e F7, com Sim. Nunca abre o lançamento. Os créditos e os débitos têm de fechar exatos (a fila confere). **Conferido no razão** (21/12/2026): depois do F7, a fila exporta o razão e olha a Status conciliação de cada linha pedida; a que ficou aberta leva o F7 de novo, uma vez; se ainda ficar aberta, o pedido vira erro com a lista. O "F7 em N de M" é o que o razão mostra. |
| Refazer o F7 da conta (21/12/2026) | `lancamento: { acao: 'conciliar', historico: 'refazerF7', conciliadas: <todas as linhas do razão no período, com o status>, itens: <as abertas, como no F7 linha a linha> }`, sem pesquisa | Marca todas, F7 com Sim, Atualizar, desmarca e F6 (Não conciliado) linha a linha só nas abertas. A fila confere que todas menos as abertas somam zero. As abertas: as notas mais recentes cuja soma fecha o saldo do período (`__planoF7`). Puxe o razão de novo antes (o pedido vale para o que está no Alterdata agora) e depois, para conferir. |
| F7 nos zerados de uma conta (09/12/2026) | Um `conciliar` por grupo: `competencia`/`ate` = os meses do grupo, `pesquisa` = o que isola o grupo (o valor, `<03/2026>`, `ref. 03/2026` ou o número do DAE; a fila aceita `/` e `<>` na pesquisa) | O nads acha os grupos de uma competência que zeram (`f7NosZerados` no core) e confere que a pesquisa, no período, mostra só as linhas do grupo. Regra em `regras-contabeis.md`, "F7 nos zerados ao fechar a conta". |
| Explorar uma tela nova | `lancamento: { acao: 'explorar' }` ou `'explorarInserir'` | Abre o lançamento (ou o Insert), descreve os campos no `diag` e fecha sem gravar. Use para aprender uma tela antes de escrever o passo. |

## Contábil: Manutenção

| Rotina | Como pedir | O que faz |
|---|---|---|
| "substituição de contas" (Manutenção › Ferramentas › Substitui Contas) | `{ tipo: 'substituirContas', codigo, empresa, de: '31001', para: '31106', competencia: '2026-01', ate: '2026-12', contrapartidaNome?: 'fretes', simular?: true }` | Troca **uma conta por outra em todo o movimento do período**: é o caso de a conta do ano inteiro estar errada. O caminho, em ordem: <ul><li>o assistente › Avançar;</li><li>a empresa;</li><li>"Substituir de" (a conta atual) e "Para" (a desejada), **digitadas direto**, sem a pesquisa;</li><li>o **Lote em branco**;</li><li>o Período de Apuração, com a caixa "Substituir todo Movimento a partir da última Data de Fechamento" desmarcada;</li><li>Concluir › Fechar, e volta para a tela inicial.</li></ul>Antes do Concluir, o robô confere os nomes das duas contas. Com `simular: true`, preenche, confere e cancela. Só o admin pede. Roteiro: `robo/alterdata_substituir_contas.py`. |

⚠️ **Não confundir** com o "alterar lançamento em lote" (Ajustes em bloco da Consulta de Movimentos):
- **Ajustes em bloco:** mexe só nas linhas filtradas e se desfaz depois.
- **Substituição de contas:** é a troca em massa, pede cuidado e **não se desfaz**. Use quando o Vitor mandar trocar a conta inteira.

Se o Contábil pedir para digitar "Confirma" (uma conta exige centro de custo e a outra não), o robô para e não digita.

## Fiscal: importar as notas no Contábil e desmarcar

O Vitor chama de **"importar"** (o Contábil recebe as notas); no Fiscal, o botão é "Exportar para o Contábil".

**A regra (Vitor, 07/12/2026):** ao importar, o Alterdata marca as notas como importadas, e nota importada **não importa de novo**. Para reimportar, primeiro **desmarcar**, depois importar.

**Os tipos na tela (Vitor):** Entrada = entradas, Saída = saídas, **ISS = serviços prestados**, **ISS Tomador = serviços tomados**.

| Rotina | Como pedir | O que faz |
|---|---|---|
| "importar" | `{ tipo: 'integracaoContabil', acao: 'importar', relatorio: 'entradas', lote: 'ENTRADAS 10/2026', codigo, empresa, competencia: '2026-10', ate: '2026-10', simular?: true }` | Fiscal › Contábil › Exportar para o Contábil › a empresa › Avançar › o período e o tipo (na **Saída**, o Fiscal marca a **Redução Z** junto, e vai com ela) › **Aglutinar os valores das notas desmembradas** (OK no aviso) e **Gerar Lote no Sistema Contábil Alterdata** › Avançar › Data Diária, partida simples Não, **Liberar lançamentos Não**, a descrição do lote › Exportar › na pergunta "é Centralizadora, deseja seus resultados centralizados?", **Sim para Todos** (Vitor, 16/12/2026) › OK no aviso dos logs › Fechar. |
| "desmarcar" | `{ tipo: 'integracaoContabil', acao: 'desmarcar', relatorio: 'entradas', codigo, empresa, competencia, ate, simular?: true }` (sem `lote`) | Fiscal › Contábil › Desmarcar Exportação › a empresa › Avançar › o período e o tipo › Desmarcar › OK › Fechar. Nada importado no período: "Sem movimento para Desmarcar Exportação no período". |

- `relatorio`: `entradas`, `saidas`, `prestados` ou `tomados`, um por pedido. Só o admin pede. Roteiro: `robo/alterdata_integracao_contabil.py`.
- **Antes do botão final**, o robô lê de volta a empresa, as datas, as caixinhas e o Liberar em Não. O que não consegue ler, não supõe: para sem fazer nada.
- **O nome do lote (Vitor, 07/12/2026):** `ENTRADAS 10/2026`, o tipo e o mês/ano. Ele confirmou o das entradas; para os outros, seguir o mesmo jeito (`SAIDAS 10/2026`, `PRESTADOS 10/2026`, `TOMADOS 10/2026`) e dizer o nome a ele antes do primeiro.
- ⚠️ **A ordem para reimportar (Vitor, 07/12/2026):** 1) apagar o lote antigo no Contábil, 2) desmarcar, 3) importar. Sem apagar, as notas podem dobrar. O robô apaga o lote **só com pedido expresso do Vitor** (rotina "Lote do Contábil", abaixo); só depois de apagado vão os pedidos de desmarcar e importar (sempre dois pedidos).
- **Situação (07/12/2026):** os dois já rodaram de verdade na 287 (Entradas de 10/2026, menos de 1 min cada): "Movimento desmarcado com sucesso!" e o lote 00421 ENTRADAS 10/2026, aberto. Saídas, prestados e tomados ainda não rodaram.
- **Conferir o lote no Contábil, sem gravar:** `razaoConta` com `soConsultar: true` e `lancamento: { acao: 'explorarLote', lote: 'ENTRADAS 10' }`. Volta como "erro" de propósito, com a foto da lista em `partes/foto`. Serve para ver se o lote antigo foi apagado e se o novo entrou uma vez só. Para ver o ano inteiro, `lote: '/2026'` (Vitor, 16/12/2026; a lista vai até o pé da tela, uns 26 lotes) e `lote: '/2026>'` para o fim da lista (rola antes da foto). Lote exportado sem liberar fica aberto e não aparece no balancete nem no razão.

## DP

| Rotina | Como pedir | O que faz |
|---|---|---|
| TRCT da rescisão | `{ tipo: 'rescisaoDp', codigo, empresa, competencia, ate }` | O caminho, em ordem: <ul><li>Rescisão › Relatórios de Rescisão › TRCT(Recibo)</li><li>empresa e período, **depois** Seleciona Todos</li><li>Avançar (de novo se não passar) › Visualizar</li><li>Imprimir para arquivo, no formato **"XLS Relatório Arquivo"**</li></ul>O "XLS Dados" sai vazio. O xls volta em `partes/rescisao`. Roteiro: `robo/alterdata_rescisao.py`. |
| INSS por funcionário (gravação do Vitor de 10/12/2026, "PESQUISAR INSS POR FUNCIONARIO") | `{ tipo: 'inssFuncionarioDp', codigo, empresa, competencia, ate: competencia }` | O caminho: <ul><li>DP › aba eSocial › "Conferências eSocial (Pré-fechamento)";</li><li>Empresa (código + ENTER), Mês/ano (MMAAAA + ENTER), Filtrar;</li><li>Relatórios › "Conferência INSS por Funcionário" › Avançar › Concluir;</li><li>na visualização, Imprimir para arquivo no formato **"Xlsx Dados Arquivo"**.</li></ul>O xlsx volta em `partes/inss`. Não grava nada no DP. Roteiro: `robo/alterdata_inss_funcionario.py`. A leitura fica em `tarefas/regras/inssPorFuncionario.ts`; o botão "Puxar pelo robô" está no cartão "INSS por funcionário (DP)" da aba INSS. Serve para achar a diferença entre a guia e a provisão, como os 10,52 de 05/2026 da 49. A regra do banco aceita o tipo no `cria5`, junto com o TRCT. |
| Férias do DP (gravação do Vitor de 10/12/2026, "PUXAR RELATORIO DE FERIAS") | `{ tipo: 'feriasDp', codigo, empresa, competencia, ate }` | O caminho: <ul><li>DP › aba Férias › "Relatórios de Férias" (abre a "Impressão de Processos", às vezes atrás: o robô traz para a frente);</li><li>Recibo › "Imprimir férias do funcionário selecionado, iniciadas no período", as datas (ddmmaaaa ENTER ddmmaaaa), "Imprimir funcionários demitidos" marcado › Avançar;</li><li>Seleção de Empresas: o código + ENTER (três, como o Vitor) › Avançar só se o Visualizar ainda não estiver à mostra (o ENTER às vezes já avança) › Visualizar;</li><li>na visualização, Imprimir para arquivo no formato **"XLS Relatório Arquivo"** (o do TRCT). O "Xlsx Dados" traz só as verbas, sem o funcionário e o gozo.</li></ul>Antes do Recibo, volta à primeira página do assistente (a Impressão pode abrir numa página de outra vez, como a ParametrosFeriasZeradas) e clica no "Recibo" exato. A dica (hint) de um botão em cima do clique não conta como janela na frente. Não escolhe funcionário: vêm as férias de todos, iniciadas no período (do dia 1 do primeiro mês ao último dia do último); quem filtra é o nads. O xls volta em `partes/ferias`. Primeira real: 49, 04 a 06/2026, em 10/12/2026 (3 recibos; o INSS por mês sai do "Detalhamento do Cálculo do INSS"). Não grava nada no DP. Roteiro: `robo/alterdata_ferias_dp.py`. A leitura (gozo, bruto, INSS por linha, IRRF, líquido) fica em `tarefas/regras/feriasDoDp.ts`; o cartão "Férias (DP)" de Salários e INSS tem o período, o "Puxar pelo robô" e o filtro pelo funcionário. A regra do banco aceita o tipo no `cria5`. |
| Folha de pagamento do DP (gravação do Vitor de 10/12/2026, "PUXAR FOLHA DE PAGAMENTO DO DP") | `{ tipo: 'folhaDp', codigo, empresa, competencia, ate: competencia }` | O caminho: <ul><li>DP › aba Folha › "Relatórios da Folha e Adiantamento" (abre a "Impressão de Processos", às vezes atrás);</li><li>"Folha de Pagamento" (página TipoImpressao) › "Folha" (TipoListagem) › o período: 01mmaaaa ENTER › Avançar;</li><li>a empresa: o código + ENTER (três) › Avançar só se o Visualizar não apareceu › Visualizar;</li><li>Imprimir para arquivo em **"XLS Relatório Arquivo"**.</li></ul>As mesmas proteções das férias (a Impressão na frente antes de cada clique, a dica do botão, a volta à primeira página). Todos os funcionários do mês; o nads filtra. O xls volta em `partes/folha`. Não grava nada no DP. Roteiro: `robo/alterdata_folha_dp.py`; a leitura (proventos, base do INSS, INSS, IRRF, líquido): `packages/core/src/tarefas/regras/folhaDoDp.ts`; o cartão "Folha de pagamento (DP)" em Salários e INSS. |

## As rotinas de ponta a ponta

| Rotina | Como pedir | O que faz |
|---|---|---|
| "conferir rescisões" | `{ tipo: 'conferirRescisao', codigo, empresa, competencia, ate, contas?: { rescisoes, salarios, inss }, corrigir?: false }` | Faz tudo numa passada: <ul><li>o TRCT;</li><li>para cada funcionário, a Rescisões a pagar com o nome na pesquisa;</li><li>verba por verba contra o TRCT;</li><li>as correções de `regras-contabeis.md`;</li><li>a conferência e o F7.</li></ul>O relatório por funcionário fica no campo `relatorio` do pedido. Na 363, já certa, levou 79 s. |

## Contábil: backup de lote (Lançamentos › Exportar lançamentos)

Ensinada pelo Vitor em 17/12/2026 ("COMO FAZER BACKUP DE LOTES NO ALTERDATA", gravação em Gravações do robô › pc-vitor-ensino-como-fazer-backup-de-lotes-no-alterdata-20261217-081558). O robô faz pelo pedido `backupLote` (`robo/alterdata_backup_lote.py`).

1. Ribbon › aba **Lançamentos** › botão **Exportar lançamentos** (janela "Exportação de Movimento").
2. **Empresa**: digita o código (429) e dois Enter.
3. **Modelo da Exportação**: marcar **Exportação WCont**; **Avançar >**.
4. Grupo **Lote**: o botão de pesquisa abre "Pesquisa de lote"; digita o nome do lote na busca (ex.: `SAIDAS 11/2026`), escolhe o lote na grade e volta.
5. Grupo **Período**: **o ano todo, 01/01 a 31/12, mesmo que o lote seja de um mês só** (Vitor, 17/12/2026: "coloca o ano todo, mesmo que seja apenas o 11/2026, coloca jan a dez"). Digita `01012026`, Enter, `31122026`; **Avançar >**.
6. Página **Arquivo**: o nome vem como `Exp00429.txt` (extensão TXT); o **Local** é a pasta onde grava (o botão ao lado abre "Selecionar pasta"; dá para digitar o caminho completo). **Concluir**.

**A pasta de backup nunca é excluída e fica separada, só para backups** (Vitor, 17/12/2026): o robô só grava nela, nunca apaga, limpa nem sobrescreve; o nome do arquivo é sempre novo. O destino é `%USERPROFILE%\Downloads\robo\Backup de lotes` no PC do Vitor (dentro da pasta do robô, mas separada das pastas temporárias dos pedidos, que a fila apaga: nunca usar essa pasta como `pasta` de um pedido).

## Outros

| Rotina | Como pedir |
|---|---|
| Ver a tela | `{ tipo: 'olhar' }`: foto + árvore das janelas, sem clicar. |
| Abrir um programa | `{ tipo: 'abrirPrograma', programa: 'dp' \| 'contabil' \| 'fiscal' }`. Se já estiver aberto, vai direto; se não, abre pelo botão do WPHD e responde "Ver depois" no Guia. Com o WPHD fechado, abre o WPHD antes (23/12/2026). Também é automático (10/12/2026, a gravação "ABRIR SISTEMA SE TIVER FECHADO": WPHD › Sistemas › o botão do programa): o pedido que acha o Fiscal, o Contábil ou o DP fechado abre o programa pelo WPHD, espera 30 s e roda o mesmo pedido mais uma vez (`programaFechado` em `robo/alterdata-fila.js`). Na tela de login, vale a regra do **Login** abaixo. |
| Abrir só o WPHD | `{ tipo: 'abrirPrograma', programa: 'wphd' }` (23/12/2026): abre pelo atalho do WPHD (área de trabalho, menu Iniciar) ou, sem atalho, pelo `wphd*.exe` da pasta do Alterdata, e entra se pedir login. |
| Fechar tudo | `{ tipo: 'abrirPrograma', programa: 'fechar' }` (23/12/2026, o Vitor: "fechar os apps do alterdata pelo gerenciador de tarefas"): encerra o Contábil, o Fiscal, o DP e o WPHD desta sessão do Windows (`taskkill /F` por número de processo), confere que saíram e diz quais fechou. **Só quando ele pedir**, com nenhum outro pedido andando. Não mexe em serviço, banco nem atualizador. O `olhar` traz a linha "PROGRAMAS DO ALTERDATA RODANDO", que prova o abrir e o fechar. |
| Balancete, mensal, fiscal, importar | Rotinas mais antigas da fila (`tipo: 'balancete' \| 'mensal' \| 'fiscal' \| 'importar' \| 'balanceteDinamico' \| 'balancetePeriodo'`). |

## O que as telas fazem (e o robô já trata)

**Consulta de Movimentos (Contábil):**
- A caixa da conta acumula lixo com Ctrl+A. Para limpar: `{END}+{HOME}{DEL}{END}{BACKSPACE 30}`.
- A grade (cxGrid) não aparece no UI Automation. O robô acha a linha por posição (`linha_da_grade`) e confere abrindo o lançamento.
- A posição segue o DPI (`escala`). A tela do PC é 2940×1846 a 200%, ou 1366×768 no acesso remoto.
- A Localização avançada guarda o que se pesquisou da última vez e filtra a consulta seguinte. Em 03/12/2026, o "Verificar por conta" da 237 saiu vazio por isso. O robô **zera a caixa antes de toda consulta** e só depois digita a pesquisa pedida. **E sempre a apaga no fim** de todo lançamento alterado, inserido ou conciliado (regra do Vitor, 03/12/2026). Em toda limpeza, ele confere que a caixa ficou vazia e tenta de três jeitos. Se não zerar antes da consulta, ele para.
- Fechar a consulta depois de um lançamento sem Atualizar dá um aviso. Responda **Não**, Atualizar, e só então feche.
- Depois de Gravar um lançamento de outro mês vem "Mês/Ano do lançamento diferente do Mês/Ano de Processamento atual. Deseja continuar?". Responda **Sim**.
- **Valor com milhar:** a tela mostra "6.500,97" e o robô compara sem o ponto do milhar.
- **Escala:** o Contábil não informa o DPI certo ao Windows. A escala vem do DPI do monitor (200% no PC).
- **Foco:** a janela do lançamento põe o cursor num campo (o Valor, a Data) um instante depois de abrir. Em 09/12/2026, na 49, o "21601" virou a data "21/60/2001". O robô espera o cursor parar e clica na caixa. Ele só digita com o cursor dentro da caixa, conferido pelo Windows, e depois confere se a data e o valor continuam iguais. Se o texto foi parar em outro campo, fecha sem gravar e abre o lançamento de novo, uma vez (`digitar_na_caixa`).
- **Pesquisa pelo valor:** quem procura um lançamento pelo valor (editarDebito, editarValor, excluir) pesquisa sempre. Se o pedido não traz pesquisa, o robô pesquisa pelo valor com o ponto do milhar ("5.062,64"); no múltiplo, pelo total. Sem a pesquisa, ele só abre as 12 primeiras linhas do mês: em 09/12/2026 o PIX de 31/03 da 66 ficou de fora. Depois do Enter da pesquisa, o robô espera o Contábil terminar de filtrar.
- **Botão Gravar:** a faixa de dicas F12/F9 aparece e empurra o Gravar para baixo. O robô acha o botão de novo na hora de clicar.
- **Histórico 10:** com ele, o Alterdata enche o "?" com o texto antigo. Use o histórico escrito, com o padrão vazio.
- O texto de um TMessageForm não se lê pelo UI Automation; só o título ("Confirmação"). Para ler a pergunta, peça um `olhar` e recorte a foto.

**TRCT (DP):**
- O DP pergunta "WDP - TRCT" uma vez por funcionário, também ao imprimir para arquivo. O robô responde OK em todas.
- Há duas caixinhas cbxPrintToFile; vale a de baixo. O campo "Onde" só se lê com WM_GETTEXT.
- O Seleciona Todos liga e desliga. O robô lê o estado antes e depois do clique.

**Janelas e travamentos:**
- Se o Contábil estiver na frente do DP, o roteiro do DP minimiza o Contábil, e a Consulta volta (restaura) quando o robô torna a ela.
- O DP fica "Não está respondendo" (janela Ghost) às vezes. O robô espera até 4 min e não destrava sozinho. Peça ao Vitor para responder a Confirmação do WPHD ou reabrir o DP.
- Se o Alterdata cair ("Desconectado."), só entrando de novo: vale a regra do **Login** abaixo.
- **ESC e fechar (09/12/2026):** só numa janela do Contábil ou do Fiscal, e nunca na principal (`TfrmPrincipal*`, o WPHD é a `TfrmPrincipalPhd`), na de login ou na TApplication. O ESC pelo teclado só sai com a janela certa na frente. Uma pergunta leva Não, Cancelar ou Fechar; OK só num aviso sem Sim (`alterdata_processo.pode_fechar`, `esc_seguro`, `botao_para_nao`). O que aconteceu: a limpeza depois de um erro mandava fechar o WPHD quatro vezes. Ele perguntava se era para sair e ficava na frente do Contábil, e das 15:03 às 15:19 todo pedido parou com "a janela TfrmPrincipalPhd está na frente"; no fim, o Contábil fechou.
- **Contábil fechado (09/12/2026, o Vitor):** ele sempre deixa o Alterdata aberto. Se o Contábil estiver fechado, o robô o abre pelo botão Contábil do WPHD, que entra sem senha, e entra na empresa pela própria consulta. Se ele abrir na tela de login, vale a regra do **Login**. Com tudo fechado e nenhum pedido, o robô do PC não reabre nada sozinho (23/12/2026).
- **Login (23/12/2026, troca a regra antiga "se pedir login, para"):** o robô entra com a credencial `nads-alterdata-robo` do Gerenciador de Credenciais do Windows, lida só pelo `alterdata_login.py`. A senha nunca passa pelo chat, pelo banco nem pelo log. Quem grava é o Vitor, uma vez, no PowerShell do PC: `cmdkey /generic:nads-alterdata-robo /user:USUARIO /pass`. É uma tentativa só: recusada, o robô não tenta de novo até ele gravar a senha outra vez, para não bloquear a conta. Sem a credencial, para e diz o que falta; a barra mostra "O Alterdata pede login".
- **Razão grande (09/12/2026):** o Caixa da 66 tem 39 mil lançamentos e não há relatório mais leve. Enquanto o Contábil trabalha (a consulta carregando, o Excel gravando), o roteiro avisa à fila que está vivo. Passados 2 min de espera, o prazo total do pedido sobe de 27 para 60 min. O que fica parado de verdade para com 9 min, como antes.
- **Lote em uso (09/12/2026, o Vitor):** o aviso só aparece no "inserir", e nem sempre; a importação não tem esse aviso. Se aparecer, o robô **não clica OK**. Ele para com "lote em uso, mande por planilha" e deixa o aviso na tela quando ele só tem o OK. Lançamento novo é sempre por planilha importada.
  - **O Gravar que não grava** (a 49, o PIS de 66,65, 19:00 UTC): o lançamento continuava em "Lançamentos (Cadastramento)" e o pedido seguinte continuava dele. Agora o robô cancela sem gravar e para com "lote em uso, mande por planilha". O lançamento que ficou preenchido de uma vez anterior também é cancelado, nunca continuado.
  - **A Seleção de lote (`TfrmSelecionaFormaLancamentoNoLote`) que ficou aberta** (a 66, 19:13 UTC, antes do Contábil fechar): o robô fecha só ela, pelo botão dela ou com o fechar só nela, **nunca com ESC**. No inserir, para com "lote em uso, mande por planilha". Se a tela do lançamento não abrir depois do Selecionar, também.

## Fiscal: consultar a distribuição de lucros (REINF)

Gravada pelo Vitor em 07/12/2026 ("CONSULTAR DISTRIBUICAO DE LUCROS"). Pedido: `{ tipo: 'lucrosReinf', codigo, empresa, competencia: '2026-10', ate: '2026-10' }` (até 12 meses por pedido), roteiro `robo/alterdata_lucros_reinf.py`. Só consulta.

- **Caminho:** a guia **DCTFWeb REINF/MIT** no meio da tela (é ela que faz aparecer a aba REINF) › **REINF** › **Movimento de pagamentos/créditos** › "Ver depois" nas novidades › empresa, Enter, mês (MMAAAA), Enter › **Relatório** › Imprimir › Imprimir para arquivo (**XLS**: "o arquivo exportado é melhor em xls", Vitor) › OK.
- **Volta:** uma planilha por mês em `partes/relAAAAMM` e a foto da tela em `partes/fotoAAAAMM`.
- **O "Ver depois" vem antes de a tela abrir;** sem ele, a tela não abre.
- **Mês sem movimento:** o Relatório fica desligado e a tela diz "Não existem dados para visualizar"; o robô pula e avisa no resultado.
- **Estado:** rodou na 287 em 07/12/2026, 10 meses em menos de 2 min. Tipo usado: "XLS Relatório Arquivo". O nome do beneficiário quebra em mais de uma linha na planilha.

## Lote do Contábil: ver, renomear, apagar (Vitor, 16/12/2026)

Pedido `{ tipo: 'lote', acao, codigo, empresa, lote: '463', nome?, novoNome?, liberar? }`, só o admin. Roteiro: `robo/alterdata_lote.py` (Lançamentos › Abrir › a empresa › a busca "Código/Descrição" › **Ok**).

- **Sempre Liberar, nunca Fechar** (Vitor, 16/12/2026): ao terminar de importar ou de mexer num lote, libere com `{ acao: 'ver', lote, nome, liberar: true }`, um pedido por lote.
- **Liberar um lote com diferença:** na pergunta "Valor a débito difere do valor a crédito. Deseja continuar?" o robô responde **Sim** (Vitor, 16/12/2026). Só essa pergunta, e só na liberação. Avise o Vitor de cada lote que saiu com diferença (no `diag`: "respondi Sim"). Na 429 (16/12): ENTRADAS 09/2026 com R$ 5.182,44; SAIDAS 08, 09 e 10/2026 com R$ 8.600,00, R$ 17.206,25 e R$ 8.662,50.
- **A busca só marca a linha, não filtra:** nunca duplo clique na primeira linha. O número e o nome são conferidos no lote aberto (caixas `TDBEdit`).
- **ver** sem `nome`: só fotografa a lista (mostra o status Aberto/Liberado). Com `nome`: abre, confere e fecha.
- **renomear** (`nome` = o de hoje, `novoNome`): escreve no campo do nome e aperta **Liberar**.
- **apagar** (`nome` obrigatório): **Apagar Lote** › a tela `TConfirmacaoDigitada` › `novoNome: 'CONFIRMO'` › Enter › "Confirma a exclusão dos Lançamentos?" › Sim. Sem `novoNome`, só mostra e cancela. **Só com pedido expresso do Vitor.**
- **Fechar abre pergunta**, e o robô não responde sozinho: lote nunca liberado, "Os Lançamentos não serão transferidos para o movimento. Confirma?"; lote já liberado, "...continuarão constando nos relatórios..." (ele fica **Aberto** na lista). Com diferença entre o informado e o calculado, há antes um "Deseja continuar?", tanto no Fechar quanto no Liberar. Então não abra um lote liberado só para olhar.

**A pesquisa pelo valor acha também o saldo (22/12/2026, a 429):** a Localização avançada procura em todas as colunas, inclusive Saldo. Ao contar a posição da linha (`linha`) para o F7 ou o F6, conte também as linhas em que o saldo contém o valor (`linhaNaPesquisa` em `robo/cliente-credor.js`). Depois do F7, puxe sempre o razão e confira: a soma da Conciliação manual tem de dar 0,00. "F6 em 6 de 6" só diz que o robô apertou a tecla, não que acertou a linha.

**O sinal das contas analíticas no balancete dinâmico não é confiável** (22/12/2026, 429): no mesmo arquivo, clientes devedores saem ora positivos, ora negativos (MARIA 90529 positiva e NIVALMAG 92637 negativa, as duas devedoras). Os totais dos grupos têm o sinal natural (positivo = credor). Antes de dizer que um cliente está credor, confirme pelo razão da conta ou pela soma do grupo.

## A pesquisa da Consulta olha todas as colunas, até o saldo (30/12/2026, a 389)

No F7 linha a linha, procurar pelo valor engana: "192,40" achou também a nota de 20.192,40 e as linhas em que o **saldo** passava por 192,40, e o F7 caiu na linha errada (sem dano: ela já estava com F7). Procure pelo **texto do histórico** que só aquela linha tem (o número da nota com o começo do CNPJ, ou "enviada 23/07 09"). O valor fica para quando não há outro jeito.

## O robô "pc-vitor" roda na área de trabalho remota

Para reiniciar à mão, tem de ser dentro da área de trabalho remota, onde o Alterdata está aberto. O `node.exe` do outro PC não é ele. No Mac do Vitor, é a janela do **Windows App** com o Contábil aberto. Para saber se o comando foi dado na tela certa, peça `{ tipo: 'olhar' }`: a primeira linha da árvore lista as janelas abertas lá.

**Quando o robô de um PC fica no código velho** (30/12/2026, o vitor-office ficou parado desde 25/12, 467 versões atrás): o sinal é o pedido recusado por uma trava que já mudou no código. Nessa pasta (`C:\nads`), rode `git fetch origin`, que mostra o motivo:

- `cannot spawn C:/Program`: o `core.sshCommand` foi gravado cortado pelo `chave-do-github.ps1` antigo. Grave de novo com aspas simples em volta de cada caminho.
- `Permission denied (publickey)`: a chave do PC (`%USERPROFILE%\.nads\github-leitura.pub`) não está nas Deploy keys do repositório. Cadastrar só com o sim do Vitor e só de leitura.

Consertado o acesso, não rode `git pull` à mão com o robô antigo ligado: ele compara o HEAD com o GitHub e deixa de perceber que precisa reiniciar. O robô antigo não sai sozinho (30/12/2026, PC do Vitor: baixou o código e continuou na versão velha): depois do acesso consertado, é preciso reiniciá-lo no PC. Se o registro (`robo\alterdata-no-pc.log`) mostra "Aborting", há um arquivo solto no PC com o nome de um que entrou no repositório: em 30/12/2026 era um `__pycache__/*.pyc`; o conserto é tirá-lo do repositório, sem mexer no PC.

**O Contábil perdeu a conexão com o banco no F7** (30/12/2026, 389): aparece "Esta aplicação encontrou um problema" (terminating connection). A conta não grava, e a janela que fica aberta também não: a conta seguinte diz "pronto" sem gravar nada. O robô agora fecha a consulta e pede para mandar de novo. Depois de uma queda, conferir no razão também a conta que veio em seguida.
