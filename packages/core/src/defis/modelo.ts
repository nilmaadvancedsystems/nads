// A planilha da DEFIS em branco, montada aqui no formato do modelo do escritório (07/12/2026: "a pessoa vai pesquisar a
// empresa e vai ter la a planilha no formato nads e vai poder baixar em excel"): as abas DRE, Distribuição de Lucro e DEFIS,
// com as mesmas células e fórmulas. Nenhum arquivo de cliente entra no repositório. Uma diferença de propósito: no modelo
// de papel o sócio 6 em outubro pegava o lucro de setembro (T58); aqui cada mês pega o seu.
//
// O desenho (29/12/2026: "deixar visualmente bonito para entregar para o cliente"): as cores do relatório do PGDAS-D (o
// vermelho da marca, o grafite e os cinzas), só linhas finas entre as linhas e nada de moldura preta. A cor nos números fica
// só para o que quer dizer alguma coisa: o laranja (sem pagamento lançado) e o azul (digitado). As células e as fórmulas são
// as de sempre: o que se digita é gravado pelo endereço delas.
import type { Borders, Cell, HeaderFooter, PageSetup, Workbook, Worksheet } from 'exceljs';
import { COLUNAS_DA_DRE } from './apurar';

const REAIS = '"R$" #,##0.00;-"R$" #,##0.00;"–"';
const MARCA = 'FFB4262D';
const GRAFITE = 'FF26262B';
const BRANCO = 'FFFFFFFF';
const TEXTO_FRACO = 'FF6B6B73';
const FUNDO = 'FFF3F3F5';
const LINHA = 'FFD9D9DE';
const ESCRITORIO = 'Nilma Contabilidade';
/** as larguras das colunas da aba DRE, de A a AL */
const LARGURAS_DA_DRE = [18.7, 18.7, 18.7, 13.3, 15, 15.9, 15.3, 14.3, 13.9, 15.3, 15.3, 15.3, 13.9, 15.7, 15.3, 12.7, 15, 11.7, 13.9, 12.7, 12.7, 15, 15, 15.6, 15.6, 12.7, 13.9, 13, 12.7, 15, 17.3, 11.4, 13, 13, 12.7, 12.7, 13.9, 16.7];
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
/** as colunas dos meses nos blocos da aba de lucros */
const DE_DOIS_EM_DOIS = ['B', 'D', 'F', 'H', 'J', 'L', 'N', 'P', 'R', 'T', 'V', 'X'];

/** a largura como o Excel grava (os caracteres mais os 5 px da margem): quebrada de outro jeito, o leitor da tela erra o tamanho */
const larguraDoExcel = (w: number) => Math.trunc(w) + 0.7109375;

const traco = (argb: string, style: 'thin' | 'medium' = 'thin') => ({ style, color: { argb } });
const LINHA_FINA = { bottom: traco(LINHA) };
const DE_TOTAL = { top: traco(GRAFITE), bottom: traco(GRAFITE) };

