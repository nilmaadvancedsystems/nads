// @vitest-environment jsdom
// O "Já paguei" vale para aquela guia (vencimento e valor), não para a refeita do mesmo mês (28/12/2026).
import { beforeEach, describe, expect, it } from 'vitest';
import { adotarMarcasAntigas, guardarGuiaPaga, guiasPagasAqui, semAsPagasAqui } from './guiasPagas';

const velha = { id: 'das-2026-11-1', vencimento: '20/12/2026', valor: 1000 };
const nova = { id: 'das-2026-11-1', vencimento: '30/12/2026', valor: 1350.5 };
const CHAVE = 'nads-area-cliente|guias-pagas';

beforeEach(() => localStorage.clear());

describe('as guias marcadas como pagas neste aparelho', () => {
  it('a marcada sai do "A pagar"; a refeita com outro vencimento ou valor volta', () => {
    const marcas = guardarGuiaPaga('t', velha);
    expect(semAsPagasAqui([velha], marcas)).toEqual([]);
    expect(semAsPagasAqui([nova], guiasPagasAqui('t'))).toEqual([nova]);
    expect(semAsPagasAqui([{ ...velha, valor: 1001 }], marcas)).toHaveLength(1);
  });
  it('a marca antiga (só o id) continua escondendo e passa a valer só para a guia que está lá', () => {
    localStorage.setItem(CHAVE, JSON.stringify([['t', ['das-2026-11-1', 'fgts-2026-10-1']]]));
    expect(semAsPagasAqui([velha], guiasPagasAqui('t'))).toEqual([]);
    const marcas = adotarMarcasAntigas('t', [velha]);
    expect(marcas).not.toBeNull();
    expect(semAsPagasAqui([velha], marcas!)).toEqual([]);
    expect(semAsPagasAqui([nova], marcas!)).toEqual([nova]);
    // a que não está na tela fica como estava
    expect(marcas!.has('fgts-2026-10-1')).toBe(true);
    // sem o que converter, não grava de novo
    expect(adotarMarcasAntigas('t', [velha])).toBeNull();
  });
});
