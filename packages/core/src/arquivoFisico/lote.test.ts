import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, anoSugerido, cabecalhoDoLote, caixaDoItem, competenciasDoLote, envelopesSugeridos, lerEntradaDoLote, linhaDaEmpresa, montarCaixa, montarLote, proximaFileiraDoLote, retirar,
  sugestoesDoLote, type CabecalhoDoLote, type Caixa, type EmpresaDoArquivo, type LinhaDigitada, type RascunhoDaCaixa,
} from './index';

const CRIADA = '2026-11-19T12:00:00.000Z';
const AGORA = new Date('2026-12-23T15:00:00.000Z');
const EMPRESAS: EmpresaDoArquivo[] = [
  { codigo: 62, nome: 'FAZENDA EXEMPLO', regime: 'Física' }, { codigo: 292, nome: 'INDÚSTRIA EXEMPLO S/A', regime: 'Real' }, { codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', regime: 'Simples' },
  { codigo: 700, nome: 'POSTO 2000 LTDA', regime: 'Real' }, { codigo: 701, nome: 'SILVA, SOUZA E CIA', regime: 'Real' },
];
const caixa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = []): Caixa => {
  const c = montarCaixa({ codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2023, numero: 1, arquivadaEm: '2026-11-19', local: 'Prateleira 2 · Fileira 4', observacoes: '', ...r }, 'Ana', CRIADA);
  return adicionarEnvelopes(c, meses.map(m => c.ano + '-' + String(m).padStart(2, '0')), c.departamento, '', 'Ana', CRIADA).caixa;
};
const CAB: CabecalhoDoLote = { prateleira: 1, fileira: 3, ano: 2023, departamento: 'Fiscal', arquivadaEm: '2026-12-23', envelopes: 'ano-inteiro' };
let n = 0;
const digitada = (codigo: number, d: Partial<LinhaDigitada> = {}): LinhaDigitada => ({ chave: 'k' + ++n, codigo, ano: null, outraCaixa: false, tipo: null, numero: null, local: null, observacoes: '', ...d });
const montar = (ds: LinhaDigitada[], caixas: Caixa[] = [], cab: Partial<CabecalhoDoLote> = {}) => montarLote({ ...CAB, ...cab }, ds, caixas, EMPRESAS, AGORA);
const ler = (texto: string) => { let i = 0; return lerEntradaDoLote(texto, EMPRESAS, 2026, () => 'c' + ++i); };

describe('o cabeçalho', () => {
  it('o ano sugerido é o mais comum da fileira; no empate, o mais novo; vazia, o atual', () => {
    const l = { prateleira: 2, fileira: 4 };
    const cs = [caixa({ ano: 2022 }), caixa({ ano: 2022, codigo: 62, local: 'P2-F4' }), caixa({ ano: 2024 }), { ...caixa({ ano: 2020 }), devolvidaEm: '2024-01-01' }];
    expect(anoSugerido(cs, l, 2026)).toBe(2022);
    expect(anoSugerido([...cs, caixa({ ano: 2024, codigo: 292 })], l, 2026)).toBe(2024);
    expect(anoSugerido(cs, { prateleira: 6, fileira: 6 }, 2026)).toBe(2026);
    expect(cabecalhoDoLote(cs, l, AGORA)).toEqual({ prateleira: 2, fileira: 4, ano: 2022, departamento: 'Fiscal', arquivadaEm: '2026-12-23', envelopes: 'ano-inteiro' });
    expect(cabecalhoDoLote(cs, null, AGORA)).toMatchObject({ prateleira: null, fileira: null, ano: 2026, envelopes: 'ate-mes-passado' });
  });

  it('os envelopes: até o mês passado no ano corrente, o ano inteiro no encerrado', () => {
    expect([2025, 2026, 2027].map(a => envelopesSugeridos(a, AGORA))).toEqual(['ano-inteiro', 'ate-mes-passado', 'nenhum']);
    const nov = competenciasDoLote('ate-mes-passado', 2026, AGORA);
    expect([nov.length, nov[0], nov.at(-1)]).toEqual([11, '2026-01', '2026-11']);
    expect(competenciasDoLote('ate-mes-passado', 2024, AGORA)).toHaveLength(12);
    expect(competenciasDoLote('ate-mes-passado', 2027, AGORA)).toEqual([]);
    expect(competenciasDoLote('ano-inteiro', 2026, AGORA)).toHaveLength(12);
    expect(competenciasDoLote('nenhum', 2024, AGORA)).toEqual([]);
    // 31/12 às 22h de Brasília já é janeiro em UTC, mas o ano corrente ainda é 2026
    const virada = new Date('2027-01-01T01:00:00.000Z');
    expect(competenciasDoLote('ate-mes-passado', 2026, virada)).toHaveLength(11);
    expect(competenciasDoLote('ate-mes-passado', 2027, new Date('2027-01-05T15:00:00.000Z'))).toEqual([]);
  });

  it('a próxima fileira: uma adiante, com o ano dela; vazia, segue o ano de agora', () => {
    const cs = [caixa({ ano: 2024, local: 'P1-F4' })];
    expect(proximaFileiraDoLote(CAB, cs, AGORA)).toEqual({ ...CAB, fileira: 4, ano: 2024 });
    expect(proximaFileiraDoLote({ ...CAB, fileira: 6 }, cs, AGORA)).toEqual({ ...CAB, prateleira: 2, fileira: 1 });
    expect(proximaFileiraDoLote(CAB, [caixa({ ano: 2026, local: 'P1-F4' })], AGORA).envelopes).toBe('ate-mes-passado');
    expect(proximaFileiraDoLote({ ...CAB, envelopes: 'nenhum' }, cs, AGORA).envelopes).toBe('nenhum');
    expect(proximaFileiraDoLote({ ...CAB, prateleira: 6, fileira: 6 }, cs, AGORA)).toMatchObject({ prateleira: null, fileira: null });
  });
});

