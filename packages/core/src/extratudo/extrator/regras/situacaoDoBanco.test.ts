import { describe, expect, it } from 'vitest';
import type { ArquivoImportado, EmpresaExtrator, Lancamento } from '../tipos';
import { chequeDaViradaDoAno, diasNegativos, pontaFechadaPeloSaldo, situacaoDoBancoNoPeriodo } from './situacaoDoBanco';
import { soAPontaDoMes } from './bancos';
import { movimentoDoExtrato } from './movimento';

const arq = (id: string, lado: 'banco' | 'sistema', lancamentos: Lancamento[], saldoAnterior?: number): ArquivoImportado =>
  ({ id, lado, nome: id, importadoEm: '2026-10-01T12:00:00Z', modo: 'primeira', lancamentos, ...(saldoAnterior != null ? { saldoAnterior } : {}) });
const L = (data: string, valor: number, historico: string): Lancamento => ({ data, valor, historico });
const emp = (arquivos: ArquivoImportado[]): EmpresaExtrator => ({ nome: 'X', arquivos, auditoria: [] });

// saldo anterior 100,00; 03/03 sai 150,00 (fecha −50,00); 04/03 entra 80,00 (fecha 30,00)
const EXTRATO = [L('2026-03-03', -15000, 'PIX ENVIADO'), L('2026-03-04', 8000, 'PIX RECEBIDO')];
const RAZAO = [L('2026-03-03', -15000, 'Pagamento'), L('2026-03-04', 8000, 'Recebimento')];
const CHEQUE = [L('2026-03-03', 5000, 'Ajuste cheque especial'), L('2026-03-04', -5000, 'Estorno cheque especial')];
const M = ['2026-03'];

describe('cheque especial no banco', () => {
  it('acha os dias que fecham negativos no extrato', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 10000)]);
    expect(diasNegativos(e, 'b', 'b', M)).toEqual([{ data: '2026-03-03', saldo: -5000 }]);
  });
  it('batem, mas com dia negativo e sem o cheque especial: falta o cheque', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 10000), arq('r', 'sistema', RAZAO)]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', M)).toEqual({ tipo: 'falta-cheque', negativos: [{ data: '2026-03-03', saldo: -5000 }], faltam: [{ data: '2026-03-03', saldo: -5000 }] });
  });
  it('com o ajuste e o estorno no razão: Ok (o cheque especial sai da conferência)', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 10000), arq('r', 'sistema', [...RAZAO, ...CHEQUE])]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', M).tipo).toBe('ok');
  });
  it('cheque com o valor errado: não bate (fica pendente)', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 10000), arq('r', 'sistema', [...RAZAO, L('2026-03-03', 4000, 'Ajuste'), L('2026-03-04', -4000, 'Estorno')])]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', M).tipo).toBe('pendente');
  });
  it('o cheque especial que o razão fez do jeito dele (outros valores) e que não mexe no saldo: Ok (06/11/2026)', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 10000), arq('r', 'sistema', [...RAZAO, L('2026-03-03', 4000, 'Ajuste cheque especial'), L('2026-03-05', -4000, 'Estorno cheque especial')])]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', M).tipo).toBe('ok');
  });
  it('o cheque especial do razão que mexe no saldo (sem o estorno): continua pendente', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 10000), arq('r', 'sistema', [...RAZAO, L('2026-03-03', 4000, 'Ajuste cheque especial')])]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', M).tipo).toBe('pendente');
  });
  it('sem dia negativo: Ok direto', () => {
    const e = emp([arq('e', 'banco', EXTRATO, 20000), arq('r', 'sistema', RAZAO)]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', M)).toEqual({ tipo: 'ok', negativos: [] });
  });
});

describe('o cheque especial da virada do ano (até 5 de janeiro)', () => {
  it('reconhece o lançamento do cheque especial de 1º a 5 de janeiro', () => {
    expect(chequeDaViradaDoAno({ data: '2026-01-02', historico: 'Cheque Especial - Banco do Brasil' })).toBe(true);
    expect(chequeDaViradaDoAno({ data: '2026-01-05', historico: '92029 ESTORNO' })).toBe(true);
    expect(chequeDaViradaDoAno({ data: '2026-01-06', historico: 'Cheque Especial - Banco do Brasil' })).toBe(false);
    expect(chequeDaViradaDoAno({ data: '2026-02-02', historico: 'Cheque Especial' })).toBe(false);
    expect(chequeDaViradaDoAno({ data: '2026-01-02', historico: 'Pagamento' })).toBe(false);
  });
  it('no razão de janeiro, sem par no extrato: não fica pendente', () => {
    const e = emp([
      arq('ext', 'banco', [L('2026-01-03', 5000, 'PIX RECEBIDO')], 10000),
      arq('raz', 'sistema', [L('2026-01-03', 5000, 'Recebimento'), L('2026-01-02', 2428, 'Cheque Especial - Banco do Brasil')]),
    ]);
    expect(situacaoDoBancoNoPeriodo(e, 'banco', 'banco', ['2026-01']).tipo).toBe('ok');
  });
});

