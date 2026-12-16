# Alterdata Departamento Pessoal: guia da ajuda oficial, parte 3

Resumo de 230 páginas da ajuda: folha (Folha Dinâmica, lançamentos, exclusões, rubricas, relatórios), férias, 13º, rescisão
(simulação, coletiva, seguro-desemprego), guias e movimentos avulsos, eSocial, aba Contábil, obrigações anuais e cadastros.
**Não vieram neste bloco:** as telas de TRCT(Recibo), Cálculo da Folha, cálculo de férias e de 13º, FGTS Digital, DARF/DCTFWeb,
INSS/GPS, SEFIP/GRRF, Central eSocial, consignado e a tela Exportar da aba Contábil. Aparecem no máximo como item de menu.
O que está marcado como **(sugestão)** ou **(dedução)** é meu, não da ajuda.

## Índice

1. [Padrões de tela](#1-padrões-de-tela-valem-para-quase-tudo)
2. [Folha: Folha Dinâmica e consultas](#2-folha-folha-dinâmica-e-consultas)
3. [Folha: lançamentos, importação e exclusão](#3-folha-lançamentos-importação-e-exclusão)
4. [Relatórios (Folha, Férias, 13º, Rescisão)](#4-relatórios-folha-férias-13º-rescisão)
5. [Rescisão e TRCT](#5-rescisão-e-trct)
6. [Férias](#6-férias)
7. [Décimo terceiro](#7-décimo-terceiro)
8. [Reajuste salarial e dissídio](#8-reajuste-salarial-e-dissídio)
9. [Guias, movimentos avulsos e contribuintes](#9-guias-movimentos-avulsos-e-contribuintes)
10. [eSocial e processo trabalhista](#10-esocial-e-processo-trabalhista)
11. [Contabilização](#11-contabilização)
12. [Consignado e empréstimo](#12-consignado-e-empréstimo)
13. [O que sai (e entra) em arquivo](#13-o-que-sai-e-entra-em-arquivo)
14. [Rubricas, bases e tabelas](#14-rubricas-bases-e-tabelas)
15. [Obrigações anuais e NIS](#15-obrigações-anuais-e-nis)
16. [Cadastros](#16-cadastros)
17. [Vales](#17-vales)
18. [Outros estados e telas de nicho](#18-outros-estados-e-telas-de-nicho)
19. [Atalhos e teclas](#atalhos-e-teclas)

## 1. Padrões de tela (valem para quase tudo)

- **Abas do DP citadas:** Empresa, Funcionário, Contribuinte, Folha, Férias, Décimo Terceiro, Rescisão, Guias, Obrigações Acessórias, eSocial, Contábil, Tabelas. Há ainda o menu principal (Configurações Opções).
- **Cadastro comum:** `Novo` › campos › `Gravar`; `Editar` › `Gravar`; `Excluir` › confirmação (`Sim`); `Relatórios`.
- **Seleção de empresa:** em muitas telas é preciso **`Enter`** depois da empresa ou do período, senão a grade não carrega.
- **Assistentes:** `Avançar` / `Voltar` até `Concluir`. A última tela costuma pedir a operação: `Imprimir` (direto na impressora), `Visualizar` ou `Compartilhar` (e-mail ao cliente via eContador). Alguns relatórios têm `Gerar documento no Wprotocolo`.
- **Excluir rubrica** pede digitar **CONFIRMO** e clicar em `Confirmar`.
- **Erros de texto na própria ajuda** (confira na tela antes de ensinar o robô): páginas das abas Férias, 13º e Rescisão são cópias que trocam o nome do processo; [Grupo de Eventos da Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462070) manda clicar na aba Décimo Terceiro; o [Relatório de Lançamentos do 13º](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460875) manda clicar na aba Férias.
- **Robô (sugestão):** depois de selecionar a empresa mandar `{ENTER}` e esperar a grade; tratar qualquer confirmação não prevista como parada, principalmente em Exclusão, Anular, Efetivar e Recalcular.

## 2. Folha: Folha Dinâmica e consultas

Índice da aba: [Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295470) (Cálculo da Folha, Adiantamento, Folha Dinâmica, Consulta de Valores, Anulação de Processos, Eventos, Lançamento por Funcionário, Dias Úteis VT, Múltiplos Vínculos, Outros Lançamentos, Exclusão, Relatórios, Calculadora de INSS e IRRF). A lista inclui o artigo "Como realizar anulação de processos com os eventos S-1200 e S-1210 enviados" (conteúdo fora deste bloco).

### Folha Dinâmica
[Página principal](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=98521252) · **`Folha › Folha Dinâmica`**

Consulta, lança, calcula, recalcula, anula, imprime e exporta os processos de funcionários, sócios e autônomos.

- **Abrir:** selecionar a `Empresa` › **`Enter`** › filtrar (o filtro `Visualizar valores de` define o processo) › selecionar o funcionário à esquerda.
- **Na grade do funcionário:** editar evento, remover evento, `Memória de Cálculo`, escolher colunas.
- **`Novo evento`:** `Evento`, `Tipo`, `Quantidade / Valor`, `Complemento`; há um botão para alternar horas/minutos. `Gravar` e depois **`Recalcular`**: sem recalcular o evento não entra na folha.
- **`Calcular`:** calcula o processo do filtro (Folha, Adiantamento, Férias, Rescisão, 13º, Resilição).
- **`Recalcular`:** na Folha Mensal pede `Data de pagamento`, `Cálculo automático de dias úteis para repouso remunerado` ou a quantidade manual, e `Dias úteis vale-transporte`.
- **`Anular`:** apaga o processo calculado do funcionário, depois de confirmar.
- **`Relatórios`:** `Acumulados` (eventos por tipo de processo; período maior que um mês sai coluna a coluna), `Memória de Cálculo` (não sai em período personalizado), `Folha`, `Afastamento`, `Recibo`.
- **`Exportar`:** processos calculados em planilha **.xls**: diretório, nome, `Salvar`.
- **Menu `Funcionário`:** `Editar Funcionário`, `Afastamento`, `Eventos Vinculados`.
- **`Lançamentos`** (lançamento do funcionário) e **`Eventos (Rubricas)`** abrem sem sair da tela.
- **Robô:** precisa de empresa + Enter + filtro + funcionário. ⚠️ `Recalcular` sobrescreve o processo; ⚠️ `Anular` apaga; ⚠️ `Remover` apaga o evento.
- **Robô (sugestão):** `Exportar` em .xls e `Relatórios › Memória de Cálculo` são caminhos de leitura, sem gravar nada, para conferir verbas.

### Folha Dinâmica nas abas Férias, 13º e Rescisão
Mesma tela, com mais itens descritos:

| Aba | Caminho | Link |
|---|---|---|
| Férias | `Férias › Folha Dinâmica` (a trilha põe sob Consulta de Valores) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95067507) |
| 13º | `Décimo Terceiro › Consulta de Valores › Folha Dinâmica` | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63579915) |
| Rescisão | `Rescisão › Consulta de Valores › Folha Dinâmica` | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95068888) |

- `Recalcular` só funciona depois de alguma inclusão, alteração ou exclusão de evento. Pede data de pagamento e dias úteis (repouso e VT) › `Gravar`.
- A ajuda diz que, depois de mexer em eventos e recalcular, tarefas dependentes podem ser reabertas e voltar para a situação **Refazer**.
- `Funcionários`: `Editar Cadastro`, `Afastamento`, `Eventos Vinculados`, `Editar Movimento` (vai para Lançamento por Funcionário, ou por Departamento se a empresa controla transferência entre departamentos/tomadores).
- `Notas`: `INSS, Férias/13º/Rescisão e Folha` (explica o INSS quando há os dois processos no mês) e `Tabelas de Conferência` (INSS, IRRF, salário-família).
- `Exportar`: diretório, nome, `Salvar` (nestas páginas a ajuda não diz o formato).
- `Relatórios › Folha` exige um único processo marcado em `Visualizar valores de`.
- Memória de cálculo de um evento: botão `Memória de Cálculo` ao lado dele.

### Consulta de Valores
Valores de cada evento por processo (salário, adiantamento, comissões, horas extras) e acumulados.

| Aba | Link |
|---|---|
| Folha | [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295539) |
| Férias | [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95067498) |
| 13º | [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63579903) |
| Rescisão | [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95068882) |

- **Caminho:** `(aba) › Consulta de Valores › Funcionários`: empresa, funcionário, `Mês/Ano de referência`, tipo de processamento.
- `Detalhes` (topo, com o evento marcado), `Relatórios`, `Exportar` (barra superior: diretório, nome, `Salvar`).
- [Sócios - Autônomos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295542) (`Folha › Consulta de Valores › Sócios - Autônomos`): empresa, código do contribuinte, tipo de evento; tem `Novo`, `Editar`, `Excluir`, `Relatório`. Serve também para digitar meses anteriores à implantação.
- ⚠️ Pela ajuda, alterar acumulado muda também os dados da folha, GPS, RAIS etc. **Robô:** usar só para ler.

## 3. Folha: lançamentos, importação e exclusão

### Lançamento por Departamento
[Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298605) · [Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399600) · [13º](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400191) · **`(aba) › Outros Lançamentos › Lançamento por Departamento`**

Rateia eventos variáveis por departamento (tomador de serviço, obra).

- Empresa, movimento, departamento/funcionário (opcionais), `Referência` › `Novo` › `Gravar`.
- `Tipo de Movimento`: **`Automatizar`** (usa a fórmula do evento mesmo sem vínculo no funcionário) ou **`Zerar`** (o evento não calcula no mês).
- `Alternar Lançamentos de Minutos para Horas`: para horista; só em evento com Natureza = Hora/Quantidade e Unidade = Minutos.
- Rubrica de plano de saúde/odontológico (natureza tributária 9219) abre `Tipo` (Titular/Dependente), `Beneficiário`, `Plano`; sem vínculo da rubrica, não lança.
- **Aviso:** "Não está marcada no cadastro desta empresa a configuração para trabalhar com transferências entre departamentos/tomadores". Marcar em `Empresa › Empresas › Configurações › Processos › Controla Transferências entre departamentos/tomadores`.
- Também tem `Relatórios`, `Importar`, `Exportar`, `Empréstimo`.

### Importar movimento em TXT (ponto ou outro sistema)
`Lançamento por Departamento › Importar` › arquivo › `Filtro` (aba `Período`: período e tipos de processo; aba `Empresas`) › `Importar`. O arquivo precisa seguir a estrutura do arquivo de movimentos do Alterdata:

| Campo | De | Até | Observação |
|---|---|---|---|
| Sequencial | 1 | 6 | numérico |
| Código da empresa | 7 | 11 | numérico |
| Referência 1 (DDMMAA) | 12 | 17 | |
| Referência 2 (DDMMAA) | 18 | 23 | |
| Faltas (minutos) | 24 | 29 | |
| Horas trabalhadas | 30 | 35 | |
| Dias úteis | 36 | 37 | |
| Código do evento | 38 | 40 | |
| Valor do evento | 41 | 54 | numérico (14;2) |
| Código do funcionário | 55 | 60 | |
| Tipo de processo | 61 | 61 | alfanumérico |
| CNPJ/CPF da empresa | 62 | 75 | |
| PIS do funcionário | 76 | 86 | |

- `Exportar` gera o mesmo arquivo (diretório, nome, `Filtro`, `Exportar`).
- Para trazer a base inteira de outro sistema: `Configurações e Manutenção › Importar Dados de Outros Sistemas` (a página do 13º chama de `Manutenção`).
- **Robô:** ⚠️ importar grava movimentos em massa; conferir período e empresas no filtro antes.

### Lançamento em Grupo
[Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298609) · [Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399614) · [13º](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400194) · [Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462215) · `(aba) › Outros Lançamentos › Lançamento em Grupo`. Assistente por departamento, funcionários ou sindicato; `Concluir` grava para o grupo todo.

### Lançamento Sócio/Autônomo
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298631) · `Folha › Outros Lançamentos › Lançamento Sócio/Autônomo`. Sócios, autônomos e domésticos não têm salário fixo: o valor é lançado todo mês. Empresa, `Período`, contribuinte › `Novo` › evento e valor › `Gravar`.

### Faltas
[Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298634) · [Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462212) · `(Folha ou Rescisão) › Outros Lançamentos › Faltas`

- As faltas desta tela **só contam nas férias pagas em rescisão** (proporcionais, vencidas, normais). Ex. da ajuda: 9 faltas no período aquisitivo reduzem de 30 para 24 dias.
- Empresa, `Referência`, funcionário › `Mostra Calendário para marcação de Faltas` (clicar nos dias, `Confirmar`) ou `Novo` (dia, `Gravar`).
- **Falta automática:** menu principal › `Configurações Opções › aba Folha` (ou Rescisão) › grupo `Configurações de Movimento` › `Habilitar Lançamento Faltas`. Criar rubrica com `Tipo de Configuração = Faltas` (cadastro clássico). Ao lançá-la em `Lançamento por Funcionário`, responder `Sim`, marcar os dias, `Confirmar`. Esses dias só descontam do período aquisitivo de férias.

### Salário Contribuição e Múltiplos Vínculos (INSS em mais de uma fonte)
- [Salário Contribuição - Movimento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298452) · `Folha › Outros Lançamentos › ...`: exige na empresa `Configurações › Processos › Utiliza salário-de-contribuição no cálculo de INSS para Outros Lançamentos`. `Novo`: segurado, vigência, valor, tipo; repetir para cada empresa do vínculo e **recalcular a folha** (`Folha › Cálculo da Folha`). `Empresa` cadastra empresa externa.
- [Salário Contribuição - Consulta](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298455): empresa, segurado, `Filtro`, **`Enter`**; `Relatórios`; `Exportar` (diretório, `Salvar`).
- Múltiplos Vínculos ([Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399579) · [Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462190)), para vínculos em empresas fora do Alterdata: `Empresa externa`, `Categoria`, `Vigência` (no máximo um mês), `Valor Base INSS`, `Valor INSS`, `Tipo`. Botões `Empresa`, `Mês Anterior` (com `Realizar projeção até`), `Imprimir`, `Planilha`, `Colunas`.

### Dias Úteis para Vale Transporte
[Férias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399546) · [13º](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400187) · [Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462199) · `(aba) › Outros Lançamentos › Dias Úteis para Vale Transporte`. VT proporcional a férias, faltas e atrasos (afastado o período todo, zera sozinho). Empresa, tipo de processamento, períodos, situação › `Consultar`. `Aplicar Feriados` (pede `Sim`), `Alteração em Grupo` (duplo clique no campo, `Gravar`), `Relatório`, `Colunas`.

### Exclusão de movimentos
| Tela | Folha | Férias | 13º | Rescisão |
|---|---|---|---|---|
| Exclusão por Evento | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298968) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399622) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400206) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462236) |
| Exclusão em Grupo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298971) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399625) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400209) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462239) |

- `(aba) › Exclusão › Por Evento`: aba `Dados` (tipo de lançamento, período; `Data de Lançamento` ou `Período Informado`), aba `Empresas`, aba de eventos › `Excluir`.
- `(aba) › Exclusão › Em Grupo`: período, tipo, empresas › `Excluir`.
- ⚠️ Apagam movimentos de várias empresas de uma vez, e a ajuda não cita confirmação. **Robô:** não automatizar sem ordem expressa do Vitor (sugestão).

## 4. Relatórios (Folha, Férias, 13º, Rescisão)

Caminho geral: **`(aba) › Outros Relatórios › <nome>`**.

| Relatório | Folha | Férias | 13º | Rescisão |
|---|---|---|---|---|
| Folha Geral | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609609) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460596) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460853) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462247) |
| Resumo Geral | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609612) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460600) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460857) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462251) |
| Relatório Sintético | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609615) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460606) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460862) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462256) |
| Valores por Departamento | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32610125) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460609) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460867) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462260) |
| Ficha Financeira | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32610131) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460614) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460870) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462264) |
| Relatório de Lançamentos | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34242707) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460813) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460875) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462267) |
| Planilha de Lançamentos | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34242715) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460824) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460882) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462271) |

