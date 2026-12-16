import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, ArquivoLido, EmpresaExtrator, Lancamento } from '../tipos';
import { importar, relerExtrato, semOConsolidadoNoMes } from './importacao';
import { modeloDoBradesco } from '../arquivos/leitura';

const l = (data: string, valor: number): Lancamento => ({ data, valor, historico: 'H' });
const arq = (id: string, lancamentos: Lancamento[], extra: Partial<ArquivoImportado> = {}): ArquivoImportado =>
  ({ id, lado: 'banco', nome: id + '.pdf', importadoEm: '2026-10-01', modo: 'primeira', lancamentos, ...extra });
const junho = [l('2026-06-01', 100), l('2026-06-02', -50)];

describe('o Bradesco sem o consolidado: o mês laranja (Vitor, 09/12/2026, na 49)', () => {
  it('o mês só com o extrato simples fica laranja; com o consolidado, ou de outro banco, não', () => {
    expect(semOConsolidadoNoMes([arq('a', junho, { modeloDoBradesco: 'simples' })], '2026-06')).toBe(true);
    expect(semOConsolidadoNoMes([arq('a', junho, { modeloDoBradesco: 'consolidado' })], '2026-06')).toBe(false);
    expect(semOConsolidadoNoMes([arq('a', junho, { modeloDoBradesco: 'simples' }), arq('b', junho, { modeloDoBradesco: 'consolidado' })], '2026-06')).toBe(false);
    expect(semOConsolidadoNoMes([arq('a', junho)], '2026-06')).toBe(false);
    // o simples de junho não pinta julho
    expect(semOConsolidadoNoMes([arq('a', junho, { modeloDoBradesco: 'simples' })], '2026-07')).toBe(false);
  });

  it('a importação e a releitura guardam o modelo do extrato', () => {
    const vazia: EmpresaExtrator = { nome: 'T', auditoria: [], arquivos: [] };
    const lido: ArquivoLido = { nome: '06-2026.pdf', lancamentos: junho, erro: null, modeloDoBradesco: 'simples' };
    const r = importar(vazia, 'banco', [lido], 'primeira', new Date('2026-12-09'), () => 'n');
    expect(r.empresa.arquivos[0].modeloDoBradesco).toBe('simples');
    // relido pelo leitor novo, o mesmo movimento: só marca o leitor e o modelo
    const semModelo: EmpresaExtrator = { ...vazia, arquivos: [arq('x', junho)] };
    const relido = relerExtrato(semModelo, 'x', { ...lido, modeloDoBradesco: 'consolidado' }, new Date('2026-12-09'));
    expect(relido.arquivos[0].modeloDoBradesco).toBe('consolidado');
  });

  it('quem diz é o movimento do Invest Fácil: com as aplicações e os resgates é o consolidado; só o rendimento, o simples', () => {
    const h = (historico: string) => ({ historico });
    expect(modeloDoBradesco([h('APLIC.INVEST FACIL 8703557'), h('RENTAB.INVEST FACILCRED* 13654'), h('PIX RECEBIDO')])).toEqual({ modeloDoBradesco: 'consolidado' });
    expect(modeloDoBradesco([h('Resgate Invest Facil 0900727')])).toEqual({ modeloDoBradesco: 'consolidado' });
    // o junho da 49: só o rendimento
    expect(modeloDoBradesco([h('RENTAB.INVEST FACILCRED* 13654'), h('RENTAB.INVEST FACILCRED* 1613835'), h('PIX RECEBIDO')])).toEqual({ modeloDoBradesco: 'simples' });
    // a conta sem o Invest Fácil (e os outros bancos): nada a dizer
    expect(modeloDoBradesco([h('PIX RECEBIDO'), h('APLICACAO CDB')])).toEqual({});
  });
});
