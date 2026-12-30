// 292-S2 (17/12/2026): no Pix pago do Sicoob o extrato junta o bloco do pagador (o nome e o CNPJ da própria empresa), e a
// regra de favorecido com o nome da própria empresa (importada do Mister) casava e vencia a regra certa. Dados inventados.
import { describe, expect, it } from 'vitest';
import { regraDaLinha, regraSugerida, semOPagador } from './regras/motor';
import { configVazia, criarRegra } from './regras/mudancas';
import { montarRegistro } from './regras/registro';
import type { ConfigDoLancatudo } from './tipos';

const CNPJ = '11222333000181';
const RAZAO = 'EMPRESA EXEMPLO ALIMENTOS LTDA';
const regra = (c: ConfigDoLancatudo, tipo: 'favorecido' | 'historico', expressao: string, conta: string, quando = new Date('2026-01-01')) =>
  criarRegra(c, { tipo, expressao, sentido: 'saida', conta, comHistoricoDoExtrato: false }, quando, 'Ana');

let config = regra(configVazia(), 'favorecido', 'EMPRESA EXEMPLO ALIMENTOS L', '10101');
config = regra(config, 'historico', 'comissao', '80005');

const COMISSAO = 'DB.TR.C.DIF.TIT.INT FAV.: JOAO DA SILVA TESTE Transferência Pix EMPRESA EXEMPLO ALIMENTOS L 11.222.333 0001-81 comissao Joao DOC.: 12345678';
const GAS = 'TRANSF. PIX SICOOB FAV.: DISTRIBUIDORA DE GAS FICTICIA E AG Transferência Pix EMPRESA EXEMPLO ALIMENTOS L 11.222.333 0001-81 gas DOC.: 99';
const PARA_SI = 'TRANSF. PIX SICOOB FAV.: EMPRESA EXEMPLO ALIMENTOS L Transferência Pix EMPRESA EXEMPLO ALIMENTOS L 11.222.333 0001-81 DOC.: 1';

const registro = (historico: string, c: ConfigDoLancatudo = config, extra: { razaoDaEmpresa?: string } = {}) =>
  montarRegistro({
    dados: { extrato: [{ data: '2026-06-10', valor: -500000, historico }], razaoDoMes: [], modelos: [], razaoInvertido: false },
    banco: 'sicoob', contaDoBanco: '10503', config: c, decisoes: {}, plano: null, cnpjDaEmpresa: CNPJ, ...extra,
  })[0];

describe('292-S2: o bloco do pagador (a própria empresa) não entra no texto das regras', () => {
  it('semOPagador tira o nome e o CNPJ da empresa, e deixa o resto', () => {
    expect(semOPagador(COMISSAO, CNPJ)).toBe('DB.TR.C.DIF.TIT.INT FAV.: JOAO DA SILVA TESTE Transferência Pix comissao Joao DOC.: 12345678');
    // com a barra, sem pontuação: o mesmo
    expect(semOPagador(COMISSAO.replace('11.222.333 0001-81', '11.222.333/0001-81'), CNPJ)).toBe(semOPagador(COMISSAO, CNPJ));
    expect(semOPagador(COMISSAO.replace('11.222.333 0001-81', '11222333000181'), CNPJ)).toBe(semOPagador(COMISSAO, CNPJ));
    // sem o CNPJ da empresa no texto (ou sem o CNPJ dado), nada muda
    expect(semOPagador('PIX EMITIDO OUTRA IF LOJA ALFA', CNPJ)).toBe('PIX EMITIDO OUTRA IF LOJA ALFA');
    expect(semOPagador(COMISSAO, undefined)).toBe(COMISSAO);
  });

  it('sem o "Transferência Pix" na frente, a razão social diz até onde vai o nome', () => {
    const h = 'PIX PAGO FAV.: JOAO DA SILVA TESTE EMPRESA EXEMPLO ALIMENTOS L 11.222.333/0001-81 comissao';
    expect(semOPagador(h, CNPJ, RAZAO)).toBe('PIX PAGO FAV.: JOAO DA SILVA TESTE comissao');
    // sem a razão: sai só o CNPJ
    expect(semOPagador(h, CNPJ)).toBe('PIX PAGO FAV.: JOAO DA SILVA TESTE EMPRESA EXEMPLO ALIMENTOS L comissao');
  });

  it('sem o CNPJ no cadastro, a razão social acha o bloco (o CNPJ logo depois do nome)', () => {
    expect(semOPagador(COMISSAO, '', RAZAO)).toBe(semOPagador(COMISSAO, CNPJ));
    expect(semOPagador(GAS, undefined, RAZAO)).toBe('TRANSF. PIX SICOOB FAV.: DISTRIBUIDORA DE GAS FICTICIA E AG Transferência Pix gas DOC.: 99');
    // o CNPJ de outro, depois do nome de outro: fica
    const outro = 'PIX PAGO FAV.: LOJA ALFA 55.666.777/0001-81 comissao';
    expect(semOPagador(outro, '', RAZAO)).toBe(outro);
    // uma palavra só da razão ("EMPRESA") antes do CNPJ não basta
    const umaPalavra = 'PIX PAGO EMPRESA 55.666.777/0001-81';
    expect(semOPagador(umaPalavra, '', RAZAO)).toBe(umaPalavra);
  });

  it('a 292 de verdade: sem CNPJ no cadastro, com a razão, a comissão vai para "comissao" e o gás fica pendente', () => {
    const semCnpj = (h: string) => montarRegistro({
      dados: { extrato: [{ data: '2026-06-10', valor: -500000, historico: h }], razaoDoMes: [], modelos: [], razaoInvertido: false },
      banco: 'sicoob', contaDoBanco: '10503', config, decisoes: {}, plano: null, razaoDaEmpresa: RAZAO,
    })[0];
    expect(semCnpj(COMISSAO).conta).toBe('80005');
    expect(semCnpj(GAS).situacao).toBe('pendente');
    expect(semCnpj(PARA_SI).conta).toBe('10101');
  });

  it('a comissão vai para a regra "comissao", não para a do nome da empresa', () => {
    const l = registro(COMISSAO);
    expect([l.conta, l.situacao]).toEqual(['80005', 'conciliada']);
  });

  it('sem outra regra que case, a linha fica pendente (não conciliada pela regra da empresa)', () => {
    const l = registro(GAS);
    expect([l.conta, l.situacao]).toEqual([null, 'pendente']);
  });

  it('a transferência para a própria empresa (FAV.: a empresa) continua na regra dela', () => {
    expect(registro(PARA_SI).conta).toBe('10101');
  });

  it('o histórico do lançamento continua o do banco inteiro', () => {
    expect(registro(COMISSAO).historicoDoBanco).toBe(COMISSAO);
  });
});

