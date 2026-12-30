# As regras contábeis que o Vitor ensinou

O que ele decidiu para cada caso. Se uma correção não estiver aqui, só relate ao Vitor e não lance.

- **Depois de corrigir, F7 sempre** (Vitor, 21/12/2026: "tem como dar f7? nesses que estao credores? vc ta esquecendo..."). Conta que zerou leva F7 zerando no período de 2026, depois de conferir no razão que as linhas não conciliadas somam zero. Conta que continua credora leva F7 só nos grupos que zeram (venda e recebimento que batem); o resto fica aberto. Nunca dar F7 em linha já conciliada.

## Lançamento novo é sempre por planilha importada

O Vitor, em 09/12/2026: "ao invés de fazer o lançamento no lote MOVIMENTO 2026, gera uma planilha e importa lá, às vezes o lote fica ocupado e você clica ok". Todo lançamento novo (provisão, multa e juros, PIS/COFINS separado, etc.) vai numa planilha no padrão de importação do Alterdata, pelo pedido `importar`, e nunca pelo `inserir` na tela de Lançamentos. Alterar e excluir lançamento que já existe continuam pelos botões (editarDebito, editarValor, excluir), depois da importação.

A tela de Lançamentos do Alterdata serve só para consultar, alterar e excluir; nada de incluir lançamento por ela.

**Repetir os lançamentos do ano anterior** (lucros, ICMS, PIS/COFINS, depreciação…): monte a planilha pelo razão do ano anterior e importe (a faixa "Replicar do ano anterior" da Tarefa saiu em 16/12/2026).

O fluxo: junte todos os lançamentos novos da empresa numa planilha só (um input) → enquanto monta a planilha, resolva as outras pendências → volte, importe a planilha → faça as alterações e exclusões → confira e termine.

## Multa e juros de guia paga (qualquer imposto)

O Vitor, em 09/12/2026: "Multas e juros é sempre D: Multa e Juros, C: Banco (alterando a diferença no lançamento pro saldo bater) ou Caixa, se o pagamento for caixa".
- O pagamento da guia fica pelo **principal**: D conta do imposto (ICMS, INSS, IRRF…) / C banco.
- A multa e os juros são um lançamento à parte: **D Multas e Juros / C o mesmo banco** (ou **C Caixa**, se a guia foi paga pelo Caixa), na data do pagamento.
- Se o banco tem um lançamento só pelo valor cheio da guia, altere o valor dele para o principal e lance a diferença em Multas e Juros contra o banco: a soma dos dois tem de dar o valor do extrato, e o saldo do banco não muda.
- **A ordem (o Vitor, 09/12):** primeiro importe a multa e os juros (D Multas e Juros / C banco), por planilha; depois altere o lançamento principal do banco para o valor sem a multa e os juros (a diferença). Se já existir multa lançada contra a conta do imposto, exclua por último.
- Nunca lance multa e juros contra a conta do imposto (D Multas / C ICMS a recolher, por exemplo).

## Conta a pagar tem de zerar

Toda conta **a pagar** (rescisões a pagar, salários a pagar, férias a pagar...) zera por pessoa e competência: o que se provisionou, se pagou. Como conferir:
1. Na Consulta de Movimentos, a conta, o período e o **nome na pesquisa**.
2. Exporte e some. A soma tem de dar 0,00.
3. Se não zerar, diga **por quê**: o que falta, o que está a mais, ou o valor que não bate.
4. **Se zerou: conciliação manual.** Marque todas, F7 e Sim em toda confirmação. Isso prova que está certo, e a coluna "Status conciliação" passa a mostrar "Conciliação manual".

Isso vale para salários e férias também. O Vitor vai ensinar a férias.

### F7 zerado antes de qualquer conferência (Vitor, 21/12/2026)

"F7 tem que zerar em todos esses, primeiramente, antes de toda e qualquer conferencia"; "F7 tando zerado eu confiro". Em cliente e fornecedor, o que está com F7 no período soma exatamente zero; fica sem F7 só o que está em aberto (as notas não recebidas, o que fecha o saldo). Se o F7 da conta está misturado, refaz a conta inteira (rotinas.md, "Refazer o F7 da conta") antes de mostrar a ele. Na 429, em 21/12, nenhum dos 7 clientes zerava (LUCAS 10.786,67, MARIA CACILDA 17.258,24, MOYSES 7.830,04 conciliados sem zerar).