- **Folha Geral:** folha analítica com folha, férias, 13º etc., líquidos e bases de INSS, FGTS e IRRF. Escolher os `Processos` e a opção **`Listagem`** (valores por evento), **`Resumo`** (total e quantidade de funcionários por evento) ou **`Líquido`** (só o líquido dos processos marcados; marcar os processos antes) › `Avançar` (empresas) › `Avançar` (modelo) › operação › `Concluir`.
- **Resumo Geral:** totais por evento, líquido a pagar, guias GPS, DARF PIS e IR, bases SEFIP e GRRF. ⚠️ Só vem certo se o tipo de cada evento estiver configurado em `Eventos (Rubricas) › Cadastro`.
- **Relatório Sintético:** período, processos; o primeiro `Avançar` (opcional) configura colunas de proventos e descontos (`Título da Coluna`, botão de vincular evento, `Fechar`) › empresas › impressão › `Concluir`.
- **Valores por Departamento:** período, tipo de impressão, processos › empresas › layout › `Concluir`.
- **Ficha Financeira:** acumulados do ano por funcionário. `Referência`, ordem, processos, eventos, aba `Empresas` › `Visualizar`.
- **Relatório de Lançamentos:** movimentos lançados. Abas `Dados` (período, filtro, ordem, processos), `Empresas`, `Eventos` › `Visualizar`.
- **Planilha de Lançamentos:** folha em branco para anotar movimentos. `Layout 1` (códigos, faltas, minutos, dias úteis, evento, valor; informar cópias) ou `Layout 2` (nome, departamento, admissão, salário e linhas em branco; informar linhas e quebra por departamento).

