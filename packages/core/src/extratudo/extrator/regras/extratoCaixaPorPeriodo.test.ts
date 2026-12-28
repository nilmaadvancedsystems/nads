import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../tipos';
import { extratoDoPdf, type ItemDeTexto } from './extrato';
import { diasNegativos } from './situacaoDoBanco';

// as posições de verdade do OCR do "Extrato por período" da Caixa (chamado 03CP5C, na 474): data 40, documento 127,
// histórico 163, Valor 443 e Saldo 489, as duas alinhadas à esquerda
const linha = (y: number, partes: [string, number][]): ItemDeTexto[] => partes.map(([texto, x]) => ({ texto, x, y, largura: texto.length * 4.5 }));
const lanc = (y: number, data: string, hora: string, hist: string, ...numeros: [string, number][]) =>
  linha(y, [[data, 40], ['-', 79], [hora, 84], ['000000', 127], [hist, 163], ...numeros]);

const cabecalho = [
  ...linha(794, [['CAIXA', 40]]),
  ...linha(760, [['Extrato', 41], ['por', 82], ['período', 102]]),
  ...linha(679, [['Mês', 41], ['Maio', 168]]),
  ...linha(662, [['Período', 41], ['dos', 65], ['lançamentos', 78], ['01/05/2026', 168], ['até', 207], ['31/05/2026', 219]]),
  ...linha(641, [['SALDO', 316], ['ANTERIOR', 339], ['R$', 489], ['5,27', 500], ['C', 515]]),
  ...linha(617, [['Nr', 127], ['Doc', 138], ['Histórico/Complemento', 163], ['Favorecido', 316], ['CPF/CNPJ', 387], ['Valor', 443], ['Saldo', 489]]),
];
const maio = (valorDoDebito: string) => [
  ...cabecalho,
  ...lanc(409, '08/05/2026', '07:57:32', 'PIX', ['5.400,00', 443], ['C', 476], ['27,43', 489], ['C', 509]),
  ...lanc(386, '07/05/2026', '00:00:00', 'SALDO DIA', ['0,00', 443], ['C', 459], ['5.372,57', 489], ['D', 519]),
  ...lanc(363, '07/05/2026', '02:49:09', 'DEBITO PRESTA SIEMP', [valorDoDebito, 443], ['5.372,57D', 489]),
  ...lanc(340, '04/05/2026', '00:00:00', 'SALDO DIA', ['0,00', 443], ['C', 459], ['4,90', 489], ['C', 505]),
  ...lanc(317, '05/05/2026', '02:58:24', 'DEBITO DE IOF', ['0,37', 443], ['D', 459], ['4,90', 489], ['C', 505]),
];
const valorDe = (ls: Lancamento[], data: string) => ls.filter(l => l.data === data).map(l => l.valor);

describe('o "Extrato por período" da Caixa escaneado (chamado 03CP5C, na 474)', () => {
  it('o valor com letra do OCR ("5.377,A7D") é o valor, e não o saldo devedor da linha', () => {
    const r = extratoDoPdf([maio('5.377,A7D')], 'banco', 2026);
    expect(valorDe(r.lancamentos, '2026-05-07')).toEqual([-537747]);
    expect(r.lancamentos.map(l => l.valor)).toEqual([540000, -537747, -37]);
  });

  it('o histórico sai sem a hora, sem o Nr. Doc e sem o resto do C/D (chamado TKAI2P)', () => {
    const paginas = [[
      ...cabecalho,
      ...linha(409, [['08/05/2026', 40], ['-', 79], ['11:12:17', 85], ['DO0NOO', 127], ['DEP', 163], ['DINHEIRO', 178], ['5.400,00', 443], ['C—', 477], ['5.405,27', 489], ['C', 519]]),
    ]];
    expect(extratoDoPdf(paginas, 'banco', 2026).lancamentos.map(l => l.historico)).toEqual(['DEP DINHEIRO']);
  });

  it('sem valor legível na coluna Valor, o valor é a diferença dos saldos, e nunca o saldo da linha', () => {
    const r = extratoDoPdf([maio('5.3#7,A7D')], 'banco', 2026);
    expect(r.lancamentos.map(l => l.valor)).toEqual([540000, -537747, -37]);
  });

  it('o que o OCR leu não parece com a diferença dos saldos: o lançamento fica de fora, e a conferência avisa', () => {
    const r = extratoDoPdf([maio('#x#D')], 'banco', 2026);
    expect(r.lancamentos.map(l => l.valor)).toEqual([540000, -37]);
    expect(r.conferenciaPeloSaldo?.naoFecham).toBe(1);
  });

  it('o saldo do dia negativo do cheque especial sai certo', () => {
    const { lancamentos } = extratoDoPdf([maio('5.377,A7D')], 'banco', 2026);
    const arquivo: ArquivoImportado = { id: 'a', lado: 'banco', nome: 'maio.pdf', importadoEm: '2026-11-09', modo: 'primeira', banco: 'caixa', saldoAnterior: 527, lancamentos };
    const empresa: EmpresaExtrator = { nome: 'T', auditoria: [], arquivos: [arquivo] };
    expect(diasNegativos(empresa, 'caixa', 'caixa', ['2026-05'])).toEqual([{ data: '2026-05-07', saldo: -537257 }]);
  });
});

