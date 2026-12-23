import { describe, expect, it } from 'vitest';
import { destinoDoMapa, honorariosDoMes, LIMITE_DE_APARELHOS, linkDaLigacao, linkDoMapa, resumoDaRotaDoDia, rotuloDoHonorario, tokensComOAparelho, versaoDoApkPublicado, versaoMaisNova } from './appDoOfficeBoy';
import { clienteDaRotaDoDocumento } from './documentos';

const lugar = (x: Partial<Parameters<typeof destinoDoMapa>[0] & object> = {}) => ({ geo: null, endereco: '', bairro: '', cidade: '', cep: '', ...x });

describe('o caminho até o cliente', () => {
  it('usa o ponto marcado quando tem', () => {
    expect(destinoDoMapa(lugar({ geo: { lat: -18.9186, lng: -48.2772 }, endereco: 'Rua A, 10' }))).toBe('-18.918600,-48.277200');
  });
  it('sem ponto, usa o endereço escrito', () => {
    expect(destinoDoMapa(lugar({ endereco: 'Rua A, 10', bairro: 'Centro', cidade: 'Uberlândia - MG', cep: ' ' }))).toBe('Rua A, 10, Centro, Uberlândia - MG');
  });
  it('o ponto 0,0 não vale (veio vazio do cadastro)', () => {
    expect(destinoDoMapa(lugar({ geo: { lat: 0, lng: 0 }, cidade: 'Uberlândia' }))).toBe('Uberlândia');
  });
  it('sem nada, sem mapa', () => {
    expect(destinoDoMapa(lugar())).toBeNull();
    expect(linkDoMapa(null)).toBeNull();
  });
  it('o link abre o caminho de carro no Google Maps', () => {
    expect(linkDoMapa(lugar({ endereco: 'Rua A, 10' }))).toBe('https://www.google.com/maps/dir/?api=1&destination=Rua%20A%2C%2010&travelmode=driving');
  });
});

describe('a ligação', () => {
  it('celular e fixo com DDD ganham o +55', () => {
    expect(linkDaLigacao('(34) 99999-1234')).toBe('tel:+5534999991234');
    expect(linkDaLigacao('34 3231-0000')).toBe('tel:+553432310000');
  });
  it('com dois números, liga para o primeiro', () => {
    expect(linkDaLigacao('(34) 3231-0000 / (34) 99999-1234')).toBe('tel:+553432310000');
    expect(linkDaLigacao('3432310000 ou 34999991234')).toBe('tel:+553432310000');
  });
  it('já com o 55 ou o 0 do DDD', () => {
    expect(linkDaLigacao('+55 34 99999-1234')).toBe('tel:+5534999991234');
    expect(linkDaLigacao('034 3231-0000')).toBe('tel:+553432310000');
  });
  it('o que não é telefone fica sem botão', () => {
    expect(linkDaLigacao('')).toBeNull();
    expect(linkDaLigacao(null)).toBeNull();
    expect(linkDaLigacao('3231-0000')).toBeNull();
  });
});

describe('os aparelhos que recebem os avisos', () => {
  it('o aparelho novo entra no fim', () => {
    expect(tokensComOAparelho(['a'], 'b')).toEqual(['a', 'b']);
    expect(tokensComOAparelho(undefined, 'b')).toEqual(['b']);
  });
  it('o mesmo aparelho já por último não grava de novo', () => {
    expect(tokensComOAparelho(['a', 'b'], 'b')).toBeNull();
  });
  it('o aparelho que já estava vai para o fim, sem repetir', () => {
    expect(tokensComOAparelho(['b', 'a', 'a'], 'b')).toEqual(['a', 'b']);
  });
  it('passa do limite: sai o mais antigo', () => {
    const muitos = Array.from({ length: LIMITE_DE_APARELHOS }, (_, i) => 't' + i);
    const r = tokensComOAparelho(muitos, 'novo');
    expect(r).toHaveLength(LIMITE_DE_APARELHOS);
    expect(r?.[0]).toBe('t1');
    expect(r?.[LIMITE_DE_APARELHOS - 1]).toBe('novo');
  });
  it('código vazio e lixo no banco', () => {
    expect(tokensComOAparelho(['a'], '  ')).toBeNull();
    expect(tokensComOAparelho([1, '', null, 'a'], 'b')).toEqual(['a', 'b']);
  });
});