type Valor = string | number | Date | { formula: string };
interface Estilo { negrito?: boolean; fundo?: string; cor?: string; tamanho?: number; formato?: string; onde?: 'left' | 'center' | 'right'; embaixo?: boolean; borda?: Partial<Borders>; recuo?: number }
function estilo(c: Cell, e: Estilo) {
  c.style = {
    border: e.borda ?? LINHA_FINA,
    font: { name: 'Calibri', size: e.tamanho ?? 11, bold: !!e.negrito, color: { argb: e.cor ?? GRAFITE } },
    ...(e.fundo ? { fill: { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: e.fundo } } } : {}),
    ...(e.formato ? { numFmt: e.formato } : {}),
    alignment: { vertical: e.embaixo ? 'bottom' : 'middle', wrapText: true, ...(e.onde ? { horizontal: e.onde } : {}), ...(e.recuo ? { indent: e.recuo } : {}) },
  };
}
function por(aba: Worksheet, endereco: string, valor: Valor | null, e: Estilo = {}): Cell {
  const c = aba.getCell(endereco);
  if (valor !== null) c.value = valor;
  estilo(c, e);
  return c;
}
/** o estilo na linha inteira, de uma coluna a outra: os vãos estreitos entre as colunas não cortam o traço */
function faixa(aba: Worksheet, linha: number, de: string, ate: string, e: Estilo) {
  for (let c = aba.getColumn(de).number; c <= aba.getColumn(ate).number; c++) estilo(aba.getRow(linha).getCell(c), e);
}
/** o cabeçalho de uma tabela e a linha do total */
const CABECA: Estilo = { negrito: true, fundo: GRAFITE, cor: BRANCO, onde: 'right', tamanho: 10, borda: {} };
const TOTAL: Estilo = { negrito: true, fundo: FUNDO, borda: DE_TOTAL };
/** o que é mês a mês sai sem o R$ (são centenas de células); ele fica nos totais */
const NUMERO = '#,##0.00;-#,##0.00;"–"';
/** no resumo, nem os centavos: cabe numa página */
const INTEIRO = '#,##0;-#,##0;"–"';
/** o título de um bloco: na cor da marca, com o traço embaixo */
const BLOCO: Estilo = { negrito: true, cor: MARCA, tamanho: 13, borda: { bottom: traco(MARCA, 'medium') } };
const f = (formula: string) => ({ formula });
const titulo = (aba: Worksheet, de: string, ate: string, texto: string, e: Estilo = {}) => {
  por(aba, de, texto, { negrito: true, tamanho: 12, borda: {}, ...e });
  aba.mergeCells(de + ':' + ate);
};
/** A4 deitada, com `paginas` de largura e uma de altura; o nome do escritório e a página no pé */
const paraImprimir = (paginas: number): { pageSetup: Partial<PageSetup>; headerFooter: Partial<HeaderFooter> } => ({
  pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: paginas, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 } },
  headerFooter: { oddFooter: '&L&9' + ESCRITORIO + '&R&9Página &P de &N' },
});

/** o cabeçalho das colunas da DRE por extenso; quem preenche confere com o `rotulo` de COLUNAS_DA_DRE (sem acento e sem caixa) */
const ROTULOS_DA_DRE: Partial<Record<string, string>> = {
  salario: 'Salário', decimo13: '13° salário', ferias: 'Férias', rescisao: 'Rescisão', prolabore: 'Prolabore', autonomo: 'Autônomo', parcelamento: 'Parcelamento',
  outros: 'Outros', juros: 'Juros', icmsAntecipado: 'ICMS antec.', difal: 'Dif. alíqu.', dupComercioPrazo: 'Dupl. comércio a prazo', dupComercioVista: 'Dupl. comércio à vista',
  dupUsoPrazo: 'Dupl. uso/cons. a prazo', dupUsoVista: 'Dupl. uso/cons. à vista', dupFretePrazo: 'Dupl. frete a prazo', dupFreteVista: 'Dupl. frete à vista',
  dupAtivoPrazo: 'Dupl. ativo a prazo', dupAtivoVista: 'Dupl. ativo à vista', servicosTomados: 'Serviços tomados', tarifa: 'Tarifa bancária', aluguel: 'Aluguel',
  internet: 'Internet', telefone: 'Telefone', energia: 'Energia', agua: 'Água', honorarios: 'Honorário',
};