**A conferência do F7, no fim de tudo (Vitor, 22/12/2026):** na Consulta de Movimentos da conta, filtrar a coluna Status conciliação em "Conciliação manual". No canto inferior central da grade aparece a soma: 0,00 = F7 certo; outro valor = F7 errado, refazer. No razão exportado é a mesma conta: a soma das linhas "Conciliação manual" do período.

### F7 nos zerados ao fechar a conta (Vitor, 09/12/2026)

"Ao fazer o lançamento e finalizar a conta, voltar dando F7 nos zerados." Vale para as contas de imposto e de obrigação a pagar: ICMS a Recolher, PIS, COFINS, INSS, FGTS, Honorários a pagar, Lucros a distribuir e afins.
- **O grupo:** os lançamentos de uma competência (a provisão, o pagamento, a multa ou o ajuste). A competência vem do histórico ("ref. 03/2026", "<03/2026>"), a mesma regra do Replicar do ano anterior. Uma competência que não zera ainda pode ter um par provisão/pagamento do mesmo valor.
- **Só F7 num grupo que soma exatamente zero.** O que está em aberto fica sem F7. O grupo já conciliado não vai de novo.
- **Como o robô faz:** ele não lê a grade, então marca todas as linhas que a consulta mostra. Por isso cada grupo vai com o período dos seus meses e uma pesquisa que deixa só as linhas dele: o valor, a competência como está no histórico ou o número do DAE/DARF. O nads confere a pesquisa no razão antes de mandar. O grupo sem uma pesquisa que o isole fica de fora, com o motivo.
- **No nads:** o botão **Dar F7 nos zerados** aparece no fim do Replicar do ano anterior e embaixo do "Ver o razão" do "Corrigir no Alterdata pelo robô". Ele mostra a prévia dos grupos e pede o ok. Depois, puxe o razão de novo para conferir a coluna "Status conciliação".
- O código: `packages/core/src/tarefas/regras/f7NosZerados.ts`; o pedido é o `conciliar` de cada grupo.
- **O F7 linha a linha** (o Vitor, 09/12/2026: "pesquisa valor por valor, seleciona o lançamento, aperta F7, depois seleciona o pagamento, dá F7"; "não é para entrar no lançamento, só clicar em cima", "um clique só"). Quando nenhuma pesquisa isola o grupo, ele vai como `conciliar` com `itens: [{ data, valor, lado, linha }]` (até 40; a fila só aceita se os créditos e os débitos fecham exatos). Para cada item, o robô pesquisa o valor, dá **um clique** na linha e aperta F7, com Sim em cada pergunta. **Nunca abre o lançamento.** O cxGrid não se lê pelo UI Automation, então a `linha` é a posição entre as linhas que a pesquisa do valor mostra no período. O nads a conta no razão, que sai da mesma consulta e na mesma ordem, e só manda se for até a 12ª. **Nenhum F7 em linha já conciliada** (09/12/2026, depois que o Vitor corrigiu à mão a 21309 da 49). Cada pedido de F7 leva cada linha com o status do razão ("Não conciliado" ou "Pendente"). O linha a linha leva a `linha`; o da pesquisa leva todas as linhas que a consulta mostra. A fila recusa o pedido inteiro se uma linha estiver conciliada ou sem status. Se o grupo tem parte conciliada, vão só as abertas, e elas têm de fechar sozinhas. O mês sem pesquisa só vai se nenhuma linha do mês estiver conciliada. Para conferir: o F7 de novo nas 8 linhas já conciliadas de 09 da 21309 não as desfez (razão QcX3, depois do pedido FQib). **O pagamento contra as provisões da data do mês dele** (a 49, a 21309, abril de 2026): o pagamento "ref <04/2026>" de 20/05 (3.901,58) fecha com todas as provisões com data em 04, mesmo quando o histórico de uma diz outra competência (a de 8,34 de 30/04 diz <03/2026>; a de 663,84 de 31/05 diz <04/2026> e fica em maio). Só quando fecha exato e não há outro pagamento no mês. Maio (pagamento 4.724,61 contra 4.714,09) não fecha: fica aberto, é a pendência dos 10,52. **Valor repetido** (a 49, 21309, 09/12/2026: dois 202,56 em 30/09; o clique na 2ª linha caiu na 1ª e o F7 foi duas vezes no mesmo): cada linha vai com a `pesquisa` que só ela tem (um pedaço do histórico, o nome), para o clique ser na 1ª. Sem isso, o robô clica na 1ª e desce com a seta até a linha. **O mês inteiro não reusa linha de outro grupo:** o pagamento de 20/10 do grupo 09 não entra no mês 10; com uma linha assim no mês, o que sobra e zera vai linha a linha. **O F7 concilia a linha selecionada** (o Vitor: "a linha selecionada e F7"): não precisa da caixinha. ⚠️ Ainda não rodou num par real: o primeiro só quando avisarem.
- **F7 de 02 e 03 da 21601 da 49 (09/12/2026):** foi pelo "Dar F7 nos zerados", mês inteiro sem pesquisa (39 e 45 linhas). O razão mostrou "Conciliação manual" nas 84.
- **O mês inteiro que zera** (a 49, a 21601 de 02 e 03): as vendas do dia não têm "ref.", só a compensação do fim do mês tem "<02/2026>". Se as linhas não conciliadas de um mês somam exatamente zero, o grupo é o mês inteiro: vai o período do mês, **sem pesquisa**. O nads confere antes, no razão, que o período inteiro zera. Os grupos de dentro do mês saem, porque o do mês cobre. As linhas já conciliadas do mês levam o F7 de novo, o que não muda nada.
- **Primeiro F7 real (09/12/2026):** a 21601 da 49, ref. 06 (69,72), pelo botão "Dar F7" do "Ver o razão". O razão mostrou "Conciliação manual". O "Dar F7" manual aceita a pesquisa vazia: ele mostra as linhas do período inteiro e só manda com a soma exatamente zero.

