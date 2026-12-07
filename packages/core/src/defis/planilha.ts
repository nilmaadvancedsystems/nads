// Preenche a planilha da DEFIS do escritório (o modelo .xlsx dele, com as abas DRE, Distribuição de Lucro e DEFIS) com a
// apuração do razão, sem mexer nas fórmulas nem no desenho. TODA célula digitada é limpa antes de preencher, inclusive os
// nomes e percentuais dos sócios: o modelo pode vir preenchido de outra empresa, e nada dela pode passar para esta. O que
// não sai do razão (PGDAS-D, sócios) fica em branco. Sem as notas do Fiscal, o quadro de entradas e saídas e as
// duplicatas saem do contábil; as duplicatas estimadas ficam em LARANJA. A aba "Conferir" mostra de onde cada número saiu.
import type { Cell, Worksheet } from 'exceljs';
import { COLUNAS_DA_DRE, type ApuracaoDaDefis, type DestinoDaConta } from './apurar';
import { COLUNAS_DE_DUPLICATA, LINHAS_DAS_ENTRADAS, LINHAS_DAS_SAIDAS, type ApuracaoDoFiscal, type Entrada, type Saida } from './fiscal';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const REAIS = '"R$" #,##0.00';
const normal = (s: string) => s.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();

const temFormula = (c: Cell) => !!(c.formula || (c.value && typeof c.value === 'object' && ('formula' in c.value || 'sharedFormula' in c.value)));
/** só escreve onde não há fórmula */
function por(aba: Worksheet | undefined, endereco: string, valor: string | number | Date | null) {
  if (!aba) return;
  const c = aba.getCell(endereco);
  if (!temFormula(c)) c.value = valor;
}
const linhas = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);

/** o nome da coluna, para a aba Conferir */
const nomeDoDestino = (d: DestinoDaConta | null) => COLUNAS_DA_DRE.find(c => c.id === d)?.rotulo ?? '—';

/**
 * `fiscal`: a apuração das notas, quando houver; sem ela vale o que o contábil sabe. `manterSocios`: o modelo é desta
 * mesma empresa, então os nomes, os percentuais e o CNPJ dele ficam; sem dizer, vale o nome escrito na aba DEFIS.
 */
