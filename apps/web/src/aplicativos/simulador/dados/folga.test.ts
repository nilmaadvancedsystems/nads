import { describe, expect, it } from 'vitest';
import { conferirSemana, EXEMPLOS, type TipoDoDia } from './jornadaDeTrabalho';
import { conferirMes, padraoDoMes } from './mes';

// 07/12/2026: "faltou colocar dia de folga"
const SEIS_POR_UM = EXEMPLOS[0].dias;
const SABADO_DE_FOLGA: TipoDoDia[] = ['normal', 'normal', 'normal', 'normal', 'normal', 'folga', 'normal'];

describe('o dia de folga', () => {
  it('ignora os horários, conta como descanso e não baixa o limite da semana', () => {
    const s = conferirSemana(SEIS_POR_UM, 44, false, SABADO_DE_FOLGA);
    expect(s).toMatchObject({ total: 40 * 60, limite: 44 * 60, abonados: 0, descansos: 2 });
  });
  it('a folga marcada na semana vale no mês inteiro', () => {
    const mes = conferirMes('2026-12', padraoDoMes(SEIS_POR_UM, SABADO_DE_FOLGA), {}, 44, false, 0);
    expect(mes.semanas[1].conferida).toMatchObject({ total: 40 * 60, descansos: 2 });
  });
  it('a folga num dia só do mês conta nas folgas e não baixa o limite', () => {
    const antes = conferirMes('2026-12', SEIS_POR_UM, {}, 44, false, 0);
    const depois = conferirMes('2026-12', SEIS_POR_UM, { '2026-12-19': { h: ['', '', '', ''], t: 'folga' } }, 44, false, 0);
    expect(depois.folgasNoMes).toBe(antes.folgasNoMes + 1);
    expect(depois.semanas[2].conferida.limite).toBe(44 * 60);
  });
});
