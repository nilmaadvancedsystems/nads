// A planilha da DEFIS em branco, montada aqui no formato do modelo do escritório (07/12/2026: "a pessoa vai pesquisar a
// empresa e vai ter la a planilha no formato nads e vai poder baixar em excel"): as abas DRE, Distribuição de Lucro e DEFIS,
// com as mesmas células e fórmulas. Nenhum arquivo de cliente entra no repositório. Uma diferença de propósito: no modelo
// de papel o sócio 6 em outubro pegava o lucro de setembro (T58); aqui cada mês pega o seu.
import type { Cell, Workbook, Worksheet } from 'exceljs';
import { COLUNAS_DA_DRE } from './apurar';

const REAIS = '"R$" #,##0.00;-"R$" #,##0.00;"–"';
/** o título (a cor da casa, com letra branca), o cabeçalho, os rótulos e os totais */
const VINHO = 'FF9A2A2F';
const CABECA = 'FFF6E3C5';
const ROTULO = 'FFF7F2EA';
const TOTAL = 'FFEDEDED';
const LINHA = 'FFD6CFC4';
const MES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
/** as colunas dos meses nos blocos da aba de lucros */
const DE_DOIS_EM_DOIS = ['B', 'D', 'F', 'H', 'J', 'L', 'N', 'P', 'R', 'T', 'V', 'X'];

const fina = { style: 'thin' as const, color: { argb: LINHA } };
const borda = { top: fina, left: fina, bottom: fina, right: fina };

type Valor = string | number | Date | { formula: string };
function por(aba: Worksheet, endereco: string, valor: Valor | null, extra: { negrito?: boolean; fundo?: string; cor?: string; tamanho?: number; formato?: string; centro?: boolean } = {}): Cell {
  const c = aba.getCell(endereco);
  if (valor !== null) c.value = valor;
  c.style = {
    border: borda,
    font: { name: 'Calibri', size: extra.tamanho ?? 11, bold: !!extra.negrito, ...(extra.cor ? { color: { argb: extra.cor } } : {}) },
    ...(extra.fundo ? { fill: { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: extra.fundo } } } : {}),
    ...(extra.formato ? { numFmt: extra.formato } : {}),
    alignment: { vertical: 'middle', wrapText: true, ...(extra.centro ? { horizontal: 'center' as const } : {}) },
  };
  return c;
}
const f = (formula: string) => ({ formula });
const titulo = (aba: Worksheet, de: string, ate: string, texto: string, centro = true) => {
  por(aba, de, texto, { negrito: true, fundo: VINHO, cor: 'FFFFFFFF', tamanho: 13, centro });
  aba.mergeCells(de + ':' + ate);
};