## Rescisão (TRCT x Rescisões a pagar)

1. **Primeiro**, as verbas do TRCT que não estão na conta (com o valor). **Depois**, se a conta zera e, se não zera, por quê.
2. **Como ler o razão:** valor positivo é crédito (verba a pagar); negativo é débito (desconto, pagamento). O saldo de salário pode estar bruto, com as faltas num débito à parte; isso conta como lançado.
3. **Salário-família da rescisão faltando:**
   1. Procure o valor na **INSS a recolher** (21401), com o nome do funcionário.
   2. Se está lá contra a **Salários a pagar** (21301), olhe a Salários a pagar do funcionário no mês da rescisão (as linhas com a tag `<mm/aaaa>`).
      - **Não zera**, e sobra justo esse valor: abra o lançamento (duplo clique) e **troque a credora** para Rescisões a pagar.
      - **Zera** (ou o valor não está lá): **lançamento novo**, D INSS a recolher (em cima) / C Rescisões a pagar (embaixo), no **último dia do mês da rescisão**, com o histórico "Pelo valor do salário família em rescisão <mm/aaaa> NOME".
   3. Se faltar salário-família na **folha** (não na rescisão): D INSS a recolher / C Salários a pagar.
4. **O pagamento é o líquido do TRCT.**
   - Pelo **caixa** e diferente: altere o lançamento para o líquido.
   - Pelo **banco**: não mexa em nada, só relate.
5. **Lote (desde 04/12/2026):** tudo o que o robô lança ou importa vai no lote **"MOVIMENTO [ano]" já existente** (o ano da data do lançamento), pesquisado pela lupa do lote e escolhido com **duplo clique na linha** depois de pesquisar (07/12/2026). Nunca criar lote: o "IMPORTAÇÃO NADS" e o "LANCAMENTOS DO NADS" saíram (criaram vários lotes). Sem o MOVIMENTO do ano, o robô para e avisa. Depois de gravar, Atualizar e conferir.

O caso que ensinou (363, 03/12/2026): o salário-família de 49,53 faltava e o pagamento estava 840,11 contra o líquido de 406,35. Depois das duas correções, a conta zerou e foi conciliada.

## ICMS antecipação pago pelo banco

