// Bugs do motor das regras (17/12/2026): a regra sugerida que não casa com a própria linha, a conta aprendida com chave
// genérica, a aplicação automática que pegava imposto e ganhava de tudo, o histórico da regra que ficava com a conta trocada e
// o peso da regra do favorecido. Dados inventados.
import { describe, expect, it } from 'vitest';
import { chaveDoFavorecido, chaveLembrada, expressaoCasa, regraDaLinha, regraSugerida } from './regras/motor';
import { configVazia, criarRegra, escolherConta, mesVazio } from './regras/mudancas';
import { montarRegistro } from './regras/registro';
import type { ConfigDoLancatudo, RegraDoLancatudo } from './tipos';

const regra = (r: Partial<RegraDoLancatudo> & Pick<RegraDoLancatudo, 'id' | 'expressao' | 'conta'>): RegraDoLancatudo =>
  ({ tipo: 'historico', sentido: 'ambos', comHistoricoDoExtrato: false, criadaEm: '2026-01-01', por: 'Ana', ...r });

describe('R1: a regra sugerida casa com a própria linha', () => {
  const historicos = [
    'PIX EMIT 123456 JOAO DA SILVA',
    'PAGTO BOLETO 0 123456 FORNECEDOR BETA',
    'TED 237.0001 FULANO DE TAL',
    'DEB.TIT.COMPE 12/11 EFETIVADO',
    'Cielo Vendas 47.206.312.001',
    'Tarifa cobrança 09/2026 0',
    '2026 PIX 33 RECEBIDO 44 ALFA 55',
    'Pix - Recebido 10.609.431.211.242',
  ];
  it.each(historicos)('%s', h => {
    for (const valor of [-1, 1]) {
      const s = regraSugerida({ historico: h, valor });
      expect(s.tipo).toBe('historico');
      expect(expressaoCasa(s, h)).toBe(true);
    }
  });
  it('o número do meio vira *; o das pontas sai', () => {
    expect(regraSugerida({ historico: 'PIX EMIT 123456 JOAO DA SILVA', valor: -1 }).expressao).toBe('PIX EMIT*JOAO DA SILVA');
    expect(regraSugerida({ historico: 'Cielo Vendas 47.206.312.001', valor: 1 }).expressao).toBe('CIELO VENDAS');
  });
});

describe('R2: chave só de palavras genéricas não é aprendida', () => {
  it('Pix/boleto sem nome não viram chave; com nome ou documento continuam', () => {
    expect(chaveDoFavorecido('Pix - Recebido 10.609.431.211.242')).toBeNull();
    expect(chaveDoFavorecido('PAGTO BOLETO 34191.79001')).toBeNull();
    expect(chaveDoFavorecido('PIX EMITIDO OUTRA IF')).toBeNull();
    expect(chaveDoFavorecido('DEB.TIT.COMPE EFETIVADO')).toBeNull();
    expect(chaveDoFavorecido('TARIFA COBRANCA')).toBe('nome:tarifa cobranca');
    expect(chaveDoFavorecido('PIX EMIT JOAO DA SILVA 0001')).toBe('nome:joao silva');
    // a chave já gravada com documento não muda
    expect(chaveDoFavorecido('PAGTO BOLETO 44.555.666/0001-81')).toBe('doc:44555666000181');
  });
  it('uma escolha num Pix sem nome não concilia os outros Pix do mês', () => {
    const dados = {
      extrato: [
        { data: '2026-09-02', valor: 10000, historico: 'Pix - Recebido 10.609.431.211.242' },
        { data: '2026-09-03', valor: 25000, historico: 'Pix - Recebido 20.111.222.333.444' },
      ],
      razaoDoMes: [], modelos: [], razaoInvertido: false,
    };
    const base = { dados, banco: 'b1', contaDoBanco: '10503', decisoes: {}, plano: null };
    const antes = montarRegistro({ ...base, config: configVazia() });
    const { mes, config } = escolherConta(mesVazio('2026-09'), configVazia(), 'b1', [antes[0]], '11201', new Date('2026-09-10'), 'Ana');
    const depois = montarRegistro({ ...base, config, decisoes: mes.decisoes.b1 });
    expect([depois[0].conta, depois[0].origem]).toEqual(['11201', 'pessoa']);
    expect([depois[1].conta, depois[1].situacao]).toEqual([null, 'pendente']);
    expect(chaveLembrada('Pix - Recebido 1', 1)).toBeNull();
  });
});

