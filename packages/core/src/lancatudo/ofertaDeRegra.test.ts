// "Virar regra com um clique" (18/12/2026): a conta aprendida que se repetiu vira a oferta de uma regra. Dados inventados.
import { describe, expect, it } from 'vitest';
import { configDoDocumento } from './regras/documento';
import { chaveLembrada } from './regras/motor';
import { configVazia, criarRegra, dispensarOferta, escolherConta, mesVazio, voltarAOferecer } from './regras/mudancas';
import { ofertasDeRegra, regraDaLembrada, VEZES_PARA_VIRAR_REGRA, type LinhaDaOferta } from './regras/ofertaDeRegra';
import { montarRegistro } from './regras/registro';
import type { ConfigDoLancatudo, ContaLembrada } from './tipos';

const lembrada = (conta: string, exemplo: string, extra: Partial<ContaLembrada> = {}): ContaLembrada => ({ conta, exemplo, em: '2026-10-05T10:00:00.000Z', por: 'Ana', ...extra });
const comLembradas = (lembradas: Record<string, ContaLembrada>): ConfigDoLancatudo => ({ ...configVazia(), lembradas });
const linha = (historicoDoBanco: string, x: Partial<LinhaDaOferta> = {}): LinhaDaOferta => ({
  origem: 'lembrada', conta: '21101', historicoDoBanco, valor: -10000, historico: historicoDoBanco, codHistorico: '', ...x,
});
const BANCO = 'banco-1';

describe('regraDaLembrada', () => {
  it('a chave do CPF/CNPJ vira regra de favorecido com os dígitos', () => {
    const d = regraDaLembrada('s:doc:12345678909', lembrada('21101', '12345678909 PIX EMITIDO FULANO'), []);
    expect(d).toMatchObject({ tipo: 'favorecido', expressao: '12345678909', sentido: 'saida', conta: '21101' });
  });

  it('pelo nome: a palavra genérica (boleto) sai e o acento do exemplo fica', () => {
    const d = regraDaLembrada('s:nome:boleto jose padaria', lembrada('21101', 'PAG BOLETO JOSÉ PADARIA'), []);
    expect(d).toMatchObject({ tipo: 'favorecido', expressao: 'JOSÉ PADARIA', sentido: 'saida' });
  });

  it('o nome que é só rótulo do banco vira regra de texto', () => {
    const d = regraDaLembrada('s:nome:tarifa cobranca', lembrada('41101', 'TARIFA COBRANCA'), []);
    expect(d?.tipo).toBe('historico');
  });

  it('o nome da própria empresa ou curto demais: sem oferta', () => {
    expect(regraDaLembrada('e:nome:alfa servicos', lembrada('11201', 'PIX RECEBIDO ALFA SERVICOS'), [], { razaoSocial: 'ALFA SERVICOS LTDA' })).toBeNull();
    expect(regraDaLembrada('s:nome:oi', lembrada('41101', 'DEB OI'), [])).toBeNull();
  });

  it('o histórico editado igual em todas as linhas vem preenchido; diferente, fica o do extrato', () => {
    const l = lembrada('21101', 'PIX EMITIDO LOJA GAMA');
    const iguais = [linha('PIX EMITIDO LOJA GAMA', { historico: 'Compra de material' }), linha('PIX EMITIDO LOJA GAMA', { historico: 'Compra de material', codHistorico: '12' })];
    expect(regraDaLembrada('s:nome:loja gama', l, iguais)).toMatchObject({ historico: 'Compra de material', codHistorico: '', comHistoricoDoExtrato: false });
    const outros = [linha('PIX EMITIDO LOJA GAMA', { historico: 'Compra de material' }), linha('PIX EMITIDO LOJA GAMA')];
    expect(regraDaLembrada('s:nome:loja gama', l, outros)).toMatchObject({ historico: '', comHistoricoDoExtrato: true });
  });
});

