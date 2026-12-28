import { arquivoFisico as af } from '@nads/core';
import { describe, expect, it, vi } from 'vitest';
import { mensagemDoDisparo, TODA_A_ABA } from '../../../comum/disjuntorDeGravacao';
import { criarArquivoFisicoMemoria } from './arquivoFisico';
import { devolverVarios, entregarVarias, gravarLote, guardarVarios, moverVarias, removerDaFila, type RepoDoLote } from './arquivoFisicoLote';

const INSTANTE = '2026-12-24T01:00:00.000Z'; // 23/12 às 22h de Brasília
const O = { quem: 'Bia', agora: () => new Date(INSTANTE) };
const AGORA = O.agora();
const LOCAL = 'Prateleira 5 · Fileira 5';
const PAUSA = mensagemDoDisparo({ alvo: TODA_A_ABA, vezes: 600, janelaMs: 60_000, ate: Date.now() + 120_000, novo: true }, 'arquivoFisicoImpressos/x');

const nova = (codigo: number, numero = 1) => af.montarCaixa({ codigo, nome: 'E' + codigo, tipo: 'PJ-F', departamento: 'Fiscal', ano: 2025, numero, arquivadaEm: '2026-12-01', local: 'P1-F1', observacoes: '' }, 'Ana', INSTANTE);
const itemNovo = (codigo: number, competencias = ['2025-01', '2025-02']): af.ItemDoLote => ({
  chave: 'k' + codigo, tipo: 'criar', rotulo: String(codigo), competencias,
  rascunho: { codigo, nome: 'E' + codigo, tipo: 'PJ-F', departamento: 'Fiscal', ano: 2025, numero: 1, arquivadaEm: '2026-12-23', local: LOCAL, observacoes: '' },
});
const impresso = (codigo: number, competencia: string) => af.novosImpressos([{ ref: { codigo, departamento: 'Fiscal', competencia }, nome: 'E' }], [], 'Clara', INSTANTE)[0];

/** Um banco de mentira do contrato: conta as gravações e quantas correm juntas; `antes` deixa um teste falhar alguma. */
function banco(iniciais: af.Caixa[] = [], impressos: af.EnvelopeImpresso[] = [], antes: (acao: string, id: string) => string = () => '') {
  const caixas = new Map(iniciais.map(c => [c.id, c]));
  let fila = impressos;
  const conta = { gravou: 0, chamadas: 0, juntas: 0, maximo: 0, confirmou: [] as string[] };
  const ir = async (f: () => string) => {
    conta.chamadas++;
    conta.maximo = Math.max(conta.maximo, ++conta.juntas);
    await new Promise(r => setTimeout(r, 1));
    try { return f(); } finally { conta.juntas--; }
  };
  const repo: RepoDoLote = {
    criar: c => ir(() => {
      const p = antes('criar', c.id);
      if (p) return p;
      if (caixas.has(c.id)) return 'Essa caixa já existe (alguém acabou de criar).';
      caixas.set(c.id, c); conta.gravou++;
      return '';
    }),
    mudar: (id, mudanca) => ir(() => {
      const p = antes('mudar', id);
      if (p) return p;
      const atual = caixas.get(id);
      if (!atual) return 'A caixa não existe mais.';
      mudanca(atual); // a transação pode rodar de novo
      const r = mudanca(atual);
      if (!r.problema) { caixas.set(id, r.caixa); conta.gravou++; }
      return r.problema;
    }),
    impressos: () => ({ carregada: true, erro: '', lista: fila, lendo: false }),
    confirmarArquivamento: (id, caixa) => ir(() => {
      const p = antes('confirmar', id);
      if (p) return p;
      conta.confirmou.push(id + '>' + caixa);
      fila = fila.filter(x => x.id !== id);
      return '';
    }),
  };
  return { repo, caixas, conta, fila: () => fila };
}

