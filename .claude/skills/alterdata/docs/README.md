# Guia da ajuda oficial do Alterdata (Contábil, Fiscal e DP)

Resumo, com palavras próprias, de **1.108 páginas** da ajuda oficial (ajuda.alterdata.com.br: [Contábil](https://ajuda.alterdata.com.br/wcont), [Fiscal](https://ajuda.alterdata.com.br/wfiscal), [DP](https://ajuda.alterdata.com.br/wdp/departamento-pessoal-14452681.html)), lidas em 03/12/2026. Consultar antes de ensinar uma tela ao robô.

- **Nada aqui foi conferido na tela do Alterdata.** O que vale é a tela: use o pedido `olhar` antes de programar.
- Linhas **Robô:** são dicas; o que é dedução está marcado como sugestão. ⚠️ = apaga, sobrescreve, é difícil de desfazer, transmite ao governo ou envia a terceiros.
- A empresa é de Minas Gerais: o que é de outro estado tem uma linha só.
- Os arquivos são grandes: abra o `## Índice` e leia só a seção, ou procure pela palavra (`grep -n -i "balancete" docs/*.md`).

## Arquivos

| Arquivo | O que cobre |
|---|---|
| [contabil-1.md](contabil-1.md) | Opções que mudam a digitação, lançamentos (lote, simplificado, fixos, saldos), **Consulta de Movimentos e Ajustes em bloco**, Localizar, conciliações (**Concilia Fácil**, bancária, títulos), encerramento, **importação e layouts**, razão, balanço, DRE, Balancete Dinâmico, Trava Contábil, manutenção, declarações |
| [contabil-2.md](contabil-2.md) | Lote e campos do lançamento, lançamento automático, **manutenção que apaga**, encerramento, **Balancete**, Razão Personalizado, balanço, DRE, conciliação bancária, Central Integração, plano de contas, relatórios RTM, LALUR, SPED ECD/ECF, DeRE |
| [fiscal-1.md](fiscal-1.md) | **Nota fiscal** e serviços, consulta e alteração em bloco, **importação de XML e SPED**, receitas e duplicatas, inventário, apuração de ICMS/ST/IPI, guias e e-CAC, **Central Simples Nacional**, SPED ICMS, Reinf, de onde saem as contas da integração, DAPI-MG, **mapa de perigo para o robô** |
| [fiscal-2.md](fiscal-2.md) | Apuração federal, **DAS** e DEFIS, MIT/DCTF, **SPED Contribuições**, **Exportar para o Contábil**, guias e ISS, cadastro de empresa e travas, Escrita Fácil, manutenção, layout TXT de importação, outros estados |
| [dp-1.md](dp-1.md) | **Cálculo da folha** e adiantamento, Folha Dinâmica, anulação, **férias** e provisão, pré-análise do 13º, TRCT (ajuda x robô), **consignado (Crédito do Trabalhador)**, guias, eSocial, exportação contábil agendada, relatórios em arquivo, Rotinas Automáticas, cadastros |
| [dp-2.md](dp-2.md) | **Cálculo da rescisão e TRCT**, **13º** (recalcular), **Contábil › Exportar** e configurações da exportação, eSocial e **DCTFWeb**, **guias** (INSS/GPS, SEFIP/GRRF, DARF), obrigações, Bank Folha, layouts de arquivo, tabelas, manutenção |
| [dp-3.md](dp-3.md) | Folha Dinâmica nas outras abas, lançamentos e **importação TXT**, exclusões, relatórios (**Extrato Mensal**, Relatório Contábil), **simulação e rescisão coletiva**, férias, dissídio, guias avulsas, processo trabalhista, Configurações do Lote contábil, rubricas, DIRF/RAIS, cadastros |

Cada guia diz no começo o que **não** veio no bloco dele; o assunto costuma estar no guia vizinho (a tabela acima já aponta onde).

## Mapa de telas

Caminhos como a ajuda descreve (`Aba › Botão`). A coluna da direita diz em que guia ler.

### Contábil

| Quero | Caminho | Guia |
|---|---|---|
| Consultar uma conta, ajustar em bloco, exportar | `Consultas › Lançamentos` | contabil-1 §3 |
| Achar um lançamento na empresa toda | `Consultas › Localizar Lançamentos` | contabil-1 §3 |
| Ver débito diferente de crédito antes de fechar | `Consultas › Diferença` | contabil-1 §3 |
| Conciliar em massa | `Consultas › Concilia Fácil` | contabil-1 §4 |
| Conciliar o extrato do banco | `Lançamentos › Conciliação bancária` | contabil-1 §4, contabil-2 |
| Lançar em lote | `Lançamentos › Novos` (empresa, Ok, lote) | contabil-1 §2 |
| Ver ou alterar lançamentos já liberados | `Lançamentos › Abrir` | contabil-1 §2 |
| Importar planilha ou arquivo | `Lançamentos › Importar Lançamentos` | contabil-1 §6 |
| Balancete | `Livros e Relatórios › Balancete › Balancete` | contabil-2 (Balancete) |
| Razão | `Livros e Relatórios › Razão › Razão` | contabil-1 §7 |
| Encerrar o exercício (ou desfazer) ⚠️ | `Lançamentos › Encerramento de Exercício` | contabil-1 §5, contabil-2 |
| Integração com DP e Fiscal | `Cadastros › Central Integração` | contabil-2 (Integração) |

### Fiscal

| Quero | Caminho | Guia |
|---|---|---|
| Importar XML ⚠️ | `Lançamentos › Importação e Exportação › NFE/CTE/NFe/NFSe (Certificado A1/A3)` | fiscal-1 §5 |
| Consultar ou corrigir notas em massa | `Lançamentos › Notas Fiscais e Produtos` | fiscal-1 §4 |
| Serviços e receitas | `Lançamentos › ISS, Receitas e Deduções` | fiscal-1 §4 |
| Conferir DAS (a consulta apura e grava) | `Central Simples Nacional` (aba DAS) | fiscal-1 §10 |
| Gerar DAS ⚠️ no "Preencher DAS" | `Federal › DAS › DAS` | fiscal-2 §2 |
| Conferência da DAS (grava a CPP) | `Federal › DAS › Conferência da DAS` | fiscal-2 §2 |
| SPED ICMS e pré-validador | `ICMS e IPI › SPED ICMS` | fiscal-1 §11 |
| SPED Contribuições | `Federal › SPED Contribuições` | fiscal-2 §4 |
| Reinf ⚠️ | `Federal › SPED Reinf › SPED Reinf` | fiscal-1 §12 |
| Mandar para o Contábil ⚠️ (ou desmarcar) | `Contábil › Exportar para o Contábil` / `Desmarcar Exportação` | fiscal-2 §7 |

### DP

| Quero | Caminho | Guia |
|---|---|---|
| Calcular a folha ⚠️ | `Folha › Cálculo da Folha` | dp-1 §2 |
| Conferir por funcionário, memória de cálculo, Excel | `Folha › Folha Dinâmica` | dp-1 §2, dp-3 §2 |
| Folha e resumo do mês num documento | `Folha › Outros Relatórios › Extrato Mensal` | dp-3 §4 |
| Férias ⚠️ no Gravar | `Férias › Cálculo de Férias` | dp-1 §3 |
| Rescisão ⚠️ no Gravar | `Rescisão › Cálculo Rescisão` | dp-2 §2.1 |
| Simular rescisão | `Rescisão › Simulação/Prévia da Rescisão` | dp-3 §5 |
| TRCT | `Rescisão › Relatórios de Rescisão › TRCT (Recibo)` | dp-2 §2.2 |
| Consignado | `Crédito Trabalhador` (e `› Importar`) | dp-1 §6 |
| DCTFWeb e DARF | `Central eSocial › DCTF Web` | dp-2 §7.2 |
| INSS/GPS | `Guias › INSS/GPS` | dp-2 §8 |
| Exportar para o Contábil ⚠️ | `Contábil › Exportar` | dp-2 §5.1 |
| Travar período | `Empresa › Trava Contábil` | dp-1 §9 |

## Atalhos que a ajuda cita

São poucos. A lista completa, tela por tela, está no fim de cada guia (`## Atalhos e teclas`).

| Tecla | Onde | O que faz |
|---|---|---|
| **`Insert`** / **`Delete`** | Contábil, lançamento em lote e simplificado | novo / excluir ⚠️ |
| **`F7`** / **`F6`** / **`F8`** | Contábil, Concilia Fácil | Conciliado / Não conciliado / Pendente (só grava no **Atualizar**) |
| **`Shift` + setas** | Concilia Fácil | seleciona várias linhas |
| **`Alt+B`** / **`Alt+N`** / **`Alt+X`** / **`F2`** | Contábil, DeRE | ajustes em bloco / enviar à Receita ⚠️ / excluir evento ⚠️ / pesquisar |
| **`Enter`** | Fiscal, nota fiscal | repete o valor contábil na base, calcula o ICMS, abre cadastro de fornecedor novo. ⚠️ Com "Utilizar fórmulas de redução de base" = Não, grava o formulário |
| **`Enter`**, **`Espaço`**, duplo clique | DP | confirmar empresa ou período; marcar processo ou funcionário |

No Fiscal e no DP a ajuda lida não cita nenhuma tecla de função.

## Confirmações por palavra digitada

O robô não digita nenhuma sem pedido expresso do Vitor. ⚠️

- `CONFIRMA` / `Confirma`: Apagar Lote, Recuperar Lançamentos Automáticos, Apagar Lançamentos em Bloco e de Partida Simples, Substitui Contas.
- `CONFIRMO`: excluir centro de custo em bloco, excluir rubrica ou funcionário no DP, Excluir Baixa no Gerenciador de Duplicatas.

## Botões que parecem consulta e gravam ou enviam

- Fiscal: **Exibir declarações** (Conferir DAS) apura e cria o registro; **Conferência da DAS** grava a CPP; **Processar** na Reinf pode enviar sozinho a reabertura (R-2098); **No Cliente**, **Enviar**, **Transmitir**, **Preencher DAS** mandam para fora.
- Contábil: **Atualizar** no Concilia Fácil grava todas as pré-conciliações da consulta; **Nr. Páginas** no balancete pode alterar a numeração do cadastro; **No Cliente** envia.
- DP: **Reprocessar** sobrescreve o cálculo; **Compartilhar** envia ao cliente; anular processo apaga as guias junto; **Gerar lote no sistema Contábil Alterdata** grava no Contábil; afastamento com "Enviar alteração para o eSocial" é transmitido sozinho na data limite.

## Para revisar nas rotinas

Nenhuma página lida contradiz [rotinas.md](../rotinas.md) ou [regras-contabeis.md](../regras-contabeis.md). São pontos a conferir; nada no código foi alterado. Em ordem de importância (a ordem é opinião):

1. **Lançamento novo: o lote precisa ser liberado?** No fluxo `Lançamentos › Novos` a ajuda manda `Principal › Liberar` depois de gravar, e lote não liberado pode ficar fora do movimento. O Recuperador de Lançamentos avisa que lançamentos abertos se perdem. A ajuda não diz como fica o lote criado pela Consulta de Movimentos (lá o botão é descrito como "Novo Lançamento Temporário"). Conferir se o "LANCAMENTOS DO NADS" fica Aberto e se aparece no balancete. [Consulta de Movimentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24678982), [Criar Lançamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26524676)
2. **Lançamento novo em período vazio:** a Consulta de Movimentos só deixa criar em empresa que já tenha lançamentos no período. O roteiro deve explicar esse caso. [Consulta de Movimentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=24678982)
3. **Gravar recusado** (lançamento novo, trocar valor ou credora, ajustes em bloco): olhar a data de Fechamento da empresa (o encerramento pode gravá-la) e a Trava Contábil. [Empresas](https://ajuda.alterdata.com.br/display/WCONT/Empresas), [Trava Contábil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=26519585), [Encerramento](https://ajuda.alterdata.com.br/wcont/primeiros-passos-contabil/efetuar-movimentos-contabil/encerramento-do-exercicio)
4. **conferir rescisões, aviso indenizado:** o sindicato pode repartir o aviso nos campos 069 (30 dias) e 095 (o resto) do TRCT. `robo/conferir-rescisao.js` casa verba por valor; se a contabilidade tiver uma linha só somada, as duas verbas sairiam como faltando (dedução). [Sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452838)
5. **Conta a pagar tem de zerar (busca pelo nome):** a exportação do DP pode aglutinar; há "Não aglutinar lançamentos de férias e rescisão" e "Exportar valores de Não eventos por funcionário". Com "Data do processamento", a rescisão vai ao Contábil na data do desligamento e as férias na data de início (quebradas: segunda parte no dia 1). [Exportar](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606526), [Integração agendada](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=97786084)
6. **Reexportar do DP ou do Fiscal:** "Desmarcar Exportação" libera o reenvio, e a ajuda não diz que apaga o lote antigo no Contábil. Conferir antes, para não duplicar. [Fiscal](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/desmarcar-exportacao)
7. **Crédito do Trabalhador na rescisão:** não há regra contábil para o desconto do consignado. Perguntar ao Vitor como contabilizar e conferir. [Crédito Trabalhador](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=267026701)
8. **Salário-família que o DP não calculou:** pode ser configuração (documento do dependente vencido) ou remuneração acima do teto, caso diferente do lançamento contábil errado. [Configurações Opções](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes)
9. **TRCT (`rescisaoDp`):** a ajuda cita data da homologação, modelo de TRCT e sócio que assina, e marca funcionário por duplo clique (o robô usa Seleciona Todos). Para uma pessoa só, testar o duplo clique; se o Avançar não passar, olhar esses campos. [Relatórios de Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120)
10. **Valor do TRCT menor que o esperado:** faltas lançadas em `Outros Lançamentos › Faltas` reduzem as férias pagas na rescisão; o arredondamento da empresa explica diferença pequena no líquido (essa ligação é dedução). [Faltas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462212)
11. **Fiscal (`robo/alterdata_fiscal.py`):** a lista `PROIBIDOS` não tem Editar, Aplicar, Enviar, Processar, Reimportar, Liberação nem Importar, que gravam ou transmitem em telas do Fiscal. Rever antes de ensinar rotina nova ali. Na consulta de ISS há o filtro "Data de Movimento" (referência ou pagamento): conferir se o padrão é o desejado. [ISS, Receitas e Deduções](https://ajuda.alterdata.com.br/wfiscal/lancamentos-fiscal/iss-receitas-e-deducoes-fiscal)
12. **Para as próximas rotinas:** aplicação BB da 363: o layout personalizado de importação (colunas A a J) está em contabil-1 §6. Férias: confirmar antes a forma de provisão da empresa (Total, Mensal ou Mensal + Ajustes), em dp-1 §3.

## Falhas notadas na própria ajuda

Algumas páginas mandam clicar na aba errada (Rescisão e 13º no DP; ISS no Fiscal), o Balancete anual por centro de custo aponta o menu do Orçamentário, e a de lançamento múltiplo troca as descrições de devedora e credora. Estão anotadas nos guias: na dúvida, vale a tela.
