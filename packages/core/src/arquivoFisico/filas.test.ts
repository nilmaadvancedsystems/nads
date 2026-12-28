import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, agruparPorCaixa, avisoAntesDoPrazo, caixasDaMesmaEntrega, caixasEscritas, devolucaoPorEmpresa, devolver, filaParaArquivar, gradeDaJanela, guardarEnvelopes, historicoDaCaixa, impedimentoDaEntrega, itensDaFila, montarCaixa, novosImpressos,
  opcoesDeRetirada, opcoesParaGuardar, problemaParaTirarTodos, proximoDaFila, retiradosPorPessoa, retirar, textoDoPrazo, tirarTodosOsEnvelopes,
  type Caixa, type EnvelopeImpresso, type RascunhoDaCaixa,
} from './index';

const CRIADA = '2026-11-19T12:00:00.000Z';
const AGORA = new Date('2026-12-23T15:00:00.000Z');
const NOMES: Record<number, string> = { 14: 'ALFA COMERCIO LTDA', 27: 'BETA SERVIÇOS LTDA', 41: 'DELTA AGROPECUARIA LTDA', 62: 'FAZENDA EXEMPLO', 292: 'INDÚSTRIA EXEMPLO S/A', 565: 'COMÉRCIO EXEMPLO LTDA' };
const caixa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = []): Caixa => {
  const c = montarCaixa({ codigo: 565, nome: NOMES[r.codigo ?? 565] || 'X', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-11-19', local: 'P1-F3', observacoes: '', ...r }, 'Ana', CRIADA);
  return adicionarEnvelopes(c, meses.map(m => c.ano + '-' + String(m).padStart(2, '0')), c.departamento, '', 'Ana', CRIADA).caixa;
};
const impresso = (codigo: number, competencia = '2026-11', quem = 'Clara'): EnvelopeImpresso => novosImpressos([{ ref: { codigo, departamento: 'Fiscal', competencia }, nome: NOMES[codigo] || 'X' }], [], quem, '2026-12-20T15:00:00.000Z')[0];
const fora = (c: Caixa, quem = 'Vitor', envelope: string | null = null, em = '2026-12-11T15:00:00.000Z', motivo = '') => retirar(c, { envelope }, quem, motivo, em).caixa;
const alfa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = []) => caixa({ codigo: 14, ...r }, meses);
const fila = (xs: EnvelopeImpresso[], cs: Caixa[], texto = '') => filaParaArquivar(xs, cs, texto, AGORA);

describe('A arquivar', () => {
  it('uma caixa no lugar: guarda com um clique', () => {
    const f = fila([impresso(565)], [caixa()]);
    expect(f.grupos).toHaveLength(1);
    expect(f.grupos[0]).toMatchObject({ rotulo: 'Prateleira 1 · Fileira 3', lugar: { prateleira: 1, fileira: 3 } });
    expect(f.grupos[0].itens[0]).toMatchObject({ id: '565-F-2026-11', envelope: '11/2026', acao: 'guardar', botao: 'Guardar na caixa 001', aviso: '', dias: 3, destino: { id: '565-2026-F-001' } });
  });

  it('várias caixas: escolhe, com a que está no lugar na frente', () => {
    const i = itensDaFila(fila([impresso(565)], [caixa(), caixa({ numero: 2 }), fora(caixa({ numero: 3 }))]))[0];
    expect(i).toMatchObject({ acao: 'escolher', botao: 'Escolher a caixa', destino: null, aviso: '' });
    expect(i.opcoes.map(o => [o.numero, o.noLugar])).toEqual([['002', true], ['001', true], ['003', false]]);
  });

  it('a única caixa está retirada: avisa, e não guarda com um clique', () => {
    const i = itensDaFila(fila([impresso(565)], [fora(caixa())]))[0];
    expect(i).toMatchObject({ acao: 'escolher', destino: null, aviso: 'A caixa está com Vitor desde 11/12' });
  });

  it('nenhuma caixa: criar, no grupo do fim; de outro ano ou que saiu do escritório não serve', () => {
    const f = fila([impresso(62), impresso(565)], [caixa(), caixa({ codigo: 62, ano: 2025 }), { ...caixa({ codigo: 62 }), devolvidaEm: '2026-12-01' }]);
    expect(f.grupos.map(g => g.rotulo)).toEqual(['Prateleira 1 · Fileira 3', 'Sem caixa ainda']);
    expect(f.grupos[1].itens[0]).toMatchObject({ acao: 'criar', botao: 'Criar a caixa', opcoes: [], destino: null });
  });

  it('na ordem das prateleiras; o lugar escrito à mão depois, e o sem caixa por fim', () => {
    const f = fila([impresso(1), impresso(2), impresso(3), impresso(4), impresso(5)], [
      caixa({ codigo: 2, local: 'Sala do Zé' }), caixa({ codigo: 3, local: 'P2-F1' }), caixa({ codigo: 4, local: 'P1-F10' }), caixa({ codigo: 5, local: 'Prateleira 1 · Fileira 2' }),
    ]);
    expect(f.grupos.map(g => g.rotulo)).toEqual(['Prateleira 1 · Fileira 2', 'Prateleira 1 · Fileira 10', 'Prateleira 2 · Fileira 1', 'Sem prateleira', 'Sem caixa ainda']);
  });

  it('o que já está numa caixa não espera; o filtro não muda o total', () => {
    const f = fila([impresso(565), impresso(565, '2026-10'), impresso(292, '2026-11', 'Bia'), { ...impresso(62), arquivadoEm: CRIADA }], [caixa({}, [10]), caixa({ codigo: 292 })], '565');
    expect(f).toMatchObject({ total: 2, mostrados: 1 });
    const quantos = (t: string) => fila([impresso(565), impresso(292, '2026-10', 'Bia')], [], t).mostrados;
    expect([quantos(''), quantos('comercio'), quantos('10/2026'), quantos('bia'), quantos('56'), quantos('565 11/2026'), quantos('xyz')]).toEqual([2, 1, 1, 1, 0, 1, 0]);
  });

  it('o próximo da fila: segue a ordem do lugar, volta ao começo e acaba', () => {
    const cs = [caixa({ codigo: 62, local: 'P1-F1' }), caixa({ codigo: 292, local: 'P2-F1' }), caixa({ codigo: 565, local: 'P3-F1' })];
    const f = fila([impresso(62), impresso(292), impresso(565)], cs);
    const p = (id: string, prateleira: number) => proximoDaFila(f, { id, lugar: { prateleira, fileira: 1 } })?.ref.codigo;
    expect(p('62-F-2026-11', 1)).toBe(292);
    expect(p('565-F-2026-11', 3)).toBe(62);
    expect(p('já guardado', 2)).toBe(292);
    expect(p('já guardado', 5)).toBe(62);
    const um = fila([impresso(62)], cs);
    expect(proximoDaFila(um, { id: '62-F-2026-11', lugar: null })).toBeNull();
    expect(proximoDaFila(fila([], cs), { id: 'x', lugar: null })).toBeNull();
  });

  it('os marcados viram uma gravação por caixa; sem escolha, ficam sem destino', () => {
    const itens = itensDaFila(fila([impresso(565, '2026-10'), impresso(565), impresso(292), impresso(62)], [caixa(), caixa({ codigo: 292 }), caixa({ codigo: 292, numero: 2 })]));
    const semEscolha = agruparPorCaixa(itens, {});
    expect(semEscolha.grupos).toEqual([{ caixa: '565-2026-F-001', rotulo: '565 · Caixa 001', envelopes: [{ codigo: 565, departamento: 'Fiscal', competencia: '2026-10' }, { codigo: 565, departamento: 'Fiscal', competencia: '2026-11' }] }]);
    expect(semEscolha.semDestino.map(i => i.ref.codigo)).toEqual([292, 62]);
    const comEscolha = agruparPorCaixa(itens, { '292-F-2026-11': '292-2026-F-001' });
    expect([comEscolha.grupos.length, comEscolha.envelopes, comEscolha.semDestino.length]).toEqual([2, 3, 1]);
    expect(agruparPorCaixa(itens, { '292-F-2026-11': 'nao-existe-mais' }).semDestino).toHaveLength(2);
  });

  it('2.000 caixas e 300 impressos: cada um só olha as caixas da empresa dele', () => {
    let lidas = 0;
    const caixas = Array.from({ length: 2000 }, (_, i) => {
      const c = caixa({ codigo: i % 500 + 1, ano: 2026 - Math.floor(i / 500) }), envelopes = c.envelopes;
      return Object.defineProperty(c, 'envelopes', { get: () => { lidas++; return envelopes; } });
    });
    expect(fila(Array.from({ length: 300 }, (_, i) => impresso(i + 1)), caixas).total).toBe(300);
    expect(lidas).toBeLessThan(5000);
  });
});

describe('guardar os envelopes', () => {
  const ref = (mes: string, codigo = 565) => ({ codigo, departamento: 'Fiscal' as const, competencia: '2026-' + mes });
  it('põe os novos e conta os que já estavam', () => {
    const r = guardarEnvelopes(caixa({}, [1]), [ref('01'), ref('02'), ref('03')], 'Bia', CRIADA);
    expect(r).toMatchObject({ novos: 2, jaEstavam: 1, problema: '' });
    expect(r.caixa.envelopes.map(e => e.competencia)).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(r.caixa.envelopes[2].arquivadoPor).toBe('Bia');
  });
  it('recusa a caixa que saiu e o envelope de outra empresa, sem guardar nenhum', () => {
    const c = caixa();
    expect(guardarEnvelopes({ ...c, devolvidaEm: '2026-12-01' }, [ref('01')], 'Bia', CRIADA).problema).toBe('A caixa já saiu do escritório.');
    const r = guardarEnvelopes(c, [ref('01'), ref('02', 62)], 'Bia', CRIADA);
    expect(r.problema).toContain('62');
    expect(r.caixa).toBe(c);
  });
  it('as opções não misturam departamento', () => {
    expect(opcoesParaGuardar([caixa({ departamento: 'Pessoal' }), caixa()], ref('01')).map(o => o.id)).toEqual(['565-2026-F-001']);
  });
});

describe('Retirados', () => {
  it('por pessoa, o mais antigo primeiro nos grupos e dentro deles, com o lugar para onde volta', () => {
    const a = fora(caixa({ ano: 2025 }, [3]), 'Clara', 'e1', '2026-12-19T15:00:00.000Z', 'Conferir');
    const b = fora(caixa({ codigo: 62 }), 'Vitor', null, '2026-12-11T15:00:00.000Z');
    const c = fora(caixa({ codigo: 292 }), 'clára ', null, '2026-12-22T15:00:00.000Z');
    const r = retiradosPorPessoa([c, a, b], '', AGORA);
    expect(r.grupos.map(g => [g.quem, g.itens.length])).toEqual([['Vitor', 1], ['Clara', 2]]);
    expect(r.grupos[1].itens[0]).toMatchObject({ oQue: 'Envelope 03/2025', paraOnde: 'Prateleira 1 · Fileira 3', rotuloDaCaixa: 'Caixa 001 · 2025 · PJ-F', motivo: 'Conferir', dias: 4, atrasada: false, chave: '565-2025-F-001/e1' });
    expect(r.grupos[0].itens[0]).toMatchObject({ oQue: 'Caixa inteira', envelope: null, dias: 12, atrasada: true });
    expect(retiradosPorPessoa([c, a, b], 'clara', AGORA)).toMatchObject({ total: 3, mostrados: 2 });
    expect(retiradosPorPessoa([c, a, b], '62', AGORA).grupos.map(g => g.quem)).toEqual(['Vitor']);
    expect(retiradosPorPessoa([caixa()], '', AGORA)).toEqual({ grupos: [], total: 0, mostrados: 0 });
  });

  it('a Fiscal e a Contábil da mesma empresa não saem iguais', () => {
    const cs = [fora(alfa({ ano: 2025 })), fora(alfa({ ano: 2025, tipo: 'PJ-C', departamento: 'Contábil' }))];
    expect(retiradosPorPessoa(cs, '', AGORA).grupos[0].itens.map(i => i.rotuloDaCaixa)).toEqual(['Caixa 001 · 2025 · PJ-F', 'Caixa 001 · 2025 · PJ-C']);
  });
});

describe('Entrega ao cliente', () => {
  it('por empresa, a mais velha primeiro, com o que impede e a próxima data', () => {
    const cs = [caixa({ ano: 2022 }), caixa({ ano: 2021 }), fora(caixa({ codigo: 62, ano: 2022 })), caixa({ ano: 2023 }), caixa({ codigo: 62, ano: 2023 }), caixa(), { ...caixa({ ano: 2019 }), devolvidaEm: '2024-01-01' }];
    const d = devolucaoPorEmpresa(cs, AGORA);
    expect(d.total).toBe(3);
    expect(d.grupos.map(g => [g.codigo, g.nome])).toEqual([[62, 'FAZENDA EXEMPLO'], [565, 'COMÉRCIO EXEMPLO LTDA']]);
    expect(d.grupos[1].caixas.map(c => [c.caixa.ano, c.impedimento])).toEqual([[2021, ''], [2022, '']]);
    expect(d.grupos[0].caixas[0].impedimento).toBe('A caixa está com Vitor.');
    expect(d.proxima).toEqual({ data: '2027-01-01', caixas: 2 });
    expect(d.dica).toContain('Em 01/01/2027 mais 2 caixas podem ser entregues');
    expect(devolucaoPorEmpresa([caixa()], AGORA).dica).toContain('mais 1 caixa pode ser entregue');
    expect(devolucaoPorEmpresa([], AGORA)).toMatchObject({ grupos: [], total: 0, proxima: null });
  });

  it('o rótulo do alto: nenhuma, uma e várias (sem o filtro)', () => {
    expect(devolucaoPorEmpresa([caixa()], AGORA).rotulo).toBe('');
    expect(devolucaoPorEmpresa([caixa({ ano: 2022 })], AGORA).rotulo).toBe('1 caixa para entregar ao cliente');
    const seis = [1, 2, 3, 4, 5, 6].map(numero => caixa({ ano: 2022, numero }));
    expect(devolucaoPorEmpresa(seis, AGORA).rotulo).toBe('6 caixas para entregar ao cliente');
    expect(devolucaoPorEmpresa(seis, AGORA, 'xyz')).toMatchObject({ mostrados: 0, rotulo: '6 caixas para entregar ao cliente' });
    expect(devolucaoPorEmpresa([], AGORA).dica).toBe('A caixa fica 3 anos no escritório, contados do fim do ano dela, e depois pode ser entregue ao cliente.');
  });

  it('o rótulo conta as que ainda não podem sair, mesmo com o filtro', () => {
    const cs = [1, 2, 3].map(numero => caixa({ ano: 2022, numero }, [8]));
    expect(devolucaoPorEmpresa([cs[0], cs[1], fora(cs[2])], AGORA).rotulo).toBe('3 caixas para entregar ao cliente, 1 ainda não pode sair');
    const duas = [cs[0], fora(cs[1], 'Marina', 'e1'), fora(cs[2])];
    for (const texto of ['', 'xyz']) expect(devolucaoPorEmpresa(duas, AGORA, texto).rotulo).toBe('3 caixas para entregar ao cliente, 2 ainda não podem sair');
  });

  it('a busca: código exato ou nome, sem acento nem maiúscula; vazia, tudo', () => {
    const cs = [alfa({ ano: 2021 }), alfa({ ano: 2022 }), caixa({ codigo: 27, ano: 2022 }), caixa({ codigo: 41, ano: 2022 }), alfa()];
    const codigos = (texto?: string) => devolucaoPorEmpresa(cs, AGORA, texto).grupos.map(g => g.codigo);
    expect([codigos(), codigos(' '), codigos('14'), codigos('1'), codigos('servicos'), codigos('Agropecuária'), codigos('xyz')]).toEqual([[14, 27, 41], [14, 27, 41], [14], [], [27], [41], []]);
    // a dica e o total são da página toda, não da busca
    expect(devolucaoPorEmpresa(cs, AGORA, 'alfa')).toMatchObject({ total: 4, mostrados: 2, proxima: { data: '2030-01-01', caixas: 1 } });
    expect(devolucaoPorEmpresa(cs, AGORA).mostrados).toBe(4);
  });

  it('a busca acha pelo nome antigo e pelo novo, com todas as caixas da empresa', () => {
    const cs = [alfa({ ano: 2021, nome: 'ALFA ANTIGA LTDA' }), alfa({ ano: 2022 })];
    for (const t of ['antiga', 'comercio']) expect(devolucaoPorEmpresa(cs, AGORA, t).mostrados).toBe(2);
  });

  it('o impedimento diz o envelope e a pessoa', () => {
    const c = alfa({ ano: 2022 }, [8, 9]);
    const por = (x: Caixa) => devolucaoPorEmpresa([x], AGORA).grupos[0].caixas[0].impedimento;
    expect(por(c)).toBe('');
    expect(por(fora(c, 'Marina', 'e1'))).toBe('Falta voltar o envelope 08/2022, com Marina.');
    // o de setembro saiu antes, mas a lista segue os meses
    const dois = fora(fora(c, 'Clara', 'e2', '2026-12-01T15:00:00.000Z'), 'Marina', 'e1');
    expect(por(dois)).toBe('Faltam voltar 2 envelopes (08/2022 e 09/2022).');
    expect(por(fora(c, 'Marina'))).toBe('A caixa está com Marina.');
    expect(por(fora(dois, 'Vitor'))).toBe('A caixa está com Vitor.');
  });

  it('o impedimento sai também para a janela da caixa, antes do prazo', () => {
    // a caixa de 2026 não está na página de entrega, mas a janela dela entrega
    const c = alfa({}, [8, 9]);
    expect(devolucaoPorEmpresa([c], AGORA).total).toBe(0);
    expect(impedimentoDaEntrega(c, AGORA)).toBe('');
    expect(impedimentoDaEntrega(fora(c, 'Marina', 'e1'), AGORA)).toBe('Falta voltar o envelope 08/2026, com Marina.');
    expect(impedimentoDaEntrega(fora(c, 'Marina'), AGORA)).toBe('A caixa está com Marina.');
    expect(impedimentoDaEntrega({ ...c, devolvidaEm: '2026-12-01' }, AGORA)).toBe('A caixa já saiu do escritório.');
  });

  it('as caixas por escrito', () => {
    const x = (numero: number, tipo = 'PJ-F') => ({ numero, ano: 2021, tipo });
    expect(caixasEscritas([])).toBe('');
    expect(caixasEscritas([x(1)])).toBe('Caixa 001 de 2021 (PJ-F).');
    expect(caixasEscritas([x(1), x(1, 'PJ-C')])).toBe('Caixas 001 de 2021 (PJ-F) e 001 de 2021 (PJ-C).');
    expect(caixasEscritas([1, 2, 3, 4, 5].map(n => x(n)))).toBe('Caixas 001 de 2021 (PJ-F), 002 de 2021 (PJ-F), 003 de 2021 (PJ-F), 004 de 2021 (PJ-F) e 005 de 2021 (PJ-F).');
    expect(caixasEscritas([1, 2, 3, 4, 5, 6, 7, 8].map(n => x(n)))).toBe('Caixas 001 de 2021 (PJ-F), 002 de 2021 (PJ-F), 003 de 2021 (PJ-F), 004 de 2021 (PJ-F), 005 de 2021 (PJ-F) e mais 3.');
    expect(caixasEscritas([x(1), x(2)], 1)).toBe('Caixas 001 de 2021 (PJ-F) e mais 1.');
  });

  it('as caixas da mesma entrega: a empresa, o dia e quem recebeu', () => {
    const entregue = (c: Caixa, para = 'João Lima', em = '2026-12-01'): Caixa => ({ ...c, devolvidaEm: em, devolvidaPor: 'Bia', devolvidaPara: para });
    const c = entregue(alfa({ ano: 2022 }));
    const cs = [c, entregue(alfa({ ano: 2021, numero: 2 }), 'joao lima'), entregue(alfa({ ano: 2021 })), entregue(alfa({ ano: 2020 }), 'Outra'), entregue(alfa({ ano: 2019 }), 'João Lima', '2026-12-02'), entregue(caixa({ codigo: 27, ano: 2022 })), alfa()];
    expect(caixasDaMesmaEntrega(cs, c).map(x => x.id)).toEqual(['14-2021-F-001', '14-2021-F-002', '14-2022-F-001']);
    expect(caixasDaMesmaEntrega(cs, alfa())).toEqual([]);
  });

  it('o rodapé e o aviso antes do prazo', () => {
    expect(textoDoPrazo(caixa({ ano: 2022 }), AGORA)).toBe('Pode ser entregue ao cliente desde 01/01/2026');
    expect(textoDoPrazo(caixa(), AGORA)).toBe('Pode ser entregue ao cliente a partir de 01/01/2030');
    // com alguma coisa retirada ela não pode sair: só o prazo
    expect(textoDoPrazo(fora(caixa({ ano: 2022 })), AGORA)).toBe('Prazo de guarda cumprido em 01/01/2026');
    expect(textoDoPrazo(fora(caixa({ ano: 2022 }, [1]), 'Clara', 'e1'), AGORA)).toBe('Prazo de guarda cumprido em 01/01/2026');
    expect(textoDoPrazo(fora(caixa()), AGORA)).toBe('Pode ser entregue ao cliente a partir de 01/01/2030');
    expect(textoDoPrazo({ ...caixa(), devolvidaEm: '2026-12-01', devolvidaPor: 'Bia', devolvidaPara: 'João' }, AGORA)).toBe('Entregue a João em 01/12/2026 por Bia');
    expect(avisoAntesDoPrazo({ ano: 2026 }, AGORA)).toBe('O prazo desta caixa só termina em 01/01/2030.');
    expect(avisoAntesDoPrazo({ ano: 2022 }, AGORA)).toBe('');
  });
});

describe('a janela da caixa', () => {
  it('cada mês diz se está, falta, foi impresso ou está com alguém', () => {
    const c = fora(caixa({}, [1, 2, 3, 4, 5, 6, 7, 8, 9]), 'Clara', 'e3', '2026-12-19T15:00:00.000Z');
    const g = gradeDaJanela(c, [impresso(565), impresso(62, '2026-10')], AGORA);
    expect(g.meses.map(m => m.situacao)).toEqual(['na-caixa', 'na-caixa', 'fora', ...Array(6).fill('na-caixa'), 'falta', 'impresso', 'falta']);
    expect(g.meses[2]).toMatchObject({ rotulo: 'Mar', nome: 'Março de 2026: com Clara há 4 dias' });
    expect(g.meses[0].nome).toBe('Janeiro de 2026: na caixa');
    expect(g).toMatchObject({ faltam: ['2026-10', '2026-11'], botaoDosQueFaltam: 'Guardar os 2 que faltam', mesesQueFaltam: 'out, nov' });
    expect(gradeDaJanela(caixa({}, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), [], AGORA).botaoDosQueFaltam).toBe('Guardar o que falta');
    expect(gradeDaJanela({ ...c, devolvidaEm: '2026-12-20' }, [], AGORA).botaoDosQueFaltam).toBe('');
  });

  it('guardar os que faltam só oferece o mês que já fechou', () => {
    const faltam = (ano: number, quando: string) => gradeDaJanela(alfa({ ano }), [], new Date(quando)).faltam;
    const hoje = '2026-12-23T15:00:00.000Z';
    expect(faltam(2026, hoje)).toHaveLength(11);
    expect(faltam(2026, hoje)[10]).toBe('2026-11');
    expect(faltam(2025, hoje)).toHaveLength(12);
    expect(gradeDaJanela(alfa({ ano: 2027 }), [], AGORA)).toMatchObject({ faltam: [], botaoDosQueFaltam: '', mesesQueFaltam: '' });
    // a virada é a de Brasília: às 23h de 31/12 dezembro ainda não fechou
    expect(faltam(2026, '2027-01-01T02:00:00.000Z')).toHaveLength(11);
    expect(faltam(2026, '2027-01-01T04:00:00.000Z')).toHaveLength(12);
    expect(faltam(2027, '2027-01-01T04:00:00.000Z')).toEqual([]);
    // o do mês corrente, mesmo impresso, só se guarda um a um
    expect(gradeDaJanela(alfa({}, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), [impresso(14, '2026-12')], AGORA)).toMatchObject({ faltam: [], botaoDosQueFaltam: '' });
  });

  it('o mês guardado em outra caixa diz em qual, e não se guarda de novo', () => {
    const c = alfa({ ano: 2025 }, [1, 2, 3, 4, 5]);
    const cs = [c, alfa({ ano: 2025, numero: 2 }, [6, 7, 8, 9]), alfa({ ano: 2025, tipo: 'PJ-C', departamento: 'Contábil' }, [10]), { ...alfa({ ano: 2025, numero: 3 }, [11]), devolvidaEm: '2026-12-01' }];
    const g = gradeDaJanela(c, [impresso(14, '2025-07')], AGORA, cs);
    expect(g).toMatchObject({ faltam: ['2025-10', '2025-11', '2025-12'], botaoDosQueFaltam: 'Guardar os 3 que faltam', mesesQueFaltam: 'out, nov, dez' });
    expect(g.meses[5]).toMatchObject({ situacao: 'falta', curto: 'na 002', nomeAcessivel: 'Junho, na caixa 002', nome: 'Junho de 2025: na caixa 002', outra: { caixa: '14-2025-F-002', numero: '002', envelope: 'e1', observacao: '' } });
    // a etiqueta que ficou sem baixa não o faz esperar de novo
    expect(g.meses[6]).toMatchObject({ situacao: 'falta', curto: 'na 002', impresso: null });
    expect(g.meses[9]).toMatchObject({ situacao: 'falta', curto: 'falta', outra: null });
    expect(g.meses[0].outra).toBeNull();
    // sem as caixas, como era
    expect(gradeDaJanela(c, [], AGORA)).toMatchObject({ faltam: ['2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'], botaoDosQueFaltam: 'Guardar os 7 que faltam' });
  });

  it('com observação, o envelope diz o que é: o da outra caixa não tranca o mês, e o daqui não esconde o da outra', () => {
    const mais = (c: Caixa, competencia: string, obs: string) => adicionarEnvelopes(c, [competencia], 'Fiscal', obs, 'Ana', CRIADA).caixa;
    const c = mais(mais(alfa({ ano: 2025 }, [1]), '2025-07', 'Notas de entrada'), '2025-08', 'Notas de entrada');
    const outra = mais(alfa({ ano: 2025, numero: 2 }, [1, 7]), '2025-12', 'Notas de saída');
    const g = gradeDaJanela(c, [], AGORA, [c, outra]);
    // na outra só há o avulso: a observação vai junto, e ele continua fora dos que se guardam de uma vez
    expect(g.meses[11]).toMatchObject({ situacao: 'falta', curto: 'na 002', outra: { numero: '002', observacao: 'Notas de saída' } });
    expect(g.faltam).toEqual(['2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-09', '2025-10', '2025-11']);
    // aqui só há o avulso: o mês aparece como na caixa, e ainda diz que o normal está na outra
    expect(g.meses[6]).toMatchObject({ situacao: 'na-caixa', curto: '', nomeAcessivel: 'Julho, na caixa', outra: { numero: '002', observacao: '' } });
    expect(g.meses[7].outra).toBeNull();
    // o normal daqui basta
    expect(g.meses[0].outra).toBeNull();
  });

  it('o texto curto e o nome por extenso de cada mês', () => {
    const c = fora(fora(alfa({}, [1, 2, 3]), 'Marina', 'e2'), ' Clara Souza', 'e3');
    const g = gradeDaJanela(c, [impresso(14, '2026-05')], AGORA);
    expect(g.meses.slice(0, 5).map(m => [m.curto, m.nomeAcessivel])).toEqual([
      ['', 'Janeiro, na caixa'], ['Marina', 'Fevereiro, com Marina'], ['Clara', 'Março, com Clara Souza'], ['falta', 'Abril, falta'], ['impresso', 'Maio, impresso, falta arquivar'],
    ]);
  });

  it('o menu de retirar: os meses na ordem, o retirado desligado e a caixa inteira no fim', () => {
    const c = fora(alfa({}, [3, 1]), 'Clara', 'e1');
    expect(opcoesDeRetirada(c, AGORA)).toEqual([
      { chave: '14-2026-F-001/e2', rotulo: 'Janeiro', alvo: { envelope: 'e2' }, desligada: false },
      { chave: '14-2026-F-001/e1', rotulo: 'Março, com Clara', alvo: { envelope: 'e1' }, desligada: true },
      { chave: '14-2026-F-001', rotulo: 'A caixa inteira', alvo: { envelope: null }, desligada: false },
    ]);
    // com a caixa inteira retirada nada dela se retira: retirar() recusa
    expect(opcoesDeRetirada(fora(c), AGORA).map(o => [o.rotulo, o.desligada])).toEqual([['Janeiro', true], ['Março, com Clara', true], ['A caixa inteira, com Vitor', true]]);
    expect(opcoesDeRetirada(alfa(), AGORA).map(o => o.rotulo)).toEqual(['A caixa inteira']);
    expect(opcoesDeRetirada({ ...c, devolvidaEm: '2026-12-01' }, AGORA)).toEqual([]);
    const comOutro = adicionarEnvelopes(alfa({}, [3]), ['2026'], 'Fiscal', '', 'Ana', CRIADA).caixa;
    expect(opcoesDeRetirada(comOutro, AGORA).map(o => o.rotulo)).toEqual(['Março', '2026 (ano todo)', 'A caixa inteira']);
  });

  it('o menu de retirar: os envelopes do mesmo mês juntos, com a observação', () => {
    const mais = (c: Caixa, competencia: string, obs: string) => adicionarEnvelopes(c, [competencia], 'Fiscal', obs, 'Ana', CRIADA).caixa;
    const rotulos = (c: Caixa) => opcoesDeRetirada(c, AGORA).map(o => o.rotulo);
    // e1 março, e2 dezembro, e3 março (Notas), e4 o ano todo, e5 de outro ano
    const c = mais(mais(mais(alfa({}, [3, 12]), '2026-03', 'Notas'), '2026', 'DEFIS'), '2025-12', '');
    expect(rotulos(c)).toEqual(['Março', 'Março (Notas)', 'Dezembro', '12/2025', '2026 (ano todo) · DEFIS', 'A caixa inteira']);
    expect(opcoesDeRetirada(fora(c, 'Clara', 'e3'), AGORA).slice(0, 2)).toEqual([
      { chave: '14-2026-F-001/e1', rotulo: 'Março', alvo: { envelope: 'e1' }, desligada: false },
      { chave: '14-2026-F-001/e3', rotulo: 'Março (Notas), com Clara', alvo: { envelope: 'e3' }, desligada: true },
    ]);
    expect(rotulos(mais(alfa(), '2026-04', 'Notas'))).toEqual(['Abril (Notas)', 'A caixa inteira']);
  });

  it('os outros envelopes, com o que está fora', () => {
    let c = adicionarEnvelopes(caixa({}, [3]), ['2026'], 'Fiscal', 'Notas de entrada', 'Ana', CRIADA).caixa;
    c = fora(c, 'Clara', 'e2');
    const g = gradeDaJanela(c, [], AGORA);
    expect(g.outros.map(o => [o.rotulo, o.fora?.retirada.quem])).toEqual([['2026 (ano todo) · Notas de entrada', 'Clara']]);
  });

  it('quem já levou, as últimas primeiro', () => {
    let c = caixa({ ano: 2025 }, [3]);
    c = devolver(fora(c, 'Clara', 'e1', '2026-04-03T15:00:00.000Z', 'Conferir'), { envelope: 'e1' }, 'Bia', '2026-04-05T15:00:00.000Z').caixa;
    // devolvida às 22h de Brasília: é o mesmo dia
    c = devolver(fora(c, 'Vitor', null, '2026-05-03T15:00:00.000Z'), { envelope: null }, 'Ana', '2026-05-04T01:00:00.000Z').caixa;
    c = fora(c, 'Zé', null, '2026-06-01T15:00:00.000Z');
    expect(historicoDaCaixa(c).map(h => [h.oQue, h.quem, h.periodo, h.devolvidaPor, h.aberta])).toEqual([
      ['Caixa inteira', 'Zé', 'desde 01/06/2026', '', true], ['Caixa inteira', 'Vitor', 'em 03/05/2026', 'Ana', false], ['Envelope 03/2025', 'Clara', 'de 03/04/2026 a 05/04/2026', 'Bia', false],
    ]);
    expect(historicoDaCaixa(caixa())).toEqual([]);
  });

  it('tirar todos os envelopes, e quando não dá', () => {
    const c = caixa({}, [1, 2, 3]);
    expect(tirarTodosOsEnvelopes(c, 'Bia', CRIADA)).toMatchObject({ tirados: 3, problema: '', caixa: { envelopes: [], atualizadaPor: 'Bia' } });
    const envelopeFora = fora(c, 'Clara', 'e1');
    const jaFoi = devolver(envelopeFora, { envelope: 'e1' }, 'Bia', CRIADA).caixa;
    for (const x of [caixa(), { ...c, devolvidaEm: '2026-12-01' }, fora(c), envelopeFora, jaFoi]) {
      expect(problemaParaTirarTodos(x)).not.toBe('');
      expect(tirarTodosOsEnvelopes(x, 'Bia', CRIADA)).toMatchObject({ caixa: x, tirados: 0 });
    }
  });
});