function abaDre(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('DRE', { views: [{ state: 'frozen', xSplit: 4, ySplit: 2 }] });
  aba.getColumn('A').width = 16;
  aba.getColumn('B').width = 4;
  aba.getColumn('C').width = 16;
  aba.getColumn('D').width = 14;
  for (const c of COLUNAS_DA_DRE) aba.getColumn(c.letra).width = 16;
  aba.getColumn('AL').width = 18;

  const rotulo = (linha: number, texto: string, valor: Valor | null = null, negrito = false) => {
    const fundo = negrito ? TOTAL : ROTULO;
    por(aba, 'A' + linha, texto, { negrito, fundo });
    aba.mergeCells('A' + linha + ':B' + linha);
    por(aba, 'C' + linha, valor, { formato: REAIS, negrito, ...(negrito ? { fundo } : {}) });
  };
  const secao = (linha: number, texto: string) => { por(aba, 'A' + linha, texto, { negrito: true, fundo: CABECA, centro: true }); aba.mergeCells('A' + linha + ':C' + linha); };
  secao(1, 'ENTRADA');
  ['COMPRA COMER.', 'USO E CONSUMO', 'CT-E', 'SERVIÇO', 'BEM ATIVO', 'DEVOL. VENDA', 'TRANSFERENCIA'].forEach((t, i) => rotulo(2 + i, t));
  rotulo(9, 'TOTAL', f('C2+C3+C4+C5+C6-C13'), true);
  secao(10, 'SAIDA');
  ['VENDA', 'SERVIÇO', 'DEVOL. COMPRA', 'TRANSFERENCIA'].forEach((t, i) => rotulo(11 + i, t));
  rotulo(15, 'TOTAL', f('C11+C12-C7'), true);
  secao(16, 'RESULTADO');
  ['CAIXA INICIAL', 'CAPITAL SOCIAL', 'CONTAS BANCO', 'EMPRESTIMO'].forEach((t, i) => rotulo(17 + i, t));
  rotulo(21, 'RECEITAS', f('C15'));
  rotulo(22, 'DESPESAS', f('AL15'));
  rotulo(23, 'TOTAL', f('SUM(C17+C18+C19+C21+C20-C22)'), true);

  // à esquerda: no meio de 34 colunas o título ficaria fora da vista
  titulo(aba, 'D1', 'AL1', 'DRE - JANEIRO A DEZEMBRO ' + ano, false);
  const cabeca = { negrito: true, fundo: CABECA, centro: true };
  const total = { negrito: true, fundo: TOTAL };
  por(aba, 'D2', 'PERIODO', cabeca);
  for (const c of COLUNAS_DA_DRE) por(aba, c.letra + '2', c.rotulo, cabeca);
  por(aba, 'AL2', 'TOTAL', cabeca);
  aba.getRow(2).height = 46;
  // o total do mês não soma o IRPJ: ele já está dentro do DAS
  const somadas = COLUNAS_DA_DRE.filter(c => c.id !== 'irpj').map(c => c.letra);
  for (let i = 0; i < 12; i++) {
    const l = 3 + i;
    por(aba, 'D' + l, mesDe(ano, i), { negrito: true, centro: true, fundo: ROTULO });
    for (const c of COLUNAS_DA_DRE) por(aba, c.letra + l, null, { formato: REAIS });
    por(aba, 'AL' + l, f(somadas.map(x => x + l).join('+')), { formato: REAIS, ...total });
  }
  por(aba, 'D15', 'TOTAL', cabeca);
  for (const x of [...COLUNAS_DA_DRE.map(c => c.letra), 'AL']) por(aba, x + '15', f('SUM(' + x + '3:' + x + '14)'), { ...total, formato: REAIS });

  ['Competência', 'Total de Entrada', 'Despesa Fixa', 'Quantidade', '% lucro', 'Total de Saida', 'Custo total', 'Lucro']
    .forEach((t, i) => por(aba, 'EFGHIJKL'[i] + '19', t, cabeca));
  for (let i = 0; i < 12; i++) {
    const l = 20 + i, m = 3 + i;
    por(aba, 'E' + l, mesDe(ano, i), { centro: true, fundo: ROTULO });
    por(aba, 'F' + l, f(['V', 'W', 'AB', 'AC'].map(x => x + m).join('+')), { formato: REAIS });
    por(aba, 'G' + l, f('AL' + m + '-V' + m + '-W' + m + '-AB' + m + '-AC' + m), { formato: REAIS });
    por(aba, 'H' + l, 1);
    por(aba, 'I' + l, 0.12, { formato: '0%' });
    por(aba, 'J' + l, f('(G' + l + '/H' + l + '+F' + l + ')/(1-I' + l + ')'), { formato: REAIS });
    por(aba, 'K' + l, f('H' + l + '*F' + l + '+G' + l), { formato: REAIS });
    por(aba, 'L' + l, f('J' + l + '-K' + l), { formato: REAIS });
  }
}