describe('o resumo do dia', () => {
  it('conta o que falta e o que foi feito hoje', () => {
    const r = resumoDaRotaDoDia([{ status: 'pendente' }, { status: 'link' }], [{ status: 'confirmada' }, { status: 'confirmada' }, { status: 'falha' }]);
    expect(r).toMatchObject({ faltam: 2, entregues: 2, naoRealizadas: 1 });
    expect(r.texto).toBe('2 entregas na rota · 2 entregues hoje · 1 não realizada');
  });
  it('rota vazia', () => {
    expect(resumoDaRotaDoDia([], []).texto).toBe('Rota vazia');
    expect(resumoDaRotaDoDia([{ status: 'pendente' }], []).texto).toBe('1 entrega na rota');
    expect(resumoDaRotaDoDia([], [{ status: 'confirmada' }]).texto).toBe('Rota vazia · 1 entregue hoje');
  });
});

describe('os honorários do mês', () => {
  const cli = (id: string, forma: string, dia = '', extra: Record<string, unknown> = {}) => clienteDaRotaDoDocumento(id, { nome: 'CLIENTE ' + id, ativo: true, honorarioForma: forma, honorarioDia: dia, ...extra });
  const item = (tipo: string) => ({ tipo, valor: null });
  const clientes = [cli('1', 'Boleto', '10'), cli('2', 'Dinheiro', '5'), cli('3', 'Paga aqui'), cli('4', 'Dinheiro', '20'), cli('5', ''), cli('6', 'Boleto', '1', { ativo: false })];
  const confirmadas = [
    { clienteId: '1', status: 'confirmada' as const, itens: [item('Boleto')], confirmadoEm: '2026-12-03T13:00:00.000Z' },
    // DAS não conta como honorário
    { clienteId: '2', status: 'confirmada' as const, itens: [item('DAS')], confirmadoEm: '2026-12-03T13:00:00.000Z' },
  ];
  const naRota = [{ clienteId: '4', status: 'pendente' as const, itens: [item('Honorário')] }];
  const l = honorariosDoMes(clientes, confirmadas, naRota, '2026-12');
  it('cada situação', () => {
    const s = Object.fromEntries(l.map(h => [h.clienteId, h.situacao]));
    expect(s).toEqual({ 1: 'entregue', 2: 'pendente', 3: 'sem-visita', 4: 'na-rota' });
  });
  it('sem forma e inativo ficam de fora', () => {
    expect(l.map(h => h.clienteId)).not.toContain('5');
    expect(l.map(h => h.clienteId)).not.toContain('6');
  });
  it('pendentes primeiro, depois na rota, entregues e sem visita', () => {
    expect(l.map(h => h.clienteId)).toEqual(['2', '4', '1', '3']);
  });
  it('a entrega da última noite do mês (depois das 21h) conta no mês certo', () => {
    const r = honorariosDoMes([cli('1', 'Boleto')], [{ clienteId: '1', status: 'confirmada', itens: [item('Boleto')], confirmadoEm: '2026-12-01T01:30:00.000Z' }], [], '2026-11');
    expect(r[0].situacao).toBe('entregue');
  });
  it('o rótulo', () => {
    expect(rotuloDoHonorario('na-rota')).toBe('Na rota');
  });
});

describe('a atualização do app', () => {
  it('compara as versões por número, não por texto', () => {
    expect(versaoMaisNova('0.1.510', '0.1.99')).toBe(true);
    expect(versaoMaisNova('0.2.0', '0.1.999')).toBe(true);
    expect(versaoMaisNova('0.1.510', '0.1.510')).toBe(false);
    expect(versaoMaisNova('0.1.509', '0.1.510')).toBe(false);
  });
  it('o que não é versão nunca é mais novo', () => {
    expect(versaoMaisNova('', '0.1.1')).toBe(false);
    expect(versaoMaisNova('<!doctype html>', '0.1.1')).toBe(false);
    expect(versaoMaisNova('0.1.2', null)).toBe(false);
  });
  it('lê a versão do documento publicado', () => {
    expect(versaoDoApkPublicado({ versao: '0.1.510', codigo: 1510 })).toBe('0.1.510');
    expect(versaoDoApkPublicado({ versao: 510 })).toBe('');
    expect(versaoDoApkPublicado(null)).toBe('');
  });
});