Ensinado em 03/12/2026, na 363. O DAE pago no banco às vezes entrou como D Caixa / C banco ("DÉB.CONV.ORGÃOS GOV."). Na Consulta de Movimentos do banco, troque **só a devedora** para a ICMS Antecipação a pagar (na 363, 21614), com o `editarDebito`:
- **Histórico:** "Pagamento de ICMS Antecipacao ref. mm/aaaa DAE <número do DAE>", com o padrão vazio.
- **Documento:** o número do DAE. O campo aceita 13 caracteres, então vão só os dígitos, sem os "00" do começo (00.330817303-25 vira 33081730325), como o escritório já escreve na 21614.
- **Onde achar o valor:** o DAE consolidado da SEF-MG (o Vitor manda o PDF) traz o número, o total e o vencimento. Procure o total nos razões dos bancos.

A provisão é D ICMS Antecipação (34013) / C 21614 no último dia do mês, com o histórico "Pelo valor de ICMS antecipação à recolher <DAE>". Cada guia (provisão + pagamento) que zera recebe o F7, com o número do DAE na pesquisa.

## Depreciação faltando no balancete

**Sinal:** as contas de **Depreciação Acumulada (-)** movimentam e a despesa de depreciação do grupo 3 não; as linhas estão sem contrapartida ou com uma que não fecha.

1. Pegue no balancete **todas** as contas acumuladas que movimentaram.
2. Ache a conta de depreciação do **grupo 3** da empresa: na 363, 32007 "Depreciacao"; em outra, procure "deprecia" no grupo 3.
3. Para cada acumulada, faça o "alterar lançamento em lote": `contrapartida` = a do grupo 3, `contrapartidaNome: 'deprecia'`.
4. Confira o balancete de novo.

## Depreciação do ano que falta (sem a rotina do Alterdata)

Ensinado em 03/12/2026, na 237, que não tinha depreciação em 2026. O Vitor pediu para repetir os lançamentos do ano anterior até dezembro, importar e conferir. Os passos:
1. **Puxar os razões** das acumuladas (dá para pedir vários anos de uma vez) e ver, por bem, o valor do último mês. Os bens são as parcelas de cada mês.
2. **Montar a planilha** no padrão de importação (10 colunas, data na coluna D), com:
   - D despesa de depreciação (na 237, 31401) / C acumulada;
   - o último dia de cada mês;
   - o histórico "Pelo valor de depreciação <mm/aaaa>", sem código.
3. **Importar** pelo pedido `importar`, no lote "MOVIMENTO [ano]" (o já existente; o robô nunca cria outro).
4. **Conferir:** razões de novo, com cada mês igual ao esperado, e a despesa com o total.
- **Antes de repetir**, confira se o bem não passa do custo. Bem já todo depreciado (na 237, as máquinas desde 05/2023) não entra.
- **Conta parada há anos** (na 237, Veículos desde 11/2021): não repita, pergunte ao Vitor.
- **Só faz se o ano anterior teve** (Vitor, 14/12/2026, regra para todas): o bem só recebe depreciação no ano se teve depreciação no ano anterior. Todo veículo com depreciação em 2025 pode ter a de 2026; o que não teve em 2025 não recebe. "vc so faz depreciacao, se no ano anterior tiver, entao todos os veiculos que tem depreciacao 2025, vc pode fazer, se nao tiver, vc nao faz."
- **Teto de 50% no veículo** (mesmo dia): o veículo é depreciado só até 50% do valor total, para não ficar todo depreciado e não dar ganho de capital quando for vendido. Antes de lançar, some a acumulada do veículo: se já chegou a 50% do custo, não lança mais; se falta menos que um ano, lança só até completar os 50% (o último mês com o resto). "depreciamos ate 50% o veiculo, entao se tiver que fazer depreciacao verifica se o veiculo nao atingiu 50%".

## ICMS normal pelas guias (DAE) que o Vitor manda