describe('ofertasDeRegra', () => {
  const chave = 's:nome:loja gama';
  const config = comLembradas({ [chave]: lembrada('21101', 'PIX EMITIDO LOJA GAMA') });
  const doMes = (n: number, x: Partial<LinhaDaOferta> = {}) => Array.from({ length: n }, () => linha('PIX EMITIDO LOJA GAMA', { lembrada: chave, ...x }));

  it('o mínimo do dono é 3', () => expect(VEZES_PARA_VIRAR_REGRA).toBe(3));

  it('2 linhas pela conta aprendida (aprendida em outro mês: +1) = 3: oferece', () => {
    const o = ofertasDeRegra(config, doMes(2), { banco: BANCO });
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ chave, vezes: 3, dados: { tipo: 'favorecido', expressao: 'LOJA GAMA', conta: '21101' } });
  });

  it('1 linha só pela conta aprendida: não chega a 3', () => {
    expect(ofertasDeRegra(config, doMes(1), { banco: BANCO })).toEqual([]);
  });

  it('escolhida aqui (pessoa) e mais 1 pela aprendida: 2, sem o +1', () => {
    const ls = [linha('PIX EMITIDO LOJA GAMA', { origem: 'pessoa' }), ...doMes(1)];
    expect(ofertasDeRegra(config, ls, { banco: BANCO })).toEqual([]);
    expect(ofertasDeRegra(config, [...ls, ...doMes(1)], { banco: BANCO })[0]?.vezes).toBe(3);
  });

  it('a linha com outra conta, a ignorada e a de outra chave não contam', () => {
    const ls = [...doMes(1), linha('PIX EMITIDO LOJA GAMA', { origem: 'pessoa', conta: '21999' }), ...doMes(1, { situacao: 'ignorada' })];
    expect(ofertasDeRegra(config, ls, { banco: BANCO })).toEqual([]);
  });

  it('dispensada (semRegra): não oferece', () => {
    expect(ofertasDeRegra(dispensarOferta(config, chave), doMes(3), { banco: BANCO })).toEqual([]);
  });

  it('a regra que já pega o exemplo, ou a mesma regra gravada: não oferece', () => {
    const comTexto = criarRegra(config, { tipo: 'historico', expressao: 'LOJA GAMA', sentido: 'saida', conta: '21101', comHistoricoDoExtrato: true, banco: BANCO }, new Date(0), 'Ana');
    expect(ofertasDeRegra(comTexto, doMes(3), { banco: BANCO })).toEqual([]);
    const deOutroBanco = criarRegra(config, { tipo: 'favorecido', expressao: 'LOJA GAMA', sentido: 'saida', conta: '21101', comHistoricoDoExtrato: true, banco: 'banco-2' }, new Date(0), 'Ana');
    expect(ofertasDeRegra(deOutroBanco, doMes(3), { banco: BANCO })).toHaveLength(1);
  });

  it('a escolha da pessoa com o CPF do comprovante (textoParaAprender) conta pela chave doc:', () => {
    const texto = 'PIX EMITIDO FULANO DE TAL 12345678909';
    const k = chaveLembrada(texto, -10000)!;
    expect(k.startsWith('s:doc:')).toBe(true);
    const c = comLembradas({ [k]: lembrada('21101', texto) });
    const ls = Array.from({ length: 3 }, () => linha('PIX EMITIDO', { origem: 'pessoa', textoParaAprender: texto }));
    const o = ofertasDeRegra(c, ls, { banco: BANCO });
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ chave: k, vezes: 3, dados: { tipo: 'favorecido', expressao: '12345678909' } });
    expect(ofertasDeRegra(c, ls.slice(1), { banco: BANCO })).toEqual([]);
  });

  it('as mais repetidas primeiro', () => {
    const c2 = comLembradas({ ...config.lembradas, 's:nome:posto delta': lembrada('21102', 'PIX EMITIDO POSTO DELTA') });
    const ls = [...doMes(2), ...Array.from({ length: 4 }, () => linha('PIX EMITIDO POSTO DELTA', { conta: '21102', lembrada: 's:nome:posto delta' }))];
    expect(ofertasDeRegra(c2, ls, { banco: BANCO }).map(o => o.chave)).toEqual(['s:nome:posto delta', chave]);
  });
});

describe('o que a oferta precisa do resto do Infinitus', () => {
  it('escolherConta com a mesma conta mantém o "não oferecer"; com outra conta, tira', () => {
    const k = chaveLembrada('PIX EMITIDO LOJA GAMA', -100)!;
    const c = dispensarOferta(comLembradas({ [k]: lembrada('21101', 'PIX EMITIDO LOJA GAMA') }), k);
    const l = { chave: 'x', historicoDoBanco: 'PIX EMITIDO LOJA GAMA', valor: -100 };
    expect(escolherConta(mesVazio('2026-10'), c, BANCO, [l], '21101', new Date(0), 'Ana').config.lembradas[k].semRegra).toBe(true);
    expect(escolherConta(mesVazio('2026-10'), c, BANCO, [l], '21102', new Date(0), 'Ana').config.lembradas[k].semRegra).toBeUndefined();
  });

  it('dispensarOferta devolve a mesma config quando não muda', () => {
    const c = comLembradas({ 's:nome:loja gama': lembrada('21101', 'X', { semRegra: true }) });
    expect(dispensarOferta(c, 's:nome:loja gama')).toBe(c);
    expect(dispensarOferta(c, 's:nome:outra')).toBe(c);
  });

  it('voltarAOferecer desfaz o "não oferecer" e devolve a mesma config quando não muda', () => {
    const k = 's:nome:loja gama';
    const c = comLembradas({ [k]: lembrada('21101', 'X') });
    const volta = voltarAOferecer(dispensarOferta(c, k), k);
    expect(volta.lembradas[k]).toEqual(c.lembradas[k]);
    expect(voltarAOferecer(c, k)).toBe(c);
    expect(voltarAOferecer(c, 's:nome:outra')).toBe(c);
  });

  it('o documento lê o semRegra e ignora o que não é true', () => {
    const c = configDoDocumento({ regras: [], lembradas: { a: { conta: '1', exemplo: 'A', em: '', por: '', semRegra: true }, b: { conta: '2', exemplo: 'B', em: '', por: '', semRegra: 'x' } } });
    expect(c.lembradas.a.semRegra).toBe(true);
    expect('semRegra' in c.lembradas.b).toBe(false);
  });

  it('a linha pela conta aprendida traz a chave; a que já está no razão não', () => {
    const k = chaveLembrada('PIX EMITIDO LOJA GAMA', -125000)!;
    const config = comLembradas({ [k]: lembrada('21101', 'PIX EMITIDO LOJA GAMA') });
    const extrato = [{ data: '2026-10-05', valor: -125000, historico: 'PIX EMITIDO LOJA GAMA' }];
    const base = { banco: BANCO, contaDoBanco: '10503', decisoes: {}, plano: null, config };
    const [l] = montarRegistro({ ...base, dados: { extrato, razaoDoMes: [], modelos: [], razaoInvertido: false } });
    expect([l.origem, l.lembrada]).toEqual(['lembrada', k]);
    const razaoDoMes = [{ data: '2026-10-05', valor: 125000, historico: 'Loja Gama', conta: '21101', complemento: 'PIX EMITIDO LOJA GAMA' }];
    const [n] = montarRegistro({ ...base, dados: { extrato, razaoDoMes, modelos: [], razaoInvertido: true } });
    expect(n.origem).toBe('lancada');
    expect(n.lembrada).toBeUndefined();
  });
});
