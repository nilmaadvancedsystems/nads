# Alterdata Departamento Pessoal (DP): guia da ajuda oficial, parte 2

Resumo de 193 páginas da ajuda: rescisão/TRCT, 13º, contabilização (DP para o Contábil), eSocial e DCTFWeb,
guias, obrigações e arquivos, Bank Folha, Configurações, Tabelas, Manutenção e parte dos cadastros.
Neste bloco **não vieram** as páginas de cálculo da folha mensal, de cálculo de férias nem do Crédito do Trabalhador
(consignado); daí há só o que aparece de passagem. Consulte antes de ensinar o robô e confirme na tela.
Nos blocos "**Robô:**", o que começa com "sugestão" é dedução, não está na ajuda. ⚠️ = irreversível, transmite ao governo,
envia a terceiros ou sobrescreve/apaga dados.

## Índice

1. [Padrões de tela e perigos](#1-padrões-de-tela-e-perigos)
2. [Rescisão e TRCT](#2-rescisão-e-trct)
3. [13º salário](#3-13º-salário)
4. [Folha e férias (o que há neste bloco)](#4-folha-e-férias-o-que-há-neste-bloco)
5. [Contabilização: DP para o Contábil](#5-contabilização-dp-para-o-contábil)
6. [Consignado e empréstimo](#6-consignado-e-empréstimo)
7. [eSocial e DCTFWeb](#7-esocial-e-dctfweb)
8. [Guias](#8-guias)
9. [Obrigações acessórias](#9-obrigações-acessórias)
10. [Bank Folha (remessa bancária)](#10-bank-folha-remessa-bancária)
11. [Arquivos que entram e saem](#11-arquivos-que-entram-e-saem)
12. [Configurações Opções](#12-configurações-opções)
13. [Tabelas](#13-tabelas)
14. [Manutenção](#14-manutenção)
15. [Funcionários, cadastros, SST e primeiros passos](#15-funcionários-cadastros-sst-e-primeiros-passos)
16. [Atalhos e teclas](#atalhos-e-teclas)

---

## 1. Padrões de tela e perigos

- **Cadastros e lançamentos:** `Novo` › preencher › `Gravar`; `Editar` › `Gravar`; `Excluir` › `Sim`. Muitas listas têm campo de pesquisa e `Relatórios`.
- **Relatórios em assistente:** parâmetros › `Avançar` (ou `Próximo`; `Voltar` retorna) › empresas › modelo/layout › operação › `Concluir`.
- **Operação final:** imprimir, visualizar ou `Compartilhar`. ⚠️ `Compartilhar` manda o relatório ao cliente (e-mail / eContador). O robô não deve escolher isso sem pedido.
- **Lançamento repetido:** se o sistema achar movimento igual, pergunta se deve sobrepor. ⚠️ Responder sim sobrescreve.
- **Ícones citados:** novo, lápis/editar, lixeira/excluir, lupa/localizar, visualizar, impressora, diretório.
- **Menu principal do DP:** botão próprio (ícone) que leva a `Configurações Opções`.

⚠️ Ações que o robô **não** deve disparar por conta própria:

| Ação | Efeito |
|---|---|
| `Enviar`, `Enviar Fechamento`, `Enviar selecionados`, `Gerar` (eSocial) | transmite ao governo |
| `Transmitir DCTF` junto do S-1299 | transmite a DCTFWeb |
| `Excluir` evento no eSocial | apaga declaração já aceita |
| `S-1000/S-1005 - Encerrar atividades` | a ajuda diz que é definitivo |
| Opção `Enviar alteração para o eSocial` (aviso prévio, transferência, horário complementar) | agenda envio automático |
| `Anulação de Processos` | desfaz o processamento **e as guias** já calculadas e impressas |
| Cálculo/reprocesso de rescisão ou 13º + `Gravar` | grava processo |
| `Exclusão por Evento` / `Exclusão em Grupo` | apaga movimentos em massa |
| `Desmarcar Exportação` e exportar de novo | risco de duplicar lançamento no Contábil |
| `Atualizar Tabelas`, `Manutenção da Base de Dados`, `Atualizador de Resumos`, `Importar Dados de Outros Sistemas` | alteram a base |

---

## 2. Rescisão e TRCT

### 2.1 Cálculo da rescisão
[Cálculo Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299268)
- **Caminho:** `Rescisão › Cálculo Rescisão`. Usa o configurado em `menu principal › Configurações Opções › aba Rescisão`.
- **Campos:** `Empresa`, `Funcionário`, botão `Convenções do Sindicato`, opções do cálculo, `Rescisão será homologada através do Homolognet`.
- **Fluxo:** `Próximo` (parâmetros) › `Próximo` (tela `Rescisão Processada`) › ⚠️ `Gravar` (mostra se concluiu) › `Imprimir` gera o TRCT na hora.
- **Complementar:** opção `Processo de Rescisão Complementar` (não precisa anular a original), com um motivo:
  - valores referentes a **dissídio**;
  - **Ajuste na rescisão original** (não pago ou pago indevidamente): exige retificar o S-2299 (habilita `Retificação do evento S-2299 - Desligamento`);
  - **Outros tipos de rescisão** (link `Saiba mais` na tela).
- **Atalho de cadastro:** ícone de cadastro de funcionários em todas as fases; abre o cadastro sem fechar o processamento. Se a tela pedir, empresa › **`Enter`** › funcionário; `Fechar` volta.
- `Avaliar recurso` › `Enviar`: só feedback para a Alterdata.
- **Robô:** parar na tela `Rescisão Processada` é o ponto de conferência antes de gravar (sugestão).

[Simulação/Prévia da Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=195825160): o recurso existe (a próxima página fala em "Simulações Salvas"), mas a página veio sem passos.

### 2.2 TRCT e relatórios de rescisão
[Relatórios de Rescisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120)
- **Caminho:** `Rescisão › Relatórios de Rescisão`.
- **Para que serve:** imprimir os documentos da rescisão. Com **causa 11**, a ajuda diz para imprimir também a GRRF e o Seguro-Desemprego. A GRRF só é gerada se houve **multa de FGTS paga na rescisão**.

**TRCT (Recibo)** (modelo da Portaria 1057/2012):
1. Empresa e departamento.
2. Período considerado pelo relatório.
3. **Data da homologação**.
4. **Duplo clique** nos funcionários a marcar.
5. `Avançar` › **modelo de TRCT**.
6. **Sócio que assina** a rescisão.
7. `Visualizar`.

Com modelo padrão, sai junto o **termo de homologação** (mais de 1 ano de casa) ou o **termo de quitação** (menos de 1 ano).

**Conferência de Médias RCT:** discrimina as médias usadas no cálculo. Tipo de evento › empresa/departamento › período › duplo clique nos funcionários › `Avançar` (layout) › `Visualizar`. Na homologação, o relatório de médias e memória da maior remuneração sai após o cálculo, só para quem tem média.

**Editar Campos do TRCT:** define as verbas indenizatórias do layout. `Alterar` / `Novo`; só edita evento com configuração de porcentagem. Grupo `Impressão de campos com valores zerados`: marcar mais comuns, marcar todos, `Considerar os campos 28 e 29 zerados quando não houver valor de pensão`. ⚠️ Muda o layout do TRCT.

**O que a ajuda diz x rotina "TRCT da rescisão" do robô** (`rotinas.md`):

| Ponto | Ajuda | Robô hoje |
|---|---|---|
| Caminho | `Rescisão › Relatórios de Rescisão › TRCT (Recibo)` | igual |
| Seleção | empresa e departamento, período, **duplo clique** em cada funcionário | empresa, período, `Seleciona Todos` |
| Data da homologação | campo a informar | não citado |
| Depois do `Avançar` | escolher modelo de TRCT e sócio assinante | `Avançar` (repete se não passar) › `Visualizar` |
| Saída em arquivo | a página não fala em formato | `Imprimir para arquivo`, **XLS Relatório Arquivo** (aprendido na prática) |
| Termo de homologação/quitação | sai junto no modelo padrão | não citado |

- **Robô (sugestões):** duplo clique permite tirar o TRCT de um funcionário só; se o `Avançar` não passar ou o `Visualizar` demorar, conferir data da homologação, seleção, modelo e sócio; o leitor do xls deve tolerar as páginas do termo junto do TRCT.
- Nome nos campos **52 e 57** do TRCT: vem do sócio marcado como `Administrador` no PHD ([Vincular Sócio à Empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733692)).

### 2.3 Anulação de processos
[Anulação de Processos (Rescisão)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462024)
- **Caminho:** `Rescisão › Anulação de Processos`.
- **Para que serve:** anular e reprocessar (dado omitido, errado ou desnecessário), mesmo já impresso.
- **Condições:** não haver processamento anterior vinculado ao mesmo período e remunerações **não enviadas** ao eSocial.
- **Campos:** empresa, período de referência, lista de processos; aba `Seleção` (`Departamento`, `Funcionário`) quando o processo é por departamento. Há configuração "por Empresa" ou "por Departamento e Funcionário" em `Central eContador / Configurações Opções / Folha` (como a ajuda escreve).
- **Marcar:** **duplo clique** ou **`Espaço`** no processo › `Anular`.
- **Se já foi ao eSocial:** período fechado › reabrir com **S-1298**; excluir **primeiro o S-1210, depois o S-1200**; anular; processar de novo.
- ⚠️ Anula também as guias já calculadas e impressas: reimprimir depois.

### 2.4 Lançamento por funcionário
[Lançamento por Funcionário (Rescisão)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462148)
- **Caminho:** `Rescisão › Lançamento por Funcionário`. Há a tela igual em `Décimo Terceiro` (ver 3.4).
- **Para que serve:** lançar eventos individuais (hora extra, comissão...); dá para transferir lançamento de um período para outro.
- **Consultar:** empresa, tipo de lançamento, funcionário, data inicial e final › **`Enter`**. `Relatórios` opcional.
- **Incluir:** consultar › `Novo` › funcionário, evento, dados (os campos mudam com o evento) › `Gravar`. Rubrica de assistência médica/odontológica com mais de uma forma de cálculo no plano pede o tipo de apuração.
- **Excluir:** selecionar › `Excluir` › `Sim`.
- **Importar:** `Importar` › arquivo TXT (layout na seção 11) › opções, `Filtro` (abas `Período` e `Empresas`) › `Importar`. ⚠️ Pode sobrepor movimentos.
- **Exportar:** `Exportar` › pasta e nome › `Salvar` › abas `Período` (tipos de processo) e `Empresas` › `Exportar`.
- ⚠️ **Exclusão › Exclusão por Evento:** abas `Dados` (tipo, período, forma de exclusão), `Empresas`, `Eventos` › `Excluir` › confirmar.
- ⚠️ **Exclusão › Exclusão em Grupo:** período, tipo, aba `Empresas` › `Excluir` › confirmar.

### 2.5 Lançamento por departamento
[Lançamento por Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462162)
- **Caminho:** `Rescisão › Lançamento por Departamento`.
- **Para que serve:** ratear eventos variáveis por departamento/tomador/obra.
- **Campos:** empresa, movimento, departamento e funcionário (opcionais), `Referência`; `Tipo de Movimento`: `Automatizar` (busca a fórmula do evento mesmo sem vínculo no cadastro) ou `Zerar` (não calcula o evento no mês); `Alternar Lançamentos de Minutos para Horas`; para desconto de plano de saúde (natureza 9219): `Tipo`, `Beneficiário`, `Plano`.
- **Botões:** `Novo`, `Editar`, `Excluir`, `Relatórios`, `Importar`, `Exportar`, `Empréstimo`.
- **Aviso:** "Não está marcada no cadastro desta empresa a configuração para trabalhar com transferências entre departamentos/tomadores". Corrigir em `Empresa › Empresas › Configurações › Processos`, opção `Controla Transferências entre departamentos/tomadores`.

### 2.6 Outros lançamentos e exclusão
- [Outros Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462170): `Rescisão` › Múltiplos Vínculos, Dias Úteis para Vale Transporte, Faltas, Lançamento em Grupo (índice).
- [Exclusão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462230): por Evento e em Grupo (índice). ⚠️

### 2.7 Aviso prévio
[Aviso Prévio / Dispensa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32610083)
- **Caminho:** `Rescisão › Aviso Prévio/Dispensa`.
- **Campos:** `Tipo de Aviso` (`Trabalhado` / `Indenizado`), `Quem solicita o aviso` (`Empregado` / `Empresa`), `Tipo de Redução do aviso` (se habilitado), `Data do aviso`, `Vias`, `Modelo`, `Mensagem`, aba `Empresas`, `Visualizar`.
- **Opções:** ⚠️ `Enviar alteração para o eSocial` (vai para os agendados e é enviado sozinho até o prazo, em empresa que já mandou S-2200); `Imprimir Funcionários Demitidos`; `Gerar documento no Protocolo`.
- Trabalhado: 30 dias para menos de 5 anos de casa (como diz a ajuda), com extras configuráveis; depende de `Aviso 30 dias Fixo` em `Cadastro do Funcionário › Dados Contratuais › Demissão`.

### 2.8 Seguro-desemprego, salário de contribuição e outros
- [Seguro Desemprego](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32610095): `Rescisão › Seguro Desemprego` › `Formulário` ou `Arquivo` (sem passos neste bloco).
- [Salário Contribuição](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32610107): `Rescisão › Salário Contribuição` › empresa, funcionário, período › `Calcular`. Mostra a base de INSS por mês e o evento de origem (útil para a Previdência: últimos 36 salários). Permite `Novo`/`Editar`/`Excluir` evento (ano, evento, valor por mês) e `Visualizar` › tipo de relatório › `Ok`.
- [Outros Relatórios (Rescisão)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462243): `Rescisão › Outros Relatórios`:
  - `Folha Geral`: analítica, com líquidos e bases de INSS, FGTS e IRRF;
  - `Resumo Geral`: totais por evento, líquido da empresa, guias GPS, DARF PIS e IR, bases SEFIP e GRRF;
  - `Relatório Sintético`; `Valores por Departamento`; `Ficha Financeira` (acumulado do ano por funcionário);
  - `Relatório de Lançamentos`; `Planilha de Lançamentos`; `Relatório Contábil`.
- [Relatório Contábil (Rescisão)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462280): `Rescisão › Outros Relatórios › Relatório Contábil` › tipo e campos › `Avançar` › empresa › `Avançar` › evento › `Avançar` › parâmetros de impressão › `Gravar`.
- [Eventos (Rubricas)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462036): cadastro, grupo, base de cálculo (geral e por empresa) e tabela por faixa.
- [Consulta de Valores](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299301): `Rescisão › Consulta de Valores` › `Funcionários` ou `Folha Dinâmica`; mostra os eventos e valores recebidos pelo funcionário no mês, por processo.
- [Outras Rescisões](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=89573111): `Rescisão Coletiva` (cálculo de resilição); página sem passos.
- **Robô (sugestão):** `Consulta de Valores` e `Ficha Financeira` são alternativas ao TRCT para conferir verba por verba o que o DP calculou.

### 2.9 Configurações que mudam o resultado da rescisão
Detalhe na seção 12 (aba `Rescisão`): códigos dos eventos de FGTS e multa mostrados no TRCT; `Tabela de Desligamento` (por causa: percentual, FGTS e multa **depositados na conta ou pagos na rescisão**); lançamento automático de diferença em rubrica sem incidência de FGTS (pergunta ao `Gravar`); `Calcular Insuficiência de Saldo` (evento "Saldo Negativo Adicional" quando o líquido fica negativo).
No [sindicato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29298238): aviso de demissão na vigência do dissídio, férias proporcionais na causa 10 com menos de 1 ano, causa 21 (+1 avo), forma do aviso indenizado/trabalhado (ex.: 30 dias no campo 069 do TRCT e o excedente no 095).

---

## 3. 13º salário

### 3.1 Recalcular (passo a passo completo)
[Cálculo do 13°](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299250)

**1) eSocial (se já enviado):**
- `Central eSocial › Remunerações e Pagamentos` › período da parcela › marcar a caixinha dos funcionários › ⚠️ `Excluir` › confirmar.
- 1ª parcela: vai no **S-1200 mensal** da competência.
- 2ª parcela: S-1200 próprio com **indicativo de 13º** (em dezembro fica separado da competência mensal); o pagamento vai no **S-1210 mensal**.
- Se o S-1299 já foi: `eSocial › Demais Eventos` › **S-1298** (`Anual` para a 2ª parcela, `Mensal` para a 1ª) e depois excluir.
- Ordem: **primeiro S-1210, depois S-1200**.

**2) Anular:** `Décimo Terceiro › Anulação de Processos` › **dois cliques** no processamento (o status passa a `M`) › filtrar funcionário se quiser › ⚠️ confirmar.

**3) Calcular:** `Décimo Terceiro › Cálculo do 13º` › parcela › empresa (departamento e funcionário opcionais) › calcular.
- Reprocessar sem anular é possível, mas a ajuda recomenda anular e recalcular. ⚠️
- A 2ª parcela exige a **folha de novembro processada** antes.

### 3.2 Relatórios do 13º
[Relatórios de Décimo Terceiro](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609938)
- **Caminho:** `Décimo Terceiro › Relatórios de Décimo Terceiro`.
- **Relatórios:** `13° Adiantamento` (folha e recibo da 1ª), `13° Salário` (2ª), `Parcela Única`, `Médias 13° Adiantamento`, `Médias 13° Salário`, `Médias Complemento 13° Salário`.
- **Tipo de listagem:** `Folha`, `Líquido Folha`, `Recibo`, `Cédula` (moedas), `Relação para Depósito`, `Cheque`, `Relação Cheques`, `Resumo` (totais e bases de INSS, FGTS, IRRF).
- Só aparecem eventos processados pelo sistema; o que foi digitado direto no acumulado não sai.

### 3.3 Provisão de férias e 13º
[Provisão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460840)
- **Caminho:** `Décimo Terceiro › Provisão`.
- **Campos:** tipo de provisão, referência, vias, `Ratear Valores do Empregado por Departamento`, ordenação, forma de apuração, `Relação de Conferência das Médias`, `Agrupar Conferência com Provisão`, operação › `Processar`.
- **Forma de apuração (define como contabilizar):**

| Opção | O que traz | Para quem contabiliza |
|---|---|---|
| `Total` | acumulado pelos avos até a referência | acumulado, estornando o do mês anterior |
| `Mensal` | só o avo do mês | só o valor do mês |
| `Mensal + Ajustes` | avo do mês mais ajustes (salário, médias) | mês e ajustes, fechando no valor devido |

- **Robô (sugestão):** antes de conciliar provisão no Contábil, descobrir qual forma o escritório usa.

### 3.4 Lançamentos
- [Lançamento por Funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400156): `Décimo Terceiro › Lançamento por Funcionário`. Mesmos botões, importação, exportação e exclusões de 2.4 (**`Enter`** para consultar).
- [Faltas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400165): `Décimo Terceiro › Outros Lançamentos › Décimo Terceiro` (nome como a ajuda escreve; o texto parece ter sofrido troca de palavras, de "Faltas/Férias" por "Décimo Terceiro": confirmar na tela). Calendário (`Mostra Calendário` › clicar o dia › `Confirmar`) ou `Novo` › dia › `Gravar`. Para o lançamento automático: `Configurações Opções › Décimo Terceiro › Habilitar Lançamento ...` em `Configurações de Movimento`, mais um evento com `Tipo de Configuração` próprio em `Eventos (Rubricas) › Cadastro`.
- [Múltiplos Vínculos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400177): INSS de vínculo em empresa fora do sistema. Campos: `Empresa externa`, `Categoria`, `Vigência` (máximo 1 mês), `Valor Base INSS`, `Valor INSS`, `Tipo` (`Normal`: folha, férias, rescisão; `Décimo Terceiro`). Botões `Empresa` (cadastrar externa), `Mês Anterior` (com `Realizar projeção até`), `Imprimir`, `Planilha`, `Colunas`. **`Enter`** mostra o movimento no quadro.
- [Outros Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400181) (dias úteis de VT, por departamento, em grupo), [Exclusão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400201) ⚠️, [Eventos (Rubricas)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400092) e [Consulta de Valores](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299256) (Funcionários, Folha Dinâmica): índices.

### 3.5 Outros relatórios
- [Outros Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460844): Folha Geral, Resumo Geral, Sintético, Valores por Departamento, Ficha Financeira, Relatório e Planilha de Lançamentos, Relatório Contábil.
- [Relatório Contábil (13º)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460886): `Décimo Terceiro › Outros Relatórios › Relatório Contábil` › tipo › `Avançar` › empresa › `Avançar` (evento) › `Avançar` (impressão) › `Gravar`.

### 3.6 Pendências e configurações do 13º
- [Eventos 13° (Meu Gerente)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868379): `Meu Gerente › Eventos 13°`: eventos sem fórmula ou com fórmula errada para 13º; `Corrigir`, coluna `Ignorar`, `Gravar`.
- `Configurações Opções › Décimo Terceiro`: ver seção 12.

---

## 4. Folha e férias (o que há neste bloco)

- [Calculadora de INSS e IRRF](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=243977116): `Folha › Calculadora de INSS e IRRF` (a ajuda a lista sob eSocial). Empresa e funcionário opcionais; `Base Bruta`, descontos de INSS, `Pensão Alimentícia`, descontos de IRRF, `Dependentes`, `Referência` › botão de calcular. Botões `Limpar`, `Calc. Padrão`, `Tabelas` (INSS, IRRF, salário-família), `Folha Dinâmica`.
- [Relatório Contábil (Férias)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60460832): `Férias › Outros Relatórios › Relatório Contábil`. Emitir **depois de processar as férias**. Tipo e quebra › `Avançar` empresas › eventos › impressão › operação › `Concluir`. Em `Resumo = Tributos` aparece o modo analítico (INSS/IRRF).
- Relatório Contábil da folha: seção 5.3. Opções de folha e férias: seção 12. Datas das férias na exportação contábil: seção 5.1.
- **Salário-família** (útil na conferência de folha e rescisão):
  - não é calculado se a `data da próxima entrega de documentos` do dependente estiver vencida e a opção estiver marcada em `Configurações Opções › Folha`. A data fica em `Funcionário › Funcionário › Informações da Folha › Complemento da Folha`;
  - remuneração (tudo que incide INSS) acima do teto da [tabela](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607268) não dá direito; o controle é pela incidência "salário família" do evento (`Folha › Eventos (Rubricas) › Cadastro › Editar › Configuração`);
  - afastamento: opção `Paga Salário-família` no retorno (`Configurações Opções › INSS`);
  - [Previsão de Salário Família](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397282): `Funcionários › Outros Relatórios › Previsão de Salário Família` (vencimentos de férias, atestados e salário-família).

---

## 5. Contabilização: DP para o Contábil

### 5.1 Exportar
[Exportar - DP](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606526)
- **Caminho:** `Contábil › Exportar` (no DP).
- **Para que serve:** levar os valores do DP ao Contábil, de uma ou várias empresas, ou de um departamento.
- **Antes de exportar:**
  - `Empresa › Empresa`: campo `Emp. Contábil` (só se o código difere; também serve para filiais caírem na matriz);
  - `Empresa › Cadastrar Departamento › Dados`: `Centro de Custo`;
  - lançamentos padrão (5.4) e/ou por empresa/departamento (5.5);
  - integração com outros sistemas (5.6) e rateio por centro de custo (5.7);
  - se já exportado, desmarcar antes (5.2).
- **Passos:** empresas (departamento opcional) › `Avançar` › configurar › `Concluir` › `Sim` se quiser o relatório da exportação › layout › operação › `Concluir`. Sem relatório, mostra tela dizendo se deu certo e se há ocorrência a verificar.
- **Campos:**

| Campo | Opções e efeito |
|---|---|
| `Período` | de onde captura os dados |
| `Exportar Lançamentos de` | `Apropriação` (habilita `Data`: último dia do mês ou por pagamento) ou `Pagamento` (data do pagamento) |
| `Utilizar qual departamento do funcionário?` | `Atual` ou `Do Processo` |
| `Data Lançamento Estorno` | na apropriação, data de baixa dos valores pagos (ex.: folha apropriada no fim do mês, estorno no dia do pagamento) |
| `Data Utilizada no histórico` | mês da referência ou do pagamento; só afeta lançamentos de pagamento (habilita com `Pagamento`) |
| `Tipo de Layout do arquivo` | `Padrão Alterdata` ou `Sistemas Específicos` (posições fixas, seção 11) |
| `Provisões` | `Provisões de 13º`, `Provisões de Férias` (desmarcar acelera) |
| `Data Utilizada na exportação das informações` | `Último dia do mês` ou `Data do processamento` (tabela abaixo) |
| `Gerar o arquivo com o código de centro de custo do departamento` | ignora o rateio e usa o do cadastro do departamento |
| `Copiar movimento do rateio por centro de custo` | copia o rateio do mês anterior (só com período de um mês inteiro) |
| `Considerar valores de FGTS havendo rescisão processada com "Mês anterior será pago na GRRF"` | integra as rubricas de FGTS pagas no período |
| `Exportar valor do Não Evento por funcionário` | leva também os "não eventos" por funcionário |
| `Gerar lote no sistema Contábil Alterdata` | ⚠️ cria o lote direto no Contábil; no `Avançar` abre a configuração do lote |

- **Datas com `Data do processamento`:**

| Processo | Data no Contábil |
|---|---|
| Folha de pagamento | último dia do mês de processamento |
| Adiantamento | data do pagamento |
| 13º, 1ª parcela | último dia do mês de processamento |
| 13º, 2ª parcela | data do pagamento |
| **Rescisão** | **data do desligamento** |
| Férias | data de início; se quebradas, 1ª parte no início e 2ª parte no dia 1 do mês seguinte |

- Depois, no **Contábil**, fazer a importação (página "Importar Lançamentos - Contábil", fora deste bloco), quando não gerar o lote direto.
- ⚠️ Exportar marca os eventos como exportados.
- **Robô (sugestões):** anotar as opções usadas em cada empresa antes de automatizar; a data do lançamento de rescisão no razão depende delas; para o histórico com `<mm/aaaa>` nos pagamentos, conferir se o escritório usa o mês da referência ou do pagamento.

### 5.2 Desmarcar exportação
[Desmarcar Exportação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606556)
- **Caminho:** `Contábil › Desmarcar Exportação` › tipos de processamento › referência › `Avançar` › empresas › `Concluir`.
- ⚠️ **Não apaga o lote** já importado no Contábil: apagar lá à mão, senão duplica.

### 5.3 Relatório Contábil
[Relatório Contábil (aba Contábil)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609123)
- **Caminho:** `Contábil › Relatório Contábil` › tipo e quebra › campos › `Avançar` › operação › `Concluir`.
- Emitir **depois da folha processada**: salários, horas extras e demais valores dos acumulados, para apoiar o controle contábil. `Resumo = Tributos` habilita `Imprimir o resumo de tributos em modo analítico(INSS/IRRF)`.

### 5.4 Configurações Padrão (lançamentos para todas as empresas do mesmo plano)
[Configurações Padrão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606569)
- **Caminho:** `Contábil › Configurações Padrão`.
- **Tipos:** `Evento` (salário, férias, faltas...), `Evento INSS` (sócios e autônomos), `Não evento` (FGTS empresa, INSS patronal...).
- **Botões:** `Novo` (tipo, evento, campos) › `Concluir`; `Editar` › `Gravar`; `Excluir` › `Sim`; `Relatórios` › `Ok`; `Duplicar` (empresa origem › destino › `Duplicar`). ⚠️ Mexe em todas as empresas que usam o padrão.

### 5.5 Configurações por Empresa/Departamento
[Configurações por Empresa / Departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606614)
- **Caminho:** `Contábil › Configurações por Empresa/Departamento` › empresa (departamento opcional).
- Mesmos tipos e botões de 5.4, com lançamentos personalizados. `Relatórios` lista o de-para.
- Com `Considera para o contábil eventos de acordo com o tipo de categoria e causa de demissão` (`Configurações Opções › Outros`), surgem `Lançamento vinculado à categoria dos trabalhadores` e `Lançamento vinculado à causa da rescisão`.
- **Robô (sugestão):** se uma verba cai sempre na conta errada ou não chega ao razão, o relatório destas telas mostra a origem; corrigir na fonte só com ordem do Vitor.

### 5.6 Integração com outros sistemas
[Configurações Integração com Outros Sistemas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606623): `Contábil › Configurações Integração com Outros Sistemas`. Cadastro dos **lançamentos automáticos** que ligam DP e Contábil (`Novo`, `Editar`, `Excluir` › `Sim`, `Relatórios`).

### 5.7 Rateio por Centro de Custo
[Rateio por Centro de Custo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606635)
- **Caminho:** `Contábil › Rateio por Centro de Custo`.
- Pré-requisito: empresa com plano de centros de custo no Contábil (`Cadastros › Empresas › Cadastro de Empresas › Dados › Plano de Centros de Custo`).
- **Campos:** `Empresa`, `Funcionário`, `Centro de Custo`, `Percentual`, `Período`. Abaixo de 100%, a assistente avisa quanto falta.
- `Copiar`: origem › destino; `Realizar projeção até a data de destino` preenche os meses intermediários; por empresa, departamento ou funcionário › `Confirmar`. ⚠️
- `Importar`: empresa, arquivo, `Arquivo por empresa` ou `Arquivo com várias empresas`; aba `Configuração` vincula colunas (seção 11) › `Importar`.
- `Exportar`: `.CSV` ou `.XSL` (como a ajuda escreve) › `Salvar`.

### 5.8 Outros reflexos contábeis
- [MANAD](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605731), bloco K200: contabilização por rubrica; exige todas as rubricas integradas.
- `Configurações Opções › Férias`: `Considera no mês inicial os valores de férias quebradas para integração contábil` (exige `INSS por database`).
- `Configurações Opções › Guias`: códigos de tributo do Fiscal; guia gerada no DP cria registro em `Fiscal › Guias`.

---

## 6. Consignado e empréstimo

- **Crédito do Trabalhador (consignado):** não há página neste bloco (o nome só aparece como página vizinha da DCTF Web, na Central eSocial). Não deduzir telas; procurar em outro bloco ou ver a tela.
- `Rescisão › Lançamento por Departamento` › empresa, movimento, funcionário, referência › [`Empréstimo`](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462162) › dados › `Gravar`.
- Cadastro do funcionário: `Informações da Folha › Complemento da folha › Empréstimos › Limite de Crédito`; aba `Gestão` mostra o histórico de empréstimos ([Cadastrar Funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268097)).

---

## 7. eSocial e DCTFWeb

O DP tem a aba **`eSocial`** (geração e configuração) e a **`Central eSocial`** (envio e acompanhamento). [Índice eSocial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073409) · [Índice Central](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073231).

### 7.1 Remunerações e pagamentos, fechamento e DCTF
[Remunerações e Pagamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073247)
- **Caminho:** `Central eSocial › Remunerações e Pagamentos`.
- **Para que serve:** enviar S-1200 e S-1210 (um por trabalhador por mês, juntando folha, férias etc.). Prazo na ajuda: dia 07 do mês seguinte (conferir o vigente).
- **Enviar:** empresa (opcional), referência › `Filtrar` › selecionar funcionário › ⚠️ `Enviar` › confirmar. `Enviar em lote` para várias empresas. Link `Detalhes`: erros, advertências, arquivo.
- **Fechar o período:** selecionar o evento › coluna `Transmitir DCTF` (a partir de 10/2021; sem marcar, não pede a transmissão imediata) › ⚠️ `Enviar Fechamento` (S-1299). Para categorias 04 e 22 (MEI, segurado especial, doméstico) a tag da DCTFWeb vai sempre.
- **Baixar DCTF:** com o evento na situação fechada (S-1299 processado), o link `Baixar DCTF` traz do e-CAC a **DARF, o recibo e a declaração completa**; ficam na aba `DCTF Web`.

### 7.2 DCTF Web
[DCTF Web](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=152961473)
- **Caminho:** `Central eSocial › DCTF Web`; pesquisa por nome.
- Coluna `DARF`: visualizar. Botões: reenviar, excluir ⚠️, compartilhar, agendar rotina automática.
- **Compartilhar:** documentos (`Guia DARF`, `Recibo de Entrega`, `Declaração completa`); `Salvar`, `Visualizar`, `Salvar em disco` (pasta); ⚠️ `Enviar para a empresa` / `Enviar para outros` › `Concluir`.
- ⚠️ **Rotina automática:** `DCTFWeb Mensal` ou `DCTFWeb 13°`; periodicidade, nome, `Antecipar execução em caso de dia não útil`, período (`Anterior` ou `Atual`), envio e empresas › `Gravar`.
- **Robô (sugestão):** para obter arquivos sem enviar a ninguém, usar só `Salvar em disco` com os envios desmarcados.

### 7.3 Agendamentos e acompanhamento
- [Agendamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073250): `Central eSocial › Agendamentos` › `Filtrar` › selecionar › ⚠️ `Enviar selecionados`.
- [Andamento dos Envios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073254): empresa, modelo, período, tipos › `Filtrar`. `Agrupar por situação` (Rejeitado/inexistentes · Prontos para transmissão · Aceitos), `por erro/Advertência` ou `sem agrupamento`.
- [Meu eSocial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073257): painéis por `Situação` ou `Eventos`; clicar na categoria detalha.

### 7.4 Pré-fechamento e conferências
[Pré-fechamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073278)
- **Caminho:** `eSocial › Pré-fechamento` (a ajuda também escreve `Central eSocial › Pré-fechamento`).
- **Para que serve:** comparar o que o eSocial/DCTFWeb apurou (depois de S-1200, S-2299, S-1210) com o DP e apontar diferenças.
- **Campos:** empresa, referência, `Apuração` › `Filtrar`. Abas `Conferência INSS - Segurados`, `Conferência INSS - Patronal`, `Relatórios`. `Cenários` (salvar, localizar, carregar, excluir). `Exportar` manda para planilha.
- **Relatório `Conferência Geral FGTS`:** departamento, funcionários, contribuintes; `Considerar apenas os demitidos no mês`, `Considerar ativos e demitidos no mês`, `Considerar demitidos do dia 01 ao 09 do mês seguinte`; `Separar valores por Matriz e Filiais`; `Imprimir conferência rescisória detalhada conforme o FGTS Digital?` (desde 03/2024); ordem `Numérica` (CPF) ou `Alfabética` › `Concluir`.

[Conferências eSocial (Pré-fechamento)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=268731328)
- **Caminho:** `eSocial › Conferências eSocial (Pré-fechamento)` › empresa, `Referência`, `Apuração` (`Mensal`/`Anual`) › `Filtrar`.
- Confere INSS, INSS patronal, FGTS e IRRF por incidência, permitindo ver e **editar** valores ⚠️.
- `Relatórios`: tipo, modelo, configuração, operação, ordem › `Concluir`.
- `Relatórios IRRF`: **Conferência** (`Habilitar filtro por CPF`, `Demonstrar apenas registros com diferenças`, faixa mínima) ou **Informe de Rendimentos** (beneficiário, com/sem anexo, faixa, acumular mesmo CPF, plano de saúde, `Gerar documento no Wprotocolo`, ano-base, quadros 5 e 7; no quadro 7 usa texto e números de eventos entre colchetes).

### 7.5 Aba eSocial: gerar e configurar
- [Eventos Iniciais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073262): `eSocial › Eventos Iniciais` › 1ª fase (tabelas), 2ª fase (trabalhadores) ou `SST` (S-2210, S-2220, S-2240) › empresa **matriz** › certificado › ⚠️ `Concluir`. Versão antiga em [Obrigações Acessórias › Eventos Iniciais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606363).
- [Demais Eventos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073265): `eSocial › Demais Eventos` › tipo, empresa, apuração, período › ⚠️ `Gerar`.
  - `S-1295` pagamento em contingência (não dispensa o S-1299);
  - `S-1298` reabertura (enviar com as retificações e depois **novo S-1299**);
  - `S-1299` fechamento (sem movimento);
  - `S-1000/S-1005` encerrar atividades (definitivo; só empresa com data de fim no PHD).
- [Remunerações em Lote](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=139594093): `eSocial › Remunerações em lote` › tipos de evento, `Mensal`/`Anual`, referência (para S-1200, S-1210, S-1299), `Transmitir DCTF` (só com S-1299), empresas › ⚠️ `Gerar`.
- [Certificados](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073268): `eSocial › Certificados` › empresa › `Configurar` › certificado do Windows ou arquivo, `PIN/Senha` › `Importar`. O robô não digita senha.
- [Consultar Atividades](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073271): log do **observador**, que roda sozinho **a cada 2 minutos** consultando e comunicando com o eSocial. Abas `Atividades` e `Exclusividade/ Paralisação` (limitar observadores simultâneos). `Filtrar`, salvar, excluir.
- [Configurações de Agendamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073274): marcar `Agendado` nos eventos não periódicos que serão enviados sozinhos no prazo; `Importar Eventos gerados em outro sistema` ⚠️ `Gravar`.
- [Relatório](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073281): `eSocial › Relatório` › `Referência`, `Tipo de relatório`, `Filtros` › `Avançar` › empresa (`Exclusão rápida`) › modelo e operação › `Concluir`.
- [Importar Eventos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95964445): abas `Cadastros e Remunerações - eSocial` (XMLs de uma pasta; afastamentos S-2230 pedem de-para com `Vincular` / `Vincular em novo`) e `Remunerações - Outros sistemas`; `Visualizar os arquivos importados`. ⚠️ Cria dados.
- [Integra Contador](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=243977819): serviço pago; `eSocial › Integra Contador` › certificado por empresa › `Gravar`. ⚠️ `Compre agora!` é contratação.
- [Bilhetagem Serpro](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=283017657): consumo de bilhetes (DAS, DEFIS, DCTFWeb, MIT) por referência (de 01/2025 em diante); `Filtrar`, `Ver Detalhes`, `Relatórios`.
- [Simples Doméstico](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604356): rubricas e integração; usa login GOV.

### 7.6 Meu Gerente (pendências que travam envio)
- [Meu Gerente](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868324): aba de ocorrências; é o gerente do eSocial.
- [eSocial](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868383): `Meu Gerente › eSocial` › `Corrigir` ou `Copiar mensagem` › `Gravar`.
- [Funcionários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868358): filtros e status › `Filtrar`; duplo clique detalha.
- [Convenção Coletiva](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868369) (status por ocorrência), [DIRF](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868373) e [RAIS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868376) (`Corrigir`). Eventos 13º: 3.6.

---

## 8. Guias

Aba `Guias`. Várias também aparecem em `Obrigações Acessórias` (menu das páginas antigas).

### 8.1 INSS/GPS
[INSS/GPS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604351)
- **Caminho:** `Guias › INSS/GPS`. Emitir após folha, férias e rescisões do período; conferir antes de imprimir a guia.
- **Campos:** `Referência`, `Data de Vencimento`, grupo `Relatórios`, `Tipo de processamento` › `Avançar` › operação › `Concluir`.
- **Relatórios:** conferência por empresa e por funcionário, `GPS Doméstico 13°`, `Valor Retido Empresa Contratante`, `Valor Rural`.
- A conferência sai mesmo abaixo do valor mínimo (`GPS - valor inferior`). Para somar departamentos na guia, desmarcar `Imprime por Depto - Tomador / Obra Construção Civil` em `Empresa › Departamentos`; para uma guia por departamento, marcar `tomador - GPS`.
- **Dissídio:** origem maior que pagamento: GPS do mês de origem; origem menor: mês do pagamento, filtro `Dissídio`; mesmo mês: filtro do processo. Diferença de 13º paga no mesmo ano até 20/12: filtro `13° salário`; depois, ou em outro ano: `Dissídio`.

### 8.2 SEFIP/GRRF
[SEFIP/GRRF (Guias)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604344) · [versão em Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464418)
- **Caminho:** `Guias › SEFIP/GRRF` › seguir as telas › operação › `Concluir`.
- GFIP depois da folha; GRRF só depois da rescisão. Pode sair por tomador, departamento ou funcionário.
- **Saída:** arquivo `SEFIP.re` na pasta indicada, para validar no SEFIP e transmitir pela Conectividade Social (fora do DP) ⚠️. No fim há um log de dados faltando.
- Proteção por código de recolhimento: separa empresa só com sócio/autônomo (ex.: 115 e 905). Conferir FPAS e Terceiros no cadastro.
- **Dissídio:** mesmo mês: SEFIP 115; origem menor que pagamento: 650; origem maior: 115 do mês de origem. 13º do mesmo ano pago até 20/12: SEFIP de 13º; depois, ou em outro ano: 650.

### 8.3 DARF, GRCSU e complementos
- [DARF (PIS e IR)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604339): `Guias › DARF (PIS e IR)` › telas › `Concluir`. A **data de apuração** pega os eventos de IRRF com pagamento naquela data.
- [GRCSU](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299310): `Guias › Guia de Contribuição Sindical (GRCSU)` › tipo › `Período`; `Imprime o campo total` preenche `Valor Cobrado`.
- [Complemento GFIP/GPS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604441) ([em Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464556)): `Guias › Complemento GFIP/GPS` › empresa, departamento, referência. Sem movimento, pede para cadastrar (`Sim`). Aba `Movimento`: `Compensação Previdência Social` (GPS negativa acumula em `Valor`, `Data Inicial`, `Data Final`), `Evento Desportivo/Patrocínio`, `Valor Retido GPS` (só com departamento tomador). Aba `Compensação`: preenchida pelo sistema; a 1ª guia usa o máximo e o resíduo vai ao mês seguinte. Aba `Contribuintes`: `Adicionar`, `Editar`, `Excluir`.
- [Resíduo DARF](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604579): `Guias › Resíduo DARF` › `Novo`: tipo de apuração, datas, valor, código de retenção. Só para saldo anterior ao uso do sistema; depois acumula sozinho o abaixo do mínimo (`Configurações Opções › Outros`).
- [Resíduo GPS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604735): `Guias › Resíduo GPS`: `Impressão`, `Empregados`, `Sócios e Autônomos`, discriminativos, `Valor de Terceiros`; `Total Líquido` automático. Mínimo em `Configurações Opções › INSS`.
- [Receita Desoneração](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604745): `Guias › Receita Desoneração` › empresa, período (**`Enter`**), `Novo` (receita desonerada e bruta; razão automática). `Importar Receita` puxa da base do **Fiscal** (competência › `Confirmar`). Tipo de desoneração em `Empresa › Geral`.
- [Faturamento x INSS x Simples Nacional](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604964): `Lançamento (Super Simples)` e [Relatório de Conferência](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604971) (valores vindos do Fiscal para o fator das atividades concomitantes).

### 8.4 Movimentos avulsos, cooperativas e rural
- [Movimentos Avulsos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604455) ([Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464488)): `Pagamentos Avulsos` e `Retenção x Serviços Contratados` (guia avulsa de retenção de tomador).
- [Valor de Cooperativas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604524) ([Obrigações Acessórias](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60464446)): NFs de cooperativas por departamento: empresa contratada, nº do documento, valor base. A ajuda cita 15% para cooperados e 11% nos demais, e GFIP código 911.
- [Produção Rural](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604569): `Guias › Produção Rural`: aquisição ou comercialização (**`Enter`** consulta). Comercialização fora das classificações 21/22 exige ajustar `Empresas › Geral › Class. Tributária`.

---

## 9. Obrigações acessórias

Aba `Obrigações Acessórias`.

- [Geração MANAD](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605731): arquivo para fiscalização. `Código de Finalidade` (61, 62, 90), `Data Cad/Alt padrão da Conta`, `Apuração`, `Gerar Bloco K200 Contabilização da Folha`, `Adiantamentos de Folha`, `Pasta para Gravação dos Arquivos` › `Avançar` › empresa › `Concluir`. Pode pedir datas de início dos serviços de contabilidade e informática.
- [Integração Base Software](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605790) (condomínios): em `Configurações`, fornecedor, gravação sintética/analítica e pasta; depois mês, filtros, empresa › opções e vencimentos › `Gerar Arquivos` › `Abrir Arquivo` / `Integrar com Base Soft`. Sai PDF de adiantamento, folha, férias, 13º, rescisão, registro, previsão de férias etc. e arquivo de contas a pagar, em `pasta\MM-AAAA\código da empresa`. ⚠️ Integrar mês superior limpa a pasta do anterior.
- [CAGED](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605008): mês/ano, `Arquivo em Disco` (pasta; dados do Bureau ou da empresa, esta uma por vez) ou `Relatório`. Exige admissão/demissão e rescisões processadas; pode pedir salário à mão.
- [HomologNet TRCT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605026): exportação, rubricas, eventos e códigos externos (índice).
- [RAIS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605384): `Ano Base` e `Genérico` (índice).
- [DIRF](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605411): papel ou disco, para funcionários, sócios e autônomos; `Gerar DIRF` e `Plano de Saúde` (índice).
- [Informe de Rendimentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605691): gerar e configurar (índice; passos em 7.4).
- [NIS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605772): geração e importação (índice).
- [Exportação B.E.M](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95085398): arquivo de redução/suspensão (medida provisória da pandemia): `Cadastro`, `Prorrogação`, `Redução`, `Cancelamento`; pasta; tela `Conferência`.
- [Geração TCM/PA](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32605752): PA, órgãos públicos, módulo à parte.
- [Gerar Arquivo TCE RR](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=150416877): RR, remessa ao Tribunal de Contas.

---

## 10. Bank Folha (remessa bancária)

Aba `Bank Folha`. ⚠️ Os arquivos servem para **pagamento e cadastro de contas no banco**: o robô não envia ao banco nem altera layout ou dados bancários sem ordem.

**Ordem de uso:** dados da empresa › bancos/agências › layout › montagem › serviços › processamento › geração da remessa › leitura do retorno.

- [Dados das Empresas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275742932): empresa (departamento só se os dados diferem) › `Cadastrar` › banco, `Agência-DV`, `Conta Corrente-DV` › `Avançar` › empresa centralizadora (filial no arquivo da matriz) › `Gravar`.
- [Bancos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275742955): código, nome, `Agências`, `Relatórios`.
- [Layout de Registros](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743025): banco, `Registro`, `Finalidade`; campos `De`, `Até`, `Conteúdo`; `Importar`, `Imprimir`, `Relatórios`. A ajuda manda só mexer com certeza.
- [Montagem de Arquivos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743001): banco › `Cadastrar` › configuração, nome com extensão (`.TXT`, `.REM`), registros › `Gravar`.
- [Cadastro de Serviços](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743049): serviços, solicitações e ocorrências por banco e tipo de registro.
- [Processamento de Arquivo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743077): banco › arquivo/processo › `Filtrar o Processamento do Arquivo por Faixa Salarial` › forma de pagamento › campos › empresas/departamentos/funcionários › `Gerar Arquivo` (opcional; por empresa: `Separar os arquivos por empresas Filiais`, `Gerar CNPJ da matriz nos arquivos das empresas Filiais`) › `Concluir`. Validar a 1ª remessa com o banco.
- [Geração do Arquivo Remessa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743102): banco › `Arquivo em Disco` ou `Relatório` (`Aglutinar Movimentos de Empresas Centralizadas nas Centralizadoras`, ordenação, operação; `No Cliente` envia ao cliente ⚠️) › `Concluir`.
- [Leitura do Arquivo Retorno](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743125): banco, estrutura, arquivo, `Agrupar por departamento` › `Processar` › modelo e operação. Pode importar para o cadastro do funcionário ⚠️. Exige serviços cadastrados.
- [Lançamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743151): informação extra por funcionário para a remessa: `Funcionário`, `Variável`, `Movimentação`, referência.
- [Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275742978): layouts, serviços/ocorrências, movimentações dos funcionários.

---

## 11. Arquivos que entram e saem

| O que | Tela | Formato | Link |
|---|---|---|---|
| TRCT | Rescisão › Relatórios de Rescisão | tela/impressão (XLS via "Imprimir para arquivo", ver `rotinas.md`) | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120) |
| Lançamentos de funcionários | Lançamento por Funcionário/Departamento › Importar/Exportar | TXT de posição fixa | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462148) |
| Movimento contábil | Contábil › Exportar | padrão Alterdata, posição fixa ou lote direto | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606526) |
| Rateio de centro de custo | Contábil › Rateio por Centro de Custo | CSV / XLS | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606635) |
| Pré-fechamento | eSocial › Pré-fechamento › Exportar | planilha | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95073278) |
| Múltiplos vínculos | botão `Planilha` | planilha | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400177) |
| DARF, recibo e declaração DCTFWeb | Central eSocial › DCTF Web › Salvar em disco | arquivos | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=152961473) |
| SEFIP | Guias › SEFIP/GRRF | `SEFIP.re` | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604344) |
| Remessa bancária | Bank Folha › Geração do Arquivo Remessa | TXT/REM conforme layout | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=275743102) |
| Agentes nocivos da empresa | Empresa › Empresa › Agente Nocivo › Exportar | CSV / XLS | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=117640012) |
| Estabilidade MP 936/1045 | Funcionário › Outros Relatórios | grade com `Exportar` | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=110529260) |
| MANAD, CAGED, Base Software | Obrigações Acessórias | arquivo em disco | seção 9 |
| Relatórios salvos | Manutenção › Visualizador de Relatórios | só abre `.QRP` | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607423) |

### Layout TXT de lançamentos (importação, ex.: relógio de ponto)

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
| Valor do evento | 41 | 54 | 14 posições, 2 decimais |
| Código do funcionário | 55 | 60 | |
| Tipo de processo | 61 | 61 | alfanumérico |
| CNPJ ou CPF da empresa | 62 | 75 | |
| PIS do funcionário | 76 | 86 | |

### Layout contábil "Sistemas Específicos"

| Campo | Posição inicial | Tamanho |
|---|---|---|
| Código do lançamento automático | 1 | 5 |
| Valor | 7 | 10 |
| Histórico | 17 | 59 |
| Data do movimento | 77 | 8 |
| Código de chamada do centro de custo | 85 | 10 |
| Percentual do centro de custo | 95 | 6 |
| Código de chamada do funcionário | 101 | 6 |

### Colunas do arquivo de rateio
Vínculo obrigatório na aba `Configuração`: `idcentrodecusto`, `idfuncionario`, `vlpercentual`, `dtinicial`, `dtfinal`; opcionais `iddepartamento`, `idlancamento` (40 caracteres).

---

## 12. Configurações Opções

[Configurações Opções](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32608819)
- **Caminho:** `menu principal do DP › Configurações Opções`.
- ⚠️ Muda o cálculo de todos os processos. Robô só consulta.

| Aba | O que importa |
|---|---|
| `Folha` | mês comercial (30 dias) mensal e quinzenal; saldo de salário na transferência; casas da remuneração; atualizar salário abaixo do mínimo; adiantamento (eventos e `Deduz GPS`); `Digitação com lote`; `Habilitar lançamentos faltas`; atualizar dados pela função; não calcular salário-família com documento vencido |
| `Décimo Terceiro` | incidências da 1ª parcela; IRRF mínimo na 2ª; descontar na 1ª os adiantamentos de férias/folha (senão só na 2ª); 31 dias para horistas; contagem de avos (até o mês, até 12, faltas, 15 dias, afastamento); médias pagas em férias; não repetir adiantamento em férias |
| `Rescisão` | eventos de FGTS e multa no TRCT; férias proporcionais causa 10; médias de férias na maior remuneração; aviso prévio nos anos trabalhados; insuficiência de saldo; causa 21 na RAIS; causa 12 no seguro-desemprego; férias em dobro com projeção; diferença de descontos x proventos com FGTS; intermitente (metade do aviso, multa 20%); redução do art. 488; garantia de redução/suspensão; botão `Editar campos do TRCT` (`Imprimir com Valor Zerado`); `Tabela de Desligamento` |
| `Férias` | `INSS por database`; INSS sobre o total e rateado; médias; meio dia de direito; férias em dobro com afastamento; provisão por período aquisitivo; dias corridos (comercial ou não); alerta de DARF com IRRF; coletivas; baixa de provisão pela data de pagamento; férias quebradas no mês inicial para o contábil |
| `INSS` | salário-família no retorno de afastamento; códigos de valor retido; valor mínimo e GPS negativa; MEI (alíquota efetiva, diferença vira compensação); GPS rural; arredondamento (evitar divergência com eSocial); cooperativa; múltiplos vínculos |
| `Especiais` | códigos de benefício, maternidade, militar, RAT, férias, licenças; `Considerar todos os dias do mês em caso de afastamentos`; proporcionalidade em mês de 31 |
| `Outros` | senha de supervisor para alterar cadastro; mínimo de dias em fevereiro; baixa de provisão (desconsiderar 13º e férias sobre aviso; mês da rescisão; transferência; dissídio); médias de 13º por competência; vigência do novo salário; contábil por categoria e causa; contribuição sindical; mínimo da DARF IRRF/PIS e PIS folha; casas do FGTS; indexador do mínimo; contrato de experiência (virar indeterminado); endereço na GFIP |
| `Mensagens` | textos em folhas e recibos de todas as empresas |
| `Inform. de Cadastro` | renomear dois campos do cadastro do funcionário |
| `Proxy` | rede para os web services |
| `Gerente Eletrônico` | dias de antecedência dos avisos, convenções, CPF/PIS duplicado, demitidos no eSocial |
| `eSocial` | eventos não periódicos marcados como `Agendado` ⚠️ |
| `Guias` | código de tributo do Fiscal por guia; vários códigos para DARF IR |

---

## 13. Tabelas

Aba `Tabelas`. ⚠️ Editar tabela altera cálculos de todas as empresas.

- [Atualizar Tabelas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14913111): `Tabelas › Atualizar Tabelas` › mostra diferenças › ⚠️ `Confirmar`. INSS, FGTS, IRRF PLR, salário-família, SELIC (indexador 07 no PHD), sindical patronal, FPAS, RAT.
- [INSS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607199): vigência (`Filtrar Tabela pela Vigência de`) › **`Enter`**; faixas `De`, `Até`, `Alíquota`.
- [FGTS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607225): percentuais por validade e por categoria.
- [IRRF PLR](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607260), [Salário Família](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607268) (faixa e cota), [Sindical Patronal](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607275): período › **`Enter`**.
- [FPAS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607338) (empresa do Simples não informa alíquota) e [RAT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607409) (15, 20, 25 anos).
- [Sindicatos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29298238): abas `Dados`, `Informações Complementares`, `Complemento para Homolognet`, `Informações Judiciais e Administrativas`, `Aviso Prévio`, `Convenção Coletiva` (anexo e reajuste); `Eventos`; `Variáveis` ([Tipos de Eventos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57403144), fórmulas de rubricas).
- [Feriados](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606966) (base dos dias úteis; por UF, município ou sindicato), [Afastamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607021) (motivo e perda de avos), [Formas de Pagamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34886473), [Observação](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607119).
- [Funções](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606945), [Horários](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606925), [Horários Complementares](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32606935) (⚠️ `Enviar alteração para o eSocial`), [Vale Refeição](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31295457), [Vale Transporte](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607018).

---

## 14. Manutenção

Aba `Manutenção`. ⚠️ Tudo aqui altera a base, exceto visualizar e auditar.

- [Auditoria](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32608505): filtro por tipo e período, `Pesquisa no texto da descrição` › `Filtrar`. Mostra quem fez ou apagou o quê (bom para investigar divergência).
- [Manutenção da Base de Dados](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607419): tabelas e empresas › `Instalar`; normalmente com o suporte.
- [Atualizador de Resumos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607428): muda a configuração dos eventos já processados numa referência (não os valores).
- [Recuperador de Históricos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32608489): reativa acumulados sem histórico (ex.: anulação com problema) › empresas › `Concluir`.
- [Importador dos Dados da RAIS](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32608493) e [Importar Dados de Outros Sistemas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32608498) (DB, DBF, TXT; esquema de campos; `Cadastrar novo registro?` › `Iniciar`).
- [Visualizador de Relatórios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607423): abre e imprime `.QRP`.

---

## 15. Funcionários, cadastros, SST e primeiros passos

### 15.1 Funcionário
- [Cadastrar Funcionário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268097): `Funcionário › Funcionário` › empresa › **`Enter`** › `Novo`. Abas `Dados Cadastrais`, `Dados Contratuais`, `Informações da Folha` (departamento, função, salário-base, `Min. Dia`, `% VT`, sindicato, adiantamento, `DARF Cód. Retenção`, horário), `Complemento da folha` (pagamento, banco, estabilidade, avos perdidos), `Documentos`, `Informações adicionais`, `Gestão`. Botão `A Concluir` (pode gerar S-2190 ⚠️).
- [Contribuições sindicais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624421): ícone ao lado de `Sindicato` em `Informações de cálculo`.
- [Anotações](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624454): avaliações do funcionário.
- [Redução da Jornada](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=95075295): botão `Reduzir Jornada` (25, 50 ou 70%; Cadastro, Prorrogação, Redução, Cancelamento).
- [Planos de Saúde: vínculo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34242974): `Funcionário › Planos de Saúde › Planos › Beneficiários` › `Incluir Beneficiário` (com rubrica), `Editar em bloco`, `Desvincular`.

### 15.2 Transferências e reajuste
- [Entre empresas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294475): origem, data de saída, destino, causa e motivo eSocial, ⚠️ `Enviar Alteração para eSocial` › filtrar, selecionar › `Transferir`.
- [Entre departamentos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294478): marcar, destino e data › `Transferir`; há botão de desfazer.
- [Cessão a outro órgão](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=121440654): cria o cadastro no destino (categoria 410).
- [Consultar Transferências](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294472): por empresa ou CPF.
- [Processar reajuste](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294537): `Funcionário › Reajuste Salarial` ⚠️ `Concluir / Prosseguir`.
- [Anular reajuste](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294547): empresa › **duplo clique** ou **`Espaço`** › `Anular` › `Sim`. Um que não seja o último só sai junto com os posteriores. ⚠️

### 15.3 Relatórios de funcionários (`Funcionário`)
[Admissionais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609542) (registro, termos, contrato, acordo de compensação) · [Registro de Empregados](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609551) · [Cadastro Completo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395816) · [Cadastro Simples](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395855) · [Controle de Ponto](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609588) · [Contrato e Vencimento de Contrato](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57395828) · [Contrato Intermitente](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397365) · [Termo Aditivo Escala](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397301) · [Cadastro para Banco](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397330) · [Tempo de Serviço](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57397334) · [Outros Relatórios (modelos)](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609592) · [Estabilidade MP 936/1045](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=110529260)

### 15.4 SST e processo trabalhista
- [CAT](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=112356976) (S-2210), [Exames Médicos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=117639992) (S-2220), [Agentes Nocivos](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=112356979) e [EPI](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=112356982) (S-2240): `Funcionário › SST`.
- [Registros Ambientais](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=117640001) e [Responsável](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=117642453).
- [Agente Nocivo na empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=117640012) e [Monitoração Biológica no departamento](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29298022).
- [Processo Trabalhista](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=157424500) (S-2500/S-2501): `Funcionário › Processo Trabalhista › Cadastro` › empresa › **`Enter`** › `Novo`. Abas `Geral`, `Trabalhador`, `Remuneração`; só decisões desde 01/04/2023; S-2501 exige informar os tributos.

### 15.5 Empresa, BI, PHD e primeiros passos
- [Contribuição Sindical Patronal da empresa](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29297057): botão `Contribuições`; automática ao emitir a GRCSU patronal.
- BI: [seleção de empresas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299734), [colunas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299737), [BI Comparativo](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736507), [linhas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736510) (`Empresa › BI ...`).
- PHD (cadastro central): [instalar](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733506), [conexão com o banco](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188734516), [acessar](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733529), [contador](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733553), [sócios](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733600), [indexadores](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733623), [empresas](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733646), [usuários e permissões](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733669), [vincular sócio](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733692), [tabela de IRRF](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733715).
- DP: [acessar](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452705) (as páginas de acesso trazem credencial padrão, não copiada; o robô nunca digita senha), [índice de cadastros](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452710), [função](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14453065), [horário](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=14452824), [agência bancária](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607104) (`Tabelas › Bancos › Agências › Novo`), [índice do PHD](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733576), [capa do DP](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=30736647).

---

## Atalhos e teclas

O bloco **não cita nenhuma tecla de função (F1 a F12) nem combinação com Ctrl/Alt/Shift**.

| Tecla / gesto | Tela | O que faz | Link |
|---|---|---|---|
| **`Espaço`** | Rescisão › Anulação de Processos | marca o processo para anular | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462024) |
| **`Espaço`** | Reajuste Salarial › Anulação | marca o reajuste | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294547) |
| **`Enter`** | Lançamento por Funcionário (Rescisão) | executa a consulta | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462148) |
| **`Enter`** | Lançamento por Funcionário (13º) | executa a consulta | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400156) |
| **`Enter`** | Cálculo Rescisão › atalho de cadastro | confirma a empresa antes de escolher o funcionário | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299268) |
| **`Enter`** | Múltiplos Vínculos | mostra o movimento no quadro | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400177) |
| **`Enter`** | Guias › Produção Rural | consulta | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604569) |
| **`Enter`** | Guias › Receita Desoneração | busca | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32604745) |
| **`Enter`** | Tabelas › INSS | filtra pela vigência | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607199) |
| **`Enter`** | Tabelas › IRRF PLR | consulta o período | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607260) |
| **`Enter`** | Tabelas › Salário Família | consulta o período | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607268) |
| **`Enter`** | Tabelas › Contribuição Sindical Patronal | consulta | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32607275) |
| **`Enter`** | Funcionário › Funcionário (cadastrar) | carrega a empresa | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=84268097) |
| **`Enter`** | Funcionário › Contribuições | carrega a empresa | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624421) |
| **`Enter`** | Funcionário › Anotações | carrega a empresa | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=96624454) |
| **`Enter`** | Funcionário › Processo Trabalhista | carrega a empresa | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=157424500) |
| **`Enter`** | Empresa › BI Departamento Pessoal › Empresas | lista as empresas | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=29299734) |
| **`Delete`** | PHD › vínculo de sócio, campo `Indexador` | apaga o índice informado por engano | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733692) |
| **duplo clique** | TRCT e Conferência de Médias RCT | marca o funcionário | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=32609120) |
| **duplo clique** | Rescisão › Anulação de Processos | marca o processo | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=60462024) |
| **duplo clique** | 13º › Anulação de Processos | seleciona (status `M`) | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31299250) |
| **duplo clique** | Anulação de Reajuste | marca o reajuste | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=31294547) |
| **duplo clique** | Meu Gerente › Funcionários | abre o detalhe da ocorrência | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=34868358) |
| **botão direito** | PHD › Cadastro de Usuários › Permissões | habilitar, desabilitar, esconder, pedir outro login | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=188733669) |
| **arrastar** | Múltiplos Vínculos › `Colunas` | mostra ou tira colunas | [ajuda](https://ajuda.alterdata.com.br/pages/viewpage.action?pageId=57400177) |