function abaLucro(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('Distribuição de Lucro');
  for (let i = 1; i <= 24; i++) aba.getColumn(i).width = i % 2 ? 3 : 14;
  titulo(aba, 'G1', 'S1', 'DISTRIBUIÇÃO DE LUCROS SIMPLES NACIONAL - ' + ano);
  por(aba, 'D8', 'EMPRESA: ', { negrito: true });
  aba.mergeCells('D8:P8');
  por(aba, 'D10', 'CNPJ: ', { negrito: true });
  aba.mergeCells('D10:P10');
  titulo(aba, 'B12', 'L12', 'COMÉRCIO / INDÚSTRIA');
  titulo(aba, 'N12', 'X12', 'SERVIÇO');
  const cabeca = { negrito: true, fundo: CABECA, centro: true };
  const total = { negrito: true, fundo: TOTAL };
  const lados = [{ cols: ['B', 'D', 'F', 'H', 'J', 'L'], pct: 0.08 }, { cols: ['N', 'P', 'R', 'T', 'V', 'X'], pct: 0.32 }];
  for (const { cols: [comp, pgt, fat, das, perc, lucro], pct } of lados) {
    [[comp, 'Comp.'], [pgt, 'Pgt'], [fat, 'Faturamento'], [das, 'IMPOSTO DAS'], [perc, '%'], [lucro, 'Lucro']].forEach(([c, t]) => por(aba, c + '14', t, cabeca));
    for (let i = 0; i < 12; i++) {
      const l = 16 + i;
      // a competência é o mês antes do pagamento (a linha 16 é dezembro do ano anterior)
      por(aba, comp + l, mesDe(ano, i - 1), { centro: true, fundo: ROTULO });
      por(aba, pgt + l, mesDe(ano, i), { centro: true });
      por(aba, fat + l, null, { formato: REAIS });
      por(aba, das + l, null, { formato: REAIS });
      por(aba, perc + l, pct, { formato: '0%', centro: true });
      por(aba, lucro + l, f(fat + l + '*' + perc + l + '-' + das + l), { formato: REAIS });
    }
    por(aba, comp + '29', 'Total', cabeca);
    por(aba, fat + '29', f('SUM(' + fat + '16:' + fat + '27)'), { formato: REAIS, ...total });
    por(aba, das + '29', f('SUM(' + das + '16:' + das + '27)'), { formato: REAIS, ...total });
    por(aba, perc + '29', pct, { formato: '0%', centro: true, ...total });
    por(aba, lucro + '29', f(fat + '29*' + perc + '29-' + das + '29'), { formato: REAIS, ...total });
  }
  DE_DOIS_EM_DOIS.forEach((c, i) => {
    por(aba, c + '31', MES[i], cabeca);
    por(aba, c + '32', f('L' + (16 + i) + '+X' + (16 + i)), { formato: REAIS });
  });
  por(aba, 'B34', 'Distribuição - Sócios', { negrito: true });
  aba.mergeCells('B34:H34');
  por(aba, 'P34', 'TOTALIZADOR', { negrito: true });
  por(aba, 'T34', f('D36+H36+L36+P36+T36+X36'), { formato: '0%' });
  por(aba, 'V34', f('L29+X29'), { formato: REAIS });
  const socios = [['B', 'D'], ['F', 'H'], ['J', 'L'], ['N', 'P'], ['R', 'T'], ['V', 'X']];
  socios.forEach(([nome, pct], k) => {
    por(aba, nome + '36', 'Sócio ' + (k + 1), { negrito: true });
    por(aba, pct + '36', 0, { formato: '0%', centro: true });
    // o quadro do sócio: dois por linha, seis meses em cada metade
    const base = 39 + 7 * Math.floor(k / 2);
    const cols = DE_DOIS_EM_DOIS.slice(k % 2 ? 6 : 0, k % 2 ? 12 : 6);
    por(aba, cols[0] + base, 'Sócio ' + (k + 1), { negrito: true });
    const valores: string[] = [];
    for (const metade of [0, 1]) {
      const linha = base + 1 + 3 * metade;
      cols.forEach((c, i) => {
        const mes = metade * 6 + i;
        por(aba, c + linha, MES[mes], cabeca);
        por(aba, c + (linha + 1), f('SUM(L' + (16 + mes) + '+X' + (16 + mes) + ')*' + pct + '36'), { formato: REAIS });
        valores.push(c + (linha + 1));
      });
    }
    por(aba, cols[5] + base, f(valores.join('+')), { formato: REAIS, negrito: true });
  });
}

