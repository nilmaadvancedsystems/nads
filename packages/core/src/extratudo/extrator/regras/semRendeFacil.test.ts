import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, ArquivoLido, Lancamento } from '../tipos';
import { semRendeFacilDoBB } from '../arquivos/leitura';
import { empresaNova, extratoSemAplicacoesNoMes, importar, leituraCobreOArquivo, osCompletos, releituraPerderiaMes, relerExtrato } from './importacao';

const l = (dia: string, valor: number, historico: string): Lancamento => ({ data: '2026-10-' + dia, valor, historico });
const mensal = [l('19', 235600, 'Pix - Recebido'), l('20', -1045734, 'Pagamento de Impostos'), l('21', -500, 'Tarifa')];
const consultas = [...mensal, l('20', 275642, '798 BB Rende Fácil 9.903 Rende Facil')];
const TEXTO = 'Extrato de Conta Corrente Posição Outubro/2026 Saldo do dia 7.356,42 C Conta corrente + Rende Fácil';
const lido = (lancamentos: Lancamento[], extra: Partial<ArquivoLido> = {}): ArquivoLido => ({ nome: '10-2026.pdf', lancamentos, erro: null, ...extra });
const arq = (lancamentos: Lancamento[], extra: Partial<ArquivoImportado> = {}): ArquivoImportado => ({ id: 'a' + lancamentos.length, lado: 'banco', nome: '10-2026.pdf', importadoEm: '2026-12-23', modo: 'primeira', lancamentos, ...extra });

describe('o extrato mensal do BB não lista o Rende Fácil (28/12/2026, na 174)', () => {
  it('é o do saldo "Conta corrente + Rende Fácil" sem nenhuma linha dele', () => {
    expect(semRendeFacilDoBB(TEXTO, mensal)).toEqual({ semRendeFacil: true });
    expect(semRendeFacilDoBB(TEXTO, consultas)).toEqual({});
    expect(semRendeFacilDoBB('Consultas - Extrato de conta corrente', mensal)).toEqual({});
  });
  it('o mês só com ele fica marcado; com o das Consultas, não', () => {
    expect(extratoSemAplicacoesNoMes([arq(mensal, { semRendeFacil: true })], '2026-10')).toBe('bb');
    expect(extratoSemAplicacoesNoMes([arq(mensal, { semRendeFacil: true }), arq(consultas)], '2026-10')).toBeNull();
    expect(extratoSemAplicacoesNoMes([arq(mensal, { modeloDoBradesco: 'simples' })], '2026-10')).toBe('bradesco');
    expect(extratoSemAplicacoesNoMes([arq(mensal, { semRendeFacil: true })], '2026-09')).toBeNull();
  });
  it('a marca é gravada na importação e sai na releitura com o completo', () => {
    const e = importar(empresaNova('T'), 'banco', [lido(mensal, { semRendeFacil: true })], 'primeira', new Date('2026-12-23'), () => 'a1').empresa;
    expect(e.arquivos[0].semRendeFacil).toBe(true);
    expect(relerExtrato(e, e.arquivos[0].id, lido(consultas), new Date('2026-12-28')).arquivos[0].semRendeFacil).toBeUndefined();
  });
  it('a releitura não troca o completo pelo que não lista as aplicações', () => {
    expect(releituraPerderiaMes(arq(consultas), lido(mensal, { semRendeFacil: true }))).toBe(true);
    expect(leituraCobreOArquivo(arq(consultas), lido(mensal, { semRendeFacil: true }))).toBe(false);
    expect(leituraCobreOArquivo(arq(mensal, { semRendeFacil: true }), lido(consultas))).toBe(true);
    expect(leituraCobreOArquivo(arq(mensal, { modeloDoBradesco: 'consolidado' }), lido(mensal, { modeloDoBradesco: 'simples' }))).toBe(false);
  });
  it('de dois PDFs do mês, fica o completo; sem nenhum completo, ficam todos', () => {
    const a = lido(mensal, { semRendeFacil: true }), b = lido(consultas);
    expect(osCompletos([a, b], x => x)).toEqual([b]);
    expect(osCompletos([a], x => x)).toEqual([a]);
  });
});