describe('o estorno do cheque especial do dia anterior ao período (qualquer banco, qualquer mês)', () => {
  it('o extrato abre negativo e o razão traz o estorno nos 5 primeiros dias: certo, mesmo sem dizer "cheque especial"', () => {
    const e = emp([
      arq('ext', 'banco', [L('2026-03-03', 5000, 'PIX RECEBIDO')], -2428),
      arq('raz', 'sistema', [L('2026-03-03', 5000, 'Recebimento'), L('2026-03-02', -2428, 'Pela transferencia de saldo')]),
    ]);
    expect(situacaoDoBancoNoPeriodo(e, 'banco', 'banco', ['2026-03']).tipo).toBe('ok');
  });
  it('depois do dia 5, ou com outro valor: pendente', () => {
    const tarde = emp([
      arq('ext', 'banco', [L('2026-03-03', 5000, 'PIX RECEBIDO')], -2428),
      arq('raz', 'sistema', [L('2026-03-03', 5000, 'Recebimento'), L('2026-03-09', -2428, 'Pela transferencia de saldo')]),
    ]);
    expect(situacaoDoBancoNoPeriodo(tarde, 'banco', 'banco', ['2026-03']).tipo).toBe('pendente');
    const outro = emp([
      arq('ext', 'banco', [L('2026-03-03', 5000, 'PIX RECEBIDO')], -2428),
      arq('raz', 'sistema', [L('2026-03-03', 5000, 'Recebimento'), L('2026-03-02', -1000, 'Pela transferencia de saldo')]),
    ]);
    expect(situacaoDoBancoNoPeriodo(outro, 'banco', 'banco', ['2026-03']).tipo).toBe('pendente');
  });
});