Ensinado em 04/12/2026, na 237: "vai na conta de ICMS e só replica com essas provisões do zip".
1. **Provisão:** nos meses que têm guia e nada lançado na ICMS a Recolher, lance a provisão pelo valor da guia, sem multa: D (-) ICMS sobre vendas / C ICMS a Recolher, no último dia do mês, com o número do DAE no histórico e no Documento. Mês que já tem provisão não se mexe.
2. **Pagamento:** procure o valor pago (com multa e juros) nos bancos. O de costume é "PG ORG GOV" ou "Impostos … SECRET. FAZENDA MG" lançado como D Caixa / C banco. Troque só a devedora para a conta do ICMS (`editarDebito`), com o histórico "Pago ICMS ref. <mm/aaaa> conforme DAE <número> quitado." e o DAE no Documento.
3. **Multa e juros da guia:** veja "Multa e juros de guia paga", no começo deste arquivo (09/12/2026): nunca contra a conta do imposto.
4. **Conferir e F7:** confira e dê F7 em cada guia que zera, pesquisando o número do DAE.
5. **Guia repetida no mesmo mês (o "recálculo"):** vale a que foi paga, que é a do valor que aparece no banco.

## Conta de consumo paga pelo banco direto na despesa (energia, água, internet)

Ensinado em 04/12/2026, na 237 (energia). A nota está provisionada na "… a pagar" (D despesa / C a pagar), e o pagamento do banco foi lançado direto na despesa (D despesa / C banco), duplicando a despesa. Correção:
- Na Consulta do banco, troque **só a devedora** de despesa para a "… a pagar" (`editarDebito`). O banco fica.
- **Histórico:** "Pagamento de energia elétrica ref. MM/AAAA fatura nº <título>", com o número do título no Documento.
- **Como casar o pagamento com a fatura:** pelo valor. O mês de referência é o da provisão.
- **Depois, confira a "a pagar".** Se a mesma fatura também tiver um pagamento pelo Caixa, ele está repetido; pergunte ao Vitor antes de mexer.

## Importação que entrou errada

Ensinado em 03/12/2026, quando o dissídio da 237 entrou com o histórico em dobro. Não corrija lançamento por lançamento. Na Consulta de Movimentos:
1. Filtre pela **hora da importação**: na seção "Informações do lançamento" aparecem a data e a hora da inclusão e "Importação modelo personalizado".
2. **Exclua em bloco** os lançamentos daquela importação.
3. **Importe a planilha corrigida.**
4. Confira de novo.

Corrigir um por um (`editarDebito`) só vale para poucos lançamentos soltos.

## Esperando o cliente

**363, aplicação BB [11001] credora:** só há resgates. Espere os extratos das aplicações; depois o Vitor manda o layout do BB e ensina o lançamento (exportar para planilha e importar no Alterdata).

## Dissídio na folha (razão da Salários a pagar 21301)

Ensinado em 03/12/2026, com a 237, folha de dissídio 06/2026. A partir da **Folha de Pagamento Analítica** (PDF do DP), o razão da 21301 sai pronto com `node robo/razao-dissidio.mjs "<folha.pdf>" ["<outra folha.pdf>" ...]`. Vários meses saem juntos numa planilha só, em ordem de data, gravada ao lado do PDF. Junto sai a **IMPORTACAO DISSIDIO** (com o histórico escrito por inteiro e **sem código**: com o código, o Alterdata junta o texto padrão com o nosso): o padrão de importação do Alterdata, a Importação Personalizada - Excel, com 4 linhas em branco, 10 colunas e a data na coluna D. Os lançamentos são, por funcionário:
- **Verbas** (C 21301 / D Folha de Pagamento 30012), no último dia do mês da folha, somadas por tipo, com um histórico para cada:
  - salário base 93256;
  - 2a parcela do 13º 93257;
  - periculosidade 10127;
  - quebra de caixa 96311;
  - salário base e DSR horista 91360;
  - arredondamento 91927.
- **INSS do dissídio** (eventos 925 e 926 somados): D 21301 / C INSS a recolher (91003), histórico 00120.
- **Líquido pago:** D 21301 / C Caixa 10101, no dia 5 do mês seguinte (`--pagamento DD/MM/AAAA` muda a data), histórico 00033.
- **Conferência:** verbas − INSS − líquido = 0 por funcionário. Uma verba que não esteja na tabela do gerador não entra: vai para as pendências, e o Vitor diz a conta.

## Distribuição de lucros