describe('R3/PC-3: a aplicação automática', () => {
  const aplic = regra({ id: 'apl', banco: 'b1', expressao: 'APLIC', conta: '11301', sentido: 'saida', descricao: 'Aplicação automática (aplicação)', historico: 'Aplicação financeira' });
  const resg = regra({ id: 'res', banco: 'b1', expressao: 'RESG', conta: '11301', sentido: 'entrada', descricao: 'Aplicação automática (resgate)', historico: 'Resgate de aplicação financeira' });
  const auto = [aplic, resg];
  const qual = (regras: RegraDoLancatudo[], historico: string, valor: number) => regraDaLinha(regras, { historico, valor }, 'b1')?.id ?? null;

  it('não pega imposto, nome com APLIC nem resgate de outra coisa', () => {
    expect(qual(auto, 'IOF S/ APLIC FINANCEIRA', -100)).toBeNull();
    expect(qual(auto, 'IRRF S/ APLICACAO RDC', -100)).toBeNull();
    expect(qual(auto, 'PIX ENVIADO APLICATIVOS DELTA LTDA', -100)).toBeNull();
    expect(qual(auto, 'PAGTO APLICATIVO DE TRANSPORTE', -100)).toBeNull();
    expect(qual(auto, 'RESGATE TITULO CAPITALIZACAO', 100)).toBeNull();
    expect(qual(auto, 'CRED RESGATE CONSORCIO', 100)).toBeNull();
  });
  it('pega a aplicação e o resgate de verdade', () => {
    expect(qual(auto, 'APLIC.INVEST FACIL', -100)).toBe('apl');
    expect(qual(auto, 'DEB APLICACAO RDC', -100)).toBe('apl');
    expect(qual(auto, 'RESGATE INVEST FACIL', 100)).toBe('res');
    expect(qual(auto, 'CRED.RESG.APLIC', 100)).toBe('res');
  });
  it('perde de qualquer regra da pessoa, do banco ou de todos', () => {
    expect(qual([...auto, regra({ id: 'iof', banco: 'b1', expressao: 'IOF', conta: '81020' })], 'APLIC IOF', -100)).toBe('iof');
    expect(qual([...auto, regra({ id: 'inv', expressao: 'INVEST', conta: '11302' })], 'APLIC.INVEST FACIL', -100)).toBe('inv');
  });
  it('o nome do comprovante não faz a linha cair na aplicação', () => {
    const config: ConfigDoLancatudo = { ...configVazia(), regras: auto };
    const dados = { extrato: [{ data: '2026-09-05', valor: -5000, historico: 'PIX EMITIDO OUTRA IF' }], razaoDoMes: [], modelos: [], razaoInvertido: false };
    const comp = { id: 'c1', nome: 'pix.pdf', data: '2026-09-05', valor: 5000, favorecido: 'APLIC SERVICOS LTDA', documento: '', tipo: 'pix' as const, em: '', por: 'Ana' };
    const [l] = montarRegistro({ dados, banco: 'b1', contaDoBanco: '10503', decisoes: {}, plano: null, config, comprovantes: [comp] });
    expect(l.origem).not.toBe('regra');
  });
});

describe('R4: a conta trocada numa linha com regra não leva o histórico da regra', () => {
  const dados = { extrato: [{ data: '2026-09-05', valor: -300, historico: 'TARIFA PACOTE 09' }], razaoDoMes: [], modelos: [], razaoInvertido: false };
  const config = criarRegra(configVazia(), { tipo: 'historico', expressao: 'TARIFA', sentido: 'saida', conta: '81010', comHistoricoDoExtrato: false, historico: 'Tarifas bancárias', codHistorico: '55' }, new Date('2026-01-01'), 'Ana');
  const base = { dados, banco: 'b1', contaDoBanco: '10503', plano: null, config };
  const chave = montarRegistro({ ...base, decisoes: {} })[0].chave;
  const com = (d: object) => montarRegistro({ ...base, decisoes: { [chave]: { em: '', por: 'Ana', ...d } } })[0];

  it('a mesma conta da regra mantém o histórico dela', () => {
    const l = com({ conta: '81010' });
    expect([l.historico, l.codHistorico]).toEqual(['Tarifas bancárias', '55']);
  });
  it('outra conta: o histórico do banco e sem código', () => {
    const l = com({ conta: '81020' });
    expect([l.conta, l.historico, l.codHistorico]).toEqual(['81020', 'TARIFA PACOTE 09', '']);
  });
  it('conta tirada: também', () => {
    const l = com({ conta: '' });
    expect([l.conta, l.historico, l.codHistorico]).toEqual([null, 'TARIFA PACOTE 09', '']);
  });
  it('o histórico e o código digitados pela pessoa continuam valendo', () => {
    const l = com({ conta: '81020', historico: 'IOF', codHistorico: '7' });
    expect([l.historico, l.codHistorico]).toEqual(['IOF', '7']);
  });
});

describe('R7: a regra do favorecido ganha da regra de texto', () => {
  const h = 'PIX EMITIDO OUTRA IF 11.222.333/0001-81 ACME';
  const generica = regra({ id: 'gen', expressao: 'PIX EMITIDO OUTRA IF', conta: '40001' });
  it('pelo CNPJ, com ou sem pontuação', () => {
    for (const exp of ['11222333000181', '11.222.333/0001-81']) {
      expect(regraDaLinha([generica, regra({ id: 'fav', tipo: 'favorecido', expressao: exp, conta: '32016' })], { historico: h, valor: -1 }, 'b1')?.id).toBe('fav');
    }
  });
  it('o peso do CNPJ não muda com a pontuação', () => {
    const a = regra({ id: 'a', tipo: 'favorecido', expressao: '11222333000181', conta: '1', criadaEm: '2026-01-02' });
    const b = regra({ id: 'b', tipo: 'favorecido', expressao: '11.222.333/0001-81', conta: '2', criadaEm: '2026-01-01' });
    // mesmo peso: vale a mais nova
    expect(regraDaLinha([b, a], { historico: h, valor: -1 }, 'b1')?.id).toBe('a');
  });
  it('pelo nome também ganha da de texto; a do banco continua antes', () => {
    expect(regraDaLinha([generica, regra({ id: 'nome', tipo: 'favorecido', expressao: 'ACME', conta: '3' })], { historico: h, valor: -1 }, 'b1')?.id).toBe('nome');
    expect(regraDaLinha([regra({ id: 'doBanco', banco: 'b1', expressao: 'PIX', conta: '4' }), regra({ id: 'fav', tipo: 'favorecido', expressao: '11222333000181', conta: '5' })], { historico: h, valor: -1 }, 'b1')?.id).toBe('doBanco');
  });
});
