// 18/12/2026: rodada 7 das regras e da conferência (REG-3, CONF-1, CONF-2). Dados inventados.
import { describe, expect, it } from 'vitest';
import { conferirRegras, type AvisoDaRegra, type TipoDoAvisoDaRegra } from './regras/conferenciaDasRegras';
import { expressaoCasa } from './regras/motor';
import type { RegraDoLancatudo } from './tipos';

let n = 0;
const regra = (r: Partial<RegraDoLancatudo>): RegraDoLancatudo => ({
  id: 'x' + ++n, tipo: 'historico', expressao: '', sentido: 'saida', conta: '31303', comHistoricoDoExtrato: false, criadaEm: '2026-01-01', por: 'Ana', ...r,
});
const doTipo = (avisos: AvisoDaRegra[], tipo: TipoDoAvisoDaRegra) => avisos.filter(a => a.tipo === tipo);

describe('REG-3: a regra com a letra colada ao número', () => {
  const r = { tipo: 'historico' as const, expressao: 'ABC1234.56789-0 C/C' };
  it('casa o histórico do banco com o espaço', () => {
    expect(expressaoCasa(r, 'ABC 1234.56789-0 C/C')).toBe(true);
    expect(expressaoCasa(r, 'ABC1234.56789-0 C/C')).toBe(true);
  });
  it('não casa outro texto nem outro número', () => {
    expect(expressaoCasa(r, 'ABD 1234.56789-0 C/C')).toBe(false);
    expect(expressaoCasa(r, 'ABC 1234.56780-0 C/C')).toBe(false);
  });
  it('só junta letra com número, não duas palavras', () => {
    expect(expressaoCasa({ tipo: 'historico', expressao: 'LOJAB12345' }, 'LOJA B 12345')).toBe(false);
    expect(expressaoCasa({ tipo: 'historico', expressao: 'LOJAB12345' }, 'LOJAB 12345')).toBe(true);
  });
  it('a curta continua só de palavra inteira', () => {
    expect(expressaoCasa({ tipo: 'historico', expressao: 'B12' }, 'TARIFA B 12')).toBe(false);
  });
});

describe('CONF-1: o número que não se repete aponta o certo', () => {
  const numero = (expressao: string) => doTipo(conferirRegras({ regras: [regra({ expressao })], lembradas: {} }), 'nao-se-repete');
  it.each([
    'XYZ1111.22222-3 C/C',
    'TED ENVIADA 54321-0',
    '0000 13999 107 Pagamento de Boleto',
    'OPERACAO CAPITAL GIRO CONTR 012345678',
    'ENCARGOS LIMITE - 9,99% 7654321',
    'BB GIRO PRONAMPE 123.456.789',
    'IOF S/OPERACAO CREDITO 765432',
    'SEGUROS ALFA 556677',
  ])('"%s" não avisa', expressao => {
    expect(numero(expressao)).toHaveLength(0);
  });
  it('depois da agência do BB, avisa o número que muda', () => {
    const av = numero('13999 765432 Pagamento de Boleto');
    expect(av).toHaveLength(1);
    expect(av[0].texto).toContain('"765432"');
    expect(av[0].texto).not.toContain('"13999"');
  });
  it('o número solto continua avisando, também o separado da letra por pontuação', () => {
    expect(numero('PIX ENVIADO FULANO 987654321')[0].texto).toContain('"987654321"');
    expect(numero('XY-202601 JUROS CONTA')[0].texto).toContain('"202601"');
  });
  it.each(['SEGURANCA ALFA LTDA 987654', 'PIX OPERACAO 123456 FULANO', 'LIMITEX 123456'])('"%s": a palavra parecida com contrato não cala o aviso', expressao => {
    expect(numero(expressao)).toHaveLength(1);
  });
});

describe('CONF-2: o nunca-ganha sem o repetido e sem a genérica que perde de propósito', () => {
  const linhas = [{ historico: 'PAGAMENTO DE BOLETO LOJA ALFA', valor: -100 }, { historico: 'PAGAMENTO DE BOLETO LOJA ALFA', valor: -200 }];
  const conferir = (regras: RegraDoLancatudo[]) => doTipo(conferirRegras({ regras, lembradas: {} }, { banco: 'b1', linhas }), 'nunca-ganha');
  it('a genérica do banco perdendo para a de nome: não avisa', () => {
    expect(conferir([regra({ expressao: 'PAGAMENTO DE BOLETO', conta: '21002' }), regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001' })])).toHaveLength(0);
  });
  it('o mesmo texto em duas contas: só o mesma-expressao', () => {
    const a = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001', criadaEm: '2026-01-01' });
    const b = regra({ tipo: 'favorecido', expressao: 'Loja Alfa', conta: '21002', criadaEm: '2026-02-01' });
    const av = conferirRegras({ regras: [a, b], lembradas: {} }, { banco: 'b1', linhas });
    expect(doTipo(av, 'mesma-expressao')).toHaveLength(1);
    expect(doTipo(av, 'nunca-ganha')).toHaveLength(0);
  });
  it('a de nome perdendo para outra de nome: continua avisando', () => {
    const curta = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '21001' });
    const longa = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA BOLETO', conta: '21002' });
    const ls = [{ historico: 'PAGAMENTO DE BOLETO LOJA ALFA', valor: -100 }];
    const av = doTipo(conferirRegras({ regras: [curta, longa], lembradas: {} }, { banco: 'b1', linhas: ls }), 'nunca-ganha');
    expect(av.map(a => a.regras[0])).toContain(curta.id);
  });
  it('a genérica perdendo para outra genérica: continua avisando', () => {
    const a = regra({ expressao: 'PAGAMENTO', conta: '21001' });
    const b = regra({ expressao: 'PAGAMENTO DE BOLETO', conta: '21002' });
    const av = doTipo(conferirRegras({ regras: [a, b], lembradas: {} }, { banco: 'b1', linhas: [{ historico: 'PAGAMENTO DE BOLETO', valor: -1 }] }), 'nunca-ganha');
    expect(av).toHaveLength(1);
  });
});
