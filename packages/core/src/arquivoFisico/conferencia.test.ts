import { describe, expect, it } from 'vitest';
import { adicionarEnvelopes, devolver, devolverAoCliente, montarCaixa, retirar, type Caixa, type RascunhoDaCaixa } from './caixas';
import { caixasDoLugar, conferirFileira, fraseDoFimDaConferencia, leituraNaConferencia } from './conferencia';

const AGORA = '2026-11-19T12:00:00.000Z';
const P1F1 = { prateleira: 1, fileira: 1 };
const rascunho = (r: Partial<RascunhoDaCaixa> = {}): RascunhoDaCaixa => ({
  codigo: 565, nome: 'EMPRESA EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-11-19', local: 'Prateleira 1 · Fileira 1', observacoes: '', ...r,
});
const caixa = (r: Partial<RascunhoDaCaixa> = {}) => montarCaixa(rascunho(r), 'Ana', AGORA);
/** n caixas da fileira, numeradas de 1 a n */
const fileira = (n: number) => Array.from({ length: n }, (_, i) => caixa({ numero: i + 1 }));
const retirada = (c: Caixa, quem = 'Bia') => retirar(c, { envelope: null }, quem, '', AGORA).caixa;
const entregue = (c: Caixa) => devolverAoCliente(c, 'Ana', 'Sr. Exemplo', '2026-11-19', AGORA).caixa;
// não há função de descarte no core (o caixas.test monta do mesmo jeito)
const descartada = (c: Caixa): Caixa => ({ ...c, descartadaEm: '2026-01-02' });
const ids = (cs: readonly Caixa[]) => cs.map(c => c.id);
const frases = (cs: Caixa[], lidos: string[]) => conferirFileira(cs, P1F1, lidos).frases;

describe('as caixas do lugar', () => {
  it('a mesma prateleira e fileira, escrita de qualquer jeito, só as que estão no escritório', () => {
    const a = caixa({ numero: 1 });
    const b = caixa({ numero: 2, local: 'p1-f1' });
    const c = retirada(caixa({ numero: 3, local: 'prateleira 1, fileira 1' }));
    const outras = [
      caixa({ numero: 4, local: 'Prateleira 1 · Fileira 10' }), caixa({ numero: 5, local: 'Prateleira 2 · Fileira 1' }),
      caixa({ numero: 6, local: 'Sala 2' }), caixa({ numero: 7, local: '' }), entregue(caixa({ numero: 8 })), descartada(caixa({ numero: 9 })),
    ];
    expect(ids(caixasDoLugar([...outras, c, b, a], P1F1))).toEqual(ids([a, b, c]));
  });

  it('a ordem: empresa, ano (o mais novo primeiro), departamento, número', () => {
    const a = caixa({ codigo: 10, ano: 2020 });
    const b = caixa({ ano: 2026, departamento: 'Fiscal', numero: 2 });
    const c = caixa({ ano: 2026, departamento: 'Fiscal', numero: 10 });
    const d = caixa({ ano: 2026, departamento: 'Pessoal', numero: 1 });
    const e = caixa({ ano: 2025 });
    const cs = [e, d, c, b, a];
    expect(ids(caixasDoLugar(cs, P1F1))).toEqual(ids([a, b, c, d, e]));
    expect(ids(conferirFileira(cs, P1F1, []).esperadas)).toEqual(ids([a, b, c, d, e]));
    // a ordem da leitura não muda a das achadas
    expect(ids(conferirFileira(cs, P1F1, [e.id, a.id]).achadas)).toEqual(ids([a, e]));
    // a lista recebida não é reordenada
    expect(cs[0]).toBe(e);
  });
});

