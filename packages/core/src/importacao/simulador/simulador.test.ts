import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { planilhaDeImportacao, type LinhaDeImportacao } from '../../extratudo/creditor/arquivos/gerar';
import {
  MENSAGEM_DA_TRAVA, NAO_TEVE_IMPORTACAO, PERGUNTA_DA_DIFERENCA, SIMULADO, SimuladorAlterdata, SimuladorSci,
  centavosDaCelula, dataDaCelula, lerPlanilhaDoAlterdata, type ContaSimulada,
} from '../index';

const linha = (data: string, debito: string, credito: string, valor: number, cod = '1', hist = 'PAGTO NF', doc = ''): LinhaDeImportacao =>
  ({ automatico: '', data, debito, credito, codHistorico: cod, historico: hist, valor, documento: doc });

const PLANO_ALTERDATA: ContaSimulada[] = [
  { codigo: '5', nome: 'BANCO DO BRASIL' }, { codigo: '210', nome: 'FORNECEDORES' }, { codigo: '450', nome: 'DESPESAS BANCÁRIAS' },
  { codigo: '1', nome: 'ATIVO', analitica: false },
];

describe('leitura das células', () => {
  it('data: série do Excel, dd/mm/aaaa e ISO; inválida vira vazio', () => {
    expect(dataDaCelula(46327)).toBe('2026-11-01');
    expect(dataDaCelula('05/11/2026')).toBe('2026-11-05');
    expect(dataDaCelula('2026-11-05')).toBe('2026-11-05');
    expect(dataDaCelula('31/02/2026')).toBe('');
    expect(dataDaCelula('')).toBe('');
  });
  it('valor em centavos: número, 1.234,56 e 1234.56', () => {
    expect(centavosDaCelula(1234.56)).toBe(123456);
    expect(centavosDaCelula('1.234,56')).toBe(123456);
    expect(centavosDaCelula('1234.56')).toBe(123456);
    expect(centavosDaCelula('abc')).toBeNaN();
  });
});

describe('Alterdata (o .xls de 10 colunas do nads)', () => {
  const planilha = planilhaDeImportacao([
    linha('05/11/2026', '210', '5', 1500.5, '1', 'PAGTO NF 123', '123'),
    linha('10/11/2026', '450', '5', 12.9),
  ]);

  it('lê o que o gerador do nads escreve, coluna por coluna', () => {
    const { lancamentos, recusados } = lerPlanilhaDoAlterdata(planilha, PLANO_ALTERDATA);
    expect(recusados).toEqual([]);
    expect(lancamentos).toEqual([
      { linha: 5, data: '2026-11-05', debito: '210', credito: '5', valor: 150050, historico: '1', complemento: 'PAGTO NF 123', documento: '123' },
      { linha: 6, data: '2026-11-10', debito: '450', credito: '5', valor: 1290, historico: '1', complemento: 'PAGTO NF', documento: '' },
    ]);
  });

  it('importa num lote novo, soma nos saldos e libera sem pergunta', () => {
    const alt = new SimuladorAlterdata({ 292: { plano: PLANO_ALTERDATA } });
    const r = alt.importar({ codigo: 292, lote: 'nads Creditor 11/2026', planilha });
    expect(r.ok).toBe(true);
    expect(r.importados).toHaveLength(2);
    expect(alt.saldos(292).get('5')).toBe(-151340);
    expect(alt.liberar(r.lote)).toEqual({ liberado: true, pergunta: '', diferenca: 0 });
  });

  it('a trava contábil derruba a importação inteira, com a mensagem do Alterdata', () => {
    const alt = new SimuladorAlterdata({ 292: { trava: '2026-11-05' } });
    const r = alt.importar({ codigo: 292, lote: 'nads Creditor 11/2026', planilha });
    expect(r.ok).toBe(false);
    expect(r.mensagens).toEqual([MENSAGEM_DA_TRAVA(1), NAO_TEVE_IMPORTACAO]);
    expect(alt.lotes(292)).toHaveLength(0);
  });

  it('a mesma planilha na mesma empresa não entra de novo (a trava do robô)', () => {
    const alt = new SimuladorAlterdata({ 292: {}, 571: {} });
    const a = alt.importar({ codigo: 292, lote: 'L1', planilha });
    const b = alt.importar({ codigo: 292, lote: 'L2', planilha });
    expect(b.mesmoQue).toBe(a.lote);
    expect(alt.lotes(292)).toHaveLength(1);
    expect(alt.importar({ codigo: 571, lote: 'L1', planilha }).ok).toBe(true);
  });

  it('conta fora do plano ou sintética: a linha fica de fora (simulado), o resto entra', () => {
    const alt = new SimuladorAlterdata({ 292: { plano: PLANO_ALTERDATA } });
    const r = alt.importar({ codigo: 292, lote: 'L', planilha: planilhaDeImportacao([linha('05/11/2026', '999', '5', 10), linha('05/11/2026', '1', '5', 10), linha('06/11/2026', '450', '5', 10)]) });
    expect(r.ok).toBe(true);
    expect(r.importados.map(l => l.linha)).toEqual([7]);
    expect(r.recusados).toEqual([
      { linha: 5, motivos: [SIMULADO + 'a conta de débito 999 não existe no plano'] },
      { linha: 6, motivos: [SIMULADO + 'a conta de débito 1 é sintética'] },
    ]);
  });

  it('lote com só um lado: o Liberar pergunta da diferença', () => {
    const alt = new SimuladorAlterdata({ 429: {} });
    const r = alt.importar({ codigo: 429, lote: 'SAIDAS 10/2026', planilha: planilhaDeImportacao([linha('05/11/2026', '210', '', 100), linha('05/11/2026', '450', '5', 50)]) });
    expect(alt.liberar(r.lote, false)).toEqual({ liberado: false, pergunta: PERGUNTA_DA_DIFERENCA, diferenca: 10000 });
    expect(alt.liberar(r.lote).liberado).toBe(true);
  });

  it('as travas do robô antes de abrir o Alterdata', () => {
    const alt = new SimuladorAlterdata({ 292: {} });
    expect(alt.importar({ codigo: 0, lote: 'L', planilha }).erro).toBe('código da empresa inválido');
    expect(alt.importar({ codigo: 292, lote: ' ', planilha }).erro).toBe('sem o nome do lote');
    expect(alt.importar({ codigo: 292, lote: 'L', planilha: new Uint8Array(10) }).erro).toBe('a planilha veio vazia');
    expect(alt.importar({ codigo: 9999, lote: 'L', planilha }).erro).toContain('empresa não cadastrada');
  });
});

