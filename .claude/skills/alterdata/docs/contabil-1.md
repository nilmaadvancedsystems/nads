# Alterdata Contábil — guia da ajuda oficial (parte 1)

Resumo de 84 páginas da ajuda do Contábil: primeiros passos e opções, lançamentos (lote, simplificado, fixos,
implantação de saldos, importação e exportação), consultas, conciliações, encerramento, livros e relatórios,
declarações digitais, cadastros e manutenção. Texto reescrito; para o detalhe, abra o link da página.
Os itens **Robô:** juntam o que a ajuda diz e o que é preciso cuidar; o que for dedução está marcado como *sugestão*.
⚠️ = irreversível, apaga/sobrescreve dados ou transmite ao governo.

## Índice

1. [Tela principal e Configurações Opções](#1-tela-principal-e-configurações-opções)
2. [Lançamentos (lote, simplificado, fixos, saldos)](#2-lançamentos)
3. [Consultas (Movimentos, Localizar, Balancete Dinâmico, Diferença...)](#3-consultas)
4. [Conciliações](#4-conciliações)
5. [Encerramento do exercício](#5-encerramento-do-exercício)
6. [Importação, exportação e integração](#6-importação-exportação-e-integração)
7. [Balancete, Razão, livros e demonstrações](#7-balancete-razão-livros-e-demonstrações)
8. [Plano de contas e cadastros](#8-plano-de-contas-e-cadastros)
9. [Manutenção](#9-manutenção)
10. [Declarações digitais](#10-declarações-digitais)
11. [O que não está neste bloco](#11-o-que-não-está-neste-bloco)
12. [Atalhos e teclas](#atalhos-e-teclas)

---

## 1. Tela principal e Configurações Opções

### Abas e menus
- [Visão Geral](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=13312951): cada **aba** tem **grupos** de botões; botão com setinha para baixo é menu suspenso.
- Abas citadas na ajuda: **Principal** (suporte, vídeos, Liberar lançamentos), **Lançamentos**, **Consultas**, **Livros e Relatórios**, **Declarações Digitais**, **Cadastros**, **Manutenção**. Com os Packs CRM/Tarefas aparecem **Meus Atendimentos** e **Minhas Tarefas**.
- [Acessar o sistema](https://ajuda.alterdata.com.br/display/WCONT/Acessar+o+Sistema): atalho Contábil na área de trabalho, usuário, senha, **Entrar**. **Robô:** não digita senha (regra do projeto).
- [Consultar Telemetria](https://ajuda.alterdata.com.br/display/WCONT/Consultar+Telemetria): menu de aplicação › Consulta de Telemetria; uso do sistema por usuário.

### Configurar Opções
[Página](https://ajuda.alterdata.com.br/display/WCONT/Configure+o+Sistema) — **menu de aplicação › Configurações Opções**; abas **Geral**, **Relatórios**, **Centros de Custo**; botão **Gravar**.

Aba **Geral**, opções que mudam o comportamento da digitação (conferir antes de culpar o robô):

| Opção | Efeito |
|---|---|
| Mudanças de Campo na digitação do Lote com `<Enter>` | troca de campo com **`Enter`** em vez de **`Tab`** (padrão) |
| Repete a data / valor / conta / histórico / complemento na digitação do Lote | o lançamento novo já vem preenchido com o do anterior |
| Repetir mês e ano na data na digitação do lote | a data já vem com o período |
| Considerar os dois últimos números do valor como centavos | valor digitado **sem vírgula** vira centavos |
| Definir lançamentos múltiplos como padrão | a tela de lançamento abre em modo Múltiplos |
| Crítica em caso de diferença entre débito e crédito, na liberação | avisa na liberação |
| Permitir diferença entre débito e crédito na liberação | deixa liberar com diferença |
| Crítica em caso de diferença entre o mês/ano da empresa e o dos lançamentos | avisa quando a data sai do mês de **Processamento** da empresa |
| Liberar Lançamentos Otimizados automaticamente | libera ao fechar; desmarcada, o lote fica **Aberto** e não entra na contabilidade |
| Desabilitar capa de lote editável (Planilha) | desmarcada, informa-se o total esperado do lote e a liberação aponta diferença |
| Calcular automaticamente os totais do lote a cada lançamento | sem ela, só com **Recalcular totais** |
| Reutilizar códigos do lote | lote novo pode pegar um código livre, menor que o último |
| Seleção de lançamentos automáticos com grid para agrupamento | muda a tela de escolha do lançamento automático |
| Criticar quando a data de movimentação for inferior à data de criação da conta | mensagem ao incluir/editar |
| Permitir lançamento quando a data for inferior à criação da conta | desmarcada, **bloqueia** incluir/editar |
| Manter o complemento do histórico nas alterações de histórico padrão | preserva o complemento ao trocar o histórico |
| Permite histórico com palavras maiores que 25 caracteres | idem |
| Incluir localização física nos lançamentos | habilita o campo Localização Física (lançamento, busca, relatórios, SPED) |
| Criticar duplicidade de lançamentos no Livro Caixa do Produtor Rural | só LCDPR |
| Efetuar o lançamento de Lucro/Prejuízo por centro de custo no encerramento | habilita o campo no encerramento |
| Preencher código de lançamento automático e histórico padrão na exportação Contábil | leva os códigos na exportação |

- Aba **Relatórios:** Ordem do Diário; assinatura dupla; data de referência completa; asteriscos no fim; assinatura do balanço também no balancete e nas demonstrações; data e hora; classificação externa; **Bloqueia impressão quando houver diferença entre débito e crédito** (Diário, Balanço, Balancete); CNPJ, NIRE, Bureau, endereço; **Aglutinar lançamentos múltiplos (Razão/Diário)** (a contrapartida sai como `Lanc. Mult.`).
- Aba **Centros de Custo:** zerar saldos no encerramento (forçado); rateio só para contas com obrigatoriedade; abrir rateio sempre no débito/crédito; não permitir lançamento sem centro de custo; alterar o valor do centro de custo manualmente na edição; título do balancete por centro de custo.

**Robô:** *sugestão* — as opções "Repete…", "Enter muda de campo", "centavos" e "Múltiplos como padrão" mudam a digitação. O robô deve limpar cada campo, digitar o valor sempre com vírgula e conferir a tela antes de **Gravar**.

---

## 2. Lançamentos

Aba **Lançamentos** ([índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24676476)): Implantação de Saldos, Novos, Abrir, Importar Lançamentos, Exportar Lançamentos, Lançamento Simplificado, Lançamentos Fixos, Carnê Leão, Conciliação Bancária, Conciliação de Títulos, Encerramento de Exercício.

### Lote ou simplificado
- A empresa trabalha em um dos dois modos (Cadastro da empresa › **Trabalha com Lançamentos**).
- O lote é só organização: livros e encerramento tratam cada lançamento como independente. A Alterdata recomenda lote.
- No simplificado, internamente cada grupo vira um lote nomeado pela data (mês/ano).
- Antes de lançar: plano de contas e empresa cadastrados no **PHD**.

### Novo lançamento em lote
[Criar Lançamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524676) — `Lançamentos › Novos › (Empresa) › Ok`

- Incluir: botão **Novo**; ou clique na tela › **Novo Lançamento** (a ajuda fala em botão esquerdo); ou a tecla.
- **Atalhos:** **`Insert`** = novo lançamento · **`Delete`** = excluir o lançamento posicionado (ou botão direito › **Excluir Lançamentos**).
- **Gravar** salva. Depois, opcional na ajuda: aba **Principal › Liberar**, que joga os lançamentos no movimento contábil.
- **Localizar:** descrição do lote › **Localizar** › filtro › **Procurar**.
- **Editar:** localizar, selecionar, **Editar**, **Gravar**.
- **Excluir** ⚠️: localizar, selecionar, **Excluir**, confirmar.
- **Imprimir:** ordenação › layout › operação (a opção **No Cliente** envia pelo eContador) › **Concluir**.
- **Recalcular Totais:** com a capa de lote editável, informar os valores esperados embaixo e clicar; a diferença aparece nos campos do rodapé.
- ⚠️ **Apagar Lote:** apaga **todos** os lançamentos do lote. Pede para digitar `CONFIRMA` e **Ok**.

**Robô:** **Apagar Lote** só com pedido expresso do Vitor (rotinas.md, "Lote do Contábil"; a tela do escritório pede `CONFIRMO`). Para tirar um lançamento, posicionar nele e conferir antes. Lote **Aberto** (não liberado) não conta no movimento: se um lançamento feito por esta tela não aparecer no balancete, verificar a liberação (*sugestão* de diagnóstico).

### Campos do lançamento (e Múltiplos)
| Campo | O que a ajuda diz |
|---|---|
| **Data** | repete sozinha só com a opção de repetir data |
| **Total Geral** (Múltiplos) | **Gravar** só habilita quando débitos = créditos = total geral; sem total geral informado, não habilita |
| **Documentos** | número do documento de origem (cheque, NF); alimenta o relatório de Cheques Emitidos |
| **Localização Física** | automático; só com a opção ligada |
| **Conta** | devedora e credora |
| **Histórico Padrão** | para complementar, o histórico precisa de **Tem Complemento da Descrição? = Sim**; digitar um código livre inclui histórico novo |

- Botão **Múltiplos:** 2ª fórmula (1 débito, vários créditos), 3ª (vários débitos, 1 crédito), 4ª (vários débitos, vários créditos).

### Abrir Lançamentos
[Abrir](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24677130) — `Lançamentos › Abrir › Empresa › Período › filtros › Ok`
- Consulta e altera lançamentos, **inclusive já liberados**, mostrando o status (lotes temporários da empresa).
- Duplo clique no lançamento abre as funções da tela de lançamento. É aqui que se vê o lote do encerramento.

### Lançamento Simplificado
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524680) — `Lançamentos › Lançamento simplificado › Empresa › Ok`
- Mesmos botões e campos do lote (**Novo**, **Múltiplos**, **Localizar/Procurar**, **Editar**, **Excluir**, **Imprimir**, **Recalcular Totais**, **Liberar**); sem totais de débito/crédito na tela.
- **Atalhos:** **`Insert`** novo · **`Delete`** excluir o lançamento.
- ⚠️ **Apagar Lote** também existe (digitar `CONFIRMA`).

### Lançamentos Fixos
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524915) — `Lançamentos › Lançamentos Fixos › Empresa`
- Modelo com débito, crédito, histórico padrão e valor (ex.: aluguel). Botões **Novo Cadastro**, **Abre o cadastro**, **Exclui o Cadastro**, **Visualizar**.
- **Cadastrar não lança:** é preciso **Transporte de Fixos** › descrição e data › marcar ou não **Liberar Lançamentos** › selecionar o lançamento › **Selecionar** › **Ok**.
- Sem **Liberar Lançamentos**, o lote criado fica aberto e não vai para os livros até liberar.
- **Robô:** *sugestão* — conferir se o mês já foi transportado antes de transportar (a ajuda não fala de proteção contra repetir).

### Implantação de Saldos
[Página](https://ajuda.alterdata.com.br/display/WCONT/Implantar+Saldos) — `Lançamentos › Implantação de Saldos › Importar arquivo ECD | Preenchimento manual`
- **Via ECD:** escolhe o arquivo; a empresa é achada pelo CNPJ; Data de Implantação = data final do arquivo. Vínculo automático por descrição/chamada.
  - **Novo Vínculo** (várias para 1, 1 para várias); menu **Vínculo Automático**: **Por descrição e/ou chamada** ou **Por classificação referencial** (confirmação **Sim/Não**; refaz só os vínculos do mesmo critério, não mexe nos manuais).
  - Rodapé **Status da Implantação**: só conclui sem diferença de saldo. **Salvar Rascunho** permite continuar depois. Notificações: "Contas sem vínculo", "Contas com o mesmo código".
  - Contas de resultado só se a data final não for 31/12; não implanta consolidado; centro de custo em **Opções** da conta.
  - Gera um lançamento múltiplo de 4ª fórmula (sem conta de abertura), grava vínculos do **I157** quando a chamada muda e pergunta se grava a classificação referencial nas contas que estão sem.
- **Manual:** Empresa › **Data de início** › **Conta de Abertura** › em **Seu plano de contas**, **Saldo** e **D/C** › **Gravar** › dados do lote (Descrição, Data, Histórico Padrão). Cria vários lançamentos de 2ª fórmula contra a conta de abertura (configurada no PHD em `Cadastros / Plano de Contas / Definição / Implantação de Saldos`). Sem centro de custo.
- ⚠️ Grava saldos iniciais. Conferir depois em **Abrir Lançamentos** e em **Visualizar Relatório** (ocorrências).

### Carnê Leão
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26527502) — `Lançamentos › Carnê Leão`: pessoa física (autônomo, liberal, locador, pensionista); entradas Cadastros, Livro Caixa e Gerar IRPF; exige configurar antes.

---

## 3. Consultas

Aba **Consultas** ([índice](https://ajuda.alterdata.com.br/display/WCONT/Consultas)).

### Consulta de Movimentos / Lançamentos (a tela principal do robô)
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24678982) — `Consultas › Lançamentos`

- Filtro: **Empresa**, opcional **Consolidado** + **Filiais**, **Conta**, **Período** › **Consultar**.
- **Campo de pesquisa** sobre o resultado; **localização avançada** filtra, por exemplo, por Conta ou Valor.
- Coluna/campo **Status conciliação**: define a situação do lançamento.
- Duplo clique abre o lançamento em detalhe.
- **Novo** (lançamento temporário): **Novo** › Empresa › **Ok**. A ajuda avisa: só dá para criar em empresa que **já tenha lançamentos no período**.
- **Editar** › alterar › **Gravar**.
- **Excluir** ⚠️ › confirmar.
- Relatório: depois de consultar, **Visualizar**, **Imprimir**, **Exportar para Excel** ou **Enviar Spy**.

**Ajustes em bloco:** consultar › marcar os lançamentos › **Ajustes em bloco** ›

| Opção | O que faz | Gravação |
|---|---|---|
| **Contrapartida › Alterar Conta** | troca a contrapartida; ícone para escolher centro de custo | **Gravar** ⚠️ |
| **Alterar Histórico Padrão** (a hierarquia na ajuda não deixa claro se fica dentro de Contrapartida) | marcar **Alterar histórico**, escolher ou escrever | **Gravar** ⚠️ |
| **Exclusão** | apaga todos os marcados | lê a mensagem e confirma ⚠️ |
| **Status da Conciliação** | **Pendente** (há divergência a resolver), **Não conciliado**, **Conciliado** | — |
| **Centro de custo** | tipo **C. C. Crédito** ou **C. C. Débito** › Rateio automático, centro de custo, percentual | **Gravar** ⚠️ |
| **Data** | nova data para os marcados | **Gravar** ⚠️ |

**Robô:** antes do Ajustes em bloco, conferir o filtro (empresa, conta, período, pesquisa) e o que está marcado: a operação vale para tudo que estiver selecionado. *Sugestão:* a opção **Data** pode resolver lançamento no mês errado, e **Status da Conciliação** é um caminho alternativo ao atalho de conciliação.

### Localizar Lançamentos (busca na empresa toda)
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26511641) — `Consultas › Localizar Lançamentos` › preencher só o necessário › **Pesquisar**

Campos: **Empresa**, **Período**, **Nº do Lançamento**, **Nº do Lote**, **Trecho da Descrição do Lote**, **Trecho do Histórico**, **Valor**, **Conta**, **Centro de Custo**, **Documento**, **Localização física** (se ligada); **Ordenar por** Data ou Lote.

**Robô:** *sugestão* — é o caminho para achar um lançamento sem saber a conta (por valor, histórico ou documento) e para conferir tudo o que foi para o lote "MOVIMENTO [ano]" (trecho da descrição do lote).

### Balancete Dinâmico
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26511653) — `Consultas › Balancete Dinâmico` › Empresa › Período › modo › opções › **Consultar**
- Período sempre mensal, com visão de balancete anual.
- Modo: **Total de débito/crédito** (saldo anterior, débitos, créditos, saldo atual) ou **Saldo por mês**.
- Opções: **Consolidado** (+ Filiais), **Desprezar encerramento do exercício**, **Somar saldo anterior**, **Expandir todos os valores individualizados das filiais**, **Ocultar contas sem movimento**, **Exibir conferências** (colunas Conferência e Conferido por; vem desmarcada).
- Aviso ao marcar Exibir conferências: "Atenção! Este processamento pode demorar. Deseja continuar?"
- Conferência: **Conferido** (informa quem), **Não conferido**, **Pendente** (abre justificativa); **Marcar/Desmarcar conferências** filtra.
- Duplo clique no movimento abre o detalhe (a ajuda remete à Consulta de Movimentos).
- Campo **Observações da empresa**.
- Exportar: **Configuração** (tipo e origens dos movimentos › **Gravar**; **Restaurar Padrão**) e depois **Exportar** › Excel › **Salvar**. Também **Balancete** (visualizar) e **Imprimir**.

**Robô:** consultar antes de exportar; *sugestão:* manter **Exibir conferências** desmarcada para ir mais rápido.

### Consulta de Saldos
[Página](https://ajuda.alterdata.com.br/display/WCONT/Consulta+de+Saldos) — `Consultas › Saldos` › Empresa, **Conta**, **Ano** › **Consultar**
- Na aba **Geral**, clicar no mês abre os lançamentos. Setas mostram a conta anterior/próxima. Ícones para visualizar, imprimir e enviar ao cliente.
- **Robô:** *sugestão* — jeito rápido de ver em que mês uma conta a pagar deixou de zerar.

### Consulta de Resultado
[Página](https://ajuda.alterdata.com.br/display/WCONT/Consulta+de+Resultado) — `Consultas › Resultado` › Empresa, Período › **Consultar** › modelo de relatório. Lucro ou prejuízo sem emitir vários relatórios.

### Consulta de Diferença (conferir antes de fechar)
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26515396) — `Consultas › Diferença` › empresa(s) › **Período** › **Pesquisar**
- Acha onde débito ≠ crédito, com **data e lote**. Botões para selecionar uma ou todas as empresas.

### Pesquisa de Contas
[Página](https://ajuda.alterdata.com.br/display/WCONT/Pesquisar+Conta) — `Consultas › Pesquisa de Contas` › **Empresa** ou **Plano de Contas** (habilita **Listar empresas sem movimentos**) › **Avançar** › Conta › **Concluir**. Mostra quem usa a conta nos movimentos; tem **Visualizar Relatório** e envio do log por e-mail.

### Análises
- [Análise Gráfica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24678445) — `Consultas › Análise Gráfica`: Receita x Despesas, Evolução dos Saldos, Movimento 1 e 2; até 5 contas; **Ok**.
- [Análise Crítica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24678770) — aba Consultas (a ajuda escreve "Análise Gráfica" no passo; *provável erro*): Empresa, Período, **Processar**; **Imprimir**, **Exportar**, **Cenários**, **Restaurar padrão**. Aponta divergência entre o cadastro da conta e o movimento (ex.: conta mensal sem lançamento).
- A mesma análise em [Livros e Relatórios › Análise Crítica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26525518).

### CMV
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=306381075) — `Consultas › CMV`
- Vincular contas de **Estoque**, **Compras**, **Outras Entradas**, **Outras Saídas**; período de meses/trimestres/ano **completos**; **Estoque Final** manual; **Calcular**.
- CMV = Estoque Inicial + Compras + Outras Entradas − Outras Saídas − Estoque Final. Operação Débito, Crédito ou Movimento (padrão); estoque usa o saldo inicial.
- **Lançar na Contabilidade** ⚠️: exige um lançamento automático vinculado (aba **Apuração CMV › Vincular**, um por empresa); data = último dia do período; com lote, **Criar Lote Novo** ou **Usar Lote Existente**.
- **Clonar Configurações** (origem, tipo, destino; mesmo plano; pede confirmação se já houver vínculo). Relatórios Simplificado, Completo, Mensal e Mensal Paisagem.

### Outras consultas
- [Consistência de Centro de Custo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=102966982) — `Consultas › Consistência de Centro de Custo` › Empresa, Período › **Validar** › **Corrigir**. Casos: centro de custo sem vínculo; em conta sem obrigatoriedade (**Marcar obrigatoriedade de C. custo** ou ⚠️ **Excluir C. custo das contas em bloco**, que exige marcar ciência e digitar `CONFIRMO`); conta obrigatória sem centro de custo e diferença de rateio (duplo clique ou **Ajustes em bloco**; grava só com 100%).
- [Gestão Tributária 360](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=277220486) — `Consultas › Gestão Tributária 360` (no Fiscal: aba Contábil): empresas, referência, **Consultar**, **Exportar para Excel**. Impostos só aparecem se houver guia gerada no Fiscal.

---

## 4. Conciliações

| Recurso | Caminho | Para quê |
|---|---|---|
| Status conciliação na Consulta de Movimentos | `Consultas › Lançamentos` | marcar lançamentos da conta consultada (seção 3) |
| Concilia Fácil | `Consultas › Concilia Fácil` | conciliar em massa por histórico ou documento |
| Conciliação de Lançamentos | `Consultas › Conciliação de Lançamentos` | marcar conferidos/pendentes com observação |
| Conciliação Bancária | `Lançamentos › Conciliação bancária` | extrato do banco x contábil |
| Conciliação de Títulos | `Lançamentos › Conciliação de Títulos` | notas do Fiscal, títulos em aberto e baixas |

### Concilia Fácil
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=273286736)
- **Configurações** › método: **Por Histórico** (mesmo valor, conta e um prefixo no histórico, como NF ou DOC) ou **Por Documento** (mesmo valor, conta e número de documento; **Prefixo do documento** se tiver letras; prefixos novos podem ser criados). Opção **Desconsiderar zeros à esquerda**. **Gravar**.
- Consulta: Empresa, opcional **Consolidado** + Filiais, **Exibir lançamentos** (status), Período › **Consultar**. O sistema faz uma **pré-conciliação**, com ícone por status.
- **Filtrar por contas:** Conta inicial e final (só analíticas; informando só a inicial, a final repete).
- Status manual: **Pendente**, **Não conciliado**, **Conciliação manual**.
- Seleção múltipla: caixas de seleção ou **`Shift` + setas** › **Ajustes em bloco** ou atalhos.
- **Atalhos:** **`F8`** Pendente · **`F6`** Não conciliado · **`F7`** Conciliado.
- **Atualizar** é o que **grava**; antes disso, a pré-conciliação e os ajustes **não** estão salvos. Há tela de carregamento. Depois ficam como Conciliado Automaticamente ou o status manual escolhido.
- **Editar** abre os lançamentos para alteração. **Imprimir › Visualizar Impressão** ou **Exportar no Excel**.
- **Robô:** ⚠️ **Atualizar** grava todas as pré-conciliações da consulta, não só o que o robô marcou (a ajuda diz que pré-conciliados e ajustados vão juntos). Conferir a lista antes.

### Conciliação de Lançamentos
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26516404)
- Pré-requisito: na conta do plano, **Conciliação de Lançamentos = Sim**.
- Empresa, Conta, Período › modo **Concilia partida e contrapartida do lançamento** (os dois lados) ou **Conciliar apenas a partida do lançamento** › **Consultar**.
- Botão direito no lançamento › status (Pendente, Conciliado, Não conciliado). Em **Pendente**, preencher **Observação** (o que verificar e com quem); ícone para exibi-la.
- Visualizar, imprimir e **Planilha** (Excel: escolher pasta › **Salvar**).

### Conciliação Bancária
[Página](https://ajuda.alterdata.com.br/display/WCONT/Conciliacao+Bancaria) — `Lançamentos › Conciliação bancária` › Empresa, **Agência**, período › Filtrar
- Antes: cadastrar banco, configurar contas, sincronismo e importação personalizada.
- Importa extrato em arquivo do banco; só entra arquivo da **agência e conta** escolhidas. **Diretório dos arquivos** editável por banco.
- Identifica o que está ou não contabilizado e pode **lançar automaticamente** na importação, a partir de um trecho do histórico configurado.
- Tipo de conciliação (**Gravar**): **Sincronismo**; **Data e valor**; **Data, valor e documento** (permite vários lançamentos contábeis do mesmo documento para um movimento do banco).
- Automática: filtrar › marcar conforme os sincronismos › **Fechar** o resultado › botão de **processar**.
- Manual: selecionar movimentos › marcar; só concilia **valores iguais**; há botão de **desfazer**.
- **Alterdata IA** (chat de dúvidas; envia com **`Enter`**).

### Conciliação de Títulos
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24677401) — `Lançamentos › Conciliação de Títulos` › Empresa
- Importa notas do **Fiscal** conforme a configuração de integração de lá, sem lançar vendas/compras à mão; controla títulos de clientes e fornecedores.
- Empresa com **Integração Online** só importa aqui o que não vai por lá (modelos 59, 65 e Redução Z).
- **Incluir Título** (lançamento automático preenche contas e histórico) › **Gravar**.
- **Importação** (notas do Fiscal) e importar baixa (só **.TXT**): **Avançar** … **Concluir**. Há "lançar baixas automaticamente" em página própria.
- **Liberar para o Contábil:** filtrar, selecionar, botão OK ⚠️. Outro botão exclui o movimento ⚠️.
- Relatórios: títulos, visualizar a grade, **Títulos em Aberto**.
- **Alinhar modelo por empresa:** para importar notas com mesmo número e fornecedor e série/modelo diferentes (**Avançar** › **Executar**).
- **Configurações:** ISS Saída (deduzir IRRF), histórico da **Importação Aglutinada**, complementos de histórico › **Gravar**.

---

## 5. Encerramento do exercício

[Encerrar Exercício](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524683) — `Lançamentos › Encerramento de Exercício › Encerramento de Exercício`

- Zera receitas e despesas e leva a diferença ao Patrimônio Líquido. No último dia do ano; algumas empresas encerram por trimestre.
- **Encerrar** ⚠️: assistente (**Avançar**/**Voltar**). **Contas de Resultado** (lucro, prejuízo, apuração) vêm do cadastro da empresa no PHD; senão, escolher (lucro/prejuízo no PL). Opção de incluir filiais. **Data de Encerramento**; **Gravar data do encerramento como data de fechamento da empresa** (a ajuda liga ao fim das atividades); **Histórico** › **Concluir** › confirmar.
- O encerramento cria um **lote** próprio: ver em `Lançamentos › Abrir`.
- **Desfazer** ⚠️: mesmo menu › Empresa, filiais, data › **Concluir** › confirmar. O **lote é excluído**.
- **Encerramento simulado:** calcula o resultado do período **sem zerar** receitas e despesas (lucro real trimestral, balanço trimestral). Empresa, data, **Ok** › conta **Resultado** (passivo) e **Receita / Despesa** (transitória, contrapartida) › histórico › **Ok** › confirmar ⚠️.
- **Desfazer encerramento de Centro de Custos:** mesmo menu › Empresa › **Ok** › confirmar.
- Lançar em exercício já encerrado: ver **Alinhamento de Saldos** (seção 9).

---

## 6. Importação, exportação e integração

### Importar Lançamentos
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24677135) — `Lançamentos › Importar Lançamentos` › **Sistema a ser importado**

- **Contábil/SACA - DOS:** **Avançar** › Empresa e **Código no DOS** › **Data Inicial/Final** › **Aglutinar Lançamentos** ou não.
- **DP, Fiscal e Personalizado:** sistema DOS ou Windows › Empresa › **diretório do arquivo** › Período › quebra (**Nenhuma**, **diária**, **específica** a cada N dias) › aglutinar.
  - **Aglutinar = Sim:** junta mesmo lançamento automático, data e contrapartida; **Forma** diária ou mensal; **Histórico Aglutinado**.
  - **Não:** opção **Gerar os lançamentos com a data do último dia do mês**.
  - Tela de partida simples só aparece se a empresa não tiver **Gera SPED**.
- **Sistemas específicos:** Empresa › caminho do arquivo › período › quebra.
- **Conclusão:** **Descrição do lote**, **Liberar Lançamentos** (libera após importar), **Mover arquivo após importação** (vai para **Processados**). Nos modelos Contábil Windows e Personalizado dá para **Importar em Lote já existente** › **Abrir**. › **Concluir**.
- **Personalizado:** **Criar novo Lote** (Descrição do lote) ou **Importar em Lote já existente** (**Abrir**); **Arquivo a ser importado**; **Configurar Layout da Planilha** (liga colunas; botão **Configurações** formata os dados); **Layout de importação**.

**Robô:** ⚠️ importação grava em massa. A ajuda não menciona desfazer. *Sugestão:* sempre lote novo com nome próprio, e conferir período e arquivo antes de **Concluir**.

### Importação Financeira
`Lançamentos › Importação Financeira` › Empresa › lote novo ou existente, arquivo, layout › **Concluir** (mesma [página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24677135)).

### Layout Personalizado padrão Alterdata (Excel ou texto)
| Col. | Conteúdo |
|---|---|
| A | Código do Lançamento Automático |
| B | Conta Débito |
| C | Conta Crédito |
| D | Data |
| E | Valor |
| F | Código do Histórico |
| G | Complemento do Histórico |
| H | Centro de custo Débito |
| I | Centro de custo Crédito |
| J | Número de Documento |

### Criar ou manter um layout
No campo **Leiaute de Importação**, ícone de editar › **Novo** › Nome, Descrição › **Gravar** › menu **Opções**: **Importar**/**Exportar** o layout e **Configurar** › **Ok**. Também **Editar**, **Excluir** (confirmar e **Gravar**) e **Relatórios**.

### Layouts fixos (campos na ordem)
Códigos de conta e de centro de custo são o **código de chamada**.
- **Contábil Windows** (texto, campos entre aspas separados por vírgula; vazio = `""`): 1 lançamento automático; 2 débito; 3 crédito; 4 data dd/mm/aaaa; 5 valor (vírgula decimal); 6 histórico padrão; 7 descrição do histórico; 8 documento.
  - Centro de custo na **linha seguinte** ao lançamento: conta; centro de custo; valor; `D` ou `C`.
- **Fiscal Windows:** automático; valor; histórico; data **aaaammdd**; conta de cliente/fornecedor; centro de custo; documento.
- **DP Windows:** automático; valor; histórico; data **aaaammdd**; vazio; centro de custo (para débito ou crédito); % de rateio (só importação aglutinada).
- **Específico Modelo 1:** automático; débito; crédito; data dd/mm/aaaa; valor; centro de custo; histórico padrão; descrição; documento.
- **Específico Modelo 2:** igual ao 1, com centro de custo de débito e de crédito separados (10 campos).
- **Específico Modelo 3** (posições): 01–08 data; 14–28 classificação débito; 31–45 classificação crédito; 48–61 valor (ponto decimal, zeros à esquerda); 65–114 histórico. A ajuda cita dd/mm/aaaa, mas o exemplo vem como aaaammdd.
- **Topázio** (posições; numéricos com zeros à esquerda, sem ponto/vírgula; classificação com a máscara do plano): 1–6 lote; 7–12 data; 13–18 sequência; 19–38 conta devedora; 39–58 conta credora; 79–96 valor; 97–104 código do histórico; 105–224 complemento. Em partida simples, o lado que falta vai com zeros.

### Exportar Lançamentos
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24677148) — `Lançamentos › Exportar Lançamentos` › Empresa › **Avançar** … **Concluir**
- Modelos: **Exportação Contábil** (centro de custo na linha de baixo; leva código, classificação e descrição), **Específico Modelo 1** e **Modelo 2**.
- Arquivo sempre **.TXT**.

### Integração com Fiscal, DP e Financeiro
- [Central Integração](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=248271162) — `Cadastros › Central Integração`: reúne a configuração de Departamento Pessoal, Empresas, Escrita Fiscal e Financeiro (detalhes em páginas fora deste bloco).
- Lançamentos da integração automática do **Fiscal** só são editáveis/excluíveis com **Permitir a edição dos lançamentos contábeis criados pelo WFiscal** (cadastro da empresa, aba Complementar). ⚠️ O lançamento editado **perde o vínculo** com o Fiscal.
- A **Trava Contábil** existe para DP e Fiscal não mudarem demonstrações já fechadas (seção 8).

---

## 7. Balancete, Razão, livros e demonstrações

Aba **Livros e Relatórios** ([índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24676482)). Quase todos: assistente **Avançar** … operação (**Visualizar**, **Imprimir**, **No Cliente** = envia pelo eContador) › **Concluir**. Livro e Página vêm do cadastro da empresa e podem ser alterados.

### Balancetes
[Página-índice](https://ajuda.alterdata.com.br/display/WCONT/Balancetes): Balancete, Orçamentário, Anual por Centro de Custo, em Outras Moedas (o passo a passo do balancete comum não está neste bloco).
- Ao abrir, uma janela oferece modelos: `Balancete_Paisagem_deb_azul_cred_vermelho.rtm`, `Balancete_Paisagem_Hachurado.rtm`, `Balancete_Retrato_deb_azul_cred_verm.rtm`. Link **Mais opções** em *Opções de impressão do relatório*.
- A escolha fica **memorizada**; **Não exibir novamente** vale por usuário.
- **Robô:** essa janela de modelos pode aparecer na frente do relatório; tratar. Para consulta/exportação na tela, ver Balancete Dinâmico (seção 3).

### Livro Razão
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524666) — `Livros e Relatórios › Razão › Razão` › Empresa › **Avançar** › Período (qualquer intervalo de dias; vazio = mês de processamento) › tipo
- Tipos: **Geral** (tudo com movimento ou saldo), **Por Conta**, **Por Faixa**, **A Partir** (de uma conta), **Por Nível**, **Por Subconta**, **Susep**.
- Em *Opções de impressão*: **Consolida movimento entre empresas** + **Gerar o relatório em arquivo CSV (somente os lançamentos)** mudam o layout, com coluna **Empresa** e **Totalizador** por grupo.
- Campos disponíveis para RTM: código/nome/classificação da conta, centro de custo, contrapartida, saldo anterior, débito, crédito, movimento, saldos diário/por lançamento/acumulado, lote, histórico, documento, data.
- **Robô:** *sugestão* — o CSV do Razão pode servir para razão de várias contas de uma vez, no lugar de exportar conta a conta; testar antes.

### Livro Diário e Caixa
- [Diário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524663) — `Livros e Relatórios › Diário › Diário`: período, empresa, opções, tipo de impressão.
- [Caixa](https://ajuda.alterdata.com.br/display/WCONT/Caixa) — `Livros e Relatórios › Caixa › Caixa`: **Movimento de Caixa** (contas do Disponível) ou **Resumo de Caixa**; compacto sem saldo diário; imprimir contas com saldo anterior.

### Balanço Patrimonial
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26525250) — `Livros e Relatórios › Balanço` › Tipo › Empresa (ou **Seleciona Todos(as)**) › data de emissão, moeda, níveis › opções
- Aconselhado com o exercício já encerrado; aí ativo = passivo, senão avisa a diferença.
- **Sintético** ou **Analítico** (com **Desconsiderar contas de compensação**), **ITG** (ME/EPP; contas configuradas na própria tela), **Personalizado** (modelos `.rtm`, com memória e **Não exibir novamente**).
- Variáveis de texto: `<VALOR>`, `<DATA>`, `<CONTADOR,..>`, `<CRC>`, `<TIPO>`, `<EXTENSO,ini,fim>`, `<SOCIO1,..>`, `<PROFSOCIO1,..>`, `<RESULTADO>`.

### DRE
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26525511) — `Livros e Relatórios › Demonstração de Resultado › Demonstração de Resultado`
- Período, Tipo (inclui **Programado**, cadastrado em *Cadastro de Demonstrativo Programado*), título, margens, nº de páginas (a numeração reinicia ao estourar o número escolhido).
- Opções: **Desprezar Encerramento de Exercício**, estampar no Diário, resumo do resultado, código das contas, exercício anterior, texto de fechamento, ocultar linha zerada, quebra receitas/despesas, assinaturas em todas as páginas, **Consolida saldos**, notas explicativas.
- Pergunta (sintética/analítica sem movimento): "Não existe movimento no período informado para a empresa X. Deseja emitir o relatório mesmo zerado?" **Sim/Não**.
- Abas **Texto de Fechamento** (`DRE_Fechamento.rtm`) e **Sócio Contador**.

### Demonstrações Contábeis
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26525508) — `Livros e Relatórios › Demonstrações Contábeis`: Análise econômica e financeira, Horizontal, Vertical, DFC (Padrão/ITG 2002), DVA, DRA, DLPA, DMPL, DRE (Padrão/ITG). Várias exigem **Configurações › Vincular Contas / Adicionar**. Modelos DRE `.rtm` coloridos/hachurados.

### Livro Unificado (PDF único)
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=345769022) — `Livros e Relatórios › (grupo Livros) Livro Unificado`
- Empresa, Consolidado, Período, **Diretório de saída**, **Desprezar Encerramento do Exercício**, **Assinar com Certificado**, **Compartilhar / enviar para o eContador** ⚠️ (vai ao cliente).
- Documentos do **Diário** (termos, Diário, Balanço, Balancete e DRE analíticos) ou do **Razão** (termos, Razão Geral); não mistura; não faz Caixa.
- **Ordem de Composição**; status **PENDENTE / PROCESSANDO / GERADO / FALHA**; **Nº Livro** e **Última página impressa** (padrão 1 e 0).
- **Gerar Arquivos Selecionados** › **Gerar PDF Unificado**; **Limpar**.
- ⚠️ Gerar sincroniza e grava livro/última página no cadastro da empresa.

### Demais relatórios
- [Termos de Abertura e Encerramento](https://ajuda.alterdata.com.br/display/WCONT/Termos+de+Abertura+e+Encerramento) — `Livros e Relatórios › Termos`: emitir **depois** dos livros (nº de páginas); aba **Layout** com variáveis.
- [Notas Explicativas](https://ajuda.alterdata.com.br/display/WCONT/Notas+Explicativas) — `Livros e Relatórios › Notas Explicativas`: Empresa, Ano, **`Enter`**; **Novo Cadastro** (Ordem, vincular conta, Resumo para a ECD, variáveis); duplicar entre períodos.
- [Lalur / Lacs](https://ajuda.alterdata.com.br/display/WCONT/Lalur+Lacs) — `Livros e Relatórios › Lalur Lacs` (Lucro Real; configurar antes): **Processar**; **Parte A/B › Novo Lançamento**; **Importar Retenções**; **Salvar e gerar guia** (DARF IRPJ/CSLL).
- [Número de Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26525521): quantidade por mês; **Completo** mostra usuário e origem.
- [Cheques Emitidos](https://ajuda.alterdata.com.br/display/WCONT/Cheques+Emitidos): lançamentos pelo campo Documento.
- [Relatórios de Centro de Custo](https://ajuda.alterdata.com.br/display/WCONT/Centro+de+Custo): por centro, por conta, estruturado.
- [Certificado do Contador](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=311394464) — `Cadastros › Certificado do Contador`: assinatura digital em Balanço, Balancete e DRE (**Assinar com certificado**; liga **Imprimir**, gera PDF). Pode ser restrita por supervisor.
- [Editar RTM](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=121440715) e [dicas](https://ajuda.alterdata.com.br/display/WCONT/Dicas+para+Criar+RTM): cabeçalho, detalhe, rodapé; ⚠️ alterar RTM padrão na pasta do executável só se desfaz reinstalando. Formulário pré-impresso: margens Topo/Base 0.

---

## 8. Plano de contas e cadastros

### Plano de contas (o que este bloco menciona)
O plano é cadastrado no **PHD**, não no Contábil. Atributos de conta que afetam as rotinas:
- **Conciliação de Lançamentos = Sim** (necessário na Conciliação de Lançamentos).
- **Obrigatoriedade de Centro de Custo**.
- **Data de criação/alteração** (pode bloquear lançamento anterior).
- **Periodicidade** (Análise Crítica).
- **Classificação** interna (usada em layouts), externa (relatórios, Bacen) e referencial (SPED).
- **Código de chamada** é o código usado nas telas e layouts.
- Contas de **lucro, prejuízo e apuração** ficam no cadastro da empresa no PHD.

### Empresa no Contábil
[Página](https://ajuda.alterdata.com.br/display/WCONT/Empresas) — `Cadastros › Empresas` (já cadastrada no PHD). **Novo Cadastro**, **Localizar**, **Abre o Cadastro**, ⚠️ **Exclui o Cadastro**, relatórios, **Vincular Contador a Empresa**.
- Aba **Dados:** **Trabalha com Lançamentos** (lote); razão social completa; **Gera SPED** (Lucro Real sem ela gera alerta); LCDPR; **Contador Principal**, **Corresponsável**, **Escritório/Responsável** e quem assina.
- **Datas:** **Fechamento** — bloqueia **incluir, editar e excluir** lançamento com data igual ou anterior; **Processamento** — base da crítica de período; Última Conv. Moeda; Última Auditoria.
- **Complementar:** Nr. Livro, Nr. Página, Termos, DFC, edição de lançamentos do WFiscal.
- Abas **SCP** e **Lalur / Lacs** (vigências).
- **Robô:** se não deixar gravar/excluir, olhar **Fechamento** e **Trava Contábil**. Não alterar essas datas sem o Vitor pedir.

### Trava Contábil
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26519585) — `Cadastros › Trava Contábil`
- Ativar antes no PHD: `Manutenção / Opções / Geral / Usar o recurso de trava contábil`.
- **Novo Cadastro** › Empresa › **Mês/Ano** ou **Dia/Mês/Ano** › **Data de Fechamento Contábil** › sistemas (Contábil, Fiscal, DP, Guias) › **Gravar**. Bloqueia inclusão/edição anterior à data.
- **Histórico de alterações** e **Data de Fechamento** (importa o fechamento para a trava; mês/ano › **Ok**).

### Histórico Padrão
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524660) — `Cadastros › Histórico Padrão` › **Novo Cadastro** › Descrição › **Complemento do histórico = Sim** › **Gravar**.
- Um **`?`** na descrição marca onde o complemento entra; o cursor para ali na digitação. **Robô:** com `?`, o texto digitado vai para o meio da frase.

### Lançamento Automático
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524826) — `Cadastros › Lançamento Automático`
- **Novo Cadastro:** Descrição, Tipo, **Não apresentar movimentos deste lançamento na Conciliação de Fornecedores**, Observações.
- **Lançamentos** (configuração), **Duplicar** (plano origem → destino), **Clonar** (novo código/chamada, opcional centro de custo), **Planilhas**, **Relatório completo**.
- ⚠️ **Recuperar Lançamentos Automáticos:** digitar `CONFIRMA`; corrige registros corrompidos.

### Outros cadastros
- [Rateio Automático de Centro de Custo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524657): código, descrição; depois vincular rateios.
- [Contador / Auditor](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26520160), [Cenários de Orçamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26520195) (empresa, datas), [Orçamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26520209) (cenário, conta, **Consultar**, lançamentos; **Atualizar** aparece como "zerar orçamentos").

---

## 9. Manutenção

Aba **Manutenção** ([índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24676492)). Nada aqui deve ser rodado pelo robô sem pedido expresso.

- [Substitui Contas](https://ajuda.alterdata.com.br/display/WCONT/Substitui+Contas) ⚠️ — `Manutenção › Substitui Contas › Avançar`: Empresa, **Substituir de** → **Para**, **Lote** opcional, **Período de Apuração**, ou **todo o movimento a partir da última Data de Fechamento** › **Concluir**. Se uma conta exige centro de custo e a outra não, avisa e pede para digitar `Confirma`.
  - *Sugestão:* troca em massa a conta lançada errada; é diferente do Ajustes em bloco, que troca a **contrapartida** das linhas marcadas.
- [Alinhamento de Saldos](https://ajuda.alterdata.com.br/display/WCONT/Alinhamento+de+Saldos) ⚠️ — `Manutenção › Alinhamento de Saldos`: corrige saldo de balancete/razão; usar só sem outra saída e com **backup**. Permite lançar em exercício encerrado: lançar no lote, **liberar**, alinhar, e o encerramento é refeito automaticamente.
- [Configurar Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26526292) ⚠️ (menu): Recuperar Lançamentos, Conciliar Partida Simples, Alinhar Lançamentos, Apagar Lançamentos em Bloco, Apagar Lançamentos de Partida Simples (detalhes fora deste bloco).
- [Auditoria](https://ajuda.alterdata.com.br/display/WCONT/Auditoria) — `Manutenção › Auditoria`: tipos de evento, período, texto › **Filtrar**. Serve para ver quem apagou ou alterou.
- [Base de Dados](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26526289) ⚠️ — `Manutenção › Manutenção da Base de Dados`: arquivos, empresas, movimentos › **Instalar**; normalmente orientado pelo suporte.

---

## 10. Declarações digitais

Aba **Declarações Digitais** ([índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24676485)). Gerar arquivo não é transmitir; ⚠️ onde há envio.

### SPED ECD e FCONT
[Página](https://ajuda.alterdata.com.br/display/WCONT/SPED+ECD+e+FCONT): gera e pré-valida a ECD (Diário, Razão, Balancetes/Balanços), assinada por contador e responsável. FCONT acabou (última entrega 2015). Subpáginas: Gerar ECD e FCONT, Configurar FCONT, Registro I157, Bloco K (fora deste bloco).

### SPED ECF
[Página](https://ajuda.alterdata.com.br/display/WCONT/SPED+ECF) — `Declarações Digitais › SPED ECF` (configurar antes)
- Obrigadas: todas as PJ, inclusive imunes/isentas, exceto Simples Nacional, órgãos públicos/autarquias/fundações e inativas no ano. Prazo: último dia útil de julho.
- Empresa, consolidada, período, tipo ECF (SCP), **Original/Retificadora** (+ recibo anterior), situação especial, centro de custo, diretório; **Aplicar configuração para mais empresas** ⚠️.
- **Avançar** › tributação (forma, apuração anual/trimestral, regime, **Tipo de escrituração** Contábil ou Livro Caixa, estoque), parâmetros complementares › **Processar** › **Escrituração** para corrigir.
- Abas: Informações da empresa; Plano de Contas e Mapeamento (referencial, J050); Saldo das Contas; L100, L210, L300; e-Lalur/e-Lacs (ajuste só no módulo Lalur/Lacs); IRPJ e CSLL; Lucro Presumido; Livro Caixa (exige nível do disponível); Imune e Isenta; Informações econômicas (X390, X430); Y612, Y570, Y600, Y730.
- **Importar Retenções** (do Fiscal): período › **Configurar Registro Y570** (códigos de receita) › **Processar**. Confirmação para substituir dados do período: **Sim** sobrescreve ⚠️, **Não** cancela. Mensagens: "Existe lançamento sem o código da receita vinculado, isso impede a validação da ECF. Favor verifique!" e "Usuário não tem permissão ao WFISCAL. Favor Verifique!". Registra na Auditoria (Exp/Imp).
- Y600: importar do INSS ou **Adicionar**; precisa de folhas processadas.
- Fim: **Gerar Arquivo**.
- [ECF 2014/2015](https://ajuda.alterdata.com.br/display/WCONT/SPED+ECF+Layout+1): leiaute 1, mesmas telas.

### DeRE (regimes específicos de IBS/CBS)
[Página](https://ajuda.alterdata.com.br/display/WCONT/Gerar+DeRE) — `Declarações Digitais › DeRE` (ou pesquisar "DeRE" na busca do topo)
- Para serviços financeiros, planos de saúde, funerários e de saúde animal, concursos de prognósticos. Sempre pela **matriz** (raiz do CNPJ).
- Ordem: **D-1001** Perfil Tributário (precisa ser aceito) › **D-1011** Plano de Contas › **D-1101** Balancete mensal (retorno D-9101), **D-1106** Aplicações Financeiras (retorno D-9106), **D-2101** Títulos; fechamento D-1199. Retorno D-9001 em Detalhes › XML do Retorno.
- **Central** (status, XMLs, **Atualizar**), **Credenciais de acesso API**, **Certificados** por empresa.
- ⚠️ Configurar contas **por empresa** (em vez de por plano) é **irreversível**.
- **Atalhos:** **`Alt+B`** Ajustes em bloco (D-1011) · **`F2`** pesquisar código de tributação · **`Alt+N`** Enviar ⚠️ transmite · **`Alt+X`** Excluir Evento ⚠️.
- Reenvio substitui o envio anterior inteiro; no balancete avisa que é retificação. **Salvar rascunho** só antes do primeiro envio (D-1001/D-1011).

### LCDPR (produtor rural)
[Página](https://ajuda.alterdata.com.br/display/WCONT/LCDPR) — `Declarações Digitais › LCDPR` › produtor/propriedade › **Confirmar** (configurar antes)
- Abas: produtores, dados da propriedade, participantes, imóveis, **Configurar contas (Q100)**, Plano de Contas, **Lançamento**, **Importação** (Excel/TXT com leiaute), Relatórios.
- Lançamento: **Novo** (lote **Novo** ou **Abrir**), **Editar**, **Edição em Bloco**, ⚠️ **Excluir**; **Atualizar** efetiva o lote (sem isso o saldo não conta). Alterações refletem no movimento contábil ⚠️. Não consulta antes de 2019.
- **Gerar LCDPR**.

### Outras (uma linha cada)
- [MANAD](https://ajuda.alterdata.com.br/display/WCONT/MANAD): arquivo da folha para a fiscalização previdenciária; finalidade 61/62/90; blocos I e K200 (rubricas todas integradas).
- [IN 86/2001](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26526435): arquivos contábeis para o SINCO da Receita.
- [IBGE](https://ajuda.alterdata.com.br/display/WCONT/Gerar+IBGE) — `IBGE › Geração IBGE`: PAS e PAC em CSV.
- [BACEN](https://ajuda.alterdata.com.br/display/WCONT/BACEN): XML COS 4010 (mensal) e 4016 (semestral) para reguladas.
- [SPED Construtora](https://ajuda.alterdata.com.br/display/WCONT/SPED+Construtora): bloco F200, imobiliárias no presumido cumulativo.
- [DIRF Cartão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26526444): baixa dados das operadoras com as credenciais do cliente; ⚠️ excluir estabelecimento apaga os valores de todos os anos.
- [DIOPS ANS](https://ajuda.alterdata.com.br/display/WCONT/DIOPS+ANS): operadoras de saúde; módulo à parte; envia documentos à ANS ⚠️.
- [DIPJ](https://ajuda.alterdata.com.br/display/WCONT/DIPJ): declaração antiga (fichas 04A a 61A, arquivo `.SRF`); só para consulta de histórico (*observação minha:* foi substituída pela ECF).

---

## 11. O que não está neste bloco

Páginas citadas mas ausentes aqui (procurar nos outros guias ou na ajuda): campos detalhados de **Lançamentos**, passo a passo do **Balancete** comum, cadastro do **Plano de Contas** (PHD), Configurar Departamento Pessoal / Escrita Fiscal / Financeiro, Recuperar/Alinhar/Apagar lançamentos, Gerar ECD, Importação Personalizada bancária.

Páginas só de índice ou roteiro: [Primeiros Passos](https://ajuda.alterdata.com.br/display/WCONT/Primeiros+Passos), [Realizar Cadastros](https://ajuda.alterdata.com.br/display/WCONT/Realize+os+cadastros), [Efetuar Movimentos](https://ajuda.alterdata.com.br/display/WCONT/Movimentos), [Gerar Relatórios Contábeis](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=13312957), [Cadastros](https://ajuda.alterdata.com.br/display/WCONT/Cadastros).

---

## Atalhos e teclas

| Tecla | Tela | O que faz | Link |
|---|---|---|---|
| **`Insert`** | Lançamentos › Novos (lote) | novo lançamento | [Criar Lançamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524676) |
| **`Insert`** | Lançamento Simplificado | novo lançamento | [Simplificado](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524680) |
| **`Delete`** | lote e simplificado | exclui o lançamento posicionado ⚠️ | [Criar Lançamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524676) |
| **`Tab`** | digitação do lote | muda de campo (padrão) | [Opções](https://ajuda.alterdata.com.br/display/WCONT/Configure+o+Sistema) |
| **`Enter`** | digitação do lote | muda de campo, se a opção estiver marcada | [Opções](https://ajuda.alterdata.com.br/display/WCONT/Configure+o+Sistema) |
| **`F6`** | Concilia Fácil | Não conciliado | [Concilia Fácil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=273286736) |
| **`F7`** | Concilia Fácil | Conciliado | [Concilia Fácil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=273286736) |
| **`F8`** | Concilia Fácil | Pendente | [Concilia Fácil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=273286736) |
| **`Shift` + setas** | Concilia Fácil | seleciona várias linhas | [Concilia Fácil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=273286736) |
| **`Enter`** | Conciliação bancária › Alterdata IA | envia a mensagem | [Conciliação Bancária](https://ajuda.alterdata.com.br/display/WCONT/Conciliacao+Bancaria) |
| **`Enter`** | Notas Explicativas | confirma o Ano | [Notas](https://ajuda.alterdata.com.br/display/WCONT/Notas+Explicativas) |
| **`F2`** | DeRE › Ajustes em bloco | pesquisa código de tributação | [DeRE](https://ajuda.alterdata.com.br/display/WCONT/Gerar+DeRE) |
| **`Alt+B`** | DeRE › Plano de Contas (D-1011) | Ajustes em bloco | [DeRE](https://ajuda.alterdata.com.br/display/WCONT/Gerar+DeRE) |
| **`Alt+N`** | DeRE | Enviar à Receita ⚠️ | [DeRE](https://ajuda.alterdata.com.br/display/WCONT/Gerar+DeRE) |
| **`Alt+X`** | DeRE | Excluir Evento ⚠️ | [DeRE](https://ajuda.alterdata.com.br/display/WCONT/Gerar+DeRE) |

Gestos de mouse citados: duplo clique abre o lançamento (Abrir, Consulta de Movimentos, Balancete Dinâmico); botão direito › **Excluir Lançamentos** (lote); botão direito › status (Conciliação de Lançamentos).

Confirmações por palavra digitada: `CONFIRMA` (Apagar Lote; Recuperar Lançamentos Automáticos), `CONFIRMO` (excluir centro de custo em bloco), `Confirma` (Substitui Contas com diferença de obrigatoriedade). ⚠️ O robô não deve digitar nenhuma sem pedido expresso do Vitor.
