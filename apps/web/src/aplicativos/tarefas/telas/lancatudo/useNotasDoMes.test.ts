// As notas do mês e a escolha da nota na janela do lançamento (17/12/2026, revisão: NB-01, 02, 03, 04, 06 e 07). Dados de mentira.
import { describe, expect, it } from 'vitest';
import type { NotaDeTeste } from './SecoesDoExtratudo';
import { daNotaDoSieg, escolhasDaLinha, juntarNotas, mesmaNota, problemasDaEscolha, type PagamentoDaParcela } from './useNotasDoMes';

const CHAVE = '31261211222333000181550010000001231000001234';
const parcelas = (n: number, valor: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, vencimento: '2026-11-' + String(5 + i * 10).padStart(2, '0'), valor, casa: null }));
const compra = (numero: string, mais: Partial<NotaDeTeste> = {}): NotaDeTeste => ({
  numero, tipo: 'Compra', modelo: 'NF-e 55', empresa: 'FORNECEDOR TESTE', cnpj: '99888777000166', emissao: '2026-11-01', total: 150000, parcelas: parcelas(3, 50000), ...mais,
});
const AQUI = { competencia: '2026-11', banco: 'b1' };
const fmt = { onde: (p: PagamentoDaParcela) => p.competencia + '/' + p.banco + '/' + p.linha, valor: (c: number) => (c / 100).toFixed(2) };

describe('daNotaDoSieg', () => {
  const sieg = (entrada?: boolean) => ({ tipo: 'NF-e' as const, chave: CHAVE, numero: '123', serie: '1', data: '10/11/2026', emitente: { doc: '11222333000181', nome: 'A' }, destinatario: { doc: '99888777000166', nome: 'B' }, valor: 10, entrada });
  it('NB-04: a emitida de entrada (tpNF 0) é compra; a recebida de entrada é venda', () => {
    expect(daNotaDoSieg(sieg(true), true).tipo).toBe('Compra');
    expect(daNotaDoSieg(sieg(true), true).cnpj).toBe('99888777000166');
    expect(daNotaDoSieg(sieg(true), false).tipo).toBe('Venda');
    expect(daNotaDoSieg(sieg(), true).tipo).toBe('Venda');
  });
});

describe('juntarNotas', () => {
  it('NB-03: a do XML fica com a chave da do SIEG (e com as parcelas do XML)', () => {
    const doXml = compra('123');
    const doSieg = { ...compra('0123', { chave: CHAVE }), parcelas: parcelas(1, 150000) };
    const r = juntarNotas([doXml], [doSieg]);
    expect(r).toHaveLength(1);
    expect(r[0].chave).toBe(CHAVE);
    expect(r[0].parcelas).toHaveLength(3);
  });
  it('a venda e a compra de mesmo número e CNPJ são notas diferentes', () => {
    expect(juntarNotas([], [compra('5'), compra('5', { tipo: 'Venda' })])).toHaveLength(2);
  });
  // 30/12/2026: a NFS-e vem do SIEG sem chave e tem numeração própria, que pode reiniciar no ano
  const nfse = (emissao: string, total = 25000) => compra('500', { tipo: 'Serviço tomado', modelo: 'NFS-e', chave: '', emissao, total, parcelas: [{ n: 1, vencimento: emissao, valor: total, casa: null }] });
  it('a NF-e 500 e a NFS-e 500 do mesmo fornecedor são duas, com ou sem a chave na NF-e', () => {
    expect(juntarNotas([], [compra('500', { chave: CHAVE }), nfse('2026-12-10')])).toHaveLength(2);
    expect(juntarNotas([compra('500')], [nfse('2026-12-10')])).toHaveLength(2);
  });
  it('a NFS-e 500 de dezembro e a de janeiro são duas; a repetida em dois meses é uma', () => {
    const duas = juntarNotas([], [nfse('2027-01-10'), nfse('2026-12-10'), nfse('2026-12-10')]);
    expect(duas.map(n => n.emissao)).toEqual(['2027-01-10', '2026-12-10']);
    // e as duas aparecem nas sugestões da linha
    expect(escolhasDaLinha(duas, { chave: 'l1', valor: -25000, data: '2027-01-15' }, { busca: '', folga: 5, outras: () => [] }).lista).toHaveLength(2);
  });
});