describe('uma leitura', () => {
  const daqui = caixa();
  const comEnvelopeFora = retirar(adicionarEnvelopes(caixa({ numero: 2 }), ['2026-01'], 'Fiscal', '', 'Ana', AGORA).caixa, { envelope: 'e1' }, 'Bia', '', AGORA).caixa;
  const fora = retirada(caixa({ numero: 3 }));
  const outra = caixa({ numero: 4, local: 'P2-F5' });
  const livre = caixa({ numero: 5, local: 'Sala 2' });
  const semLugar = caixa({ numero: 6, local: '' });
  const comCliente = entregue(caixa({ numero: 7 }));
  const jogada = descartada(caixa({ numero: 8, local: 'Sala 2' }));
  const cs = [daqui, comEnvelopeFora, fora, outra, livre, semLugar, comCliente, jogada];
  const ler = (id: string, jaLidos: string[] = []) => leituraNaConferencia(cs, P1F1, jaLidos, id);

  it('no lugar (também com um envelope fora)', () => {
    expect(ler(daqui.id)).toEqual({ tipo: 'no-lugar', caixa: daqui });
    expect(ler(comEnvelopeFora.id)).toEqual({ tipo: 'no-lugar', caixa: comEnvelopeFora });
  });

  it('consta retirada', () => {
    expect(ler(fora.id)).toEqual({ tipo: 'consta-retirada', caixa: fora, com: 'Bia', desde: AGORA });
  });

  it('de outro lugar: outra fileira, texto livre e sem lugar', () => {
    expect(ler(outra.id)).toEqual({ tipo: 'de-outro-lugar', caixa: outra, lugar: 'Prateleira 2 · Fileira 5' });
    expect(ler(livre.id)).toEqual({ tipo: 'de-outro-lugar', caixa: livre, lugar: 'Sala 2' });
    expect(ler(semLugar.id)).toEqual({ tipo: 'de-outro-lugar', caixa: semLugar, lugar: 'sem prateleira' });
  });

  it('saiu: entregue ao cliente ou descartada, seja qual for o lugar', () => {
    expect(ler(comCliente.id)).toEqual({ tipo: 'saiu', caixa: comCliente, como: 'entregue ao cliente' });
    expect(ler(jogada.id)).toEqual({ tipo: 'saiu', caixa: jogada, como: 'descartada' });
  });

  it('repetida e desconhecida', () => {
    expect(ler(daqui.id, [daqui.id])).toEqual({ tipo: 'repetida', caixa: daqui });
    expect(ler(outra.id, [daqui.id, outra.id])).toEqual({ tipo: 'repetida', caixa: outra });
    expect(ler('999-2026-F-001')).toEqual({ tipo: 'desconhecida', id: '999-2026-F-001' });
    expect(ler('lixo', ['lixo'])).toEqual({ tipo: 'desconhecida', id: 'lixo' });
  });
});

