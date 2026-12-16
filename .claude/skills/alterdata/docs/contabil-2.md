# Alterdata Contábil: guia da ajuda oficial (segunda metade)

Resumo de 74 páginas da ajuda: lançamentos e lote, encerramento, balancete, balanço, DRE, razão e livros,
conciliação bancária, manutenção que apaga dados, integrações, plano de contas, LALUR e declarações digitais.
**Não está nestas páginas:** Consulta de Movimentos, Ajustes em bloco, conciliação manual (**`F7`**), o Razão padrão,
o Diário padrão, a tela Localizar geral e o cadastro completo do Plano de Contas (aqui só há referências a eles).
As linhas **Robô:** são sugestões deduzidas da ajuda; confirme na tela (pedido `olhar`) antes de programar.

## Índice

1. [Lançamentos e lote](#lançamentos-e-lote)
2. [Cadastros que alimentam o lançamento](#cadastros-que-alimentam-o-lançamento)
3. [Manutenção de lançamentos (apaga ou reescreve)](#manutenção-de-lançamentos-apaga-ou-reescreve)
4. [Encerramento do exercício](#encerramento-do-exercício)
5. [Balancete](#balancete)
6. [Razão, caixa, diário e termos](#razão-caixa-diário-e-termos)
7. [Balanço](#balanço)
8. [DRE e demonstrativos](#dre-e-demonstrativos)
9. [Conciliação bancária e de títulos](#conciliação-bancária-e-de-títulos)
10. [Integração (Central Integração, Central eContador, Rotinas Automáticas)](#integração)
11. [Plano de contas e empresa](#plano-de-contas-e-empresa)
12. [Exportar, imprimir, enviar e editar relatórios (RTM)](#exportar-imprimir-enviar-e-editar-relatórios-rtm)
13. [Centro de custo](#centro-de-custo)
14. [LALUR/LACS e LC 224/2025](#lalurlacs-e-lc-2242025)
15. [Declarações digitais](#declarações-digitais)
16. [Carnê Leão](#carnê-leão)
17. [Usuários, auditoria e páginas gerais](#usuários-auditoria-e-páginas-gerais)
18. [Atalhos e teclas](#atalhos-e-teclas)

---

## Lançamentos e lote

### Lançamento em Lotes
[Lançamento em Lotes](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-em-lotes)

- **Menu:** `Lançamentos › Novos` › selecionar **Empresa** › **Ok** › descrever o **nome do lote**.
- Lote é um grupo de lançamentos (ex.: folha do mês, despesas do mês). Serve só para organizar e consultar: relatórios, livros e encerramento tratam cada lançamento isoladamente. A Alterdata recomenda trabalhar com lote.
- A mesma tela serve para cadastrar e dar manutenção em lançamentos e para cadastrar e **liberar** lote.
- Três jeitos de abrir um lançamento novo:
  - botão **Novo**;
  - clique com o botão **esquerdo** na tela › **Novo Lançamento**;
  - tecla **`Insert`**.
- Depois: preencher › **Gravar** › **Liberar** (libera o lote).
- **Atalhos:** **`Insert`** = novo lançamento.
- **Robô:** o fluxo da ajuda termina em **Liberar**, não só em Gravar. Ao entrar por `Lançamentos › Novos`, conferir se o lote ficou liberado (lançamento aberto pode ser perdido pelo Recuperador de Lançamentos, ver adiante).

### Tela de lançamento (campos)
[Lançamentos](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-em-lotes/lancamentos)

- **Menu:** `Lançamentos › Novos` › empresa › **Ok** › **Novo**.

| Campo | Comportamento |
|---|---|
| **Data** | Data do lançamento. Repete sozinha se marcado **Repete a data na digitação do Lote** (`Configurações e Manutenções › Configurar Opções`, aba **Geral**). |
| **Localização Física** | Preenchida pelo sistema; só habilita com **Incluir localização Física nos lançamentos** (mesma aba Geral). |
| **Lanc. Automático** | Preenche os demais campos, menos **Documento**. Só habilita se a empresa trabalha com lançamento automático (cadastro no PHD). |
| **Conta devedora** / **Conta Credora** | Contas do débito e do crédito. |
| **Histórico Padrão** | Complemento só se o histórico tiver **Tem Complemento da Descrição? = Sim** (`Cadastros › Histórico Padrão`). |
| **Documento** | Número do documento de origem (ex.: CHQ 365, NF 1234). Os cheques saem em `Livros e Relatórios › Cheques Emitidos`. |

- Botão final: **Gravar**.
- **Aviso:** digitar no Histórico Padrão um **código que não existe** abre uma pergunta se deseja criar; **Sim** abre o cadastro.
- **Robô:** antes de responder **Sim** a uma Confirmação durante a digitação, saber qual é a pergunta: um código de histórico errado oferece **criar histórico novo**. Se o histórico não aceita complemento, o texto livre não entra: conferir na tela antes de gravar.

### Lançamentos múltiplos (2ª, 3ª e 4ª fórmula)
Mesma [página de Lançamentos](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-em-lotes/lancamentos).

- **Menu:** `Lançamentos › Novos › Novo › Múltiplos`.
- Fórmulas: **2ª** = 1 débito para vários créditos; **3ª** = vários débitos para 1 crédito; **4ª** = vários débitos para vários créditos.
- Campos: **Data**, **Total Geral**, **Documentos**, **Localização Física**, **Conta devedora**, **Conta Credora**, **Histórico Padrão**. **Lanc. Automático** fica desabilitado.
- **Gravar só habilita** quando débitos e créditos somam o **Total Geral**. Sem o Total Geral preenchido, não habilita mesmo com débito igual a crédito.
- A ajuda descreve os campos de conta com os papéis trocados (devedora/credora); valer o rótulo da tela.
- **Robô:** preencher o Total Geral primeiro e esperar o **Gravar** habilitar; se não habilitar, a soma não fecha.

### Lançamento Simplificado
[Lançamento Simplificado](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-simplificado)

- **Menu:** `Lançamentos › Novos` › empresa › **Ok**. Usado quando o cadastro da empresa diz que ela não trabalha com lote.
- Tela mais simples: sem identificação de lote e sem totais de crédito e débito. Por dentro, os lançamentos viram um lote com o nome da data (ex.: "Lote agosto de 2016").
- Novo: **Novo**, clique esquerdo › **Novo Lançamento**, ou **`Insert`**. Depois **Gravar**.
- Opcional: aba **Principal › Liberar** para passar os lançamentos ao movimento contábil. A ajuda remete à página "Lançamentos Temporários" (fora deste bloco).
- **Robô:** a tela depende do cadastro da empresa: detectar se pediu nome de lote ou não antes de digitar.

---

## Cadastros que alimentam o lançamento

### Lançamento Automático (padrão)
- [Criar Lançamento Automático](https://ajuda.alterdata.com.br/wcont/realizar-cadastros-contabil/criar-lancamento-contabil/criar-lancamento-automatico-contabil), [Cadastrar Lançamentos](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/realizar-cadastros/cadastrar-lancamentos-contabil) e [Cadastrar Lançamentos Automáticos](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/realizar-cadastros/cadastrar-lancamentos-automaticos).
- **Menu:** `Cadastros › Lançamento Automático`.
- Guarda débito, crédito e histórico padrão; no movimento informa-se só o código, a data, o valor e o complemento.
- **Pré-requisito:** opção **Trabalha com Lançamentos Automáticos** no Cadastro de Empresas do Pack (`Complementar › Informações para o Contábil`).
- Cadastro do grupo: **Novo** › nome e **tipo do lançamento** › opcional **Não apresentar movimentos deste lançamento na Conciliação de Fornecedores** e aba **Observações** › **Gravar**.
- Itens: selecionar o lançamento › menu **Lançamentos** › **Novo** (Novo Cadastro) › configurar › **Gravar**.
- Manutenção: **Localizar** (lupa) › pesquisar › **Selecionar**; **Abre o Cadastro**; **Excluir o Cadastro** (confirmar); **Visualiza Impressão**; **Imprime** (confirmar).

### Lançamentos Fixos
[Cadastrar Lançamentos Fixos](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/realizar-cadastros/cadastrar-lancamentos-fixos)

- **Menu:** `Lançamentos › Lançamentos Fixos` › empresa › **Novo** › configurar › **Gravar**.
- Para valores iguais todo mês (ex.: aluguel): guarda crédito, débito, histórico **e valor**.

### Rateio automático (centro de custo)
- [Cadastrar Rateio Automático](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/realizar-cadastros/cadastrar-rateio-automatico): `Cadastros › Rateio Automático › Novo` › código e nome › **Gravar** › **Rateios › Novo** › **Gravar**. Só para empresas com centro de custo.
- [Vincular Rateios](https://ajuda.alterdata.com.br/wcont/realizar-cadastros-contabil/cadastrar-rateio-automatico-do-centro-de-custo/vincular-rateios): no rateio, **Rateios › Novo** › **Plano de Centro de Custo**, **Centro de Custo**, **Percentual** › **Gravar**. Também **Editar**, **Excluir** (confirmar) e **Relatórios**.

---

## Manutenção de lançamentos (apaga ou reescreve)

**Robô:** nada desta seção deve rodar sem pedido explícito do Vitor, com backup conferido.

### ⚠️ Apagar Lançamentos em Bloco
[Apagar Lançamentos em Bloco](https://ajuda.alterdata.com.br/wcont/efetuar-manutencoes-contabil/configurar-lancamentos/apagar-lancamentos-em-bloco)

- **Menu:** `Lançamentos › Lançamentos › Apagar Lançamentos em Bloco` (como a ajuda descreve: aba Lançamentos, menu Lançamentos).
- Ler a mensagem › digitar **Confirma** › **Ok** › **Empresa** › **Total** (apaga todo o movimento, empresa fica como recém-cadastrada) ou **Período** (informar datas) › **Apagar**.
- ⚠️ **Irreversível**: a ajuda diz que não há como restaurar.
- **Robô:** não é o "alterar em lote" das rotinas. Nunca digitar "Confirma" em tela com esse título.

### ⚠️ Apagar Lançamentos de Partida Simples
[Apagar Lançamentos de Partida Simples](https://ajuda.alterdata.com.br/wcont/efetuar-manutencoes-contabil/configurar-lancamentos/apagar-lancamentos-de-partida-simples)

- **Menu:** `Manutenção › Lançamentos › Apagar Lançamentos de Partida simples`.
- Apaga os lançamentos de partida simples (os que não têm o par conta de débito e conta de crédito). Empresa › digitar **Confirma** (aviso de integração com a Escrita Fiscal) › **Ok** › digitar **Apagar Lançamentos** › **Ok**.
- Em empresa com integração automática com a Escrita Fiscal, os lançamentos criados por ela não são apagados.
- ⚠️ Só volta por backup.

### ⚠️ Recuperador de Lançamentos
[Recuperar Lançamentos](https://ajuda.alterdata.com.br/wcont/efetuar-manutencoes-contabil/configurar-lancamentos/recuperar-lancamentos)

- **Menu:** `Manutenção › Lançamentos › Recuperador de Lançamentos` › empresa › **Concluir** › confirmar.
- Para quando a tabela de lote foi apagada ou danificada.
- ⚠️ Ao recuperar as descrições, **os lançamentos abertos são perdidos**.

### ⚠️ Alinhar Lançamentos
[Alinhar Lançamentos](https://ajuda.alterdata.com.br/wcont/efetuar-manutencoes-contabil/configurar-lancamentos/alinhar-lancamentos)

- **Menu:** `Manutenção › Lançamentos › Alinhar Lançamentos` › telas com **Avançar**/**Voltar** › **Concluir**.
- Reorganiza códigos internos e a ordem de débitos e créditos.
- ⚠️ **Não pode ser interrompido**. Com erro ou queda de energia: reiniciar o computador, restaurar backup, reinstalar a base e alinhar de novo.
- **Robô:** não usar "cancelar pedido" no meio, nem deixar o robô reiniciar durante o processo.

### ⚠️ Conciliação de Partida Simples
[Conciliar Partida Simples](https://ajuda.alterdata.com.br/wcont/efetuar-manutencoes-contabil/configurar-lancamentos/conciliar-partida-simples)

- **Menu:** `Manutenção › Lançamentos › Conciliação de Partida Simples` › empresa › **Filtra por período** › **Conciliar por** › **Ok**.
- Transforma partida simples em dobrada (SPED não aceita partida simples). A ajuda aconselha backup antes.
- Critérios: **Lote** (agrupa em lote os de mesma data cuja soma de débito e crédito é igual), **Data e Valor**, **Número do Documento** (mesma data e valores de débito e crédito).
- Não confundir com a conciliação manual (**`F7`**) das contas a pagar.

---

## Encerramento do exercício

### Encerramento do Exercício
[Encerramento do Exercício](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/encerramento-do-exercicio)

- **Menu:** `Lançamentos › Encerramento de Exercício › Encerramento de Exercício`.
- Zera receitas e despesas e leva o resultado ao Patrimônio Líquido. Normalmente no último dia do ano; algumas empresas encerram por trimestre.
- Passos:
  1. **Avançar** (há uma mensagem para ler) › selecionar a empresa. As contas de **lucro, prejuízo e apuração** vêm preenchidas se estiverem no cadastro; senão, escolher à mão.
  2. **Avançar** › **data de encerramento** e **histórico padrão**.
  3. Opcional: **Gravar data de encerramento como data de fechamento da empresa**.
  4. **Concluir** › confirmar.
- Resultado: um **lote** com o encerramento e a apuração do resultado.
- ⚠️ Zera contas e cria lançamentos. Com a opção de data de fechamento, o sistema **bloqueia inclusão, edição e exclusão** de lançamentos com data anterior ao encerramento.
- **Robô:** só com ordem do Vitor. Se um lançamento, edição ou lote em período antigo for recusado, suspeitar da data de fechamento da empresa. Esta ajuda não descreve como desfazer o encerramento.

### Encerramento Simulado
[Encerramento Simulado](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/encerramento-simulado)

- **Menu:** `Lançamentos › Encerramento de Exercício › Encerramento Simulado`.
- Apura o resultado do período **sem zerar** receitas e despesas (ex.: lucro real trimestral, com balanço trimestral e anual).
- Passos: botão de seleção da empresa › data › **Ok** › contas **Resultado** (passivo, recebe o resultado) e **Receita / Despesa** (do nível das transitórias, contrapartida) › histórico padrão › **Ok** › confirmar.
- ⚠️ Grava um **lote** com a apuração.

---

## Balancete

### Balancete
[Gerar Balancete](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/gerar-relatorios-contabeis-contabil/gerar-balancete-contabil)

- **Menu:** `Livros e Relatórios › Balancete › Balancete`.
- Mostra ativo, passivo, receitas e despesas.

| Tipo | O que sai |
|---|---|
| **Analítico** | Todas as contas movimentadas no mês, na ordem do plano. |
| **Sintético** | Só contas sintéticas (títulos). |
| **Anual** | Movimento das contas no ano. |
| **Por Centro de Custo** | Abre seleção de centros; consolidado ou um balancete por centro. |
| **Por Subconta** | Subcontas movimentadas no mês (abre seleção). |
| **Por Conta** | Contas com total por grupo. |
| **Susep** | Gera arquivo Susep (pede o local). |

- Campos: **Código da empresa**, **Período**, **Nível** (o nível do Plano de Contas no PHD).
- Opcional: **Balancete estampado no diário** (cabeçalho com **Livro** e **Página**), número do **Livro**, **Nr. Páginas**.
- **Opções do balancete** e **Mais Opções** (cálculo e impressão). Em Mais Opções, **Centro de Custo** mostra sob cada conta analítica os centros, saldos e a **Diferença entre Saldos (Δ)**; só em Analítico, Por Conta e Por SubConta; desabilita opções incompatíveis; consolidado exige o mesmo plano de centro de custo.
- Final: escolher a ação › **Concluir**.
- ⚠️ **Nr. Páginas**: ao passar do limite escolhido (ex.: 250) a contagem recomeça em 1, e o número de página no **cadastro da empresa e no livro é alterado**.
- ⚠️ **No Cliente** envia o relatório ou e-mail ao cliente (eContador).
- **Robô:** para conferência, não marcar **estampado no diário** nem **No Cliente** (sugestão: assim não se mexe na numeração nem se envia nada).

### Balancete Orçamentário
[Gerar Balancete Orçamentário](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-balancetes-contabil/gerar-balancete-orcamentario)

- **Menu:** `Livros e Relatórios › Balancete › Balancete Orçamentário`. Compara o orçado (`Cadastros › Orçamento`), o lançado e o saldo no fim do período. Com **Por Centro de Custos**: tipo, centros e opção de impressão.

### Balancete anual por centro de custo
[Gerar Balancete Anual por Centro de Custo](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-balancetes-contabil/gerar-balancete-anual-por-centro-de-custo)

- **Menu:** a ajuda manda usar `Livros e Relatórios › Balancete › Balancete Orçamentário` (parece erro da página; conferir na tela). Empresa › **Avançar** › **Sintético** ou **Analítico** › configurar › **Concluir**.

### Balancete em outras moedas
[Gerar Balancete em Outras Moedas](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-balancetes-contabil/gerar-balancete-em-outras-moedas-contabil)

- **Menu:** `Livros e Relatórios › Balancete › Balancete em outras Moedas`. Pré-requisito no PHD: indexador com cotação do ano, indexador no plano (aba **Conversão para outras Moedas**) e, por conta, aba **Conv. outras Moedas** com **Método de Conversão** (**Histórico**, **Corrente**, **Média**). Tipos Sintético, Analítico ou Anual (com **Balancete de Acumulados do Exercício**); tela de tradução com **Novo** (apaga o digitado), **Salvar**, **Abrir**.

---

## Razão, caixa, diário e termos

### Razão Personalizado
[Gerar Livro Razão Personalizado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-livro-razao/gerar-livro-razao-personalizado)

- **Menu:** `Livros e Relatórios › Razão › Razão Personalizado` › empresa (**Livro** e **Página** vêm do cadastro, editáveis) › **Avançar** › **Período** e opções de impressão › ação › **Concluir**.
- Razão de conta usando RTM próprio.
- Campos disponíveis para o leiaute (FieldName): `CdChamada` (código de chamada), `NmConta`, `CdClassInterna`, `CdClassExterna`, `CdChamadaCCusto`, `CdCPartida` (contrapartida), `VlSaldoAnterior`, `vlDebito`, `vlCredito`, `VlMovimento`, `VlSaldoDiario`, `CdLote`, `vlLancamento`, `DsHistorico`, `dsDocumento`, `dtLancamento`, `VlSaldoLanc`, `VlSaldoLancAcum`, `vlTotalPorContaDebito`, `vlTotalPorContaCredito`.
- **Robô (sugestão):** um RTM de razão com contrapartida, lote, documento e saldo acumulado pode ajudar a conferência; hoje o robô exporta pela Consulta de Movimentos.

### Livro Caixa
[Gerar Livro Caixa](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/gerar-relatorios-contabeis-contabil/gerar-livro-caixa)

- **Menu:** `Livros e Relatórios › Caixa › Caixa` › empresa › **Avançar** › **Período**; **Tipo** = **Movimento de Caixa** (lançamentos das contas do disponível) ou **Resumo de Caixa** (entradas e saídas por conta) › **Avançar** › impressão › **Concluir**.
- Opções: **Layout Compacto com saldo Diário** (marcada, não imprime o saldo diário; só em Movimento de Caixa) e **Imprimir conta com saldo anterior** (Resumo de Caixa ou pelas Opções).
- Personalizado, com RTM: [Livro Caixa Personalizado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-livro-caixa-contabil/gerar-livro-caixa-personalizado), `Livros e Relatórios › Caixa › Caixa Personalizado`.

### Diário personalizado
[Gerar Livro Diário Personalizado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-livro-diario/gerar-livro-diario-personalizado): `Livros e Relatórios › Diário › Diário Personalizado` › seguir as telas › **Concluir**.

### Termos de Abertura e Encerramento
- [Termos Personalizado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/emitir-termos-de-abertura-e-encerramento/termos-de-abertura-e-encerramento-personalizado): `Livros e Relatórios › Termos › Termos de Abertura e Encerramento Personalizado` › empresa, **Período de apuração dos livros**, livros e tipos de termo, sócios, layouts nas abas **Livro Razão**, **Livro Diário**, **Livro Caixa**. Emitir **depois** de imprimir os livros, para o número das páginas sair certo.
- Texto padrão editável em `Livros e Relatórios › Termos › Emitir Termos de Abertura e Encerramento › Layout`, com variáveis em maiúsculas (lista na página do [Demonstrativo Programado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-demonstracao-de-resultado/cadastrar-demonstrativo-programado): livro/folhas, empresa, contador, assinatura, sócios).

---

## Balanço

[Gerar Balanço](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/gerar-relatorios-contabeis-contabil/gerar-balanco)

- **Menu:** `Livros e Relatórios › Balanço`.
- Passos: **Tipo de Relatório** › **Avançar** › **Empresa** (Livro e Página do cadastro; opção **Seleciona Todos(as)**) › **Avançar** › **Data** de emissão, **Moeda**, **Níveis** › **Avançar** › opções › **Avançar** › ação › **Concluir**.
- Tipos: **Sintético**, **Analítico** (contas movimentadas ou com saldo), **ITG** (micro e pequena empresa; ativo à esquerda e passivo à direita; pede as contas na própria tela), **Personalizado** (outro leiaute). Em Sintético e Analítico: **Desconsiderar contas de compensação**.
- Aconselha-se emitir **depois do encerramento**. Encerrado, ativo e passivo têm de ser iguais; senão o balanço mostra mensagem de diferença.
- Ao entrar, abre uma **janela com os modelos** (`Balanço_CreditoVermelho_DebitoAzul.rtm`, `Balanço_HachuradoAzul.rtm`, `Balanço_HachuradoCinza.rtm`, `Balanco_ITG_1000_HachuradoCinza.rtm`). A escolha fica lembrada; **Não exibir novamente** é por usuário.
- Variáveis do texto de fechamento: `<VALOR>`, `<DATA>`, `<CONTADOR,30,C>`, `<CRC>`, `<TIPO>`, `<EXTENSO,01,20>`, `<SOCIO1,30,E>`, `<PROFSOCIO1,30,E>`, `<RESULTADO>` (só demonstrativo). Alinhamento: E, D, C.
- **Robô:** prever a janela de modelos na entrada (pode ou não aparecer, conforme o usuário) e o modelo lembrado da vez anterior.

---

## DRE e demonstrativos

### Demonstração de Resultado
[Demonstrar Resultado do Exercício](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/gerar-relatorios-contabeis-contabil/demonstrar-resultado-do-exercicio)

- **Menu:** `Livros e Relatórios › Demonstração de Resultado › Demonstração de Resultado` › empresa › **Avançar**.
- Vale depois do encerramento ou como prévia.
- Tela 1: **Período**, **Tipo do Relatório**, **Demonstrativo Programado** e **Tamanho da Fonte** (só no tipo Programado), **Título**, **Margens** (matricial: maior que 0 até 27), **Nr. de Páginas** (⚠️ mesma regra de recontagem do balancete).
- Aba **Opções** (principais): **Desprezar Encerramento de Exercício**, **Imprime Resumo do resultado**, **Imprime código das contas**, **Imprime exercício anterior**, **Não imprime linha com resultado zerado** (Programado), **Quebra de página níveis Receitas/Despesa**, **Consolida saldos** (2+ empresas, matriz e filial), notas explicativas, **Imprime Texto de Fechamento**, **Demonstração estampada no Diário** (numera páginas só ao imprimir).
- **Tipo de Impressão** Gráfico/Matricial; **Tipo de Operação** **Visualizar**, **Imprimir** (direto) ou **No cliente** (⚠️ envia).
- Abas **Texto de Fechamento** (termo padrão `DRE_Fechamento.rtm`; sócios) e **Sócio Contador**.
- **Mensagem:** "Não existe movimento no período informado para a empresa X. Deseja emitir o relatório mesmo zerado ?" (**Sim/Não**), só em sintética e analítica.
- **Robô:** em empresa já encerrada, marcar **Desprezar Encerramento de Exercício** (sem isso o resultado tende a sair zerado, dedução). Usar **Visualizar**.

### DRE personalizada
- [Gerar DRE Personalizado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-demonstracao-de-resultado/gerar-dre-personalizado): `Livros e Relatórios › Demonstração de Resultado › Demonstração de Resultado Personalizado` › **Avançar** › **Modelo do DRE** (opção **Não imprimir linhas com resultado zerado**), coluna **Operação** (Positivo, Negativo, =) › empresa › período. **Imprimir exercício anterior** só em período anual (RTMs `RelDRESintetico.rtm`/`RelDREAnalitico.rtm`); aviso: RTM não compatível com a opção.
- [Configurar DRE](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-demonstracao-de-resultado/gerar-dre-personalizado/configurar-dre): botão **Configurar DRE** na mesma tela; **Novo Cadastro**, opção **Atribuir valores considerando apenas código em contas com a mesma classificação interna**, leiautes sintético/analítico; **Duplicar**.
- [DRE - Detalhe](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-demonstracao-de-resultado/gerar-dre-personalizado/configurar-dre/dre-detalhe): vincula contas a cada linha, com **Operador**.
- [Vincular DRE ao Plano de Contas](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-demonstracao-de-resultado/gerar-dre-personalizado/configurar-dre/vincular-dre-ao-plano-de-contas): **Vincular Plano de Contas › Novo** › plano › **Gravar**.

### Demonstrativo Programado (fórmulas)
[Cadastrar Demonstrativo Programado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-demonstracao-de-resultado/cadastrar-demonstrativo-programado)

- **Menu:** `Livros e Relatórios › Demonstração de Resultado › Cadastro de Demonstrativo Programado` › **Novo Cadastro** › **Descrição**, quadro **Fórmula**, contas e empresas › **Gravar**.
- Fórmulas entre `< >`, maiúsculas: `<SD 2345>` (saldo da conta pelo código de chamada), `<MV ...>` (movimento), `<SD 00203[0001] + SD 00203[0002]>` (consolida empresas), `N` antes de constante (`<SD 00203 * N 100>`), `<ST>` subtotal, `<TG>` total geral.
- Outras: `TOTDEBITO`, `TOTCREDITO`, `SDANT`, `VLDEB`, `VLCRED`, `ABS`, `POSITIVO`, `NEGATIVO`, `CP`, `NMCONTA`, `RESULTADO`, `CORIGEM`/`SORIGEM`, `SALTOPAGINA`, `TITULO`, `DIAINI`/`MESINI`/`ANOINI`, `DIAFIM`/`MESFIM`/`ANOFIM`, `MESINIEXTENSO`/`MESFIMEXTENSO`.

---

## Conciliação bancária e de títulos

Tudo em `Lançamentos › Conciliação Bancária` (selecionar empresa e filtrar). A conciliação manual por **`F7`** não aparece nestas páginas.

### Preparação
- [Cadastrar Banco](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-movimentos-bancarios-contabil/cadastrar-banco): `Arquivos › Tabelas › Bancos` › **Novo Cadastro** › código, nome, **diretório de arquivos do banco** › **Gravar**. Há Localizar, Abre o Cadastro, Exclui o Cadastro, Visualizar, Imprime.
- [Configurar Contas](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-movimentos-bancarios-contabil/configurar-contas-contabil): `Arquivos › Tabelas › Configuração das Contas` › empresa › **Novo Cadastro** › **Código da Conta Contábil**, tipo de arquivo (opcional **Personalizado**) › **Gravar**.
- [Importação Personalizada](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-movimentos-bancarios-contabil/configurar-importacao-personalizada): `Arquivos › Tabelas › Configurar Importação Personalizada` › **Novo** › nome/descrição › **Gravar**; **Opções › Configurar / Importar / Exportar** (leva o leiaute para outra conta); **Relatórios**.
- [Sincronismo](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-movimentos-bancarios-contabil/sincronizar-lancamentos): `Arquivos › Tabelas › Sincronismo` › banco › **Novo Cadastro** › código, nome do histórico, posição inicial/final no extrato, ação:
  - **Conciliar** (concilia sozinho; exige histórico e posições);
  - **Desprezar** (ignora a linha);
  - **Lançar** (lança na contabilidade; exige lançamento automático, histórico e posições).

### Movimento bancário (extrato)
[Consultar Movimentos Bancários](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-movimentos-bancarios-contabil/consultar-movimentos-bancarios)

- Quadro **Movimento Bancário**: botão de **importar arquivo** lista os movimentos do banco.
- Regra a partir de uma linha: selecionar › **Novo** › histórico padrão › **Ok** › posições › Conciliar/Desprezar/Lançar › **Gravar**.
- **Lançar na contabilidade:** selecionar o movimento › botão **lançar** › **Novo Lote** ou **Abrir Lote** (selecionar o lote) › **Ok** › **Gravar**.
- Excluir movimento: selecionar › **Excluir** (lixeira) › confirmar.
- **Robô:** lançando a partir do extrato, usar **Abrir Lote** no lote "MOVIMENTO [ano]" já existente (regra da casa desde 04/12/2026) em vez de criar lote a cada vez. É um caminho possível para a pendência da aplicação BB (sugestão; o Vitor ainda vai ensinar).

### Movimento contábil dentro da conciliação
[Lançar Movimento](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-movimentos-bancarios-contabil/lancar-movimento-contabil)

- Quadro **Movimento Contábil › Novo Lançamento Contábil** › **Novo Lote** ou **Abrir Lote** › **Ok** › tela Lançamentos › **Gravar**.
- **Localizar** (lupa) › texto; **Editar** › **Gravar**; **Excluir** › confirmar.
- **Editar datas em bloco:** localizar › marcar › **Edição em Bloco** › data › **Gravar**.
- **Aviso:** havendo lançamento já conciliado entre os marcados, a tela oferece:
  - **Confirmar**: altera tudo e ⚠️ **desfaz a conciliação** dos já conciliados;
  - **Desconsiderar lançamentos conciliados**: altera só os não conciliados;
  - **Cancelar**: volta.
- **Robô:** nunca responder **Confirmar** aqui sem ordem; o seguro é **Cancelar** e relatar.

### Conciliação de títulos: baixas automáticas
[Lançar Baixas Automaticamente](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/conciliar-titulos/lancar-baixas-automaticamente)

- **Menu:** `Lançamentos › Conciliação de Títulos › Lançamento Automático` › **Novo** › tipo de movimentação, tipo de lançamento, lançamento automático › **Gravar**. Também **Editar**, **Excluir** (confirmar), **Visualizar**.

---

## Integração

### Central Integração
**Menu:** `Cadastros › Central Integração`. Alterar aqui muda como os próximos lançamentos são gerados.
**Robô:** usar para **diagnosticar** a origem de um lançamento errado; alterar só com ordem do Vitor.

#### Aba Dep. Pessoal
[Configurar Departamento Pessoal](https://ajuda.alterdata.com.br/wcont/realizar-cadastros-contabil/central-integracao/configurar-departamento-pessoal)

- Aba **Lançamentos**: lançamentos automáticos da integração com o DP, com **tipo de lançamento**, **evento** e códigos por **tipo de processo** (padrão ou por empresa/departamento). Campos: código do lançamento, contas de débito e crédito, centros de custo, código e texto do histórico. Dá para **Visualizar**, **Editar**, **Excluir** e gerar **Relatórios**.
- Aba **Rateio por Centro de Custo**: **Funcionário**, **Centro de custo**, **Período**, **Percentual**; Copiar, Importar, Exportar CSV/XLS.
- Aba **Configurações Gerais**: **Considera no mês inicial os valores de férias quebradas para a integração contábil**; **Considera para o contábil, eventos de acordo com o tipo de categoria e causa de demissão**.
- **Robô (sugestão):** quando a mesma verba da rescisão ou da folha cair sempre na conta errada (ex.: salário-família contra Salários a pagar) ou faltar, conferir aqui o lançamento automático do evento por tipo de processo.

#### Aba Empresas
[Configurar Empresas](https://ajuda.alterdata.com.br/wcont/realizar-cadastros-contabil/central-integracao/configurar-empresas)

- Pesquisa no canto superior direito (Código, Nome, CPF/CNPJ) › **Editar**.
- Aba **Escrita Fiscal**: **Integra com a contabilidade** (desmarcada, só **Código empresa de outro sistema**).
- **Integração Online › Integração automática**: libera **Início de utilização**, **Dia de notificação**, **Tipo de movimento** (ou **Todos**) e **Movimento SAT/NFC-e** (**Não aglutinar** ou **Diária**; separar lotes). Aglutinação diária ignora o desmembramento por meio de pagamento.

#### Aba Escrita Fiscal
[Configurar Escrita Fiscal](https://ajuda.alterdata.com.br/wcont/realizar-cadastros-contabil/central-integracao/configurar-escrita-fiscal)

- **Configurações Gerais:** lançamento líquido de NF (valor contábil menos ICMS, IPI, ST) e de ISS prestador e tomador (menos ISS, IRRF, CSLL, PIS, COFINS etc.); o que vai no **histórico** (número da nota, código e nome do cliente/fornecedor, duplicata, redução Z, código de operação, observações).
- **Outras configurações:** **Exporta número da nota no campo documento**; **Aglutinar os valores de ICMS** (não vale na online); **Atualizar descrição das contas de cliente/fornecedor** (⚠️ sobrescreve nomes de contas); **Soma multa e juros na baixa**; **Exportar CNPJ/CPF dos participantes** (para LCDPR). Ainda: lançamentos padrão de ISS tomador, ISS retido por data de pagamento ou emissão, conta única de cliente/fornecedor para ISS, outros débitos/créditos.
- **Formas de Pagamento:** **Novo** tipo de operação (à vista, a prazo, outros) e empresas › **Gravar**.
- **CFOP:** código › **Editar › Incluir** › **Tipo de Operação CFOP** + lançamentos de **Lançamento Contábil** e **Meio de pagamento** › **Gravar**; excluir pede confirmação.
- **Códigos de Serviços:** lançamento automático de ISS tomador por código.
- **Código de Operação:** abas **Lançamentos automáticos** e **Tipos de operação** (receitas, deduções, serviços).
- **Duplicatas:** exportar baixadas etc. por data de escrituração ou contábil; em aberto por vencimento ou emissão; lançamentos de baixa, desconto, multa/juros, em aberto (tomador) por tipo de nota; prazos de duplicata.
- **Tributos:** lançamentos de deduções, valores brutos (PIS, COFINS, IR, CSLL), créditos e retidos de PIS/COFINS (não valem na online), retenções por data de pagamento ou emissão; guias com **Provisão**, **Baixa**, **Multa**, **Juros** e complemento de histórico.
- **Fornecedores e Clientes** (empresas com conta individual): **Vinculação Contábil › Novo** (código, descrição, plano, Entrada/Saída/Ambos, níveis das contas, **Classificação única vinculada**); filtrar e editar fornecedor e cliente.

#### Aba Pack Financeiro
[Configurar Financeiro](https://ajuda.alterdata.com.br/wcont/realizar-cadastros-contabil/central-integracao/configurar-financeiro)

- ⚠️ **Bidirecional:** o que se altera aqui muda no sistema Financeiro e vice-versa.
- **Configurações Gerais:** **Integração** (e empresa contábil que recebe), data da apropriação (vencimento ou emissão), histórico (subcategoria, cliente/fornecedor), **Crédito**, incidências de títulos a pagar e a receber (juros, multa, retenções, desconto, Reforma Tributária; baixa e estorno).
- **Contas:** regra por conta financeira (empresa e conta de destino; baixa e estorno); **prevalece** sobre as subcategorias.
- **Subcategorias a receber** e **a pagar:** lançamentos automáticos por evento e empresa (contas de honorários nas a receber).

### Central eContador (importação)
[Central eContador](https://ajuda.alterdata.com.br/display/WCONT/Central+eContador)

- **Menu:** aba **Central eContador › Nova Consulta** (opcional: empresa › **Filtrar**) › coluna **Log › Mostrar** para o status. **Avaliar Recurso** é só pesquisa de opinião.
- Importa eEscriture (extratos bancários), movimentos do ERP4Me, ERPs de terceiros (ePlugin) e lançamentos simples; o sistema confere valores e contas e avisa onde ficaram os lançamentos.
- **Robô:** depois de importar, ler o Log antes de dar por feito.

### Rotinas Automáticas (agendamentos)
[Rotinas Automáticas](https://ajuda.alterdata.com.br/display/WCONT/Rotinas+Automaticas)

- **Menu:** aba **Rotinas Automáticas**; quadro **Agendamentos › Novo** › **Quando executar**, **Descrição**, **Tipo de Importação**, **Método de Importação** (**Por Período**: mês anterior ou atual; **Por Status**: Aguardando importação, Atualizado ou Ambos), **Gerar lote único**, **Descrição do lote contábil**, aba **Empresas** › **Gravar**.
- **Filtro** (tipo, **Mostrar encerrados**, texto) › **Ver** › **Editar**, **Excluir** (confirmar), **Iniciar agora** › **Está concluído**.
- Quadro **Em execução**: o que roda agora, em segundo plano (executado pela AVA). **Atividade recente**: verde = sucesso, vermelho = erro; **Detalhes**.
- **Robô:** lançamentos podem aparecer sem ninguém digitar; para saber a origem, olhar a Atividade recente.

---

## Plano de contas e empresa

O plano de contas se mantém no **Gerenciador Alterdata Pack (PHD)**. Este bloco só traz estes pontos:

- **Níveis, classificação interna e contas de encerramento:** `PHD › Cadastro › Plano de Contas` › plano › aba **Definição** › **Arquivo › Editar** › **Gravar** ([Configurar SPED ECF](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecf/configurar-sped-ecf), [Configurar Sped ECD](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/gerar-ecd-e-fcont/configurar-sped-ecd)).
- **Conta:** no plano, menu **Contas** › selecionar › **Abre o Cadastro**.
- **Plano referencial:** `PHD › Manutenção › Vincula Plano Referencial` › plano, referencial **ECF / ECD (A partir do leiaute 3)**, regime, nível e conta › **Vincular Classificação Referencial** › confirmar. Obrigatório para todas as analíticas com movimento; um vínculo por regime se o plano é compartilhado.
- **Importar plano:** `PHD › Manutenção › Importação Plano de Contas` › confirmar a mensagem › forma, opções (**Gerar código de chamada**, **Critica Plano de Contas**), arquivo › **Concluir**.
- **Empresa no Contábil:** `Cadastros › Empresas` › **Editar**: plano de contas, contador, **Gera SPED (ECD - Escrituração Contábil Digital)** (aba **Dados**), aba **SCP**, **Produtor Rural (Obrigados a gerar LCDPR)**.
- **Opções gerais:** `Configurações e Manutenções › Configurar Opções`, aba **Geral** (repetir data no lote, localização física).

---

## Exportar, imprimir, enviar e editar relatórios (RTM)

- Quase todo relatório termina em: escolher a ação › **Concluir**. A opção **No Cliente** ⚠️ **envia** relatório ou e-mail ao cliente pelo eContador.
- Estas páginas **não** descrevem exportar para Excel nem imprimir para arquivo.

### Gerenciar relatórios (RTM)
[Cadastrar Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=121440721)

- **Onde:** ícone **editar** ao lado do campo de **Layout** na tela do relatório. Opções: Novo, Editar, Excluir, Importar, Exportar, Configurar Layout.
- **Novo:** **Nome do relatório** (arquivo), **Grupo**, **Descrição** › **Ok**.
- **Editar:** selecionar › **Editar** › **Gravar**. **Excluir:** confirmar (⚠️). Padrões Alterdata (cadeado) não podem ser editados nem excluídos.
- **Importar** (RTM do computador) e **Exportar** (selecionar › **Salvar**).

### Editor de RTM
[Botões Especiais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=121440724) (só ao montar o relatório)

- Opções por botão direito no cabeçalho ou no componente: altura dinâmica/estática, primeira/última página, **Ordem de Cálculo** (variável fora de ordem totaliza zero), Visível (só afeta a impressão).
- Componentes padrão: Texto, Memorando, Texto Formatado (RTF, mala direta), Variável do Sistema, Variável (cálculos: contagem, soma, média, máximo, mínimo), Imagem, Polígono, Linha, Código de Barras. De dados: os equivalentes "DB". Avançados: Região, Sub-Relatório.

---

## Centro de custo

- [Por Centro de Custo](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-relatorios-de-centros-de-custo-contabil/emitir-relatorio-por-centro-de-custo): `Livros e Relatórios › Centros de Custo › Por Centro de custo`; abas **Empresas** (analítico/sintético, período, lançamento cronológico ou quebra por centro, saldos, só com movimento, mensal) e **Dados** (centros, **Faixa de Níveis**).
- [Por Conta](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-relatorios-de-centros-de-custo-contabil/emitir-relatorio-por-conta): `… › Centros de Custo › Por Conta`: empresa, conta, período, ordem por código ou classificação, máscara.
- [Estruturado](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-relatorios-de-centros-de-custo-contabil/emitir-relatorio-estruturado): `… › Centros de Custo › Estruturado`: período, analítico/sintético, **Relatório por Conta**, só com movimento.

---

## LALUR/LACS e LC 224/2025

### Configurar LALUR/LACS
[Configurar Lalur Lacs](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-livros-lalur-e-lacs-contabil/configurar-lalur-lacs)

- **Menu:** `Livros e Relatórios › Lalur Lacs › Configurações`.
- Cadastro por empresa: **Nova vigência**, período **Anual/Trimestral**, qualificação da PJ, alíquotas (gerais ou da empresa: IR, adicional, CSLL), **Guia Darf**, contas de antecipação; **Retenções e Provisões** (**Vincular**/**Editar**; **Desconsiderar valores de retenção importada**; desconsiderar encerramento).
- **Contas Parte B:** **Novo** › conta analítica, livro, período e saldo inicial, informações adicionais (Parte B e ECF), limite, CNPJ › **Gravar**. **Alíquotas** gerais à parte.

### LC Nº 224/2025 (federal)
[LC 224/2025](https://ajuda.alterdata.com.br/wcont/gerar-livros-e-relatorios/gerar-livros-lalur-e-lacs-contabil/lc-n-224-2025-contabil)

- Devolve **10%** de incentivos federais como adição no LALUR/LACS. IRPJ desde **01/01/2026**; CSLL desde **01/04/2026** (antes há alerta de indisponível).
- **Consultar:** `Livros e Relatórios › Lalur Lacs` › **Empresa** (lupa), **Filial**/**Consolidado**, **Apuração**, **Tipo de imposto** (IR/CSLL) › **Processar**. Negativos entre parênteses.
- **Configurar:** botão **LC Nº 224/2025 › Configurações › Configuração LC224** › **Nova linha**: **Abrangência** (**Saldo Total** ou **Individual**), **Conta**, **Relacionamento** ECF › **Gravar**. A linha de Exclusão (100%) cria a de Adição (10%); excluir a exclusão apaga as duas. O vínculo ECF é responsabilidade do usuário.
- **Abas:** Lucro/Prejuízo Contábil; Lei Complementar (LAIR, lançamentos; Base = LAIR − exclusões + adições; ⚠️ = saldo mudou desde a última gravação, ✅ = atualizado, outro ícone = não gravado); Adições/Exclusões/Compensações (gerados, com etiqueta, não editáveis); Layout ECF (M300, N620, N660); Cálculo do imposto (suspensão/redução ou receita bruta; adicional de 10% sobre o que passar de R$ 20.000,00 mensais).
- Com prejuízo contábil, a adição continua sendo feita. Consolidado: incentivos das filiais somados na matriz.
- Rodapé: **Imprimir**, **Salvar** (grava), **Salvar e gerar guia** (grava e abre DARF), **Fechar**.
- **Robô:** **Processar** consulta; **Salvar** grava lançamentos e cálculo.

---

## Declarações digitais

Menu base: aba **Declarações Digitais**. **Robô:** gerar arquivo não é transmitir, mas retificadora, substituição e envio de eventos pedem ordem do Vitor.

### SPED ECD (e FCONT)
[Gerar ECD e FCONT](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/gerar-ecd-e-fcont)

- **Menu:** `Declarações Digitais › SPED ECD E FCONT › Geração ECD e FCONT`. Anual, até maio (conforme a ajuda). **Período**, **Gerar arquivo consolidado** (matriz e filiais com o mesmo plano), empresa › **Avançar** › leiaute.
- Campos: **Tipo ECD** (SCP), **Indicador Escrituração** (**B** balancetes e balanços; **G** diário geral; com inventário, R + Z), **Natureza do livro**, **Situação no início do período**, **Situação especial**, **Indicador Nire**, **Finalidade** (**Original** / **Retificadora**, com **Recibo anterior** e termo **J801**), **Local para geração do Arquivo**, **Pré-validar o arquivo antes de gerar**.
- Envio: I051 (referencial), I053, **J100** (**Sintético** padrão ou **Analítico**, que exige classificações sem repetição), **J150** DRE (configurada ou padrão), J210 (DMPL/DLPA), centros de custo, J800 (RTF; notas = tipo 010), **I157** (troca de plano), livro auxiliar de inventário, demonstrações anuais, **Bloco K**.
- DRE do J150: contas **sintéticas**; só mudar códigos se a ECD anterior usou outros. DMPL e DLPA: vincular contas.
- Final: **Concluir** › **Ok** › **Concluir**. FCONT extinto em 2015.

### Configurar Sped ECD
[Configurar Sped ECD](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/gerar-ecd-e-fcont/configurar-sped-ecd)

- Pré-requisitos: plano definido e referencial vinculado (PHD), **Gera SPED** na empresa, **encerramento do exercício** feito. Nota explicativa: `Livros e Relatórios › Notas explicativas` › empresa, ano, **`Enter`** › nota › formato `.RTF` › **Gravar**.
- Livro Z: no Fiscal, número do livro de inventário (`Cadastros › Empresas`, aba `Geral › Livros`) e `Lançamentos › Inventário e Estoque › Movimento de Inventário` com data final igual à do arquivo.

### Registro I157, Bloco K, FCONT
- [I157](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/configurar-registro-i157): `SPED ECD E FCONT › Configuração registro I157` › empresa, período › **Consultar** › **Importar ECD anterior** (vincula por natureza e saldo). Código repetido: **Automaticamente** (sufixo "SPED" só nos arquivos) ou **Manualmente**. Botões **Excluir ECD**, **Vincular Automaticamente**, **Desfazer Vínculos** (⚠️ todos), **Remover Vínculos selecionados**, **Vincular Selecionados**, **Incluir conta zerada**. Exige **Gera SPED** marcado.
- [Bloco K](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/configurar-bloco-k): `SPED ECD E FCONT › Configuração - Bloco K`: empresas (K100), eventos (K110/K115), plano consolidado (K200, o da controladora) e mapeamento (K210, **Mapeamento automático** › **Sim**), saldos e eliminações (K300 a K315).
- [FCONT](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/configurar-fcont): `SPED ECD E FCONT › Configuração FCONT` (ano, apuração, tributação; **duplo clique** edita). Sem entrega desde 2016.

### SPED ECF
[Configurar SPED ECF](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecf/configurar-sped-ecf)

- PHD, empresa (aba **Complementar**): **Início da atividade**, **Código Nire** (2 primeiros dígitos = UF), **Tipo de Cálculo do IR**. Sócio: **DIPJ/ECF** e, na empresa, **Sócios**, aba **Receita Federal**. Plano definido e referencial.
- Retenções IRPJ/CSLL: **Importar Retenções** (no Lalur Lacs e na ECF) lê o Fiscal direto; opcional o arquivo por `Fiscal › Contábil › Exportar SPED ECF` (**Configurar Registro Y570**).
- Conferir a empresa no Contábil e **encerrar o exercício**.

### DeRE
- [D-1106 Aplicações financeiras](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-dere/manual-do-d-1106-aplicacoes-financeiras-contabil) (saúde e seguros): aba **Aplicações financeiras**; contas com códigos de tributação 120130001, 120230001, 120330001 ou 111112701; **Mês de apuração** (**`F2`** abre o calendário) › **Processar** › cadastrar ativos (identificador até 30 caracteres, saldo inicial em 01/01/2026 ou na aquisição) e valores do mês. Envio bloqueado com **Pendente** (saldo D-1101 diferente do total) ou sem D-1001/D-1011 ativos. ⚠️ Transmitir envia à Receita (retorno D-9106). **Declarar inexistência…** envia sem ativos.
- [D-2101 Títulos de oferta pública](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-dere/manual-do-d-2101-titulos-de-oferta-publica-na-dere) (serviços financeiros): `Contábil › Declarações Digitais › DeRE` › matriz › **Títulos de oferta pública**; códigos 110113001/110113002; **Mês de apuração** (**`F2`**) › **Processar**. Avisos: "Informe o período de apuração", "Informe um período anterior ao mês/ano atual". ⚠️ **Enviar** transmite.

### LCDPR
[Configurar LCDPR](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-arquivo-lcdpr/configurar-lcdpr-contabil): produtor cadastrado no PHD com **CPF**; no Contábil, `Cadastros › Empresas` › **Produtor Rural (Obrigados a gerar LCDPR)** (marca e trava **Gera SPED**; só desmarca sem movimento no LCDPR).

### IBGE, DIOPS e Construtora
- [Configurar IBGE](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-ibge/configurar-ibge) (PAS/PAC): `Declarações Digitais › IBGE › Configurações IBGE` › empresa, pesquisa, ano › **Consultar** › abas › **Salvar**.
- [Clonar IBGE](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-ibge/clonar-configuracoes-do-ibge): copia Demonstrações Contábeis e Ativo Imobilizado entre empresas de mesmo plano e formulário (⚠️ grava no destino).
- [Quadros DIOPS ANS](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-diops-ans/quadros-diops-ans): operadoras de saúde; `Declarações Digitais › DIOPS ANS › Gerar DIOPS`; quadros cadastrais e financeiros.
- SPED Construtora: [Empreendimento](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-construtora/cadastrar-empreendimento) e [Unidade Imobiliária](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-construtora/cadastrar-empreendimento/cadastrar-unidade-imobiliaria): `Declarações Digitais › SPED Construtora`.

---

## Carnê Leão

Pessoa física, em `Lançamentos › Carnê Leão`.

- [Configurar](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/gerar-carne-leao-contabil/configurar-carne-leao): tabela de IRRF no PHD no período; plano próprio (**Confirmar** usa o padrão de cartórios; **Cancelar** cria novo), histórico, contribuinte (CPF válido no PHD; deduções), indexador.
- [Cadastros](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/gerar-carne-leao-contabil/cadastros-do-carne-leao-contabil): **Cadastro ›** Plano de Contas, Histórico Padrão, Contribuinte (**Adicionar**, **Editar**, **Remover**).
- [Contas](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/gerar-carne-leao-contabil/cadastros-do-carne-leao-contabil/adicionar-conta-contabil): **Contas › Adicionar**; **Editar em bloco** (códigos de rendimento e pagamento).
- [Livro Caixa](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/gerar-carne-leao-contabil/lancar-livro-caixa-carne-leao): **Livro Caixa › Lançamento** (**Novo Lançamento**, **Editar**, **Excluir**, **Imprimir**); **Importar Lançamentos** por contribuinte/período ou por diretório (este importa tudo).
- [IRPF](https://ajuda.alterdata.com.br/wcont/criar-lancamentos-contabil/gerar-carne-leao-contabil/gerar-irpf): **IRPF** (**Processar**, **Imprimir**), **IRPF › Guias**, **IRPF › Carnê Leão Web** (**Gerar**; exige código de rendimento/pagamento no plano).

---

## Usuários, auditoria e páginas gerais

- [Cadastrar Usuários](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/realizar-cadastros/cadastrar-usuarios-contabil): menu de aplicação (canto superior esquerdo; no Pack, ícone do WPHD) › **Cadastro de Usuários**. Permissões por módulo (botão direito: **Habilitar**, **Desabilitar**, **Esconder**, **Solicitar outro login**).
- **Auditoria** (mesma tela › **Auditoria**): ações e alterações dos usuários por tipo de evento e período › **Filtrar**. **Robô (sugestão):** serve para conferir quem alterou ou excluiu algo.
- Sem conteúdo operacional: [Início da documentação do Contábil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96631856), [Área de Treinamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=353272110).

---

## Atalhos e teclas

| Tecla / gesto | Tela | O que faz | Link |
|---|---|---|---|
| **`Insert`** | Lançamentos em lote (`Lançamentos › Novos`) | Novo lançamento | [ajuda](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-em-lotes) |
| **`Insert`** | Lançamento simplificado | Novo lançamento | [ajuda](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-simplificado) |
| **`Clique esquerdo`** na tela | Lote e simplificado | Menu com **Novo Lançamento** | [ajuda](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/lancamento-em-lotes) |
| **`F2`** | DeRE, Aplicações financeiras (D-1106), campo Mês de apuração | Calendário | [ajuda](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-dere/manual-do-d-1106-aplicacoes-financeiras-contabil) |
| **`F2`** | DeRE, Títulos de oferta pública (D-2101), campo Mês de apuração | Seleciona a competência | [ajuda](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-dere/manual-do-d-2101-titulos-de-oferta-publica-na-dere) |
| **`Enter`** | Notas explicativas, depois de informar o ano | Carrega as notas | [ajuda](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/gerar-ecd-e-fcont/configurar-sped-ecd) |
| **`Duplo clique`** | Configuração FCONT | Abre a configuração para editar | [ajuda](https://ajuda.alterdata.com.br/wcont/emitir-declaracoes-digitais/gerar-sped-ecd-e-fcont/configurar-fcont) |
| **`Botão direito`** | Cadastro de Usuários, quadro Permissões | Menu de permissões do módulo | [ajuda](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/realizar-cadastros/cadastrar-usuarios-contabil) |
| **`Botão direito`** | Editor de RTM (cabeçalho, título, componentes) | Opções do relatório ou do componente | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=121440724) |

Nenhum outro atalho de teclado aparece nas páginas deste bloco.
