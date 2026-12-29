import { describe, expect, it } from 'vitest';
import type { ItemDaBiblioteca } from './biblioteca';
import { caminhoSuave, curvaDoInicio, impostosDoInicio, partesDoValor, situacaoDosDocumentos, situacaoDosPedidos, mesesDoInicio, prazoDaGuia } from './painelDoInicio';

describe('curvaDoInicio', () => {
  const m = (competencia: string, total: number | null) => ({ competencia, total });
  it('só os meses fechados com nota, do mais antigo ao mais novo, o maior no alto', () => {
    const c = curvaDoInicio([m('2026-09', 50), m('2026-08', null), m('2026-10', 100), m('2026-07', 25), m('2026-11', 999)], '2026-11');
    expect(c.map(x => [x.mes, x.x])).toEqual([['2026-07', 0], ['2026-09', 50], ['2026-10', 100]]);
    expect([c[0].y, c[2].y]).toEqual([62, 10]);
  });
  it('todos iguais ou zerados não quebram a conta; com menos de três, sem gráfico', () => {
    expect(curvaDoInicio(['07', '08', '09'].map(x => m('2026-' + x, 0)), '2026-11').every(p => Number.isFinite(p.y))).toBe(true);
    expect(curvaDoInicio([m('2026-09', 50), m('2026-10', 100)], '2026-11')).toEqual([]);
  });
});

describe('caminhoSuave', () => {
  it('passa pelos pontos e não sai da faixa entre eles', () => {
    const c = caminhoSuave([{ x: 0, y: 60 }, { x: 50, y: 10 }, { x: 100, y: 60 }]);
    expect(c.startsWith('M0,60C')).toBe(true);
    const ys = [...c.matchAll(/,(-?[\d.]+)/g)].map(x => Number(x[1]));
    expect(Math.min(...ys)).toBe(10);
    expect(Math.max(...ys)).toBe(60);
  });
});

describe('os números do painel', () => {
  it('os centavos separados', () => {
    const p = partesDoValor(118930.5);
    expect(p.inteiro.endsWith('118.930')).toBe(true);
    expect(p.centavos).toBe(',50');
  });
  it('os impostos: os maiores e o resto em Outros', () => {
    const r = impostosDoInicio(['DAE', 'DAS', 'DARF PIS', 'FGTS', 'X', 'Zero'], [10, 100, 50, 20, 5, 0], 4);
    expect(r.map(x => [x.nome, x.valor, x.tipo])).toEqual([['DAS', 100, 'DAS'], ['DARF PIS', 50, 'DARF'], ['FGTS', 20, 'FGTS'], ['Outros', 15, 'outra']]);
  });
});

describe('situacaoDosPedidos', () => {
  const c = (situacao: 'respondido' | 'aberto' | 'em andamento' | 'concluido', titulo: string) => ({ situacao, titulo });
  it('a resposta primeiro; sem ela, o que está com o escritório, com o atendimento do WhatsApp', () => {
    expect(situacaoDosPedidos([c('aberto', 'A'), c('respondido', 'B'), c('concluido', 'C')], 1)).toEqual({ valor: '1', unidade: 'respondida', sub: 'B', tom: 'atencao' });
    expect(situacaoDosPedidos([c('em andamento', 'A')], 1)).toEqual({ valor: '2', unidade: 'em andamento', sub: 'A' });
    expect(situacaoDosPedidos([], 1).sub).toBe('Pelo WhatsApp');
    expect(situacaoDosPedidos([c('concluido', 'C')], 0)).toEqual({ valor: 'Nenhuma', unidade: 'aberta', sub: '' });
  });
});

describe('situacaoDosDocumentos', () => {
  const doc = (nome: string, pasta: ItemDaBiblioteca['pasta'], data: string, novo = false): ItemDaBiblioteca =>
    ({ chave: nome, pasta, nome, detalhe: '', mes: data.slice(0, 7), data, formato: 'PDF', novo, abre: true, origem: { tipo: 'escritorio', id: nome } });
  it('conta sem as guias e sem o que o cliente enviou', () => {
    const itens = (novo: boolean) => [doc('DAS', 'guias', '2026-11-20', true), doc('Folha', 'dp', '2026-11-05', novo), doc('Contrato', 'escritorio', '2026-10-08'), doc('Extrato', 'enviados', '2026-11-22')];
    expect(situacaoDosDocumentos(itens(true))).toEqual({ valor: '1', unidade: 'novo', sub: 'Folha', tom: 'atencao' });
    expect(situacaoDosDocumentos(itens(false))).toEqual({ valor: '1', unidade: 'em novembro', sub: 'Folha' });
    expect(situacaoDosDocumentos([doc('DAS', 'guias', '2026-11-20')]).valor).toBe('Nenhum');
  });
});

describe('a escolha do mês no Início (29/12/2026)', () => {
  it('junta os meses com nota e com guia, sem o mês de hoje e sem repetir, do mais novo ao mais antigo', () => {
    const fat = [{ competencia: '2026-10', total: 10 }, { competencia: '2026-11', total: null }, { competencia: '2026-12', total: 5 }];
    const guias = [{ competencia: '2026-09', total: 3 }, { competencia: '2026-10', total: 2 }, { competencia: '2026-08', total: 0 }];
    expect(mesesDoInicio(fat, guias, '2026-12')).toEqual(['2026-10', '2026-09']);
  });
});

describe('prazoDaGuia', () => {
  it('a data escrita, quanto falta ou passou, e o tom', () => {
    const hoje = new Date(2026, 11, 29), em = (a: number, m: number, d: number) => prazoDaGuia(new Date(a, m, d).getTime(), hoje);
    expect(em(2026, 11, 24)).toEqual({ texto: 'Venceu 24/12/2026 · há 5 dias', tom: 'vencida' });
    expect([em(2026, 11, 29).texto, em(2026, 11, 30).texto, em(2027, 0, 1).texto]).toEqual(['Vence 29/12/2026 · hoje', 'Vence 30/12/2026 · amanhã', 'Vence 01/01/2027 · em 3 dias']);
    expect(em(2027, 0, 20).tom).toBe('');
    expect(prazoDaGuia(Infinity, hoje).texto).toBe('Sem data');
  });
});