### Extrato Mensal
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=288512797) · **`Folha › Relatórios da Folha e Adiantamento › Extrato Mensal`** (ou `Folha › Outros Relatórios › Extrato Mensal`)

- Junta num só documento a Folha Geral (listagem) e o Resumo Geral baseado nos totalizadores do eSocial, de Folha, Férias, 13º e Rescisão do mês.
- `Referência`, `Agrupamento` (`Movimentações`: ordem de empresa e de contribuintes; `Totalizadores`) › `Avançar` › empresas/departamentos › `Avançar` › `Concluir`.
- Sempre inclui todos os processamentos e os estagiários (não há filtro). **Não emite por funcionário.** Várias empresas, sim.
- **Robô (sugestão):** é o melhor relatório único para o fechamento do mês, a conferir contra INSS/IRRF/FGTS a recolher.

### Relatório Contábil (apoio à contabilidade)
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460579) · **`Folha › Outros Relatórios › Relatório Contábil`**

- Rodar **depois do processamento da folha**: valores pagos (salários, horas extras etc.) a partir dos acumulados.
- Tipo de relatório e quebra › campos › `Avançar` (empresas) › `Avançar` (eventos) › `Avançar` (impressão) › operação › `Concluir`.
- Com `Resumo = Tributos` habilita `Imprimir o resumo de tributos em modo analítico (INSS/IRRF)`, por tipo de configuração do evento.

## 5. Rescisão e TRCT

**O TRCT(Recibo) não é descrito neste bloco** (só aparece "Relatórios de Rescisão" como item de menu). A comparação com a rotina do robô está no fim desta seção.

### Simulação/Prévia da Rescisão
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299279) · **`Rescisão › Simulação/Prévia da Rescisão › Simulação/Prévia da Rescisão`**

- `Empresa` (departamento opcional) › `Desligamento`, `Causa`, `Aviso Prévio` etc. › `Avançar` (funcionários) › saldo e dias › remunerações › cálculos. Os valores são editáveis clicando no campo.
- Na tela final há três ícones: **relatório** dos cálculos (tipo e layout), **salvar o cenário**, e **processar a rescisão**.
- ⚠️ O ícone de processar efetiva a rescisão com tudo que foi informado. **Robô:** para simular, usar só relatório ou salvar.

### Simulações Salvas
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=195825185) · **`Rescisão › Simulação/Prévia da Rescisão › Simulações Salvas`**

- `Simular` cria uma nova (mesmo assistente).
- Consultar: empresa, departamento/funcionário, `Período` › `Filtrar` › marcar o funcionário.
- `Cancelar` (remove a simulação, com confirmação), ⚠️ **`Efetivar`** (processa a rescisão: definições › `Confirmar`), `Relatórios` (tipo e layout › `Concluir`), **`Exportar`** em **CSV ou XLS** (formato, pasta, nome, `Salvar`).
- `Avaliar recurso` › `Enviar` manda opinião à Alterdata.

### Rescisão Coletiva
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=89573116) · **`Rescisão › Outras Rescisões › Rescisão Coletiva`**

- Empresa (departamento opcional), dados › `Avançar` (funcionários) › dados de cada um (`Ind. Aviso` do eSocial; com aviso indenizado vem 4, "Aviso prévio indenizado ou não exigível") › `Avançar` (valores) › `Avançar` (cálculos) › ⚠️ `Efetivar`.