Lida em 07/12/2026 no razão da Lucros a distribuir da 287 (22001), de 01 a 09/2026: é como o escritório lançava. O pagamento mudou: veja "Lucro que está no extrato". São dois lançamentos por sócio, com o nome do sócio no histórico:

1. **Distribuição:** D Lucros/Prejuízos Acumulados (26501) / C Lucros a distribuir (22001), histórico 92032, "Pelo valor de Lucros á distribuir <SÓCIO>".
2. **Pagamento:** D Lucros a distribuir (22001) / C Caixa (10101), histórico 92033, "Pagamento de lucros distribuidos <SÓCIO>".

- **De onde sai o valor (Vitor, 07/12/2026):** do **Fiscal › REINF › Movimento de pagamentos/créditos**, o relatório do mês (rotina `lucrosReinf`). Não tire a provisão do extrato: nem sempre os lucros aparecem lá. Vale só a natureza **12001, Lucros e dividendos**; a 13002 é aluguel.
- **Na 287 o REINF vem por trimestre:** os lucros de 04 a 06/2026 estão na referência **07/2026** e os de 07 a 09 na **10/2026**. A data do lançamento é a do **Fato gerador**, não a da referência. Conferido em 07/12/2026: 75.200,00 + 168.000,00 = 243.200,00, igual à 22001, data por data.
- **Lucro que está no extrato (Vitor, 07/12/2026: "se tiver no banco, você não lança caixa, você troca o lançamento do banco"):** não lance o pagamento pelo Caixa. No lançamento do banco, troque só a devedora, de Caixa (10101) para Lucros a distribuir (`editarDebito`); o banco não muda. Fica D Lucros a distribuir / C Banco, e a provisão (passo 1) continua igual. **O histórico também muda:** "Pagamento de lucros distribuidos ref. MM/AAAA NOME DO SOCIO" (Vitor), no lugar do texto do extrato. O pagamento pelo Caixa (passo 2) é só para o lucro que não está no banco. Antes de lançar, procure no extrato o valor e a data do REINF.
- **Data:** em geral as duas no mesmo dia. Em 09/2026 a distribuição foi em 01 e 02/09 e o pagamento, somado, em 30/09.
- **Conferência:** a Lucros a distribuir tem de zerar.
- **Na 175:** Lucros a distribuir é a 21210 e, de março a setembro (menos junho), o pagamento está contra a 34140, Adiantamentos aos Sócios (lido em 07/12/2026, só consulta).
- **Como lançar:** até 3 lançamentos, na mão (`inserir`, quase 1 min cada); de 4 em diante, planilha importada no lote MOVIMENTO [ano].
- **Mês que ainda não está no REINF:** perguntar ao Vitor. Em 07/12/2026 ele mandou lançar outubro da 287 pelo extrato (01/10, 45.000,00 por sócio, lote 00381); conferir com a referência 01/2027 quando sair.
- **Outras empresas:** as contas pelo nome no plano de cada uma. 175: 26501 e 21210. 237: 25902 e 21405 (Dividendos Propostos a Pagar). Nelas só o balancete foi visto; a conta que paga não foi conferida.

## FGTS e INSS a recolher que não zeram (Contabilização da Folha)

Visto em 09/12/2026, na 49, com o ok do Vitor em cada lançamento. Puxe o razão da 21310 (FGTS) e da 21309 (INSS) até o fim do período e compare, mês a mês, a provisão da folha com a guia paga.
- **Guia paga pelo banco lançada contra o Caixa:** troque **só a devedora**, de Caixa para a conta do imposto (`editarDebito`); o banco não muda. Na 49: 18/09, 788,35, ficou D 21310 / C 10502.
- **Provisão menor que a guia (FGTS):** lance o complemento no último dia do mês, no lote MOVIMENTO [ano]: D FGTS da folha (na 49, 30004) / C FGTS a recolher, histórico "Pelo valor de complemento de FGTS a recolher s/ folha <MM/AAAA>, conforme GFD quitada." Na 49: 31/08, 143,30.
- **GILRAT (RAT) de um mês que faltou:** lance igual aos outros meses, D GILRAT (na 49, 31118) / C INSS a recolher, no último dia do mês. Na 49: 30/04, 445,00.
- **Diferença pequena que sobra** (na 49, 10,52 de 05 no INSS): não invente lançamento; diga ao Vitor.

