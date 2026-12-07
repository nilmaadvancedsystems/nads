import { describe, expect, it } from 'vitest';
import { competenciaDaConferencia, conferirImportacao, correcaoDaImportacao, jaImportados, linhasParaImportar, problemaDaCorrecao, type LancamentoDaConsulta, type LancamentoSci, type LinhaImportada } from './index';

const lanc = (m: Partial<LancamentoSci> = {}): LancamentoSci => ({
  data: '2026-11-05', debito: '148', credito: '7', valor: 10000, historico: '813', complemento: 'NF 10 PADARIA SÃO JOÃO', documento: '10', lote: '', cnpjEmpresa: '',
  participanteD: '', participanteC: '', nomeD: '', nomeC: '', origem: 'teste', problemas: [], ...m,
});
const noSci = (l: LancamentoSci, lote: string, m: Partial<LancamentoDaConsulta> = {}): LancamentoDaConsulta => ({
  data: l.data, debito: l.debito, credito: l.credito, valor: l.valor, historico: l.historico, complemento: l.complemento, documento: '', tipo: 'Lançamento contábil',
  participanteD: '', participanteC: '', lancadoEm: '', alteradoEm: '', lote, ...m,
});
const importadas = (ls: LancamentoSci[], ano = '2026'): LinhaImportada[] => linhasParaImportar(ls).map((l, i) => ({ ...l, ano, chave: 'M00001200' + (i + 1) }));

describe('importar no SCI: conferir pela chave', () => {
  it('diz o que está certo, faltando, diferente e repetido', () => {
    const ls = importadas([lanc(), lanc({ valor: 200 }), lanc({ valor: 300 }), lanc({ valor: 400 })]);
    const r = conferirImportacao(ls, [
      noSci(ls[0].lancamento, 'M000012001', { debito: '0148', complemento: 'nf 10 padaria sao joao' }),
      noSci(ls[1].lancamento, 'M000012002', { valor: 250, credito: '8' }),
      noSci(ls[3].lancamento, 'M000012004'), noSci(ls[3].lancamento, 'M000012004'),
    ]);
    expect(r.map(l => l.situacao)).toEqual(['certo', 'diferente', 'faltando', 'repetido']);
    expect(r[1].diferencas).toEqual(['crédito: no SCI 8', 'valor: no SCI 2,50']);
    expect(correcaoDaImportacao(r)).toEqual({ excluir: [{ chave: 'M000012002', ano: '2026' }, { chave: 'M000012004', ano: '2026' }], importar: ['2.1', '3.1'] });
  });
  it('a mesma chave de outro ano não vale', () => {
    const ls = importadas([lanc()]);
    expect(conferirImportacao(ls, [noSci(lanc({ data: '2025-11-05' }), 'M000012001')])[0].situacao).toBe('faltando');
  });
  it('tudo certo: nada a corrigir; a linha mudada na tela vai', () => {
    const ls = importadas([lanc(), lanc({ valor: 5 })]);
    const r = conferirImportacao(ls, ls.map(l => noSci(l.lancamento, l.chave)));
    expect(correcaoDaImportacao(r)).toEqual({ excluir: [], importar: [] });
    r[1] = { ...r[1], mudada: true };
    expect(correcaoDaImportacao(r)).toEqual({ excluir: [{ chave: 'M000012002', ano: '2026' }], importar: ['2.1'] });
  });
  it('o múltiplo anda inteiro e tem de fechar', () => {
    const ls = importadas([lanc({ debito: '', valor: 300 }), lanc({ credito: '', valor: 100 }), lanc({ credito: '', valor: 200 }), lanc()]);
    expect(ls.map(l => l.id)).toEqual(['1.1', '1.2', '1.3', '2.1']);
    const r = conferirImportacao(ls, ls.filter((_, i) => i !== 1).map(l => noSci(l.lancamento, l.chave)));
    const c = correcaoDaImportacao(r);
    expect(c.importar).toEqual(['1.1', '1.2', '1.3']);
    expect(c.excluir.map(e => e.chave)).toEqual(['M000012001', 'M000012003']);
    expect(problemaDaCorrecao(r, c.importar)).toBe('');
    r[1] = { ...r[1], mudada: true, lancamento: lanc({ credito: '', valor: 150 }) };
    expect(correcaoDaImportacao(r).importar).toEqual(['1.1', '1.2', '1.3']);
    expect(problemaDaCorrecao(r, c.importar)).toMatch(/não fecha: diferença de 0,50/);
  });
  it('a competência: o mês, ou o ano quando tem mais de um (contando a data que está no SCI)', () => {
    const ls = importadas([lanc()]);
    expect(competenciaDaConferencia(ls)).toBe('11/2026');
    expect(competenciaDaConferencia([{ ...ls[0], dataNoSci: '2026-10-31' }])).toBe('00/2026');
    expect(competenciaDaConferencia([])).toBe('');
  });
  it('só os prontos vão, e o clique repetido é avisado', () => {
    const novas = linhasParaImportar([lanc(), lanc({ problemas: ['sem data'] })]);
    expect(novas).toHaveLength(1);
    expect(jaImportados(novas, importadas([lanc()]))).toBe(1);
    expect(jaImportados(novas, importadas([lanc({ valor: 1 })]))).toBe(0);
  });
});