### Cálculo Resilição (redução de carga horária de professor)
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=89573119) · `Rescisão › Outras Rescisões › Cálculo Resilição`. `Data de redução`, `Pagamento` (10 dias por padrão), `Solicitada pelo` › `Próximo`: rubrica de hora/aula, valor, quantidade a reduzir, `Base para fins remuneratórios` › verbas › `Gravar`. Depois ajustar **manualmente** a quantidade de aulas.

### Seguro-Desemprego
- [Formulário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95069231) · `Rescisão › Seguro Desemprego › Formulário`: empresa, funcionário rescindido, quantidade de meses trabalhados nos últimos 36, modelo, operação.
- [Arquivo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95069234) · `Rescisão › Seguro Desemprego › Arquivo`: período das demissões, diretório › empresas › na tela `Funcionários` (só dispensa sem justa causa) **duplo clique** em quem vai no arquivo; `Ant.Salário`, `Penúlt.Salário`, `Último Salário` são editáveis › `Concluir`. O arquivo é para validar e transmitir no site do MTE (a tela só gera).

### Configurações do sindicato que mudam o TRCT
[Cadastrar Sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452838) · `Tabelas › Sindicato`

- Aba `Aviso Prévio`: **`Aviso indenizado, pagar 30 dias do aviso em um evento e o restante dos dias em outro`**: os 30 dias saem no **campo 069** do TRCT e os dias restantes no **campo 095**.
- Também: `Aviso trabalhado de 30 dias (fixo) e o restante dos dias indenizado`; `Dias diferenciados para o aviso prévio` (tabela própria); contagem do desligamento pela data de cumprimento ou de notificação; considerar o indenizado na GRRF; `Calcula aviso indenizado na rescisão por motivo de Força Maior (FM0)`.
- Aba `Informações Complementares`: aviso do art. 9º da Lei 7.238/84 (demissão na vigência do dissídio); `Calcular Férias Proporcionais para causa 10` com menos de um ano; `Controla causa 21` (com aviso indenizado, mais 1 avo em férias e 13º).

### HomologNet
`Obrigações Acessórias › HomologNet TRCT`: [Exportação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605036) gera **XML** das rescisões do período (período, caminho, empresas, `Concluir`; `Imprimir` dá relatório de conferência). Apoio: [Rubricas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605041), [Eventos/Descontos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605044), [Códigos Externos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605047).

### TRCT: a rotina do robô x a ajuda deste bloco
- A rotina de `rotinas.md` (`Rescisão › Relatórios de Rescisão › TRCT(Recibo)`, Imprimir para arquivo em "XLS Relatório Arquivo") **não tem página aqui**: nada confirma nem contradiz os passos.
- **Caminhos alternativos de leitura (sugestão, a testar):** `Rescisão › Consulta de Valores › Folha Dinâmica` (`Exportar`, `Relatórios › Memória de Cálculo`), `Rescisão › Consulta de Valores › Funcionários` (`Exportar`), `Rescisão › Outros Relatórios › Folha Geral › Líquido`.
- **Aviso em dois campos:** conforme o sindicato, o aviso indenizado aparece repartido (069 e 095). **(dedução)** Se a contabilização trouxer a soma num lançamento só, a comparação verba a verba do `conferir-rescisao.js`, que casa por valor, acusaria as duas como faltando.
- **Faltas:** as faltas de `Outros Lançamentos › Faltas` mexem nas férias da rescisão. Útil para explicar férias menores no TRCT.

## 6. Férias

O cálculo individual de férias não está neste bloco. Aqui há consultas, lançamentos, relatórios e a legislação das coletivas.

- **Consulta:** [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95067498) e [Folha Dinâmica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95067507) (seção 2).
- **Lançamentos e exclusões:** `Férias › Outros Lançamentos` e `Férias › Exclusão` (seção 3). **Relatórios:** `Férias › Outros Relatórios` (seção 4).

### Férias Coletivas: consulta da legislação
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107061607) · `Férias › Férias Coletivas ›` ícone de consulta da legislação. Pontos que a página resume (CLT, Decreto-Lei 1.535):

- Até dois períodos no ano, nenhum menor que 10 dias; comunicar o órgão do Trabalho 15 dias antes.
- Quem tem menos de 12 meses goza proporcionais e começa novo período aquisitivo.
- Pagamento (e abono) até 2 dias antes do início; abono de 1/3 pedido até 15 dias antes do fim do período aquisitivo; nas coletivas, depende de acordo coletivo.
- Dias de direito por faltas injustificadas (12/12): até 5 = 30; 6 a 14 = 24; 15 a 23 = 18; 24 a 32 = 12; acima de 32 perde. Proporcional por avo: 2,5 / 2 / 1,5 / 1 dia.
- A tabela da página tem um valor errado: em 5/12 com 6 a 14 faltas traz 19 dias; pela proporção seriam 10 **(dedução)**.

### Transferência de departamento com férias no meio
Ver [Departamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624349) (seção 16): a data permitida depende de as férias cruzarem o mês e da opção `INSS por data base`.

## 7. Décimo terceiro

O cálculo do 13º não está neste bloco.

- **Consulta:** [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63579903) e [Folha Dinâmica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63579915).
- **Lançamentos:** [por Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400191), [em Grupo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400194), [Dias Úteis VT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400187).
- **Exclusão e relatórios:** seções 3 e 4.
- **Configurações que afetam o 13º:** no sindicato, `Considera meses do ano anterior no cálculo das médias do Décimo Terceiro` e `Controla causa 21`; transferência no meio do mês leva o acumulado (o sistema considera o último departamento do mês).
- **Doméstico:** em `Conferência DAE`, a opção `Conferência 2ª parcela 13º` só aparece com referência 12.

## 8. Reajuste salarial e dissídio

### Dissídio Coletivo
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294550) · **`Funcionário › Reajuste Salarial › Dissídio Coletivo`**

Reajusta o salário no cadastro e lança as diferenças retroativas na folha.

- **`Tipo de Reajuste`:** `Função`, `Faixa Salarial`, `Faixa do CBO`; opções `Reajustar os pisos salariais das funções`, `Gerar movimentos desmembrados pelos meses apurados`, `Processar funcionários demitidos` (para Rescisão Complementar).
- **Por sindicato (`Novo`):** `Piso`, `Calcular somente horistas, semanalistas e quinzenalistas` (a ajuda descreve como mensal, semanal e quinzenal), `Percentual do Dissídio` (ou `Novo salário hora/aula`), `Data Dissídio`, `Data Assinatura` (eSocial), `Data Vigência`, `Motivo`, `Tipo`.
- **Parâmetros:** `Aplicar o percentual proporcionalmente à data de admissão` (avos desde a admissão, ou `De acordo com tabela do sindicato`; `Considerar mês da admissão somente se tiver 15 ou mais dias`); `Deduzir as antecipações de dissídio na data base` (desmarcada: `Calcular sobre salário atual` ou `sobre último dissídio`); `Aplicar o percentual sobre salário atual para funcionários sem antecipações`; `Considerar funcionários admitidos após a data do dissídio`; `Atualizar salário de funcionários com salário inferior ao piso` (piso do sindicato ou da função); `Arredondar` (para cima); `Realizar o reajuste dos ativos sem calcular as diferenças` (libera `Calcular diferenças de férias`); `Reajustar valor fixo informado no cadastro` (variável VLEF).
- **Diferenças:** `Calcular as diferenças até`, `Parcela sequencial mês a mês`, `Número de parcelas`, `Mês/Ano de início`, `Efetuar o lançamento no processo de` (`Folha`, `Folha Complementar`, `Todos` = primeiro processo do mês). Os movimentos caem em `Processos › Movimentos › Lançamentos › Individual`.
- **eSocial:** `Tipo de Processo`, `Número do Processo`, `Tramitou pela Justiça do Trabalho` (não leva S-1200/S-2299; informar à mão no S-2500).
- Fim: `Gravar` › `Concluir`.
- ⚠️ Muda salários de muita gente e gera movimentos. Há a rotina "Anulação de Reajuste Salarial" (conteúdo fora deste bloco).