// A planilha do gerador nads do SCI (as 11 colunas, títulos na linha 1, Total no fim), como a "Baixar para o SCI" faz.
const CNPJ = '11.222.333/0001-81';
const FORNECEDOR = '44.555.666/0001-81';
function planilhaSci(linhas: (string | number)[][], comTotal = true): Uint8Array {
  const aoa: (string | number)[][] = [['Data', 'Débito', 'Crédito', 'Valor principal', 'Histórico', 'Complemento', 'Documento', 'Lote', 'CNPJ da filial', 'Participante a débito', 'Participante a crédito'], ...linhas];
  if (comTotal) aoa.push(['Total', '', '', linhas.reduce((s, l) => s + Number(l[3]), 0)]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Importar');
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer);
}
const serial = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8)) / 86400000 + 25569;

const PLANO_SCI: ContaSimulada[] = [
  { codigo: '12', classificacao: '1.1.1.02.001', apelido: 'BB', nome: 'BANCO DO BRASIL' },
  { codigo: '301', classificacao: '2.1.1.01.001', nome: 'FORNECEDORES', pedeParticipante: true },
  { codigo: '702', classificacao: '4.2.1.01.002', nome: 'DESPESAS BANCÁRIAS' },
  { codigo: '1', classificacao: '1', nome: 'ATIVO', analitica: false },
];

