// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fraseDeNatal, NATAL_ATE, NATAL_DE, natalLigado } from './natal';

describe('o período do tema de Natal', () => {
  it('liga no primeiro dia e vai até o fim do Dia de Reis', () => {
    expect([NATAL_DE, NATAL_ATE]).toEqual(['2026-12-01', '2027-01-06']);
    expect(natalLigado(new Date(2026, 11, 1, 0, 0))).toBe(true);
    expect(natalLigado(new Date(2026, 11, 25, 12, 0))).toBe(true);
    expect(natalLigado(new Date(2027, 0, 6, 23, 59))).toBe(true);
  });
  it('fora do período, o nads de sempre', () => {
    expect(natalLigado(new Date(2026, 10, 30, 23, 59))).toBe(false);
    expect(natalLigado(new Date(2027, 0, 7, 0, 0))).toBe(false);
    expect(natalLigado(new Date(2027, 5, 1))).toBe(false);
  });
});

describe('a frase da faixa de Natal da Área do Cliente', () => {
  it('conta os dias até o Natal, a véspera e o dia', () => {
    expect(fraseDeNatal(new Date(2026, 11, 2, 9, 0))).toBe('Faltam 23 dias para o Natal');
    expect(fraseDeNatal(new Date(2026, 11, 23, 23, 0))).toBe('Faltam 2 dias para o Natal');
    expect(fraseDeNatal(new Date(2026, 11, 24, 8, 0))).toBe('Hoje é véspera de Natal');
    expect(fraseDeNatal(new Date(2026, 11, 25, 20, 0))).toBe('Feliz Natal!');
  });
  it('depois do Natal, as boas festas até o ano novo; em janeiro, o Feliz Ano Novo até o Dia de Reis', () => {
    expect(fraseDeNatal(new Date(2026, 11, 26, 10, 0))).toBe('Boas festas! Faltam 6 dias para 2027');
    expect(fraseDeNatal(new Date(2026, 11, 31, 10, 0))).toBe('Boas festas! Amanhã já é 2027');
    expect(fraseDeNatal(new Date(2027, 0, 3, 10, 0))).toBe('Feliz Ano Novo! Que 2027 seja de muitas conquistas');
  });
  it('fora do período, nada', () => {
    expect(fraseDeNatal(new Date(2026, 10, 30))).toBeNull();
    expect(fraseDeNatal(new Date(2027, 0, 7))).toBeNull();
  });
});


describe('desligar o tema de Natal no nads (Minha conta › Preferências)', () => {
  const temDom = typeof document !== 'undefined' && typeof localStorage !== 'undefined';
  it.skipIf(!temDom)('desligado, tira a classe natal na hora; ligado de novo, volta', async () => {
    const { aplicarNatal, definirNatalNoNads, natalDesligadoAqui, natalNaTela } = await import('./natal');
    const noPeriodo = new Date(2026, 11, 10);
    localStorage.clear();
    expect(natalDesligadoAqui()).toBe(false);
    expect(natalNaTela(noPeriodo)).toBe(true);
    definirNatalNoNads(false);
    expect(natalDesligadoAqui()).toBe(true);
    expect(natalNaTela(noPeriodo)).toBe(false);
    expect(document.documentElement.classList.contains('natal')).toBe(false);
    definirNatalNoNads(true);
    expect(natalDesligadoAqui()).toBe(false);
    aplicarNatal();
    expect(document.documentElement.classList.contains('natal')).toBe(natalLigado());
  });
  it('fora do período, nunca aparece (mesmo sem ninguém ter desligado)', async () => {
    const { natalNaTela } = await import('./natal');
    expect(natalNaTela(new Date(2027, 5, 1))).toBe(false);
  });
});
