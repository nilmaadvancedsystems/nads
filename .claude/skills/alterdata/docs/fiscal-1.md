# Alterdata Fiscal — guia resumido da ajuda oficial (parte 1)

Cobre a primeira parte da ajuda do **Alterdata Fiscal** (Escrita Fiscal): telas principais, lançamento e alteração de
notas, importação de XML e SPED, receitas/duplicatas, inventário, ajustes e guias de ICMS/IPI, livros, SPED ICMS,
Simples Nacional, REINF e obrigações. Foco em Minas Gerais; o que é de outro estado fica em uma linha.
É material de consulta antes de ensinar o robô. Linhas marcadas **Robô:** trazem dicas; o que for dedução está como
"(sugestão)". ⚠️ = transmite ao governo, apaga, sobrescreve ou é difícil de desfazer.

## Índice

[1 Navegação](#1-navegação-e-telas-gerais) · [2 Nota Fiscal](#2-nota-fiscal-lançamento-alteração-exclusão) ·
[3 Serviços/ISS](#3-notas-de-serviço-iss) · [4 Consultas e bloco](#4-consultas-de-notas-e-alteração-em-bloco) ·
[5 Importação](#5-importação-de-xml-sped-e-outros-arquivos) · [6 Receitas e duplicatas](#6-receitas-deduções-duplicatas-e-outros-lançamentos) ·
[7 Inventário, Bloco K](#7-inventário-bloco-k-cartão-e-combustível) · [8 Apuração](#8-apuração-de-icms-st-e-ipi) ·
[9 Guias e e-CAC](#9-guias-icms-darf-gerenciador-e-e-cac) · [10 Simples Nacional](#10-simples-nacional) ·
[11 SPED e livros](#11-sped-livros-fiscais-e-sintegra) · [12 Reinf](#12-sped-reinf-dctfweb-e-informe-de-rendimentos) ·
[13 Integração contábil](#13-integração-contábil-o-que-sai-do-fiscal-para-o-contábil) · [14 Estados](#14-obrigações-estaduais) ·
[15 Perigos para o robô](#15-mapa-de-perigo-para-o-robô) · [Atalhos](#atalhos-e-teclas)

---

## 1. Navegação e telas gerais

### Acesso
- [Acessar o Sistema](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/acessar-o-sistema-fiscal) — atalho **Escrita Fiscal** na Área de Trabalho (duplo clique), usuário, senha, **Entrar**.
- [Visão Geral](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=21596901) · [Primeiros Passos](https://ajuda.alterdata.com.br/display/WFISCAL/Primeiros+Passos) · [Área de Treinamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=353272640) (só orientação/cursos).
- **Robô:** o robô não digita senha (regra de `rotinas.md`); a abertura é pelo WPHD.

### Índices das abas (o que existe em cada uma)
- [Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34245527): Nota Fiscal, Notas de Serviço, Importação e Exportação, Receitas e Deduções, PIS/COFINS Consolidado, Outros Débitos e Créditos, Movimento SPED, Cartão, Combustível, Inventário e Estoque, Simples Nacional, ISS Uniprofissional, Pró-Labore/Lucro, Notas Fiscais e Produtos, ISS Receitas e Deduções, Relatórios de Notas.
- [ICMS e IPI](https://ajuda.alterdata.com.br/display/WFISCAL/ICMS+e+IPI): saldo, apuração sintético, relatórios, consultas, guias, DARF, Gerenciar Guias, livros, SPED ICMS, Sintegra, DeSTDA, obrigações por estado.
- [Federal](https://ajuda.alterdata.com.br/display/WFISCAL/Federal): BI de tributos, Lucro Presumido/Real, contribuições previdenciárias, LC 224/2025, retenções, duplicatas, DAS, GPS, SPED Contribuições, Reinf, DEFIS/DASN, MIT, DCTF, DMED, DIPJ, Integra Contador (detalhes em outras páginas, fora deste bloco).
- [Municipal](https://ajuda.alterdata.com.br/display/WFISCAL/Municipal): retenção de serviços, guias de ISS, declarações municipais, GI, DECLAN (RJ).
- [Contábil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63597962): Gestão Tributária 360, Central Integração, **Exportar para o Contábil**, **Desmarcar Exportação**, Exportar para SPED ECF, Vinculação Contábil, Tipos de Operações Contábeis, integração com outros sistemas (Exportador, Layout, Configurações).
- [Cadastros](https://ajuda.alterdata.com.br/display/WFISCAL/Cadastros): Empresa, Trava Contábil, Produtos, NCM, Clientes, Fornecedores, Configurações Gerais de ICMS, Simples Nacional (anexos, limites, sublimite, tipo de receita), Guias/Tributos, Operações de Receita/Dedução, CFOP, Modelos e Situação de notas, Natureza da Operação, Prazos de Duplicatas, Escrita Fácil.
- [Manutenção](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=65703184): manutenção da base, Auditoria, alinhamento de saldo e retenções, **Apagar movimento em bloco** ⚠️, recalcular impostos das notas, conversor fornecedores/clientes, itens sem cadastro ou duplicados, opções, usuários.

### [Meu Gerente](https://ajuda.alterdata.com.br/display/WFISCAL/Meu+Gerente)
Lista inconsistências a corrigir: Gerente Eletrônico, Integração Online, Central e-CAC, Gerente SPED ICMS.
- [Gerente Eletrônico](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/gerente-eletronico-fiscal) — `Meu Gerente › Gerente Eletrônico`. Filtro **Período**; duplo clique marca obrigação; **Marcar obrigações** / **Desmarcar obrigações** / **Liberar obrigações** (pede confirmação) ⚠️. Painel: Largura Aut., Altura Aut., Rodapé, Colunas. Registra o resultado das rotinas automáticas.
- [Integração Online](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/integracao-online) — `Meu Gerente › Integração Online`. Filtro **Período**; Agrupar (Empresa, Mensagem, Período), Expandir, Recolher; **Exportar** (local › Confirmar); **Atualizar** › **Sim**; **Módulos Compatíveis**.
- [Gerente SPED ICMS](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/gerente-sped-icms) — ver [seção 11](#11-sped-livros-fiscais-e-sintegra).
- [Central e-CAC](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/central-e-cac) — ver [seção 9](#9-guias-icms-darf-gerenciador-e-e-cac).

### [Rotinas Automáticas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95954043)
Aba **Rotinas Automáticas** na tela principal. Três colunas: **Agendamentos** (Novo, Editar, Excluir), **Em Execução** (o que a AVA faz agora e a fila), **Atividade Recente** (**Outros Períodos** › datas › **Consultar**).
- Novo: tipo **Importação** ou **Apuração**, descrição, recorrência, data e hora › **Configurar Rotina** › **Gravar** (duas vezes: a configuração e o agendamento).
- Importação: empresas; mês anterior ou corrente; **NFe, CTe e NFCe**; **Notas baixadas do NFStock**, **Arquivo XML**, **Sobrepor notas escrituradas** ⚠️, **Escriturar somente notas de serviço**, **Importar notas de**.
- Apuração: empresas; **DAS**; **Recalcular receitas e encargos de períodos anteriores** ⚠️; **Retificar declarações entregues para o período** ⚠️; **Documentos que serão gerados e enviados**; diretório em rede (roda em outras máquinas) ou local (só na própria).

### [Minhas Tarefas](https://ajuda.alterdata.com.br/display/WFISCAL/Minhas+Tarefas) e [Meus Atendimentos](https://ajuda.alterdata.com.br/display/WFISCAL/Meus+Atendimentos)
- Tarefas (integra com o Pack Tarefas): **Incluir Tarefa** (avulsa por empresa ou pessoal); **Opções** › Concluir (justificativa › Confirmar), Histórico, Adicionar Comentário, Exibir detalhes, Excluir (tarefa padrão só em Tarefas por Empresa), Retificar. Com revisor, concluir deixa em **Aguardando Revisão**.
- Atendimentos (integra com o Pack CRM): Novo, Otimizado (vários clientes), Editar, Parecer, Histórico, Encerrar, Atualizar, Dados Cadastrais, Imprimir.

### [Simulador Reforma Tributária](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=258374581)
Simula a carga na transição 2026–2033 e compara regimes (CBS, IBS estadual e municipal editáveis, redução de alíquota, anexos e faixa do Simples pelo RBT12, "por dentro/por fora" do DAS). **Restaurar** desfaz as edições; **Importar Dados**, na versão descrita, só avisa que será liberada depois. Não altera apuração.

---

## 2. Nota Fiscal: lançamento, alteração, exclusão

### [Nota Fiscal](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal)
**Menu:** `Lançamentos › Nota Fiscal › Nota Fiscal` → empresa e período → **OK**.
Controle das notas de entrada, saída e cupons.

Botões: **Novo**, **Editar**, **Localizar**, **Excluir**, **Cancelar**, **Carta de Correção**, **Desmarcar Integração Contábil**, **NFE/CTE/NFSe**, **SPED**, **MFD**, **Importação de Notas**, **Sintegra**, **Liberação**, **Imprimir**, **Visualizar**. Os botões com ▾ abrem menu (Otimizado, Integração entre Empresas).

**Atalhos:** **`Enter`** (dentro do cadastro):
- no **Fornecedor** não cadastrado: digitar um código livre e **`Enter`** abre o cadastro;
- em **Valor Contábil**: o valor desce para a **Base** de ICMS (e, seguindo, para a de IPI);
- na alíquota **%**: calcula o imposto;
- em **Ajuste**, se a nota é de antecipação: abre a tela **Antecipação Parcial**.

#### Novo → tipo de nota → abas

**Geral**
- Cabeçalho: **Espécie**, **Série**, **Modelo Documento Fiscal**, **Número**, **Cód. Fiscal**, **Emissão**, **Entrada**, **Receita Simples**, **CST/CSOSN**, **Natureza da Operação**, **Situação** (regular, complementar, cancelado etc.), **Finalidade**, **Tipo** (nota de crédito/débito), **Fornecedor** (preenche os dados), **Chave**; **NF subst.** só no modelo 62.
- **Valor Contábil**: se a empresa trabalha com duplicatas, ao informar pede o **prazo de duplicata** (cadastrado em `Cadastros › Outros Cadastros › Prazos de Duplicatas`).
- ICMS: **Base**, **%**, valor, **Outros** (não tributado; recebe a diferença se a base for menor que o contábil), **Isento**, **Ajuste** (vai a outros débitos/créditos do livro; **crédito com sinal "-"**, débito sem sinal), **Red. Base** (calculado: contábil menos isentos/outros), **Detalhe ICMS** (base e FCP do normal e ST).
- IPI: **Base**, **%**, valor, **Outros**, **Isento**, **Ajuste**, **Não Aprov.**

**Complemento**
- Marcas: **Cálculo da Guia Estimada** (habilita em MG, entre outros), **Nota de Emissão Própria** (entrada), **Nota de Combustível**, **Emitida em contingência**, **ICMS ST oper. antecedente** (leva o ST para "antecedentes" na DeSTDA), Desoneração naval (RJ).
- **Situação Tributária Federal**, **PIS/COFINS** (CST, Base, Valor; conforme o modelo), **Natureza da Base de Crédito**.
- **Substituição Tributária** Base/Valor e ST Interna: exige "Apura ST" no Cadastro da Empresa › Área Estadual (e na entrada, se apurar na entrada).
- **Modalidade do Frete** CIF/FOB (modelos de transporte 07 a 11 etc.), **AIDF**, **Observação** (sai nos livros).
- Valores: **Valor Venda** (⚠️ gera automaticamente uma nota de saída com esse valor), **Vl. Abatimento**, **Vl. Desconto**, **Despe. Aces.**, **Frete**, **Seguro**, **Crédito IR**, **Crédito CSLL**, **Total dos Itens** (manual só se não houver item), **Índ. Participação** (Registro 1400; ES, MG, RJ, SP).

**Itens da Nota** — Novo Item / Editar Item / Excluir Item (excluir pede confirmação)
- Dados: **Produto**, Descrição Complementar, **Quantidade**, **Valor Total**, despesas, desconto, ICMS desonerado, frete, seguro, imposto de importação, **Cód. Apur**, **Sem tributação de ICMS**, ICMS diferido.
- ICMS do item: **CST/CSOSN**, % de Redução, Base, Valor; ST: **Substituição Tributária Interna**, Detalhar ICMS ST, Base ICMS ST, MVA, Alíq. ST, ST não aproveitada. IPI: CST e valor.
- PIS/COFINS: **Não calcular automaticamente valores PIS/COFINS do item** (valores manuais, preservados no alinhamento), CST, Base, Valor.
- Outras abas do item: Veículo Novo/Selo IPI; **Ajuste SPED Fiscal**; Antecipação Parcial; Crédito Presumido (TTDs de SC); **ICMS DIFAL**; **Reforma Tributária** (IBS, CBS, Monofásica, Imposto Seletivo, tributação regular, compra governamental, ZFM, ajuste de apuração, pagamento antecipado); Comunicação e Processo Referenciado (mod. 62); Água e Saneamento (mod. 75).

**Fatura/Duplicata** (só com **Lançamento de duplicada?** em `Cadastro da Empresa › Geral › Complementar`)
- **À Vista** (baixa imediata), **A Prazo** (habilita o resto), **Outros**; **Tipo de Título**.
- Duplicata: **Novo Cadastro** › vencimento, **código de lançamento automático do Contábil**, quantidade › **Gravar**.

**SPED** — Dados gerais e Complemento de importação; habilita se a empresa gera SPED (`Área Federal › SPED Fiscal`) e o modelo é de energia, transporte, comunicação, gás ou água (06 a 11, 21, 26 a 29, 57, 8B).

**Transporte** — transportadora, placa, UF, volumes, pesos.

**Integração Contábil** — **códigos de lançamento** da contabilidade e de **desmembramento do valor contábil** (botão Lupa). Só aparece se a empresa está configurada para integrar.

**Documentos Referenciados** — Incluir (**Localizar no Movimento**, modelo, data menor ou igual à da nota, ECF, emitente, operação, participante) › Gravar; Excluir / **Excluir Todos** › Confirmar.

**Informações SVA/DACON** — Incluir: Tributo, Base, Alíquota, Valor retido.

**Retenções** — habilita com Reinf configurada e **Calcular retenções nas notas fiscais de entrada/saída**. Valores retidos, **Dt Pagamento** (usada na guia de retenção PIS/COFINS/CSLL), **Natureza de Rendimento** (R-4010/4020/4040).

**Reforma Tributária** — IBS (município, base, créditos, estadual e municipal com alíquota, devolução, diferimento, redução, efetiva), CBS (CST, classificação, alíquota, base, valores), campos próprios para CT-e (mod. 57), monofásica, outras informações (previsão de entrega, imposto seletivo, compra governamental, tributação regular, chave anterior, pagamento antecipado).

**Diferencial de alíquota** (RJ, MG, SP, PA; muda por UF)
- **MG por nota:** valor da operação **sem adicional** e/ou **com adicional**; alíquotas **Interestadual**, **Interna**, **Adicional**.
- **MG por item:** **Calcular** › conferir; a tela sugere valor, alíquotas e ICMS de origem; selecionar itens e **Editar** altera em bloco.
- CT-e (qualquer UF): valor da operação, alíquota, valor do DIFAL.

**Abas específicas:** Específico SC (SC); Energia (modelo 66: participação na compensação, fonte, posto tarifário, potência, energia injetada/excedente); Água e Saneamento (mod. 75).

#### Operações sobre a nota (todas depois de empresa + período)
| Ação | Passos | Observação |
|---|---|---|
| Localizar | **Localizar** › texto e coluna da busca | |
| Editar | selecionar › **Editar** › **Gravar** | ⚠️ sobrescreve |
| Excluir | selecionar › **Excluir** › confirmar | ⚠️ apaga |
| Cancelar | selecionar › **Cancelar** › confirmar | ⚠️ cancela a nota |
| Desmarcar integração | selecionar › **Desmarcar Integração Contábil** › **Sim** | volta a ficar pendente de exportação (sugestão) |
| Liberar movimento | aba **Nota Fiscal** › **Liberação** › confirmar › aguardar | atualiza os saldos; fazer depois de lançar notas |
| Imprimir / Visualizar | **Notas Fiscais Digitadas** ou **Análise Sequencial** › **OK** | |

- **Robô:** pré-requisitos: empresa e período escolhidos; para duplicata, retenção, SPED e integração, o cadastro da empresa decide quais abas aparecem. Confirmar o resultado depois de **Gravar** e rodar **Liberação** ao fim do lote (sugestão). **Cancelar** aqui é cancelar a nota, não fechar a tela: nunca usar para sair de um formulário (sugestão).

### [Otimizado de Nota Fiscal](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/otimizado-de-nota-fiscal-fiscal)
`Lançamentos › Nota Fiscal › Otimizado de Nota Fiscal` → empresa.
Lançamento enxuto: **Tipo do Movimento**, Espécie, Série, Modelo, Situação, Data Emissão, Data Entrada/Saída, Número, **Valor Total da Nota**, Cliente/Fornecedor (conforme o tipo).
- **Desmembramento:** botão novo › Dados (impostos e alíquotas), ICMS/IPI (ST e crédito), SVA/DACON › Gravar.
- **Itens da Nota:** produto, quantidade, valores, CST, ST, IPI, PIS/COFINS, veículo/selo › Gravar.
- **Duplicatas:** Vencimento, **Lan. Automatico**, **C. de custo**, Número, Valor, **A Vista**, Observação; permite baixar ali mesmo.
- No fim, **Gravar** a nota.

### [Integração entre Empresas](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/integracao-entre-empresas)
`Lançamentos › Nota Fiscal › Integração entre Empresas`.
Lança na matriz a saída por transferência e o sistema cria a entrada nas filiais. Campos: período, tipo, **empresa origem**; abas **Empresas Destino** (Adicionar › OK), **Tabela de Equivalência - Códigos Fiscais** e **- CST PIS/COFINS** › **Exportar** ⚠️ (grava notas em outras empresas).

### Carta de correção
- [Carta de Correção](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/carta-de-correcao-fiscal) — `Lançamentos › Nota Fiscal › Nota Fiscal › Carta de Correção › Carta de Correção`, ou **botão direito** na nota › Carta de Correção. Códigos de retificação › Avançar › descrição › Avançar › layout › operação (**No Cliente** envia ao e-Contador) › **Concluir**. A página trata de impressão.
- [Códigos de Retificação](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/carta-de-correcao-fiscal/codigos-de-retificacao-da-carta-de-correcao) — cadastro (Novo, Editar, Excluir, Localizar, Imprimir, Visualizar).

### Modelos especiais
- [NFAg – água e saneamento (mod. 75)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/nota-fiscal-de-agua-e-saneamento-nfag-modelo-75-fiscal): sem CFOP nem CST de ICMS (campos travados; CFOP interno pela UF); aba **Água e Saneamento** na capa e nos itens; Tipo 3 habilita a chave de faturamento conjunto (44 caracteres); Finalidade 3 exige motivo e chave substituída.
- [NFGás (mod. 76)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/nota-fiscal-de-gas-natural-nfgas-modelo-76-fiscal): aba **Gás** na capa e nos itens; importar o XML preenche tudo; CFOP só quando o item tem ICMS; códigos validados (usar a Lupa).

### [Cupom Fiscal](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/cupom-fiscal-fiscal)
`Lançamentos › Nota Fiscal › Nota Fiscal` → **Novo › Cupom Fiscal** (depois fica na aba **Cupom Fiscal**).
- Capa: Data, **Código ECF**, Contador redução Z, **Número COO**, Espécie, Série, Modelo, Situação, CPF/CNPJ balcão, Cupom de ISS.
- Aba Dados: **item a item** ou **resumo das bases** › Adicionar (produto/CFOP, Receita Simples, quantidade, valor, desconto, ICMS, PIS) › Gravar.
- Complemento (tributo, DACON); Fatura/Duplicata (com lançamento automático, centro de custo, "Exportado para a contabilidade", meio de pagamento/baixa).
- Editar / Excluir / Cancelar ⚠️ (com confirmação).
- **Atalhos:** **`Enter`** depois de quantidade e valor unitário calcula o total.

### [Redução Z](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/reducao-z-fiscal)
`Lançamentos › Nota Fiscal › Nota Fiscal › Novo › Redução Z`. Fechamento diário do ECF: data, ECF, COO, contadores; totalizadores; **Resumo das Bases** (CFOP, Receita Simples, CST, **Integração Contábil**: tipo de valor contábil e de ICMS, Exportado); Desmembramento Contábil (exige **Gera Sintegra**); Cupons Fiscais. Editar/Excluir: aba **Cupom Fiscal** › marcar **Redução Z**. ⚠️ A ajuda avisa que após o lançamento o funcionamento da impressora é travado.
- [Índice Notas de Serviço](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/notas-de-servico-fiscal).

---

## 3. Notas de serviço (ISS)

### [Serviços Prestados](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/notas-de-servico-fiscal/notas-de-servicos-prestados)
**Menu:** `Lançamentos › Notas de Serviço › Notas de Serviços Prestados` → empresa, **código de operação**, período.
Base do livro e guia de ISS e dos impostos sobre serviço. A Alterdata não garante o método de ISS de todo município.

Abas do **Novo**:
- **Geral:** Data, **Nota Inicial/Final** (aglutina sequência), Base com/sem Dedução, NF Eletrônica (abre a aba), Base S/ VI Material, **Cancelada**, **S/ Retenção**, AIDF, Tipo Recolhimento, Natureza Operação, Tipo, **Situação do Documento** (vai ao arquivo municipal), **Receita Simples** (calcula o Simples), CEI, CST PIS/COFINS, **Recalcular ISS**, serviço no exterior, **Cliente**; valores: Isentas, **Valor ISS** (automático), **ISS Retido** (guia separada), subempreitada (SP, RJ, DF), IRRF de terceiros, **INSS Retido**, Chave (modelos 55, 65, 66).
- **Reforma Tributária:** subabas IBS, CBS, Outras Informações (tributação regular, compra governamental, imóvel, exterior), Documento Referenciado.
- **Complemento:** **Data Pagamento**, Nota em Atraso, **PIS/COFINS/CSLL retidos**, **Códigos Automáticos** (conta do cliente no plano do WPHD), Observação, data de execução, nota substituída, discriminação.
- **Cancelamento/Extravio:** só BA, MA, PA, PI, RJ.
- **Duplicatas** (exige "Lançamento de Duplicada"): tipo **A Prazo** › Novo; editar, excluir, localizar; **Marcar e Desmarcar baixa para Exportação Contábil** (conferir coluna **Exp.**); **Baixa:** data de baixa, **data contábil**, valor ou **Baixa Total**, lançamentos automáticos de **Baixa, Desconto e Juros**, retenções.
- **NF Eletrônica:** discriminação, código de verificação, tipo de tributação.
- **Processo Referenciado** (processo que autoriza tratamento diferente de PIS/COFINS), **DMED** (beneficiário: nome, CPF, nascimento, valor), **SPED Reinf** (obra, não retidos, aposentadoria especial, subcontratados, **natureza de rendimento** R-4000).

Barra da tela:
- **Editar** / **Excluir** ⚠️ (confirma).
- **Marca ou Desmarca Nota para Exportação** › escolher opção › **Gravar**.
- **Dedução do ISSQN** (só empresa do DF).
- **Ajustar Código de Serviço** (assistente: empresa, período, código de operação e de serviço › Concluir) ⚠️ altera várias notas.
- **Análise de Sequencial de Notas de Serviço** (relatório de faltantes).

### [Serviços Tomados](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/notas-de-servico-fiscal/notas-de-servicos-tomados)
**Menu:** `Lançamentos › Notas de Serviço › Notas de Serviços Tomados` → empresa e período.
- **Geral:** Data, Tipo, Série, Número, tipo de escrituração e de serviço, Situação, **NF Cancelada**, S/ retenção, AIDF, Recalcular ISS, Cód. Rec., **Cód. de Serviço**, NF Eletrônica, Livro Eletrônico, **Fornecedor**, **Valor ISS (não retido)**, Código Município (IBGE), Observação, Chave.
- **Complemento:** Data Pagamento, retidos PIS/COFINS/CSLL, **Códigos Automáticos**, **Código de Receita IRRF**, data e local da execução.
- Também: Reforma Tributária, NF Eletrônica, **Duplicata** (igual aos prestados) e **SPED Reinf** (exige **Enviar SPED Reinf** na aba Federal da empresa).
- **Marcar/Desmarcar Nota para Exportação** › **Sim**.
- **Robô:** nos tomados a confirmação é um **Sim**; nos prestados é uma escolha + **Gravar**.

### [ISS Uniprofissional](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/iss-uniprofissional)
`Lançamentos › ISS Uniprofissional` → empresa › **OK**. Só BH (MG), Brasília, Niterói, Rio e Salvador, com a empresa configurada. **Novo**: mês e quantidade de profissionais (exige `Cadastro › Municipal › Tabela de ISS Uniprofissional`). **Movimento Otimizado**: período + quantidade › **Gerar**.

---

## 4. Consultas de notas e alteração em bloco

### [Notas Fiscais e Produtos](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/notas-fiscais-e-produtos-fiscal)
**Menu:** `Lançamentos › Notas Fiscais e Produtos`.
Consulta, exportação e manutenção das notas de comércio.
- Filtros: **Empresa**, **Tipo da Nota** (entrada/saída), **Notas Canceladas**, **Fornecedor** (vazio = todos), **Período**.
- Abas (escolher antes de **Filtrar**): **Notas do período** (Códigos Fiscais, Alíquota, Layout), **Notas Atreladas Conhecimento Transporte**, **Produtos por Nota do Período** (**Abrir Cadastro do Produto**, **Selecionar Produtos**, **Selecionar Códigos Fiscais**), **Redução Z** (e Resumo das Bases), **SPED**, **Meio de pagamento** (exige desmembrar por meio de pagamento no cadastro da empresa).
- Depois de filtrar: **Visualizar o Relatório**, **Imprimir Relatório**, **Exportar Dados em Excel** (diretório › **Salvar**).
- Colunas: **Personalizar colunas** (arrastar), **Restaurar Colunas**.
- **Cenários:** salvar atual (sobrepor ⚠️, em diretório, renomear), carregar (ou **duplo clique**), localizar, excluir.
- **Ajustar Movimento SPED** (ver seção 11).
- **Novo** / **Editar** (nota selecionada) › **Gravar**; **Excluir** › confirmar ⚠️.
- **Editar Nota em Bloco:** **marcar** as notas › **Editar** › escolher **campo** e **como alterar** › **Adicionar** (repetir por campo) › **Aplicar** ⚠️.
- **Robô:** é o caminho natural para exportar entradas/saídas e para correção em massa (CFOP, CST etc.) (sugestão). Antes de **Aplicar**, conferir quantas notas estão marcadas e a lista de campos (sugestão). **Editar** serve para uma nota e para o bloco: o que muda é a marcação.

### [ISS, Receitas e Deduções](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/iss-receitas-e-deducoes-fiscal)
**Menu:** `Lançamentos › ISS, Receitas e Deduções`.
- Filtros: Empresa, **Movimento**, **Cód. Operação**, **Fornecedor/Cliente** (vazio = todos; pessoa física libera a aba **DMED - Beneficiários**), **Tipo da Nota** (**ISS Saída**, **ISS Tomador**, **Faturamento e Deduções**), **Referência**, **Data de Movimento** (referência ou pagamento) › **Filtrar**.
- **Visualizar Relatório**, **Imprimir Relatório** (› OK), **Personalizar** colunas, **Restaurar Coluna**, **Cenários** (como acima).
- **Editar em Bloco** (só ISS Saída ou Tomador): filtrar › marcar › **Editar em Bloco** › campo › adicionar › alterar › **Gravar** ⚠️. Só alguns campos aceitam.
- A exportação para Excel não é citada nesta página (o robô já usa o botão da tela).

### Relatórios de conferência ([índice](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/relatorios-de-notas))
- [Sequencial de Notas](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/relatorios-de-notas/sequencial-de-notas) — `Lançamentos › Relatórios de Notas › Sequencial de Notas de Vendas` ou `de ISS` → período › **Visualizar**/**Imprimir** › empresas › **OK**. Mostra faltantes na sequência da série.
- [Notas Duplicadas](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/relatorios-de-notas/notas-duplicadas) — `Lançamentos › Relatórios de Notas › Notas Duplicadas` → empresa, Entrada/Saída/Todas, período › **Consultar** › **Relatório**.
- [Conferência de Importação](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/conferencia-de-importacao) — `Lançamentos › Importação e Exportação › Conferência de Importação` → empresa, período › **Consultar** (importado x movimento); **Layout** + **Relatório**.

---

## 5. Importação de XML, SPED e outros arquivos

Índices: [Importação e Exportação](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao) · [ICMS](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal) · [ISS](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal) · [SPED](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/sped-fiscal) · [ICMS e ISS](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-e-iss)

### [NFe/CTe/NFCe/NFSe com Certificado A1/A3](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal/nfe-cte/nfe-cte-nfce-nfse-certificado-a1-a3)
**Menu:** `Lançamentos › Importação e Exportação › NFE/CTE/NFe/NFSe (Certificado A1/A3)` → empresa.
Importa por XML, TXT (alguns municípios), chave de acesso (NF-Stock) ou certificado. É uma tela com grade: **adiciona** primeiro, **importa para o movimento** depois.

| Campo | Efeito |
|---|---|
| **Validar data de escrituração ao importar** + **Data** | confere as notas contra o período |
| **Permitir alterar a data na importação** | ⚠️ muda a escrituração de entradas fora do período |
| **Importação direta** | grava direto no movimento |
| **Sobrepor notas importadas** | ⚠️ sobrescreve o que já foi importado |
| **Somente Notas de serviços tomados** | só tomados |
| **Importar NFSe** | por emissão, competência ou RPS |
| **Adicionar NFe/CTe/NFCe** | **Arquivo XML** (diretório), **Chave de Acesso** ou **Certificado A1/A3** |
| **Adicionar NFSe** | município + diretório; identifica tomado ou prestado pelo arquivo |

Fluxo: **Adicionar** → conferir a grade → **Importar para o movimento**.
- **DANFE**: selecionar nota › **DANFE**.
- **Excluir Notas do Grid** › confirmar (pelo nome, tira só da grade da importação; dedução).
- **Robô:** definir empresa, período e as duas marcas de risco antes de adicionar; terminar com **Liberação** na tela de Nota Fiscal e com a Conferência de Importação (sugestão).

#### Configurações Avançadas (botão › … › **Confirmar**) — valem para a escrituração
- **NFe/NFCe › Códigos de Equivalência:** **CFOP** e **natureza de operação** de saída → entrada.
- **NFe/NFCe › Outras Configurações:**
  - ICMS: redução da base e quais valores; IPI: o que é Suspensão e Alíquota Zero; **PIS/COFINS: considerar valores da NFe/CTe**.
  - CTe: **Mod. de frete**, **Modelo Nota Atrelada**; **Lançar o valor de IPI em ICMS outros**; Lançar observações.
  - **NFe/CTe cancelados com valores zerados**; **NF complementares com valores zerados**; **SAT/NFCe de serviços com valores zerados**.
  - **Atualizar informações dos produtos** ⚠️ (mexe no cadastro).
  - **Abater valor de ICMS desonerado**; **Abater ST do valor do CTe**.
  - **Permitir notas de devolução para a Saída** (entrada emitida por terceiros no movimento de saída).
  - **Considerar participante na NFCe/BPe** (senão, Consumidor Final).
  - **Validar resposta da SEFAZ/RFB** (só escritura processadas).
  - **Armazenar XML para visualizar DANFe**.
  - **Ajustar CST/CSOSN por tributação** (converte conforme Simples ou não).
  - **NFE - Simples Nacional / Entrada** e **/ Saída** (como escriturar o ICMS do Simples).
  - **Composição Notas de Importação**; serviço: **Usar código padrão**; **Código da Antecipação Tributária**.
- **NFSe:** vincular prazos de duplicata nas saídas; município do prestador na observação; **Código de Operação**; **Abate deduções na base de cálculo** (quais impostos).

### [NFe/CTe/NFCe/NFSe (importador por referência)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal/nfe-cte/nfe-cte-nfce-nfse)
**Menu:** `Lançamentos › Importação e Exportação › NFE/CTE › NFe/CTe/NFCe/NFSe`.
Campos: **Empresa**, **Referência**, **Permitir alterar data de escrituração das notas de entrada fora do período** ⚠️, **Sobrepor XML / DANFE / DACTE importado anteriormente** ⚠️, **Alterar configurações avançadas**, **Importar somente movimento de serviço (ISS)**, **Importar** (tipo + diretório).
Com configurações avançadas: **Avançar** (equivalência CFOP/natureza) › **Avançar** (ICMS, IPI, importação, Simples, serviço, CTe, antecipação) › **Concluir**.

### [Visualização de documentos](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal/nfe-cte)
DANFE/DACTE de NFe, CTe e NFCe de qualquer origem. XMLs de **entrada** (modelos 55, 57, 67) ficam guardados só **6 meses** da emissão.

### [NFSE - XML](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal/nfse-xml)
`Lançamentos › Importação e Exportação › NFSE - XML` → Avançar. Campos: Empresa, vincular prazos de duplicata, sugerir município do prestador, **Período**, **Escriturar movimento com data de** (Emissão, Competência, RPS), **Código de Operação**, **Importar notas do NFSTOCK**, **Abate deduções na base de cálculo**, **Diretório** › **Concluir**; ao fim aparece a tela de resultados.

### [Notas de Serviço - Layout Personalizado](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal/notas-de-servico-layout-personalizado)
`Lançamentos › Importação e Exportação › Notas de Serviço - Layout Personalizado`: Avançar › **ISS Saída** ou **ISS Tomador** › layout (o SMI precisa ser do mesmo tipo, senão não importa) › Avançar › empresas › arquivo por CNPJ › **Concluir**.

### [SPED (Layout Receita)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/sped-fiscal/sped-layout-receita)
`Lançamentos › Importação e Exportação › SPED (LAYOUT RECEITA)`.
- Arquivo único ou múltiplos; **Atualizar cadastros de produtos** ⚠️; **Atualizar movimento de inventário** ⚠️; data da Redução Z no cupom.
- **Configurações Avançadas:** contribuinte substituído (**Valor Contábil e Outros** soma ICMS-ST e lança CST 060; somar ST na base PIS/COFINS); **Não recalcular PIS/COFINS dos itens** (usa o C170); **verificação de notas duplicatas**; **Sobrepor notas** ⚠️; redução de base (CST 20/70); somente Bloco K, inventário, entrada, saída ou combustível.
- Informar o arquivo › **Importar** › tela de resultados. De 01/2022 em diante o registro 0210 não é importado.

### [SPED (Layout Alterdata)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/sped-fiscal/sped-layout-alterdata)
`Lançamentos › Importação e Exportação › SPED (LAYOUT ALTERDATA)`.
Importar Movimentação / Somente produtos / Somente Bloco K; múltiplos; **Não efetuar validações**; ⚠️ **Apagar as notas e desmembramentos antes de efetuar a importação**; Não recalcular PIS/COFINS; não importar retenção de baixas; participantes no mod. 65; **Atualizar produtos** ⚠️; **Referência**; **Importar de base externa** (usa "Código empresa outro sistema" do cadastro). Diretório e TXT › Avançar › empresa › **Concluir**.

### [Importação SPED Contribuições](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/sped-fiscal/importacao-sped-contribuicoes)
`Lançamentos › Importação e Exportação › SPED Contribuições`. Importa **ISS Saída e Tomador** do arquivo (IN RFB 1252/2012); opção de abater deduções na base de IR, CSLL ou Simples › **Importar**.

### Outros importadores
- [MFD](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal/mfd) — `… › MFD`: cupons do ECF (produtos, cadastro, EAN, só Redução Z) › diretório › Avançar › empresas › Concluir.
- [Sintegra](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal/sintegra-fiscal) — `… › Sintegra`: referência, checar duplicadas, Entrada/Saída/Todas, opções de registros, chave › arquivo (convênio 57/95) › **Importar**. Depois **cadastrar o ano de fechamento** do período, senão os relatórios não saem certo.
- [Convênio ICMS 115/03 (CAT 79)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-fiscal/convenio-icms-115-03-cat-79) — energia e comunicação (mod. 6, 21, 22); exige os três arquivos **M, I e D** › período, receita, empresa, diretório › Importar.
- [Importação Layout SACA](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-e-iss/importacao-de-notas-layout-saca) — TXT dos sistemas SACA (entradas, saídas, ISS); empresa, arquivo, referência, tipos › Importar.
- [Exportador Layout SACA](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/icms-e-iss/exportador-de-notas-layout-saca) — tipos, período, diretório › **Exportar**.
- [NFSE Aracruz](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal/nfse-aracruz-es) — ES, TXT.
- [NFSE São Paulo](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal/nfse-sp) — SP, TXT (NF-e/NFTS).
- [NFSE Petrópolis](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal/nfse-petropolis-rj) — RJ, texto.
- [ISS Barueri](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/importacao-e-exportacao/iss-fiscal/iss-barueri-sp) — SP, texto.

---

## 6. Receitas, deduções, duplicatas e outros lançamentos

Índice: [Receitas e Deduções](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal)

### [Competência](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal/competencia)
`Lançamentos › Receitas e Deduções › Competência` → empresa e período.
Faturamentos e deduções que não vêm de nota (PAT, vale-transporte etc.).
- Dados: **Código de Operação**, **Receita Simples**, **Operação** (SPED PIS/COFINS: F120/F130 abre **Bens**; F600 **Retenções**; F700 **Deduções**), CST, **Valor Base**, **Valor Movimento**, origem e natureza do crédito, Participante, **Integração Contábil**, descrição › **Gravar**.
- Editar / Excluir ⚠️. **Marcar como exportada:** marcar a coluna **Exportado** › confirmar.

### [Caixa (regime de caixa — tributos federais)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal/caixa-fiscal)
`Lançamentos › Receitas e Deduções › Caixa` → empresa, período, tipo de tributo.
- Sem código de operação de caixa, abre a configuração: Vendas à Vista, Serviços à vista, Duplicatas Baixadas, Outros, Frete/despesas.
- Botões: **Relatórios de Apoio** (Visualizar/Imprimir), **DARF** (**Gerar**), Movimento Imobiliário, **SPED Contribuições**, **SPED Reinf**, **Reimportar** (**Não Reimportar**, **Reimportar Tudo** ⚠️, **Reimportar Apenas os Movimentos Automáticos**).

### [Importador Movimento Personalizado](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal/importador-movimento-personalizado-fiscal)
`Lançamentos › Receitas e Deduções › Importador Movimento Personalizado` (faturamento e dedução, regime de competência). Dois arquivos **XLS 2003**:
- movimento: `DataMovimento`, `NumeroMovimento`, `Descricao`, `Valor`, `CodigoParticipante`;
- participantes: `CodigoParticipante`, `CNPJParticipante`, `NomeParticipante`, `DescricaoMunicipio`, `CodigoIBGEMunicipio`.
Empresa, código de operação, período, cenários de importação (cadastrar layout se não houver) › **Concluir**.

### Duplicatas
- [Baixa de Duplicata](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal/baixa-de-duplicata) — `Lançamentos › Receitas e Deduções › Baixa de Duplicata`: empresa, tipo de movimento, título › **Localizar** a nota › **Selecionar** › **Novo**: data de baixa, **data contábil**, valor, **lançamentos automáticos** (Baixa, Desconto, Juros) › **Gravar**. Editar / Excluir ⚠️. Exige **Lançamento de Duplicata?** no cadastro da empresa.
- [Gerenciador de Duplicatas](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal/gerenciador-de-duplicatas) — `… › Gerenciador de Duplicatas`: empresa, tipo de data, período › **Aplicar**.
  - Editar, Excluir ⚠️.
  - **Baixar** (uma ou várias): situação (descontada, debitada, baixada, estornada), valor, data, total/parcial, **lançamentos para contabilidade** › Gravar.
  - **Excluir Baixa** (uma ou várias) ⚠️: pede para **digitar `CONFIRMO`** › **Confirmar**.
  - **Gerar duplicatas:** filtro de notas (**Desconsiderar códigos fiscais**) › Aplicar › À Vista, lançamento automático, centro de custo, tipo de título, prazo › marcar notas › **Gerar** ⚠️.
  - **Relatório** (assistente; opção para ver notas a prazo sem duplicata) › Concluir.
  - **Exportar** (diretório) e **Importar** (período, duplicatas ou baixas, movimento, **leiaute**, diretório).

### [Movimento Imobiliário](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/receitas-e-deducoes-fiscal/movimento-imobiliario)
`Lançamentos › Receitas e Deduções › Movimento Imobiliário`: empreendimentos (RET: CNPJ, alíquota, guia; CST PIS/COFINS; código de operação), **Unidades/Operações**, **Importar do Contábil** (SPED Construtora; confirmar).

### [PIS/COFINS Consolidado](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/pis-cofins-consolidado)
`Lançamentos › PIS/COFINS Consolidado` → empresa e referência. Lucro Presumido, consolidado por CST (registro **F550**). Abas: receita (Tipo, cabeçalho com CFOP/situação, valores › **OK**), **Retenção na Fonte**, **Dedução** (com participante de origem). Excluir › **Sim** ⚠️.

### [Pró-Labore / Lucro](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/pro-labore-lucro)
`Lançamentos › Pró-Labore/Lucro` → empresa e período. **Novo**: sócio, **Capital (%)** e **Pro Labore** (vêm do PHD se cadastrados), **Lucro Excedente** (%). Lançamento mensal (dá para transportar ao mês seguinte); calcula IRRF.

---

## 7. Inventário, Bloco K, cartão e combustível

### Inventário e estoque
Índices: [Inventário e Estoque](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal) · [Movimentos](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/movimentos-fiscal) · [Importadores](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/importadores)

- [Movimento de Inventário](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/movimentos-fiscal/movimento-de-inventario) — `Lançamentos › Inventário e Estoque › Movimento de Inventário` → empresa e período. Base do Livro Inventário e do H010: código, NCM, **Conta do Inventário**, unidade, grupo, quantidade, valor unitário, valor para IR, alíquotas, **posse**; Complemento (motivo, CST, base, ICMS). Editar, Excluir, Localizar, Imprimir, Visualizar.
  - ⚠️ **Exclusão do Cadastro por Período** › **Sim**: apaga **todo** o movimento do período.
  - **Edição em Bloco** (assistente: tipo de seleção, campos, produtos › Concluir) ⚠️.
- [Produção e Estoque](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/movimentos-fiscal/producao-e-estoque) — `… › Produção e Estoque` → empresa, período, produto: documento, CFOP, quantidades, saldo a transportar, valores.
- [BI - Inventário](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/movimentos-fiscal/bi-inventario) — `… › BI - Inventário` → tipo de BI › OK › empresa, períodos › **Filtrar**; **Exportar** (só consistente; somar ST interna ao custo › Confirmar), Localizar, Imprimir (Visualizar, Imprimir, **No Cliente** envia e-mail), Fechar Consulta.
- Importadores (assistentes): [Inventário do Automação Comercial](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/importadores/inventario-fiscal) · [Inventário Personalizado](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/importadores/inventario-personalizado) (empresa, código principal/específico, **Substitui produtos com códigos iguais?** ⚠️, período, posse, arquivo, linha inicial, colunas › Executar) · [Importador de Estoque](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/inventario-e-estoque-fiscal/importadores/importador-de-estoque) (planilha **XLS**; linha inicial e colunas › Executar).

### [Controle da Produção/Estoque - Bloco K](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/movimento-sped/controle-da-producao-estoque-bloco-k)
`Lançamentos › Movimento SPED › Controle da Produção/Estoque - Bloco K` → empresa e período ([índice Movimento SPED](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/movimento-sped)).
- Abas: **Ficha Técnica** (produto, insumos, quantidade, % de perda), **K200** (estoque; indicador 0, 1, 2), K210/K215, K220, K230/K235, K250/K255, K260/K265, K270/K275, K280, K290–K292, K300–K302. Sempre **Adicionar** › preencher › **Gravar**.
- **Verificar Pendências**.
- ⚠️ **Importar Dados › Importação Personalizada**: **apaga e reescreve** o movimento do mesmo período e registro.

### Cartão ([índice](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/cartao))
- [Operação com Cartão](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/cartao/operacao-com-cartao) — `Lançamentos › Cartão › Operação com Cartão`; registro 1600 (extinto em 01/2022, só retroativo).
- [Operações de Pagamento Eletrônico](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/cartao/operacoes-de-pagamento-eletronico) — `Lançamentos › Cartão/Pagamento › Operação de pagamento eletrônico`; registro **1601**: instituição pagadora, intermediadora, vendas, serviços, outros; Relatório.
- [Administradora de Cartão](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/cartao/administradora-de-cartao-fiscal) — cadastro.

### Combustível ([índice](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/combustivel-fiscal))
- [Movimento de Combustível](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/combustivel-fiscal/movimento-de-combustivel-fiscal) — empresa configurada; abertura, recebido e vendido no dia, **Recalcular Fechamento Físico**, botão **Livro**.
- [Cadastro de Bombas](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/combustivel-fiscal/cadastro-de-bombas) — bombas, bicos, lacres.

---

## 8. Apuração de ICMS, ST e IPI

### Outros débitos e créditos ([índice](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal)) — ajustes da apuração

#### [ICMS](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/outros-debitos-e-creditos-icms)
**Menu:** `Lançamentos › Outros Débitos e Créditos › ICMS` → empresa → **Novo** (período e empresa).
Estornos, outros débitos/créditos e anotações de guias; vai para o livro de apuração.
- Abas: **Débitos do Imposto** (outros débitos, estorno de créditos), **Crédito do Imposto** (outros créditos, estorno de débitos), **Apuração do Saldo** (observações do saldo devedor), **Informações Complementares** (débitos especiais, valores declaratórios).
- Linha (botão novo): **Observação**, **Valor**, **Ocorrência**, **Código do Ajuste**, **Receita**, **Lanç. Automático** › **Gravar** (a linha) e **Gravar** (o lançamento).
- Excluir › **Sim** ⚠️.
- **Robô:** são dois níveis de **Gravar** (sugestão: conferir a linha na aba antes do segundo).

#### [Substituição Tributária](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/outros-debitos-e-creditos-substituicao-tributaria)
`Lançamentos › Outros Débitos e Créditos › ICMS ST` → empresa e **UF** → **Novo**. Mesmas abas e campos; o botão adicionar inclui informações do ajuste e documentos fiscais; Informações Complementares tem **Guias de Recolhimento** (número, data, valor, órgão) e **Guia de Informação**. Excluir › **Sim** ⚠️.

#### [IPI](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/outros-debitos-e-creditos-ipi)
`Lançamentos › Outros Débitos e Créditos › IPI` → empresa → Novo › período. Demonstrativo de Créditos (estorno de débitos, outros créditos), de Débitos (estorno de crédito, ressarcimento; **Outros Débitos** vem do campo Ajuste das notas), com **Integração Contábil**; Apuração do Saldo; Distribuição do Saldo (dados da guia, em geral só lembrete). **Marcar/Desmarcar para Exportação** › **Sim**.

#### Específicos de outros estados
- [Restituição ST (CAT 17/99)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/outros-debitos-e-creditos-icms/movimento-de-restituicao-st) — SP.
- [Outras Apurações (registro 1900)](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/outras-apuracoes) — só AM e RS.
- [RIOLOG Lei 9.025/20](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/apuracao-riolog-lei-9-025-20) — RJ.

### Consultas e relatórios de apuração (aba ICMS e IPI)
- [Saldo de ICMS e IPI](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/saldo-de-icms-e-ipi) — `ICMS e IPI › Saldo de ICMS e IPI`: empresa, período, **ICMS** (Normal ou ST; UF só na ST) ou **IPI** › **Consultar**. Bases, saldos, totais de entradas e saídas.
- [ICMS/IPI por nota](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-consultas-fiscal/icms-ipi-por-nota) — `ICMS e IPI › Outras Consultas › ICMS/IPI por nota`: empresa, referência (vazia = tudo), Entrada/Saída/Todos, imposto, **Os valores serão** (**Com Diferença**, Sem Diferença, Todos), alíquota › **Consultar**. Útil para achar nota que não fecha ([índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-consultas-fiscal)).
- [Resumo dos Tributos](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-consultas-fiscal/resumo-dos-tributos) — `ICMS e IPI › Outras Consultas › Resumo dos Tributos`: empresa, período › **Visualizar**. Saldos de ICMS/IPI e base e valor de PIS, COFINS, IRPJ, CSLL e Simples. **No Cliente** envia por e-mail ⚠️. Bom ponto de conferência do mês (sugestão).
- [Apuração Sintético](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/apuracao-sintetico) — `ICMS e IPI › Apuração Sintético › ICMS | IPI`: Consolidado (matriz/filial), referência, quebra mensal › Visualizar/Imprimir.
- Outros relatórios ([índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal)): [Faturamento](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal/faturamento-fiscal) (referência, indexador, modelo) · [Faturamento com Provisão](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal/faturamento-com-provisao) (importa do Fiscal, meses e % de provisão) · [Fornecedores](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal/fornecedores-fiscal) · [Serviços de Transporte](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal/servicos-de-transporte) · [Desoneração ICMS](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal/desoneracao-icms) (embarcações) · [Demonstrativo do Crédito Presumido](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outros-relatorios-fiscal/demonstrativo-do-credito-presumido) (SC).
- [GIA ST](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-fiscal/gia-st-fiscal) — `ICMS e IPI › Outras › GIA ST`: contribuinte substituto em outra UF; exige a IE de substituto no cadastro; referência, retificadora, UFs favorecidas, caminho › empresas › Concluir. Conferência do ST: relatório **Conferência de ST**.

---

## 9. Guias (ICMS, DARF, gerenciador) e e-CAC

Nas telas de guia, a ajuda costuma terminar em **Visualizar** (prévia) ou **Imprimir** (direto) › empresas › **Gravar**.
**Robô:** pela ajuda, os resíduos (valor abaixo do mínimo) aparecem depois de imprimir a guia; para só conferir, usar Visualizar (sugestão).

- [Guia de ICMS](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/guia-de-icms) — índice (o destaque da página é a DARE-SP, de SP).
- [Apurados](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/guia-de-icms/apurados) — `ICMS e IPI › Guias de ICMS › Apurado`: **Referência**, **Subst. Tributária** (+ **Estado**), Base, **Data Pgto.**, **Data Vencimento**, Indexador, **Totaliza Guia**, **Guia Complementar**, mensagem, **FECP/FCP**, parcelada, **Gerar Protocolo no Wprotocolo**, Modelo, vias › Visualizar/Imprimir › empresas › Gravar. (Opções de RJ e MT na mesma tela.)
- [Diferencial (DIFAL)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/guia-de-icms/diferencial) — `… › Diferencial › DIFAL` (uso/consumo e ativo, nas entradas) ou `DIFAL Consumidor Final` (saídas, EC 87/15): referência, vencimento, indexador (só com **Imposto Indexado** nas opções). Recolhe mesmo com saldo credor.
- [Antecipação Parcial](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/guia-de-icms/antecipacao-parcial) — `ICMS › Guias de ICMS › Antecipação Parcial` (**inclui MG**): data inicial/final, **Estado**, ST, base, pagamento, vencimento, indexador, totaliza, complementar, mensagem, FCP, parcelada, Wprotocolo, modelo pré-impresso/desenhado, vias.
- [Complementação de Alíquota](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/guia-de-icms/complementacao-de-aliquota-to) — TO.
- [GNRE / Guia Nacional de Recolhimento](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/guia-de-icms/guia-nacional-de-recolhimento) — `… › Guias de ICMS › GNRE` → empresa, UF, período → **Novo**. ST devido a outra UF: data, IE do substituto, **UF Favorecida**, banco, autenticação, vencimento, mês/ano, convênio, **Cód. da Receita**, **Cód. Obrigação**, **Débito extra-apuração**, principal, devolução, ressarcimento, atualização, juros, multa, valor; aba **Processo**.

### DARF ([índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/darf-ipi))
- [DARF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/darf-ipi/darf) — `ICMS e IPI › DARF IPI › DARF` ou `Federal › DARF › DARF`: empresa, referência, pagamento, vencimento; marcar impostos (PIS, COFINS, IPI, CSRF/IRRF Tomador, IRPJ, CSLL, previdenciária); fornecedores (se a opção por fornecedor estiver ligada); **Totalizada**, **Com código de barras**, **Guia complementar** (pega diferença desde a principal), Mensagem Personalizada › **Gerar**.
- [Resíduo do DARF/DAS](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/darf-ipi/residuo-do-darf-das-fiscal) — `ICMS e IPI › DARF IPI › Resíduos do DARF/DAS` (ou `Federal › DARF`): empresa e mês; valores abaixo do mínimo; **duplo clique** no resíduo a usar › opção.

### [Gerenciar Guias](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/gerenciar-guias-fiscal)
**Menu:** `ICMS e IPI › Gerenciar Guias` (abre a aba **Gerenciar Guias**).
- Filtros: Empresa, **Período de vencimento**, Impresso, Datas, Pago, UF › **Aplicar Filtro** (preenchimento parcial serve).
- **Guias › Nova Guia:** tributo, empresa, código de barras, parcelamento/quotas, apuração inicial/final, vencimento, **Pagamento Até**, data de baixa, valor, status, multa (vazio = Multas GPS), descrição para o E116 › **Confirmar**. Calcula juros e multa de tributos federais em atraso.
- Editar / Excluir ⚠️: `Guias` › **duplo clique** na guia.
- Imprimir / Visualizar Impressão (assistente: tipo de arquivo, vias › Concluir).
- **Baixar Guia** (ou **botão direito**): data de baixa, **conta da baixa, conta de juros, conta de multa** › **Aplicar**.
- **Estornar Baixa** (ou **botão direito › Estornar Guia**).
- **Exportar para Excel**, Cenários, **Resíduo**, Relatório de DARF de Beneficiários, **Relatório de Controle de Guias** (pagas, abertas ou todas).

### [Central e-CAC](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/central-e-cac)
`Meu Gerente › Central e-CAC`. Consulta no e-CAC as guias pagas, **baixa automaticamente** ⚠️ e obtém comprovantes.
- **Configurar Empresas:** duplo clique › **Utiliza e-CAC** › aba **Acesso e-CAC** (certificado A1/A3 ou código de acesso) › **Ocorrências** (avisar atraso ou X dias antes) › Gravar.
- **Procurações em Bloco** (certificado, empresas › Importar); **Gerenciar Guias**; **Exportar** (planilha).

---

## 10. Simples Nacional

### [Central Simples Nacional](https://ajuda.alterdata.com.br/display/WFISCAL/Central+Simples+Nacional)
Aba **Central Simples Nacional**: PGDAS, guias DAS, DEFIS, recibos e relatórios, integrada ao **Integra Contador** (Serpro).

#### [Conferir DAS](https://ajuda.alterdata.com.br/wfiscal/central-simples-nacional/conferir-das)
**Menu:** `Central Simples Nacional › (aba DAS)`.
- **Filtrar:** empresa, período › **Exibir declarações**. Se não existe declaração do período, **o sistema apura e cria o registro** (a consulta grava).
- **Recalcular:** marcar a declaração › **Recalcular** (reapura pela escrituração) ⚠️.
- **Visualizar:** **Visualizar** › documentos (dá para gerar o **Relatório Alterdata**: Completo, Simplificado ou Planilha PGDS; escolher RTM) › modo de geração › **Concluir**.
- ⚠️ **Enviar** / **Enviar em Bloco**: transmite ao governo. **Visualizar em bloco** só gera documentos.
- **Gerenciar uso da API Serpro:** marcar DAS e/ou DEFIS por empresa (marcação em bloco) › Gravar. **Certificados** › Configurar (ou para várias empresas) › origem, arquivo e senha › **Importar**.
- **Cenários › Configurar Cenário:** descrição, **Selecionar empresa** › Gravar.
- **Avaliar Recurso**: pesquisa de satisfação (ignorar).
- **Robô:** antes de enviar, o movimento do mês precisa estar escriturado e conferido; mostrar o valor ao Vitor e só transmitir com ordem dele (sugestão).

#### [Conferir DEFIS](https://ajuda.alterdata.com.br/wfiscal/central-simples-nacional/conferir-defis)
**Menu:** `Central Simples Nacional › (aba DEFIS)`.
- Filtrar como no DAS; se não existe, **pergunta se deseja criar** e abre a configuração.
- Criar: **Ano para Processamento**, apuração do estoque inicial e final, **Situação Especial**, **Tipo de evento** e data, **Sem movimento**, indicador; **Configurar Preenchimento** (integra valores do Contábil e do cadastro de CFOPs) › **Concluir**.
- Recalcular (permite mudar períodos) ⚠️; Visualizar (modo **Salvar**: diretório e **Personalizar nome dos arquivos** por variáveis); em bloco; ⚠️ **Enviar** / **Enviar em Bloco** (API Serpro, com retorno).

### [Simulador CBS/IBS para o Simples](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=363593818)
**Menu:** `Federal › DAS/SIMEI › Simulador CBS/IBS` ou `Central Simples Nacional › Simulador CBS/IBS` (ou Central Reforma Tributária).
Compara recolher CBS/IBS **por dentro** x **por fora** do DAS (a partir de 2027). Só planejamento.
- Manual ou automático (código da matriz + período; campos continuam editáveis). Usa sempre **competência**.
- **RBT12** igual ao do relatório da DAS; **Entradas** = valor contábil das entradas + ISS tomador, matriz e filial, fora as situações 02–05 (restringível por CFOP em **Configurações de preenchimento**).
- **% Vendas PJ** = faturamento com CNPJ válido ÷ faturamento total (CFOP/operações marcados IRPJ/SIMPLES; fora duplicata e receita financeira).
- **Outras despesas**, **% Aproveitamento de crédito** (base = (entradas + outras) × %), **CBS 9,5** e **IBS 0,1** por padrão, **Ano de projeção** (tabelas 2027 e 2028 já vêm).
- Edição de anexos (redução de CBS/IBS por movimento; não duplica anexo); relatório consolidado e por anexo.

### [Simples Nacional nos Lançamentos](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/simples-nacional-fiscal)
#### [Ajustes Movimentação](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/simples-nacional-fiscal/ajustes-movimentacao)
`Lançamentos › Simples Nacional › Ajustes Movimentação` → empresa do Simples → **Novo**.
- Mês, tipo de movimento: **Fixo** (valor), **Isenção** (tipo de receita, base), **Redução** (receita, base, alíquota), **Dedução** (receita, valor); tributo **ICMS** ou **ISS** › Gravar.
- Isenção e dedução podem ser automáticas, configurando o cadastro **Estados - Redução**.
- Editar, Excluir; ⚠️ **Exclusão por Período** (período e tributo › Excluir).

#### [Regime de Caixa](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/simples-nacional-fiscal/regime-de-caixa)
`Lançamentos › Simples Nacional › Regime de Caixa` → empresa e período (precisa estar em regime de caixa).
- **Novo:** Tipo de Receita, **Receita Bruta**, **Valor Recebido (manual)**, **Juros (manual)**, **Devoluções Recebidas**; abas **Notas do período** e **Redução Z** (Adicionar › marcar › Confirmar) › Gravar.
- **Imprimir** (layout; opção de recalcular receitas e encargos dos meses anteriores ⚠️) › OK.
- ⚠️ **Reimportar**: **apaga todo o Registro de Caixa** e recarrega do movimento (perde o manual); confirmar.
- **Gerar DAS** e **Cadastrar Tabelas Simples** (Tipo de Receita, Anexos, Folha/Encargos do Anexo V, Sublimite, Redução, Limites/Majoração).
- [Cheque Moradia](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/simples-nacional-fiscal/cheque-moradia) — GO.

### DeSTDA ([índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/destda-fiscal))
Declaração de ST, DIFAL e antecipação das empresas do Simples.
- [Configurações](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/destda-fiscal/configuracoes-destda) — `ICMS e IPI › DeSTDA › Configurações DeSTDA`: empresa › Novo: referência, responsável (contador ou sócio), qualificação do assinante, indicadores de entrada, exigibilidade, escrituração contábil e operações.
- [Gerador](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/destda-fiscal/gerador-destda) — `ICMS e IPI › DeSTDA › Gerador DeSTDA`: empresa, **Arquivo** ou **Relatório**, finalidade, mês, diretório › **Concluir**.

---

## 11. SPED, livros fiscais e Sintegra

### [SPED ICMS/IPI (EFD)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sped-icms-fiscal)
**Menu:** `ICMS e IPI › SPED ICMS › SPED ICMS` → (tela de ajuda) **Avançar**.
- **Período (mês/ano)**, **Versão do layout**, **Finalidade** (Original ou Substituto), **Layout do Bloco K** (Simplificado, Completo, só saldos), **Gerar bloco H - Inventário** (período e **Motivo do Inventário**), **Tipo do Item**, **CIAP** (bloco G), local dos arquivos › **Avançar** › empresas › **Concluir**.
- Gera o arquivo; a página não fala em transmitir.

Roteiro de conferência antes de gerar (ordem é sugestão):
1. [Gerente SPED ICMS](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/gerente-sped-icms) — `Meu Gerente › Gerente SPED ICMS`: período; **Consultar** (empresa; Mês atual, Mês anterior ou datas › **Filtrar**); **Detalhas** na obrigação › **Corrigir**; **Atualizar**.
2. [Pré-Validador SPED ICMS](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sped-icms-fiscal/pre-validador-sped-icms) — `ICMS e IPI › SPED ICMS › Pré-Validador SPED`: empresa, período, Entrada/Saída/Todas, agrupamento › **Listar**.
3. [Ajuste Movimento SPED](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sped-icms-fiscal/ajuste-movimento-sped) — `ICMS e IPI › SPED ICMS › Ajuste Movimento SPED` (ou `Federal › SPED Contribuições`, ou pela consulta Notas Fiscais e Produtos): período, empresas, tipo de ajuste › **Avançar** (vínculos) › **Concluir** ⚠️ altera em massa. Ajustes: alíquota/CST dos itens por cliente/fornecedor; CST PIS/COFINS/IPI por produto ou CFOP; CST ICMS/IPI por CFOP ou nota; natureza da base de crédito; natureza da receita no produto; regime de bebidas/combustíveis; unidade de medida (opção **Sobrepor todos os itens**); CAT 66/2018 (só SP).

### SPED Contribuições
[Página índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462807): EFD PIS/COFINS. Aponta para gerar Detalhado, Consolidado, RET, sem movimento, Bloco I, registro 0500, Ferramenta de Apoio, regime de caixa e exigibilidade suspensa (páginas fora deste bloco). Menu citado: `Federal › SPED Contribuições`.
- [Layout Importação SPED](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=66852545): só remete aos requisitos do arquivo de integração.
- [Central eContador](https://ajuda.alterdata.com.br/display/WFISCAL/Central+eContador) — aba **Central eContador**: login com Passaporte, período › **Filtrar** › **Download** (ou duplo clique) › diretório › OK. Baixa os SPED enviados.

### Livros fiscais ([índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/livro-fiscal))
- [Impressão de Livros](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/livro-fiscal/impressao-de-livros-fiscais) e [Primeiros passos](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/livros-fiscais) — `ICMS e IPI › Livros Fiscais › Livros Fiscais`: empresas › Avançar › números e páginas › Avançar › **Referência**, **Estado** (selecionar gera o livro de ICMS ST), Tipo, Modelos, datas de abertura/encerramento › Avançar › indexador, margem, tipo de impressora, termos (mensal/anual), **Modo de impressão** (Visualizar, Imprimir, **No Cliente** ⚠️ envia ao e-Contador/e-mail) › **Concluir**.
- [Personalizados (RTM)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/livro-fiscal/livros-fiscais-personalizados) · [Autorização (PED)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/livro-fiscal/autorizacao-ped) · [Mapa Resumo ECF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/livro-fiscal/mapa-resumo-ecf) · [Número do Livro](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/livro-fiscal/cadastro-do-numero-do-livro) (PB, DF, PR, GO).

### Sintegra e outros arquivos
- [Geração de Livro em Disco / Sintegra](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/geracao-de-livro-em-disco-sintegra) — `ICMS e IPI › SINTEGRA › SINTEGRA`: datas, UF (manter **Todos os Estados**), registros opcionais › Concluir.
- Registro 88: [layout](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/geracao-de-livro-em-disco-sintegra/cadastro-do-layout-do-registro-88) e [movimento](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/geracao-de-livro-em-disco-sintegra/movimento-registro-88) (por UF; Confirmar).
- [Outras (índice)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-fiscal) · [GI ICMS](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-fiscal/gi-icms) (`ICMS e IPI › Outros › GI ICMS`; por IE ou CFOP) · [Convênio 115/03](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-fiscal/convenio-icms-115-03) (gera arquivos de energia/comunicação; marca de substituto) · [Outros Arquivos](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-fiscal/outros-arquivos) (arquivo em disco para a SEFAZ; **Geração do arquivo** › UF, datas, estoque › Gerar; ou Exportar) · [Outros Relatórios](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/outras-fiscal/outros-relatorios) (`Ferramentas › Relatórios`: guias e declarações estaduais).

---

## 12. SPED Reinf, DCTFWeb e Informe de Rendimentos

### [Aba DCTFWeb REINF/MIT](https://ajuda.alterdata.com.br/display/WFISCAL/Central+SPED+Reinf)
- **SPED Reinf** (filtrar): empresa, por referência ou retorno, período › **Filtrar**. No grupo SPED Reinf há ainda: gerar, **Envio Fechamento em Bloco** ⚠️ (referência, empresas; **Selecionar Todos(as) em Aberto** › **Enviar**), Alíquotas Produtor Rural, Movimento de Associação Desportiva, Movimento de Pagamentos/Créditos, Responsáveis.
- **Certificados** › Configurar (uma ou várias empresas) › origem, arquivo e senha › Importar.
- **Consultar Atividades:** aba Atividades (empresa, data/hora; opções: tempo real, outras máquinas, só erros) › Filtrar; salvar a consulta; abas de empresas processadas/não processadas e **Exclusividade/Paralisação** do **Observador Reinf** (rodar só nesta máquina ou paralisar em todas ⚠️).
- **Conferência › Relatório:** referência, Carga Inicial / Eventos periódicos / Resultado fechamento, filtro, ambiente › empresas › modelo › imprimir, visualizar ou enviar ao cliente › Concluir.

### [Gerar SPED Reinf](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-reinf/gerar-sped-reinf)
**Menu:** `Federal › SPED Reinf › SPED Reinf`.
- Tipo: **Carga Inicial** ou **Eventos Periódicos** (mensal, pede data) › Avançar › empresas › Avançar › certificado (se faltar) › **Processar**. Eventos vão para a Central SPED Reinf.
- ⚠️ Automatismos citados: o **R-2099** (fechamento) é gerado, com envio **manual**; reapurar um período já fechado **gera e envia sozinho o R-2098** (reabertura) e um novo R-2099 para envio manual; evento já enviado que deve sair **gera e envia sozinho o R-9000** (exclusão). Sem movimento: gera R-2099.
- Periódicos: R-2010/2020 (serviços), R-2030/2040 (desportiva), R-2050 (produção rural), R-2060 (CPRB).
- O aviso na página de que a série R-4000 não estava em produção é de 2022 (as demais páginas já tratam R-4010/R-4020).
- **Robô:** "Processar" pode transmitir em reprocessamento: nunca rodar sem ordem do Vitor (sugestão).

### Cadastros e movimentos da Reinf
- [Alíquota Produtor Rural](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-reinf/aliquota-produtor-rural) — `Federal › SPED Reinf › Alíquota Produtor Rural`: referência, **GILRAT**, **SENAR**.
- [Recursos de Associação Desportiva](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-reinf/recursos-recebidos-repassados-por-associacao-desportiva) — `Federal › SPED Reinf › Movimento de Associação Desportiva`: CNPJ, recebido/repassado, tipo, valores.
- [Responsáveis](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-reinf/responsaveis) — `Federal › SPED Reinf › Responsáveis`: nome, CPF, contato.
- [Movimento de Pagamentos/Créditos](https://ajuda.alterdata.com.br/wfiscal/dctfweb-reinf-mit/movimento-de-pagamentos-creditos) — `Central SPED Reinf › SPED Reinf › Movimento de Pagamentos/Créditos` (nome da aba como a página traz; a aba atual aparece como DCTFWeb REINF/MIT). Para o que não vem de nota: empresa e mês.
  - **R4010 (PF):** fato gerador, tipo (Outros ou **Lucros e Dividendos**), beneficiário (fornecedor PF ou sócio), natureza de rendimento, bruto, base e alíquota IRRF, parcela isenta (moléstia), exterior (NIF).
  - **R4020 (PJ):** idem, com tipo Cartão de Crédito; retenções de IRRF, CSLL, PIS e COFINS.

### [Informe de Rendimentos](https://ajuda.alterdata.com.br/wfiscal/dctfweb-reinf-mit/informe-de-rendimentos-sped-reinf)
**Menu:** `DCTFWeb REINF › SPED Reinf › Informe de Rendimentos` → empresa, **ano-calendário** › **Filtrar**.
- No primeiro acesso ao ano, carrega o que foi transmitido (R-4010/R-4020). Abas **Beneficiário pessoa jurídica** e **pessoa física** (Tributáveis, Isentos, Plano de Saúde): **Novo** / editar, **Adicionar** período, natureza, valor, código de receita, IRRF.
- ⚠️ **Atualizar** refaz a importação e **substitui o movimento atual** (inclusive ajustes manuais).
- Relatório: um PDF por beneficiário, e-mail ou e-Contador. **Demonstrativo** (ao lado de Relatório): mensal (MM/AAAA) ou anual, Consolidado / Por Beneficiário / Completo, para bater com o painel da Receita; ao salvar cria a pasta `Código - Nome` da empresa.
- Se a Reinf foi enviada por outro sistema, a carga pode vir incompleta.

---

## 13. Integração contábil (o que sai do Fiscal para o Contábil)

A exportação em si (`Contábil › Exportar para o Contábil`, [índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63597962)) não está detalhada neste bloco. O que este bloco mostra sobre **onde se definem as contas e a marca de exportado**:

| Origem no Fiscal | Onde ficam os códigos | Marca / desmarca | Seção |
|---|---|---|---|
| Nota de entrada/saída | aba **Integração Contábil** (lançamento e desmembramento) | **Desmarcar Integração Contábil** › Sim | 2 |
| Duplicata da nota | **código de lançamento automático** na aba Fatura/Duplicata | — | 2 |
| Nota de serviço | **Códigos Automáticos** (aba Complemento) | **Marcar/Desmarcar Nota para Exportação** | 3 |
| Baixa de duplicata | lançamentos de **Baixa, Desconto, Juros**; **data contábil** | **Marcar e Desmarcar baixa para Exportação Contábil** (coluna Exp.) | 6 |
| Cupom / Redução Z | lançamento automático, centro de custo; tipo de valor contábil e de ICMS | **Exportado para a contabilidade** | 2 |
| Receita/dedução por competência | **Integração Contábil** na aba Dados | coluna **Exportado** | 6 |
| Ajustes de ICMS / ST | **Lanç. Automático** em cada linha | — | 8 |
| Ajustes de IPI | Lanç. Estorno Débito / Outros Créditos | **Marcar/Desmarcar para Exportação** › Sim | 8 |
| Guia baixada | **conta** de baixa, juros e multa | **Estornar Baixa** | 9 |

- Os códigos automáticos são cadastrados no **Contábil**; as contas de cliente vêm do plano ligado ao WPHD.
- Em outro sentido: **Importar do Contábil** (Movimento Imobiliário) e **Configurar Preenchimento** da DEFIS puxam valores do Contábil.
- **Robô:** para entender um lançamento do razão que veio do Fiscal, olhar a origem pela tabela acima; desmarcar a exportação não é descrito como algo que apague o lançamento já gravado no Contábil, então conferir lá antes de reexportar, para não duplicar (sugestão).

---

## 14. Obrigações estaduais

### Minas Gerais — [DAPI](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/minas-gerais/dapi-mg) ([índice MG](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/minas-gerais))
**Menu:** `ICMS e IPI › Sudeste › DAPI - MG`.
- Modelos: DAPI 1 (empresas normais), DAPI 2 (micro, regime Micro Gerais), DAPI 3 (pequeno porte, Micro Gerais).
- Antes: preencher tudo em `Cadastros › ICMS/IPI › Configurações Gerais de ICMS`; nas notas, a aba **Específico MG** (alíquotas internas das entradas, suspensão, redução etc.) afeta o cálculo.
- Passos: Avançar › empresas › Avançar › observações › **Informações Econômicas** (empresa › Novo: período, nº de funcionários, despesa com folha › Gravar) › Avançar › período e data limite, **substituição**, local do arquivo, responsável contábil, regime especial de entrega / quadros por CST › **Concluir**.
- A ajuda recomenda conferir os dados depois de importar o arquivo no sistema da SEF/MG (SRE).
- Também ligados a MG: Antecipação Parcial (seção 9), DIFAL por nota/item (seção 2), ISS Uniprofissional de BH (seção 3), "Crédito Presumido MG - RET" no índice de Cadastros.

### Outros estados (uma linha)
Índices: [Sudeste](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste) · [Sul](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul) (Nordeste, Centro-Oeste e Norte aparecem no índice [ICMS e IPI](https://ajuda.alterdata.com.br/display/WFISCAL/ICMS+e+IPI), com páginas fora deste bloco).
- ES: [índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/espirito-santo) · [DIEF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/espirito-santo/dief-es) · [DOT](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/espirito-santo/dot-es)
- RJ: [índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/rio-de-janeiro) · [GIA-RJ (extinta, só retificação)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/rio-de-janeiro/gia-rj) · [DUB (extinto)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/rio-de-janeiro/dub-rj)
- SP: [índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/sao-paulo) · [eCredRural](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/sao-paulo/ecredrural-sp) · [GIA-SP](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/sao-paulo/gia-sp-fiscal) · [REDF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/sao-paulo/redf-sp) · [STDA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sudeste/sao-paulo/stda-sp)
- PR: [índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/parana) · [GI-DFC](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/parana/gi-dfc-pr) · [ADRC-ST](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/parana/adrc-st-fiscal)
- RS: [índice](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/rio-grande-do-sul) · [GIA-RS (desde 09/2017 usa o arquivo do SPED ICMS)](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/rio-grande-do-sul/gia-rs)

---

## 15. Mapa de perigo para o robô

| ⚠️ Ação | Onde | Efeito |
|---|---|---|
| **Enviar / Enviar em Bloco** | Central Simples Nacional (DAS, DEFIS) | transmite ao governo |
| **Envio Fechamento em Bloco › Enviar** | DCTFWeb REINF/MIT | transmite fechamento da Reinf |
| **Processar** em período já fechado/enviado | Gerar SPED Reinf | envia sozinho R-2098 e R-9000 |
| **Retificar declarações entregues** / recalcular períodos anteriores | Rotinas Automáticas (Apuração DAS) | retifica e recalcula sem ninguém olhando |
| **Exibir declarações** (DAS) | Central Simples Nacional | cria e apura o registro se não existir |
| **Reimportar** | Simples › Regime de Caixa | apaga o Registro de Caixa |
| **Reimportar Tudo** | Receitas e Deduções › Caixa | regrava o movimento |
| **Apagar as notas e desmembramentos antes** | SPED (Layout Alterdata) | apaga o movimento |
| **Sobrepor notas** / **Sobrepor XML** / **Atualizar produtos** | importadores | sobrescreve notas e cadastro |
| **Importação Personalizada** | Bloco K | apaga e reescreve período/registro |
| **Atualizar** | Informe de Rendimentos | perde ajustes manuais |
| **Exclusão do Cadastro por Período** › Sim | Movimento de Inventário | apaga o período |
| **Exclusão por Período** | Simples › Ajustes Movimentação | apaga ajustes do período |
| **Excluir Baixa** › `CONFIRMO` | Gerenciador de Duplicatas | apaga baixas em bloco |
| **Editar em Bloco › Aplicar/Gravar** | Notas Fiscais e Produtos; ISS, Receitas e Deduções | altera várias notas |
| **Ajuste Movimento SPED › Concluir** · **Ajustar Código de Serviço** | SPED ICMS; Serviços Prestados | altera em massa |
| **Excluir** / **Cancelar** | Nota Fiscal, Cupom | apaga ou cancela documento |
| **Valor Venda** preenchido | Nota Fiscal › Complemento | cria nota de saída |
| **Exportar** | Integração entre Empresas | grava notas nas filiais |
| **No Cliente** | relatórios, livros, carta de correção | envia ao cliente |
| **Apagar movimento em bloco** | Manutenção (só citado no índice) | apaga movimento |

---

## Atalhos e teclas

A ajuda deste bloco **não cita teclas de função nem combinações com Ctrl/Alt**. Só há `Enter`, duplo clique e botão direito.

| Tecla / gesto | Tela | O que faz | Link |
|---|---|---|---|
| **`Enter`** | Nota Fiscal › Geral, campo Fornecedor (código novo) | abre o cadastro do fornecedor | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal) |
| **`Enter`** | Nota Fiscal › Valor Contábil | repete o valor na base de ICMS (e IPI) | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal) |
| **`Enter`** | Nota Fiscal › alíquota % do ICMS | calcula o valor do imposto | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal) |
| **`Enter`** | Nota Fiscal › Ajuste (nota de antecipação) | abre a tela Antecipação Parcial | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal) |
| **`Enter`** | Cupom Fiscal › quantidade e valor unitário | calcula o total | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/cupom-fiscal-fiscal) |
| **Duplo clique** | Área de Trabalho, atalho Escrita Fiscal | abre o sistema | [link](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/acessar-o-sistema-fiscal) |
| **Duplo clique** | Central eContador, arquivo | baixa | [link](https://ajuda.alterdata.com.br/display/WFISCAL/Central+eContador) |
| **Duplo clique** | Gerente Eletrônico, obrigação | marca | [link](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/gerente-eletronico-fiscal) |
| **Duplo clique** | Central e-CAC › Configurar Empresas | abre a empresa | [link](https://ajuda.alterdata.com.br/wfiscal/meu-gerente-fiscal/central-e-cac) |
| **Duplo clique** | Cenários (Notas Fiscais e Produtos) | carrega o cenário | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/notas-fiscais-e-produtos-fiscal) |
| **Duplo clique** | Cenários (ISS, Receitas e Deduções) | carrega o cenário | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/iss-receitas-e-deducoes-fiscal) |
| **Duplo clique** | Restituição ST, movimento (SP) | edita | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/outros-debitos-e-creditos-fiscal/outros-debitos-e-creditos-icms/movimento-de-restituicao-st) |
| **Duplo clique** | Resíduo do DARF/DAS | usa o resíduo | [link](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/darf-ipi/residuo-do-darf-das-fiscal) |
| **Duplo clique** | Gerenciar Guias › Guias | abre para editar, excluir, imprimir, visualizar | [link](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/gerenciar-guias-fiscal) |
| **Botão direito** | Nota Fiscal, sobre a nota | Carta de Correção | [link](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/nota-fiscal-fiscal/carta-de-correcao-fiscal) |
| **Botão direito** | Gerenciar Guias, sobre a guia | Baixar Guia / Estornar Guia | [link](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/gerenciar-guias-fiscal) |
