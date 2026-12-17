// Bugs do Registro (17/12/2026): a contrapartida igual à conta do banco e a conta lembrada pelo histórico genérico.
import { describe, expect, it } from 'vitest';
import type { ComprovanteDoLancatudo } from './regras/comprovantes';
import { linhasParaExportar } from './regras/exportacao';
import { chaveLembrada } from './regras/motor';
import { configVazia, criarRegra } from './regras/mudancas';
import { montarRegistro } from './regras/registro';
import type { ConfigDoLancatudo } from './tipos';

const dados = { extrato: [{ data: '2026-09-05', valor: -125000, historico: 'PIX EMITIDO OUTRA IF' }], razaoDoMes: [], modelos: [], razaoInvertido: false };
const base = { dados, banco: 'sicoob', contaDoBanco: '10503', decisoes: {}, plano: null };
const lembrar = (c: ConfigDoLancatudo, chave: string, conta: string): ConfigDoLancatudo =>
  ({ ...c, lembradas: { ...c.lembradas, [chave]: { conta, em: '', por: 'Ana' } as ConfigDoLancatudo['lembradas'][string] } });

describe('X1: a contrapartida não pode ser a conta do próprio banco', () => {
  it('a conta escolhida igual à do banco: pendente, com o problema, e fora da exportação', () => {
    const [l] = montarRegistro({ ...base, config: configVazia(), decisoes: { [montarRegistro({ ...base, config: configVazia() })[0].chave]: { conta: '10503', em: '', por: 'Ana' } } });
    expect(l.situacao).toBe('pendente');
    expect(l.problema).toBe('A conta 10503 é a do próprio banco: escolha a contrapartida');
    expect(linhasParaExportar([l], true)).toEqual([]);
  });

  it('a regra que dá a conta do banco também', () => {
    const config = criarRegra(configVazia(), { tipo: 'historico', expressao: 'PIX EMITIDO', sentido: 'saida', conta: '10503', comHistoricoDoExtrato: false }, new Date(), 'Ana');
    const [l] = montarRegistro({ ...base, config });
    expect([l.situacao, l.problema]).toEqual(['pendente', 'A conta 10503 é a do próprio banco: escolha a contrapartida']);
  });

  it('a partida (juros) na conta do banco', () => {
    const chave = montarRegistro({ ...base, config: configVazia() })[0].chave;
    const [l] = montarRegistro({ ...base, config: configVazia(), decisoes: { [chave]: { conta: '21101', em: '', por: 'Ana', partidas: [{ tipo: 'juros', conta: '10503', valor: 500 }] } } });
    expect([l.situacao, l.problema]).toEqual(['pendente', 'A conta 10503 é a do próprio banco: escolha a contrapartida']);
    expect(linhasParaExportar([l], true)).toEqual([]);
  });

  it('a contrapartida de verdade continua conciliada', () => {
    const chave = montarRegistro({ ...base, config: configVazia() })[0].chave;
    const [l] = montarRegistro({ ...base, config: configVazia(), decisoes: { [chave]: { conta: '21101', em: '', por: 'Ana', partidas: [{ tipo: 'juros', conta: '35101', valor: 500 }] } } });
    expect([l.situacao, l.problema]).toEqual(['conciliada', undefined]);
  });
});

describe('B5: com o CPF/CNPJ no comprovante, não vale a conta lembrada pelo histórico do banco', () => {
  const comp: ComprovanteDoLancatudo = { id: 'c1', nome: 'pix.pdf', data: '2026-09-05', valor: 125000, favorecido: 'OUTRO FORNECEDOR LTDA', documento: '55666777000181', tipo: 'pix', em: '', por: 'Ana' };
  // a conta de outro fornecedor, aprendida pelo nome no histórico do banco ainda sem comprovante; o histórico só com palavras
  // de transação ("PIX EMITIDO OUTRA IF") não vira mais chave (17/12/2026)
  const comNome = { ...base, dados: { ...dados, extrato: [{ ...dados.extrato[0], historico: 'PIX EMITIDO OUTRA IF LOJA ALFA' }] } };
  const config = lembrar(configVazia(), chaveLembrada('PIX EMITIDO OUTRA IF LOJA ALFA', -1)!, '21101');

  it('o histórico genérico não tem conta lembrada', () => {
    expect(chaveLembrada('PIX EMITIDO OUTRA IF', -1)).toBeNull();
  });

  it('o CNPJ que o nads não conhece: a linha fica sem conta', () => {
    const [l] = montarRegistro({ ...comNome, config, comprovantes: [comp] });
    expect([l.conta, l.origem, l.situacao]).toEqual([null, null, 'pendente']);
  });

  it('comprovante sem CPF/CNPJ continua usando o histórico do banco', () => {
    const [l] = montarRegistro({ ...comNome, config, comprovantes: [{ ...comp, documento: '' }] });
    expect([l.conta, l.origem, l.situacao]).toEqual(['21101', 'lembrada', 'conciliada']);
  });

  it('sem comprovante, o histórico do banco vale', () => {
    const [l] = montarRegistro({ ...comNome, config });
    expect([l.conta, l.origem]).toEqual(['21101', 'lembrada']);
  });
});