describe('cadastrar em lote', () => {
  it('cria as novas com os envelopes e move as que existiam, na ordem do pedido', async () => {
    const b = banco([nova(9)]);
    const r = await gravarLote(b.repo, [itemNovo(1), { chave: 'm', tipo: 'mover', rotulo: '9', caixa: '9-2025-F-001', local: LOCAL }, itemNovo(2)], O);
    expect(r).toMatchObject({ feitos: 3, falhas: 0, problema: '', aviso: '' });
    expect(r.itens).toEqual([{ chave: 'k1', caixa: '1-2025-F-001', feito: true, motivo: '' }, { chave: 'm', caixa: '9-2025-F-001', feito: true, motivo: '' }, { chave: 'k2', caixa: '2-2025-F-001', feito: true, motivo: '' }]);
    expect(b.caixas.get('1-2025-F-001')).toMatchObject({ local: LOCAL, atualizadaPor: 'Bia', atualizadaEm: INSTANTE });
    expect(b.caixas.get('1-2025-F-001')!.envelopes).toHaveLength(2);
    expect(b.caixas.get('9-2025-F-001')!.local).toBe(LOCAL);
  });

  it('no máximo 5 ao mesmo tempo, com o andamento até o fim', async () => {
    const b = banco();
    const textos: string[] = [];
    await gravarLote(b.repo, Array.from({ length: 14 }, (_, i) => itemNovo(i + 1)), { ...O, aoAndar: a => textos.push(a.texto) });
    expect(b.conta.maximo).toBe(5);
    expect(textos).toHaveLength(15);
    expect([textos[0], textos[8], textos[14]]).toEqual(['0 de 14', '8 de 14', '14 de 14']);
  });

  it('vazio ou mais de 200: não grava nada e diz por quê', async () => {
    const b = banco();
    expect((await gravarLote(b.repo, [], O)).problema).not.toBe('');
    const r = await gravarLote(b.repo, Array.from({ length: 201 }, (_, i) => itemNovo(i + 1)), O);
    expect(r.problema).toContain('200');
    expect(r.itens).toEqual([]);
    expect(b.conta.chamadas).toBe(0);
    expect((await gravarLote(b.repo, Array.from({ length: 200 }, (_, i) => itemNovo(i + 1)), O)).feitos).toBe(200);
  });

  it('uma falha no meio não para as outras; repetir grava só o que faltou, sem duplicar', async () => {
    let falha = true;
    const b = banco([], [], (_, id) => { if (falha && id.startsWith('3-')) throw new Error('sem rede'); return ''; });
    const itens = [1, 2, 3, 4].map(c => itemNovo(c));
    const r = await gravarLote(b.repo, itens, O);
    expect(r).toMatchObject({ feitos: 3, falhas: 1 });
    expect(r.itens[2]).toEqual({ chave: 'k3', caixa: '3-2025-F-001', feito: false, motivo: 'sem rede' });
    falha = false;
    expect(await gravarLote(b.repo, itens, O)).toMatchObject({ feitos: 4, falhas: 0 });
    expect(b.caixas.size).toBe(4);
    expect(b.conta.gravou).toBe(4);
  });

  it('o mesmo código criado por outra pessoa é falha, e a caixa dela fica como estava', async () => {
    const dela = nova(1);
    const b = banco([dela]);
    const r = await gravarLote(b.repo, [itemNovo(1)], O);
    expect(r.itens[0]).toMatchObject({ feito: false, motivo: expect.stringContaining('já existe') });
    expect(b.caixas.get(dela.id)).toBe(dela);
  });

  it('os impressos que entraram nas caixas novas saem da fila; a falha nisso é só um aviso', async () => {
    const impressos = [impresso(1, '2025-02'), impresso(1, '2025-07'), impresso(2, '2025-02')];
    const b = banco([], impressos);
    expect((await gravarLote(b.repo, [itemNovo(1)], O)).aviso).toBe('');
    expect(b.fila().map(x => x.id)).toEqual(['1-F-2025-07', '2-F-2025-02']);
    const c = banco([], impressos, acao => (acao === 'confirmar' ? 'sem rede' : ''));
    expect(await gravarLote(c.repo, [itemNovo(1)], O)).toMatchObject({ feitos: 1, falhas: 0, aviso: 'Gravou, mas a baixa da etiqueta impressa falhou.' });
    expect((await gravarLote(c.repo, [itemNovo(1), itemNovo(2)], O)).aviso).toBe('Gravou, mas a baixa de 2 etiquetas impressas falhou.');
  });

  it('o disjuntor pausou a aba: para, e o que sobrou volta com o motivo', async () => {
    const b = banco([], [], () => PAUSA);
    const r = await gravarLote(b.repo, Array.from({ length: 50 }, (_, i) => itemNovo(i + 1)), O);
    expect(b.conta.chamadas).toBe(5);
    expect(r).toMatchObject({ feitos: 0, falhas: 50 });
    expect(r.itens.every(i => i.motivo === PAUSA)).toBe(true);
  });
});

