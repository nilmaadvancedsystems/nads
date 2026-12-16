# Alterdata Departamento Pessoal (DP/WDP): guia da ajuda oficial, parte 1

Cobre folha, adiantamento, férias, abertura do 13º, o que esta parte diz de rescisão/TRCT, consignado (Crédito Trabalhador),
guias, eSocial, contabilização, relatórios que saem em arquivo, Rotinas Automáticas, configurações, cadastros (empresa,
funcionário, contribuinte) e primeiros passos. São 111 páginas da ajuda, resumidas. As páginas detalhadas de Cálculo do 13º,
Rescisão, Guias, eSocial e aba Contábil **não estão nesta parte** (aqui só aparecem os índices delas): procure nos outros guias.
Linhas marcadas com **Robô:** misturam o que a ajuda diz com sugestões; o que é dedução está escrito como "sugestão".

## Índice

1. [Mapa do DP](#1-mapa-do-dp)
2. [Folha de pagamento](#2-folha-de-pagamento)
3. [Férias](#3-férias)
4. [Décimo terceiro](#4-décimo-terceiro)
5. [Rescisão e TRCT](#5-rescisão-e-trct)
6. [Crédito do Trabalhador (consignado)](#6-crédito-do-trabalhador-consignado)
7. [Guias](#7-guias)
8. [eSocial](#8-esocial)
9. [Contabilização (integração com o Contábil)](#9-contabilização-integração-com-o-contábil)
10. [Relatórios e dados que saem em arquivo](#10-relatórios-e-dados-que-saem-em-arquivo)
11. [Rotinas Automáticas](#11-rotinas-automáticas)
12. [Configurações Opções](#12-configurações-opções)
13. [Aba Empresa](#13-aba-empresa)
14. [Aba Funcionário](#14-aba-funcionário)
15. [Aba Contribuinte](#15-aba-contribuinte-sócios-autônomos-domésticos)
16. [Integrações, app do colaborador e outras abas](#16-integrações-app-do-colaborador-e-outras-abas)
17. [Primeiros passos (PHD)](#17-primeiros-passos-phd)
18. [Atalhos e teclas](#atalhos-e-teclas)

## 1. Mapa do DP

| Aba | O que tem (índice da ajuda) | Link |
|---|---|---|
| Empresa | Empresa, Departamento, Sindicato, Lotação Tributária, Informações do Contador, Trava Contábil, BI, BI Comparativo, relatórios | [Empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297028) |
| Funcionário | Funcionários, Afastamentos, Dependentes, Sindicato, SST, Planos de Saúde, Qualificação, Transferência, Reajuste, Jornada, Vales, Processo Trabalhista | [Funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736613) |
| Contribuinte | Sócios, autônomos e domésticos (antigo Alterdata INSS) | [Contribuinte](https://ajuda.alterdata.com.br/display/WDP/Contribuinte) |
| Folha | Cálculo, Adiantamento, Folha Dinâmica, Consulta, Anulação, Eventos, Lançamentos, VT, Múltiplos Vínculos, Exclusão, Relatórios, Calculadora | [Folha](https://ajuda.alterdata.com.br/display/WDP/Folha+1) |
| Férias | Cálculo, Consulta, Coletivas, Agendamento, Pré-Agendamento, Anulação, Eventos, Lançamento, Faltas, Exclusão, Relatórios, Previsão, Notificação, Provisão | [Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299010) |
| Décimo terceiro | Pré-Análise, Cálculo, Consulta, Eventos, Lançamento, Faltas, Múltiplos Vínculos, Exclusão, Relatórios, Provisão, Relatório Contábil | [13º](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299233) |
| Rescisão | Cálculo, Simulação/Prévia, Consulta, Outras Rescisões, Anulação, Eventos, Lançamentos, Exclusão, Relatórios de Rescisão, Aviso Prévio, Seguro Desemprego, Salário Contribuição, Relatório Contábil | [Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299263) |
| Guias | GRCSU, DARF (PIS e IR), SEFIP/GRRF, INSS/GPS, Complemento GFIP/GPS, Movimentos Avulsos, Cooperativas, Produção Rural, Resíduo DARF, Resíduo GPS, Receita Desoneração, Faturamento x INSS x Simples | [Guias](https://ajuda.alterdata.com.br/display/WDP/Guias) |
| eSocial | Eventos iniciais e demais, Certificados, Remunerações em Lote, Consultas, Agendamento, Pré-fechamento, Relatório, Importar, Simples Doméstico, Integra Contador, Conferências | [eSocial](https://ajuda.alterdata.com.br/display/WDP/eSocial) |
| Obrigações Acessórias | SEFIP/GRRF, CAGED, HomologNet TRCT, RAIS, DIRF, Informe de Rendimentos, MANAD, NIS, B.E.M, Base Software (TCM/PA: PA; TCE: RR) | [Obrigações](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604986) |
| Contábil | Exportar, Desmarcar Exportação, Relatório Contábil, Configurações Padrão, por Empresa/Departamento, Outros Sistemas, Rateio por Centro de Custo | [Contábil](https://ajuda.alterdata.com.br/display/WDP/Contabil) |

Outras: Integrações, Crédito Trabalhador, Rotinas Automáticas, Meu Gerente, Remessa Bank, Tabelas, Manutenção.
Configurações Opções fica no menu principal (ícone do DP no canto superior esquerdo).

**Robô (sugestão):** quase toda tela segue o mesmo padrão: aba, botão, empresa, **`Enter`**, grade. Os assistentes de processo
e de relatório seguem *parâmetros › Próximo/Avançar › seleção de empresas/funcionários › Processar/Visualizar/Concluir*.

## 2. Folha de pagamento

### Ordem antes de calcular

- Cadastros usados no cálculo: empresa (PHD e DP), Configurações Opções, eventos, passagens, sindicatos, funcionários, movimentos, departamentos, dependentes.
- Tabelas do período: salário mínimo, salário-família, INSS e IRRF.
- **Processar antes as férias e as rescisões do mês**, e lançar faltas, horas extras, comissões (Folha › Lançamento por Funcionário).

### Cálculo da Folha
[Cálculo da Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295485) · [Primeira folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913415)

- **Caminho:** `Folha › Cálculo da Folha`.
- Passos: **Tipo de Folha**, período/pagamento, **Próximo**, selecionar empresas, **Processar**. Cada campo tem dica ao passar o mouse.
- Aviso: sem cotação de salário mínimo do ano, o sistema para e pede o cadastro no Gerenciador Alterdata Pack (PHD).
- **Reprocessamento** (período já processado), três opções:
  - **Reprocessar:** só quem não teve remuneração enviada ao eSocial;
  - **Ignorar já processados:** processa só os demais;
  - **Excluir os eventos no eSocial:** abre o eSocial para excluir remunerações enviadas.
- Botões: **Compartilhar** (envia ao cliente por e-mail/eContador), atalho de **Cadastro de Funcionários** em todas as fases (empresa, **`Enter`**, funcionário; **Fechar** volta ao processamento), **Avaliar recurso**.
- **Robô:** ⚠️ "Reprocessar" sobrescreve o cálculo; ⚠️ "Excluir os eventos no eSocial" mexe no governo; ⚠️ "Compartilhar" envia ao cliente. Sugestão: o robô nunca escolher essas sem ordem do Vitor.

### Cálculo do Adiantamento
[Cálculo do Adiantamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295496)

- **Caminho:** `Folha › Cálculo do Adiantamento`.
- Exige adiantamento marcado e percentual no cadastro do funcionário.
- Passos: período, data de pagamento, **Avançar** (empresas), **Processar**, **Avançar**, ação, **Imprimir**.
- Para descontar na folha, o período do adiantamento tem de ser o mesmo da folha.

### Folha Dinâmica (conferência, recálculo, relatórios, Excel)
[Folha Dinâmica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295516)

- **Caminho:** `Folha › Folha Dinâmica` › Empresa › **`Enter`** › filtros › funcionário (lista à esquerda).
- Filtro **Visualizar valores de** define o que calcular/recalcular (Folha, Adiantamento, Férias, Rescisão, 13º, Resilição).
- No evento: editar, remover, **Memória de Cálculo**, escolher colunas.
- **Novo evento:** Evento, Tipo, Quantidade/Valor, alternar horas/minutos, Complemento, **Gravar**. Depois tem de clicar em **Recalcular**, senão o evento não entra na folha.
- **Calcular** / **Recalcular:** na Folha Mensal pede **Data de pagamento**, **Cálculo automático de dias úteis para repouso remunerado** (ou os dias úteis à mão) e **Dias úteis vale-transporte**.
- **Anular:** anula o processo do funcionário, com confirmação.
- **Relatórios:** Acumulados (por tipo de processo; período maior que um mês, semestral ou anual sai em colunas mês a mês), Memória de Cálculo (não em período personalizado), Folha, Afastamento, Recibo.
- **Exportar:** os processos calculados em **.xls** (diretório, nome, **Salvar**).
- Menu **Funcionário:** Editar Funcionário, Afastamento, Eventos Vinculados (e fórmulas). Também **Lançamentos** e **Eventos (Rubricas)** sem sair.
- **Robô:** é a tela mais promissora para conferir por pessoa e baixar planilha sem assistente de impressão (sugestão). ⚠️ Anular e Recalcular alteram o processo; só Consultar/Exportar são de leitura.

### Consulta de Valores
[Consulta de Valores](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295532): acumulados de funcionários e de sócios/autônomos (as telas em si não estão nesta parte).

### Anulação de Processos (folha)
[Anulação de Processos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296040)

- **Caminho:** `Folha › Anulação de Processos` › **Funcionários** ou **Sócios - Autônomos** › empresa, período, marcar processos › **Anular**.
- **Atalhos:** **`duplo clique`** ou **`Espaço`** marca o processo.
- Por Empresa ou por Departamento e Funcionário (aba **Seleção**): definido em Configurações Opções › aba Folha.
- Com vários trabalhadores: **Anular** (só quem não teve remuneração enviada) ou **Excluir os eventos no eSocial**.
- Condições: não haver processamentos anteriores vinculados ao mesmo período e remunerações não enviadas ao eSocial.
- ⚠️ Anular o processo **anula também as guias legais** já calculadas e impressas; reimprimir depois.

### Anular com S-1200/S-1210 já enviados
[Passo a passo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=149156840)

- Mensagem típica no 13º: "Não será possível anular a segunda parcela do décimo terceiro, pois já existem registros S-1200/S-2299 enviados..."
- Ordem: aba eSocial (empresa e referência) › período fechado: `eSocial › Demais Eventos › S-1298 - Reabertura de Período` › **Gerar** › sub-aba **Remunerações e pagamentos** › **Excluir S-1210** › filtrar até sumirem › **Excluir S-1200** › anular em `Folha › Anulação de Processos` › processar de novo.
- ⚠️ Reabrir e excluir eventos são transmissões ao governo. **Robô:** só com ordem expressa.

### Eventos (Rubricas)
[Eventos (Rubricas)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296135): Cadastro de eventos, Grupo, Base de Cálculo (geral e por empresa), Tabela por Faixa. Eventos podem ser vinculados à empresa, ao departamento, ao sindicato e ao funcionário.

### Lançamento por Funcionário
[Lançamento por Funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31297748)

- **Caminho:** `Folha › Lançamento por Funcionário`. Serve para todos os processos (folha, férias, rescisão, 13º, adiantamento) pelo campo **tipo do lançamento**; o tipo **Déc.Terceiro Intermitente** aceita intermitente (categoria 111) sem convocação no mês.
- Consultar: empresa, tipo, funcionário, data inicial e final, **`Enter`**; **Relatórios**.
- Botões: **Novo**, **Editar**, **Excluir**, **Gravar**, **Importar**, **Exportar**, **Importar Crédito Trabalhador**, **Empréstimo**, **Exclusão**, **Folha** (Cálculo da Folha / Folha Dinâmica), **Buscar movimentos eContador** (só empresa integrada; as Rotinas Automáticas buscam a cada hora).
- Tipo do evento no lançamento ([primeira folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913415)): **Automático** (calcula pela fórmula) ou **Zerar** (não calcula o evento para a pessoa no mês).
- Aviso: havendo movimentos iguais, pergunta se deseja sobrepor. Rubrica de assistência médica/odontológica com mais de uma forma de cálculo pede o tipo de apuração.
- **Empréstimo:** Funcionário, Evento, campos do evento, **Gravar**.
- **Exclusão por Evento:** aba **Dados** (tipo, período; forma **Data de Lançamento** ou **Período Informado**), abas **Empresas** e **Eventos**, **Excluir**, confirmar.
- **Exclusão em Grupo:** período, tipo, empresa, **Excluir**, confirmar.
- ⚠️ As exclusões apagam movimentos em massa. A sobreposição substitui o que já estava lançado.

#### Importar movimento (TXT de largura fixa)

Passos: **Importar** › arquivo › opções **Desconsiderar valores duplicados**, **Desconsiderar movimento de Estagiário**, **Marcar calendário de faltas automaticamente** (só com falta no arquivo) › **Filtro** (aba **Período** com **Tipo de Processo**; aba **Empresas**) › **Importar**.

| Posição | Campo | Posição | Campo |
|---|---|---|---|
| 1-6 | Sequencial | 62-75 | CNPJ/CPF da empresa |
| 7-11 | Código da empresa | 76-86 | PIS (sem PIS: zeros) |
| 12-17 | Referência 1 (DDMMAA) | 87-90 | Departamento |
| 18-23 | Referência 2 (DDMMAA) | 91-104 | Plano de saúde: CNPJ da operadora |
| 24-29 | Faltas em minutos (opcional) | 105-108 | Código do plano |
| 30-35 | Horas trabalhadas (opcional) | 109-113 | Código do beneficiário |
| 36-37 | Dias úteis (opcional) | 114-124 | CPF do beneficiário |
| 38-40 | Código do evento | 125 | Apuração Mensal (S/N) |
| 41-54 | Valor do evento (14;2) | 126 | Valor fixo (S/N) |
| 55-60 | Código do funcionário | 127 | Participativo (S/N) |
| 61 | Processo (alfanumérico) | 128 | Outras formas (S/N) |

- Processo: `M` mensal, `S` semanal, `Q` quinzenal, `A` adiantamento, `F` férias, `R` rescisão, `1` adiantamento 13º, `2` 13º.
- CNPJ/CPF + PIS, se informados, valem no lugar dos códigos (primeira empresa e primeiro funcionário ativos).
- Referência vai do dia 01 ao fim do mês. Plano de saúde (91-128) exige o cadastro do plano correto.
- **Exportar:** **Exportar** › diretório e nome › **Salvar** › aba **Período** (período e tipos) › aba **Empresas** › **Exportar**.

### Dias Úteis para Vale Transporte
[Dias Úteis para VT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298416)

- **Caminho:** `Folha › Dias Úteis para Vale Transporte`. Só lista quem tem passagem; afastado o período todo fica zerado.
- Empresa, departamento, tipo de processamento, período da folha e período de faltas/afastamentos, situação › marcar gravar/consultar › **Consultar** › **Relatório**.
- **Aplicar Feriados** (clicar os dias no calendário; confirmar **Sim**). **Alteração em Grupo:** **Filtrar**, **`duplo clique`** no campo, **Gravar**.

### Múltiplos Vínculos (empresas fora da Alterdata)
[Múltiplos Vínculos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298442)

- **Caminho:** `Folha › Múltiplos Vínculos` (uma seção da página cita `Folha › Outros Lançamentos`).
- Empresa, segurado, **Referência**, **`Enter`** mostra o quadro.
- **Novo:** **Empresa externa**, **Categoria**, **Vigência** (máximo um mês), **Valor Base INSS**, **Valor INSS**, **Tipo** (Normal: folha, férias, resilição; ou Décimo Terceiro).
- Botões: **Empresa** (cadastra a externa), **Mês Anterior** (**Realizar projeção até**), **Imprimir**, **Planilha**, **Colunas**.

### Outros lançamentos e exclusão
- [Outros Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57398741): por Departamento, em Grupo, Sócio/Autônomo, Faltas, Salário Contribuição (movimento e consulta).
- [Exclusão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298952): por evento ou em grupo.

### Relatórios da folha
[Folha / Adiantamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609603)

- **Caminho:** `Folha › Relatórios da Folha e Adiantamento › Folha de Pagamento (ou Adiantamento) › <relatório>`.
- Passos: campos › **Avançar** (parâmetros) › **Avançar** (funcionários; departamento e funcionário em branco = todos) › **Avançar** (modelo) › operação › **Concluir**.

| Relatório | Conteúdo |
|---|---|
| Folha | Todos os eventos e valores por funcionário |
| Líquido Folha | Líquido por funcionário e soma |
| Recibo | Contracheques |
| Cédula | Moedas para pagar em dinheiro |
| Relação para Depósito | Nome, conta e valor |
| Cheque / Relação Cheques | Cheques e relação com totais |
| Resumo | Totais de proventos e descontos (salários, comissões, extras, contribuição sindical...) e **bases de INSS, FGTS e IRRF** |

- Nos passos (exemplo Relação para Depósito), para os eventos lançados para os funcionários saírem no relatório a página manda marcar **Folha Complementar** em Folha › Lançamento por Funcionário.
- Com o ePessoal ativo, a tela de impressão tem o ícone do ePessoal ([envio](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=340002668)). ⚠️ envia ao colaborador.
- [Outros relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57398835): Folha Geral, Resumo Geral, Relatório Sintético, Valores por Departamento, Ficha Financeira, Relatório e Planilha de Lançamentos, **Relatório Contábil**, Extrato Mensal.
- **Robô (sugestão):** para o fechamento, Resumo (bases e totais) e Líquido Folha são os candidatos a conferir contra salários a pagar, INSS, FGTS e IRRF no Contábil.

### Calculadora de INSS e IRRF
[Calculadora](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=243975847): `Folha › Calculadora de INSS e IRRF`. Empresa/funcionário opcionais, **Base Bruta**, descontos de INSS, **Pensão Alimentícia**, descontos de IRRF, **Dependentes**, **Referência**. Botões **Limpar**, **Calc. Padrão**, **Tabelas** (INSS, IRRF, salário-família), **Folha Dinâmica**. Não grava nada segundo a página.

## 3. Férias

### Cálculo de Férias
[Cálculo de Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299018)

- **Caminho:** `Férias › Cálculo de Férias`.
- Empresa, funcionário (**Convenções do Sindicato** mostra as convenções) › opcional **Paga adiantamento de 13°** › **Próximo** (parâmetros) › **Processar** › tela **Férias Processadas** › **Gravar**.
- Opção **Pagar 1/3 de férias posteriormente - MP 927** é de 2020.
- Atalho de **Cadastro de Funcionários** em todas as fases.
- **Robô:** ⚠️ só o **Gravar** efetiva; antes dele é conferência (leitura da página: Processar mostra, Gravar grava).

### Férias Coletivas (Gerenciamento de Férias)
[Calcular Férias Coletivas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299032)

- **Caminho:** `Férias › Calcular Férias Coletivas`.
- Caixas à esquerda; a do cabeçalho (ao lado de "Situação") marca todos. **Funcionários** abre o cadastro.
- **Calcular Período:** **Adiantamento de 13º**; **eSocial (S-2230)** imediato ou aba **Não Agendados**; **Calcular**.
- **Processar** (só habilita após calcular), **Cancelar** (limpa o temporário), **Anular** (período; reverte férias processadas).
- **Exportar:** CSV ou XLS. **Relatórios:** Recibo, Notificação, Líquido de Férias, Agendamentos.
- Aviso: imprimir a **Notificação antes do Recibo**; se o recibo sair primeiro, o ciclo fecha e a notificação passa ao período seguinte.
- Colunas Departamento/Função podem ser arrastadas para agrupar.
- ⚠️ Processar com envio imediato do S-2230 transmite ao eSocial; Anular apaga registros.

### Agendamento
[Agendamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=98510582)

- **Caminho:** `Férias › Agendamento` › empresa, departamento, **`Enter`**, funcionário › **Agendar**.
- Campos: **Período de Férias** (máximo 30 dias), **Dias**, **Abono** (desabilitado acima de 29 dias), **Paga Adiantamento de 13°**, **Enviar alteração para o eSocial** (marcada: S-2230 segue prazos e agendamentos; desmarcada: aba Não agendados), **1/3 de férias será pago em** (MP 1046), processamento e recibo automáticos com data/hora, leiaute (padrão **Ferias.rtm**), enviar à empresa, ao funcionário, a outros, **Salvar em disco** › **Ok**.
- **Filtrar** (opção **Exibir apenas agendamentos no período**), **Cancelar**, **Processar**, **Anular** (período), **Relatórios** (Recibo, Notificação com data de notificação e de abono, Líquido, Agendamentos), **Colunas**, **Funcionários**.
- ⚠️ Agendamento com processamento/recibo automático executa e envia sozinho.

### Pré-Agendamento (eContador / ePessoal)
[Pré-Agendamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299199)

- **Caminho:** `Férias › Pré-Agendamento de Férias` › empresa › **Filtrar**. Coluna **Origem**: WDP, eContador, ePessoal. **Integrar Agora** busca pendentes.
- **Liberar** (confirmar) marca as férias; do ePessoal cria linha com status **A** (Agendado).
- **Excluir** (eContador/WDP): para eContador pergunta se cancela lá também: **Não** tira só do WDP; **Sim** marca Excluído no eContador.
- **Rejeitar** (ePessoal): exige **Justificativa de Rejeição**, visível ao funcionário.

### Anulação de férias
[Anulação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57398894)

- **Caminho:** `Férias › Anulação de Processos` › empresa, período, processos (por departamento: aba **Seleção**) › **Anular**.
- **Atalhos:** **`duplo clique`** ou **`Espaço`** marca.
- Por Empresa ou Departamento e Funcionário: Configurações Opções › Folha › grupo Processamento › Anulação de Folha.

### Lançamento por Funcionário (aba Férias)
[Lançamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399450): `Férias › Lançamento por Funcionário`. Igual ao da folha (consultar com **`Enter`**, Novo, Editar, Excluir com **Sim**, Importar, Exportar, Exclusão por Evento/em Grupo, pergunta de sobreposição). O leiaute aqui vai até a posição 86 (sem departamento e plano de saúde). Os mesmos ⚠️.

### Faltas
[Faltas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399476)

- **Caminho:** `Férias › Outros Lançamentos › Faltas` (empresa, **Referência**, funcionário). Calendário de marcação (**Confirmar**), **Novo**, **Editar**, **Excluir** (**Sim**), **Localizar**, **Visualizar**, imprimir.
- Faltas daqui **só contam nas férias pagas em rescisão** (proporcionais, vencidas e normais reduzem os dias de direito).
- Calendário automático: opção **Habilitar Lançamento Faltas** em Configurações Opções (esta página diz aba Férias; a de configurações lista na aba Folha); evento com **Tipo de Configuração** = Faltas; ao lançar, responder **Sim** e marcar os dias. Essas faltas só descontam do período aquisitivo.

### Relatórios, previsão e provisão
- [Relatórios de Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609888): `Férias › Relatório de Férias` › **Recibo** (opções: demitidos, pensão, observação de retorno; nº de linhas), **Recibo Valores Zerados**, **Notificação**, **Relatório de Líquido**, **Conferência de Médias**, **Relatórios Aglutinados** (notificação, recibo e médias num **PDF**: **Avançar**, caminho, **Salvar PDF**). Os demais: seleção › **Avançar** (funcionários) › **Avançar** (leiaute) › operação.
- [Previsão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609924): `Férias › Previsão`, vencimentos de férias; para ver agendamentos usar o modelo **PrevFer_Analitico.rtm**; **Concluir**.
- [Outros relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399636): Folha Geral, Resumo Geral, Sintético, por Departamento, Ficha Financeira, Lançamentos, **Relatório Contábil**.

### Provisão de férias e 13º
[Provisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609933)

- **Caminho:** `Férias › Provisão`.
- Tipo de provisão, referência, nº de vias, **Ratear Valores do Empregado por Departamento**, ordenação.
- **Forma de apuração:**
  - **Total:** acumulado até a referência (para quem lança o acumulado e estorna o mês anterior);
  - **Mensal:** só o avo do mês;
  - **Mensal + Ajustes:** mês mais ajustes de salário/médias (fecha exatamente o devido; colunas de acumulado anterior e atual são para conferir).
- **Avançar** (empresas/departamento/funcionários) › **Avançar** (tipo) › **Relação de Conferência das Médias**, **Agrupar Conferência com Provisão** › operação › **Processar**.
- **Robô (sugestão):** antes de conferir provisão no Contábil, perguntar ao Vitor qual forma de apuração a empresa lança; os números mudam.

### Outras entradas da aba Férias (páginas de índice)
- [Consulta de Valores](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299029) (Funcionários e Folha Dinâmica) · [Eventos (Rubricas)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57398903) · [Outros Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399506) (VT, Múltiplos Vínculos, por Departamento, em Grupo) · [Exclusão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399619) (por evento ou em grupo ⚠️).

### Configurações que mudam o valor das férias
Ver [seção 12](#12-configurações-opções) (INSS por database, médias, período parcial, férias em dobro, provisão e valores de férias quebradas na integração contábil).

## 4. Décimo terceiro

- [Índice da aba](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299233): o cálculo, os relatórios e a provisão estão fora desta parte.

### Pré-Análise do 13º
[Pré-Análise](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299238)

- **Caminho:** `Décimo terceiro › Pré-Análise do 13°`.
- Para conferir **antes** de calcular: afastamentos que tiram avos, faltas, rubricas sem fórmula ou com fórmula errada, eventos pagos no ano que ficam fora.
- Parcela, período, empresa, **Avançar**:
  - tela **Gerais:** configurações para todas as empresas (as de Configurações Opções › Décimo Terceiro);
  - tela **Por Empresa:** **Calcular apenas o salário base...** na 1ª parcela; **Considerar meses do ano anterior** nas médias;
  - tela **Eventos fora do padrão:** permite **Retornar para o padrão Alterdata**;
  - tela **Lançamentos:** só se houver múltiplos vínculos (Funcionário › Dados Contratuais › **Ocorrência**);
  - **Concluir**.
- ⚠️ As telas Gerais/Por Empresa **alteram configuração**; "Retornar para o padrão" sobrescreve fórmula que pode ser da convenção coletiva.

### Onde mais o 13º é configurado
- Configurações Opções › [aba Décimo Terceiro](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes) (seção 12).
- [Cadastro da empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297038) › Configurações › Remuneração: **Processa apenas o salário base na 1ª Parcela**, **Considera meses do ano anterior no cálculo das médias**, **Paga adiantamento de 13º em férias**, **Emite a GPS 13º antes da competência 12**, **Enviar INSS 13° do intermitente ao eSocial** (Mensalmente/Anualmente; incidências ajustadas à mão).
- [Sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57403115): médias com meses do ano anterior.
- 1ª parcela junto com as férias: marcação no Cálculo de Férias, no Agendamento e nas Coletivas.
- Envio automático de folha/recibo de 13º, Provisão de 13º, eSocial (13º) e DCTFWeb 13º: [Rotinas Automáticas](#11-rotinas-automáticas).
- Anular 2ª parcela com eSocial enviado: ver [seção 2](#anular-com-s-1200s-1210-já-enviados).

## 5. Rescisão e TRCT

Índice da aba: [Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299263). Abaixo, o que esta parte diz que afeta o TRCT.

### TRCT: ajuda x rotina do robô
A página [Relatórios de Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120) é de **outra parte** da ajuda; foi lida só para comparar com `rotinas.md`.

| Passo | Ajuda | Robô (`rotinas.md`) |
|---|---|---|
| Caminho | `Rescisão › Relatórios de Rescisão › TRCT (Recibo)` | igual |
| Parâmetros | Empresa e departamento; período; **data da homologação** | Empresa e período |
| Funcionários | **Duplo clique** em cada um | **Seleciona Todos** (depois da empresa e período) |
| Modelo | **Avançar** › modelo de TRCT › **sócio que assina** | Avançar (repete se não passar) |
| Saída | **Visualizar** | Visualizar › Imprimir para arquivo, **"XLS Relatório Arquivo"** |

- A ajuda não fala de exportar para arquivo, da pergunta "WDP - TRCT" por funcionário nem dos dois formatos XLS: isso é aprendizado do robô e não é contradito.
- **Robô (sugestão):** para um TRCT de uma pessoa só, usar o **duplo clique** nela em vez de Seleciona Todos (menos perguntas "WDP - TRCT"). Testar antes.
- Termo de homologação (mais de um ano) ou de quitação (menos de um ano) já sai por essa opção nos modelos padrão. A mesma tela tem **Conferência de Médias RCT** e **Editar Campos do TRCT**.

### O que mexe nos campos e valores do TRCT
- [Configurações Opções › Rescisão](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes): eventos de FGTS e multa a discriminar; **Editar campos do TRCT** (coluna **Imprimir com Valor Zerado**; botões adicionar/editar/excluir; **Marcar/desmarcar campos mais comuns/todos**; **Considerar os campos 28 e 29 zerados quando não houver valor de pensão**); **Tabela de Desligamento** (causa, percentual, FGTS e multa depositados ou pagos na rescisão).
- Aviso prévio indenizado separado: 30 dias no **campo 069**, excedente no **campo 095** ([empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297038) › Configurações › Processos › Avisos, ou [sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57403115) › Aviso Prévio). Há também **Aviso trabalhado de 30 dias (fixo) e o restante indenizado**, dias diferenciados por sindicato e contagem pela notificação ou cumprimento.
- Assinante: sócio marcado como **Administrador** no [vínculo](https://ajuda.alterdata.com.br/display/WDP/Vincular+Socio+a+Empresa) sai nos campos **52 e 57**; outro assinante vai em empresa › Configurações › **Preposto / Assinatura**.
- [Faltas da aba Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399476) reduzem férias proporcionais/vencidas na rescisão.

### Opções de cálculo da rescisão
([Configurações Opções › Rescisão](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes))

- **Calcula Férias Proporcionais para Causa 10** (mais de um ano); no sindicato, o equivalente para menos de um ano.
- **Considera valores de médias pagos em Férias**; **Somar período do Aviso Prévio** nos anos trabalhados; mensagem da IN 4 SRT no aviso.
- **Calcular Insuficiência de Saldo:** o evento de **Saldo Negativo Adicional** entra só para quem fica com líquido negativo.
- **Projetar Data de Desligamento na RAIS para Causa 21 Indenizada**; **Considerar Causa 12** no Seguro-desemprego.
- Férias em dobro: não calcular com desligamento projetado perto do fim do concessivo.
- **Lançar automaticamente diferença entre descontos com incidência de FGTS e proventos em rubrica sem incidência:** ao gravar, pergunta se lança a diferença.
- Intermitente: multa e aviso indenizado pela metade (multa 20%). Aviso com redução (art. 488 CLT). Garantia provisória das MPs de redução/suspensão (várias opções).
- GRRF: base de 13º negativa no campo 26 passa a sobra ao 27 (evento 608 contra 501 + 502).
- Empresa: **força maior (FM0)** reduz verbas pela metade; **mês da rescisão** nas médias (ou não, com menos de 15 dias); **Descontar DSR ocorrido após o desligamento**.
- Sindicato: **Controla causa 21** (aviso indenizado + 1 avo); aviso do art. 9º da Lei 7.238/84 (demissão perto do dissídio).

### Salário-família (liga com a regra do Vitor)
- Configurações Opções › Folha: **Não calcular o salário-família quando a data da próxima entrega de documentos estiver vencida** (a data fica em Funcionário › Informações da Folha › **Complemento da Folha**).
- Empresa › Configurações: **Considerar salário integral na apuração do salário família**. Configurações › INSS › Retorno do RAT: **Paga Salário-família**.
- [Dependentes](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94344000) alimentam salário-família e IRRF.
- **Robô (sugestão):** se faltar salário-família no DP (e não só no lançamento contábil), olhar essas três coisas antes de concluir.

### Líquido que não bate por poucos reais (sugestão de onde olhar)
- Empresa › Geral › **Arredondamento** (a sobra é descontada na folha seguinte).
- Crédito do Trabalhador descontado na rescisão (seção 6).
- DARF com valor mínimo e GPS de valor inferior são **acumulados** (mexem em guia, não no TRCT).

### Rescisão e guias de FGTS
Na integração eContador/Bimer, gerar as **guias rescisórias antes da mensal** ([Integrações](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913452)); ver seção 7.

## 6. Crédito do Trabalhador (consignado)

[Crédito Trabalhador](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=267026701) · consignado CLT do governo (MP 1.292/2025), descontado em folha.

### Importar os empréstimos
- **Caminho:** `Crédito Trabalhador › Importar` ou `Folha › Lançamento por Funcionário › Importar Crédito Trabalhador`.
- **Tipo de Importação:**
  - **Buscar arquivo de forma automática (API):** empresa, **Competência**, **Buscar Empréstimos**;
  - **Importação manual via arquivo JSON:** pasta com os JSON baixados do Emprega Brasil.
- **Filtrar** › conferir **Prontos para Importar** e **Erros de Validação** › **Importar**.
- **Robô:** precisa da competência certa e, no modo manual, dos JSON já baixados (o site do governo não é tela do Alterdata). As parcelas passam a ser calculadas nos processamentos. Sugestão: importar antes de calcular a folha; ⚠️ depois de importar, o próximo cálculo desconta.

### Conferir
- `Crédito Trabalhador` › empresa, período, **Filtrar**. Filtros **Mensal** (padrão) e **Rescisório** (**Cód. Inst. Financeira**, **Saldo Devedor**, **% Garantia**, **Valor Descontado**, **Situação**; sem valor de parcela).
- **Exportar:** planilha (diretório, nome, **Salvar**).

| Visão | Situação | Significado |
|---|---|---|
| Mensal | **Desconto Pendente** | folha ainda não processada |
| Mensal | **Desconto Parcial** | descontou menos que a parcela (teto de 35%) |
| Mensal | **Parcela Quitada** | descontou a parcela inteira |
| Rescisório | **Desconto Pendente** | rescisão não processada |
| Rescisório | **Sem Desconto** | processada com desconto zero |
| Rescisório | **Desconto Efetuado** | houve retenção |

### Na rescisão
- Opção **Buscar dados de empréstimo (Crédito do Trabalhador)** vem marcada; some em **rescisão complementar**.
- A apuração automática vale a partir de uma data de demissão que a página deixou **em branco**.
- Ajuste manual: no lançamento do evento com tipo **Rescisão**, campos **Saldo devedor** e **Percentual de garantia** (só nesse tipo).
- Rescisões processadas desde 23/07/2026: link **"Como calculou?"** na Memória de Cálculo (saldo devedor, percentual, remuneração disponível; aplica o menor entre o saldo e o limite).
- **Robô (sugestão):** na conferência da rescisão com consignado, comparar o **Valor Descontado** (visão Rescisório) com o desconto no TRCT e o débito na Rescisões a pagar. A regra contábil desse desconto ainda não está em `regras-contabeis.md`.
- App: em Central ePessoal › Gestor › Configurações dá para ativar **Crédito Trabalhador** no app do colaborador.
- Empréstimo comum (não consignado do governo): [cadastro do funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268167) › Informações adicionais › Empréstimo; **Limite de Crédito** no Complemento da Folha.

## 7. Guias

As telas de cada guia ficam fora desta parte. [Índice da aba Guias](https://ajuda.alterdata.com.br/display/WDP/Guias).

### Guias de FGTS pela integração eContador / Bimer
[Integrações](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913452)

- **Caminho:** `Integrações › Central eContador › Gerar Títulos (Guias)`.
- Empresa, **Referência**, **Tipos de Guia** = FGTS › painel **Configurações de FGTS**:
  - **Guia Mensal** (manter **Sem guias rescisórias emitidas (Com multa de FGTS)** para não repetir quem já tem rescisória);
  - **Guias Rescisórias (Com multa FGTS):** uma por desligado com causa de multa;
  - **Rescisão Complementar**.
- **Lista de Funcionários** › **Gerar**.
- ⚠️ **Rescisórias antes da mensal.** Se a mensal sair primeiro, é preciso cancelar ou excluir para gerar a rescisória certa.

### Integração das guias com o Fiscal
[Configurações Opções › Guias](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes)

- Cada guia aponta para um código de tributo do Fiscal. **Gerar a guia no DP cria o registro em Fiscal › Guias** (tributos em `Cadastros › Guias › Tributos` no Fiscal).
- **Considerar mais de um código de tributo para DARF IR:** adicionar código de retenção, tipo de DARF, **Gravar**.

### Parâmetros que mudam as guias
- Configurações Opções: **DARF IRRF / PIS-Folha** (valor mínimo, acumula), **PIS sobre folha** (código e percentual), **GPS (Valor Inferior)** (acumula), **GPS Valor Negativo**, códigos de retenção para GPS, GPS rural, MEI, Simples/cooperativa, múltiplos vínculos, **Arredondamento** do INSS (para bater com o eSocial), **Critica impressão da DARF para férias com retenção de IRRF** (alerta no fim do processo).
- Empresa: **Optante pelo simples**, FPAS, terceiros, RAT, FAP, **Desoneração** (faturamento, integral, município Lei 14.784), **Emite a GPS 13º antes da competência 12**, **Possui controle automático de compensação (30%)** com confirmação opcional na GPS, liminar de terceiros em 20 mínimos, centralização matriz/filial, **Tributação de PIS sobre a folha**.
- Departamento tomador: GPS separada, código de recolhimento, SEFIP.
- Anulação de processo anula as guias dele; reimprimir.
- Agendamentos de **Conferência Geral FGTS / DCTFWeb / IRRF** e **DCTFWeb** pelo Integra Contador: [Rotinas Automáticas](#11-rotinas-automáticas).
- Carnê de contribuinte: [seção 15](#15-aba-contribuinte-sócios-autônomos-domésticos).

## 8. eSocial

Telas dos eventos em outra parte. [Índice eSocial](https://ajuda.alterdata.com.br/display/WDP/eSocial): eventos **iniciais e de tabelas** (empregador, rubricas, funções, horários), **não periódicos** (admissão, alteração, rescisão) e **periódicos** (folha).

- [Central eSocial](https://ajuda.alterdata.com.br/display/WDP/Central+eSocial): monitora envios. Remunerações e Pagamentos, Agendamentos, Andamento dos Envios, Meu eSocial, DCTF Web. Abas citadas nas outras páginas: **Agendados para envio**, **Não agendados**, **Andamento dos envios**.
- [Meu Gerente](https://ajuda.alterdata.com.br/display/WDP/Meu+Gerente): pendências (funcionários, convenção, DIRF, RAIS, eventos 13º, eSocial); é onde se corrige o que impede o envio.
- [Configurações Opções › eSocial](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes): marcar como **Agendado** os eventos não periódicos que vão sozinhos; **Importar Eventos gerados em outro sistema**.

### Onde uma ação comum dispara envio
| Ação | Efeito | Fonte |
|---|---|---|
| ⚠️ Afastamento com **Enviar alteração para o eSocial** marcado | vai para Agendados e é **enviado sozinho na data limite** | [Afastamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736644) |
| ⚠️ Férias agendadas/coletivas | S-2230 imediato, agendado ou Não agendados | [Agendamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=98510582) |
| ⚠️ Rotina Automática eSocial | envia remuneração **e fechamento** do mês ou do 13º | [Rotinas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=97786084) |
| Funcionário **A concluir** | permite gerar admissão preliminar S-2190 | [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268167) |
| ⚠️ S-1298 e exclusão de S-1210/S-1200 | reabre período e exclui remunerações | [anulação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=149156840) |

- Lotação tributária (S-1020): processar a 1ª fase da empresa ou criar novo histórico ([lotação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299402)).
- [Qualificação Cadastral](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294461): `Funcionário › Qualificação Cadastral` › marcar › **Qualificar** (pede o código da figura, a cada 10). **Exportar** gera planilha. A figura é um CAPTCHA: o robô não resolve.

## 9. Contabilização (integração com o Contábil)

As telas da aba **Contábil** do DP estão em outra parte. [Índice](https://ajuda.alterdata.com.br/display/WDP/Contabil): Exportar, Desmarcar Exportação, Relatório Contábil, Configurações Padrão (Exportação Contábil), Configurações por Empresa/Departamento, Integração com Outros Sistemas, Rateio por Centro de Custo. Também existe `Integrações › Integração Contábil` (documentação na [Central Integração](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913452)).

### Exportação agendada (traz todos os parâmetros)
[Rotinas Automáticas › Integração › Integração Contábil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=97786084)

| Campo | Escolhas / efeito |
|---|---|
| **Período para integração** | Anterior ou Atual |
| **Exportar lançamentos de** | **Apropriação** ou **Pagamento** (usa a data de pagamento dos processos) |
| **Departamento do funcionário** | Atual ou Do processo |
| **Data utilizada no histórico** | mês de referência ou do pagamento |
| **Data utilizada na exportação** | data do processamento ou último dia do mês |
| **Tipo de layout do arquivo** | Padrão ou Sistemas Específicos (abre aba de exportação específica) |
| **Data lançamentos de estorno** | padrão: último dia do mês |
| **Copiar movimento do rateio por centro de custo** / **Exportação com código do centro de custo do departamento** | centro de custo |
| **Não aglutinar lançamentos de férias e rescisão** | não aglutina mesmo com Aglutinar = sim |
| **Considerar valores de FGTS havendo rescisão processada** | FGTS mesmo com rescisão |
| **Exportar valores de "Não eventos" por funcionário** | abre por funcionário o total da empresa |
| **Gravar referência na trava contábil** | trava o período |
| Exportação Padrão | **Salvar relatório de exportação**, **Lote contábil** (como gerar e nomear), **Lançamentos** (liberar, aglutinar...), **Diretório do arquivo** |
| Exportação Específica | relatório com leiaute **.rtm** (padrão **ExpEspecifico.rtm**), extensão, ordenação, diretório |

- **Robô (sugestão):** a conferência por nome na Consulta de Movimentos depende dos lançamentos virem **por funcionário**. Se uma empresa aparecer aglutinada, olhar "Não aglutinar lançamentos de férias e rescisão", "Aglutinar" e "Não eventos por funcionário" antes de corrigir na mão.
- **Robô (sugestão):** lançamento caindo em mês inesperado: olhar "Apropriação x Pagamento", "Data utilizada na exportação" e "Data de estorno".
- ⚠️ Exportar e depois importar no Contábil duas vezes pode duplicar (dedução; existe **Desmarcar Exportação** no índice da aba). "Gravar referência na trava contábil" bloqueia alterações no DP.

### Outros ajustes que afetam a contabilização
- [Empresa › Geral](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297038) › **Emp. Contábil:** código da empresa no Contábil usado no arquivo de importação.
- [Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297967) › **Centro de Custo** e **Classificação**.
- [Configurações Opções › Outros](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes): **Considera para o contábil eventos de acordo com o tipo de categoria e causa de demissão** (libera lançamento por categoria e por causa de rescisão).
- Configurações Opções › Férias: **Considera no mês inicial os valores de férias quebradas para integração contábil** (só com INSS por data-base).
- Opções de provisão: seção 12; formas Total / Mensal / Mensal + Ajustes na [Provisão](#provisão-de-férias-e-13º).

### Trava Contábil
[Trava Contábil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299668)

- **Caminho:** `Empresa › Trava Contábil` › **Novo**, empresa, data de fechamento, **Gravar**. Ativação no PHD: `Manutenção › Ferramentas › Opções › Geral` › **Usar o recurso de trava contábil nos sistemas Alterdata Pack**.
- A trava **DP** bloqueia inclusão/edição anterior à data: INSS (folha, múltiplos vínculos, cálculos, anulações, acumulados) e DP (folha, férias, 13º, rescisão, anulações, acumulados, relatórios legais, edição de DARF e GPS). **DP** não pode ser menor que **DP Principal**.
- Botões: Editar, Excluir (**Sim**), Localizar, Imprimir, Visualizar (histórico), **Alteração** (várias empresas; **Concluir**).
- **Robô:** se o DP recusar cálculo, anulação ou edição de guia em mês antigo, verificar a trava. ⚠️ Mudar a trava só com ordem do Vitor.

## 10. Relatórios e dados que saem em arquivo

| Origem (caminho) | Formato / como | Link |
|---|---|---|
| `Folha › Folha Dinâmica › Exportar` | .xls dos processos calculados | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295516) |
| `Folha › Lançamento por Funcionário › Exportar` (idem Férias) | arquivo de movimentos, por período, tipo e empresas | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31297748) |
| `Folha › Múltiplos Vínculos › Planilha` | planilha | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298442) |
| `Crédito Trabalhador › Exportar` | planilha | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=267026701) |
| `Férias › Calcular Férias Coletivas › Exportar` | CSV ou XLS | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299032) |
| `Férias › Relatório de Férias › Relatórios Aglutinados › Salvar PDF` | um PDF | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609888) |
| `Empresa › BI Departamento Pessoal › Exportar` | planilha com eventos por funcionário; **Imprimir** | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299693) |
| `Empresa › BI Comparativo › Exportar` | planilha comparando períodos | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736479) |
| `Contribuinte › Lançamento Sócio/Autônomo › Exportar` | .CSV ou .XSL (grafia da ajuda) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068584) |
| `Funcionário › Qualificação Cadastral › Exportar` | planilha | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294461) |
| `Rotinas Automáticas › ... › Salvar em disco` | folha, recibos, resumo, líquido, provisões, conferências, DCTFWeb, na pasta escolhida | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=97786084) |
| `Rescisão › Relatórios de Rescisão › TRCT` | imprimir para arquivo (ver `rotinas.md`) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120) |

### BI Departamento Pessoal (consulta ampla sem calcular nada)
- Filtro: **Situação dos Funcionários**, **Período de Processamento**, **Empresas** (**`Enter`**, **Confirmar**), **Eventos**, **Colunas** › **Filtrar**.
- **Cenários** (novo, salvar, **Carregar**), **Alternar**, **Detalhes**, **Expandir/Recolher**, **Grupo** (arrastar coluna), **Rodapé**, **Restaurar**, **Gráficos**, **Exportar**, **Imprimir**.
- **Robô (sugestão):** bom candidato para extrair valores por funcionário e evento de várias empresas em planilha. Testar antes.

### Relatórios de empresa
- [Relatório de Encargos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57389833): `Empresa › Relatório de Encargos` › tipo, **Referência**, ordenação, empresa › **Imprimir**.
- [Outros Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609105): `Empresa › Outros Relatórios`: Ficha Simples/Completa, Situação Funcional, Planilha, Estatística, **Controle de Emissões**, **Encargos** (por funcionário), Mapa de Livro, **Encargos com Provisão** (custo por funcionário) › **Concluir**.
- Cadastro de empresa › **Relatórios** guarda o leiaute escolhido por empresa (**Configurado por Empresa / Relatório por Empresa**); opção **Imprimir razão social completa**.

## 11. Rotinas Automáticas

[Rotinas Automáticas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=97786084) · a assistente AVA executa agendamentos em fila, em segundo plano.

- **Caminho:** `Rotinas Automáticas`. Quadros:
  - **Agendamentos:** **Novo**, **Filtro** (tipo, **Mostrar encerrados**, pesquisa, **Ver**), **Editar**, **Excluir** (confirmar), **Iniciar agora** (depois **Está concluído**);
  - **Em execução**;
  - **Atividade recente:** azul = sucesso, vermelho = erro; **Detalhes**.
- Padrão do cadastro: tipo, periodicidade, nome, abas **Configurações**, **Empresas**, **Compartilhamento** › **Gravar**. Período **Anterior** ou **Atual**. **Antecipar execução em caso de dia não útil** (desmarcada: roda no dia ou no próximo acesso).
- Saídas: **Enviar para a empresa** (com eContador vai para o site), **Enviar para outros** (vírgula separa), **Enviar para o e-mail do funcionário** (alguns tipos), **Salvar em disco** (usar pasta de rede).

| Grupo | Agendamentos e opções principais |
|---|---|
| Envio de Folha | funcionários, adiantamento, sócios/autônomos, 13º (1ª/2ª); tipo de folha, ordenação, quebra, leiaute .rtm (padrão **Folha.rtm**) |
| Envio de Recibo | funcionários, **em lote** (até 12 meses), adiantamento, sócios/autônomos, 13º |
| Integração | Integração Contábil (seção 9) |
| Relatórios | **Resumo Geral** (estagiários, totalizações, plano de saúde, processos), **Folha geral** (Listagem, Resumo ou Líquido; complementar), **Líquido Folha** (Folha ou Adiantamento), **Provisão de Férias**, **Previsão de Férias** (vencimento no mês/ano, dias antecipados, agendamentos), **Provisão de 13º** (ambas provisões: ratear, ordem, Total/Mensal/Mensal + Ajustes, médias), **Folha de Ponto** (opção Wprotocolo) |
| eSocial | **Envio de remuneração e fechamento mensal** e **(13º)**, por tipo de evento |
| Conferências | **Conferência Geral FGTS**, **DCTFWeb** e **IRRF**: apuração mensal ou 13º, período, separar matriz/filiais, rescisória detalhada conforme FGTS Digital (desde 03/2024) |
| Guias - Integra Contador | **DCTFWeb Mensal** e **DCTFWeb 13°** |

- A AVA também busca pré-admissões e movimentos do eContador de hora em hora e processa o envio ao ePessoal.
- **Robô (sugestão):** um agendamento só com **Salvar em disco** + **Iniciar agora** pode gerar arquivos sem navegar nos assistentes. Testar com o Vitor.
- ⚠️ Marcar envio por e-mail manda ao cliente/funcionário; os tipos eSocial transmitem e fecham a competência.

## 12. Configurações Opções

[Configurações Opções](https://ajuda.alterdata.com.br/display/WDP/Configuracoes+Opcoes) · menu principal do DP › **Configurações Opções** › abas › **Gravar**. ⚠️ Mudam o cálculo; o robô só deve **ler**, salvo ordem (sugestão).

| Aba | Opções relevantes |
|---|---|
| Folha | saldo de salário na transferência; folha mensal/quinzenal em mês comercial (30 dias); casas decimais; atualizar salário abaixo do mínimo; salário-família com documento vencido; eventos do adiantamento (**Deduz GPS**); **Digitação com lote** (confere soma antes); **Habilitar lançamentos faltas**; atualizar salário/CBO/forma de pagamento pela função; itens impressos na folha/recibo |
| Décimo Terceiro | 1ª parcela como base; IRRF mínimo na 2ª; descontar na 1ª os adiantamentos de férias/folha (senão só na 2ª); 31 dias para horistas; avos até o mês do processo ou até dezembro; admitidos após 17/01; tirar avo com menos de 15 dias por falta injustificada; médias pagas em férias; avo com 15 dias de afastamento; desconsiderar mês com menos de 15 dias nas médias; não repetir adiantamento nas férias |
| Rescisão | ver [seção 5](#5-rescisão-e-trct) |
| Férias | INSS por database; INSS sobre o total das férias; médias; período parcial (meio dia); férias em dobro com afastamento/benefício; provisão por período aquisitivo; dias corridos (rescisão e férias, comercial ou não); alerta de DARF; coletivas proporcionais; tributação patronal por período na provisão; baixa pela data de pagamento; férias quebradas na integração contábil |
| INSS | RAT no retorno; códigos de retenção GPS; valor inferior e negativo; MEI; GPS rural; complemento CPMF; arredondamento; cooperativa; Simples; múltiplos vínculos |
| Especiais | eventos de benefício, maternidade, militar, maternidade INSS, prorrogação, férias, RAT, licenças, feriado; afastamento em mês de 31 dias |
| Outros | senha do Supervisor para alterar nome, admissão, demissão, transferência, banco, agência, conta, salário; mensagem de GRCS após a folha; 15 dias em fevereiro; **Desconsidera 13º e Férias sobre aviso na baixa da provisão** (rubricas 502, 490, 019, 494); vigência do novo salário nos processos; provisão (salário da folha, mês da rescisão, baixa na transferência, médias de 13º por competência, dissídio); transferidos separados no resumo; contábil por categoria/causa; cartão de ponto; maternidade na patronal; contribuição sindical; mínimos DARF; PIS folha; casas do FGTS; indexador do salário mínimo; contrato de experiência; SEFIP |
| Mensagens | textos impressos em folhas e recibos de todas as empresas |
| Inform. de Cadastro | renomeia campos do cadastro |
| Proxy / Gerente Eletrônico / eSocial / Guias | rede; antecedência dos avisos; agendamento (seção 8); tributos do Fiscal (seção 7) |

**Robô:** com "Informar senha na alteração de campos" ligada, mudar esses campos abre pedido de senha; o robô não digita senha.

## 13. Aba Empresa

[Índice da aba](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297028) ([cópia](https://ajuda.alterdata.com.br/display/WDP/Empresa))

### Cadastro da empresa
[Cadastrar Empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297038) · `Empresa › Empresa` (**Novo**, **Editar**, **Excluir**, pesquisa por código/nome, **Relatórios** › **Visualizar**, **Eventos**, **Dados RAIS**, **Gravar**).

- **Geral:** Código (do PHD), Emp. Contábil, CEI/CAEPF, Arredondamento, Porte, Desoneração, Optante pelo simples, Lotação, FPAS, Cód. Terceiros, Convênio, RAT, FAP (nulo = 1), bancos, e-mails da empresa e do escritório.
- Abas: **eSocial**, **FGTS** (banco, agência, domicílio, centralização, código de recolhimento), **GRCS/CAGED**, **RAIS**, **Sindicatos** (principal; **Aplicar Sindicato aos Funcionários**; **Descontar Contribuição Sindical**), **Observações/Mensagens**, **Centralização** e **Centralização CS**, **Configurações**, **Preposto/Assinatura**, **Relatórios**.
- **Configurações › Remuneração:** VT/ticket; **Regime de Competência** (pagamento no último dia) ou **de Caixa** (5º dia útil); fevereiro nas férias; DSR e feriados; 13º e férias (seção 4); adiantamento padrão (**Aplicar aos Funcionários**); saldo de salário em mês de 31; salário-família; salário/dia pelos dias do mês ou 30; INSS de férias; múltiplos vínculos.
- **Configurações › Processos:** experiência; MP 1045; estagiários; **eContador** (**Realiza a integração eContador**, **Bimer**, Base Software); avisos; transferência entre departamentos; força maior; médias na rescisão; compensação 30%; liminar de terceiros.
- **Informações Judiciais e Administrativas:** processos e eventos vinculados.
- Excluir tira só do DP (fica no PHD). ⚠️ Mesmo assim apaga o cadastro do DP; **Aplicar aos Funcionários / Aplicar Sindicato** alteram em massa.

### Demais cadastros da empresa
- [Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297967): `Empresa › Departamento` › empresa › **Novo** › **`Enter`**. Obrigatório ao menos um. **Analítico** (aceita funcionário) / **Sintético**; tomador/obra (GPS, CNO, CAEPF, FPAS, RAT/FAP), lotação, sindicato, **Aplicar % aos Funcionários**. Editar, Excluir (**Sim**), Relatórios, Eventos.
- [Sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57403115) (também em [Funcionário › Sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57403139)): abas Dados, Informações Complementares (guia patronal no Simples, médias do 13º, causa 10, causa 21), Homolognet, Férias, Judiciais, Aviso Prévio, Convenção Coletiva; Eventos; Relatório.
- [Lotação Tributária](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299402): `Empresa › Lotação Tributária` › **Novo** › tipo, descrição, **Novo Histórico** (referência, FPAS, terceiros) › **Gravar**.
- [Informações do Contador](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299422): dados para CAGED, DIRF, RAIS, GFIP; alterar aqui altera no PHD.

## 14. Aba Funcionário

### Cadastro
[Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268167)

- **Caminho:** `Funcionário › Funcionário` › empresa › **`Enter`** › **Novo** ou selecionar.
- Abas: **Dados Cadastrais** (matrícula eSocial: manter a mesma da carga inicial), **Dados Contratuais** (admissão, vínculo, experiência, categoria GFIP/eSocial, atestado), **Demissão** (aviso: data, tipo, redução, 30 dias fixo, demissão), **Reintegração**, **Informações da Folha** (processamento, tipo de salário, adiantamento e %, salário-base — hora para horista —, minutos/dia, % VT, **Não Atualiza salário**, função, departamento, sindicato, código DARF, horário), **Complemento da Folha** (forma de pagamento, banco, estabilidade, avos perdidos), **Históricos**, **Documentos**, **Informações adicionais** (passagens, eventos fixos, BankFolha, vale refeição, escala, plano de saúde, transferências, empréstimo, processos, Valores IRRF, treinamentos).
- Botões: **Gravar**, **A concluir**, **Excluir** (digitar **CONFIRMO** e **Confirmar**), **Duplicar**, **Buscar pré-admissões eContador**.
- ⚠️ Excluir funcionário é irreversível pela tela. Vínculo de plano de saúde com rubrica já usada não pode ser excluído (para mudar, encerrar a vigência e criar outro).

### Afastamentos
[Afastamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736644)

- **Caminho:** `Funcionário › Afastamento` › empresa, funcionário, **`Enter`** › **Novo**, **Editar**, **Excluir**, **Relatórios**, **Médicos**.
- Campos: Afastamento, Motivo RAIS, Motivo eSocial, Período (data final só com retorno confirmado), **Enviar alteração para o eSocial**, **Retroagir 15 dias** (regra antiga), **Período Aquisitivo** (dias de direito, gozados, abono: lançar férias aqui **ajusta o período mas não calcula valor**), CID, atestado, **Gerou benefício INSS**, **Afastamento decorrente da mesma doença** (afastamentos desde 26/10/2026, motivos 01 ou 03, com outro nos 60 dias anteriores; tag infoMesmoMtv no S-2230).
- ⚠️ Ver envio automático na seção 8.

### Outros recursos (uma linha cada)
- [Dependentes](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94344000): `Funcionário › Dependente`; abas Geral, Complementar, Vacinas; base de salário-família e IRRF.
- [Cadastros SST](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=112356969): CAT, exames, EPI, agentes nocivos, registros ambientais.
- [Planos de Saúde](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34242836): operadora (CNPJ, ANS, nome).
- [Relatórios de Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609108): admissionais, cargos e salários, registro de empregados, cadastro completo/simples, ponto, contratos e vencimentos, salário-família (ficha, previsão, termo), afastamentos, atestado, pré-falta, cadastro para banco, tempo de serviço, intermitente etc.; **Concluir**.
- [Transferência](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294467): consultar, entre empresas, entre departamentos, cessão.
- [Reajuste Salarial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294532): processar, anular, dissídio coletivo e consulta, motivos.
- [Jornada de Trabalho](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95075179): redução em grupo (25, 50 ou 70%), vigência, horário, **Concluir**.
- [Vales](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94344239): transporte e refeição.
- [Processo Trabalhista](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=178194984): cadastro, tributos, observação da parcela.
- [IRRF por Código de Receita](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=243980737): dentro de Cadastro de Parcelas do processo trabalhista; mês, código (593656, 188951 RRA, 056152 CCP/NINTER), valor mensal e de 13º; abas Dependente, Informações Complementares, Processo, Rendimentos exclusivos.

## 15. Aba Contribuinte (sócios, autônomos, domésticos)

[Índice](https://ajuda.alterdata.com.br/display/WDP/Contribuinte). Pró-labore e autônomos passam por aqui.

- [Autônomo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068504): `Contribuinte › Autônomo`; dados, documentos, complementares (cálculo sobre tabela ou remuneração, categoria, retenção).
- [Vínculo Empresarial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068507): `Contribuinte › Vínculo Empresarial` › empresa, **Tipo Contribuinte** › **Novo**. Obrigatórios: sócio (Categoria eSocial, Departamento, Função), autônomo (Categoria eSocial, Função, Tipo de salário), doméstico (Departamento, Função, CBO). Opções: **Entra na GFIP**, **Considerar para o eSocial**, **MEI** (não calcula INSS). Com processo de folha não pode excluir. **Altera Matrícula** (opcional em todas as empresas).
- [Cálculo de Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068553): `Contribuinte › Cálculo de Folha` › datas de processamento e pagamento, **Avançar**, categoria, **Concluir**; **Imprimir** (folha ou recibo; **Imprimir**, **Visualizar**, **Compartilhar**, **Gerar documento no Wprotocolo**). Reprocessamento com as mesmas três opções da folha ⚠️.
- [Lançamento Sócio/Autônomo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068584): empresa, período, **Novo** (contribuinte, evento, valor, ISS). INSS, IRRF e FGTS saem sozinhos se configurados. Alimenta o Histórico de Salários. **Relatórios** › **Visualizar**; **Exportar**.
- [Consulta de Valores](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068557): acumulados; botões de ícone Novo/Abre/Exclui/Localizar/Visualiza/Imprime. ⚠️ Incluir, editar ou excluir aqui **não recalcula tributos**.
- [Anulação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068562): `Contribuinte › Anulação de Processos › Anulação` (empresa, **`Enter`**, **`duplo clique`**/**`Espaço`**, **Anular**) ou **Anulação em Grupo** (período, empresa ou **Seleciona Todos(as)**). ⚠️ Em grupo apaga processos de todas as marcadas.
- [Eventos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068581): sem fórmula; adicional/desconto, incidências, eSocial.
- [Histórico Salarial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068548): quantidade de mínimos ou salário.
- [Afastamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068512) (⚠️ mesmo envio automático ao eSocial; **Relatório Completo**) · [CAT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068517).
- [Consultar Carnê](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068591): empresa, referência, contribuinte, **`Enter`** calcula.
- [Tabela de Autônomos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068614): `Contribuinte › INSS Autônomo` (a tabela do exemplo é de 2021).
- [Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068595): folha, lançamentos, carnê, diverso (página índice).
- [Opções](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068623): `Contribuinte › Ferramentas › Opções`: alíquotas, mínimo do carnê, códigos de GPS, eventos do movimento, **Copiar movimentos do mês anterior** (com ou sem confirmação), processar afastados.
- [Manutenção da Base](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068626): `Ferramentas › Manutenção da Base de Dados` › tabelas › **Instalar**. ⚠️ Restaura tabelas; só com o suporte.
- [Cotas Pagas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068629): `Ferramentas › Manutenção de Cotas` (**Adicionar**, **Projeção**).
- [Importador de Movimento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068633): `Ferramentas › Importador de Movimento`; arquivo + layout (criar em **Opções › Novo**), **Processar**, **Importar**.

## 16. Integrações, app do colaborador e outras abas

### eContador / Bimer
[Integrações](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913452) · DP › **Integrações**.

- Habilitar: empresa › Editar › Configurações/Processos › quadro eContador.
- Títulos: **Configurações** (origem) › **Central eContador** › empresa, período › **Filtrar / Liberar Títulos** › **Atualizar**. Férias e rescisão geram sempre um título por funcionário.
- Status **Integrado** ou **Integração Pendente** (erro no rodapé). Depois de Integrado, anular o processo exige ajuste manual no Bimer.
- ⚠️ "Filtrar / Liberar Títulos" **envia** os títulos, apesar do nome.

### ePessoal Documentos
[Envio ao app](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=340002668) ([cópia](https://ajuda.alterdata.com.br/display/WDP/Envio+de+documentos+para+o+app+do+colaborador))

- `Integrações › Central ePessoal` (só quem contratou): **Configurar Empresas** (**Estou ciente**, **Salvar**) › **Enviar Carga Inicial** › **Atualizar** (Não Sincronizada, Aguardando envio, Enviando, Sincronizada); **Enviar Individual**.
- Envio manual pelo ícone na tela de impressão; automático por Rotinas Automáticas (**Enviar para o ePessoal**).
- **Gestor:** abas Funcionários, Documentos (status de assinatura, documentos externos em PDF, reenviar) e Configurações. Há grupos e subgrupos.
- ⚠️ Carga inicial e envios publicam documentos para os colaboradores.

### Outras abas (só índice nesta parte)
- [Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604986) (lista na seção 1; TCM/PA: PA, TCE: RR).
- [Remessa Bank](https://ajuda.alterdata.com.br/display/WDP/Bank+Folha+-+DP): dados das empresas, bancos, layout, remessa, retorno, lançamentos, relatórios. ⚠️ Remessa vai ao banco para pagamento.
- [Tabelas](https://ajuda.alterdata.com.br/display/WDP/Tabelas+1): funções, horários, feriados, vales, afastamento, forma de pagamento, INSS, FGTS, IRRF PLR, salário-família, FPAS, RAT, Atualizar Tabelas.
- [Manutenção](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605804): base de dados, relatórios, atualizador de resumos, recuperador de históricos, importadores, auditoria. ⚠️ Mexem na base.
- [Área de Treinamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=353272238) · [Página inicial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452681).

## 17. Primeiros passos (PHD)

Cadastros feitos no Alterdata Pack (PHD) antes do DP ([guia](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452696), [cópia](https://ajuda.alterdata.com.br/display/WDP/Primeiros+Passos), [passos do PHD](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733482)):

- [Instalar](https://ajuda.alterdata.com.br/display/WDP/Instalar+o+PHD) (Installer) e [Acessar](https://ajuda.alterdata.com.br/display/WDP/Acessar+o+PHD) (login, servidor, banco, **Entrar**). O robô não digita senha.
- [Realizar Cadastros](https://ajuda.alterdata.com.br/display/WDP/Realizar+Cadastros): [Sócios](https://ajuda.alterdata.com.br/display/WDP/Cadastrar+Socios) · [Indexadores](https://ajuda.alterdata.com.br/display/WDP/Cadastrar+Indexadores) (`Cadastro › Indexadores › Importar › Importar Indexadores`; salário mínimo) · [Empresas](https://ajuda.alterdata.com.br/display/WDP/Cadastrar+Empresas) (**Importar dados da Receita Federal**; sem capital social há aviso ao gravar) · [Usuários](https://ajuda.alterdata.com.br/display/WDP/Cadastrar+Usuarios) (empresas e permissões; botão direito: Habilitar, Desabilitar, Esconder, Solicitar outro login).
- [Vincular sócio](https://ajuda.alterdata.com.br/display/WDP/Vincular+Socio+a+Empresa) (`Cadastro › Empresas`): administrador, % capital, pró-labore, admissão, retenção, procurador.
- [Informações do Contador](https://ajuda.alterdata.com.br/display/WDP/Verificar+Informacoes+do+Contador) · [Tabela de IRRF](https://ajuda.alterdata.com.br/display/WDP/Verificar+Tabela+de+IRRF) (`Cadastro › IRRF`: **Valor por Dependente**, **IRRF Mín.**).

## Atalhos e teclas

As páginas desta parte **não citam teclas F nem combinações com Ctrl**. Só estas:

| Tecla / gesto | Tela | O que faz | Link |
|---|---|---|---|
| **`Enter`** | Folha Dinâmica | confirma a empresa e carrega a lista | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295516) |
| **`Enter`** | Lançamento por Funcionário (Folha e Férias) | executa a consulta | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31297748) |
| **`Enter`** | Atalho de cadastro nos cálculos de folha, adiantamento e férias | confirma a empresa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295485) |
| **`Enter`** | Múltiplos Vínculos | mostra a movimentação | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298442) |
| **`Enter`** | Férias › Agendamento (e o atalho Funcionários) | carrega a lista | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=98510582) |
| **`Enter`** | Funcionários (novo, editar, excluir) | confirma a empresa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268167) |
| **`Enter`** | Afastamentos | confirma empresa e funcionário | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736644) |
| **`Enter`** | Departamento (depois de Novo) | confirma | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297967) |
| **`Enter`** | BI Departamento Pessoal | confirma a seleção | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299693) |
| **`Enter`** | Contribuinte › Anulação | confirma a empresa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068562) |
| **`Enter`** | Consultar Carnê (contribuinte) | calcula | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068591) |
| **`Espaço`** ou **`duplo clique`** | Anulação de Processos (Folha) | marca o processo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296040) |
| **`Espaço`** ou **`duplo clique`** | Anulação de Processos (Férias) | marca o processo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57398894) |
| **`Espaço`** ou **`duplo clique`** | Anulação (Contribuinte) | marca o processo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068562) |
| **`Delete`** | PHD › vínculo do sócio, campo Indexador | apaga índice informado por engano | [link](https://ajuda.alterdata.com.br/display/WDP/Vincular+Socio+a+Empresa) |
| **`duplo clique`** | Dias Úteis VT › Alteração em Grupo | edita o campo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298416) |
| **`duplo clique`** | Relatórios de Rescisão (página de outra parte) | marca o funcionário | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120) |
| botão direito | PHD › Cadastro de Usuários, permissões | abre as opções de permissão | [link](https://ajuda.alterdata.com.br/display/WDP/Cadastrar+Usuarios) |