describe('a regra sugerida sem o CNPJ no Cadastro (30/12/2026)', () => {
  const h = 'PIX PAGO FAV.: LOJA FICTICIA Transferência Pix EMPRESA EXEMPLO ALIMENTOS L 11.222.333/0001-81 aluguel';
  it('o CNPJ do pagador (a própria empresa) não vira o favorecido, e a regra pega a própria linha', () => {
    const s = regraSugerida({ historico: h, valor: -500000 }, '', RAZAO);
    expect(s).toEqual({ tipo: 'historico', expressao: 'PIX PAGO FAV.: LOJA FICTICIA TRANSFERÊNCIA PIX ALUGUEL', sentido: 'saida' });
    const l = montarRegistro({
      dados: { extrato: [{ data: '2026-06-10', valor: -500000, historico: h }], razaoDoMes: [], modelos: [], razaoInvertido: false },
      banco: 'sicoob', contaDoBanco: '10503', config: regra(configVazia(), 'historico', s.expressao, '80005'), decisoes: {}, plano: null, cnpjDaEmpresa: '', razaoDaEmpresa: RAZAO,
    })[0];
    expect([l.conta, l.situacao]).toEqual(['80005', 'conciliada']);
  });
  it('o favorecido de verdade continua achado', () => {
    expect(regraSugerida({ historico: h.replace('LOJA FICTICIA', 'LOJA FICTICIA 44.555.666/0001-81'), valor: -1 }, '', RAZAO)).toMatchObject({ tipo: 'favorecido', expressao: '44555666000181' });
  });
});

describe('292-S2: a regra de favorecido com o nome ou o CNPJ da própria empresa perde de qualquer outra', () => {
  const linha = { historico: 'TRANSF. PIX SICOOB FAV.: EMPRESA EXEMPLO ALIMENTOS L comissao DOC.: 1', valor: -500000 };
  const propria = { cnpj: CNPJ, razaoSocial: RAZAO };

  it('pelo nome: a "comissao" (texto curto) ganha', () => {
    expect(regraDaLinha(config.regras, linha, 'sicoob')?.conta).toBe('10101');
    expect(regraDaLinha(config.regras, linha, 'sicoob', propria)?.conta).toBe('80005');
  });

  it('pelo nome fantasia (as palavras dentro da razão social): também perde', () => {
    const c = regra(regra(configVazia(), 'favorecido', 'EMPRESA ALIMENTOS LTDA', '10101'), 'historico', 'comissao', '80005');
    const l = { ...linha, historico: 'CRED FAV.: EMPRESA ALIMENTOS LTDA comissao' };
    expect(regraDaLinha(c.regras, l, 'sicoob', propria)?.conta).toBe('80005');
  });

  it('pelo CNPJ (com pontuação)', () => {
    const c = regra(regra(configVazia(), 'favorecido', '11.222.333/0001-81', '10101'), 'historico', 'comissao', '80005');
    const l = { ...linha, historico: 'PIX 11.222.333/0001-81 comissao' };
    expect(regraDaLinha(c.regras, l, 'sicoob')?.conta).toBe('10101');
    expect(regraDaLinha(c.regras, l, 'sicoob', propria)?.conta).toBe('80005');
  });

  it('sozinha, ainda casa (a transferência para si mesma)', () => {
    expect(regraDaLinha([config.regras[0]], linha, 'sicoob', propria)?.conta).toBe('10101');
  });

  it('a de outro fornecedor com uma palavra em comum não perde', () => {
    const c = regra(regra(configVazia(), 'favorecido', 'ALIMENTOS BOM PRECO', '21101'), 'historico', 'comissao', '80005');
    const l = { ...linha, historico: 'PIX FAV.: ALIMENTOS BOM PRECO comissao' };
    expect(regraDaLinha(c.regras, l, 'sicoob', propria)?.conta).toBe('21101');
  });

  it('o Registro passa a empresa para o motor (o CNPJ sempre; a razão quando vem)', () => {
    expect(registro(linha.historico).conta).toBe('10101');
    expect(registro(linha.historico, config, { razaoDaEmpresa: RAZAO }).conta).toBe('80005');
  });
});