function abaDre(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('DRE', { views: [{ state: 'frozen', xSplit: 4, ySplit: 2, showGridLines: false }], ...paraImprimir(3) });
  LARGURAS_DA_DRE.forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(Math.max(w, 15)); });

  aba.pageSetup.printTitlesColumn = 'D:D';
  const rotulo = (linha: number, texto: string, valor: Valor | null = null, total = false) => {
    const e = total ? TOTAL : {};
    por(aba, 'A' + linha, texto, e);
    por(aba, 'B' + linha, null, e);
    aba.mergeCells('A' + linha + ':B' + linha);
    por(aba, 'C' + linha, valor, { ...e, formato: REAIS });
  };
  const secao = (linha: number, texto: string) => { faixa(aba, linha, 'A', 'C', BLOCO); aba.getCell('A' + linha).value = texto; aba.mergeCells('A' + linha + ':C' + linha); };
  secao(1, 'Entradas');
  ['Compra para comércio', 'Uso e consumo', 'Frete (CT-e)', 'Serviço', 'Bem do ativo', 'Devolução de venda', 'Transferência'].forEach((t, i) => rotulo(2 + i, t));
  // a linha 2 é a do cabeçalho da tabela, mais alta: o texto encosta embaixo
  for (const x of ['A2', 'C2']) aba.getCell(x).style = { ...aba.getCell(x).style, alignment: { ...aba.getCell(x).style.alignment, vertical: 'bottom' } };
  rotulo(9, 'Total', f('C2+C3+C4+C5+C6-C13'), true);
  secao(10, 'Saídas');
  ['Venda', 'Serviço', 'Devolução de compra', 'Transferência'].forEach((t, i) => rotulo(11 + i, t));
  rotulo(15, 'Total', f('C11+C12-C7'), true);
  secao(16, 'Resultado');
  ['Caixa inicial', 'Capital social', 'Contas do banco', 'Empréstimo'].forEach((t, i) => rotulo(17 + i, t));
  rotulo(21, 'Receitas', f('C15'));
  rotulo(22, 'Despesas', f('AL15'));
  rotulo(23, 'Total', f('SUM(C17+C18+C19+C21+C20-C22)'), true);

  // o título começa na coluna D, onde a tela abre (no meio das 34 colunas ele ficaria fora da vista)
  titulo(aba, 'D1', 'AL1', 'DRE - Janeiro a dezembro de ' + ano, { tamanho: 16, recuo: 2 });
  aba.getRow(1).height = 30;
  // a coluna D encosta no quadro da esquerda: a borda branca e o recuo separam os dois
  const vao = { left: { style: 'thick' as const, color: { argb: BRANCO } } };
  por(aba, 'D2', 'Período', { ...CABECA, onde: 'left', recuo: 2, borda: vao });
  /** onde muda o assunto (encargos, outros, impostos, compras, contas do mês), um fio de cima a baixo */
  const fio = (letra: string, borda: Partial<Borders>) => (['K', 'O', 'P', 'V', 'AD'].includes(letra) ? { ...borda, left: traco('FFBFBFC6') } : borda);
  for (const c of COLUNAS_DA_DRE) por(aba, c.letra + '2', ROTULOS_DA_DRE[c.id] ?? c.rotulo, c.id === 'irpj' ? { ...CABECA, cor: LINHA, negrito: false } : CABECA);
  por(aba, 'AL2', 'Total', CABECA);
  aba.getRow(2).height = 32;
  linhas(3, 31).forEach(l => { aba.getRow(l).height = [10, 16, 18].includes(l) ? 20 : 16; });
  // o total do mês não soma o IRPJ: ele já está dentro do DAS (por isso a coluna dele é apagada)
  const somadas = COLUNAS_DA_DRE.filter(c => c.id !== 'irpj').map(c => c.letra);
  for (let i = 0; i < 12; i++) {
    const l = 3 + i;
    por(aba, 'D' + l, mesDe(ano, i), { negrito: true, onde: 'left', recuo: 2, borda: { ...LINHA_FINA, ...vao } });
    for (const c of COLUNAS_DA_DRE) por(aba, c.letra + l, null, { formato: NUMERO, borda: fio(c.letra, LINHA_FINA), ...(c.id === 'irpj' ? { cor: TEXTO_FRACO } : {}) });
    por(aba, 'AL' + l, f(somadas.map(x => x + l).join('+')), { formato: NUMERO, negrito: true, fundo: FUNDO });
  }
  por(aba, 'D15', 'Total', { ...TOTAL, onde: 'left', recuo: 2, borda: { ...DE_TOTAL, ...vao } });
  for (const x of [...COLUNAS_DA_DRE.map(c => c.letra), 'AL']) por(aba, x + '15', f('SUM(' + x + '3:' + x + '14)'), { ...TOTAL, formato: REAIS, borda: fio(x, DE_TOTAL) });
  titulo(aba, 'E16', 'L16', 'IRPJ: só para conferência. Já está dentro do DAS e não entra no total.', { negrito: false, cor: TEXTO_FRACO, tamanho: 10 });

  // a conta é de venda necessária (custo ÷ (1 − o lucro desejado)), não o lucro que houve
  faixa(aba, 18, 'E', 'L', BLOCO);
  aba.getCell('E18').value = 'Quanto vender para ter o lucro desejado';
  aba.mergeCells('E18:L18');

  ['Competência', 'Total de entrada', 'Despesa fixa', 'Quantidade', '% de lucro', 'Total de saída', 'Custo total', 'Lucro']
    .forEach((t, i) => por(aba, 'EFGHIJKL'[i] + '19', t, { negrito: true, tamanho: 10, onde: i ? 'right' : 'left', borda: { bottom: traco(GRAFITE) } }));
  for (let i = 0; i < 12; i++) {
    const l = 20 + i, m = 3 + i;
    por(aba, 'E' + l, mesDe(ano, i), { negrito: true, onde: 'left' });
    por(aba, 'F' + l, f(['V', 'W', 'AB', 'AC'].map(x => x + m).join('+')), { formato: NUMERO });
    por(aba, 'G' + l, f('AL' + m + '-V' + m + '-W' + m + '-AB' + m + '-AC' + m), { formato: NUMERO });
    por(aba, 'H' + l, 1, { onde: 'right', cor: TEXTO_FRACO });
    por(aba, 'I' + l, 0.12, { formato: '0%', onde: 'right', cor: TEXTO_FRACO });
    por(aba, 'J' + l, f('(G' + l + '/H' + l + '+F' + l + ')/(1-I' + l + ')'), { formato: NUMERO });
    por(aba, 'K' + l, f('H' + l + '*F' + l + '+G' + l), { formato: NUMERO });
    por(aba, 'L' + l, f('J' + l + '-K' + l), { formato: NUMERO, negrito: true, fundo: FUNDO });
  }
}