## Honorários contábeis em dobro (nota do Fiscal + provisão na mão)

Visto e corrigido em 09/12/2026, na 49 (31113 Honorários e 21403 Honorários a pagar), com o ok do Vitor. De 01 a 06/2026 o mesmo honorário entrou duas vezes:
- pela nota de serviço do Fiscal (lanç. 00106, histórico "… a pagar - 0026000000xxxx - NILMA DIAS OLIVEIRA - ME"), muitas vezes com um pagamento pelo **Caixa** no mesmo dia;
- por uma provisão na mão (histórico "… a pagar 13xxx"), paga pelo **Bradesco** com o mesmo número 13xxx.
De 07/2026 em diante só a nota do Fiscal, paga pelo Bradesco no dia 15 do mês seguinte, que é o certo. Correção: apagar as provisões feitas à mão dos meses que já têm a nota do Fiscal e os pagamentos pelo Caixa, sem mexer no banco. O mês sem nota no Fiscal (na 49, março) fica com a provisão feita à mão. Na 49 foram 9 exclusões (`excluirVarios` com `conta: '21403'`, até 5 itens por pedido, cada um com data, valor, débito, crédito e o número do título na `pesquisa`). Depois puxe o razão da 31113 no Revisar e confira. Nunca apague sem o ok do Vitor.
- **Nota de serviço repetida no Fiscal** ("3176" e "2600000003176", o mesmo dia e valor): a Conferência mostra uma como faltando. Ela sai quando os Tomados forem importados de novo (correção da 66, 0.1.226).

## Conferência fiscal: contas de consumo

- **CFOP 1949 da Copasa** (água): vai para Água e Esgoto, não para "Não vai" (Vitor, na 49).
- **O razão do robô vem até o fim do mês seguinte:** a Conferência fiscal ignora a sobra depois do período, desde a versão 0.1.221. Uma compra de 06/11 no razão de 01 a 10 não é mais "A mais".

## Lançamento automático dos serviços tomados (Vitor, 16/12/2026)

Todos os serviços tomados levam o lançamento automático **527**, menos os da **NILMA DIAS**, que são honorários contábeis. Vale para as outras empresas também (os códigos são conferidos em cada uma).

- Sem o lançamento automático, a nota **não é exportada** para o Contábil, e o robô não acusa erro: confira o relatório de tomados do Fiscal (coluna "Lanc Cont. Valor Documento" e "Exp. Wcont.").
- A troca é no Fiscal: ISS, Receitas e Deduções › ISS Tomador › período › Filtrar (tirando a NILMA DIAS) › marcar › **Editar** › "Lanc. Cont. Vl. Documento" › 527 › Adicionar › Aplicar. O robô ainda não faz essa troca; em 16/12 o Vitor fez na mão.
- Depois da troca, importar os tomados (não precisa desmarcar o que nunca foi exportado) e liberar o lote.

## Lote com débito diferente do crédito (Vitor, 16/12/2026)

- Olhar dentro do lote e ir na raiz: somar as linhas até bater com a diferença.
- Lado **em branco**, ou com um nome estranho sem código de conta: pôr a **Caixa (10101)** nele e liberar o lote. "Caso aconteça de novo, jogue caixa."
- **Não preencher a conta no cadastro do lançamento automático**: o lado em branco é conta variável (nas coisas a prazo entra a do cliente ou fornecedor); com a conta no cadastro, fica só aquela.
- Avisar quando o Caixa deixar o fornecedor devedor (a baixa sem o crédito da compra) ou quando o lançamento ficar ao contrário de um recebimento.
- **Lote aberto não deixa alterar:** com o lote aberto e sem liberar, o lançamento fica "em uso" e o duplo clique na consulta só dá "Informação". Liberar o lote (nunca Fechar) antes de alterar pela consulta, ou alterar dentro do próprio lote (duplo clique no lançamento) e liberar.

## Cliente credor: recebimento no Caixa que já está no banco (Vitor, 21/12/2026)

"Tem vez que já tá conciliado com o banco, mas às vezes o Alterdata ou o usuário cria um lançamento no Caixa, por não ter identificado no banco, mas às vezes tá lá."