export async function preencherPlanilhaDaDefis(modelo: ArrayBuffer | Uint8Array, apuracao: ApuracaoDaDefis, dados: { empresa: string; cnpj?: string; fiscal?: ApuracaoDoFiscal; manterSocios?: boolean; observacoes?: readonly string[]; dezembroAnterior?: { comercio: number; servico: number } }): Promise<Uint8Array<ArrayBuffer>> {
  const modulo = await import('exceljs');
  const ExcelJS = modulo.default ?? modulo;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(modelo as ArrayBuffer);
  const dre = wb.getWorksheet('DRE');
  const defis = wb.getWorksheet('DEFIS');
  const lucro = wb.getWorksheet('Distribuição de Lucro');
  // o cabeçalho tem de ser o esperado, senão os números iriam para a coluna errada
  const fora = dre ? COLUNAS_DA_DRE.filter(c => normal(String(dre.getCell(c.letra + '2').value ?? '')) !== normal(c.rotulo)) : [];
  if (!dre || !defis || fora.length) throw new Error('Esta planilha não é o modelo da DEFIS' + (fora.length ? ': a coluna ' + fora[0].letra + ' devia ser ' + fora[0].rotulo : '.'));

  const { ano } = apuracao;
  const semTipo = (s: string) => normal(s).replace(/\b(LTDA|ME|EPP|EIRELI)\b/g, '').replace(/[^A-Z0-9]/g, '');
  const manterSocios = dados.manterSocios ?? (!!semTipo(dados.empresa) && semTipo(String(defis.getCell('G6').value ?? '')) === semTipo(dados.empresa));
  // 1. limpar tudo o que é digitado
  for (const l of [...linhas(2, 8), ...linhas(11, 14), ...linhas(17, 20)]) por(dre, 'C' + l, null);
  for (const l of linhas(3, 14)) for (const c of COLUNAS_DA_DRE) por(dre, c.letra + l, null);
  por(defis, 'C21', null);
  por(defis, 'F21', null);
  for (const l of linhas(16, 27)) for (const c of ['F', 'H', 'R', 'T']) por(lucro, c + l, null);
  if (!manterSocios) {
    ['D36', 'H36', 'L36', 'P36', 'T36', 'X36'].forEach(c => por(lucro, c, 0));
    ['B36', 'F36', 'J36', 'N36', 'R36', 'V36'].forEach((c, i) => por(lucro, c, 'Sócio ' + (i + 1)));
    ['B39', 'N39', 'B46', 'N46', 'B53', 'N53'].forEach((c, i) => por(lucro, c, 'Sócio ' + (i + 1)));
  }

  // 2. os títulos e os meses do ano
  por(dre, 'D1', 'DRE - ' + dados.empresa + ' - JANEIRO A DEZEMBRO ' + ano);
  por(defis, 'G2', 'DEFIS / ' + ano);
  por(defis, 'G6', dados.empresa);
  por(lucro, 'G1', 'DISTRIBUIÇÃO DE LUCROS SIMPLES NACIONAL - ' + ano);
  por(lucro, 'D8', 'EMPRESA: ' + dados.empresa);
  if (dados.cnpj || !manterSocios) por(lucro, 'D10', 'CNPJ: ' + (dados.cnpj ?? ''));
  const dia = (a: number, mes: number) => new Date(Date.UTC(a, mes, 1));
  const porData = (aba: Worksheet | undefined, endereco: string, d: Date) => { if (aba?.getCell(endereco).value instanceof Date) por(aba, endereco, d); };
  linhas(0, 11).forEach(i => {
    porData(dre, 'D' + (3 + i), dia(ano, i));
    porData(dre, 'E' + (20 + i), dia(ano, i));
    for (const c of ['B', 'N']) porData(lucro, c + (16 + i), dia(ano, i - 1));
    for (const c of ['D', 'P']) porData(lucro, c + (16 + i), dia(ano, i));
  });

  // 3. preencher
  apuracao.meses.forEach((m, i) => {
    if (apuracao.mesesSemDados.includes(ano + '-' + String(i + 1).padStart(2, '0'))) return;
    for (const c of COLUNAS_DA_DRE) if (c.doRazao || m[c.id]) por(dre, c.letra + (3 + i), m[c.id]);
  });
  por(dre, 'C17', apuracao.caixaInicial);
  por(dre, 'C18', apuracao.capitalRecebido);
  por(dre, 'C19', apuracao.bancoInicial);
  por(dre, 'C20', apuracao.emprestimosRecebidos);
  por(defis, 'C21', apuracao.estoqueInicial);
  por(defis, 'F21', apuracao.estoqueFinal);
  const { fiscal } = dados;
  // o serviço tomado costuma não estar no livro do Fiscal: aí vale o do contábil
  const quadro = fiscal ? { ...fiscal, entradas: { ...fiscal.entradas, servico: fiscal.entradas.servico || apuracao.contabil.entradas.servico } } : apuracao.contabil;
  for (const [tipo, l] of Object.entries(LINHAS_DAS_ENTRADAS)) por(dre, 'C' + l, quadro.entradas[tipo as Entrada]);
  for (const [tipo, l] of Object.entries(LINHAS_DAS_SAIDAS)) por(dre, 'C' + l, quadro.saidas[tipo as Saida]);
  const letraDe = (id: string) => COLUNAS_DA_DRE.find(c => c.id === id)!.letra;
  if (fiscal?.temColunas) {
    fiscal.duplicatas.forEach((m, i) => { for (const id of COLUNAS_DE_DUPLICATA) por(dre, letraDe(id) + (3 + i), m[id]); });
  } else {
    apuracao.contabil.duplicatas.forEach((m, i) => {
      for (const id of COLUNAS_DE_DUPLICATA) {
        if (!m[id]) continue;
        const celula = dre.getCell(letraDe(id) + (3 + i));
        por(dre, letraDe(id) + (3 + i), m[id]);
        // o estilo é copiado: as células do modelo dividem o mesmo objeto
        celula.style = { ...celula.style, font: { ...celula.style.font, color: { argb: 'FFE26B0A' } } };
      }
    });
  }
  // o faturamento da distribuição de lucro, pela competência (a linha 16 é dezembro do ano anterior)
  if (dados.dezembroAnterior) { por(lucro, 'F16', dados.dezembroAnterior.comercio); por(lucro, 'R16', dados.dezembroAnterior.servico); }
  const faturamento = fiscal?.faturamento ?? apuracao.contabil.faturamento;
  for (let i = 0; i < 11; i++) {
    if (!fiscal && apuracao.mesesSemDados.includes(ano + '-' + String(i + 1).padStart(2, '0'))) continue;
    por(lucro, 'F' + (17 + i), faturamento.comercio[i]);
    por(lucro, 'R' + (17 + i), faturamento.servico[i]);
  }

  // 4. a conferência
  const velha = wb.getWorksheet('Conferir');
  if (velha) wb.removeWorksheet(velha.id);
  const conf = wb.addWorksheet('Conferir');
  conf.columns = [{ width: 12 }, { width: 46 }, { width: 34 }, ...MESES.map(() => ({ width: 13 })), { width: 15 }];
  const titulo = (t: string) => { conf.addRow([t]).font = { bold: true, size: 12 }; };
  const cabeca = () => { conf.addRow(['Código', 'Conta', 'Coluna', ...MESES, 'Total']).eachCell(c => { c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDD9C4' } }; }); };
  const linha = (rotulo: [string | number, string, string], meses: number[]) => {
    const r = conf.addRow([...rotulo, ...meses.map(v => v || null), meses.reduce((s, v) => s + Math.round(v * 100), 0) / 100]);
    for (let c = 4; c <= 16; c++) r.getCell(c).numFmt = REAIS;
  };
  const soma = (contas: readonly { meses: number[] }[]) => MESES.map((_, i) => contas.reduce((s, c) => s + Math.round(c.meses[i] * 100), 0) / 100);
  if (!fiscal) {
    conf.addRow(['Sem as notas do Fiscal: as compras e vendas vieram do contábil, e as duplicatas em laranja são estimativa (mês do lançamento, não do vencimento).']);
    conf.addRow([]);
  }
  const semColuna = apuracao.contas.filter(c => !c.destino && c.total);
  if (semColuna.length) {
    titulo('1. Para decidir: pagamentos que não entraram em coluna nenhuma');
    cabeca();
    for (const c of semColuna) linha([c.reduzida, c.descricao, '—'], c.meses);
    conf.addRow([]);
  }
  titulo('2. De onde veio cada coluna');
  cabeca();
  const ordem = (d: DestinoDaConta | null) => COLUNAS_DA_DRE.findIndex(x => x.id === d);
  for (const c of apuracao.contas.filter(c => ordem(c.destino) >= 0 && c.total).sort((a, b) => ordem(a.destino) - ordem(b.destino))) {
    linha([c.reduzida, c.descricao, nomeDoDestino(c.destino) + (c.base === 'lancado' ? ' (pela despesa)' : '')], c.meses);
  }
  conf.addRow([]);
  titulo('3. Pagamentos que não somam em coluna (só para conferir)');
  cabeca();
  // os fornecedores numa linha só: as compras já estão nas duplicatas
  linha(['', 'Pago a fornecedores', fiscal?.temColunas ? 'Já está nas duplicatas (Fiscal)' : 'Ver as duplicatas'], apuracao.fornecedores);
  linha(['', 'Adiantamentos e contas já contadas pela despesa', 'Contam em outra linha'], soma(apuracao.contas.filter(c => c.destino === 'fora')));
  linha(['', 'Parcelas de empréstimo', 'A planilha não tem coluna'], apuracao.emprestimosPagos);
  linha(['', 'Partida múltipla não repartida', 'Conferir no razão'], apuracao.naoRepartido);
  const noBalancete = apuracao.saldoNoBalancete;
  if (noBalancete) {
    conf.addRow([]);
    titulo('4. Saldo no balancete de ' + noBalancete.competencia.slice(5) + '/' + noBalancete.competencia.slice(0, 4) + ' (para comparar com o CAIXA da aba DEFIS)');
    for (const [rotulo, v] of [['Caixa', noBalancete.caixa], ['Bancos e aplicações', noBalancete.banco], ['Total', Math.round((noBalancete.caixa + noBalancete.banco) * 100) / 100]] as const) {
      conf.addRow(['', rotulo, v]).getCell(3).numFmt = REAIS;
    }
  }
  const reais = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const avisos = [
    ...apuracao.avisos,
    ...(apuracao.mesesSemDados.length ? ['Meses sem balancete: ' + apuracao.mesesSemDados.join(', ')] : []),
    ...(fiscal?.comprasSemDuplicata ? ['Compras sem duplicata no Fiscal (entraram como à vista, no mês da nota): ' + reais(fiscal.comprasSemDuplicata)] : []),
    ...(fiscal?.foraDoQuadro.length ? ['CFOP fora do quadro: ' + fiscal.foraDoQuadro.map(f => f.cfop + ' (' + reais(f.valor) + ')').join(', ')] : []),
    ...(dados.observacoes ?? []),
  ];
  if (avisos.length) { conf.addRow([]); titulo('Avisos'); avisos.forEach(a => conf.addRow(['', a])); }

  // 5. a fórmula guarda o último resultado: apagar todos (são os números do modelo) e pedir o recálculo ao abrir
  wb.eachSheet(aba => aba.eachRow(r => r.eachCell(c => { if (temFormula(c)) delete (c.model as { result?: unknown }).result; })));
  wb.calcProperties.fullCalcOnLoad = true;

  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