describe('o Ajuste de exercícios anteriores na virada do ano', () => {
  const EX = [L('2026-01-06', -15000, 'PIX ENVIADO')];
  const RZ = [L('2026-01-06', -15000, 'Pagamento')];
  it('de 1º a 4 de janeiro não é acusado, com qualquer valor (06/11/2026)', () => {
    const e = emp([arq('e', 'banco', EX, 20000), arq('r', 'sistema', [...RZ, L('2026-01-02', -12345, 'Ajustes de Exercicios Anteriores')])]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', ['2026-01']).tipo).toBe('ok');
  });
  it('depois do dia 4, com o valor que não bate com o saldo: pendente', () => {
    const e = emp([arq('e', 'banco', EX, 20000), arq('r', 'sistema', [...RZ, L('2026-01-05', -12345, 'Ajustes de Exercicios Anteriores')])]);
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', ['2026-01']).tipo).toBe('pendente');
  });
});

describe('o mês em que o extrato é só a ponta de um PDF de antes (10/11/2026)', () => {
  const ponta = { lancamentos: [L('2026-02-20', 100, 'A'), L('2026-03-03', 200, 'B')] };
  it('começa antes, termina nos primeiros dias e o razão continua: não é o extrato do mês', () => {
    expect(soAPontaDoMes([ponta], [{ lancamentos: [L('2026-03-03', 200, 'B'), L('2026-03-20', 50, 'C')] }], '2026-03')).toBe(true);
    expect(soAPontaDoMes([ponta], [], '2026-03')).toBe(true);
  });
  it('o razão termina junto, o extrato do próprio mês ou o que vai até o fim do mês: é o extrato', () => {
    expect(soAPontaDoMes([ponta], [{ lancamentos: [L('2026-03-03', 200, 'B')] }], '2026-03')).toBe(false);
    expect(soAPontaDoMes([ponta, { lancamentos: [L('2026-03-02', 10, 'X'), L('2026-03-31', 20, 'Y')] }], [], '2026-03')).toBe(false);
    expect(soAPontaDoMes([{ lancamentos: [L('2026-02-20', 100, 'A'), L('2026-03-28', 200, 'B')] }], [], '2026-03')).toBe(false);
  });
});

describe('a ponta de um PDF de antes, com o saldo fechando no mês seguinte (30/11/2026, a 581: "leva em consideração o saldo")', () => {
  // saldo anterior 100,00; fevereiro entra 50,00 (fim de fevereiro 150,00); o PDF vai até 02/03 (sai 20,00) e foi tirado naquela
  // manhã: março continua só no razão (03/03 e 20/03, saem mais 30,00). Abril abre com 100,00
  const PDF = arq('pdf', 'banco', [L('2026-02-10', 5000, 'PIX RECEBIDO'), L('2026-03-02', -2000, 'BOLETO PAGO'), L('2026-03-03', 0, 'REND')].filter(l => l.valor), 10000);
  const RAZAO_MARCO = [L('2026-03-02', -2000, 'Fornecedor'), L('2026-03-03', -1000, 'Tarifa'), L('2026-03-20', -2000, 'Fornecedor')];
  const razao = (marco: Lancamento[]) => arq('r', 'sistema', [L('2026-02-10', 5000, 'Cliente'), ...marco]);
  const abril = (saldo: number) => arq('abr', 'banco', [L('2026-04-01', 700, 'PIX RECEBIDO')], saldo);
  const MESES = ['2026-02', '2026-03', '2026-04'];
  const ABRIL_RAZAO = arq('ra', 'sistema', [L('2026-04-01', 700, 'Cliente')]);

  it('o saldo fecha: março conta (até o dia do PDF lançamento por lançamento, o resto pelo saldo) e o banco fica Ok', () => {
    const e = emp([PDF, razao(RAZAO_MARCO), abril(10000), ABRIL_RAZAO]);
    expect(pontaFechadaPeloSaldo(e, 'b', 'b', '2026-03')).toBe('2026-03-02');
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', MESES).tipo).toBe('ok');
  });
  it('o saldo não fecha (falta lançamento no razão): continua faltando o extrato de março', () => {
    const e = emp([PDF, razao(RAZAO_MARCO.slice(0, 2)), abril(10000), ABRIL_RAZAO]);
    expect(pontaFechadaPeloSaldo(e, 'b', 'b', '2026-03')).toBeNull();
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', MESES).tipo).toBe('pendente');
  });
  it('sem o extrato do mês seguinte com o saldo anterior: não dá para fechar', () => {
    const e = emp([PDF, razao(RAZAO_MARCO), arq('abr', 'banco', [L('2026-04-01', 700, 'PIX RECEBIDO')]), ABRIL_RAZAO]);
    expect(pontaFechadaPeloSaldo(e, 'b', 'b', '2026-03')).toBeNull();
  });
  it('nos dias do PDF, o que falta no razão continua pendência', () => {
    const e = emp([PDF, razao([L('2026-03-03', -1000, 'Tarifa'), L('2026-03-20', -4000, 'Fornecedor')]), abril(10000), ABRIL_RAZAO]);
    expect(pontaFechadaPeloSaldo(e, 'b', 'b', '2026-03')).toBe('2026-03-02');
    expect(situacaoDoBancoNoPeriodo(e, 'b', 'b', MESES).tipo).toBe('pendente');
  });
});

describe('o saldo do dia depois do buraco da ponta (30/11/2026, a 581)', () => {
  it('o extrato do mês seguinte traz o saldo do banco: os dias dali em diante vão por ele (sem negativo que o banco não teve)', () => {
    // o PDF de antes: abre com 100,00, vai até 02/03 (fecha 130,00); o de abril abre com 50,00 (março teve −80,00 que nenhum extrato traz)
    const e = emp([
      arq('pdf', 'banco', [L('2026-02-10', 5000, 'PIX'), L('2026-03-02', -2000, 'BOLETO')], 10000),
      arq('abr', 'banco', [L('2026-04-01', -4000, 'BOLETO')], 5000),
    ]);
    expect(movimentoDoExtrato(e, 'b', 'b', '2026-04').linhas.map(l => l.saldo)).toEqual([1000]);
    expect(diasNegativos(e, 'b', 'b', ['2026-04'])).toEqual([]);
  });
  it('sem buraco (o mês anterior tem o extrato inteiro), a soma segue como sempre', () => {
    const e = emp([
      arq('mar', 'banco', [L('2026-03-02', -2000, 'BOLETO'), L('2026-03-30', 1000, 'PIX')], 10000),
      arq('abr', 'banco', [L('2026-04-01', -4000, 'BOLETO')], 5000),
    ]);
    expect(movimentoDoExtrato(e, 'b', 'b', '2026-04').linhas.map(l => l.saldo)).toEqual([5000]);
  });
});
