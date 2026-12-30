import { describe, expect, it } from 'vitest';
import { erroDaData, textoDoRecalculo } from './recalculo';

describe('recalcular guia', () => {
  it('a data é de hoje em diante e existe no calendário', () => {
    expect(erroDaData('29/12/2026', '2026-12-29')).toBe('');
    expect(erroDaData('05/01/2027', '2026-12-29')).toBe('');
    expect(erroDaData('28/12/2026', '2026-12-29')).toBe('Escolha de hoje em diante');
    expect(erroDaData('31/02/2027', '2026-12-29')).toMatch(/DD\/MM\/AAAA/);
    expect(erroDaData('5/1', '2026-12-29')).toMatch(/DD\/MM\/AAAA/);
  });
  it('o pedido diz cada imposto e o dia dele', () => {
    const item = { nome: 'DAS (Simples Nacional)', ref: '12/2026', valor: 'R$ 1.284,37', data: '30/12/2026' };
    expect(textoDoRecalculo([item])).toBe('Recalcular guia\n\nDAS (Simples Nacional), competência 12/2026, R$ 1.284,37, para pagar em 30/12/2026');
    expect(textoDoRecalculo([item, { ...item, nome: 'DARF PIS', data: '02/01/2027' }])).toContain('Recalcular guias\n\n');
  });
});