describe('o OCR da Caixa na 175 (Vitor, 07/12/2026: "tem o 1100,43, porém o sistema não leu")', () => {
  const janeiro = [
    ...cabecalho.filter(i => i.y !== 641),
    ...linha(641, [['SALDO', 316], ['ANTERIOR', 339], ['R$', 489], ['14.242,23', 500], ['C', 533]]),
    ...lanc(500, '02/01/2026', '15:11:35', 'AGUA VIVA', ['838,93', 443], ['D', 467], ['5.585,23', 489], ['C', 519]),
    ...lanc(477, '02/01/2026', '15:09:53', 'FORTLEV', ['2.636,44', 443], ['D', 476], ['6.424,15', 489], ['C', 519]),
    ...lanc(454, '02/01/2026', '15:08:57', 'ICASA', ['1.100,4A3D', 443.7], ['9.060,60', 489], ['C', 519]),
    ...lanc(431, '02/01/2026', '15:07:50', 'HMT', ['2.553,60D', 443], ['10.161,03C', 489]),
    ...lanc(408, '02/01/2026', '15:07:12', 'HANFER', ['1,527,60D', 443.7], ['—12.714,63C', 484]),
  ];
  it('o número a mais, a vírgula no lugar do ponto e o saldo com um dígito errado não tiram nem mudam lançamento', () => {
    const r = extratoDoPdf([janeiro], 'banco', 2026);
    expect(r.lancamentos.map(l => [l.historico, l.valor])).toEqual([['AGUA VIVA', -83893], ['FORTLEV', -263644], ['ICASA', -110043], ['HMT', -255360], ['HANFER', -152760]]);
    expect(r.conferenciaPeloSaldo).toEqual({ conferidos: 5, naoFecham: 0, exemplos: [] });
  });
  it('o C lido como € ("12.115,00€C")', () => {
    const r = extratoDoPdf([[...cabecalho, ...lanc(408, '26/05/2026', '11:27:03', 'DEP DINHEIRO', ['12.115,00€C', 443.7], ['12.120,27', 489], ['C', 523])]], 'banco', 2026);
    expect(r.lancamentos.map(l => l.valor)).toEqual([1211500]);
  });
});

describe('o OCR da Caixa que perde saldos seguidos e a data (28/12/2026, na 40; nomes inventados)', () => {
  const abertura = [...cabecalho.filter(i => i.y !== 641), ...linha(641, [['SALDO', 316], ['ANTERIOR', 339], ['R$', 489], ['80.000,00', 500], ['C', 533]])];
  const dia12 = (terceira: string) => [
    ...abertura,
    ...lanc(500, '12/05/2026', '00:00:00', 'SALDO DIA', ['0,00', 443], ['C', 459], ['73.000,00', 489], ['C', 523]),
    ...lanc(477, '12/05/2026', '16:41:33', 'BETA', ['3.500,00', 443], ['D', 476], ['73.000,00', 489], ['C', 523]),
    ...lanc(454, '12/05/2026', '16:39:42', 'ALFA', ['1.531,04', 443], ['D', 476], ['7#', 489]),
    ...lanc(431, '12/05/2026', '16:36:14', 'GAMA', [terceira, 443], ['D', 480], ['7#', 489]),
  ];
  it('o dígito a mais no valor volta pelo saldo de duas linhas à frente', () => {
    const r = extratoDoPdf([dia12('71.968,96')], 'banco', 2026);
    expect(r.lancamentos.map(l => [l.historico.split(' ')[0], l.valor])).toEqual([['BETA', -350000], ['ALFA', -153104], ['GAMA', -196896]]);
    expect(r.conferenciaPeloSaldo?.naoFecham).toBe(0);
  });
  it('o valor que não parece com o que falta fica como foi lido, com o aviso', () => {
    const r = extratoDoPdf([dia12('45.111,22')], 'banco', 2026);
    expect(r.lancamentos.find(l => l.historico.startsWith('GAMA'))?.valor).toBe(-4511122);
    expect(r.conferenciaPeloSaldo?.naoFecham).toBe(1);
  });
  it('a linha sem a data e com a vírgula perdida entra no dia do Nr. Doc', () => {
    const r = extratoDoPdf([[
      ...abertura,
      ...lanc(500, '24/05/2026', '16:57:05', 'DELTA', ['1.000,00', 443], ['D', 476], ['75.481,05', 489], ['C', 523]),
      ...linha(477, [['-16:41:56', 79], ['231641', 127], ['PAG', 163], ['BOLETO', 183], ['OMEGA', 316], ['3.51895D', 443], ['76.48105', 489], ['C', 523]]),
      ...lanc(454, '19/05/2026', '00:00:00', 'SALDO DIA', ['0,00', 443], ['C', 459], ['80.000,00', 489], ['C', 523]),
    ]], 'banco', 2026);
    expect(r.lancamentos.map(l => [l.data, l.valor])).toEqual([['2026-05-24', -100000], ['2026-05-23', -351895]]);
    expect(r.lancamentos[1].historico).toBe('PAG BOLETO OMEGA');
    expect(r.conferenciaPeloSaldo?.naoFecham).toBe(0);
  });
});

