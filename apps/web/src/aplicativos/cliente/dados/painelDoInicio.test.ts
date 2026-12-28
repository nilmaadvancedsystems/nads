import { describe, expect, it } from 'vitest';
import type { ItemDaBiblioteca } from './biblioteca';
import { caminhoSuave, curvaDoInicio, impostosDoInicio, partesDoValor, situacaoDosDocumentos, situacaoDosPedidos } from './painelDoInicio';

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
  it('a resposta primeiro; o atendimento do WhatsApp conta como em andamento', () => {
    const q = situacaoDosPedidos([c('aberto', 'A'), c('respondido', 'B'), c('concluido', 'C')], 1);
    expect(q.fatos.map(f => f.valor)).toEqual(['1', '2', '1']);
    expect(q.pe).toEqual({ rotulo: 'O escritório respondeu', valor: 'B' });
    expect(situacaoDosPedidos([c('em andamento', 'A')], 0).pe.valor).toBe('A');
    expect(situacaoDosPedidos([c('concluido', 'C')], 0).pe.valor).toBe('Nenhuma aberta');
  });
});

describe('situacaoDosDocumentos', () => {
  const doc = (nome: string, pasta: ItemDaBiblioteca['pasta'], data: string, novo = false): ItemDaBiblioteca =>
    ({ chave: nome, pasta, nome, detalhe: '', mes: data.slice(0, 7), data, formato: 'PDF', novo, abre: true, origem: { tipo: 'escritorio', id: nome } });
  it('conta sem as guias e sem o que o cliente enviou', () => {
    const q = situacaoDosDocumentos([doc('DAS', 'guias', '2026-11-20', true), doc('Folha', 'dp', '2026-11-05', true), doc('Contrato', 'escritorio', '2026-10-08'), doc('Extrato', 'enviados', '2026-11-22')]);
    expect(q.fatos.map(f => [f.rotulo, f.valor])).toEqual([['Novos', '1'], ['Guardados', '2'], ['Em novembro', '1']]);
    expect(q.pe.valor).toBe('Folha');
    expect(situacaoDosDocumentos([doc('DAS', 'guias', '2026-11-20')]).pe.valor).toBe('Nenhum ainda');
  });
});