describe('a conferência da fileira', () => {
  it('cada lista, com a repetição contando uma vez', () => {
    const [a, b] = fileira(2);
    const fora = retirada(caixa({ numero: 3 }), 'Caio');
    const aqui = retirada(caixa({ numero: 4 }));
    const outra = caixa({ numero: 5, local: 'Prateleira 2 · Fileira 1' });
    const livre = caixa({ numero: 6, local: 'Sala 2' });
    const semLugar = caixa({ numero: 7, local: '' });
    const comCliente = entregue(caixa({ numero: 8 }));
    const jogada = descartada(caixa({ numero: 9 }));
    const cs = [a, b, fora, aqui, outra, livre, semLugar, comCliente, jogada];
    const lidos = [semLugar.id, 'x', a.id, jogada.id, aqui.id, comCliente.id, livre.id, outra.id, a.id, 'x', outra.id];
    const r = conferirFileira(cs, P1F1, lidos);
    expect(r.lugar).toEqual(P1F1);
    expect(ids(r.esperadas)).toEqual(ids([a, b]));
    expect(ids(r.achadas)).toEqual(ids([a]));
    expect(ids(r.faltando)).toEqual(ids([b]));
    expect(r.fora).toEqual([{ caixa: fora, com: 'Caio', desde: AGORA }]);
    expect(r.aquiMasRetiradas).toEqual([{ caixa: aqui, com: 'Bia', desde: AGORA }]);
    expect(r.deOutroLugar).toEqual([{ caixa: semLugar, lugar: 'sem prateleira' }, { caixa: livre, lugar: 'Sala 2' }, { caixa: outra, lugar: 'Prateleira 2 · Fileira 1' }]);
    expect(r.sairam).toEqual([{ caixa: jogada, como: 'descartada' }, { caixa: comCliente, como: 'entregue ao cliente' }]);
    expect(r.desconhecidas).toEqual(['x']);
    expect(r.frases).toEqual([
      '1 de 2 conferidas.', 'Falta 1.', '3 são de outro lugar.', '1 consta retirada, mas está aqui.', '1 consta retirada e não está aqui (com Caio).',
      '1 consta como entregue ao cliente, mas está aqui.', '1 consta como descartada, mas está aqui.', '1 código não é de caixa do arquivo.',
    ]);
    expect(r.semDiferenca).toBe(false);
  });

  it('antes da primeira leitura não se fala em falta', () => {
    const cs = fileira(14);
    expect(frases(cs, [])).toEqual(['0 de 14 conferidas.']);
    expect(conferirFileira(cs, P1F1, []).faltando).toHaveLength(14);
    expect(conferirFileira(cs, P1F1, []).semDiferenca).toBe(false);
    // qualquer leitura já é conferir
    expect(frases(cs, ['x'])).toEqual(['0 de 14 conferidas.', 'Faltam 14.', '1 código não é de caixa do arquivo.']);
  });

  it('a contagem fala em conferidas', () => {
    const cs = fileira(15);
    expect(frases(cs, ids(cs).slice(0, 9))[0]).toBe('9 de 15 conferidas.');
  });

  it('as contagens no singular e no plural', () => {
    const cs = fileira(14);
    expect(frases(cs, ids(cs).slice(0, 12))).toEqual(['12 de 14 conferidas.', 'Faltam 2.']);
    expect(frases(cs, ids(cs).slice(0, 13))).toEqual(['13 de 14 conferidas.', 'Falta 1.']);
    expect(frases(cs, ids(cs))).toEqual(['As 14 caixas estão no lugar.']);
    expect(conferirFileira(cs, P1F1, ids(cs)).semDiferenca).toBe(true);
    const uma = fileira(1);
    expect(frases(uma, [])).toEqual(['0 de 1 conferida.']);
    expect(frases(uma, ids(uma))).toEqual(['A caixa está no lugar.']);
  });

  it('de outro lugar, retiradas, saídas e desconhecidas: uma e mais de uma', () => {
    const [a] = fileira(1);
    const em = (n: number, local = 'Prateleira 1 · Fileira 1') => caixa({ numero: n, local });
    const outra = em(2, 'P3-F3');
    const aqui = [retirada(em(3)), retirada(em(4))];
    const fora = [retirada(em(5), 'Caio'), retirada(em(6), 'Duda')];
    const comCliente = [entregue(em(7)), entregue(em(8))];
    const jogadas = [descartada(em(9)), descartada(em(10))];
    const cs = [a, outra, ...aqui, ...fora, ...comCliente, ...jogadas];
    expect(frases(cs, [a.id, outra.id])).toEqual(['A caixa está no lugar.', '1 é de outro lugar.', '4 constam retiradas e não estão aqui.']);
    expect(frases(cs, [a.id, ...ids(aqui), ...ids(comCliente), ...ids(jogadas), 'x', 'y'])).toEqual([
      'A caixa está no lugar.', '2 constam retiradas, mas estão aqui.', '2 constam retiradas e não estão aqui.',
      '2 constam como entregues ao cliente, mas estão aqui.', '2 constam como descartadas, mas estão aqui.', '2 códigos não são de caixa do arquivo.',
    ]);
  });

  it('a retirada que não está ali já vem explicada', () => {
    const [a] = fileira(1);
    const fora = retirada(caixa({ numero: 2 }));
    const r = conferirFileira([a, fora], P1F1, [a.id]);
    expect(r.frases).toEqual(['A caixa está no lugar.', '1 consta retirada e não está aqui (com Bia).']);
    expect(r.semDiferenca).toBe(true);
  });

  it('a fileira só com retiradas não é dita vazia', () => {
    const fora = retirada(caixa());
    // sem leitura ainda não se afirma que ela não está ali
    expect(frases([fora], [])).toEqual(['1 consta retirada (com Bia).']);
    expect(frases([fora, retirada(caixa({ numero: 2 }))], [])).toEqual(['2 constam retiradas.']);
    expect(frases([fora], ['x'])).toEqual(['1 consta retirada e não está aqui (com Bia).', '1 código não é de caixa do arquivo.']);
    expect(frases([fora], [fora.id])).toEqual(['1 consta retirada, mas está aqui.']);
    expect(conferirFileira([fora], P1F1, [fora.id]).semDiferenca).toBe(false);
  });

  it('só um envelope fora não tira a caixa do lugar', () => {
    const c = retirar(adicionarEnvelopes(caixa(), ['2026-01'], 'Fiscal', '', 'Ana', AGORA).caixa, { envelope: 'e1' }, 'Bia', '', AGORA).caixa;
    expect(c.envelopes[0].retiradas).toHaveLength(1);
    expect(conferirFileira([c], P1F1, [])).toMatchObject({ esperadas: [c], achadas: [], faltando: [c], fora: [], aquiMasRetiradas: [] });
    expect(conferirFileira([c], P1F1, [c.id])).toMatchObject({ esperadas: [c], achadas: [c], faltando: [], fora: [], aquiMasRetiradas: [], semDiferenca: true });
  });

  it('tudo achado, mas apareceu uma que saiu ou um código desconhecido: tem diferença', () => {
    const [a] = fileira(1);
    const comCliente = entregue(caixa({ numero: 2 }));
    expect(conferirFileira([a, comCliente], P1F1, [a.id]).semDiferenca).toBe(true);
    expect(conferirFileira([a, comCliente], P1F1, [a.id, comCliente.id]).semDiferenca).toBe(false);
    expect(conferirFileira([a, comCliente], P1F1, [a.id, 'x']).semDiferenca).toBe(false);
  });

  it('o resumo de quem terminou: só das que faltaram', () => {
    const cs = fileira(3);
    expect(fraseDoFimDaConferencia(conferirFileira(cs, P1F1, [cs[0].id]))).toBe('Faltaram 2 caixas.');
    expect(fraseDoFimDaConferencia(conferirFileira(cs, P1F1, ids(cs).slice(0, 2)))).toBe('Faltou 1 caixa.');
    expect(fraseDoFimDaConferencia(conferirFileira(cs, P1F1, ids(cs)))).toBe('');
  });

  it('a fileira vazia', () => {
    const r = conferirFileira([], P1F1, []);
    expect(r).toEqual({
      lugar: P1F1, esperadas: [], achadas: [], faltando: [], fora: [], aquiMasRetiradas: [], deOutroLugar: [], sairam: [], desconhecidas: [],
      frases: ['O sistema não tem caixa nesta fileira.'], semDiferenca: true,
    });
    const outra = caixa({ local: 'Sala 2' });
    expect(frases([outra], [outra.id])).toEqual(['O sistema não tem caixa nesta fileira.', '1 é de outro lugar.']);
    expect(conferirFileira([outra], P1F1, [outra.id]).semDiferenca).toBe(false);
  });

  it('depois de registrar a devolução ou trazer a caixa, ela passa a achada', () => {
    const fora = retirada(caixa({ numero: 1 }));
    const voltou = devolver(fora, { envelope: null }, 'Ana', AGORA).caixa;
    const trazida = montarCaixa(rascunho({ numero: 2 }), 'Ana', AGORA, caixa({ numero: 2, local: 'Sala 2' }));
    const r = conferirFileira([voltou, trazida], P1F1, [voltou.id, trazida.id]);
    expect(r.frases).toEqual(['As 2 caixas estão no lugar.']);
    expect(r.semDiferenca).toBe(true);
  });
});