describe('o "Extrato por Período" do aplicativo da Caixa (a 175, 10/2026)', () => {
  it('cada lançamento no dia dele, com o primeiro, o sinal da saída e o nome de baixo', () => {
    const pagina = [
      ...linha(2052, [['Extrato por Período', 24]]), ...linha(1967, [['Ordenar', 313]]),
      ...linha(1912, [['14 de Outubro de 2026, Quarta', 16], ['-', 226], ['feira', 229]]),
      ...linha(1860, [['Recebimento Ted', 83]]), ...linha(1855, [['R$ 171,80', 290]]), ...linha(1833, [['Secretaria E Sedu', 83]]), ...linha(1827, [['14OUT', 318]]), ...linha(1811, [['Quota', 83]]),
      ...linha(1782, [['Recebimento Ted', 83]]), ...linha(1777, [['R$ 578,55', 290]]), ...linha(1755, [['Pm Teste', 83]]), ...linha(1749, [['14OUT', 318]]),
      ...linha(1700, [['Saldo do dia', 36], ['R$ 14.607,63', 250]]),
      ...linha(508, [['02 de Outubro de 2026, Sexta', 16], ['-', 215], ['feira', 218]]),
      ...linha(456, [['Deb Pix Chave', 83]]), ...linha(451, [['-', 269], ['R$ 4.193,00', 275]]), ...linha(429, [['Fulano de Tal', 83]]), ...linha(423, [['02OUT', 318]]),
      ...linha(339, [['Saldo do dia', 36], ['R$ 13.857,28', 250]]), ...linha(274, [['Saldo Anterior', 36], ['R$ 18.050,28', 250]]),
    ];
    const r = extratoDoPdf([pagina], 'banco', 2026);
    expect(r.lancamentos).toEqual([
      { data: '2026-10-14', valor: 17180, historico: 'Recebimento Ted Secretaria E Sedu Quota' },
      { data: '2026-10-14', valor: 57855, historico: 'Recebimento Ted Pm Teste' },
      { data: '2026-10-02', valor: -419300, historico: 'Deb Pix Chave Fulano de Tal' },
    ]);
    expect(r.conferenciaPeloSaldo).toEqual({ conferidos: 2, naoFecham: 0, exemplos: [] });
  });
});

describe('o extrato da Caixa com a Data Efetiva (a 287, 10/2026)', () => {
  const bloco = (y: number, doc: string, linhas: string[], valor: string, saldo: string) => [
    ...linha(y + 5, [['26/10/2026', 54]]), ...linha(y - 6, [['26/10 11:27', 54]]), ...linha(y, [[doc, 151], [valor, 545], [saldo, 717]]),
    ...linhas.flatMap((t, i) => linha(y + 12.75 * ((linhas.length - 1) / 2 - i), [[t, 211]])),
  ];
  it('o tipo, o nome e o complemento ficam no lançamento deles, e o saldo do dia não é lançamento', () => {
    const pagina = [
      ...linha(445, [['Saldo anterior ao período solicitado', 54], ['R$ 1.000,00', 717], ['C', 781]]), ...linha(415, [['Extrato no período de 01/10/2026 à 31/10/2026', 49]]),
      ...linha(390, [['Data', 54]]), ...linha(376, [['Data Efetiva', 54]]), ...linha(383, [['Documento', 151], ['Histórico', 211], ['Valor', 579], ['Saldo', 763]]),
      ...bloco(345, '261127', ['DEB PIX CHAVE', 'DEPOSITO TESTE 00.000.000/0001-', '42', 'E00360305202610261426a4629ab748d'], '- R$ 200,00', 'R$ 800,00 C'),
      ...bloco(294, '261520', ['PIX RECEBIDO DADOS CONTA', 'EDITORA TESTE', 'E6074694820261026182053396600668'], 'R$ 50,00', 'R$ 850,00 C'),
      ...bloco(249, '262117', ['TAR PIX'], '- R$ 8,50', 'R$ 841,50 C'),
      ...linha(217, [['26/10/2026', 54], ['SALDO DIA', 211], ['R$ 841,50 C', 717]]),
    ];
    const r = extratoDoPdf([pagina], 'banco', 2026);
    expect(r.lancamentos).toEqual([
      { data: '2026-10-26', valor: -20000, historico: '261127 DEB PIX CHAVE DEPOSITO TESTE 00.000.000/0001-42' },
      { data: '2026-10-26', valor: 5000, historico: '261520 PIX RECEBIDO DADOS CONTA EDITORA TESTE' },
      { data: '2026-10-26', valor: -850, historico: '262117 TAR PIX' },
    ]);
    expect(r.saldosDoDia).toEqual([{ data: '2026-10-26', saldo: 84150 }]);
    expect(r.conferenciaPeloSaldo).toEqual({ conferidos: 3, naoFecham: 0, exemplos: [] });
  });
});