describe('a escolha da nota na linha', () => {
  const l = { chave: 'l2', valor: -50000, data: '2026-11-15' };
  const nota = compra('123', { chave: CHAVE });
  // a 1/3 já está na linha l1 do mesmo mês e conta
  const outras = (x: { nota: NotaDeTeste; parcela: { n: number } }): PagamentoDaParcela[] => (x.parcela.n === 1 ? [{ competencia: '2026-11', banco: 'b1', linha: 'l1' }] : []);

  it('NB-07: na janela grande e na busca aparecem todas as parcelas da nota, a já paga por último', () => {
    const grande = escolhasDaLinha([nota], l, { busca: '', folga: 5, outras }).listaGrande;
    expect(grande.map(x => x.parcela.n)).toEqual([2, 3, 1]);
    const busca = escolhasDaLinha([nota], l, { busca: '123', folga: 5, outras });
    expect(busca.lista.map(x => x.parcela.n)).toEqual([2, 3, 1]);
    expect(busca.listaGrande.map(x => x.parcela.n)).toEqual([2, 3, 1]);
    // as sugeridas, sem a já paga, uma por nota
    expect(escolhasDaLinha([nota], l, { busca: '', folga: 5, outras }).lista.map(x => x.parcela.n)).toEqual([2]);
  });

  it('a busca acha o número com letra, digitado em maiúsculas (série T701)', () => {
    const t = compra('T701');
    expect(escolhasDaLinha([t], l, { busca: 'T701', folga: 5, outras: () => [] }).listaGrande).toHaveLength(t.parcelas.length);
  });

  it('NB-01: a parcela já em outra linha do mês pede confirmação e avisa que sai de lá', () => {
    const p = problemasDaEscolha({ nota, parcela: nota.parcelas[0] }, l, 5, outras({ parcela: { n: 1 } } as never), AQUI, fmt);
    expect(p.join(' ')).toMatch(/2026-11\/b1\/l1.*tira de lá/);
    expect(problemasDaEscolha({ nota, parcela: nota.parcelas[1] }, l, 5, [], AQUI, fmt)).toEqual([]);
  });

  it('NB-02: a parcela paga em outro mês ou outra conta avisa da baixa em dobro', () => {
    const p = problemasDaEscolha({ nota, parcela: nota.parcelas[0] }, l, 5, [{ competencia: '2026-10', banco: 'b1', linha: 'x' }], AQUI, fmt);
    expect(p.join(' ')).toMatch(/duas baixas/);
  });

  it('NB-06: o sentido trocado e o pagamento em parte pedem confirmação', () => {
    expect(problemasDaEscolha({ nota, parcela: nota.parcelas[1] }, { ...l, valor: 50000 }, 5, [], AQUI, fmt).join(' ')).toMatch(/entrada no banco/);
    expect(problemasDaEscolha({ nota, parcela: nota.parcelas[1] }, { ...l, valor: -30000 }, 5, [], AQUI, fmt).join(' ')).toMatch(/em parte/);
    expect(problemasDaEscolha({ nota, parcela: nota.parcelas[1] }, { ...l, valor: -90000 }, 5, [], AQUI, fmt).join(' ')).toMatch(/a mais/);
    // com juros dentro da folga, nada
    expect(problemasDaEscolha({ nota, parcela: nota.parcelas[1] }, { ...l, valor: -51000 }, 5, [], AQUI, fmt)).toEqual([]);
  });
});

describe('chave e CNPJ com letras', () => {
  const chave = '31261212ABC34501DE35550010000001231123456782';
  const nota = (mais: { chave?: string; cnpj?: string }) => ({ numero: '123', cnpj: '12ABC34501DE35', ...mais });
  it('mesma nota pela chave com letras; sem ela, pelo número e o CNPJ inteiro', () => {
    expect(mesmaNota(nota({ chave }), nota({ chave }))).toBe(true);
    expect(mesmaNota(nota({ chave }), nota({ chave: CHAVE }))).toBe(false);
    expect(mesmaNota(nota({}), nota({ cnpj: '12.ABC.345/01DE-35' }))).toBe(true);
    expect(mesmaNota(nota({}), nota({ cnpj: '12345010000135' }))).toBe(false);
  });
});
