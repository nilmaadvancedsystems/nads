import { describe, expect, it } from 'vitest';
import { andamentoDaReinf, mesmoAndamentoReinf, reinfDoBanco, reinfDoNavegador, reinfParaLevar, reinfParaOBanco } from './andamentoDaReinf';
import { estadosIniciaisReinf, type EstadoReinf } from './reinf';

const cheio: EstadoReinf = {
  codigo: 66, transmitidoAte: '2026-11', ultima: { em: '2026-12-10T12:00:00.000Z', por: 'Heverton' }, retificadas: ['2026-08', '2026-09'],
  series: { '2026-10': ['2000', 'mit'], '2026-11': ['4000'] },
};
const doNotion = Object.fromEntries(estadosIniciaisReinf().map(e => [e.codigo, e]));

describe('o andamento da REINF no documento', () => {
  it('vai e volta igual, com as listas em texto', () => {
    const d = reinfParaOBanco(cheio);
    expect(d).toEqual({ ate: '2026-11', em: '2026-12-10T12:00:00.000Z', por: 'Heverton', retificadas: '2026-08 2026-09', series: '2026-10:2000+mit 2026-11:4000' });
    expect(reinfDoBanco(66, d)).toEqual(cheio);
    expect(reinfDoBanco(1, reinfParaOBanco({ codigo: 1, retificadas: [] }))).toEqual({ codigo: 1, retificadas: [] });
  });
  it('o que não é empresa ou veio estragado não derruba a tela', () => {
    expect(reinfDoBanco(NaN, {})).toBeNull();
    expect(reinfDoBanco(66, 'x')).toBeNull();
    expect(reinfDoBanco(66, { ate: 'ontem', retificadas: 3, series: '2026-10:9999 lixo' })).toEqual({ codigo: 66, retificadas: [] });
  });
  it('o banco vale por cima do ponto de partida do Notion', () => {
    const a = andamentoDaReinf(new Map([[66, cheio]]));
    expect(a[66]).toBe(cheio);
    expect(a[279].transmitidoAte).toBe('2026-08');
  });
});

describe('o que o navegador leva para o banco', () => {
  it('só as empresas mudadas; as iguais ao Notion ficam de fora', () => {
    expect(reinfDoNavegador(JSON.stringify({ ...doNotion, 66: cheio }))).toEqual([cheio]);
    expect(reinfDoNavegador(JSON.stringify(doNotion))).toEqual([]);
  });
  it('sem nada guardado, ou estragado, não leva nada', () => {
    for (const s of [null, '', '{', 'null', '[]', '{"66":null,"x":{}}']) expect(reinfDoNavegador(s)).toEqual([]);
  });
  it('a empresa que já está no banco não é sobrescrita; se está diferente, é dita', () => {
    const outra = { ...cheio, codigo: 10 };
    const banco = new Map([[66, { ...cheio, transmitidoAte: '2026-10' }]]);
    expect(reinfParaLevar([cheio, outra], banco)).toEqual({ levar: [outra], diferentes: [66] });
    expect(reinfParaLevar([cheio], new Map([[66, cheio]]))).toEqual({ levar: [], diferentes: [] });
  });
  it('a ordem dos campos não conta como diferença', () => {
    expect(mesmoAndamentoReinf(cheio, { series: { '2026-11': ['4000'], '2026-10': ['mit', '2000'] }, retificadas: ['2026-09', '2026-08'], ultima: cheio.ultima, transmitidoAte: '2026-11', codigo: 66 })).toBe(true);
  });
});