/** os nomes dos meses em cima dos valores, sem o peso de um cabeçalho */
const DOS_MESES: Estilo = { negrito: true, cor: TEXTO_FRACO, tamanho: 10, onde: 'right', borda: {} };
const linhas = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);

function abaLucro(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('Distribuição de Lucro', { views: [{ showGridLines: false }], ...paraImprimir(1) });
  const larguras = [3.3, 17.7, 0.9, 17.7, 0.9, 19.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 5.7, 17.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 0.9, 17.7, 3.3];
  larguras.forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(w); });
  titulo(aba, 'B1', 'F6', ESCRITORIO, { tamanho: 18, cor: MARCA });
  titulo(aba, 'G1', 'X6', 'Distribuição de lucros do Simples Nacional - ' + ano, { tamanho: 20, onde: 'right' });
  linhas(1, 6).forEach(l => { aba.getRow(l).height = 10; });
  faixa(aba, 7, 'B', 'X', { borda: { top: traco(MARCA, 'medium') } });
  aba.getRow(7).height = 8;
  titulo(aba, 'B8', 'X8', '', { tamanho: 14 });
  // o CNPJ vai na D10, como no modelo do escritório
  titulo(aba, 'B10', 'X10', '', { negrito: false, cor: TEXTO_FRACO });
  for (const l of [9, 11, 13, 15, 28, 33, 35]) aba.getRow(l).height = 9;
  aba.getRow(12).height = 24;
  aba.getRow(14).height = 22;
  const lados = [{ nome: 'Comércio e indústria', cols: ['B', 'D', 'F', 'H', 'J', 'L'], pct: 0.08 }, { nome: 'Serviço', cols: ['N', 'P', 'R', 'T', 'V', 'X'], pct: 0.32 }];
  for (const { nome, cols: [comp, pgt, fat, das, perc, lucro], pct } of lados) {
    faixa(aba, 12, comp, lucro, BLOCO);
    aba.getCell(comp + '12').value = nome;
    aba.mergeCells(comp + '12:' + lucro + '12');
    faixa(aba, 14, comp, lucro, CABECA);
    [[comp, 'Competência'], [pgt, 'Pagamento'], [fat, 'Faturamento'], [das, 'Imposto DAS'], [perc, '%'], [lucro, 'Lucro']].forEach(([c, t]) => { aba.getCell(c + '14').value = t; });
    for (const c of [comp, pgt]) estilo(aba.getCell(c + '14'), { ...CABECA, onde: 'left' });
    for (let i = 0; i < 12; i++) {
      const l = 16 + i;
      faixa(aba, l, comp, lucro, {});
      // a competência é o mês antes do pagamento (a linha 16 é dezembro do ano anterior)
      por(aba, comp + l, mesDe(ano, i - 1), { onde: 'left', negrito: true });
      por(aba, pgt + l, mesDe(ano, i), { onde: 'left', cor: TEXTO_FRACO });
      por(aba, fat + l, null, { formato: NUMERO });
      por(aba, das + l, null, { formato: NUMERO });
      por(aba, perc + l, pct, { formato: '0%', onde: 'right', cor: TEXTO_FRACO });
      por(aba, lucro + l, f(fat + l + '*' + perc + l + '-' + das + l), { formato: NUMERO });
    }
    faixa(aba, 29, comp, lucro, TOTAL);
    por(aba, comp + '29', 'Total', { ...TOTAL, onde: 'left' });
    por(aba, fat + '29', f('SUM(' + fat + '16:' + fat + '27)'), { ...TOTAL, formato: REAIS });
    por(aba, das + '29', f('SUM(' + das + '16:' + das + '27)'), { ...TOTAL, formato: REAIS });
    por(aba, perc + '29', pct, { ...TOTAL, formato: '0%', onde: 'right' });
    por(aba, lucro + '29', f(fat + '29*' + perc + '29-' + das + '29'), { ...TOTAL, formato: REAIS });
  }
  // o lucro dos dois quadros, mês a mês
  aba.getRow(30).height = 30;
  por(aba, 'B30', 'Lucro por mês, comércio e serviço juntos', { negrito: true, embaixo: true, borda: {} });
  aba.mergeCells('B30:L30');
  faixa(aba, 31, 'B', 'X', DOS_MESES);
  faixa(aba, 32, 'B', 'X', {});
  DE_DOIS_EM_DOIS.forEach((c, i) => {
    aba.getCell(c + '31').value = MES[i];
    por(aba, c + '32', f('L' + (16 + i) + '+X' + (16 + i)), { formato: NUMERO });
  });
  faixa(aba, 34, 'B', 'X', BLOCO);
  aba.getRow(34).height = 24;
  aba.getCell('B34').value = 'Distribuição por sócio';
  aba.mergeCells('B34:O34');
  por(aba, 'R34', 'Total', { ...BLOCO, tamanho: 11, cor: GRAFITE, onde: 'right' });
  por(aba, 'T34', f('D36+H36+L36+P36+T36+X36'), { ...BLOCO, tamanho: 11, cor: GRAFITE, formato: '0.00%' });
  por(aba, 'V34', f('L29+X29'), { ...BLOCO, cor: GRAFITE, formato: REAIS });
  aba.getRow(36).height = 32;
  for (const l of [37, 38]) aba.getRow(l).height = 6;
  const socios = [['B', 'D'], ['F', 'H'], ['J', 'L'], ['N', 'P'], ['R', 'T'], ['V', 'X']];
  socios.forEach(([nome, pct], k) => {
    por(aba, nome + '36', 'Sócio ' + (k + 1), { negrito: true, borda: {} });
    por(aba, pct + '36', 0, { formato: '0.00%', onde: 'left', borda: {}, cor: TEXTO_FRACO });
    // o quadro do sócio: dois por linha, seis meses em cada metade
    const base = 39 + 7 * Math.floor(k / 2);
    const cols = DE_DOIS_EM_DOIS.slice(k % 2 ? 6 : 0, k % 2 ? 12 : 6);
    // o nome ocupa a linha do quadro até a coluna do total
    faixa(aba, base, cols[0], cols[5], { fundo: FUNDO, borda: DE_TOTAL });
    aba.getRow(base).height = 22;
    por(aba, cols[0] + base, 'Sócio ' + (k + 1), { ...TOTAL, onde: 'left' });
    aba.mergeCells(cols[0] + base + ':' + cols[4] + base);
    const valores: string[] = [];
    for (const metade of [0, 1]) {
      const linha = base + 1 + 3 * metade;
      faixa(aba, linha, cols[0], cols[5], DOS_MESES);
      faixa(aba, linha + 1, cols[0], cols[5], {});
      if (metade) aba.getRow(linha - 1).height = 6;
      cols.forEach((c, i) => {
        const mes = metade * 6 + i;
        aba.getCell(c + linha).value = MES[mes];
        por(aba, c + (linha + 1), f('SUM(L' + (16 + mes) + '+X' + (16 + mes) + ')*' + pct + '36'), { formato: NUMERO });
        valores.push(c + (linha + 1));
      });
    }
    por(aba, cols[5] + base, f(valores.join('+')), { ...TOTAL, formato: REAIS });
  });
}