### Telas ligadas
- [Consulta/Lançamento de Dissídio](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294555) · `Funcionário › Reajuste Salarial › ...`: empresa, filtro, período, **`Enter`**; `Novo` (`Encerrar/Concluir`), `Editar`, `Excluir`, `Relatórios` (layout, `Confirmar`), `Configurações` (`Alterar para` = nova data de pagamento, `Gravar`), `Detalhes`.
- [Motivo de Reajuste Salarial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294558): cadastro simples.
- [Salários do funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624318) · `Funcionário › Funcionário ›` selecionar › `Salários › Novo`: `Alteração` (data), `Reajuste (%)` (mostra `Novo Salário`), `Código` (motivo).
- [Reajustar por função](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63575625) · `Tabelas › Funções › Reajustar`: período, tipo, funções › `Concluir`. ⚠️ Altera o salário-base das funções marcadas.

## 9. Guias, movimentos avulsos e contribuintes

[Índice da aba Guias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299306): GRCSU, DARF (PIS e IR), SEFIP/GRRF, INSS/GPS, Complemento GFIP/GPS, Movimentos Avulsos, Valor de Cooperativas, Produção Rural, Resíduo DARF, Resíduo GPS, Receita Desoneração, Faturamento x INSS x Simples Nacional. **FGTS Digital e DCTFWeb não aparecem neste bloco.** Várias destas telas também têm página sob a aba `Obrigações Acessórias`.

### Pagamentos Avulsos (avulsos não portuários)
[Guias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604464) · [Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464496) · `(aba) › Movimentos Avulsos › Pagamentos Avulsos`
- `Novo`: intermediador, referência, data de pagamento, remuneração e bases › `Gravar`. Cadastro em `Intermediadores` ([link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604479), [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464505)).
- ⚠️ eSocial: gera o **S-1270** em `Central eSocial › Não Agendados › Remunerações e pagamentos`. `Enviar` apura todos os pagamentos da referência; XML e retorno em `Andamento dos envios`.

### Retenção x Serviços Contratados (11% de INSS)
[Guias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604467) · [Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464518) · `(aba) › Movimentos Avulsos › Retenção x Serviços Contratados`
- Cessão de mão de obra/empreitada: a contratante retém e recolhe em nome da contratada. `Novo`: empresa contratada, referência, número do documento, valor base, percentual (vem 11, editável) › `Gravar`.
- Empresas contratadas: botão `Empresas` ([link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604505), [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464534)).

### Cooperativas, produção rural, Super Simples
- Valor de Cooperativas, Empresas Contratadas: [Guias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464430) · [Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464462).
- [Produtores/Adquirentes](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604573) · `Guias › Produção Rural`: nome, forma de tributação da contribuição previdenciária, CNPJ/CPF.
- [Lançamento (Super Simples)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604968) · `Guias › Faturamento x INSS x Simples Nacional › Lançamento`: faturamento dos anexos 4 e 5 e total, para o fator do INSS em departamentos com atividades concomitantes (Anexo I a V). Vem do Fiscal Alterdata na impressão da GPS; sem o Fiscal, digitar. `Visualizar` dá o relatório.

### Aba Contribuinte (antigo Alterdata INSS: sócios, autônomos, domésticos)
[Índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068071): cadastro, vínculo à empresa, afastamento, CAT, histórico salarial, cálculo da folha de contribuintes, consultas, anulação, rubricas, movimentos, carnê, tabela de autônomos, relatórios, opções, cotas pagas, importação.
- [Dependentes do autônomo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107069187): `Contribuinte › Autônomo › Editar › Dados Complementares ›` ícone ao lado de `N° Dependentes`. Obrigatórios: Nome, Tipo de Dependente (eSocial), Nascimento.
- [Folha e recibo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068599): `Contribuinte › Relatórios da Folha` (só contribuintes calculados).
- [Relatório de Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068602): `Contribuinte › Outros Relatórios › Relatório de Lançamentos`.
- [Imprimir Carnê](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068605) (**GRCI ou GPS**): `Contribuinte › Outros Relatórios › Imprimir Carnê`; empresa ou `Imprime Carnê de Autônomo sem vínculo com as empresas` (informar matrículas) › `Concluir`.
- [Outros Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068610): `Conferência Modelo 1` (totais por tipo), `Conferência Modelo 2` (base, alíquota, valor), `Conferência INSS`, `Conferência IRRF`, `Faixas`, `Etiquetas`.

## 10. eSocial e processo trabalhista

### Certificado e eventos iniciais
- [Configurar Certificado](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95957179) · **`eSocial › Eventos Iniciais`**: fase (`Primeira fase - Evento iniciais e tabelas` ou `Segunda fase - cadastro de trabalhadores`) › `Avançar` › empresa (**gerar pela matriz**; `Exclusão rápida` tira empresas da seleção) › `Configurar` › `Selecionar certificado configurado no windows` ou `arquivo do certificado em disco` (`Certificado`, `PIN/Senha`) › `Importar` › `Concluir`.
- [Versão em Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606367): `Obrigações Acessórias › Eventos Iniciais`; tipo `A1` ou `A3/Token` (token plugado a cada envio); opção `Selecionar um certificado instalado na máquina`.
- **Robô:** PIN/senha é com o Vitor; o robô não digita.

### Onde o DP gera ou agenda eventos (⚠️ vai ao governo)
| Ação | Efeito no eSocial | Link |
|---|---|---|
| Afastamento com `Enviar Alteração para o eSocial` marcado | vai para `Agendados` e **envia sozinho na data limite**; desmarcado fica em `Não agendados` | [Afastamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624307) |
| Afastamento com `Retroagir 15 dias` (benefício ou S.A.T.) | evento S-2230 | idem |
| `Informar Tributos` › `Gravar` | gera o S-2501 | [Informar Tributos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=178195008) |
| Pagamentos Avulsos | S-1270 | seção 9 |
| Rubrica com `Enviar para o eSocial` (aba `Configuração`) | a rubrica vai ao eSocial | seção 14 |
| Dissídio com `Tramitou pela Justiça do Trabalho` | não leva S-1200/S-2299 (S-2500 manual) | seção 8 |
| `Descrição do Setor` no departamento | necessária ao S-2240 | [Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452842) |