describe('o que a pessoa digita', () => {
  it('um código, com ou sem outro ano', () => {
    expect(ler('565').linhas).toEqual([{ chave: 'c1', codigo: 565, ano: null, outraCaixa: false, tipo: null, numero: null, local: null, observacoes: '' }]);
    expect(ler(' 565  2022 ').linhas.map(l => [l.codigo, l.ano])).toEqual([[565, 2022]]);
  });

  it('a lista colada, por linha, vírgula, ponto e vírgula, espaço ou da planilha', () => {
    for (const t of ['565\n292\n62', '565\r\n292\r\n62\r\n', '565, 292, 62', '565;292;62', '565 292 62']) expect(ler(t).linhas.map(l => l.codigo)).toEqual([565, 292, 62]);
    expect(ler('565 2022 292 62 2021').linhas.map(l => [l.codigo, l.ano])).toEqual([[565, 2022], [292, null], [62, 2021]]);
    const planilha = ler('565\tCOMERCIO EXEMPLO\t2022\n292\tNome escrito de outro jeito');
    expect(planilha.linhas.map(l => [l.codigo, l.ano])).toEqual([[565, 2022], [292, null]]);
    expect(new Set(planilha.linhas.map(l => l.chave)).size).toBe(2);
  });

  it('o código que não existe não entra, e os outros entram', () => {
    const r = ler('565, 9999, 62');
    expect(r.linhas.map(l => l.codigo)).toEqual([565, 62]);
    expect(r.recusados).toEqual([{ texto: '9999', motivo: 'Não há empresa com o código 9999.' }]);
    // um pedaço do código não entra na empresa parecida
    expect(ler('56').linhas).toEqual([]);
  });

  it('pelo nome: uma só entra; várias, a pessoa escolhe; na lista colada, vira recusado', () => {
    expect(ler('comercio 2022').linhas.map(l => [l.codigo, l.ano])).toEqual([[565, 2022]]);
    expect(ler('posto 2000').linhas.map(l => [l.codigo, l.ano])).toEqual([[700, null]]);
    expect(ler('silva, souza').linhas.map(l => l.codigo)).toEqual([701]);
    expect(ler('exemplo')).toMatchObject({ linhas: [], recusados: [], varias: [{ codigo: 62 }, { codigo: 292 }, { codigo: 565 }] });
    expect(ler('565\nexemplo')).toMatchObject({ linhas: [{ codigo: 565 }], varias: [], recusados: [{ texto: 'exemplo' }] });
    expect(ler('xyz').recusados[0].motivo).toBe('Nenhuma empresa com "xyz".');
    expect(ler('  ')).toEqual({ linhas: [], recusados: [], varias: [] });
  });

  it('as sugestões e a escolhida', () => {
    expect(sugestoesDoLote('comércio 2022', EMPRESAS).map(e => e.codigo)).toEqual([565]);
    expect(sugestoesDoLote('6', EMPRESAS).map(e => e.codigo)).toEqual([62]);
    expect(sugestoesDoLote('', EMPRESAS)).toEqual([]);
    const muitas = Array.from({ length: 30 }, (_, i) => ({ codigo: i + 1, nome: 'LOJA ' + i, regime: '' }));
    expect(sugestoesDoLote('loja', muitas)).toHaveLength(8);
    expect(linhaDaEmpresa(EMPRESAS[2], 'comercio 2022', 'z')).toMatchObject({ chave: 'z', codigo: 565, ano: 2022 });
    expect(linhaDaEmpresa(EMPRESAS[3], 'posto 2000', 'z').ano).toBeNull();
  });
});