function abaDefis(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet('DEFIS', { views: [{ showGridLines: false }], ...paraImprimir(1) });
  [2, 29.1, 18.9, 3.7, 28, 18.9, 3.7, 26.6, 18.9, 3.7, 25.6, 18.9, 2].forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(w); });
  aba.getRow(1).height = 12;
  titulo(aba, 'B2', 'F9', ESCRITORIO, { tamanho: 20, cor: MARCA });
  titulo(aba, 'G2', 'L5', 'DEFIS / ' + ano, { tamanho: 28, onde: 'right' });
  // o nome vai na G6, como no modelo do escritório
  titulo(aba, 'G6', 'L9', '', { tamanho: 14, onde: 'right' });
  linhas(2, 9).forEach(l => { aba.getRow(l).height = 11; });
  faixa(aba, 10, 'B', 'L', { borda: { top: traco(MARCA, 'medium') } });
  aba.getRow(10).height = 10;
  for (const [l, texto] of [[11, 'Vendas, compras e estoque'], [25, 'Despesas do ano'], [49, 'Saldos e lucros']] as const) {
    faixa(aba, l, 'B', 'L', BLOCO);
    aba.getCell('B' + l).value = texto;
    aba.mergeCells('B' + l + ':L' + l);
    aba.getRow(l).height = 24;
  }
  // as linhas de número ímpar são as dos valores; as outras são só respiro
  for (const l of [12, 26, 50]) aba.getRow(l).height = 5;
  for (const l of [14, 16, 18, 20, 22, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 52]) aba.getRow(l).height = 3;
  for (const l of [19, 45]) aba.getRow(l).height = 8;
  for (const l of [24, 48]) aba.getRow(l).height = 16;
  const par = (linha: number, pares: readonly (readonly [string, string | null, string?])[], e: Estilo = {}) => {
    aba.getRow(linha).height = 21;
    pares.forEach(([texto, formula, formato], i) => {
      por(aba, ['B', 'E', 'H', 'K'][i] + linha, texto, e);
      por(aba, ['C', 'F', 'I', 'L'][i] + linha, formula ? f(formula) : null, { formato: formato ?? REAIS, ...e });
    });
  };
  const dre = (texto: string, celula: string) => [texto, 'DRE!' + celula] as const;
  par(13, [dre('Saída: comércio', 'C11'), dre('Saída: serviço', 'C12'), dre('Saída: devolução', 'C13'), dre('Saída: transferência', 'C14')]);
  par(15, [dre('Compras', 'C2'), dre('Serviço tomado', 'C5'), dre('Entrada: devolução', 'C7'), dre('Entrada: transferência', 'C8')]);
  par(17, [dre('Bem do ativo', 'C6'), dre('Uso e consumo', 'C3'), dre('Frete (CT-e)', 'C4')]);
  par(21, [['Estoque inicial', null], ['Estoque final', null]]);
  par(23, [['Lucro bruto', 'C13+F13-I15-F23'], ['CMV', 'C15+C21-I13-F21'], ['Lucro bruto sobre o CMV', 'IF(F23=0,0,C23/F23*100)', '0.00"%"']], TOTAL);
  const total = (texto: string, coluna: string) => dre(texto, coluna + '15');
  par(27, [total('Salário', 'E'), total('13º salário', 'F'), total('Férias', 'G'), total('Rescisão', 'H')]);
  par(29, [total('Pró-labore', 'I'), total('Autônomo', 'J'), total('IRRF', 'K'), total('GPS', 'L')]);
  par(31, [total('FGTS', 'M'), total('Parcelamento', 'N'), total('IRPJ', 'P'), total('DAS', 'Q')]);
  par(33, [total('Juros', 'R'), total('ICMS antecipado', 'S'), total('ICMS-ST', 'T'), total('ICMS dif. de alíquota', 'U')]);
  par(35, [total('Dupl. comércio a prazo', 'V'), total('Dupl. comércio à vista', 'W'), total('Dupl. uso e cons. a prazo', 'X'), total('Dupl. uso e cons. à vista', 'Y')]);
  par(37, [total('Dupl. frete a prazo', 'Z'), total('Dupl. frete à vista', 'AA'), total('Dupl. ativo a prazo', 'AB'), total('Dupl. ativo à vista', 'AC')]);
  par(39, [total('Serviços tomados', 'AD'), total('Tarifa bancária', 'AE'), total('Aluguel', 'AF'), total('Internet', 'AG')]);
  par(41, [total('Telefone', 'AH'), total('Energia', 'AI'), total('Água', 'AJ'), total('Honorários', 'AK')]);
  par(43, [total('Outros', 'O')]);
  const comum = 'C27+F27+I27+L27+C29+F29+I29+L29+C31+F31+L31+C33+F33+I33+L33';
  const resto = 'C39+F39+I39+L39+C41+F41+I41+L41+C43';
  par(47, [['Total das despesas', comum + '+I35+L35+C37+F37+' + resto], ['Total geral', comum + '+C35+F35+I35+L35+C37+F37+I37+L37+' + resto]], TOTAL);
  par(51, [['Saldo de caixa (DEFIS)', 'DRE!C17'], ['Lucros distribuídos 8%', "'Distribuição de Lucro'!L29"], ['Lucros distribuídos 32%', "'Distribuição de Lucro'!X29"], ['Caixa', 'SUM(C13+F13+C51+C53+F53+I53)-I15-F47-I51-F51']]);
  for (const c of ['K51', 'L51']) estilo(aba.getCell(c), { ...TOTAL, formato: REAIS });
  par(53, [['Capital social', 'DRE!C18'], ['Empréstimos', 'DRE!C20'], ['Conta no banco', 'DRE!C19']]);
}

