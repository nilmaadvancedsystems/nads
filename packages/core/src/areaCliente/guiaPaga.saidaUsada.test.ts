// A saída que já pagou uma guia não paga outra numa volta seguinte do robô (28/12/2026).
import { describe, expect, it } from 'vitest';
import { guiasPagasPeloExtrato, type SaidaDoExtrato } from './guiaPaga';

const s = (data: string, valor: number, historico = 'PAGAMENTO DE TRIBUTOS'): SaidaDoExtrato => ({ data, valor, historico });
const inss = { id: 'darf-inss-2026-10-58', valor: 500, vencimento: '20/11/2026', pagoEm: '19/11/2026' };
const pis = { id: 'darf-pis-2026-10-58', valor: 500, vencimento: '25/11/2026' };

describe('a saída já usada por uma guia paga', () => {
  it('não marca a guia do mesmo valor que chega depois', () => {
    expect(guiasPagasPeloExtrato([inss, pis], [s('2026-11-19', -500)]).size).toBe(0);
  });
  it('com outra saída igual, a guia nova fica com a que sobrou', () => {
    expect(guiasPagasPeloExtrato([inss, pis], [s('2026-11-19', -500), s('2026-11-24', -500)]))
      .toEqual(new Map([['darf-pis-2026-10-58', '24/11/2026']]));
  });
  it('a sobra sem cara de guia não vale quando a de cara de guia já foi usada', () => {
    expect(guiasPagasPeloExtrato([inss, pis], [s('2026-11-19', -500), s('2026-11-18', -500, 'PIX ENVIADO JOAO')]).size).toBe(0);
  });
});
