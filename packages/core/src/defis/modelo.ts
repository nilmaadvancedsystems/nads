// A planilha da DEFIS em branco, montada aqui no formato do modelo do escritório (07/12/2026: "a pessoa vai pesquisar a
// empresa e vai ter la a planilha no formato nads e vai poder baixar em excel"): as abas DRE, Distribuição de Lucro e DEFIS,
// com as mesmas células e fórmulas. Nenhum arquivo de cliente entra no repositório. Uma diferença de propósito: no modelo
// de papel o sócio 6 em outubro pegava o lucro de setembro (T58); aqui cada mês pega o seu.
import type { Cell, Workbook, Worksheet } from 'exceljs';
import { COLUNAS_DA_DRE } from './apurar';

const REAIS = '"R$" #,##0.00;-"R$" #,##0.00;"–"';
// as cores do modelo de papel do escritório (as dele, tiradas do arquivo)
const AMARELO = 'FFFFFF00';
const BEGE = 'FFDDD9C4';
const ROSA = 'FFF2DCDB';
const AZUL = 'FF8DB4E2';
const AZUL_CLARO = 'FFB8CCE4';
const CINZA = 'FFBFBFBF';
const ESCURO = 'FF808080';
const LARANJA = 'FFFFC000';
const VERDE = 'FFD7E4BC';
const SALMAO = 'FFE6B8B7';
const LINHA = 'FF000000';
const VERMELHO = 'FFFF0000';
const ESCRITORIO = 'NILMA CONTABILIDADE';
/** as larguras das colunas da aba DRE, de A a AL */
const LARGURAS_DA_DRE = [18.7, 18.7, 18.7, 13.3, 15, 15.9, 15.3, 14.3, 13.9, 15.3, 15.3, 15.3, 13.9, 15.7, 15.3, 12.7, 15, 11.7, 13.9, 12.7, 12.7, 15, 15, 15.6, 15.6, 12.7, 13.9, 13, 12.7, 15, 17.3, 11.4, 13, 13, 12.7, 12.7, 13.9, 16.7];
const MES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
/** as colunas dos meses nos blocos da aba de lucros */
export const DE_DOIS_EM_DOIS = ['B', 'D', 'F', 'H', 'J', 'L', 'N', 'P', 'R', 'T', 'V', 'X'];

/** a largura como o Excel grava (os caracteres mais os 5 px da margem): quebrada de outro jeito, o leitor da tela erra o tamanho */
const larguraDoExcel = (w: number) => Math.trunc(w) + 0.7109375;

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
const titulo = (aba: Worksheet, de: string, ate: string, texto: string, estilo: { fundo?: string; tamanho?: number; centro?: boolean } = {}) => {
  por(aba, de, texto, { negrito: true, tamanho: 12, centro: true, ...estilo });
  aba.mergeCells(de + ':' + ate);
};