describe('mover, guardar, devolver, entregar e tirar da fila', () => {
  it('mover: a que já está lá conta como feita, sem gravar; a que não existe diz o motivo', async () => {
    const b = banco([nova(1), { ...nova(2), local: 'P5-F5' }]);
    const r = await moverVarias(b.repo, ['1-2025-F-001', '2-2025-F-001', '3-2025-F-001'], LOCAL, O);
    expect(r.itens.map(i => i.feito)).toEqual([true, true, false]);
    expect(r.itens[2].motivo).toBe('A caixa não existe mais.');
    expect(b.conta.gravou).toBe(1);
  });

  it('guardar: uma gravação por caixa, e cada envelope sai da fila; repetir não grava de novo', async () => {
    const impressos = [impresso(1, '2025-03'), impresso(1, '2025-04'), impresso(2, '2025-03')];
    const b = banco([nova(1), nova(2)], impressos);
    const itens = af.itensDaFila(af.filaParaArquivar(impressos, [...b.caixas.values()], '', AGORA));
    const { grupos } = af.agruparPorCaixa(itens, {});
    expect(await guardarVarios(b.repo, grupos, O)).toMatchObject({ feitos: 2, falhas: 0, aviso: '' });
    expect(b.conta.gravou).toBe(2);
    expect(b.fila()).toEqual([]);
    expect(b.conta.confirmou).toContain('1-F-2025-04>1-2025-F-001');
    expect((await guardarVarios(b.repo, grupos, O)).feitos).toBe(2);
    expect(b.conta.gravou).toBe(2);
    expect(b.caixas.get('1-2025-F-001')!.envelopes).toHaveLength(2);
  });

  it('guardar: se a caixa falha, o envelope continua na fila; o limite conta os envelopes', async () => {
    const b = banco([{ ...nova(1), devolvidaEm: '2026-01-01' }], [impresso(1, '2025-03')]);
    const grupo = { caixa: '1-2025-F-001', rotulo: '', envelopes: [{ codigo: 1, departamento: 'Fiscal' as const, competencia: '2025-03' }] };
    expect((await guardarVarios(b.repo, [grupo], O)).itens[0]).toMatchObject({ feito: false, motivo: 'A caixa já saiu do escritório.' });
    expect(b.fila()).toHaveLength(1);
    expect((await guardarVarios(b.repo, [{ ...grupo, envelopes: Array(201).fill(grupo.envelopes[0]) }], O)).problema).toContain('201');
  });

  it('guardar: a pausa na confirmação para o lote, sem insistir', async () => {
    const b = banco(Array.from({ length: 30 }, (_, i) => nova(i + 1)), [], acao => (acao === 'confirmar' ? PAUSA : ''));
    const r = await guardarVarios(b.repo, Array.from({ length: 30 }, (_, i) => ({ caixa: i + 1 + '-2025-F-001', rotulo: '', envelopes: [{ codigo: i + 1, departamento: 'Fiscal' as const, competencia: '2025-03' }] })), O);
    expect(r.feitos).toBe(b.conta.gravou);
    expect(r.feitos).toBeLessThanOrEqual(10);
    expect(r.falhas).toBe(30 - r.feitos);
    expect(r.aviso).not.toBe('');
  });

  it('devolver: uma gravação por caixa, um resultado por alvo; o que já voltou conta como feito', async () => {
    let c = af.adicionarEnvelopes(nova(1), ['2025-01', '2025-02', '2025-03'], 'Fiscal', '', 'Ana', INSTANTE).caixa;
    c = af.retirar(c, { envelope: 'e1' }, 'Clara', '', INSTANTE).caixa;
    c = af.retirar(c, { envelope: 'e2' }, 'Vitor', '', INSTANTE).caixa;
    c = af.retirar(c, { envelope: null }, 'Vitor', '', INSTANTE).caixa;
    const b = banco([c]);
    const alvos = [...af.linhaDaCaixa(c, AGORA).fora, { chave: 'x', caixa: c.id, alvo: { envelope: 'e3' } }, { chave: 'y', caixa: c.id, alvo: { envelope: 'e9' } }];
    const textos: string[] = [];
    const r = await devolverVarios(b.repo, alvos, { ...O, aoAndar: a => textos.push(a.texto) });
    expect(r.itens.map(i => [i.chave, i.feito])).toEqual([...alvos.slice(0, 4).map(a => [a.chave, true]), ['y', false]]);
    expect(b.conta.gravou).toBe(1);
    expect(textos.at(-1)).toBe('5 de 5');
    expect(af.linhaDaCaixa(b.caixas.get(c.id)!, AGORA).fora).toEqual([]);
    expect((await devolverVarios(b.repo, alvos.slice(0, 3), O)).feitos).toBe(3);
    expect(b.conta.gravou).toBe(1);
  });

  it('entregar: o dia de Brasília, o instante da mudança, e a recusa da que tem coisa fora', async () => {
    const b = banco([nova(1), af.retirar(nova(2), { envelope: null }, 'Vitor', '', INSTANTE).caixa, { ...nova(3), devolvidaEm: '2026-01-01', devolvidaPara: 'Maria' }]);
    const ids = ['1-2025-F-001', '2-2025-F-001', '3-2025-F-001'];
    const r = await entregarVarias(b.repo, ids, ' João ', O);
    expect(r.itens.map(i => i.feito)).toEqual([true, false, false]);
    expect(b.caixas.get(ids[0])).toMatchObject({ devolvidaEm: '2026-12-23', devolvidaPara: 'João', devolvidaPor: 'Bia', atualizadaEm: INSTANTE });
    expect((await entregarVarias(b.repo, [ids[0]], 'João', O)).feitos).toBe(1);
    expect(b.conta.gravou).toBe(1);
    expect((await entregarVarias(b.repo, [ids[0]], '  ', O)).feitos).toBe(0);
    // outro nome não troca quem recebeu
    expect((await entregarVarias(b.repo, [ids[0]], 'Maria', O)).itens[0]).toMatchObject({ feito: false, motivo: 'A caixa já foi entregue ao cliente.' });
    expect(b.caixas.get(ids[0])!.devolvidaPara).toBe('João');
    expect(b.conta.gravou).toBe(1);
  });

  it('entregar com a data: hoje e ontem gravam essa data; o instante da mudança é o de agora', async () => {
    const b = banco([nova(1), nova(2), nova(3)]);
    expect((await entregarVarias(b.repo, ['1-2025-F-001'], 'João', O, '2026-12-23')).feitos).toBe(1);
    expect((await entregarVarias(b.repo, ['2-2025-F-001'], 'João', O, '2026-12-22')).feitos).toBe(1);
    expect((await entregarVarias(b.repo, ['3-2025-F-001'], 'João', O)).feitos).toBe(1);
    expect([...b.caixas.values()].map(c => c.devolvidaEm)).toEqual(['2026-12-23', '2026-12-22', '2026-12-23']);
    expect(b.caixas.get('2-2025-F-001')!.atualizadaEm).toBe(INSTANTE);
  });

  it('entregar com data de amanhã ou inválida: diz por quê e não grava nada', async () => {
    const b = banco([nova(1)]);
    // em Brasília ainda é dia 23: o dia 24 (que no relógio universal já começou) é amanhã
    expect(await entregarVarias(b.repo, ['1-2025-F-001'], 'João', O, '2026-12-24')).toEqual({ itens: [], feitos: 0, falhas: 0, problema: 'A data da entrega não pode ser depois de hoje.', aviso: '' });
    for (const data of ['', '23/12/2026', '2026-02-30', '2026-13-01', '0226-11-10', '1999-12-31']) {
      expect((await entregarVarias(b.repo, ['1-2025-F-001'], 'João', O, data)).problema).toBe('Data inválida.');
    }
    expect(b.conta.chamadas).toBe(0);
  });

  it('tirar da fila: sai sem ir para caixa nenhuma', async () => {
    const b = banco([], [impresso(1, '2025-03'), impresso(2, '2025-03')]);
    expect((await removerDaFila(b.repo, ['1-F-2025-03'], O)).itens).toEqual([{ chave: '1-F-2025-03', caixa: '', feito: true, motivo: '' }]);
    expect(b.conta.confirmou).toEqual(['1-F-2025-03>']);
    expect(b.fila()).toHaveLength(1);
  });

  it('nada lança erro: nem o repositório, nem o andamento da tela', async () => {
    const b = banco([nova(1)], [], () => { throw new Error('caiu'); });
    const r = await moverVarias(b.repo, ['1-2025-F-001'], LOCAL, { ...O, aoAndar: () => { throw new Error('tela'); } });
    expect(r.itens[0].motivo).toBe('caiu');
  });
});