describe('o lote montado', () => {
  it('nova: tipo pelo regime, código 001, os envelopes e o lugar do cabeçalho', () => {
    const l = montar([digitada(565), digitada(62)]);
    expect(l.linhas.map(x => [x.situacao, x.texto, x.tipo, x.numero, x.local, x.envelopes])).toEqual([
      ['nova', 'nova', 'PJ-F', '001', 'Prateleira 1 · Fileira 3', '12 · jan–dez'], ['nova', 'nova', 'PF-F', '001', 'Prateleira 1 · Fileira 3', '12 · jan–dez'],
    ]);
    expect(l).toMatchObject({ novas: 2, mover: 0, botao: 'Cadastrar 2', podeGravar: true, problemaDoCabecalho: '' });
    const item = l.itens[0];
    if (item.tipo !== 'criar') throw new Error('era para criar');
    const c = caixaDoItem(item, 'Bia', CRIADA);
    expect(c).toMatchObject({ id: '565-2023-F-001', local: 'Prateleira 1 · Fileira 3', arquivadaEm: '2026-12-23', atualizadaPor: 'Bia' });
    expect(c.envelopes).toHaveLength(12);
  });

  it('a que já existe em outro lugar vem para cá; com a saída, cria outra', () => {
    const cs = [caixa({}, [1, 2, 3])];
    const l = montar([digitada(565), digitada(62)], cs);
    expect(l.linhas[0]).toMatchObject({ situacao: 'mover', texto: 'Já está na Prateleira 2 · Fileira 4: mover para cá', numero: '001', outraCaixa: 'É outra caixa (002)', envelopes: '', existente: { id: '565-2023-F-001' } });
    expect(l.itens[0]).toMatchObject({ tipo: 'mover', caixa: '565-2023-F-001', local: 'Prateleira 1 · Fileira 3' });
    expect(l.botao).toBe('Cadastrar 1 e mover 1');
    const outra = montar([digitada(565, { outraCaixa: true })], cs);
    expect(outra.linhas[0]).toMatchObject({ situacao: 'nova', numero: '002', envelopes: '9 · abr–dez' });
    expect(montar([digitada(565)], [caixa({ local: '' })]).linhas[0].texto).toBe('Já existe, sem lugar: mover para cá');
    expect(montar([digitada(565)], [caixa({ local: 'Sala do Zé' })]).botao).toBe('Mover 1');
  });

  it('a que já está aqui, com o lugar escrito de outro jeito, não grava nada', () => {
    const l = montar([digitada(565)], [caixa({ local: 'P1-F3' })]);
    expect(l.linhas[0]).toMatchObject({ situacao: 'ja-esta', texto: 'Já está aqui', outraCaixa: 'É outra caixa (002)' });
    expect(l).toMatchObject({ jaEstao: 1, itens: [], podeGravar: false, botao: 'Cadastrar' });
  });

  it('o código repetido no lote é problema, com a saída; os próximos códigos contam as de cima', () => {
    const l = montar([digitada(565), digitada(565), digitada(565, { outraCaixa: true }), digitada(565, { outraCaixa: true })]);
    expect(l.linhas.map(x => [x.situacao, x.numero])).toEqual([['nova', '001'], ['problema', '002'], ['nova', '002'], ['nova', '003']]);
    expect(l.linhas[1]).toMatchObject({ texto: '565 de 2023 já está na lista.', outraCaixa: 'É outra caixa (002)' });
    // os meses ficam na primeira: um envelope está numa caixa só
    expect(l.linhas.map(x => x.envelopes)).toEqual(['12 · jan–dez', '', 'nenhum', 'nenhum']);
    expect(new Set(l.itens.map(i => (i.tipo === 'criar' ? i.rascunho.numero : 0)))).toEqual(new Set([1, 2, 3]));
    // de outro ano não é repetida
    expect(montar([digitada(565), digitada(565, { ano: 2022 })]).problemas).toBe(0);
  });

  it('a linha de outro ano segue os envelopes do ano dela, menos com nenhum', () => {
    const l = montar([digitada(565, { ano: 2026 }), digitada(62, { ano: 2022 })]);
    expect(l.linhas.map(x => [x.ano, x.envelopes])).toEqual([[2026, '11 · jan–nov'], [2022, '12 · jan–dez']]);
    expect(montar([digitada(565, { ano: 2022 })], [], { envelopes: 'nenhum' }).linhas[0].envelopes).toBe('nenhum');
  });

  it('o próximo código conta as que já saíram do escritório, mas elas não são movidas', () => {
    const l = montar([digitada(565)], [{ ...caixa(), devolvidaEm: '2026-01-01' }]);
    expect(l.linhas[0]).toMatchObject({ situacao: 'nova', numero: '002' });
  });

  it('várias em outro lugar: não adivinha qual; o código da caixa resolve', () => {
    const cs = [caixa(), caixa({ numero: 2 })];
    expect(montar([digitada(565)], cs).linhas[0]).toMatchObject({ situacao: 'problema', outraCaixa: 'É outra caixa (003)' });
    const l = montar([digitada(565, { numero: 2 }), digitada(565, { numero: 1 })], cs);
    expect(l.itens.map(i => i.tipo === 'mover' && i.caixa)).toEqual(['565-2023-F-002', '565-2023-F-001']);
  });

  it('mais campos: tipo, código, lugar à mão e observações', () => {
    const l = montar([digitada(565, { tipo: 'PJ-X', numero: 7, local: ' Sala do Zé ', observacoes: ' frágil ' })]);
    expect(l.itens[0]).toMatchObject({ rascunho: { tipo: 'PJ-X', numero: 7, local: 'Sala do Zé', observacoes: 'frágil' } });
    expect(montar([digitada(565, { outraCaixa: true, numero: 1 })], [caixa()]).linhas[0].situacao).toBe('problema');
    expect(montar([digitada(565, { numero: 0 })]).linhas[0].texto).toBe('O código da caixa vai de 001 a 999.');
  });

  it('o código que não existe é problema e não vai para a gravação; as outras vão', () => {
    const l = montar([digitada(9999), digitada(565)]);
    expect(l.linhas[0]).toMatchObject({ situacao: 'problema', texto: 'Não há empresa com o código 9999.' });
    expect(l).toMatchObject({ problemas: 1, novas: 1, podeGravar: true });
    expect(l.itens).toHaveLength(1);
  });

  it('o que falta em cima trava o botão', () => {
    const p = (cab: Partial<CabecalhoDoLote>, d: Partial<LinhaDigitada> = {}) => { const l = montar([digitada(565, d)], [], cab); expect(l.podeGravar).toBe(!l.problemaDoCabecalho); return l.problemaDoCabecalho; };
    expect(p({ prateleira: null, fileira: null })).toBe('Escolha a prateleira e a fileira.');
    expect(p({ prateleira: null })).toBe('Escolha a prateleira.');
    expect(p({ fileira: null })).toBe('Escolha a fileira.');
    expect(p({ prateleira: null, fileira: null }, { local: 'Sala do Zé' })).toBe('');
    expect(p({ ano: null })).toBe('Escolha o ano.');
    expect(p({ ano: 1200 })).toBe('O ano da caixa não vale.');
    expect(p({ arquivadaEm: '' })).toBe('A data do arquivamento não vale.');
    expect(p({ arquivadaEm: '2026-02-31' })).toBe('A data do arquivamento não vale.');
    expect(montar([]).podeGravar).toBe(false);
  });

  it('a caixa retirada também muda de lugar', () => {
    expect(montar([digitada(565)], [retirar(caixa(), { envelope: null }, 'Vitor', '', CRIADA).caixa]).mover).toBe(1);
  });
});