function abaDre(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('DRE', { views: [{ state: 'frozen', xSplit: 4, ySplit: 2 }] });
  LARGURAS_DA_DRE.forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(w); });

  const rotulo = (linha: number, texto: string, valor: Valor | null = null, negrito = false, cor?: string) => {
    const total = negrito ? { fundo: AMARELO } : {};
    por(aba, 'A' + linha, texto, { negrito, ...total });
    aba.mergeCells('A' + linha + ':B' + linha);
    por(aba, 'C' + linha, valor, { formato: REAIS, negrito: negrito || !!cor, cor, ...total });
  };
  const secao = (linha: number, texto: string) => { por(aba, 'A' + linha, texto, { negrito: true, fundo: ROSA, centro: true }); aba.mergeCells('A' + linha + ':C' + linha); };
  secao(1, 'ENTRADA');
  ['COMPRA COMER.', 'USO E CONSUMO', 'CT-E', 'SERVIÇO', 'BEM ATIVO', 'DEVOL. VENDA', 'TRANSFERENCIA'].forEach((t, i) => rotulo(2 + i, t));
  rotulo(9, 'TOTAL', f('C2+C3+C4+C5+C6-C13'), true);
  secao(10, 'SAIDA');
  ['VENDA', 'SERVIÇO', 'DEVOL. COMPRA', 'TRANSFERENCIA'].forEach((t, i) => rotulo(11 + i, t));
  rotulo(15, 'TOTAL', f('C11+C12-C7'), true);
  secao(16, 'RESULTADO');
  ([['CAIXA INICIAL', 'FF00B0F0'], ['CAPITAL SOCIAL', 'FFF79646'], ['CONTAS BANCO', LARANJA], ['EMPRESTIMO', 'FF7030A0']] as const).forEach(([t, cor], i) => rotulo(17 + i, t, null, false, cor));
  rotulo(21, 'RECEITAS', f('C15'), false, 'FF00B050');
  rotulo(22, 'DESPESAS', f('AL15'), false, VERMELHO);
  rotulo(23, 'TOTAL', f('SUM(C17+C18+C19+C21+C20-C22)'), true);

  // o título começa na coluna D, onde a tela abre (no meio das 34 colunas ele ficaria fora da vista)
  titulo(aba, 'D1', 'AL1', 'DRE - JANEIRO A DEZEMBRO ' + ano, { fundo: BEGE, centro: false });
  const cabeca = { negrito: true, fundo: AMARELO, centro: true };
  por(aba, 'D2', 'PERIODO', cabeca);
  for (const c of COLUNAS_DA_DRE) por(aba, c.letra + '2', c.rotulo, c.id === 'irpj' ? { ...cabeca, cor: VERMELHO } : cabeca);
  por(aba, 'AL2', 'TOTAL', cabeca);
  aba.getRow(2).height = 45;
  // o total do mês não soma o IRPJ: ele já está dentro do DAS
  const somadas = COLUNAS_DA_DRE.filter(c => c.id !== 'irpj').map(c => c.letra);
  for (let i = 0; i < 12; i++) {
    const l = 3 + i;
    por(aba, 'D' + l, mesDe(ano, i), { negrito: true, centro: true });
    for (const c of COLUNAS_DA_DRE) por(aba, c.letra + l, null, { formato: REAIS, ...(c.id === 'irpj' ? { cor: VERMELHO } : {}) });
    por(aba, 'AL' + l, f(somadas.map(x => x + l).join('+')), { formato: REAIS });
  }
  por(aba, 'D15', 'TOTAL', cabeca);
  for (const x of [...COLUNAS_DA_DRE.map(c => c.letra), 'AL']) por(aba, x + '15', f('SUM(' + x + '3:' + x + '14)'), { ...cabeca, formato: REAIS });

  ['Competência', 'Total de Entrada', 'Despesa Fixa', 'Quantidade', '% lucro', 'Total de Saida', 'Custo total', 'Lucro']
    .forEach((t, i) => por(aba, 'EFGHIJKL'[i] + '19', t, cabeca));
  for (let i = 0; i < 12; i++) {
    const l = 20 + i, m = 3 + i;
    por(aba, 'E' + l, mesDe(ano, i), { centro: true, fundo: AMARELO });
    por(aba, 'F' + l, f(['V', 'W', 'AB', 'AC'].map(x => x + m).join('+')), { formato: REAIS });
    por(aba, 'G' + l, f('AL' + m + '-V' + m + '-W' + m + '-AB' + m + '-AC' + m), { formato: REAIS });
    por(aba, 'H' + l, 1);
    por(aba, 'I' + l, 0.12, { formato: '0%' });
    por(aba, 'J' + l, f('(G' + l + '/H' + l + '+F' + l + ')/(1-I' + l + ')'), { formato: REAIS, fundo: VERDE });
    por(aba, 'K' + l, f('H' + l + '*F' + l + '+G' + l), { formato: REAIS, fundo: SALMAO });
    por(aba, 'L' + l, f('J' + l + '-K' + l), { formato: REAIS, fundo: AZUL_CLARO });
  }
}

