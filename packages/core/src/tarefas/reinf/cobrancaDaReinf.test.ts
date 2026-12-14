import { describe, expect, it } from 'vitest';
import { execucaoNova, reinfPeloFiscal } from '../regras/execucao';
import { cobrarReinf, porqueNaoCobrarReinf, prazoDaReinf, reinfCobradasDe, reinfCobradasTransmitidas, ultimaCobrancaDaReinf } from './cobrancaDaReinf';

const nova = () => execucaoNova('EMPRESA EXEMPLO LTDA', 900, '2026-11', 'dp');
const quem = { porUid: 'u-dp', por: 'Savio', paraUid: 'u-fiscal', para: 'Gustavo.S' };
const manha = new Date(2026, 11, 14, 9, 0);
const tarde = new Date(2026, 11, 14, 16, 0);
const amanha = new Date(2026, 11, 15, 9, 0);

describe('a cobrança da REINF', () => {
  it('cobra e guarda quem cobrou e quem foi cobrado, pelo login', () => {
    const r = cobrarReinf(nova(), quem, manha)!;
    expect(ultimaCobrancaDaReinf(r.execucao)).toMatchObject({ porUid: 'u-dp', paraUid: 'u-fiscal' });
    expect(r.evento.tipo).toBe('cobranca');
  });

  it('não repete no mesmo dia; no dia seguinte, sim', () => {
    const ex = cobrarReinf(nova(), quem, manha)!.execucao;
    expect(cobrarReinf(ex, quem, tarde)).toBeNull();
    expect(porqueNaoCobrarReinf(ex, 'u-fiscal', tarde)).toMatch(/hoje/);
    expect(cobrarReinf(ex, quem, amanha)).not.toBeNull();
  });

  it('sem login do responsável fiscal ou já transmitida, não cobra', () => {
    expect(cobrarReinf(nova(), { ...quem, paraUid: '' }, manha)).toBeNull();
    const feita = reinfPeloFiscal(nova(), 'Gustavo.S', '', manha).execucao;
    expect(cobrarReinf(feita, quem, manha)).toBeNull();
  });

  it('a pendência some quando o Fiscal transmite, e quem cobrou fica sabendo', () => {
    const cobrada = cobrarReinf(nova(), quem, manha)!.execucao;
    expect(reinfCobradasDe([cobrada], 'u-fiscal')).toHaveLength(1);
    expect(reinfCobradasTransmitidas([cobrada], 'u-dp')).toHaveLength(0);
    const feita = reinfPeloFiscal(cobrada, 'Gustavo.S', '', tarde).execucao;
    expect(reinfCobradasDe([feita], 'u-fiscal')).toHaveLength(0);
    expect(reinfCobradasTransmitidas([feita], 'u-dp')).toMatchObject([{ por: 'Gustavo.S' }]);
  });

  it('o prazo é o dia 15 do mês seguinte (antecipa se não for dia útil)', () => {
    expect(prazoDaReinf('2026-11')).toBe('2026-12-15');
    // 15/11/2026 é domingo (e feriado): antecipa para sexta, 13/11
    expect(prazoDaReinf('2026-10')).toBe('2026-11-13');
  });
});