/** as contas da DRE por assunto, na ordem do resumo; o IRPJ fica fora porque já está dentro do DAS */
export const GRUPOS_DO_RESUMO: readonly (readonly [string, readonly (readonly [string, string])[]])[] = [
  ['Pessoal', [['salario', 'Salários'], ['decimo13', '13º salário'], ['ferias', 'Férias'], ['rescisao', 'Rescisões'], ['prolabore', 'Pró-labore'], ['autonomo', 'Autônomos']]],
  ['Encargos da folha', [['gps', 'GPS (INSS)'], ['fgts', 'FGTS'], ['irrf', 'IRRF']]],
  ['Impostos', [['das', 'DAS (Simples Nacional)'], ['icmsAntecipado', 'ICMS antecipado'], ['icmsSt', 'ICMS-ST'], ['difal', 'Diferença de alíquota'], ['parcelamento', 'Parcelamentos']]],
  ['Compras e fretes', [['dupComercioPrazo', 'Mercadorias a prazo'], ['dupComercioVista', 'Mercadorias à vista'], ['dupUsoPrazo', 'Uso e consumo a prazo'], ['dupUsoVista', 'Uso e consumo à vista'], ['dupFretePrazo', 'Fretes a prazo'], ['dupFreteVista', 'Fretes à vista'], ['dupAtivoPrazo', 'Bens do ativo a prazo'], ['dupAtivoVista', 'Bens do ativo à vista']]],
  ['Contas do mês', [['aluguel', 'Aluguel'], ['energia', 'Energia'], ['agua', 'Água'], ['telefone', 'Telefone'], ['internet', 'Internet'], ['servicosTomados', 'Serviços tomados'], ['honorarios', 'Honorários']]],
  ['Bancos e outras', [['tarifa', 'Tarifas bancárias'], ['juros', 'Juros'], ['outros', 'Outras despesas']]],
];
export const ABA_DO_RESUMO = 'Resumo';
/** a primeira linha das contas no resumo; quem preenche oculta, daí para baixo, as que ficaram sem valor no ano */
export const LINHA_DAS_CONTAS = 15;