function abaLucro(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('Distribuição de Lucro');
  const larguras = [3.3, 17.7, 0.9, 17.7, 0.9, 19.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 5.7, 17.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 3.3];
  larguras.forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(w); });
  titulo(aba, 'B1', 'F6', ESCRITORIO, { tamanho: 18 });
  titulo(aba, 'G1', 'X6', 'DISTRIBUIÇÃO DE LUCROS SIMPLES NACIONAL - ' + ano, { tamanho: 22 });
  por(aba, 'D8', 'EMPRESA: ', { negrito: true });
  aba.mergeCells('D8:P8');
  por(aba, 'D10', 'CNPJ: ', { negrito: true });
  aba.mergeCells('D10:P10');
  titulo(aba, 'B12', 'L12', 'COMÉRCIO / INDÚSTRIA', { fundo: CINZA, tamanho: 22 });
  titulo(aba, 'N12', 'X12', 'SERVIÇO', { fundo: CINZA, tamanho: 22 });
  aba.getRow(12).height = 30;
  const cabeca = { negrito: true, fundo: LARANJA, centro: true };
  const total = { negrito: true, fundo: AZUL_CLARO };
  const lados = [{ cols: ['B', 'D', 'F', 'H', 'J', 'L'], pct: 0.08 }, { cols: ['N', 'P', 'R', 'T', 'V', 'X'], pct: 0.32 }];
  for (const { cols: [comp, pgt, fat, das, perc, lucro], pct } of lados) {
    [[comp, 'Comp.'], [pgt, 'Pgt'], [fat, 'Faturamento'], [das, 'IMPOSTO DAS'], [perc, '%'], [lucro, 'Lucro']].forEach(([c, t]) => por(aba, c + '14', t, cabeca));
    for (let i = 0; i < 12; i++) {
      const l = 16 + i;
      // a competência é o mês antes do pagamento (a linha 16 é dezembro do ano anterior)
      por(aba, comp + l, mesDe(ano, i - 1), { centro: true });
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
  titulo(aba, 'B34', 'O34', 'Distribuição - Sócios', { fundo: CINZA, tamanho: 18 });
  por(aba, 'P34', 'TOTALIZADOR', { negrito: true, fundo: CINZA });
  por(aba, 'T34', f('D36+H36+L36+P36+T36+X36'), { formato: '0%' });
  por(aba, 'V34', f('L29+X29'), { formato: REAIS });
  const socios = [['B', 'D'], ['F', 'H'], ['J', 'L'], ['N', 'P'], ['R', 'T'], ['V', 'X']];
  socios.forEach(([nome, pct], k) => {
    por(aba, nome + '36', 'Sócio ' + (k + 1), { negrito: true });
    por(aba, pct + '36', 0, { formato: '0.##%', centro: true });
    // o quadro do sócio: dois por linha, seis meses em cada metade
    const base = 39 + 7 * Math.floor(k / 2);
    const cols = DE_DOIS_EM_DOIS.slice(k % 2 ? 6 : 0, k % 2 ? 12 : 6);
    por(aba, cols[0] + base, 'Sócio ' + (k + 1), { negrito: true, fundo: CINZA, centro: true });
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
  [2, 29.1, 18.9, 3.7, 28, 18.9, 3.7, 26.6, 18.9, 3.7, 25.6, 18.9, 2].forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(w); });
  aba.getRow(1).height = 37.5;
  for (const l of [14, 16, 18, 20, 22, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 52]) aba.getRow(l).height = 10;
  titulo(aba, 'B2', 'F9', ESCRITORIO, { tamanho: 20 });
  titulo(aba, 'G2', 'L5', 'DEFIS / ' + ano, { tamanho: 36 });
  // o nome vai na G6, como no modelo do escritório
  titulo(aba, 'G6', 'L9', '', { tamanho: 16 });
  // as faixas escuras que separam os blocos
  for (const l of [11, 25, 49, 55]) titulo(aba, 'B' + l, 'L' + l, '', { fundo: ESCURO });
  const par = (linha: number, pares: readonly (readonly [string, string | null])[], formato = REAIS) => pares.forEach(([texto, formula], i) => {
    if (!texto) return;
    por(aba, ['B', 'E', 'H', 'K'][i] + linha, texto, { negrito: true, fundo: AZUL, tamanho: 12 });
    por(aba, ['C', 'F', 'I', 'L'][i] + linha, formula ? f(formula) : null, { formato, tamanho: 12 });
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