describe('SCI (o gerador nads, código 13)', () => {
  const sci = () => new SimuladorSci({ '583': { cnpj: CNPJ, plano: PLANO_SCI, historicos: ['1', '17'] } });
  const tela = { empresa: '583', dataInicial: '2026-11-01', dataFinal: '2026-11-30' };

  it('aceita o código curto, o apelido e a classificação; descarta o Total', () => {
    const s = sci();
    const r = s.importar({ ...tela, planilha: planilhaSci([
      [serial('2026-11-05'), '301', 'BB', 1500.5, 1, 'PAGTO NF 123', '123', 'CRED2611', CNPJ, FORNECEDOR, ''],
      [serial('2026-11-10'), '04.2.1.01.002', '12', 12.9, 17, 'TARIFA', '', 'CRED2611', CNPJ, '', ''],
    ]) });
    expect(r.recusados).toEqual([]);
    expect(r.importados.map(l => [l.contaDebito, l.contaCredito, l.valor])).toEqual([['301', '12', 150050], ['702', '12', 1290]]);
    expect(r.descartadas).toEqual([{ linha: 4, texto: 'Total | 1513.4' }]);
    expect(s.saldos('583').get('12')).toBe(-151340);
    expect(r.naoImportados).toBeNull();
  });

  it('participante com CNPJ com letras que confere é aceito', () => {
    const r = sci().importar({ ...tela, planilha: planilhaSci([
      [serial('2026-11-05'), '301', '12', 10, 1, 'letras', '', 'L', CNPJ, '12.ABC.345/01DE-35', ''],
    ]) });
    expect(r.recusados).toEqual([]);
  });

  it('sem a linha Total, o último lançamento some (o "descartar 1" do gerador)', () => {
    const r = sci().importar({ ...tela, planilha: planilhaSci([
      [serial('2026-11-05'), '702', '12', 10, 1, 'A', '', 'L', CNPJ, '', ''],
      [serial('2026-11-06'), '702', '12', 20, 1, 'B', '', 'L', CNPJ, '', ''],
    ], false) });
    expect(r.importados.map(l => l.complemento)).toEqual(['A']);
    expect(r.descartadas[0].texto).toContain('B');
  });

  it('as linhas com problema ficam na naoimportados_, com o motivo; as boas entram', () => {
    const r = sci().importar({ ...tela, planilha: planilhaSci([
      [serial('2026-10-31'), '702', '12', 10, 1, 'fora do mês', '', 'L', CNPJ, '', ''],
      [serial('2026-11-05'), '301', '12', 10, 1, 'sem participante', '', 'L', CNPJ, '', ''],
      [serial('2026-11-05'), '702', '12', 10, 99, 'histórico', '', 'LOTE-GRANDE-DEMAIS', '99.999.999/0001-91', '', ''],
      [serial('2026-11-05'), '1', '1', 0, 1, 'tudo errado', '', 'L', CNPJ, '', ''],
      [serial('2026-11-05'), '702', '12', 10, 1, 'boa', '', 'L', CNPJ, '', ''],
    ]) });
    expect(r.ok).toBe(true);
    expect(r.importados.map(l => l.complemento)).toEqual(['boa']);
    expect(r.recusados.map(x => x.linha)).toEqual([2, 3, 4, 5]);
    expect(r.recusados[0].motivos[0]).toContain('fora do período');
    expect(r.recusados[1].motivos).toEqual([SIMULADO + 'a conta de débito 301 pede o participante']);
    expect(r.recusados[2].motivos.join()).toMatch(/plano de históricos.*passa de 10 letras.*não é da empresa/);
    expect(r.recusados[3].motivos.join()).toMatch(/valor inválido.*sintética.*mesma conta/);
    expect(r.inconsistencias[0]).toMatch(/^Linha 2: /);
    const nao = XLSX.utils.sheet_to_json<unknown[]>(XLSX.read(r.naoImportados!).Sheets.naoimportados, { header: 1 });
    expect(nao).toHaveLength(5);
    expect(nao[1][5]).toBe('fora do mês');
  });

  it('a mesma planilha duas vezes entra em dobro; o lote se exclui pela consulta', () => {
    const s = sci();
    const planilha = planilhaSci([[serial('2026-11-05'), '702', '12', 10, 1, 'X', '', 'CRED2611', CNPJ, '', '']]);
    s.importar({ ...tela, planilha });
    s.importar({ ...tela, planilha });
    expect(s.lancamentos('583', 'CRED2611')).toHaveLength(2);
    expect(s.excluirLote('583', 'CRED2611')).toBe(2);
    expect(s.saldos('583').size).toBe(0);
  });

  it('a filial ligada vale na coluna I', () => {
    const s = new SimuladorSci({ '583': { cnpj: CNPJ, filiais: ['11.222.333/0002-62'] } });
    const r = s.importar({ ...tela, planilha: planilhaSci([[serial('2026-11-05'), '702', '12', 10, 1, 'X', '', 'L', '11.222.333/0002-62', '', '']]) });
    expect(r.recusados).toEqual([]);
  });
});