describe('com o repositório de exemplo', () => {
  it('da lista digitada à caixa gravada, e montar de novo diz que já estão aqui', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    try {
      const repo = criarArquivoFisicoMemoria(() => 'Bia');
      repo.impressos();
      const empresas = [{ codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', regime: 'Simples' }, { codigo: 800, nome: 'NOVA', regime: 'Simples' }];
      const cab = { ...af.cabecalhoDoLote(repo.caixas().lista, { prateleira: 6, fileira: 6 }, AGORA), ano: 2025 };
      let i = 0;
      const { linhas } = af.lerEntradaDoLote('565 800', empresas, 2026, () => 'c' + ++i);
      const montar = () => af.montarLote(cab, linhas, repo.caixas().lista, empresas, AGORA);
      const lote = montar();
      expect(lote.botao).toBe('Cadastrar 1 caixa e mover 1');
      expect(await gravarLote(repo, lote.itens, O)).toMatchObject({ feitos: 2, falhas: 0 });
      expect(await gravarLote(repo, lote.itens, O)).toMatchObject({ feitos: 2, falhas: 0 });
      expect(montar()).toMatchObject({ jaEstao: 2, itens: [] });
      expect(af.linhasDoLugar(repo.caixas().lista, { prateleira: 6, fileira: 6 }, AGORA).map(l => l.id)).toEqual(expect.arrayContaining(['565-2025-F-001', '800-2025-F-001']));
    } finally { vi.useRealTimers(); }
  });
});
