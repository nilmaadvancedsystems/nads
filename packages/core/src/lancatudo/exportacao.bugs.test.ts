// Bugs da exportação do Infinitus (17/12/2026): F2 (o mês inteiro de novo), F4 (histórico da partida longo), F6 (linha sem valor).
// Dados inventados.
import { describe, expect, it } from 'vitest';
import type { DecisaoDaLinha, LinhaDoRegistro } from './tipos';
import { lancamentosDaLinha, lancamentosParaImportar, linhasParaExportar } from './regras/exportacao';
import { configVazia, linhasJaExportadas, mesVazio, registrarExportacao, separarJaExportadas } from './regras/mudancas';
import { chavesDasLinhas, montarRegistro } from './regras/registro';

const extrato = [
  { data: '2026-09-02', valor: -10000, historico: 'PIX EMIT FORNECEDOR A' },
  { data: '2026-09-03', valor: -20000, historico: 'PIX EMIT FORNECEDOR B' },
  { data: '2026-09-04', valor: 30000, historico: 'PIX RECEB CLIENTE C' },
];
const dados = { extrato, razaoDoMes: [], modelos: [], razaoInvertido: false };
const chaves = chavesDasLinhas(extrato);
const dec = (conta: string): DecisaoDaLinha => ({ conta, em: '', por: 'teste' });
const registro = (decisoes: Record<string, DecisaoDaLinha>) =>
  montarRegistro({ dados, banco: 'b1', contaDoBanco: '1050', config: configVazia(), decisoes, plano: null });

describe('F2: exportar de novo o mês leva só as linhas que ainda não foram', () => {
  it('a 2ª exportação, depois de conciliar mais uma linha, leva só a nova', () => {
    // 1ª exportação: duas linhas conciliadas
    let ls = registro({ [chaves[0]]: dec('2100'), [chaves[1]]: dec('2100') });
    let m = mesVazio('2026-09');
    const primeira = separarJaExportadas(linhasParaExportar(ls), linhasJaExportadas(m, 'b1', 'alterdata'));
    expect(primeira.novas.map(l => l.chave)).toEqual([chaves[0], chaves[1]]);
    m = registrarExportacao(m, { em: '2026-10-01T10:00:00Z', por: 'teste', banco: 'b1', quantidade: 2, destino: 'arquivo', chaves: primeira.novas.map(l => l.chave) });
    // concilia a 3ª e exporta de novo
    ls = registro({ [chaves[0]]: dec('2100'), [chaves[1]]: dec('2100'), [chaves[2]]: dec('1100') });
    const segunda = separarJaExportadas(linhasParaExportar(ls), linhasJaExportadas(m, 'b1', 'alterdata'));
    expect(segunda.novas.map(l => l.chave)).toEqual([chaves[2]]);
    expect(segunda.jaExportadas.map(l => l.chave)).toEqual([chaves[0], chaves[1]]);
    expect(lancamentosParaImportar(segunda.novas)).toHaveLength(1);
  });

  it('o arquivo e o robô do Alterdata contam juntos; o SCI fica à parte', () => {
    let m = mesVazio('2026-09');
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'b1', quantidade: 1, destino: 'arquivo', chaves: ['a'] });
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'b1', quantidade: 1, destino: 'alterdata', chaves: ['b'] });
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'b1', quantidade: 1, destino: 'sci', chaves: ['c'] });
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'b1', quantidade: 1, destino: 'lancamentos', chaves: ['d'] });
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'b1', quantidade: 1, destino: 'conferencia', chaves: ['e'] });
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'outro', quantidade: 1, destino: 'arquivo', chaves: ['f'] });
    expect([...linhasJaExportadas(m, 'b1', 'alterdata')].sort()).toEqual(['a', 'b']);
    expect([...linhasJaExportadas(m, 'b1', 'sci')].sort()).toEqual(['c', 'd']);
  });

  it('exportação antiga, sem chaves, não conta', () => {
    let m = mesVazio('2026-09');
    m = registrarExportacao(m, { em: 'x', por: 't', banco: 'b1', quantidade: 3, destino: 'arquivo' });
    expect(linhasJaExportadas(m, 'b1', 'alterdata').size).toBe(0);
  });

  it('registrarExportacao grava as chaves', () => {
    const m = registrarExportacao(mesVazio('2026-09'), { em: 'x', por: 't', banco: 'b1', quantidade: 2, destino: 'arquivo', chaves: ['a', 'b'] });
    expect(m.exportacoes[0].chaves).toEqual(['a', 'b']);
  });
});

describe('F4: o histórico da partida cabe no .xls', () => {
  it('"Juros " + um histórico de 250 sai com no máximo 250', () => {
    const l: LinhaDoRegistro = {
      chave: 'k', data: '2026-09-02', valor: -10500, historicoDoBanco: 'x', historico: 'H'.repeat(250), codHistorico: '', documento: '',
      contaDoBanco: '1050', conta: '2100', nomeDaConta: '', origem: 'pessoa', situacao: 'conciliada',
      partidas: [{ tipo: 'juros', conta: '4200', valor: 500 }],
    };
    for (const x of lancamentosDaLinha(l)) expect(x.historico.length).toBeLessThanOrEqual(250);
    expect(lancamentosDaLinha(l)[1].historico.startsWith('Juros H')).toBe(true);
  });
});

describe('F6: linha do extrato com valor 0', () => {
  it('fica pendente com o problema e não exporta', () => {
    const d = { extrato: [{ data: '2026-09-02', valor: 0, historico: 'SALDO ANTERIOR' }], razaoDoMes: [], modelos: [], razaoInvertido: false };
    const k = chavesDasLinhas(d.extrato);
    const ls = montarRegistro({ dados: d, banco: 'b1', contaDoBanco: '1050', config: configVazia(), decisoes: { [k[0]]: dec('2100') }, plano: null });
    expect(ls[0].problema).toBe('Linha sem valor no extrato');
    expect(ls[0].situacao).toBe('pendente');
    expect(lancamentosParaImportar(ls)).toHaveLength(0);
  });
});
