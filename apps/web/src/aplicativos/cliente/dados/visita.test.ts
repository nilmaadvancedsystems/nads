// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { anotarQueMexeu, esquecerQueMexeu, marcarSoNestaVisita, mexeuEm, paradaDesde, soNestaVisita } from './visita';

const UMA_HORA = 1_800_000_000_000;

beforeEach(() => { sessionStorage.clear(); });

describe('Área do Cliente: a parada de quem não marcou "Continuar conectado"', () => {
  it('entrou nesta aba sem a caixa: conta a partir da hora da entrada', () => {
    marcarSoNestaVisita(true);
    expect(soNestaVisita()).toBe(true);
    expect(paradaDesde()).toBeGreaterThan(0);
    expect(paradaDesde()).toBe(mexeuEm());
  });

  it('saiu ou fechou por parada: a marca fica, a hora some, e o login que vier de outra aba não é fechado por esta', () => {
    marcarSoNestaVisita(true);
    esquecerQueMexeu();
    expect(soNestaVisita()).toBe(true);
    expect(paradaDesde()).toBe(0);
  });

  it('entrou de novo nesta aba (a tela de senha do link anota a hora): volta a contar', () => {
    marcarSoNestaVisita(true);
    esquecerQueMexeu();
    anotarQueMexeu(UMA_HORA);
    expect(paradaDesde()).toBe(UMA_HORA);
  });

  it('com "Continuar conectado" (sem a marca) não conta, mesmo com hora guardada', () => {
    marcarSoNestaVisita(false);
    anotarQueMexeu(UMA_HORA);
    expect(soNestaVisita()).toBe(false);
    expect(paradaDesde()).toBe(0);
  });
});
