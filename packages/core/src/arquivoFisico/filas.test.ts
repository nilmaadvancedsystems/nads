import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, agruparPorCaixa, avisoAntesDoPrazo, devolucaoPorEmpresa, devolver, filaParaArquivar, gradeDaJanela, guardarEnvelopes, historicoDaCaixa, itensDaFila, montarCaixa, novosImpressos,
  opcoesParaGuardar, problemaParaTirarTodos, proximoDaFila, retiradosPorPessoa, retirar, textoDoPrazo, tirarTodosOsEnvelopes,
  type Caixa, type EnvelopeImpresso, type RascunhoDaCaixa,
} from './index';

const CRIADA = '2026-11-19T12:00:00.000Z';
const AGORA = new Date('2026-12-23T15:00:00.000Z');
const NOMES: Record<number, string> = { 62: 'FAZENDA EXEMPLO', 292: 'INDÚSTRIA EXEMPLO S/A', 565: 'COMÉRCIO EXEMPLO LTDA' };
const caixa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = []): Caixa => {
  const c = montarCaixa({ codigo: 565, nome: NOMES[r.codigo ?? 565] || 'X', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-11-19', local: 'P1-F3', observacoes: '', ...r }, 'Ana', CRIADA);
  return adicionarEnvelopes(c, meses.map(m => c.ano + '-' + String(m).padStart(2, '0')), c.departamento, '', 'Ana', CRIADA).caixa;
};
const impresso = (codigo: number, competencia = '2026-11', quem = 'Clara'): EnvelopeImpresso => novosImpressos([{ ref: { codigo, departamento: 'Fiscal', competencia }, nome: NOMES[codigo] || 'X' }], [], quem, '2026-12-20T15:00:00.000Z')[0];
const fora = (c: Caixa, quem = 'Vitor', envelope: string | null = null, em = '2026-12-11T15:00:00.000Z', motivo = '') => retirar(c, { envelope }, quem, motivo, em).caixa;
const fila = (xs: EnvelopeImpresso[], cs: Caixa[], texto = '') => filaParaArquivar(xs, cs, texto, AGORA);

describe('A arquivar', () => {
  it('uma caixa no lugar: guarda com um clique', () => {
    const f = fila([impresso(565)], [caixa()]);
    expect(f.grupos).toHaveLength(1);
    expect(f.grupos[0]).toMatchObject({ rotulo: 'Prateleira 1 · Fileira 3', lugar: { prateleira: 1, fileira: 3 } });
    expect(f.grupos[0].itens[0]).toMatchObject({ id: '565-F-2026-11', envelope: '11/2026', acao: 'guardar', botao: 'Guardar na 001', caixa: 'Caixa 001', aviso: '', dias: 3, impressoPor: 'Clara, há 3 dias', destino: { id: '565-2026-F-001' } });
  });

  it('várias caixas: escolhe, com a que está no lugar na frente', () => {
    const i = itensDaFila(fila([impresso(565)], [caixa(), caixa({ numero: 2 }), fora(caixa({ numero: 3 }))]))[0];
    expect(i).toMatchObject({ acao: 'escolher', botao: 'Escolher a caixa', destino: null, caixa: 'Caixas 001, 002 e 003', aviso: '' });
    expect(i.opcoes.map(o => [o.numero, o.noLugar])).toEqual([['002', true], ['001', true], ['003', false]]);
  });

  it('a única caixa está retirada: avisa, e não guarda com um clique', () => {
    const i = itensDaFila(fila([impresso(565)], [fora(caixa())]))[0];
    expect(i).toMatchObject({ acao: 'escolher', destino: null, aviso: 'A caixa está com Vitor desde 11/12' });
  });

  it('nenhuma caixa: criar, no grupo do fim; de outro ano ou que saiu do escritório não serve', () => {
    const f = fila([impresso(62), impresso(565)], [caixa(), caixa({ codigo: 62, ano: 2025 }), { ...caixa({ codigo: 62 }), devolvidaEm: '2026-12-01' }]);
    expect(f.grupos.map(g => g.rotulo)).toEqual(['Prateleira 1 · Fileira 3', 'Sem caixa ainda']);
    expect(f.grupos[1].itens[0]).toMatchObject({ acao: 'criar', botao: 'Criar a caixa', opcoes: [], caixa: '', destino: null });
  });

  it('na ordem das prateleiras; o lugar escrito à mão depois, e o sem caixa por fim', () => {
    const f = fila([impresso(1), impresso(2), impresso(3), impresso(4), impresso(5)], [
      caixa({ codigo: 2, local: 'Sala do Zé' }), caixa({ codigo: 3, local: 'P2-F1' }), caixa({ codigo: 4, local: 'P1-F10' }), caixa({ codigo: 5, local: 'Prateleira 1 · Fileira 2' }),
    ]);
    expect(f.grupos.map(g => g.rotulo)).toEqual(['Prateleira 1 · Fileira 2', 'Prateleira 1 · Fileira 10', 'Prateleira 2 · Fileira 1', 'Fora das prateleiras', 'Sem caixa ainda']);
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
    expect(r.grupos.map(g => g.rotulo)).toEqual(['Vitor · 1', 'Clara · 2']);
    expect(r.grupos[1].itens[0]).toMatchObject({ oQue: 'Envelope 03/2025', paraOnde: 'Prateleira 1 · Fileira 3', rotuloDaCaixa: 'Caixa 001 · 2025', motivo: 'Conferir', dias: 4, atrasada: false, chave: '565-2025-F-001/e1' });
    expect(r.grupos[0].itens[0]).toMatchObject({ oQue: 'Caixa inteira', envelope: null, dias: 12, atrasada: true });
    expect(retiradosPorPessoa([c, a, b], 'clara', AGORA)).toMatchObject({ total: 3, mostrados: 2 });
    expect(retiradosPorPessoa([c, a, b], '62', AGORA).grupos.map(g => g.quem)).toEqual(['Vitor']);
    expect(retiradosPorPessoa([caixa()], '', AGORA)).toEqual({ grupos: [], total: 0, mostrados: 0 });
  });
});

describe('Devolução', () => {
  it('por empresa, a mais velha primeiro, com o que impede e a próxima data', () => {
    const cs = [caixa({ ano: 2022 }), caixa({ ano: 2021 }), fora(caixa({ codigo: 62, ano: 2022 })), caixa({ ano: 2023 }), caixa({ codigo: 62, ano: 2023 }), caixa(), { ...caixa({ ano: 2019 }), devolvidaEm: '2024-01-01' }];
    const d = devolucaoPorEmpresa(cs, AGORA);
    expect(d.total).toBe(3);
    expect(d.grupos.map(g => g.rotulo)).toEqual(['62 FAZENDA EXEMPLO · 1 caixa', '565 COMÉRCIO EXEMPLO LTDA · 2 caixas']);
    expect(d.grupos[1].caixas.map(c => [c.caixa.ano, c.impedimento])).toEqual([[2021, ''], [2022, '']]);
    expect(d.grupos[0].caixas[0].impedimento).not.toBe('');
    expect(d.proxima).toEqual({ data: '2027-01-01', caixas: 2 });
    expect(d.dica).toContain('Em 01/01/2027 mais 2 caixas podem voltar');
    expect(devolucaoPorEmpresa([caixa()], AGORA).dica).toContain('mais 1 caixa pode voltar');
    expect(devolucaoPorEmpresa([], AGORA)).toMatchObject({ grupos: [], total: 0, proxima: null });
  });

  it('o rodapé e o aviso antes do prazo', () => {
    expect(textoDoPrazo(caixa({ ano: 2022 }), AGORA)).toBe('Pode voltar para o cliente desde 01/01/2026');
    expect(textoDoPrazo(caixa(), AGORA)).toBe('Pode voltar para o cliente a partir de 01/01/2030');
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
    expect(g.meses[2]).toMatchObject({ rotulo: 'Mar', texto: 'com Clara', nome: 'Março de 2026: com Clara há 4 dias' });
    expect(g.meses[0].nome).toBe('Janeiro de 2026: na caixa');
    expect(g).toMatchObject({ faltam: ['2026-10', '2026-11', '2026-12'], botaoDosQueFaltam: 'Guardar os 3 que faltam', mesesQueFaltam: 'out, nov, dez' });
    expect(gradeDaJanela(caixa({}, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), [], AGORA).botaoDosQueFaltam).toBe('Guardar o que falta');
    expect(gradeDaJanela({ ...c, devolvidaEm: '2026-12-20' }, [], AGORA).botaoDosQueFaltam).toBe('');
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