/**
 * A primeira aba (29/12/2026): o ano numa página, com os meses para o lado e as contas para baixo, por assunto. Só fórmulas
 * das outras abas: nada se digita aqui.
 */
function abaResumo(wb: Workbook, ano: number) {
  const aba = wb.addWorksheet(ABA_DO_RESUMO, { views: [{ showGridLines: false }], ...paraImprimir(1) });
  [2, 27, ...Array<number>(12).fill(10), 13, 9, 2].forEach((w, i) => { aba.getColumn(i + 1).width = larguraDoExcel(w); });
  aba.getRow(1).height = 8;
  titulo(aba, 'B2', 'E4', ESCRITORIO, { tamanho: 18, cor: MARCA });
  titulo(aba, 'F2', 'P3', 'Resumo do ano de ' + ano, { tamanho: 20, onde: 'right' });
  titulo(aba, 'F4', 'P4', '', { onde: 'right' });
  [2, 3, 4].forEach(l => { aba.getRow(l).height = 18; });
  faixa(aba, 5, 'B', 'P', { borda: { bottom: traco(MARCA, 'medium') } });
  aba.getRow(5).height = 6;
  aba.getRow(6).height = 10;

  const quadros = [
    { de: 'B', ate: 'B', valor: ['C', 'D'], itens: [['Receitas', 'DRE!C21'], ['Despesas e compras', 'DRE!C22'], ['Receitas menos despesas', 'C7-C8']] },
    { de: 'F', ate: 'H', valor: ['I', 'J'], itens: [['Caixa e bancos no começo do ano', 'DRE!C17+DRE!C19'], ['Capital e empréstimos recebidos', 'DRE!C18+DRE!C20'], ['Saldo antes de distribuir os lucros', 'DRE!C23']] },
    { de: 'L', ate: 'N', valor: ['O', 'P'], itens: [['Lucro do comércio (8%)', "'Distribuição de Lucro'!L29"], ['Lucro do serviço (32%)', "'Distribuição de Lucro'!X29"], ['Lucro a distribuir', "'Distribuição de Lucro'!V34"]] },
  ] as const;
  for (const { de, ate, valor, itens } of quadros) {
    itens.forEach(([texto, formula], i) => {
      const l = 7 + i, e = i === 2 ? TOTAL : {};
      faixa(aba, l, de, valor[1], e);
      aba.getCell(de + l).value = texto;
      if (ate !== de) aba.mergeCells(de + l + ':' + ate + l);
      por(aba, valor[0] + l, f(formula), { ...e, formato: REAIS });
      aba.mergeCells(valor[0] + l + ':' + valor[1] + l);
      aba.getRow(l).height = 19;
    });
  }

  aba.getRow(10).height = 14;
  faixa(aba, 11, 'B', 'P', BLOCO);
  aba.getCell('B11').value = 'Despesas e compras, mês a mês';
  aba.mergeCells('B11:H11');
  por(aba, 'I11', 'Em reais, sem os centavos', { ...BLOCO, negrito: false, cor: TEXTO_FRACO, tamanho: 10, onde: 'right' });
  aba.mergeCells('I11:P11');
  aba.getRow(11).height = 24;
  aba.getRow(12).height = 5;
  const doMes = linhas(0, 11).map(i => 'CDEFGHIJKLMN'[i]);
  faixa(aba, 13, 'B', 'P', CABECA);
  por(aba, 'B13', 'Conta', { ...CABECA, onde: 'left' });
  doMes.forEach((c, i) => { aba.getCell(c + '13').value = MES[i]; });
  aba.getCell('O13').value = 'Total';
  aba.getCell('P13').value = '%';
  aba.getRow(13).height = 20;
  aba.getRow(14).height = 4;

  const fim = LINHA_DAS_CONTAS + GRUPOS_DO_RESUMO.reduce((n, [, contas]) => n + 1 + contas.length, 0);
  const letraDe = (id: string) => COLUNAS_DA_DRE.find(c => c.id === id)!.letra;
  /** uma linha: os doze meses, o total e quanto ele é do total geral */
  const linha = (l: number, nome: string, formula: (coluna: string, mes: number) => string, total: string, e: Estilo) => {
    por(aba, 'B' + l, nome, e);
    const n = { ...e, recuo: 0, formato: INTEIRO };
    doMes.forEach((c, i) => por(aba, c + l, f(formula(c, i)), n));
    por(aba, 'O' + l, f(total), { ...n, negrito: true });
    por(aba, 'P' + l, f('IF(O' + fim + '=0,0,O' + l + '/O' + fim + ')'), { ...n, formato: '0.0%', ...(e.negrito ? {} : { cor: TEXTO_FRACO }) });
    aba.getRow(l).height = 17;
  };
  let l = LINHA_DAS_CONTAS;
  for (const [grupo, contas] of GRUPOS_DO_RESUMO) {
    const de = l + 1, ate = l + contas.length;
    linha(l, grupo, c => 'SUM(' + c + de + ':' + c + ate + ')', 'SUM(O' + de + ':O' + ate + ')', { negrito: true, fundo: FUNDO });
    contas.forEach(([id, nome], k) => linha(de + k, nome, (_, i) => 'DRE!' + letraDe(id) + (3 + i), 'DRE!' + letraDe(id) + '15', { recuo: 1 }));
    l = ate + 1;
  }
  linha(fim, 'Total', (_, i) => 'DRE!AL' + (3 + i), 'DRE!AL15', { negrito: true, borda: { top: traco(GRAFITE, 'medium'), bottom: traco(GRAFITE) } });
  aba.getRow(fim).height = 20;
}

/** "Jan/26" (i = -1 é dezembro do ano anterior); escrito, para sair em português em qualquer programa */
function mesDe(ano: number, i: number): string {
  const d = new Date(Date.UTC(ano, i, 1));
  return MES[d.getUTCMonth()] + '/' + String(d.getUTCFullYear()).slice(2);
}

/** A planilha em branco do ano, pronta para o `preencherPlanilhaDaDefis`. */
export async function modeloDaDefis(ano: number): Promise<Uint8Array<ArrayBuffer>> {
  const modulo = await import('exceljs');
  const ExcelJS = modulo.default ?? modulo;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'nads';
  abaResumo(wb, ano);
  abaDre(wb, ano);
  abaLucro(wb, ano);
  abaDefis(wb, ano);
  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