- Cliente credor: compare os recebimentos **D Caixa (10101) / C cliente** com os **D banco / C cliente** da mesma venda.
- O do banco fica. O do Caixa repetido sai, sem perguntar.
- Apague com um `excluirVarios` por cliente, filtrando pelo CNPJ no período todo. Antes, puxe o Caixa com o mesmo filtro e confira que ele pega só os repetidos.
- Na 429, em 12/2026: NIVALMAG, VITORIALUZ, ESEC e RAPEEDO. A venda de 50,00 da RAPEEDO foi recebida no Itaú e duas vezes no Caixa; os dois do Caixa saíram.

## Cliente credor = pagamento a mais (Vitor, 21/12/2026)

Antes de mexer num cliente credor:
- **Recebimento em dobro:** veja a seção acima.
- **Nota à vista contra o Caixa:** a venda pode ter entrado D Caixa (10101) / C Vendas em vez de D cliente. Troque só a devedora para a conta do cliente. Com o fornecedor é igual: a nota contra o Caixa em vez do fornecedor.
- **Saldo anterior:** sempre olhe. O recebimento de 2026 pode pagar uma venda de 2025; acerte só o que é de 2026.

Dá como certo quando o cliente **zera** ou fica **devedor**.

## Cupom fica no Caixa (22/12/2026)
O Vitor: "cupom sempre fica caixa!". A venda por cupom não sai do Caixa (10101) para o cliente. A nota 5929, que só junta cupons, não se lança nem se passa para o cliente. A 5656 com o CNPJ do cliente é nota dele, a prazo.

## F7 de conta grande em partes (22/12/2026)
Conta com mais de 1.500 linhas (a PREFEITURA da 429): o `refazerF7` vai em pedidos por período, cada um com até 1.500 linhas e a `referencia` "parte N" (a soma do pedaço em centavos, com sinal). As partes juntas têm de somar zero, e o razão exportado no fim confirma.

## As 5 decisões da 309 (Vitor, 22/12/2026: "Aplicar as 5")
- **Simples Nacional não tem ICMS a Recuperar (309: 12501):** o crédito volta para a conta de compras de cada nota, e a conta zera.
- **Devolução que deixa o cliente credor:** vai contra o Caixa (10101), como as outras devoluções dele.
- **Transferência a fornecedor lançada no Caixa que não bate com nota:** vai para o Adiantamento a fornecedor (309: 12402) e baixa nota a nota.
- **Sócio:** o que ele recebe é Lucros a distribuir (conferir com o REINF antes de lançar); o que ele põe na empresa é empréstimo de sócio.
- **Empréstimo a funcionário:** Adiantamento a funcionários (309: 12001), que baixa com o desconto na folha.

## Boleto do banco "sem nota" (30/12/2026, a 389)

O pagamento do banco que ficou contra o Caixa (10101) quase sempre tem nota. Antes de deixar como pendência:

1. **Procurar a nota no Drive** (título com o número da nota) e ler as duplicatas do XML ou do DANFE: número, vencimento e valor de cada parcela.
2. **Somar as notas do mesmo vencimento.** Um boleto da ARCOM (26636) pagava quatro notas de uma vez, na vírgula (25/06/2026, 7.991,67).
3. **Medir os juros por dia.** O mesmo fornecedor cobra sempre a mesma taxa: na MARTINS (21845) era 0,45% ao dia, e os quatro boletos fecharam com 3, 7, 13 e 43 dias de atraso. O excesso vai para Juros e Multas (35006).
4. **Pix antes da nota:** a ARCOM passou a receber dois dias antes de emitir (a nota traz a forma de pagamento 17, Pix). Vai para Adiantamentos a Fornecedores (12201) e baixa na data da nota, senão o fornecedor fecha o dia devedor.
5. **Boleto que é a soma de baixas já feitas pelo Caixa não é pendência:** o banco entrou no Caixa e o Caixa pagou a nota. Está certo como está; só se divide o pedaço das notas que continuam abertas.
6. **Conferir o CNPJ e o nome inteiro:** DIGITEC ELETRONICA (24490, o fornecedor) não é a DIGITEC COP E INFO, que só troca transferências com a empresa.
