// 54-S1 (17/12/2026): o número do documento entra no meio do histórico ("RESGATE FUNDOS 52647 AUTOMATICO", "PIX RECEBIDO
// 650339 REM: ...") e a regra importada do Mister, sem *, não casava. 309-S1: o cadastro só com a razão social (sem CNPJ)
// ainda tira o bloco do pagador. Dados inventados.
import { describe, expect, it } from 'vitest';
import { expressaoCasa, regraDaLinha } from './regras/motor';
import { configVazia, criarRegra } from './regras/mudancas';
import { faixaDoExtratoNoMes, montarRegistro } from './regras/registro';

const hist = (expressao: string) => ({ tipo: 'historico' as const, expressao });

describe('54-S1: o número do documento no meio do histórico não impede a regra de palavras', () => {
  it('as regras do Mister casam com o número no meio', () => {
    expect(expressaoCasa(hist('RESGATE FUNDOS AUTOMATICO'), 'RESGATE FUNDOS 52647 AUTOMATICO')).toBe(true);
    expect(expressaoCasa(hist('PIX RECEBIDO REM'), 'PIX RECEBIDO 650339 REM: MARIA DE TESTE SOUZA')).toBe(true);
    expect(expressaoCasa(hist('PIX RECEBIDO*REM'), 'PIX RECEBIDO 650339 REM: MARIA DE TESTE SOUZA')).toBe(true);
  });

  it('a ordem das palavras continua valendo', () => {
    expect(expressaoCasa(hist('AUTOMATICO RESGATE FUNDOS'), 'RESGATE FUNDOS 52647 AUTOMATICO')).toBe(false);
    expect(expressaoCasa(hist('PIX REM RECEBIDO'), 'PIX RECEBIDO 650339 REM: MARIA')).toBe(false);
  });

  it('a regra com número continua exigindo o número', () => {
    expect(expressaoCasa(hist('TARIFA 2026 PACOTE'), 'TARIFA 1234 PACOTE')).toBe(false);
    expect(expressaoCasa(hist('TARIFA 1234 PACOTE'), 'TARIFA 1234 PACOTE')).toBe(true);
    expect(expressaoCasa(hist('TARIFA PACOTE 1234'), 'TARIFA 5678 PACOTE 1234')).toBe(false);
  });

  it('número curto (menos de 4 dígitos) e número com letra no meio continuam separando', () => {
    expect(expressaoCasa(hist('PIX RECEBIDO REM'), 'PIX RECEBIDO 650 REM')).toBe(false);
    expect(expressaoCasa(hist('PIX RECEBIDO REM'), 'PIX RECEBIDO AB1234 REM')).toBe(false);
  });

  it('o Registro concilia a linha pela regra importada', () => {
    const config = criarRegra(configVazia(), { tipo: 'historico', expressao: 'RESGATE FUNDOS AUTOMATICO', sentido: 'entrada', conta: '11004', comHistoricoDoExtrato: false }, new Date('2026-01-01'), 'Mister (importada)');
    const [l] = montarRegistro({
      dados: { extrato: [{ data: '2026-05-04', valor: 7875, historico: 'RESGATE FUNDOS 52647 AUTOMATICO' }], razaoDoMes: [], modelos: [], razaoInvertido: false },
      banco: 'bnb', contaDoBanco: '10502', config, decisoes: {}, plano: null,
    });
    expect([l.conta, l.situacao]).toEqual(['11004', 'conciliada']);
    expect(regraDaLinha(config.regras, { historico: 'RESGATE FUNDOS 52647 AUTOMATICO', valor: -7875 }, 'bnb')).toBeNull();
  });
});

describe('309-S1: o cadastro sem CNPJ, só com a razão social', () => {
  const RAZAO = 'EMPRESA EXEMPLO ALIMENTOS LTDA';
  let config = criarRegra(configVazia(), { tipo: 'favorecido', expressao: RAZAO, sentido: 'saida', conta: '10101', comHistoricoDoExtrato: false }, new Date('2026-01-01'), 'Mister (importada)');
  config = criarRegra(config, { tipo: 'historico', expressao: 'frete', sentido: 'saida', conta: '80007', comHistoricoDoExtrato: false }, new Date('2026-01-01'), 'Ana');
  const linha = (historico: string, razaoDaEmpresa?: string) => montarRegistro({
    dados: { extrato: [{ data: '2026-03-10', valor: -123456, historico }], razaoDoMes: [], modelos: [], razaoInvertido: false },
    banco: 'sicoob', contaDoBanco: '10503', config, decisoes: {}, plano: null, ...(razaoDaEmpresa ? { razaoDaEmpresa } : {}),
  })[0];
  const COMISSAO = 'DB.TR.C.DIF.TIT.INT FAV.: JOAO DA SILVA TESTE Transferência Pix EMPRESA EXEMPLO ALIMENTOS LTDA 11.222.333 0001-00 comissao Joao DOC.: 12345678';
  const FRETE = 'DB.TR.C.DIF.TIT.INT FAV.: TRANSPORTES FICTICIOS Transferência Pix EMPRESA EXEMPLO ALIMENTOS LTDA 11.222.333 0001-00 frete DOC.: 87654321';

  it('com a razão social, o Pix a terceiro não vai para a regra da própria empresa', () => {
    expect([linha(COMISSAO, RAZAO).conta, linha(COMISSAO, RAZAO).situacao]).toEqual([null, 'pendente']);
    expect(linha(FRETE, RAZAO).conta).toBe('80007');
  });

  it('sem a razão (a tela não passa), a regra da empresa ganha: por isso a tela precisa mandar', () => {
    expect(linha(COMISSAO).conta).toBe('10101');
  });
});

describe('279-S4: o extrato que cobre só parte do mês', () => {
  const extrato = [{ data: '2026-04-01' }, { data: '2026-04-01' }, { data: '2026-03-31' }];
  it('a faixa do extrato no mês e os comprovantes fora dela', () => {
    const comps = [{ data: '2026-04-06' }, { data: '2026-04-30' }, { data: '2026-04-03' }, { data: '' }, { data: '2026-05-02' }];
    expect(faixaDoExtratoNoMes(extrato, comps, '2026-04')).toEqual({ de: '2026-04-01', ate: '2026-04-01', fora: { quantos: 2, de: '2026-04-06', ate: '2026-04-30' } });
  });
  it('o extrato do mês inteiro: nada fora', () => {
    const inteiro = [{ data: '2026-04-01' }, { data: '2026-04-29' }];
    expect(faixaDoExtratoNoMes(inteiro, [{ data: '2026-04-30' }, { data: '2026-04-02' }], '2026-04')?.fora).toBeNull();
    expect(faixaDoExtratoNoMes(inteiro, undefined, '2026-04')).toEqual({ de: '2026-04-01', ate: '2026-04-29', fora: null });
  });
  it('o extrato que começa tarde também avisa; sem extrato no mês, null', () => {
    expect(faixaDoExtratoNoMes([{ data: '2026-04-20' }], [{ data: '2026-04-05' }], '2026-04')?.fora).toEqual({ quantos: 1, de: '2026-04-05', ate: '2026-04-05' });
    expect(faixaDoExtratoNoMes([{ data: '2026-03-31' }], [{ data: '2026-04-05' }], '2026-04')).toBeNull();
  });
});
