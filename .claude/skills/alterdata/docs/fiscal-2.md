# Alterdata Fiscal (parte 2): guia resumido da ajuda oficial

Cobre a segunda metade da ajuda do Fiscal (239 páginas): apuração federal, Simples Nacional, obrigações federais, SPED Contribuições, notas, guias, integração contábil, cadastros, manutenção, layout de importação e as telas de outros estados.
É resumo com palavras próprias; a fonte é o link de cada tópico. O que vier marcado como "(sugestão)" é dedução para o robô, não está na ajuda.
⚠️ = apaga, sobrescreve, é difícil de desfazer ou envia dados para fora.
Nenhum caminho aqui foi conferido na tela. Antes de ensinar o robô, olhe a tela.

## Índice

1. [Apuração federal e relatórios do fechamento](#1-apuração-federal-e-relatórios-do-fechamento)
2. [Simples Nacional](#2-simples-nacional)
3. [Obrigações e serviços federais](#3-obrigações-e-serviços-federais)
4. [SPED Contribuições](#4-sped-contribuições)
5. [Notas e lançamentos](#5-notas-e-lançamentos)
6. [Guias, ISS e municipal](#6-guias-iss-e-municipal)
7. [Integração contábil](#7-integração-contábil)
8. [Cadastro de empresa, trava e controles](#8-cadastro-de-empresa-trava-e-controles)
9. [Demais cadastros](#9-demais-cadastros)
10. [Manutenção e configurações do sistema](#10-manutenção-e-configurações-do-sistema)
11. [Minas Gerais: o que aparece neste bloco](#11-minas-gerais-o-que-aparece-neste-bloco)
12. [Layout de importação (arquivo TXT Alterdata)](#12-layout-de-importação-arquivo-txt-alterdata)
13. [Outros estados (uma linha cada)](#13-outros-estados-uma-linha-cada)
14. [Atalhos e teclas](#atalhos-e-teclas)

---

## 1. Apuração federal e relatórios do fechamento

### BI Tributos Federais
Links: [consulta](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/bi-tributos-federais) · [primeiros passos](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/apuracao-do-imposto/bi-tributos-federais-fiscal)
- **Caminho:** `Federal › BI Tributos Federais`
- Consulta o que a empresa tem a recolher (PIS, COFINS, CSLL, IRPJ e demais tributos federais). É a tela de conferência da apuração.
- Campos e botões: empresa, período, agrupamento **por período** ou **por tributo**, seleção de **Tributos** (vêm todos), **Consultar**, **Visualizar**, **Imprimir**, **No Cliente** (formato e destino; em **Outros**, informa o e-mail), **DARF**, **Visualizar relatório comparativo da exclusão do ICMS no PIS/COFINS**, **LC nº 224/2025 (IRPJ/CSLL)**.
- Avisos:
  - IRPJ/CSLL trimestral com antecipação, no fim do trimestre: "Deseja abater os valores referentes a antecipação de IRPJ apurados em DARFs de períodos anteriores?" (**Sim** abate no relatório).
  - Pergunta para demonstrar o adicional de IR no período (**Sim** opcional).
  - Receita bruta de atividades não desoneradas igual ou acima de 95% da total: a desoneração não é calculada.
- **Robô:** são duas perguntas possíveis depois do Consultar; a do abatimento muda o número mostrado, então não responder no automático sem regra do Vitor (sugestão). ⚠️ **No Cliente** envia o relatório por e-mail.

### DARF pelo BI Tributos Federais
Link: [impressão de DARF](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/apuracao-do-imposto/bi-tributos-federais-fiscal/impressao-de-darf-pelo-bi-tributos-federais)
- **Caminho:** `Federal › BI Tributos Federais › Consultar › DARF`
- Campos: **Empresa** (**Marcar todos**), **Referência Inicial/Final**, **Data pagamento**, **Data vencimento** (sugerida igual ao pagamento), **Impostos**, **Exibir por** (Empresas ou Guias), **Número de vias**, **Totalizada** (já marcada), **Com código de barras** (desabilita o vencimento), **Guia complementar**, **Mensagem personalizada**, **Impressão** (**Formulário de guia**; Visualizadas, Impressas ou Enviadas ao cliente), **Gerar**.
- Aviso: empresa sem guia vinculada ao tributo abre aviso; **Sim** leva à tela **Vínculo de guias** (escolher guia › **Selecionar** › empresa › **Vincular**).
- **Robô:** conferir antes se as guias estão vinculadas no cadastro da empresa; não vincular guia por conta própria (sugestão). ⚠️ opção de enviar ao cliente.
- Existe ainda a opção `Federal › DARF › DARF` (empresa, período de apuração, data de pagamento, vencimento, **Gerar**), citada em [Lançar Notas do SPED](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado/lancar-notas) como necessária para os registros M205/M605.

### Lei Complementar nº 224/2025 (IRPJ/CSLL)
Link: [LC 224/2025](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/lucro-presumido-real/lei-complementar-n-224-2025-fiscal)
- Majora em 10% o percentual de presunção sobre a parcela da receita bruta que passa de R$ 1,25 milhão no trimestre (R$ 5 milhões no ano), proporcional por atividade.
- **Cadastro:** `Cadastros › Federal › Lucro Presumido / Real › Lei Complementar Nº 224/2025` › **Novo**.
  - **Descrição**; **Ajuste do limite** (leva saldo não usado dos trimestres 1 a 3 para os seguintes; o do 4º não passa de ano).
  - Grupo **Tributo** › **Adicionar**: **Tributo** (IRPJ ou CSLL), **Data de Início** (mínimo 01/2026 IRPJ, 04/2026 CSLL), **Limite de receita bruta** e **Acréscimo** sugeridos.
  - Grupo **Empresas** › **Adicionar** › **Selecionar** (no cálculo centralizado, a **Centralizadora**); **Fim de Apuração Individual** opcional.
  - **Gravar**. O cadastro padrão não pode ser excluído nem ter alíquotas base alteradas.
- A majoração não substitui o adicional de IR; o limite do adicional considera as duas bases somadas.
- **Consulta:** `Federal › BI Tributos Federais › LC nº 224/2025 (IRPJ/CSLL)` ou `Lançamentos › Receitas e Deduções › Caixa › LC nº 224/2025 (IRPJ/CSLL)`.
  - Tela **Comparativo de Fechamento**: **Empresa**, **Ano de referência**, **Consultar**.
  - Por trimestre: **Receita Bruta**, **Limite Apurado**, **Excedente Apurado**, **Excedente Recalculado**; expandindo: **Sem LC 224/2025 (Simulação)**, **Com LC 224/2025 (Pago)**, **Após Reprocessar**, **Ajuste / Diferença**; no rodapé, **Resumo Anual no Fechamento**.
  - Botões: **Relatório**, **Exportar** (.XLS), **Cadastro**.
- **Comparativo de Reprocessamento:** ao emitir `Federal › Lucro Presumido / Real (Por período)` (ou anual) de empresa elegível, aparece uma tela de log; o comparativo (devoluções, deduções, retenções, presunções) só é gerado **depois que o relatório de apoio é fechado**.
- **Robô:** fechar o relatório de apoio e esperar a segunda janela; **Exportar** é o melhor caminho para ler os números (sugestão).

### Relatórios de Lucro Presumido / Real
| Relatório | Caminho | Campos | Link |
|---|---|---|---|
| Por período | `Federal › Lucro Presumido/Real › (por período)` | período, discriminativo dos rendimentos, **Visualizar** ou **Imprimir**, empresas, **Ok** | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/lucro-presumido-real/lucro-presumido-real-por-periodo) |
| Anual | `Federal › Lucro Presumido/Real › (anual)` | ano base, discriminativo, **Visualizar**, empresas, **Ok** | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/lucro-presumido-real/lucro-presumido-real-anual) |
| Contribuições Previdenciárias | `Federal › Lucro Presumido/Real › Contribuições Previdenciárias` | período, **Simplificado** ou **Detalhado**, **Visualizar/Imprimir**, empresas, **Ok** (exige configuração prévia) | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/lucro-presumido-real/contribuicoes-previdenciarias) |

Opções do relatório (PIS/COFINS no demonstrativo, quadro comparativo trimestral de IR/CSLL) ficam em [Configurações Opções](#configurações-opções).

### Retenção de serviços
- `Federal › Retenção de Serviços › Serviços Prestados` ([link](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/retencao-de-servicos/servicos-prestados-fiscal)) ou `› Serviços Tomados` ([link](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/retencao-de-servicos/servicos-tomados)): consolidar ou não, período, **Visualizar/Imprimir**, empresas, **Ok**.
- O [relatório de ISS a recolher](https://ajuda.alterdata.com.br/wfiscal/municipal/relatorio-retencao-de-servicos) está na trilha **Municipal**, mas o passo a passo manda clicar na aba **Federal** › **Retenção de Serviços** (conferir na tela).

### Duplicatas
| Relatório | Caminho `Federal › Duplicatas › …` | Filtros principais | Link |
|---|---|---|---|
| Relatórios de Duplicatas (assistente) | Relatórios de Duplicatas | empresas; **Tipo de Relatório** (Entrada, ISS Tomador, Saída, ISS Saída); por data de entrada; **Visualizar nota(s) a prazo sem duplicata(s)**; períodos de emissão, vencimento e situação; contribuinte, tipo de geração e de título, ordem, **Mostrar duplicatas**; layout; imprimir, visualizar ou e-mail; **Concluir** | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/duplicatas/relatorios-de-duplicatas) |
| Posição Financeira de Fornecedor | Posição Financeira de Fornecedor | referência, fornecedor, **Mostrar Títulos em aberto / baixados / em aberto independentemente da referência**, **Omitir valor contábil das notas anteriores**, tipo de título | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/duplicatas/posicao-financeira-de-fornecedor) |
| Posição Financeira de Clientes | Posição Financeira de Clientes | os mesmos, com empresa e cliente | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/duplicatas/posicao-financeira-de-clientes) |
| Livro de Registro (Entrada) | Livro de Registro de Duplicatas (Entrada) | referência, empresas | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/duplicatas/livro-de-registro-de-duplicatas-entrada) |
| Livro de Registro (Saída) | Livro de Registro de Duplicatas (Saída) | referência, empresas | [página](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/duplicatas/livro-de-registro-de-duplicatas-saida) |

- Os relatórios de duplicatas também saem pelo **Gerenciador de Duplicatas**.
- **Robô:** a Posição Financeira (fornecedor/cliente) serve para bater com a conta do Contábil quando um saldo a pagar ou a receber não zera (sugestão).

### GPS Retenção
Link: [GPS Retenção](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/gps-retencao)
- **Caminho:** `Federal › GPS Retenção` (guia separada do INSS retido).
- Antes: guia informada no cadastro da empresa, área federal, **Complemento › INSS serviços tomados**.
- Campos: referência, **Totalizar Guia**, período de pagamento, número de vias, modelo; **Visualizar**, **Imprimir** ou **No Cliente** (e-mail ⚠️); empresas; **Ok**.

---

## 2. Simples Nacional

### DAS (geração e preenchimento no site)
Link: [DAS](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/das-fiscal/das-simples-nacional)
- **Caminho:** `Federal › DAS › DAS`
- Passos: apresentação › **Avançar** › empresas › **Avançar** › período; marcar se **recalcula receitas e encargos dos períodos anteriores** › **Concluir**.
- Depois de gerar o arquivo: **Preencher DAS no site** mostra o resultado, as inconsistências e a situação dos certificados; **Preencher DAS** redireciona ao site do governo para enviar a declaração. Para retificar, marcar **DAS Retificadora** antes.
- Conferência também pela aba **Relatório** do próprio módulo.
- Antes: certificado digital ou código de acesso (no próprio módulo ou em `Cadastros › Empresas › Geral › Simples Nacional (Super Simples)`).
- A ajuda cita uma página de **Rotinas Automáticas** para gerar a DAS (fora deste bloco).
- **Robô:** ⚠️ **Preencher DAS** transmite ao governo: parar antes e pedir ao Vitor (sugestão). ⚠️ o recálculo mexe em períodos anteriores. Certificado e código de acesso o robô não digita.

### Conferência da DAS
Link: [Conferência da DAS](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/das-fiscal/conferencia-da-das)
- **Caminho:** `Federal › DAS › Conferência da DAS`
- Passos: período › **Visualizar** ou **Imprimir** › empresas do Simples › **Ok** › tipo de relatório, layout, (opcional) recalcular períodos anteriores › **Ok**.
- A CPP é apurada pelo movimento de notas ao rodar a conferência e o valor vai sozinho para `Cadastros › Federal › Folhas/Encargos (Anexo V)`. Se o movimento mudou, aparece mensagem para atualizar também a CPP.
- **Robô:** não é só relatório: ⚠️ grava a CPP no cadastro. Prever a mensagem de atualização. É a rotina natural antes da DAS (sugestão).

### DEFIS
Link: [DEFIS](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/defis-dasn/defis-simples-nacional)
- **Caminho:** `Federal › DEFIS/DASN › DEFIS - Simples Nacional`
- Passos: empresas › **Avançar** › **Ano de processamento**, períodos do **Estoque Inicial** e do **Estoque Final**; (opcional) **Situação Especial** + **Tipo de Evento** + **Data do Evento**.
- **Configurar Preenchimento** (por empresa):
  - aba **Contas Bancárias**: **Despesas Pagas no Período › Adicionar Contas** (conta de despesa; opção de considerar só certas contrapartidas) e **Saldo Caixa/Banco › Adicionar Contas**;
  - aba **CFOP**: CFOPs que totalizam as entradas;
  - **Gravar** › **Concluir**. Dá para excluir contas em bloco (**Excluir**).
- **Robô:** as contas vêm do Contábil, então o balancete do ano precisa estar fechado antes (sugestão). Menu geral: [DEFIS/DASN](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/defis-dasn).

### DASN-SIMEI (MEI)
Link: [DASN-SIMEI](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/defis-dasn/dasn-simei)
- **Caminho:** `Federal › DEFIS/DASN › DASN - SIMEI`
- Passos: empresas › **Avançar** › **Ano calendário**; **Possui empregado durante o período**; tipo de impressão dos dados do site › **Processar** › **Detalhes** na ocorrência › **Concluir**.
- **Relatório de ocorrências** na tela **Ocorrências**.
- **Robô:** a ajuda fala em conferir os detalhes "antes do envio do site oficial": ⚠️ tratar o final como envio (sugestão).

### DASN (antiga)
Link: [DASN](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/dasn). `Federal › DASN`: mesmos passos da DEFIS (empresas, ano, estoques, situação especial, **Configurar Preenchimento** com contas e CFOP).

### Cadastros do Simples
Todos em `Cadastros › Federal › …`, com **Novo Cadastro**, **Abre o Cadastro**, **Excluir** e **Gravar**.

| Tela | Para que / campos | Link |
|---|---|---|
| Anexos | percentuais por tipo de anexo e ano; o sistema atualiza as tabelas sozinho | [Anexos](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/simples-nacional/anexos) |
| Folha/Encargos (Anexo V) | por empresa: data de referência, tipo de movimento, data e valor pago. Manual só para quem não usa o DP; com DP, os valores vêm integrados | [Anexo V](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/simples-nacional/folha-encargos-anexo-v) |
| Limites/Majoração | ano, limite ME e EPP, % de majoração, fixo de ICMS/ISS | [Limites](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/simples-nacional/limites-majoracao) |
| Estados - Sublimite | UF, ano, valor | [Sublimite](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/simples-nacional/estados-sublimite-fiscal) |
| Estados - Redução | UF, anexo, mês/ano, faixa de 12 meses, alíquota efetiva | [Redução](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/simples-nacional/estados-reducao-fiscal) |

### Tipo de Receita (Simples)
Link: [Tipo de Receita](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/simples-nacional/tipo-de-receita-fiscal)
- **Caminho:** `Cadastros › Federal › Tipo de Receita`
- Aba **Dados**: **Tipo de Receita** (código e nome), **Tabela Super Simples**, **Tipo de Movimento** (**Nota Fiscal** habilita IRPJ, CSLL, COFINS, PIS, INSS, ICMS; **Nota de Serviço** habilita IPI, ISS, alíquota única), **Demonstrar valores da receita por município do cliente**.
- Aba **Tributos**: **Adicionar** vigência, marcar incidências, **Gravar**.
- **Configurar Códigos Fiscais**: assistente (tipo de código, tipos de receita, CFOPs, **Concluir**).
- **Vincular Movimento**: empresas, período, movimentos, **sobrepor os tipos de receita do super simples**, CFOP de receita, **Concluir**. ⚠️ com sobrepor, reescreve notas já lançadas.
- **Robô:** receita fora do anexo certo na DAS costuma pedir vínculo no CFOP ou na operação e depois **Vincular Movimento** (sugestão).

---

## 3. Obrigações e serviços federais

### MIT (Módulo de Inclusão de Tributos)
Link: [MIT](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/mit-modulo-de-inclusao-de-tributos)
- Integra com a DCTFWeb os tributos sem escrituração própria (fatos geradores desde 01/2025); apura pelo movimento do Fiscal e gera o arquivo **JSON**.
- **Caminho:** `Federal › MIT › Apuração de débitos Federais`
- Campos: **Empresa**, **Período** (e o botão de busca ao lado). Lucro Real habilita **Levantou balanço/balancete de suspensão ou redução**.
- Incluir débito: **Novo** › **Tributo**, **Código de receita**, **Mês/Ano** (desabilitados se o código não pede periodicidade), **Valor do débito** › confirmar.
- Localizar pelo campo de pesquisa; marcar o lançamento › **Editar** ou **Excluir** (pede confirmação).
- **Relatório** › **Modo de geração** › **Concluir**.
- **Gerar Arquivo** (no próprio menu **MIT** ou dentro da apuração): empresa › avançar › **Período**, **Dados do responsável** (vêm das **Informações do Contador** do WPHD), pasta › gerar.
- **Robô:** gerar o arquivo só grava o JSON em pasta; a ajuda não descreve transmissão por esta tela. Conferir o relatório antes (sugestão). Alguns botões são só ícone.

### DCTF
Links: [Gerar DCTF](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/dctf-fiscal/gerar-dctf) · [Configurações DCTF](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/dctf-fiscal/configuracoes-dctf)
- **Antes de gerar, configurar o mês.** `Federal › DCTF › Configurações DCTF`: empresa › **Novo** › **Ano/Mês**, **Qualificação da PJ**, **Situação da PJ no mês**, opções da Lei 12.973/2014, variações monetárias, marcações (SCP, RET, exportação, patrimônio de afetação, obrigada no ano anterior), **Balanço de redução**, **Balanço/Balancete de suspensão no mês**, **Copiar os dados do mês atual para períodos posteriores até**, **Sobrescrever dados existentes** ⚠️ › **Gravar**.
  - Também: **Abre o cadastro**, **Excluir**, **Visualiza Impressão**, **Imprimir** (confirma com **Sim**).
- **Gerar:** `Federal › DCTF › DCTF`: empresas › responsável › **Mensal** ou **Semestral**, **original** ou **retificadora** (com nº do recibo), período, pasta › **Concluir**.

### SPED Reinf
Link: [menu SPED Reinf](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-reinf). Neste bloco só há o índice (Gerar SPED Reinf, Alíquota Produtor Rural, Recursos de Associação Desportiva, Responsáveis). A configuração por empresa está em [Cadastro de empresa › SPED Reinf](#área-federal).

### Integra Contador e Bilhetagem Serpro
- [Integra Contador](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/integra-contador-fiscal): `Federal › Integra Contador`. Serviço pago (**Compre agora!**). Marcar **DAS** (e **DEFIS**) por empresa, em bloco se quiser › **Gravar**. **Certificados** › **Configurar** › origem (em disco pede caminho e senha) › **Importar**. ⚠️ contratação e senha são do Vitor, nunca do robô.
- [Bilhetagem Serpro](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/bilhetagem-serpro): painel de consumo e custo da API Serpro (abas **GERAL, DAS, DEFIS, DCTFWEB, MIT**; referência a partir de 01/2025; **Filtrar**, **Ver Detalhes**, **Relatórios**). **Robô:** cada consulta pela integração pode consumir bilhete (sugestão).

### Outras obrigações federais
| Obrigação | Caminho e essencial | Link |
|---|---|---|
| DMED | `Federal › Outras › DMED`: ano, situação especial, retificadora (nº), responsável, pasta, empresas, códigos de serviço (sem escolha, vão todos do ano), **Processar** | [DMED](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/dmed-fiscal) |
| SVA (IN 86, PER/DCOMP, ressarcimento de IPI, estoque, CSLL retida) | `Federal › Outras › SVA`: empresas, obrigação, layout, período, pasta, responsável técnico, **Concluir**; validar no SINC da Receita | [SVA](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/sva) |
| DIF Papel Imune | `Federal › Outras › DIF Papel Imune`: período, aba **DIF**, pasta, **Gerar Disco** | [DIF](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/dif-papel-imune) |
| DIPJ 2013 e Configurações (extinta desde o ano-calendário 2014; veio a ECF) | `Federal › Outras › DIPJ › …` | [DIPJ 2013](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/dipj-fiscal/dipj-2013) · [Configurações](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/dipj-fiscal/configuracoes-dipj) |
| Relatório da DIPI | `Federal › Outras › DIPJ › Relatório da DIPI`: período, alíquota, aglutinar por NCM ou nome | [DIPI](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/dipj-fiscal/relatorio-da-dipi) |
| Relatório de Apoio da DIPJ | `… › Relatório de Apoio da DIPJ`: período, aba **Apoio DIPJ**, CFOP, **Visualizar** | [Apoio](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/outros-fiscal/dipj-fiscal/relatorio-de-apoio-da-dipj) |

A exportação para a ECF está em [Integração contábil](#exportar-para-sped-ecf).

---

## 4. SPED Contribuições

Fluxo detalhado: configurar cadastros › lançar notas › guias PIS/COFINS › pré-validar › gerar › validar e transmitir no programa da Receita ([visão geral](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado)).
Fluxo consolidado (só Lucro Presumido): configurar › **PIS/COFINS Consolidado** › gerar ([visão geral](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-consolidado)).

### Configurações do detalhado
Link: [Configurar Geração do Arquivo](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado/configurar-geracao-do-arquivo)
- **Empresa** (`Cadastros › Empresas › Editar`):
  - `Área Federal › SPED Contribuições`: **Indicador da Natureza**, **Ativ. Preponderante**, **Incid. Tributária** (1, 2 ou 3), **Nat. Retenção**, **Bloco P**, **Indicador de Operações** (só atividade 3), **Processos Judiciais**, **Gera registro 0500**, **Gerar registro 0600** (os dois exigem integração com o Contábil), **Gerar valor líquido do item**, **Geração consolidada**, **Não atualizar Movimento Consolidado Automaticamente**, **Considerar seguro, desp. acessórias e frete** (exige operação vinculada), **Não gerará base para CST Isento** (04 a 09), **Não gerar itens/serviços com CST 99**.
  - `Área Federal › Básico`: **Excluir ICMS da base de cálculo do PIS/COFINS** (**Saída** ou **Entrada e Saída**) e **Efeitos a partir de**.
  - **Alíq. Federais**: conferir alíquotas, guias e percentuais.
  - Matriz e filiais: o arquivo sai centralizado na matriz (`Geral › Centralização`).
- **Operações de Receita/Dedução** (prestador): **Tipo** Receita ou Dedução/crédito, **Natureza** Serviço, **Aliq. ISS**, CST PIS/COFINS; aba **Tributos** com incidências (dedução marca só uma incidência, sem base nem alíquota). Instituições financeiras e seguros: códigos I200/I300.
- **Código de Serviço ISS** (`Cadastros › Municipal`): contribuição previdenciária e atividade, CSTs, **Cód. Serviço SPED**, exigibilidade suspensa, natureza de receita (gera M410/M810).
- **CFOP:** aba **Configurações Anuais** com incidência de PIS/COFINS (e Contribuição Previdenciária se houver bloco P); nas entradas com crédito, `Opções › Tipo`, **Natureza da Base de Crédito**.
- **Produtos:** código, NCM, unidade, tipo e gênero; aba **Federal** com CST, alíquota diferenciada, atividade, natureza da receita, exigibilidade suspensa. **Editar em Bloco** com mais de um produto; **Histórico de Alterações** vai para o SPED. CPRB desde 07/2018 sai pela EFD-Reinf, não pelo bloco P.
- **Cliente/Fornecedor:** CNPJ/CPF, endereço, IE (ou ISENTO), **Natureza da Retenção**.

### O que preencher no lançamento
Link: [Lançar Notas](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado/lancar-notas)
- **Notas** (`Lançamentos › Notas Fiscais › Notas Fiscais`): entradas modelos 55 e 66 exigem chave de acesso (C500); aba **Complemento** com modalidade do frete e **natureza da base de crédito** (vem do CFOP se configurada); itens com CST e base de PIS e de COFINS. A aba **Itens da Nota** exige **Abre tela da DIPI/Itens da Nota** (empresa, `Área Estadual › Básico`). Alíquota vem de **Alíquotas Federais**. NFC-e (65) de entrada com crédito alimenta C395/C396.
- **Serviço prestado:** CST PIS/COFINS, data de execução/conclusão (aba **Complemento**), pagamento à vista ou a prazo (aba **Duplicatas**); cliente não é obrigatório.
- **Serviço tomado:** CST, natureza da base de crédito; **fornecedor obrigatório**.
- **Receitas e Deduções** (`Lançamentos › Receitas e Deduções › Competência`): **Data de Operação**, **Código de Operação**, **Operação** escriturada, **Valor Movimentado**, **Nat. Crédito**, **Origem Crédito**, **Participante**; abre aba própria obrigatória (F600 › **Retenções**; F120 › **Bens**). F130 (imobilizado, parcelas integral, 6, 24 ou 48) e F150 (estoque de abertura, até 12 meses, só não cumulativo) permitem **projeção**; alterar o valor depois pode atualizar as projeções.
- **Crédito de meses anteriores** (Lucro Real): ver [Crédito PIS/COFINS](#crédito-piscofins-registros-1100-e-1500).
- **Guias PIS/COFINS:** emitir (nem que seja só visualizar) para gerar M205 e M605.
- Saídas e serviços prestados, à vista ou a prazo ([página](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/notas-fiscais-de-saidas-e-prestacoes-de-servico-fatura-duplicata)): aba **Fatura/Duplicata**; a prazo exige duplicata lançada e baixada no recebimento; NF modelo 66 de saída alimenta o C600.

### Pré-validar
Links: [no fluxo](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado/pre-validar-arquivo) · [menu Federal](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-contribuicoes/pre-validador-sped-contribuicoes)
- **Caminho:** `Federal › SPED Contribuições › Pré-Validador SPED` (ou **Faça agora a Validação** na 1ª tela do gerador).
- Empresa, período, notas (entrada, saída, todas), agrupar por ocorrência, nº da nota ou data; marcar **SPED Contribuições** › **Listar**.
- **Robô:** só emite relatório de ocorrências; é o passo seguro para rodar sozinho antes de gerar (sugestão).

### Gerar o arquivo
Links: [detalhado](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado/gerar-arquivo) · [consolidado](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-consolidado/gerar-arquivo-consolidado)
- **Caminho:** `Federal › SPED Contribuições › SPED Contribuições`
- Campos: **Período de apuração** (preenche a versão do layout), **Tipo de declaração** (original ou retificador), **Recibo da escrituração**, **Situação especial**, **Tipo do item padrão**, **Geração consolidada** (F550/F560), **Gerar registro 0120** (só mês 12 ou evento especial), **Visualizar listagem de códigos fiscais com direito a crédito**, **Geração do arquivo fora do prazo regular de entrega** (gera o 0900), **Gerar o arquivo em**.
- **Avançar** › empresa › **Concluir**.
- Trava: empresa com ECD no Contábil e sem **registro 0500** marcado: mensagem impede gerar (referência a partir de 11/2017).
- No fim abre tela de avisos (registros que o sistema não gera, produtos sem CST etc.) com **Relatório de Conferência por CST** (totais por CST, sem apurar imposto). Fechar a tela.
- **Robô:** ler a tela de avisos antes de fechar e devolver ao Vitor; a listagem de CFOP com crédito é uma janela extra se marcada (sugestão).

### Validar e transmitir
Link: [Validar Arquivo](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-detalhado/validar-arquivo)
- No programa **EFD-Contribuições** da Receita (fora do Alterdata): importar, validar (**Sim**), ver **Erros** › **Exibir**; depois `EFD Contribuições › Transmitir`. Exige certificado A1 ou A3.
- Corrigir no Fiscal e gerar de novo (erro corrigido só no validador não volta ao sistema).
- **Robô:** ⚠️ **Transmitir** envia à Receita: sempre do Vitor.

### Consolidado: configurar e PIS/COFINS Consolidado
Links: [configurar](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-consolidado/configurar-geracao-do-arquivo-consolidado) · [lançar](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-consolidado/lancar-pis-cofins-consolidado)
- `Menu da Aplicação › Configurações Opções › Códigos`: **CST PIS/COFINS Padrão** de entrada e saída. A incidência segue o CFOP; XML com itens respeita o CST do item.
- Empresa: `Área Federal › SPED Contribuições › Geração consolidada`.
- Regime de caixa: `Área Federal › Básico`, **Regime de Caixa** › **Configurar Códigos** (**Vendas à Vista**, **Serviços à Vista**, **Duplicatas Baixadas**, **Frete, Despesas Acessórias e Seguro**, **Outros**; **Indicador da composição** 01, 04 ou 99). Para 0500: operação com lançamento automático em **Valor Contábil** e **Lançamento de Duplicata** na empresa. PIS/COFINS pelo CST dos itens: **Utilizar Regime de Caixa por CST** a partir do período.
- **Conferir e ajustar:** `Lançamentos › PIS/COFINS Consolidado`.
  - Duplo clique no valor para alterar; mostra a diferença para o movimento de notas e tem **Lançar diferença**.
  - **Reimportar** ⚠️ apaga os ajustes manuais.
  - Filtro **F650** (regime de bebidas), aba **Retenção da Fonte (F600)**, aba **Deduções - F700** › **Incluir**. Retenções e deduções vão para `Lançamentos › Receitas e Deduções › Competência`.
  - Botão **SPED Contribuições** gera o arquivo.
  - Sem a opção de não atualizar, ao liberar notas o sistema pergunta se atualiza o consolidado (não apaga os manuais).
- DARFs, relatórios e SPED saem pelos valores desta tela.

### Editar Regime de Caixa
Link: [Regime de Caixa](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/editar-regime-de-caixa)
- **Caminho:** `Lançamentos › Receitas e Deduções › Caixa` (empresa e referência).
- Mostra bases e alíquotas pelo recebido no mês; editar à mão (nem tudo é editável; melhor ajustar no movimento) ou **reimportar** ⚠️.

### Registro 0500 (contas contábeis)
Links: [visão geral](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-registro-0500) · [configurar](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-registro-0500/configurar-geracao-das-contas-analiticas-registro-0500) · [lançar](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-registro-0500/lancar-notas-para-a-validacao-do-registro-0500)
- Empresa: `Geral › Integração › Integra com a Contabilidade`; `Área Federal › SPED Contribuições`, período, **Gera registro 0500** (engrenagem: lançamentos automáticos de CST 04 a 09, M410/M810). Por meio de pagamento: **Desmembra por meio de pagamento**.
- `Contábil › Tipo de Operações Contábeis`: criar à vista e a prazo.
- CFOP: `Opções › Lanç. Contábil › Incluir` (e aba **Meio de Pagamento**). Operação: aba **Lançamentos Automáticos**.
- Notas já lançadas: **Vincular movimento** no CFOP ou na operação (opção de sobrepor ⚠️); termina com "Processamento concluído".
- Detalhado: conta nas notas (aba **Integração Contábil**; Redução Z em **Resumo das bases**; serviço na aba **Complemento**). Consolidado: conta para tipos de receita 01 a 16; de 17 em diante, código de operação e lançamento automático.

### Arquivo sem movimento
Link: [sem movimento](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-arquivo-sem-movimento)
- Mesmo caminho do gerador. Mês sem movimento (blocos A, C, D, F, I e P vazios): marcar **Gerar registro 0120** (só habilita no mês 12 ou em evento especial) › **Avançar** › empresa › **Concluir** › escolher a **Informação Complementar** do 0120 › **Ok**. Saem 0500 e 1900 com "sem movimento no período".
- Existe ainda a opção do **Registro 1050** (ICMS excluído até 31/12/2018) na geração fora do prazo para a apuração de 01/2019.

### Crédito PIS/COFINS (registros 1100 e 1500)
Link: [Crédito PIS/COFINS](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-contribuicoes/credito-pis-cofins)
- **Caminho:** `Federal › SPED Contribuições › Crédito PIS/COFINS` (empresa, referência).
- **Novo**: **Período da apuração**, **Imposto**, **Origem de crédito** (01 próprias, 02 transferido por sucedida, com CNPJ do cedente e tipo de crédito), **Valores de crédito** › **Gravar**. **Editar**; **Excluir** confirma com **Sim**.
- Não muda o cálculo de PIS/COFINS do sistema; informar só o saldo não utilizado.

### Exigibilidade suspensa (1010/1011)
Links: [tela](https://ajuda.alterdata.com.br/wfiscal/federal-fiscal/sped-contribuicoes/exigibilidade-suspensa-registro-1011) · [explicação](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/como-declarar-valores-de-exigibilidade-suspensa-do-pis-e-da-cofins)
- `Federal › SPED Contribuições › Exigibilidade Suspensa - Registro 1011`: empresa, período, **Novo**, filtrar por **Chave de Acesso** ou **Participante**, marcar notas, **Confirmar**; **Editar em Bloco**.
- Sem processo judicial (natureza 12 a 19), a tela oferece cadastrar (**Sim**). Lançar só depois de encerrada a escrituração do mês. Não abate a apuração.

### Bloco I (financeiras, seguradoras, previdência, saúde)
Links: [página](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-bloco-i) · [configurar](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-bloco-i/configurar-geracao-do-bloco-i) · [lançar](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-bloco-i/lancar-receitas-e-deducoes-competencias)
- Empresa com **Atividade Preponderante 3** e **Indicador de Operações**; I200/I300 na operação; preencher a aba **Bloco I** em Competências. Não pode haver registros dos blocos A, B, C, D e F.

### Ajuste Movimento SPED
Link: [Ferramenta de Apoio](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/ferramenta-de-apoio)
- **Caminho (como a ajuda diz):** `ICMS e IPI › SPED Contribuições › Ajuste Movimento SPED`.
- Período, empresas, tipo de ajuste (natureza da base nas notas; regime de bebidas/combustíveis; CST PIS/COFINS/IPI por produto e CFOP, natureza da receita; alíquotas e CST por cliente/fornecedor; unidade de medida, com opção de sobrepor) › **Avançar** › ajustar › **Concluir**. Há opção de marcar produto como conferido para a importação.
- **Robô:** ⚠️ ajuste em massa no movimento.

### Incorporadoras e construtoras (RET)
Link: [RET](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-para-incorporadoras-e-construtoras-ret). Controle só no regime de caixa; F200 (fora do RET) e 1800 (no RET).

---

## 5. Notas e lançamentos

### Nota fiscal
Link: [Lançar Nota Fiscal](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/notas-fiscais/lancar-nota-fiscal)
- **Caminho:** `Lançamentos › Nota Fiscal › Nota Fiscal` › empresa e período › **OK** › **Novo** › tipo (Entrada, Saída, Redução Z).
- Aviso: período sem **Fechamento** ou **Cálculo de IR** cadastrado: pede cadastrar (**Sim**).
- Aba **Geral:** **Espécie**, **Série**, **Modelo Documento Fiscal**, **Número**, **Cód. Fiscal**, **Emissão**, **Entrada**, **Receita Simples**, **Natureza da Operação**, **Situação**, **CST/CSOSN**, **Fornecedor**, **Chave**, **Valor Contábil**; **ICMS** (**Base**, **%**, **Outros**, **Isento**, **Ajuste**: crédito com sinal "-", débito sem sinal; vai para Outros débitos/créditos do livro); **IPI** (Base, %, Outros, Isento, Ajuste, Não Aprov.); **Red. Base** e **Detalhe ICMS** (FCP).
- **Atalhos:** **`Enter`** depois do **Valor Contábil** repete o valor na base; **`Enter`** na alíquota calcula o ICMS; código de fornecedor inexistente + **`Enter`** abre o cadastro; em nota de antecipação, **`Enter`** em **Ajuste** abre a tela **Antecipação Parcial** (**Base**, **Alíquota Interna**, **ICMS Destacado**, **Valor**, **Ok**).
- Empresa com duplicata: ao informar o valor contábil pede o **prazo de duplicata**.
- Aba **Complemento:** guia estimada (habilita em MG, entre outros), emissão própria, combustível, contingência, **PIS/COFINS** (CST, base, valor), **Natureza da Base de Crédito**, **Substituição Tributária**, **Modalidade do Frete** (CIF/FOB, nos modelos de transporte), AIDF, **Observação** (livros), **Valor Venda** (⚠️ gera nota de saída automaticamente), abatimento, desconto, despesas, frete, seguro, **Crédito IR/CSLL**, **Total dos Itens**, **Índ. Participação** (MG e SP).
- Aba **Itens:** **Novo** › código (inexistente sugere cadastrar), quantidade, CST ICMS e PIS/COFINS (e IPI) › **Gravar**; depois **Gravar** a nota.
- **Otimizado:** `Lançamentos › Nota Fiscal › Otimizado de Nota Fiscal` (dados gerais, cliente, aba **Itens da nota**).
- **Robô:** antes de abrir, empresa com Fechamento, Cálculo IR e alíquotas do ano; ver o que o **`Enter`** faz na configuração (ver [Configurações Opções](#configurações-opções)); alerta de nota duplicada e crítica de nota sem valor podem aparecer.

### Nota de serviço
Link: [Lançar Notas de Serviço](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/notas-fiscais/lancar-notas-de-servico)
- **Prestado:** `Lançamentos › Notas de Serviço › Notas de Serviços Prestados` › empresa, código de operação, período › **Novo**. Se a operação não está configurada no período, **Sim** leva à aba **Tributos** da operação.
  - Campos: **Data**, **Nota Inicial/Final** (aglutina), **Base com/sem Dedução**, **NF Eletrônica**, **Base S/ Vl Material**, **Cancelada**, **S/ Retenção**, AIDF, **Tipo Recolhimento**, **Natureza Operação**, **Situação do Documento** (vai ao arquivo municipal), **Receita Simples**, **Livro Eletrônico**, CST PIS e COFINS, **Recalcular ISS**, **Cliente**, **Valor de Isentas**, **Valor ISS** (calculado), **ISS Retido**, serviços de terceiros (IRRF), **INSS Retido**.
- **Tomado:** `Lançamentos › Notas de Serviço › Notas de Serviços Tomados` › empresa e período › **Novo**: **Data**, **Tipo**, **Série**, **Número**, tipo de escrituração e de serviço, **Situação**, **NF Cancelada**, **S/ retenção**, AIDF, **Recalcular ISS**, **Cód. Rec.**, **Cód. de Serviço**, **Fornecedor**, **Valor ISS** (não retido), **Código Município** (IBGE), observação.

---

## 6. Guias, ISS e municipal

### Guias de ICMS
Links: [índice](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/apuracao-do-imposto/guias-de-icms) · [Apurado](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/apuracao-do-imposto/guias-de-icms/apurado) · [GNRE](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/apuracao-do-imposto/guias-de-icms/gnre)
- Tipos: **Apurado**, **Diferencial**, **Antecipação Parcial**, **GNRE** (neste bloco, passo a passo só de Apurado e GNRE).
- **Apurado:** `ICMS e IPI › Guias de ICMS › Apurado`
  - **Referência**; **Subst. Tributária** / **Subst. Tributária Int.** (com **Estado**); **Base**, **Data Pgto.**, **Data Vencimento** (só imprime em guia sem vencimento automático no cadastro de tributos), **Indexador** (se imposto indexado), **Totaliza Guia**, **Guia Complementar**, **Imprime Mensagem** (sem mensagem cadastrada, pergunta se cadastra), **FECP/FECOP/FCP/FEM**, **FETHAB/FACS/FABOV**, **FOT-RJ**, **Guia Parcelada**, **Modelo**, **Número de Vias**, **No cliente** (envia ao eContador ⚠️), **Visualizar/Imprimir** › empresa › **OK**.
- **GNRE** (ST para outra UF): `ICMS e IPI › Guias de ICMS › GNRE` › **OK** no aviso (só empresas com ST) › **Empresa**, **UF**, **Período** (sem processo no período, usar **Novo**).
  - Aba **Dados:** data, IE do substituto, **UF favorecida**, banco, agência, autorização, vencimento, mês/ano, convênio, **Cód. da receita**, **Cód. Obrigação**, **Débito extra-apuração**, descrição complementar (vai ao E116 do SPED Fiscal), valores. Aba **Processo** opcional. **Gravar**; há botão de relatório do período.
- **Robô:** usar **Visualizar** para conferir sem imprimir nem enviar (sugestão).

### Guias de ISS
Links: [gerar](https://ajuda.alterdata.com.br/wfiscal/municipal/guias-de-iss) · [Layout](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/apuracao-do-imposto/guias-de-iss/layout-guia-de-iss)
- `Municipal › Guias de ISS`: empresas › **Avançar** › referência, data de pagamento e vencimento › layout › modo de impressão › **Concluir**.
- Layout (**Novo Layout** na seleção): **Descrição**, **Arquivo de layout**, **Impressão da Guia** (por alíquota, código de serviço ou empresa), **Guia de ISS Retido** (movimento de ISS Tomador); opção própria do DF.

### Declarações municipais
- [Declarações Municipais](https://ajuda.alterdata.com.br/wfiscal/municipal/declaracoes-municipais): `Municipal › Declarações Municipais`: UF › layout do município (dá para cadastrar, editar, excluir; sem o município, falar com a Alterdata) › empresas › período e pasta › **Concluir**.
- [GI](https://ajuda.alterdata.com.br/wfiscal/municipal/gi-fiscal) (Guia de Informações Intermunicipais): `Municipal › Declarações Municipais › GI`: empresas, período, pré-visualizar ou imprimir, **Concluir**.

### Cadastro de guias e tributos (`Cadastros › Guias › …`)
- [Guia](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/guias/guia): **Tipo**, **Valor Mínimo** (abaixo disso não imprime e **acumula** para o mês seguinte), **Valor Recolhido** (abaixo não imprime e o valor é **desprezado** ⚠️), **Arquivo de Layout** (RTM), observação. A página traz o roteiro da DARE-SP (SP).
- [Tributo](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/guias/tributo): código, descrição, **UF**, **Tipo Tributo** e variação (cálculo de atraso), **Cód. Receita**, **Guia**, **DIFAL Consumidor Final**, **Apuração**, **Vencimento** (dia fixo ou útil; antecipa), **Lançamentos para contabilidade**, códigos **SPED**, complemento do histórico (referência, descrição).
- [Beneficiários](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/guias/beneficiarios): quem teve DARF recolhido, para a DIRF.
- [Mensagens de Guias](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/guias/mensagens-de-guias): textos de impressão.
- [Multas GPS](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/guias/multas-gps): percentuais para GPS em atraso (GPS do Fiscal = ISS Tomador com INSS).
- **Robô:** guia que "não saiu": olhar **Valor Mínimo** e **Valor Recolhido** (sugestão).

---

## 7. Integração contábil

### Exportar para o Contábil
Link: [Exportar para o Contábil](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/exportar-para-o-contabil-fiscal)
- **Caminho:** `Contábil › Exportar para o Contábil` (na tela do Fiscal)
- Passos: empresas › **Avançar** › período, tipos de movimento; opcionais **aglutinar notas desmembradas** e **gerar lote no Contábil** › **Avançar** › tributos (se marcou Tributos).
- **Configurações de Lote:** **aglutinar lançamentos** (diária ou mensal, com histórico), **lote único** (matriz e filiais), data do lançamento, **partida simples** (uma conta), **descrição do lote**, **exportar já liberando os lançamentos**.
- Pasta do arquivo › **Exportar**.
- Aviso: com lote no Contábil, se há código de lançamento automático sem cadastro para o plano da empresa ou inexistente no Contábil, abre tela para informar as contas.
- **Robô:** ⚠️ grava no Contábil, e liberando já entra na escrituração. Combinar com o Vitor a descrição do lote; se abrir a tela de contas faltando, parar e relatar, sem escolher conta (sugestão).

### Desmarcar Exportação
Link: [Desmarcar](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/desmarcar-exportacao)
- `Contábil › Desmarcar Exportação`: empresas › período › tipos (em **Tributos**, escolher quais) › **Desmarcar**.
- Libera reenvio de notas, receitas e tributos. **Robô:** ⚠️ a ajuda não diz que apaga o lote antigo no Contábil; reexportar sem excluí-lo pode duplicar (sugestão: conferir antes).

### Exportar para SPED ECF
Link: [SPED ECF](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/exportar-para-sped-ecf)
- `Contábil › Exportar para SPED ECF`: leva bases e retenções de IRPJ/CSLL (Presumido) e retenções (Real estimativa) para completar no Contábil.
- Empresas, período, opção sobre naturezas de retenção da CSLL (04, 05, 54, 55, 59, 99) na ficha de Direito Público/Privado, **Configurar Registro Y570** (código de receita do DARF dos retidos), pasta › **Gravar**.

### Central Integração e Gestão Tributária 360
- [Central Integração](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/central-integracao-fiscal): reúne a configuração da integração (DP, Empresas, Escrita Fiscal, Financeiro). Documentada na ajuda do Contábil.
- [Gestão Tributária 360](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/gestao-tributaria-360): visão conjunta de DP, Fiscal e Contábil.
  - Fiscal: `Contábil › Gestão Tributária 360`. Contábil: `Consultas › Gestão Tributária 360`.
  - Empresas › **Referência** › **Consultar** › **Exportar para Excel**.
  - Impostos fiscais mostrados são os das **guias geradas**; sem guia ou lançamento, o campo não aparece.
  - **Robô:** boa conferência de fechamento em planilha, disponível dentro do próprio Contábil (sugestão).

### Cadastros da integração
- [Vinculação Contábil](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/vinculacao-contabil): `Contábil › Vinculação Contábil` › **Novo**: descrição, plano de contas, entrada/saída/ambas, nível das contas, **Classificação única** (máscara padrão) › **Gravar**. Vincula sozinho fornecedores/clientes às contas.
- [Tipos de Operações Contábeis](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/tipos-de-operacoes-contabeis): `Contábil › Tipos de Operações Contábeis` › **Novo**: código, nome, pagamento direto ou parcelado (à vista/prazo), empresas.

Onde se define a conta/lançamento automático (útil quando a exportação vem errada):

| Onde | Campo |
|---|---|
| Empresa › Geral › Integração | **Integra com a Contabilidade**, **Fornecedor Individual**, **Cliente Individual**, **Desmembra Valor Contábil**, **Desmembra por meio de pagamento**, **NF devolução cliente/fornecedor**, **Integração Valor Contábil NF por Item**, centro de custo, tipos de operação |
| CFOP › Opções › Lanç. Contábil | códigos por tipo de operação e meio de pagamento |
| Operações de Receita/Dedução › Lançamentos Automáticos | valor contábil, IRRF, ISS, material, ISS retido, base e movimento |
| Produto | lançamento automático de entrada e saída (integração por item) |
| Código de Serviço ISS | lançamento automático de ISS Tomador |
| Tributo (guias) | lançamentos para contabilidade |
| Prazos de Duplicatas | **Lanç. Automático** |
| Observação de Outros Créditos/Débitos › Complemento | lançamentos automáticos e ajustes SPED |
| Fornecedor › Integração Contábil | plano, conta analítica, vinculação |
| Atividade da Contribuição Previdenciária | conta do bloco P; **Vincular Conta Contábil** |
| Configurações Opções › Exportação | líquido ou bruto, duplicatas, históricos, impostos, retenções |

- Armadilha da ajuda: com **Fornecedor/Cliente Individual** marcado e sem a conta no cadastro, **a nota não é exportada**. Com individual, o lançamento automático leva só a contrapartida (partida simples).
- **Vincular Movimento** (CFOP, Operação) aplica os códigos em notas já lançadas; **sobrepor** reescreve ⚠️.

### Integração com outros sistemas
- [Exportador](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/integracao-com-outros-sistemas/exportador): `Contábil › Integração com outros sistemas › Exportador`: empresas, período, layout, tipo de movimento, pasta, **Exportar**.
- [Layout](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/integracao-com-outros-sistemas/layout-fiscal): código, descrição, nome do arquivo, variáveis entre `< >` (duplo clique insere; tamanho como `<Historico=5>`): `<Ano>`, `<CdEmpresa>`, `<CdOutrasEmp>`, `<Debito>`, `<Credito>`, `<DtEscrituracao>`, `<Dia>`, `<Mes>`, `<LancAut>`, `<ValorOperacao>`, `<Complemento>`, `<Historico>`, `<DtExportacao>`.
- [Configurações](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/integracao-com-outros-sistemas/configuracoes-integracao-com-outros-sistemas): contas das notas, código de lançamento, histórico.

---

## 8. Cadastro de empresa, trava e controles

### Empresa
Links: [Empresa](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/empresa-fiscal) · [mesmo conteúdo em Primeiros Passos](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/realize-os-cadastros-fiscal/cadastrar-empresa-fiscal)
- **Caminho:** `Cadastros › Empresas` (**Novo**, **Abre o Cadastro**, **Excluir**, **Clonar Empresa**; **Gravar**). A empresa precisa existir antes no WPHD.
- **Clonar:** origem, destino, anos › **Concluir** ⚠️ copia dados para outra empresa.

#### Geral
- **Básico › Cálculo IR:** vigência; **Lucro Presumido**, **Lucro Real**, **Simples** (habilita **Simples Nacional**: ICMS/ISS ou monofásico junto, código de acesso ou certificado), **Imune**, **Isento**.
- **Complementar:** **Bloqueia Movimento?** (incluir só com senha de Administrador/Supervisor), **Lançamento de Duplicata?**, **Gera SINTEGRA?**, zeros à esquerda e EAN na importação, **Utilizar Regime de Caixa por CST**, **Calcular retenção nas notas**, CAE/CNAE, **Desmembra CNAE** (usado na DAPI-MG).
- **Livros** (numeração), **Centralização** (centralizadora e guias DARF), **Observação**.
- **Integração:** e-mails de **Cliente X Contador** (usados pelo **No Cliente**) e os campos contábeis da [tabela acima](#cadastros-da-integração); **Código Empresa Outro Sistema**, **Conta SPED Inventário**, conta analítica do bloco G.
- **Integração Online:** automática, início, dia da notificação, tipos de movimento.

#### Fechamento
**Adicionar**: ano, datas, **Tipo de Tributo**, **Tipo de Fechamento** de ICMS/IPI (quinzena, decêndio, mensal). Alimenta o Alinhamento de saldo.

#### Área Federal
(**Adicionar** ano)
- **Básico:** revenda de combustível e de veículos, resíduo de IR, lucro dos sócios, código de produtos, forma da DCTF e DACON, Lei 10.925/04, **Forma de apuração** (competência ou caixa), **Não atualizar Regime de Caixa automaticamente**, **Configurar Códigos**.
- **Complemento:** guias DARF de IRRF, IPI, IRRF serviço tomado PJ, CSRF, INSS serviços tomados.
- **SPED Fiscal:** perfil **A**, **B**, **C** ou **Não Gera**; opções 115/03, C197/D197, 1400, C173, não gerar PIS/COFINS, **Gerente SPED ICMS**, atividade IPI.
- **SPED Contribuições:** ver [seção 4](#configurações-do-detalhado).
- **SPED Reinf:** **Enviar para SPED Reinf**, início, situação, classificação tributária, **Ambiente** ⚠️, ente federativo, desoneração CPRB, obrigada à ECD, envio em outra software house, **Responsável** (vazio usa Informações do Contador), processos.
- **PIS/COFINS:** devolução por CST no Presumido; excluir **ICMS** (só competência), **IPI** (saídas) e **ICMS Monofásico/Retido** da base, cada um com data.

#### Alíquotas Federais
- **IR/CSLL/C. Prev.:** **Adicionar** vigência, guias DARF, **(%) Base** e **(%) Alíquota**.
- **PIS/COFINS:** **Incid. Tributária** (1 não cumulativo, 2 cumulativo, 3 ambos), método de apropriação, crédito manual, guias DARF.

#### Área Estadual, municipal e demais
- **Básico:** **Saída Vendas** (**Cupom Fiscal e NF** habilita a aba), ICMS com ST, entradas com ST (gera nota de saída), **Somente Livro Fiscal**, **Contribuinte Substituto**, **Abre tela da DIPI/Itens da Nota**, Sintegra 88, guias de ICMS.
- **Cupom Fiscal:** alíquotas, CFOP, modelos 02/13 a 16, espécie e série.
- **Aba por estado:** MG na [seção 11](#11-minas-gerais-o-que-aparece-neste-bloco); as demais UFs estão nesta mesma página.
- **Área Municipal:** **Apura ISS** (habilita guia), cupom de ISS, nota de serviço no movimento de ICMS. O cálculo é alíquota direta sobre a nota; outra forma de cálculo não é atendida.
- **Inscrição Estadual Substituta**, **Códigos** (receita simples de ISS e ISS retido), **Equivalência** (**CFOP** entrada x saída; **CST/CSOSN** na importação de entrada; **Serviços** x operações).

### Trava Contábil
Link: [Trava Contábil](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/trava-contabil-fiscal)
- **Caminho:** `Cadastros › Trava Contábil`
- Impede incluir, excluir ou alterar em período fechado; consultar e imprimir continuam liberados. Nível 1 no Fiscal; nível 2 no Contábil.
- **Novo Cadastro:** empresa; abas **Fiscal** e **Gerenciar Guias** (por mês/ano ou dia, e período) › **Gravar**. **Abre o Cadastro**, **Excluir**, **Visualizar Histórico de Alterações**.
- **Por grupo de empresa:** sistema, grupo (Simples, ICMS, sem filtro), data, justificativa › "Deseja restringir essa alteração por Usuário" › empresas › **Concluir**.
- Se a tela pedir configuração: WPHD › `Manutenção › Opções › Geral` › **Usar o recurso de trava contábil nos sistemas Alterdata Pack**.
- **Robô:** se um lançamento ou importação for recusado, verificar a trava e avisar; não excluir trava por conta própria (sugestão).

### Mapa de Controle e AIDF
- [Mapa de Controle](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/mapa-de-controle): `Cadastros › Mapa de Controle`: controle de guias, relatórios e livros já emitidos; relatório, empresas, ordem, **Concluir**. **Robô:** serve para saber o que falta emitir no mês (sugestão).
- [AIDF](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/aidf): autorizações de talões (número, vencimento, modelo, série, numeração); o Gerente Eletrônico avisa do vencimento.

---

## 9. Demais cadastros

### Produtos
Link: [Produtos](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal) · [Primeiros Passos](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/realize-os-cadastros-fiscal/cadastrar-produtos-fiscal)
- `Cadastros › Produtos › Produtos` (empresa) › **Novo**: código específico, descrição, **NCM**, unidade de estoque.
- Abas: **Geral** (código, tipo, gênero, EAN, fator de conversão, combustível/ANP, código anterior, lançamento automático), **ICMS e IPI** (CST, alíquotas, redução, **CEST**, cesta básica, ST interna com MVA), **Federal** (CST PIS/COFINS, natureza da receita, contribuição previdenciária, Lei 10.925, tipo de receita monofásica do **Simples Nacional**), **Código por Fornecedor**, **Reforma Tributária** (**Preencher conforme cadastro do NCM**, CST, Classificação, CBS, IBS estadual e municipal, Imposto Seletivo, monofásica de combustíveis), DIF, DNF.
- Botões: **Editar**, **Editar em Bloco** ⚠️, **Excluir**, **Unificar** ⚠️ (marcar, escolher o que fica).

### Apoio de produtos (`Cadastros › Produtos › …`)
| Tela | Essencial | Link |
|---|---|---|
| Tabela NCM | seção **Configuração da Reforma Tributária** (CST, Classificação, **Padrão**); mudar o padrão e confirmar com **Sim** ⚠️ atualiza todos os produtos que herdam do NCM; vínculos não vêm por importação | [NCM](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/tabela-ncm) |
| Conciliador de Produtos | acha produtos, troca códigos e, se marcado, ⚠️ altera o movimento de notas do período; **Buscar**, **Gravar** | [Conciliador](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/conciliador-de-produtos-fiscal) |
| Índice de Mistura de Biocombustíveis | só consulta (ANP, % e vigência) | [Tabela](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/tabela-indice-de-mistura-de-biocombustiveis-fiscal) |
| Atividades da Contribuição Previdenciária | código, NCM, conta contábil do bloco P, processo Reinf | [Atividades](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/atividades-da-contribuicao-previdenciaria) |
| Gênero do Item | código e descrição | [Gênero](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/genero-do-item) |
| Unidade de Medida | sigla, nome, unidade de regime especial | [Unidade](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/unidade-de-medida) · [Primeiros Passos](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/realize-os-cadastros-fiscal/cadastrar-unidades-de-medida) |
| Grupos de Inventário | código, classificação, descrição | [Grupos](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/grupos-de-inventario) |
| Regime Especial Bebidas/Combustíveis | tabela, data da nota, **Filtrar** | [Regime](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/produtos-fiscal/regime-especial-bebidas-combustiveis) |

### Clientes, fornecedores e obras
- [Clientes](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/clientes-fiscal) ([Primeiros Passos](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/realize-os-cadastros-fiscal/cadastrar-clientes)): `Cadastros › Clientes`; **Importar dados da Receita Federal**; IE (ou ISENTO), Simples, tipo de pessoa, natureza da retenção, MEI. Abas **Editar em bloco**, **Histórico de Alterações**, **Validar inscrição estadual**, **Verificar código IBGE**, **Relatório**. Só exclui cliente sem nota.
- [Fornecedores](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/realize-os-cadastros-fiscal/cadastrar-fornecedores): `Cadastros › Fornecedores`; conta contábil **só pela aba Integração Contábil** (plano, conta analítica, vinculação); tipo, Simples, Reinf, **Produtor Rural** (FunRural e tipo de aquisição).
- [CEI/CNO](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/cei-cno): matrícula de obra, com processo de alíquota RAT; **Relatório**.

### CFOP
Link: [CFOP](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/cfop-fiscal)
- `Cadastros › CFOP`. **Básico:** código, nome, **Contra Partida** (ST), Entrada/Saída, contribuinte, **Devolução**, natureza de operação padrão, operação (dentro do estado, país, exterior).
- **Opções:** **Lanç. Contábil** (tipo de operação; abas **Geral** e **Meio de pagamento**), resumo DIPI, tipo, **Diferencial de Alíquota** (abre tela de diferencial ao lançar), **Super Simples**, Dacon, índice de participação.
- **Configurações Anuais:** impostos e relatórios que incidem, **por ano**.
- **Vincular Movimento** e **Vincular Movimento Receita Simples** ⚠️ (com sobrepor).

### Operações de Receita/Dedução
Link: [Operações](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/operacoes-de-receita-deducao-fiscal)
- `Cadastros › Operações de Receita/Deduções`. **Tipo** (Receita soma à base do IRPJ; Dedução subtrai), **Natureza**, **Aplica sobre o Teto** e **Alq. Teto**, **Acumula Resíduo**, distribuição de lucros, **Alq. ISS**, operação escriturada (bloco F), CST PIS/COFINS.
- Abas **Lançamentos Automáticos**, **Tipos de Operação**, **Tributos** (vigência e incidência), **Super Simples** (natureza financeira), **Dacon**.
- O IRRF contabilizado não é deduzido sozinho no DARF: informar a dedução no lançamento de ISS/Receitas e Deduções.
- **Vincular Código Operação / Empresa**, **Vincular Movimento**, **Vincular Movimento Receita Simples**.

### ICMS e IPI (`Cadastros › ICMS e IPI › …`)
- [Configurações Gerais de ICMS](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/configuracoes-gerais-de-icms): **Estado**, alíquotas de entrada e saída, **DIFAL** (origem, destino, FCP), **Apuração** com diferencial por CFOP (MG, PB, PE, RJ, SC, SP), **Incentivo à adimplência** (MG), **Outras apurações** (subapuração e guia; saem junto da guia do ICMS em RS, SC, AM e MG).
- [Alíquota FECP/FCP/FECOP](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/aliquota-de-fecp-fcp-fecop): por estado.
- [Fórmulas de Redução de Base](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/formulas-de-reducao-de-base-de-ipi-icms): código, % redução, alíquota, ICMS/IPI, aplica no valor contábil ou na base.
- [Observação de Outros Créditos e Débitos](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/observacao-de-outros-creditos-e-outros-debitos): código, descrição; **Complemento** com ajustes SPED e lançamentos automáticos.
- [Terminais para Telecomunicações](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/terminais-para-telecomunicacoes) e [Embarcações](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/embarcacoes): cadastros setoriais.

### Escrita Fácil (regras automáticas)
Link: [Escrita Fácil](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/escrita-facil-fiscal)
- Regras (**Condições** e **Resultados**) que calculam DIFAL e lançam ajustes **C197/D197** (foco em DIFAL de empresas do RJ).
- **Regras:** **Nova**, **Editar**, **Duplicar**, **Exportar/Importar** (JSON), **Padrão Alterdata**, **Fórmulas** (funções **CALCULAR** e **TOTALIZAR**; **Simular**), **Excluir**, **Auditoria**; opções de inutilizar e **Execução única**. A ordem das condições importa; calcular no item antes de totalizar na nota.
- **Rotinas:** nome, **Data Início/Fim**, empresas da mesma UF, regras ativas. Salvar **abre o Alinhamento de saldo**.
- **Robô:** ⚠️ todo Alinhamento de saldo (inclusive em importadores) aplica as rotinas e escreve nas notas. Se um valor mudar sozinho, ver aqui.

### Municipal e naturezas
- [CFPS](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/municipal/cfps): código, tipo (entrada/saída), natureza.
- [Código de Serviço ISS](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/municipal/codigo-de-servico-iss-fiscal): alíquota, CNAE (só Florianópolis), **Código SPED** (padrão; receita ISS e retido), receita do Simples, lançamento do tomador, previdenciária, Reinf, **INSS Retido**, **IRRF**, **CSRF**, CSTs, exigibilidade suspensa, natureza da receita.
- [Natureza da Operação](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/natureza-da-operacao): código, descrição, incidência PIS/COFINS.
- [Modelos de Notas](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/notas-fiscais/modelos-de-notas) (Convênio 75/95; transporte, eletrônica) e [Situação das Notas](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/notas-fiscais/situacao-das-notas) (códigos Sintegra, livro eletrônico e SPED; padrão).
- [Prazos de Duplicatas](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/prazos-de-duplicatas): parcelas, intervalo, 1ª à vista, baixa à vista, sugerir número, lançamento automático.
- [ECF](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/ecf-fiscal): código, série, modelo (pergunta "Deseja que seja informado nos demais ECF o mesmo modelo?"), impressora térmica, GT inicial (MFD).

### Federal
- [Configurações Lucro Presumido/Real](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/federal/lucro-presumido-real/configuracoes-lucro-presumido-real): `Cadastros › Federal › Configuração Lucro Presumido/Real`: ano, limite de receita, teto de deduções, combustível, quantidade COFINS, **Forma de Distribuição (ADN 4 COSIT)**, **Adicional de IR** (teto e alíquota), bases da Lei 10.925/04.

---

## 10. Manutenção e configurações do sistema

| Tela (`Manutenção › …`) | O que faz | Robô | Link |
|---|---|---|---|
| Alinhamento de saldo e retenções | refaz saldos de ICMS, IPI, PIS/COFINS, retenções de ISS: aba **Empresas**; aba **Complemento** com data inicial (sem data, desde a 1ª nota) e tributos; **Realinhar** | ⚠️ sobrescreve saldos; sempre informar a data (sugestão); aplica o Escrita Fácil | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/alinhamento-de-saldo-e-retencoes) |
| Recalcular impostos das notas | apaga e reinsere os valores: empresas, período, PIS/COFINS ou antecipação (só SP); **Realinhar** | ⚠️ | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/recalcular-impostos-das-notas) |
| Apagar movimento em bloco | apaga entradas, saídas, ISS, pró-labore, faturamentos/deduções, inventário, combustível, 61R; normal ou otimizado; **Apagar Cadastro** apaga produtos; período; **Ok** | ⚠️ irreversível: o robô não usa | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/apagar-movimento-em-bloco) |
| Manutenção da Base de Dados | reconstrói tabelas (abas por empresa, gerais, por estado, guias); **Instalar** | ⚠️ só a pedido | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/manutencao-da-base-de-dados-fiscal) |
| Auditoria | quem fez o quê: filtro, período, texto, **Filtrar**, **Colunas**, **Relatório** | só consulta | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/auditoria-fiscal) |
| Conversor Fornecedores/Clientes | ajusta cadastros (opção só duplicados); **Concluir** | ⚠️ | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/conversor-fornecedores-clientes) |
| Itens Movimentados sem Cadastro | empresa, datas, **`Enter`** | consulta | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/itens-movimentados-sem-cadastro) |
| Itens Cadastrados com Duplicidade | empresa, **Retroativo a 12/2015**, **`Enter`**; permite excluir | ⚠️ na exclusão | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/itens-cadastrados-com-duplicidade) |

### Configurações Opções
Link: [Configurações Opções](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/configuracoes-opcoes-fiscal)
- **Caminho:** `Menu da Aplicação › Configurações Opções`. Vale para o sistema: ⚠️ não alterar sem o Vitor.
- **Geral:** ano de processamento, tipo de fechamento (preenche a data final), abater IPI/ST, Simples, UF, início do saldo PIS/COFINS, duplicar cliente entre empresas, atualizar cadastros ao importar, imprimir PIS/COFINS e comparativo no Lucro Presumido.
- **Exportação:** **Geral** (lançamento líquido, ISS com conta única, duplicatas baixadas por escrituração ou pagamento, em aberto por vencimento ou emissão); **Contábil Alterdata** (composição dos históricos, número da NF no documento, **aglutinar ICMS**, **somar multa e juros na baixa**, CNPJ/CPF, descrições de contas); **ISS Tomador**; **Impostos** (códigos de crédito PIS/COFINS, deduções, impostos brutos, retidos do mês anterior).
- **DIPI / Itens de Nota:** libera movimento sem crítica, somar IPI, frete e ICMS ST aos itens, despesas e II na base de importação, tributação do produto ao importar. **Códigos:** operações, lançamentos automáticos, CST padrão.
- **Movimento:** alerta de nota sem valor e de duplicada; escriturar por emissão ou saída; **Referência no Lançamento Criticada** (mês anterior ao último lançado pede senha do Supervisor) ou **Liberadas**; número sequencial; recalcular ICMS/IPI na edição; abrir última empresa; **Bloquear liberação de NF com diferença**; MFD; **Utilizar fórmulas de redução de base** (**Sim:** **`Enter`** passa à linha seguinte; **Não:** **`Enter`** ⚠️ grava o formulário); alertas de itens e CST divergentes; **Importar um DANFE por vez**.
- Demais abas: Notas de Serviço, Enquadra ES, Diferencial, Duplicatas, AIDF, **Guias** (GNRE e DAS padrão, indexado, carimbos, guias por fornecedor de IRRF/CSRF tomador), Mensagem, Indexadores, IR/CSLL quotas, **Livros** (termos, modelos de entrada, saída, ICMS, IPI, ISS, inventário, estoque, em disco), **Equivalência CFOP**.

### Cadastro de Usuários
Link: [Usuários](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/cadastro-de-usuarios-fiscal). `Menu da Aplicação › Cadastro de Usuários`: novo, editar, duplicar, reabilitar, excluir, relatórios, **Restrições** por menu, segurança (senha forte, bloqueio, troca). É área do Vitor: o robô não mexe em usuário nem senha.

---

## 11. Minas Gerais: o que aparece neste bloco

Não há neste bloco página de obrigação estadual de MG (guia de declaração). O que há:
- **Empresa › Área Estadual › Minas Gerais** ([página](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/empresa-fiscal)): **Tipo de Recolhimento** (**Normal**, **ME**, **EPP**), **Adimplência Fiscal** (Decreto 47.226/2017), **Optou pelo FUNDESE** (percentual em Configurações Gerais de ICMS), **Benefício Fiscal** (crédito presumido; há outro campo de mesmo nome para proatacadistas), **Reg. Rec**, **Grava valor do ICMS frete ST na observação**; aba **Complemento** (só ME/EPP: centralizadora/centralizada/único) e **FEM-MG**.
- **Desmembra CNAE** (`Geral › Complementar`): usado na DAPI-MG.
- [Configurações Gerais de ICMS](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/configuracoes-gerais-de-icms): **Incentivo à adimplência** (só MG): indexador **UFEMG**, limites e percentuais para 1 ou 2 e para 3 ou mais períodos, **Cadastrar período de adimplência das empresas**; apuração de diferencial por CFOP; subapurações com guia emitida junto da guia de ICMS.
- [Crédito Presumido MG - RET](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/credito-presumido-mg-ret): `Cadastros › ICMS e IPI › Crédito Presumido MG - RET`: empresa › **Novo** (**E-PTA-RE Nº**, início e fim da apuração, ramo) › **Gravar**; **Editar**, **Excluir**, **Operações RET**.
- Nota fiscal: **Cálculo da Guia Estimada** habilita para MG (e outras UFs); **Índ. Participação** habilita para MG e SP.

---

## 12. Layout de importação (arquivo TXT Alterdata)

Links: [requisitos](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/1-requisitos-basicos-para-geracao-do-arquivo-de-integracao) · [estrutura e hierarquia](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/1-requisitos-basicos-para-geracao-do-arquivo-de-integracao/1-3-estrutura-do-arquivo-para-importacao) · [índice do layout](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout) · [anexos](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos)

### Regras gerais
- TXT ASCII, posições fixas, qualquer nome.
- Código: à direita com brancos. Alfanumérico: à esquerda com brancos. Numérico: à direita com zeros, sem separadores (1.256,90 vira 125690). CPF em campo de CNPJ: à direita com zeros.
- Registro filho vem logo depois do pai.

### Hierarquia
| Pai | Conteúdo | Filhos |
|---|---|---|
| 001 | NF/cupom (pode repetir o mesmo número por CST/CFOP) | 002 valores, 003 participante, 004 duplicata (só no 1º 001), 005 NF de transporte, 006 importação, 007 canceladas, 008 integração contábil, 009 observação, 010 item, 016 complementar, 018 doc. referenciado, 033, 035 terminal, 044 IBS/CBS (uma vez), 047 água, 050 NFGás |
| 010 | item | 045 IBS/CBS, 046 comunicação, 048 água, 051 NFGás |
| 011 | serviço prestado | 003, 004, 008, 009, 016, 049 reforma, 052 pedágio |
| 012 | serviço tomado | 003, 004, 008, 009, 049, 052 |
| 013 | faturamento/dedução | |
| 014 | cadastro de produto (opção **Somente cadastro de produtos** lê só ele) | bloco K 019 a 041, 034 alteração, 042 correlação (0221) |
| 015 | cartão de crédito | 003 |
| 043 | pagamento eletrônico | um ou dois 003 |

### Bloco K (equivalência)
019=0210 (extinto desde 01/2022; usar 014) · 020=K200 · 021/022=K210/K215 · 023=K220 · 024/025=K230/K235 · 026/027=K250/K255 · 028/029=K260/K265 · 030/031=K270/K275 · 032=K280 · 036/037/038=K290/K291/K292 · 039/040/041=K300/K301/K302. Nos registros 020 e 032 com estoque tipo 1 ou 2, vem um 003 em seguida.

### Registros com página própria neste bloco
- [001](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-1-registro-001-nota-fiscal-cupom-fiscal): empresa 4-8, espécie 9-13, série 14-18, número 19-37, emissão 38-43 e entrada 44-49 (DDMMAA), tipo 50 (E/S), sequencial 51-56, cancelada 57, CFOP 58-61, CST 62-64, participante 65-80, chave 145-188, situação SPED 306-307, pagamento 358-359 (00 vista, 01 prazo, 02 sem), modelo 405-406, receita do Simples 409-411, base de crédito 508-509, CST COFINS 511-512, CST PIS 513-514, tipo de operação contábil 499-501.
- [002](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-2-registro-002-valores-da-nota-fiscal-cupom-fiscal): valor contábil 4-17, base ICMS 18-31, alíquota 32-37, ICMS 38-51, isentas 52-65, outras 66-79, ajuste 80-93 (sinal em 1053), IPI base/alíq./valor 128-161, ST 218-245, diferencial 289-324, bases de crédito PIS/COFINS/IR/CSLL 325-380, frete 381-394, DIFAL 1105-1146, FCP 1147-1174, retenções 1189-1328.
- [003](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-3-registro-003-participantes): código/CNPJ 4-19, nome 20-59, endereço, bairro, cidade, CEP, UF 138-139, CNPJ/CPF 152-165, IE 166-181, **conta contábil 182-191**, país 192-196, município IBGE 211-217, não contribuinte 218.
- [049](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-49-registro-049-reforma-tributaria-servico-prestado-e-tomado) IBS/CBS de serviço · [050](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-50-registro-050-nfgas-nota-fiscal-capa) e [051](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-51-registro-051-nfgas-itens-da-nota-fiscal) NFGás · [053](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/2-layout/2-53-registro-053-defensivos-agricolas) defensivos agrícolas (receituário 4-33, CPF do responsável 34-44).

### Anexos (tabelas de códigos)
- [I Tipo de lançamento automático](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-1-anexo-i-tipo-do-lancamento-automatico): 001 valor contábil/ISS saída, 002 ICMS, 003 IPI, 004 ICMS ST, 005 ISS, 006 IRRF, 007 PIS serviço, 008 COFINS serviço, 009 CSLL, 010 ISS retido, 011 INSS, 012 material, 013 subempreitada, 014 PIS, 015 COFINS, 016 centro de custo.
- [II Tipo do produto](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-2-anexo-ii-tipo-do-produto): 00 revenda, 01 matéria-prima, 02 embalagem, 03 em processo, 04 acabado, 05 subproduto, 06 intermediário, 07 uso e consumo, 08 imobilizado, 09 serviços, 10 outros insumos, 99.
- [III CST ICMS e CSOSN](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-3-anexo-iii-codigo-situacao-tributaria-do-icms) · [IV CST IPI](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-4-anexo-iv-codigo-situacao-tributaria-do-ipi) · [V CST COFINS](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-5-anexo-v-codigo-situacao-tributaria-cofins) · [VI CST PIS](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-6-anexo-vi-codigo-situacao-tributaria-pis) (tabelas oficiais: 01-09, 49, 50-56, 60-67, 70-75, 98, 99).
- [VII Tipo de operação (veículos)](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-7-anexo-vii-tipo-de-operacao).
- [VIII Situação do documento](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-8-anexo-viii-situacao-do-documento-no-sped): 00 regular, 01 extemporâneo, 02 cancelado, 03 cancelado extemporâneo, 04 denegada, 05 inutilizada, 06 complementar, 07 complementar extemporâneo, 08 regime especial.
- [IX Base de cálculo do crédito](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-9-anexo-ix-codigo-da-base-de-calculo-do-credito): 01 revenda, 02 bens insumo, 03 serviços insumo, 04 energia, 05 aluguel de prédios, 06 de máquinas, 07 armazenagem e frete de venda, 08 arrendamento, 09 imobilizado (depreciação), 10 imobilizado (aquisição), 11 edificações, 12 devolução de vendas, 13 outras, 14 a 17 setoriais, 18 estoque de abertura.
- [X Operações a escriturar](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-10-anexo-x-operacoes-a-escriturar): F100 demais receitas e créditos, F120 depreciação, F130 aquisição de imobilizado, F150 estoque de abertura, F200/F205/F210 imobiliária, F600 retenções, F700 deduções, F800 eventos societários.
- Natureza da receita: [XIII CST 06](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-13-anexo-xiii-natureza-da-receita-pis-cofins-cst-06) · [XIV CST 07](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-14-anexo-xiv-natureza-da-receita-pis-cofins-cst-07) · [XV CST 08](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-15-anexo-xv-natureza-da-receita-pis-cofins-cst-08) · [XVI CST 09](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-16-anexo-xvi-natureza-da-receita-pis-cofins-cst-09).
- [XVII Origem K270](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-17-anexo-xvii-codigo-de-origem-k270) · [XVIII Tipo de estoque](https://ajuda.alterdata.com.br/wfiscal/layout-importacao-sped/3-anexos/3-18-anexo-xviii-indicador-do-tipo-de-estoque) (0 próprio em seu poder, 1 próprio com terceiros, 2 de terceiros com o informante).

Páginas sem conteúdo de tela neste bloco: [Controle de Licença](https://ajuda.alterdata.com.br/wfiscal/controle-de-licenca) (contrato da Alterdata) e índices de menu.

---

## 13. Outros estados (uma linha cada)

Quase todas ficam em `ICMS e IPI › <região> › <obrigação>`.

| UF | Tela e link |
|---|---|
| RS | [GMB 2009](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/rio-grande-do-sul/gmb-2009-rs) (guia B; guia anual dispensada desde 2013) |
| RS | [Nota Fiscal Gaúcha](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/rio-grande-do-sul/nota-fiscal-gaucha) |
| SC | [DIME](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/sul/santa-catarina/dime-sc) |
| SC | [Crédito Presumido TTD 409, 410, 411](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/credito-presumido-sc-ttd-409-410-e-411) (cadastro) |
| SC | [Apuração dos Fundos da DIME](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/apuracao-dos-fundos-da-dime-sc) (FUMDES e Fundo Social; excluir benefício apaga lançamentos ⚠️) |
| DF | [GIM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/distrito-federal/gim-df) (dispensada) |
| DF | [Livro Eletrônico](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/distrito-federal/livro-eletronico-df) (substituído pelo SPED ICMS em 07/2019) |
| DF | [Movimento do Livro Eletrônico](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/distrito-federal/movimento-livro-eletronico-df) |
| DF e PB | [Número do Livro de Mapa Resumo](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/distrito-federal/numero-do-livro-de-mapa-resumo-df) |
| MS | [GIA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/mato-grosso-do-sul/gia-ms) |
| MT | [GIA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/mato-grosso/gia-mt) |
| GO | [AGENFA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/goias/agenfa-go) |
| GO | [DPI](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/goias/dpi-go) (dispensada) |
| GO | [ICMS Outorgado / Protege](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/centro-oeste/goias/icms-outorgado-protege-go) |
| AL | [DAC](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/alagoas/dac-al) |
| CE | [GIEF Anexo C](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/ceara/gief-anexo-c-ce) |
| MA | [DIEF Anexo](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/maranhao/dief-anexo-ma) |
| PB | [GIVA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/paraiba/giva-pb) |
| PE | [GIAM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/pernambuco/giam-pe) · [SEF II](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/pernambuco/sef-ii-pe) |
| PI | [DIEF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/piaui/dief-pi) · [GIM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/piaui/gim-pi) · [GIVA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/piaui/giva-pi) · [RUDF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/piaui/rudf-pi) |
| RN | [GIM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/rio-grande-do-norte/gim-rn) · [Informativo Fiscal](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/rio-grande-do-norte/informativo-fiscal-rn) |
| SE | [REDF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/nordeste/sergipe/redf-se) |
| AC | [DAM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/acre/dam-ac) |
| AM | [DAM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/amazonas/dam-am) · [DIA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/amazonas/dia-am) |
| AP | [DIA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/amapa/dia-ap) |
| PA | [DIEF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/para/dief-pa) · [DVA](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/para/dva-pa) |
| TO | [DIF](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/tocantins/dif-to) · [GIAM](https://ajuda.alterdata.com.br/wfiscal/icms-e-ipi/norte/tocantins/giam-to) |
| RJ | [DECLAN](https://ajuda.alterdata.com.br/wfiscal/municipal/declan-rj) (`Municipal › DECLAN`) |
| DF, RJ, BA (municípios) | [Tabela de ISS Uniprofissional](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/municipal/tabela-de-iss-uniprofissional) |

---

## Atalhos e teclas

A ajuda deste bloco não cita nenhuma tecla de função (F1 a F12) nem combinação com Ctrl. (Códigos como F600 ou F150 são registros do SPED, não teclas.) O que aparece:

| Tecla / gesto | Tela | O que faz | Link |
|---|---|---|---|
| **`Enter`** | Nota fiscal, após Valor Contábil | repete o valor na base de ICMS (e de IPI) | [nota](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/notas-fiscais/lancar-nota-fiscal) |
| **`Enter`** | Nota fiscal, alíquota do ICMS | calcula o valor do imposto (editável) | [nota](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/notas-fiscais/lancar-nota-fiscal) |
| **`Enter`** | Nota fiscal, campo Fornecedor | código inexistente abre o cadastro | [nota](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/notas-fiscais/lancar-nota-fiscal) |
| **`Enter`** | Nota de antecipação, campo Ajuste | abre **Antecipação Parcial** | [nota](https://ajuda.alterdata.com.br/wfiscal/primeiros-passos-fiscal/notas-fiscais/lancar-nota-fiscal) |
| **`Enter`** | Digitação com a opção **Utilizar fórmulas de redução de base** | Sim: próxima linha; Não: ⚠️ grava o formulário | [opções](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/configuracoes-opcoes-fiscal) |
| **`Enter`** | Itens Movimentados sem Cadastro | executa a consulta | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/itens-movimentados-sem-cadastro) |
| **`Enter`** | Itens Cadastrados com Duplicidade | executa a consulta | [link](https://ajuda.alterdata.com.br/wfiscal/manutencao-fiscal/itens-cadastrados-com-duplicidade) |
| **`Duplo clique`** | PIS/COFINS Consolidado, sobre o valor | edita o valor | [link](https://ajuda.alterdata.com.br/wfiscal/sped-contribuicoes-fiscal/gerar-sped-contribuicoes-consolidado/lancar-pis-cofins-consolidado) |
| **`Duplo clique`** | Layout de exportação, sobre a variável | insere a variável no layout | [link](https://ajuda.alterdata.com.br/wfiscal/contabil-fiscal/integracao-com-outros-sistemas/layout-fiscal) |
| **`Duplo clique`** | Escrita Fácil, grid **Campos do sistema** | insere o campo na fórmula | [link](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/escrita-facil-fiscal) |
| **`Duplo clique`** | Fundos da DIME-SC (SC), período ou item | abre a apuração ou edita | [link](https://ajuda.alterdata.com.br/wfiscal/cadastros-fiscal/icms-e-ipi/apuracao-dos-fundos-da-dime-sc) |
