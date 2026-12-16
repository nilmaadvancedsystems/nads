// As partidas da linha (juros, multa, desconto e tarifa ao lado do principal): o principal, os problemas, a gravação e os
// lançamentos para o Alterdata, que têm de fechar a conta do banco com o extrato.
import { describe, expect, it } from 'vitest';
import type { ContaDoPlano } from '../empresas/cadastro/tipos';
import type { Lancamento } from '../extratudo/extrator/tipos';
import { configVazia, gravarLinha, lancamentosParaImportar, mesVazio, montarRegistro, problemaDasPartidas, valorDoPrincipal, type DadosDoBanco } from './index';

const AGORA = new Date('2026-11-17T12:00:00Z');
const PLANO: ContaDoPlano[] = [
  { codigo: '10503', nome: 'Banco Sicoob', classificacao: '1.1.1.02.003', ordem: 1 },
  { codigo: '32016', nome: 'Fornecedor Beta', classificacao: '2.1.1.01.016', ordem: 2 },
  { codigo: '41201', nome: 'Juros pagos', classificacao: '4.1.2.01.001', ordem: 3 },
  { codigo: '42102', nome: 'Descontos obtidos', classificacao: '3.1.2.01.002', ordem: 4 },
  { codigo: '11201', nome: 'Cliente Alfa', classificacao: '1.1.2.01.001', ordem: 5 },
  { codigo: '81012', nome: 'Tarifas bancárias', classificacao: '4.1.2.01.012', ordem: 6 },
];
const EXTRATO: Lancamento[] = [
  { data: '2026-09-03', valor: -2244000, historico: 'PAGTO BOLETO FORNECEDOR BETA' },
  { data: '2026-09-04', valor: 980000, historico: 'LIQUIDACAO BOLETO CLIENTE ALFA' },
];
const dados = (): DadosDoBanco => ({ extrato: EXTRATO, razaoDoMes: [], modelos: [], razaoInvertido: false });
const base = { banco: 'sicoob', contaDoBanco: '10503', plano: PLANO };

/** o saldo que os lançamentos deixam na conta do banco (débito +, crédito −), em centavos */
const saldoNoBanco = (ls: ReturnType<typeof lancamentosParaImportar>) =>
  Math.round(ls.reduce((s, x) => s + (x.debito === '10503' ? x.valor : 0) - (x.credito === '10503' ? x.valor : 0), 0) * 100);

describe('o principal da linha', () => {
  it('numa saída, juros e tarifa somam e o desconto abate', () => {
    expect(valorDoPrincipal(-2244000, [{ tipo: 'juros', conta: '41201', valor: 14000 }])).toBe(2230000);
    expect(valorDoPrincipal(-100000, [{ tipo: 'desconto', conta: '42102', valor: 5000 }, { tipo: 'tarifa', conta: '81012', valor: 300 }])).toBe(104700);
  });
  it('numa entrada, juros somam; desconto e tarifa abatem', () => {
    expect(valorDoPrincipal(980000, [{ tipo: 'juros', conta: '41201', valor: 20000 }, { tipo: 'tarifa', conta: '81012', valor: 250 }])).toBe(960250);
  });
  it('acusa conta ou valor faltando e principal que não fica positivo', () => {
    expect(problemaDasPartidas(-10000, [{ tipo: 'juros', conta: '', valor: 100 }])).toMatch(/conta do juros/);
    expect(problemaDasPartidas(-10000, [{ tipo: 'multa', conta: '41201', valor: 0 }])).toMatch(/valor da multa/);
    expect(problemaDasPartidas(-10000, [{ tipo: 'juros', conta: '41201', valor: 10000 }])).toMatch(/passam do valor/);
    expect(problemaDasPartidas(-10000, [{ tipo: 'juros', conta: '41201', valor: 500 }])).toBeNull();
  });
});

describe('gravar as partidas e exportar', () => {
  const l0 = montarRegistro({ ...base, dados: dados(), config: configVazia(), decisoes: {} });

  it('o pagamento com juros vira dois lançamentos e fecha com o banco', () => {
    const r = gravarLinha(mesVazio('2026-09'), configVazia(), 'sicoob', l0[0],
      { conta: '32016', historico: l0[0].historico, codHistorico: '', documento: '', partidas: [{ tipo: 'juros', conta: '41201', valor: 14000 }] }, AGORA, 'Ana');
    const l1 = montarRegistro({ ...base, dados: dados(), config: r.config, decisoes: r.mes.decisoes.sicoob });
    expect(l1[0]).toMatchObject({ conta: '32016', situacao: 'conciliada', partidas: [{ tipo: 'juros', conta: '41201', valor: 14000 }] });
    const ls = lancamentosParaImportar([l1[0]]);
    expect(ls).toHaveLength(2);
    expect(ls[0]).toMatchObject({ debito: '32016', credito: '10503', valor: 22300 });
    expect(ls[1]).toMatchObject({ debito: '41201', credito: '10503', valor: 140 });
    expect(saldoNoBanco(ls)).toBe(-2244000);
  });

  it('o recebimento com desconto e tarifa fecha com o banco', () => {
    const partidas = [{ tipo: 'desconto' as const, conta: '42102', valor: 10000 }, { tipo: 'tarifa' as const, conta: '81012', valor: 250 }];
    const r = gravarLinha(mesVazio('2026-09'), configVazia(), 'sicoob', l0[1], { conta: '11201', historico: l0[1].historico, codHistorico: '', documento: '', partidas }, AGORA, 'Ana');
    const l1 = montarRegistro({ ...base, dados: dados(), config: r.config, decisoes: r.mes.decisoes.sicoob });
    const ls = lancamentosParaImportar([l1[1]]);
    expect(ls[0]).toMatchObject({ debito: '10503', credito: '11201', valor: 9902.5 });
    expect(ls.slice(1).every(x => x.credito === '10503')).toBe(true);
    expect(saldoNoBanco(ls)).toBe(980000);
  });

  it('partida sem conta deixa a linha pendente; tirar as partidas não guarda nada a mais', () => {
    const r = gravarLinha(mesVazio('2026-09'), configVazia(), 'sicoob', l0[0],
      { conta: '32016', historico: l0[0].historico, codHistorico: '', documento: '', partidas: [{ tipo: 'multa', conta: '', valor: 500 }] }, AGORA, 'Ana');
    const l1 = montarRegistro({ ...base, dados: dados(), config: r.config, decisoes: r.mes.decisoes.sicoob });
    expect(l1[0]).toMatchObject({ situacao: 'pendente', problema: expect.stringMatching(/conta da multa/) });
    const r2 = gravarLinha(r.mes, r.config, 'sicoob', l1[0], { conta: '32016', historico: l1[0].historico, codHistorico: '', documento: '', partidas: [] }, AGORA, 'Ana');
    expect(r2.mes.decisoes.sicoob[l0[0].chave].partidas).toBeUndefined();
  });

  it('conta da partida fora do plano também deixa pendente', () => {
    const r = gravarLinha(mesVazio('2026-09'), configVazia(), 'sicoob', l0[0],
      { conta: '32016', historico: l0[0].historico, codHistorico: '', documento: '', partidas: [{ tipo: 'juros', conta: '99999', valor: 100 }] }, AGORA, 'Ana');
    expect(montarRegistro({ ...base, dados: dados(), config: r.config, decisoes: r.mes.decisoes.sicoob })[0].situacao).toBe('pendente');
  });
});