### Processo trabalhista (S-2501)
- [Informar Tributos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=178195008) · **`Funcionário › Processo Trabalhista › Informar Tributos`**: empresa › **`Enter`** › no segundo quadro `Editar` ao lado do trabalhador › `Novo`: `Mês do pagamento da Parcela`, `Data de Moléstia`, bases de CP e IRRF (mensal e 13º), `CP por Código de Receita`, `IRRF por Código de Receita` (`Mês de referência`, `Código de Receita`, valor mensal e de 13º) › ⚠️ `Gravar`. O processo precisa estar em `Cadastro de Processos Trabalhistas`.
- [Observação da parcela](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=179987579): no primeiro quadro, `Observações` ao lado da parcela: `Mês do pagamento da Parcela` e `Observação` › `Gravar`.

### Simples Doméstico
- [Rubricas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604359) · `eSocial › Simples Doméstico › Rubricas`: código, nome; `Adicionar` vincula evento.
- [Integração](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604362) · `eSocial › Simples Doméstico › Integração`: `Dados do Empregador`, `Dados do Funcionário` (só quem ainda não está no site), **`Guia DAE`** (referência, diretório), `Reemitir Guia DAE`, `Conferência DAE` (relatórios). As quatro primeiras pedem **login no site do eSocial** (feito pelo Vitor).

## 11. Contabilização

[Índice da aba Contábil](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605794): `Exportar`, `Desmarcar Exportação`, `Relatório Contábil`, `Configurações Padrão (Exportação Contábil)`, `Configurações por Empresa/Departamento`, `Configurações Integração com Outros Sistemas`, `Rateio por Centro de Custo`. Desses, só a configuração do lote está detalhada aqui.

### Configurações do Lote
[Página](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606662) · **`Contábil › Exportar`**. A tela só habilita com `Gerar lote no sistema Contábil Alterdata` marcado.

| Campo | O que faz |
|---|---|
| `Aglutinar Lançamentos` | contabiliza eventos/não eventos pelo **total** |
| `Forma de Aglutinação` | por dia ou por mês do movimento |
| `Histórico Aglutinado` | histórico padrão usado |
| `Data do Lançamento` | a ajuda repete o texto de dia/mês do movimento |
| `Gerar Lote Único` | matriz e filiais num lote só, na empresa de destino (a do campo `Emp. Contábil` das filiais) |
| `Liberar Lote` | libera os lotes automaticamente no Contábil |
| `Descrição` | nome do lote no Contábil |

- Fim: `Concluir`.
- ⚠️ Grava no Contábil. Existe `Desmarcar Exportação` para refazer (passos fora deste bloco).
- **Robô (dedução):** com `Aglutinar Lançamentos`, a conta a pagar fica sem o nome do funcionário linha a linha, e o filtro por nome na Consulta de Movimentos não acha.

### Amarrações no cadastro
- [Empresa › Geral](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452840): **`Emp. Contábil`** = código da empresa no Alterdata Contábil, usado no arquivo de importação.
- [Departamento › Dados](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452842): `Centro de Custo` e `Classificação`.
- Relatório de conferência: `Folha › Outros Relatórios › Relatório Contábil` (seção 4).

## 12. Consignado e empréstimo

- **Consignado:** nenhuma página deste bloco trata dele.
- **Empréstimo:** existe o botão `Empréstimo` em `(Folha, Férias ou 13º) › Outros Lançamentos › Lançamento por Departamento`: empresa, movimento, funcionário, `Referência` › `Empréstimo` › dados › `Gravar` ([Folha](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298605)). A ajuda não lista os campos.

## 13. O que sai (e entra) em arquivo

| O quê | Caminho | Formato | Link |
|---|---|---|---|
| Processos calculados | `Folha › Folha Dinâmica › Exportar` | .xls | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=98521252) |
| Simulações de rescisão | `Rescisão › Simulação/Prévia › Simulações Salvas › Exportar` | CSV ou XLS | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=195825185) |
| Eventos do funcionário | `(aba) › Consulta de Valores › Funcionários › Exportar` | não informado | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295539) |
| Movimentos (TXT próprio), ida e volta | `(aba) › Outros Lançamentos › Lançamento por Departamento › Importar/Exportar` | TXT posicional | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298605) |
| Salário de contribuição | `Folha › Outros Lançamentos › Salário Contribuição - Consulta › Exportar` | não informado | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298455) |
| Múltiplos vínculos | `... › Múltiplos Vínculos › Planilha` | planilha | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462190) |
| Rubricas não usadas | `Folha › Eventos (Rubricas) › Cadastro › Eventos não utilizados › Relatório` | planilha | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296139) |
| Rubricas, ida e volta | `... › Cadastro › Exportar/Importar` | arquivo próprio | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296139) |
| Cadastro de funcionários | `Funcionário › Funcionário › Relatórios › Planilha` | planilha | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96622831) |
| Planilha para cadastrar funcionário | `Funcionário › Outros Relatórios › Planilha de Funcionários` (layout `Planilha.rtm`) | preenche e importa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395873) |
| Seguro-desemprego | `Rescisão › Seguro Desemprego › Arquivo` | arquivo MTE | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95069234) |
| HomologNet | `Obrigações Acessórias › HomologNet TRCT › Exportação` | XML | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605036) |
| Guia DAE (doméstico) | `eSocial › Simples Doméstico › Integração` | guia no diretório | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604362) |
| RAIS, DIRF, NIS | `Obrigações Acessórias` | arquivo em disco | seção 15 |
| Vale-transporte / ticket | `Funcionário › Vale Transporte › Pedido › Geração do Arquivo` | layout configurável | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=136285526) |

- **Robô (sugestão):** a rota já provada no TRCT (Visualizar › imprimir para arquivo, "XLS Relatório Arquivo") deve ser testada em Folha Geral, Resumo Geral e Extrato Mensal; a ajuda deste bloco não descreve os formatos da pré-visualização.

## 14. Rubricas, bases e tabelas

As abas Folha, Férias, 13º e Rescisão têm o mesmo menu `Eventos (Rubricas)`. Os eventos padrão vêm configurados na instalação, e a Alterdata não se responsabiliza por cadastro novo ou alteração.

| Tela | Folha | Férias | 13º | Rescisão |
|---|---|---|---|---|
| Cadastro | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296139) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57398919) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400098) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=89574965) |
| Grupo de Eventos | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296142) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399324) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400118) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462070) |
| Base de Cálculo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296145) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399330) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400122) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462076) |
| Referências da base | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296530) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399335) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400126) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462081) |
| Base por Empresa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296148) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399347) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400134) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462087) |
| Referências por empresa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31297643) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399384) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400137) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462091) |
| Tabela por Faixa | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296151) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399400) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400142) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462101) |
| Referências da tabela | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31297675) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57399408) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400147) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462109) |