function abaDefis(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('DEFIS');
  for (const c of ['B', 'E', 'H', 'K']) aba.getColumn(c).width = 28;
  for (const c of ['C', 'F', 'I', 'L']) aba.getColumn(c).width = 17;
  for (const c of ['A', 'D', 'G', 'J']) aba.getColumn(c).width = 3;
  titulo(aba, 'E2', 'I2', 'DEFIS / ' + ano);
  por(aba, 'G6', '', { negrito: true, centro: true });
  const par = (linha: number, pares: readonly (readonly [string, string | null])[], formato = REAIS) => pares.forEach(([texto, formula], i) => {
    if (!texto) return;
    por(aba, ['B', 'E', 'H', 'K'][i] + linha, texto, { negrito: true, fundo: ROTULO });
    por(aba, ['C', 'F', 'I', 'L'][i] + linha, formula ? f(formula) : null, { formato });
  });
  const dre = (texto: string, celula: string) => [texto, 'DRE!' + celula] as const;
  par(13, [dre('SAIDA - COMERCIO', 'C11'), dre('SAIDA - SERVIÇO', 'C12'), dre('SAIDA - DEVOLUÇÃO', 'C13'), dre('SAIDA - TRANSFER.', 'C14')]);
  par(15, [dre('COMPRAS', 'C2'), dre('SERVIÇO - TOMADO', 'C5'), dre('ENTRADA - DEVOLUÇÃO', 'C7'), dre('ENTRADA -TRANSFER.', 'C8')]);
  par(17, [dre('NF - BEM ATIVO', 'C6'), dre('NF - USO E CONS.', 'C3'), dre('CT-E', 'C4')]);
  par(21, [['ESTOQUE INICIAL', null], ['ESTOQUE FINAL', null]]);
  par(23, [['LUCRO BRUTO', 'C13+F13-I15-F23'], ['CMV', 'C15+C21-I13-F21'], ['PORCENTAGEM', 'IF(F23=0,0,C23/F23*100)']]);
  const total = (texto: string, coluna: string) => dre(texto, coluna + '15');
  par(27, [total('SALARIO', 'E'), total('13º', 'F'), total('FÉRIAS', 'G'), total('RESCISÃO', 'H')]);
  par(29, [total('PRO-LABORE', 'I'), total('AUTONOMO', 'J'), total('IRRF', 'K'), total('GPS', 'L')]);
  par(31, [total('FGTS', 'M'), total('PARCELAMENTO', 'N'), total('IRPJ', 'P'), total('DAS', 'Q')]);
  par(33, [total('JUROS', 'R'), total('ICMS - ANTECIPADO', 'S'), total('ICMS - ST', 'T'), total('ICMS - DIF. ALIQ.', 'U')]);
  par(35, [total('DUPLICATAS C. A PRAZO', 'V'), total('DUPLICATAS C. A VISTA', 'W'), total('DUPLICATAS UC. A PRAZO', 'X'), total('DUPLICATAS UC. A VISTA', 'Y')]);
  par(37, [total('DUPLICATAS FRETE A PRAZO', 'Z'), total('DUPLICATAS FRETE A VISTA', 'AA'), total('DUPLICATAS AT. A PRAZO', 'AB'), total('DUPLICATAS AT. A VISTA', 'AC')]);
  par(39, [total('SERVIÇOS TOMADOS', 'AD'), total('TARIFA BANCARIA', 'AE'), total('ALUGUEL', 'AF'), total('INTERNET', 'AG')]);
  par(41, [total('TELEFONE', 'AH'), total('ENERGIA', 'AI'), total('ÁGUA', 'AJ'), total('HONORARIOS', 'AK')]);
  par(43, [total('OUTROS', 'O')]);
  const comum = 'C27+F27+I27+L27+C29+F29+I29+L29+C31+F31+L31+C33+F33+I33+L33';
  const resto = 'C39+F39+I39+L39+C41+F41+I41+L41+C43';
  par(47, [['TOTAL - DESPESAS', comum + '+I35+L35+C37+F37+' + resto], ['TOTAL - GERAL', comum + '+C35+F35+I35+L35+C37+F37+I37+L37+' + resto]]);
  par(51, [['SALDO CAIXA - DEFIS', 'DRE!C17'], ['LUCROS DISTRI. 8%', "'Distribuição de Lucro'!L29"], ['LUCROS DISTRI. 32%', "'Distribuição de Lucro'!X29"], ['CAIXA', 'SUM(C13+F13+C51+C53+F53+I53)-I15-F47-I51-F51']]);
  par(53, [['CAPITAL SOCIAL', 'DRE!C18'], ['EMPRESTIMOS', 'DRE!C20'], ['CONTA BANCO', 'DRE!C19']]);
}

/** "Jan/26" (i = -1 é dezembro do ano anterior); escrito, para sair em português em qualquer programa */
function mesDe(ano: number, i: number): string {
  const d = new Date(Date.UTC(ano, i, 1));
  return ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][d.getUTCMonth()] + '/' + String(d.getUTCFullYear()).slice(2);
}

/** A planilha em branco do ano, pronta para o `preencherPlanilhaDaDefis`. */
export async function modeloDaDefis(ano: number): Promise<Uint8Array<ArrayBuffer>> {
  const modulo = await import('exceljs');
  const ExcelJS = modulo.default ?? modulo;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'nads';
  abaDre(wb, ano);
  abaLucro(wb, ano);
  abaDefis(wb, ano);
  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