### Cadastro de eventos: botões
- `Novo › Cadastrar e configurar evento novo › Avançar` › abas › `Concluir`. Aba `Configuração`: `Enviar para o eSocial`, `Tipo de Configuração`.
- `Excluir`: digitar **CONFIRMO** › `Confirmar`. ⚠️
- `Duplicar`: evento, código novo.
- **`Simulador`** (não processa): `Empresa`, `Funcionário`, `Processo`, `Período`, `Dias úteis`, `Ocultar eventos com valor zerado` (a ajuda diz que é o que dá acesso à memória de cálculo das rubricas que não calcularam) › `Simular`. **Robô (sugestão):** bom para descobrir por que uma verba não saiu.
- `Voltar Fórmula` › evento › `Voltar` › `Sim`. ⚠️ Descarta a fórmula alterada.
- `Exportar/Importar`: exportar (`Novo`, evento, `Ok`, botão exportar, diretório) ou importar (`Abrir`).
- Só descritos na aba Folha: **`Incidências eSocial`** (abas `Incidência IRRF` e `Incidência FGTS`; `Marcar` + `Corrigir em bloco` ⚠️, `Corrigir`, `Ignorar`, `Filtro`, `Atualizar`) e **`Eventos não utilizados`** (data, `Filtrar`, `Relatório`).

### Grupos, bases e tabelas
- **Grupo de Eventos:** variável usada em fórmula. Abas `Dados do cadastro` e `Eventos contidos neste grupo`; opções `Projetar valor integral dos eventos` (projeta 30 dias) e `Considerar valores dos eventos de diferença salarial`.
- **Base de cálculo** (ex.: piso sindical para mensalidade): descrição; o valor entra em `Referências` por vigência (filtro `Filtrar pelo valor na vigência` + **`Enter`**).
- **Tabela por faixa:** `Referências` com vigência, faixas `De / Até` e percentual ou valor (filtro `Filtrar pela tabela na vigência` + **`Enter`**).
- [Tipos de Eventos do sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29298260) e [versão de Primeiros Passos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57403130): `Tabelas (ou Empresa) › Sindicato › Variáveis`.
- [Cadastrar Evento (primeiros passos)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=86674225): pela aba `Rescisão`.

## 15. Obrigações anuais e NIS

### DIRF
[Gerar DIRF](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605417) · **`Obrigações Acessórias › DIRF › Geração`**
- Antes: apurar planos de saúde, se houver.
- `Relatório` ou `Arquivo`; `Ano-Base`; `Forma de Apuração` (antes de 2023: `Competência` ou `Pagamento`; de 2023 em diante usa a data de pagamento do Cálculo da Folha).
- `Declaração Retificadora` (recibo anterior), `Apurar Retenções em Nota de Serviço Tomador` (PIS, COFINS, CSLL, IRRF do ISS Tomador; por pagamento ou emissão), plano de saúde (`Mensal (eSocial)` ou `DIRF`), beneficiários, `Gerar informações complementares`, `Gerar documento no Protocolo`, caminho do arquivo.
- Relatório `Resumido` ou `Completo` (`Conferência Detalhada`) › empresas › `Concluir`.

### Plano de saúde
- [Plano de Saúde (DIRF)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605420) · `Obrigações Acessórias › DIRF › Plano de Saúde`: empresa, ano, **`Enter`**; `Vínculo Beneficiário`, `Relatórios`, `Ajustar` (`Ratear Valores Descontados` ou `Atualizar Valores`, escolhendo `Ignorar minhas alterações` ⚠️ ou `Proteger minhas alterações manuais` › `Executar` › `Gravar`).
- [Operadoras e planos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605437): `Cadastro de Operadora`; vincular os eventos de funcionários e sócios (titular/dependente; mensalidade/participativo); `Duplicar`.
- [Planos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63577558): vigência, faixa etária, valor; `Importar Faixas`.

### Informe de Rendimentos
- [Configurações](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605714) · `Obrigações Acessórias › Informe de Rendimentos › Configurações`: abas Funcionários, Sócios, Autônomos (Quadro 4 indenização/FGTS da rescisão; Quadro 5 outros e mínimo do DARF; `Considera Valores de Adiantamento`; Quadro 7 com texto e eventos entre colchetes) › `Gravar`.
- [Gerar](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605694): `Com Anexo`, `Sem Anexo`, `Somente o anexo` (acumulados mês a mês); `Gerar Rendimentos do Exterior`; `Por data Pagamento` ou `Por Referência`; natureza do trabalho, responsável, assinatura › empresas › `Concluir (Gerar)`.

### RAIS
- [Ano Base](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605388) · `Obrigações Acessórias › RAIS › Ano Base`: `Relatório para Conferência` ou `Arquivo para validador da RAIS`; tela `Declaração` para retificação; pode perguntar se instala o validador.
- [Genérico](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605391): anos de 1976 até o anterior ao ano-base; pede `Configuração de Eventos` na primeira vez.

### NIS
- [Geração](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605776) · `Obrigações Acessórias › NIS › Geração`: período; `Relatório` ou `Disco` (remessa `Original`/`Retificadora`; responsável: empresa, bureau ou matriz) › empresas › `Concluir`. O arquivo vai à CAIXA.
- [Importação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605784): empresa, arquivo de retorno (mesmo CNPJ), `Validar`.

## 16. Cadastros

### Empresa
[Cadastrar Empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452840) · `Empresa › Empresa › Novo`. A empresa nasce no PHD.
- `Geral`: `Código`, `Emp. Contábil`, `CEI/CAEPF`, `Arredondamento`, `Desoneração`, `Optante pelo simples` (não calcula INSS empresa e terceiros), `FPAS`, `Cód. Terceiros`, `Convênio (%)`, `Código RAT`, `RAT %`, `FAP` (se nulo, 1), e-mails.
- Outras abas: `eSocial`, `FGTS` (banco, agência, domicílio, centralização, código de recolhimento), `GRCS/CAGED`, `RAIS`, `Sindicatos` (`Sindicato Principal`, `Aplicar Sindicato aos Funcionários`), `Observações/Mensagens`, `Centralização` e `Centralização CS`, `Configurações`, `Relatórios` (layouts padronizados).
- SST da empresa (menu `Responsável`): [Monitoração Biológica](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297433), [responsável](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297469), [Registros Ambientais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297437), [responsável](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297539), [vínculo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297572).

### Departamento, banco, sindicato, função
- [Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452842) · `Empresa › Departamento`: obrigatório ter um para gravar funcionário. `Tipo` analítico/sintético, `CNO`, `CAEPF`, `Código Rec. GPS` (tomador), `Lotação Tributária`, `FPAS`, `Terceiro`, `FAP`, `RAT (%)`, `GPS/SEFIP não simples`, `Sindicato`, e-mails.
- [Banco](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607098) · `Tabelas › Banco`: usar o número real do banco.
- [Sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452838): ver também seção 5.
- [Função](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63575610) · `Tabelas › Funções`: `CBO`, `Nome`, `Dias férias`, `Função Inativa`. Na função há [Eventos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606979), [Riscos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606982), [Exames](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606985), [Cursos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606988), [Grupo/Kit](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606991).
- [Horários padrões](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606932) · `Tabelas › Horários › Padrões`.
- [Índice de Tabelas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605801): inclui INSS, FGTS, IRRF PLR, Salário Família, FPAS, RAT, `Atualizar Tabelas` (conteúdo fora deste bloco).

### Funcionário
Base: **`Funcionário › Funcionário`** › empresa › **`Enter`** › selecionar › botão.

| Botão | Pontos principais | Link |
|---|---|---|
| `Dependentes` | abas Geral, Complementar, Vacinas, Observações; afeta salário-família e IRRF | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624286), [primeiros passos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94344023) |
| `Afastamentos` | código, motivo RAIS e eSocial (37 = suspensão de contrato), período, `Avos perdidos`, CID, médico; término informado em maternidade; ⚠️ envio ao eSocial | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624307), [médicos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624565) |
| `CAT` | acidente, local, detalhamento, atestado | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94371739) |
| `Salários` | histórico e reajuste individual | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624318) |
| `Departamentos` | transferência: origem, destino, data (regras abaixo) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624349) |
| `Funções` | nova função, cargo, data | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624406) |
| `Eventos` | vincula rubrica com `Valor/Quantidade` próprio | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736662) |
| `Bloqueio` | supervisor trava campos (`Desabilitar`/`Habilitar`) | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624442) |
| `Relatórios` | Cargos e Salários, Cadastro Completo/Simples, `Planilha`, contratos, Salário Família, Livro de Registro, Vencimento de Contrato etc. | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96622831) |

**Regras de transferência de departamento:**
- Folha: com controle de tomadores, só no dia 1; sem ele, pode mudar todo o acumulado.
- 13º: leva o acumulado, no dia 1 ou no meio do mês.
- Férias no mesmo mês: no dia 1, leva o acumulado das férias; no meio do mês, só na data igual ao 1º dia das férias (leva) ou posterior ao último (não leva).
- Férias em dois meses: no mês de início, no dia 1 ou na data do 1º dia das férias (leva o acumulado); no mês final o acumulado não vai (com `INSS por data base` marcada, no meio do mês só com data posterior ao fim das férias).

### Relatórios de funcionário e SST
- [Cargos e Salários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395802) · `Funcionário › Cargos e Salários`: referência, tipo de pagamento, empresa.
- [Índice de Outros Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395844) (`Funcionário › Outros Relatórios`): [Livro de Registro](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395862), [Salário Família](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397276), [Termo de Responsabilidade](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395881), [Declaração de Dependentes](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397293), [Afastamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397316), [Previsão de Atestado](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397323), [Pré-Faltas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397326), [Compensação de Horas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397343), [Aniversariantes](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397354), [Requerimento de Benefícios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397361).
- [Carteira de Trabalho](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395836): etiquetas e recibo.
- [Médicos e Dentistas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=117640576) · `Funcionário › SST › Exames Médicos › Médicos`.
- [Transferências: seleção de empresas e cenários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294498) · `Funcionário › Transferência › Consultar Transferências › Empresas`.

## 17. Vales

- **Vale-transporte** ([índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369915)); ordem: distribuidora › tarifa › trajeto. [Distribuidoras](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369938), [Tarifas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369933) (vigência e valor, `Duplicar`), [Trajetos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369922) (ao gravar a ida oferece a volta: `Sim`; `Movimentos` copia o último período). Mesmos cadastros em `Tabelas`: [Distribuidoras](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294945), [Tarifas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294942), [Trajetos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294939).
- [Relatórios de VT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369966): Pedido de Concessão, Resumo de Tarifas, Relação de Distribuição, Relação Simples, Não-beneficiários (a ajuda cita o desconto de 6% do salário-base).
- [Layout do pedido de VT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369960) e [geração do arquivo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=136285526) (`Ticket` ou `Vale-Transporte`; layout, referência, faltas, dias úteis, data de entrega › empresas › distribuidoras › `Concluir`).
- **Vale refeição/alimentação:** [índice](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369945), [cadastro](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369950) (`Número Contrato`, `Código do Item`), [layout do pedido](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369953).

## 18. Outros estados e telas de nicho

- Geração TCM/PA (PA), `Obrigações Acessórias › Geração TCM/PA`: [Unidades Gestoras](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606012), [Tipos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606037), [Orçamentárias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606015), [Cargos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606021), [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606025), [Municípios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606029), [Tipos de Cargos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606042).
- TCE RR (RR): só citado como item de menu.
- `Arquivo JAÉ` (concessionária de VT; dedução: Rio de Janeiro): opção na [geração do arquivo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=136285526).
- [Remessa Bank](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275742874): pagamento da folha por remessa/retorno bancário. Menu: Dados das Empresas, Bancos, Layout de Registros, Montagem de Arquivos, Cadastro de Serviços, Processamento, Geração do Remessa, Leitura do Retorno, Lançamentos, Relatórios (detalhes fora deste bloco). **Robô:** ⚠️ pagamento é com o Vitor.
- [Capa do manual do DP](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=107068607): sem conteúdo operacional.

## Atalhos e teclas

As páginas deste bloco **não trazem nenhuma tecla de função nem combinação com Ctrl/Alt**. Só aparecem a tecla Enter, o duplo clique e a digitação de CONFIRMO.

| Tecla / gesto | Tela | O que faz | Link |
|---|---|---|---|
| **`Enter`** | Folha Dinâmica, depois da empresa | carrega a empresa antes de filtrar | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=98521252) |
| **`Enter`** | Funcionário (Dependentes, Afastamentos, CAT, Salários, Departamentos, Funções, Eventos, Médicos), depois da empresa | lista os funcionários | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624318) |
| **`Enter`** | Consulta/Lançamento de Dissídio, depois do período | faz a consulta | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294555) |
| **`Enter`** | Informar Tributos e Observações, depois da empresa | carrega os quadros | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=178195008) |
| **`Enter`** | Referências de base e de tabela, no filtro de vigência | aplica o filtro | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296530) |
| **`Enter`** | Salário Contribuição - Consulta | consulta | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31298455) |
| **`Enter`** | Múltiplos Vínculos, depois da `Referência` | mostra as movimentações | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462190) |
| **`Enter`** | Faturamento x INSS x Simples › Lançamento | consulta o período | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604968) |
| **`Enter`** | DIRF › Plano de Saúde e Operadoras, depois do ano base | consulta | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605420) |
| **`Enter`** | Departamento › Novo | passo citado logo após `Novo` | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452842) |
| **`Enter`** | Relatórios de VT › cenário novo, depois da descrição | confirma o cenário | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=94369966) |
| Duplo clique | Dias Úteis VT › Alteração em Grupo | edita o campo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462199) |
| Duplo clique | Seguro Desemprego › Arquivo, tela Funcionários | leva o funcionário ao arquivo | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95069234) |
| Duplo clique | Cadastro de Operadora › Planos | abre a operadora | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=63577558) |
| Digitar `CONFIRMO` | Eventos (Rubricas) › Excluir | ⚠️ confirma a exclusão da rubrica | [link](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31296139) |
